import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  computeReadinessScore,
  READINESS_WEIGHTS_V1,
  type ReadinessBlocker,
  type ReadinessResult,
} from '../domain/readiness.ts';

async function upsertActiveTask(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    projectId: string;
    facilityId?: string | null;
    targetType: string;
    targetId: string;
    ruleCode: string;
    title: string;
    description: string;
    severity: 'CRITICAL' | 'MAJOR' | 'MINOR' | 'INFO';
    actorId: string;
  }
): Promise<boolean> {
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM carbon_tasks
     WHERE tenant_id = $1 AND target_type = $2 AND target_id = $3 AND rule_code = $4 AND status IN ('OPEN','IN_PROGRESS')`,
    [params.tenantId, params.targetType, params.targetId, params.ruleCode]
  );
  if (existing.rowCount) {
    return false;
  }
  await client.query(
    `INSERT INTO carbon_tasks
       (tenant_id, id, project_id, facility_id, target_type, target_id, rule_code, title, description, severity, status, version, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'OPEN',1,$11)
     ON CONFLICT (tenant_id, target_type, target_id, rule_code) WHERE status IN ('OPEN','IN_PROGRESS') DO NOTHING`,
    [
      params.tenantId,
      randomUUID(),
      params.projectId,
      params.facilityId ?? null,
      params.targetType,
      params.targetId,
      params.ruleCode,
      params.title,
      params.description,
      params.severity,
      params.actorId,
    ]
  );
  return true;
}

export async function runProjectReadiness(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    projectId: string;
    facilityId?: string;
    periodId?: string;
    actorId: string;
    reason?: string;
  }
): Promise<{ runId: string; result: ReadinessResult; tasksCreated: number }> {
  const blockers: ReadinessBlocker[] = [];

  // 1. Facility mapping
  const facRes = await client.query<{ total: string; mapped: string }>(
    `SELECT COUNT(*)::text AS total,
            COUNT(*) FILTER (WHERE active = true)::text AS mapped
     FROM carbon_facilities WHERE tenant_id = $1`,
    [params.tenantId]
  );
  const facTotal = Number(facRes.rows[0]?.total ?? 0);
  const facMapped = Number(facRes.rows[0]?.mapped ?? 0);

  const waitOutboxRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM carbon_operational_outbox WHERE tenant_id = $1 AND status = 'WAITING_MAPPING'`,
    [params.tenantId]
  );
  const waitingMappingCount = Number(waitOutboxRes.rows[0]?.cnt ?? 0);
  if (waitingMappingCount > 0) {
    blockers.push({
      code: 'OUTBOX_WAITING_MAPPING',
      message: `${waitingMappingCount} tiket operasional menunggu mapping fasilitas.`,
      targetType: 'PROJECT',
      targetId: params.projectId,
    });
  }

  // 2. Source integrity (revision conflicts)
  const lotsRes = await client.query<{ total: string; clean: string; conflicts: string }>(
    `SELECT COUNT(*)::text AS total,
            COUNT(*) FILTER (WHERE conflict_gram = 0)::text AS clean,
            COUNT(*) FILTER (WHERE conflict_gram > 0)::text AS conflicts
     FROM carbon_lot_origins WHERE tenant_id = $1`,
    [params.tenantId]
  );
  const lotTotal = Number(lotsRes.rows[0]?.total ?? 0);
  const lotClean = Number(lotsRes.rows[0]?.clean ?? 0);
  const lotConflicts = Number(lotsRes.rows[0]?.conflicts ?? 0);
  if (lotConflicts > 0) {
    blockers.push({
      code: 'LOT_REVISION_CONFLICT',
      message: `${lotConflicts} lot sumber memiliki konflik revisi over-allocation.`,
      targetType: 'PROJECT',
      targetId: params.projectId,
    });
  }

  // 3. Monitoring coverage (obligations)
  const obRes = await client.query<{ total: string; fulfilled: string }>(
    params.periodId
      ? `SELECT COUNT(*)::text AS total, COUNT(*) FILTER (WHERE status = 'FULFILLED')::text AS fulfilled
         FROM carbon_measurement_obligations WHERE tenant_id = $1 AND period_id = $2`
      : `SELECT COUNT(*)::text AS total, COUNT(*) FILTER (WHERE o.status = 'FULFILLED')::text AS fulfilled
         FROM carbon_measurement_obligations o
         JOIN carbon_periods p ON (p.tenant_id, p.id) = (o.tenant_id, o.period_id)
         WHERE o.tenant_id = $1 AND p.project_id = $2`,
    [params.tenantId, params.periodId ?? params.projectId]
  );
  const obTotal = Number(obRes.rows[0]?.total ?? 0);
  const obFulfilled = Number(obRes.rows[0]?.fulfilled ?? 0);

  // 4. Mass balance
  const peRes = await client.query<{ total: string; balanced: string }>(
    `SELECT COUNT(*)::text AS total,
            COUNT(*) FILTER (WHERE unexplained_gap_gram = 0)::text AS balanced
     FROM carbon_process_events WHERE tenant_id = $1`,
    [params.tenantId]
  );
  const peTotal = Number(peRes.rows[0]?.total ?? 0);
  const peBalanced = Number(peRes.rows[0]?.balanced ?? 0);

  // 5. Evidence quality
  const evRes = await client.query<{ total: string; accepted: string; quarantined: string }>(
    `SELECT COUNT(*)::text AS total,
            COUNT(*) FILTER (WHERE status = 'ACCEPTED')::text AS accepted,
            COUNT(*) FILTER (WHERE status = 'QUARANTINED')::text AS quarantined
     FROM carbon_evidence WHERE tenant_id = $1`,
    [params.tenantId]
  );
  const evTotal = Number(evRes.rows[0]?.total ?? 0);
  const evAccepted = Number(evRes.rows[0]?.accepted ?? 0);

  // 6. Governance grants & active QA critical findings
  const projRes = await client.query<{ status: string }>(
    `SELECT status FROM carbon_projects WHERE tenant_id = $1 AND id = $2`,
    [params.tenantId, params.projectId]
  );
  const grantsRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM carbon_project_grants
     WHERE tenant_id = $1 AND (project_id = $2 OR project_id IS NULL)
       AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`,
    [params.tenantId, params.projectId]
  );
  const grantCount = Number(grantsRes.rows[0]?.cnt ?? 0);
  const projStatus = projRes.rows[0]?.status ?? 'DRAFT';

  const critQaRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt
     FROM carbon_qa_findings f
     JOIN carbon_periods p ON (p.tenant_id, p.id) = (f.tenant_id, f.period_id)
     WHERE f.tenant_id = $1 AND p.project_id = $2 AND f.status = 'OPEN' AND f.severity = 'CRITICAL'`,
    [params.tenantId, params.projectId]
  );
  const critQaCount = Number(critQaRes.rows[0]?.cnt ?? 0);
  if (critQaCount > 0) {
    blockers.push({
      code: 'CRITICAL_QA_FINDING',
      message: `${critQaCount} temuan QA CRITICAL masih terbuka.`,
      targetType: 'PROJECT',
      targetId: params.projectId,
    });
  }

  // 7. Finance controls (reconciled vs disputed trades)
  const trRes = await client.query<{ total: string; clean: string }>(
    `SELECT COUNT(*)::text AS total,
            COUNT(*) FILTER (WHERE status <> 'DISPUTED')::text AS clean
     FROM carbon_trades WHERE tenant_id = $1`,
    [params.tenantId]
  );
  const trTotal = Number(trRes.rows[0]?.total ?? 0);
  const trClean = Number(trRes.rows[0]?.clean ?? 0);

  const result = computeReadinessScore({
    components: [
      { key: 'facilityMapping', label: 'Pemetaan Fasilitas', weight: READINESS_WEIGHTS_V1.facilityMapping, numerator: facMapped, denominator: facTotal },
      { key: 'sourceIntegrity', label: 'Integritas Sumber', weight: READINESS_WEIGHTS_V1.sourceIntegrity, numerator: lotClean, denominator: lotTotal },
      { key: 'monitoringCoverage', label: 'Cakupan Pemantauan', weight: READINESS_WEIGHTS_V1.monitoringCoverage, numerator: obFulfilled, denominator: obTotal },
      { key: 'massBalance', label: 'Neraca Massa', weight: READINESS_WEIGHTS_V1.massBalance, numerator: peBalanced, denominator: peTotal },
      { key: 'evidenceQuality', label: 'Kualitas Bukti', weight: READINESS_WEIGHTS_V1.evidenceQuality, numerator: evAccepted, denominator: evTotal },
      {
        key: 'governanceGrants',
        label: 'Tata Kelola & Izin',
        weight: READINESS_WEIGHTS_V1.governanceGrants,
        numerator: (grantCount > 0 ? 1 : 0) + (projStatus !== 'DRAFT' ? 1 : 0),
        denominator: 2,
      },
      { key: 'financeControls', label: 'Kontrol Keuangan', weight: READINESS_WEIGHTS_V1.financeControls, numerator: trClean, denominator: trTotal },
    ],
    blockers,
  });

  const runId = randomUUID();
  await client.query(
    `INSERT INTO carbon_readiness_runs
       (tenant_id, id, project_id, facility_id, period_id, rule_version, score, band, blockers, components, reason, computed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12)`,
    [
      params.tenantId,
      runId,
      params.projectId,
      params.facilityId ?? null,
      params.periodId ?? null,
      result.ruleVersion,
      result.score,
      result.band,
      JSON.stringify(result.blockers),
      JSON.stringify(result.components),
      params.reason ?? 'Evaluasi kesiapan proyek otomatis',
      params.actorId,
    ]
  );

  let tasksCreated = 0;
  for (const b of blockers) {
    const created = await upsertActiveTask(client, {
      tenantId: params.tenantId,
      projectId: params.projectId,
      facilityId: params.facilityId ?? null,
      targetType: b.targetType,
      targetId: b.targetId,
      ruleCode: b.code,
      title: `Blocker kesiapan: ${b.code}`,
      description: b.message,
      severity: 'CRITICAL',
      actorId: params.actorId,
    });
    if (created) tasksCreated++;
  }

  return { runId, result, tasksCreated };
}
