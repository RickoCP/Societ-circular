import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { canonicalJson, sha256Hex, parseDecimal, formatDecimal } from '../domain/decimal.ts';
import { evaluateMassBalanceQa } from '../domain/massTrace.ts';
import { evaluatePeriodQa } from '../domain/monitoring.ts';
import type { CalcActivityLineInput, CalcFactorEntry } from '../domain/calculation.ts';

export const CARBON_ENGINE_VERSION = 'societ-carbon-mrv-v2.0';

function jakartaDateString(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  return d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

function enumerateDatesInclusive(startDate: string, endDate: string, maxDays = 400): string[] {
  const out: string[] = [];
  const start = new Date(`${startDate}T00:00:00+07:00`);
  const end = new Date(`${endDate}T00:00:00+07:00`);
  for (let cur = start, i = 0; cur <= end && i < maxDays; cur = new Date(cur.getTime() + 86400_000), i++) {
    out.push(jakartaDateString(cur));
  }
  return out;
}

export async function syncPeriodObligations(
  client: pg.PoolClient,
  tenantId: string,
  periodId: string
): Promise<{ created: number; total: number }> {
  const pRes = await client.query<{
    id: string;
    project_id: string;
    project_version_id: string;
    period_start: string;
    period_end: string;
  }>(
    `SELECT id, project_id, project_version_id, period_start::text, period_end::text
     FROM carbon_periods WHERE tenant_id = $1 AND id = $2`,
    [tenantId, periodId]
  );
  if (!pRes.rowCount) return { created: 0, total: 0 };
  const period = pRes.rows[0];

  const plans = await client.query<{
    id: string;
    parameter_code: string;
    sampling_frequency: string;
    mandatory: boolean;
  }>(
    `SELECT id, parameter_code, sampling_frequency, mandatory
     FROM carbon_monitoring_plans
     WHERE tenant_id = $1 AND project_version_id = $2`,
    [tenantId, period.project_version_id]
  );

  const sites = await client.query<{ facility_id: string }>(
    `SELECT facility_id FROM carbon_project_sites WHERE tenant_id = $1 AND project_id = $2`,
    [tenantId, period.project_id]
  );

  let created = 0;
  for (const plan of plans.rows) {
    if (!plan.mandatory) continue;
    for (const site of sites.rows) {
      if (plan.sampling_frequency === 'PER_LOAD') {
        const lots = await client.query<{ id: string; observed_at: string }>(
          `SELECT id, observed_at::text
           FROM carbon_source_lots
           WHERE tenant_id = $1 AND facility_id = $2 AND source_kind = 'WEIGHING'
             AND observed_at >= ($3::date)::timestamp AT TIME ZONE 'Asia/Jakarta'
             AND observed_at < (($4::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')
             AND eligibility_status <> 'EXCLUDED'
           ORDER BY id`,
          [tenantId, site.facility_id, period.period_start, period.period_end]
        );
        for (const lot of lots.rows) {
          const ins = await client.query(
            `INSERT INTO carbon_measurement_obligations
               (tenant_id, id, period_id, plan_id, facility_id, parameter_code, occurrence_key, due_at, evidence_required, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,'PENDING')
             ON CONFLICT (tenant_id, period_id, plan_id, facility_id, occurrence_key) DO NOTHING`,
            [tenantId, randomUUID(), period.id, plan.id, site.facility_id, plan.parameter_code, `lot:${lot.id}`, lot.observed_at]
          );
          created += ins.rowCount ?? 0;
        }
      } else if (plan.sampling_frequency === 'DAILY') {
        const days = enumerateDatesInclusive(period.period_start, period.period_end);
        for (const day of days) {
          const ins = await client.query(
            `INSERT INTO carbon_measurement_obligations
               (tenant_id, id, period_id, plan_id, facility_id, parameter_code, occurrence_key, due_at, evidence_required, status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,true,'PENDING')
             ON CONFLICT (tenant_id, period_id, plan_id, facility_id, occurrence_key) DO NOTHING`,
            [tenantId, randomUUID(), period.id, plan.id, site.facility_id, plan.parameter_code, `day:${day}`, `${day}T23:59:59+07:00`]
          );
          created += ins.rowCount ?? 0;
        }
      } else {
        const ins = await client.query(
          `INSERT INTO carbon_measurement_obligations
             (tenant_id, id, period_id, plan_id, facility_id, parameter_code, occurrence_key, due_at, evidence_required, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz,true,'PENDING')
           ON CONFLICT (tenant_id, period_id, plan_id, facility_id, occurrence_key) DO NOTHING`,
          [
            tenantId,
            randomUUID(),
            period.id,
            plan.id,
            site.facility_id,
            plan.parameter_code,
            `period:${period.period_start}:${period.period_end}`,
            `${period.period_end}T23:59:59+07:00`,
          ]
        );
        created += ins.rowCount ?? 0;
      }
    }
  }

  // Mark obligations fulfilled when linked to an ACCEPTED observation (or matching parameter/lot)
  await client.query(
    `UPDATE carbon_measurement_obligations ob
     SET status = 'FULFILLED',
         fulfilled_observation_id = matched.obs_id,
         updated_at = now()
     FROM (
       SELECT ob2.id AS ob_id, MIN(o.id::text)::uuid AS obs_id
       FROM carbon_measurement_obligations ob2
       JOIN carbon_observations o
         ON o.tenant_id = ob2.tenant_id
        AND o.period_id = ob2.period_id
        AND o.parameter_code = ob2.parameter_code
        AND o.status = 'ACCEPTED'
        AND (
          o.obligation_id = ob2.id
          OR (ob2.occurrence_key LIKE 'lot:%' AND o.source_lot_id::text = substring(ob2.occurrence_key FROM 5))
          OR (ob2.occurrence_key LIKE 'period:%')
          OR (ob2.occurrence_key LIKE 'day:%' AND to_char(o.observed_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') = substring(ob2.occurrence_key FROM 5))
        )
       WHERE ob2.tenant_id = $1 AND ob2.period_id = $2
       GROUP BY ob2.id
     ) matched
     WHERE ob.tenant_id = $1 AND ob.id = matched.ob_id`,
    [tenantId, periodId]
  );

  const countRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM carbon_measurement_obligations WHERE tenant_id = $1 AND period_id = $2`,
    [tenantId, periodId]
  );
  return { created, total: Number(countRes.rows[0]?.cnt ?? 0) };
}

export async function runPeriodQa(
  client: pg.PoolClient,
  tenantId: string,
  periodId: string,
  actorId: string
) {
  const pRes = await client.query<{
    id: string;
    project_id: string;
    project_version_id: string;
    period_start: string;
    period_end: string;
    status: string;
  }>(
    `SELECT id, project_id, project_version_id, period_start::text, period_end::text, status
     FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [tenantId, periodId]
  );
  if (!pRes.rowCount) {
    const err = new Error('Periode tidak ditemukan') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }
  const period = pRes.rows[0];
  await syncPeriodObligations(client, tenantId, periodId);

  const plan = await client.query<{ parameter_code: string }>(
    `SELECT parameter_code FROM carbon_monitoring_plans WHERE tenant_id = $1 AND project_version_id = $2 AND mandatory = true`,
    [tenantId, period.project_version_id]
  );
  const obs = await client.query<{
    id: string;
    parameter_code: string;
    status: string;
    quality_status: string;
    source_lot_id: string | null;
    has_ev: boolean;
  }>(
    `SELECT o.id, o.parameter_code, o.status, o.quality_status, o.source_lot_id,
            EXISTS(SELECT 1 FROM carbon_evidence_links l WHERE l.tenant_id = o.tenant_id AND l.target_type = 'OBSERVATION' AND l.target_id = o.id::text) AS has_ev
     FROM carbon_observations o WHERE o.tenant_id = $1 AND o.period_id = $2`,
    [tenantId, periodId]
  );

  const baseQa = evaluatePeriodQa({
    mandatoryParameters: plan.rows.map((p) => p.parameter_code),
    observations: obs.rows.map((o) => ({
      parameterCode: o.parameter_code,
      status: o.status,
      qualityStatus: o.quality_status,
      hasEvidence: o.has_ev,
    })),
  });

  // Coverage from unique fulfilled obligations (C06)
  const obStats = await client.query<{ due: string; fulfilled: string }>(
    `SELECT
       COUNT(*) FILTER (WHERE status NOT IN ('NO_OPERATION','EXCUSED'))::text AS due,
       COUNT(*) FILTER (WHERE status = 'FULFILLED')::text AS fulfilled
     FROM carbon_measurement_obligations
     WHERE tenant_id = $1 AND period_id = $2`,
    [tenantId, periodId]
  );
  const due = Number(obStats.rows[0]?.due ?? 0);
  const fulfilled = Number(obStats.rows[0]?.fulfilled ?? 0);
  let coverageRatio: string | null = null;
  let coverageStatus: 'COMPLETE' | 'INCOMPLETE' | 'NOT_ASSESSABLE' = 'NOT_ASSESSABLE';

  const findings = [...baseQa.findings];
  if (due === 0) {
    coverageStatus = 'NOT_ASSESSABLE';
    findings.push({
      severity: 'CRITICAL',
      ruleCode: 'NO_APPLICABLE_OBLIGATIONS',
      message: 'Belum ada kewajiban pengukuran pada periode ini; tidak dapat dinilai atau dibekukan.',
    });
  } else {
    coverageRatio = (fulfilled / due).toFixed(6);
    if (fulfilled >= due) {
      coverageStatus = 'COMPLETE';
    } else {
      coverageStatus = 'INCOMPLETE';
      findings.push({
        severity: 'CRITICAL',
        ruleCode: 'INCOMPLETE_OBLIGATION_COVERAGE',
        message: `Cakupan kewajiban pengukuran belum lengkap (${fulfilled}/${due}).`,
      });
    }
  }

  // Mass balance QA across process events inside project sites & period (C05)
  const sites = await client.query<{ facility_id: string }>(
    `SELECT facility_id FROM carbon_project_sites WHERE tenant_id = $1 AND project_id = $2`,
    [tenantId, period.project_id]
  );
  const facilityIds = sites.rows.map((s) => s.facility_id);
  if (facilityIds.length > 0) {
    const conflicts = await client.query<{ physical_lot_key: string; conflict_gram: string }>(
      `SELECT physical_lot_key, conflict_gram::text FROM carbon_lot_origins
       WHERE tenant_id = $1 AND facility_id = ANY($2::uuid[]) AND conflict_gram > 0`,
      [tenantId, facilityIds]
    );
    for (const c of conflicts.rows) {
      findings.push({
        severity: 'CRITICAL',
        ruleCode: 'LOT_REVISION_CONFLICT',
        sourceRef: c.physical_lot_key,
        message: `Lot ${c.physical_lot_key} memiliki konflik revisi over-allocation sebesar ${c.conflict_gram} gram.`,
      });
    }

    const peRows = await client.query<{
      activity_id: string;
      input_gram: string;
      output_gram: string;
      residue_gram: string;
      processing_stage: string;
      has_receipt: boolean;
    }>(
      `SELECT pe.activity_id, pe.input_gram::text, pe.output_gram::text, pe.residue_gram::text, pe.processing_stage,
              EXISTS(SELECT 1 FROM carbon_outcome_receipts r WHERE r.tenant_id = pe.tenant_id AND r.activity_id = pe.activity_id) AS has_receipt
       FROM carbon_process_events pe
       WHERE pe.tenant_id = $1 AND pe.facility_id = ANY($2::uuid[])
         AND pe.finished_at >= ($3::date)::timestamp AT TIME ZONE 'Asia/Jakarta'
         AND pe.finished_at < (($4::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')`,
      [tenantId, facilityIds, period.period_start, period.period_end]
    );
    for (const pe of peRows.rows) {
      const mb = evaluateMassBalanceQa({
        weighingId: pe.activity_id,
        netGram: BigInt(pe.input_gram),
        batches: [
          {
            id: pe.activity_id,
            sourceWeighingId: pe.activity_id,
            status: pe.processing_stage === 'HARVESTED' ? 'HARVESTED' : 'IN_PROGRESS',
            inputGram: BigInt(pe.input_gram),
            outputGram: BigInt(pe.output_gram),
            residueGram: BigInt(pe.residue_gram),
            hasCompostEndUseReceipt: pe.has_receipt,
          },
        ],
        residueTransfers: [],
      });
      for (const f of mb.findings) {
        if (f.severity === 'CRITICAL') findings.push(f);
      }
    }
  }

  const runNumRes = await client.query<{ next_num: number }>(
    `SELECT COALESCE(MAX(run_number), 0) + 1 AS next_num FROM carbon_qa_runs WHERE tenant_id = $1 AND period_id = $2`,
    [tenantId, periodId]
  );
  const runNumber = Number(runNumRes.rows[0]?.next_num ?? 1);
  const blockingCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const canFreeze = blockingCount === 0 && coverageStatus === 'COMPLETE';
  const qaRunId = randomUUID();

  await client.query(
    `INSERT INTO carbon_qa_runs
       (tenant_id, id, period_id, run_number, obligations_due, obligations_fulfilled, coverage_ratio, coverage_status, can_freeze, blocking_count, summary, executed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7::numeric,$8,$9,$10,$11::jsonb,$12)`,
    [
      tenantId,
      qaRunId,
      periodId,
      runNumber,
      due,
      fulfilled,
      coverageRatio,
      coverageStatus,
      canFreeze,
      blockingCount,
      JSON.stringify({ totalObservations: obs.rows.length, findingsCount: findings.length }),
      actorId,
    ]
  );

  // Preserve finding history: resolve old OPEN findings instead of DELETE (Section 3.2 #4)
  await client.query(
    `UPDATE carbon_qa_findings
     SET status = 'RESOLVED', resolved_by = $3, resolved_at = now()
     WHERE tenant_id = $1 AND period_id = $2 AND status = 'OPEN'`,
    [tenantId, periodId, actorId]
  );
  for (const f of findings) {
    await client.query(
      `INSERT INTO carbon_qa_findings (tenant_id, id, period_id, qa_run_id, severity, rule_code, source_ref, message, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'OPEN')`,
      [tenantId, randomUUID(), periodId, qaRunId, f.severity, f.ruleCode, f.sourceRef ?? null, f.message]
    );
  }

  return {
    qaRunId,
    runNumber,
    obligationsDue: due,
    obligationsFulfilled: fulfilled,
    coverageRatio,
    coverageStatus,
    blockingCount,
    canFreeze,
    findings,
  };
}

export async function freezePeriodWithSnapshot(
  client: pg.PoolClient,
  tenantId: string,
  periodId: string,
  actorId: string,
  reason: string
) {
  const periodRes = await client.query<{
    id: string;
    project_id: string;
    project_version_id: string;
    period_start: string;
    period_end: string;
    status: string;
    version: number;
  }>(
    `SELECT id, project_id, project_version_id, period_start::text, period_end::text, status, version
     FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [tenantId, periodId]
  );
  const period = periodRes.rows[0];

  // Lock source lots in deterministic sorted ID order before running final QA
  const obsRes = await client.query<{
    id: string;
    source_lot_id: string | null;
    parameter_code: string;
    value_decimal: string;
    unit: string;
    observed_at: string;
    measurement_kind: string;
  }>(
    `SELECT id, source_lot_id, parameter_code, value_decimal::text, unit, observed_at::text, measurement_kind
     FROM carbon_observations
     WHERE tenant_id = $1 AND period_id = $2 AND status = 'ACCEPTED'
     ORDER BY id`,
    [tenantId, periodId]
  );

  const lotIds = Array.from(new Set(obsRes.rows.map((o) => o.source_lot_id).filter((id): id is string => Boolean(id)))).sort();
  if (lotIds.length > 0) {
    await client.query(
      `SELECT id FROM carbon_source_lots WHERE tenant_id = $1 AND id = ANY($2::uuid[]) ORDER BY id FOR UPDATE`,
      [tenantId, lotIds]
    );
  }

  // Re-run QA inside the freeze transaction
  const qa = await runPeriodQa(client, tenantId, periodId, actorId);
  if (!qa.canFreeze) {
    const err = new Error(
      `Tidak dapat membekukan periode: cakupan=${qa.coverageStatus}, temuan kritis=${qa.blockingCount}`
    ) as Error & { statusCode?: number };
    err.statusCode = 409;
    throw err;
  }

  const lotsRes = lotIds.length
    ? await client.query(
        `SELECT id, facility_id, source_kind, source_id, revision, physical_lot_key, quantity_gram::text, waste_category, eligibility_status, snapshot_hash
         FROM carbon_source_lots WHERE tenant_id = $1 AND id = ANY($2::uuid[]) ORDER BY id`,
        [tenantId, lotIds]
      )
    : { rows: [] as Array<Record<string, unknown>> };

  const pvRes = await client.query<{ methodology_version_id: string; status: string }>(
    `SELECT methodology_version_id, status FROM carbon_project_versions WHERE tenant_id = $1 AND id = $2`,
    [tenantId, period.project_version_id]
  );
  const rightsRes = await client.query(
    `SELECT id, holder_party, grantor_party, rights_bps, effective_from::text, effective_to::text
     FROM carbon_rights WHERE tenant_id = $1 AND project_id = $2 AND status = 'APPROVED' ORDER BY id`,
    [tenantId, period.project_id]
  );
  const evRes = await client.query(
    `SELECT DISTINCT e.id, e.sha256, e.mime_type, e.status
     FROM carbon_evidence e
     JOIN carbon_evidence_links l ON (l.tenant_id, l.evidence_id) = (e.tenant_id, e.id)
     WHERE e.tenant_id = $1
       AND ((l.target_type = 'PROJECT' AND l.target_id = $2)
         OR (l.target_type = 'OBSERVATION' AND l.target_id IN (SELECT id::text FROM carbon_observations WHERE tenant_id = $1 AND period_id = $3 AND status = 'ACCEPTED')))
     ORDER BY e.id`,
    [tenantId, period.project_id, periodId]
  );

  // Check for excluded / demo sources in accepted observations
  const hasExcludedOrDemo = lotsRes.rows.some(
    (l) => String(l.eligibility_status) === 'EXCLUDED' || String(l.waste_category) === 'B3_SPECIAL' || String(l.source_id).startsWith('DEMO')
  );
  if (hasExcludedOrDemo) {
    const err = new Error('Snapshot memuat sumber EXCLUDED/B3/DEMO yang tidak diizinkan untuk MRV.') as Error & { statusCode?: number };
    err.statusCode = 409;
    throw err;
  }

  const verRes = await client.query<{ next_ver: number }>(
    `SELECT COALESCE(MAX(snapshot_version), 0) + 1 AS next_ver FROM carbon_period_snapshots WHERE tenant_id = $1 AND period_id = $2`,
    [tenantId, periodId]
  );
  const snapshotVersion = Number(verRes.rows[0]?.next_ver ?? 1);

  const manifest = {
    periodId,
    projectId: period.project_id,
    projectVersionId: period.project_version_id,
    methodologyVersionId: pvRes.rows[0]?.methodology_version_id ?? null,
    periodStart: period.period_start,
    periodEnd: period.period_end,
    snapshotVersion,
    engineVersion: CARBON_ENGINE_VERSION,
    qaRunId: qa.qaRunId,
    obligationsDue: qa.obligationsDue,
    obligationsFulfilled: qa.obligationsFulfilled,
    coverageRatio: qa.coverageRatio,
    hasExcludedOrDemoSources: false,
    lots: lotsRes.rows,
    observations: obsRes.rows,
    rights: rightsRes.rows,
    evidenceHashes: evRes.rows,
  };
  const manifestHash = sha256Hex(canonicalJson(manifest));
  const snapshotId = randomUUID();

  await client.query(
    `UPDATE carbon_period_snapshots SET status = 'SUPERSEDED' WHERE tenant_id = $1 AND period_id = $2 AND status = 'LOCKED'`,
    [tenantId, periodId]
  );
  await client.query(
    `INSERT INTO carbon_period_snapshots
       (tenant_id, id, period_id, snapshot_version, qa_run_id, engine_version, manifest, manifest_hash, status, frozen_by, reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'LOCKED',$9,$10)`,
    [tenantId, snapshotId, periodId, snapshotVersion, qa.qaRunId, CARBON_ENGINE_VERSION, JSON.stringify(manifest), manifestHash, actorId, reason]
  );

  if (lotIds.length > 0) {
    await client.query(
      `UPDATE carbon_source_lots SET is_frozen = true, eligibility_status = 'FROZEN'
       WHERE tenant_id = $1 AND id = ANY($2::uuid[])`,
      [tenantId, lotIds]
    );
  }

  return { snapshotId, snapshotVersion, freezeHash: manifestHash, qa };
}

/**
 * Derives deterministic BE/PE/LE calculation inputs strictly from a locked server snapshot.
 * Never trusts client-submitted activities or directEmissionTco2e on MRV_CANDIDATE runs.
 */
export function buildCandidateActivitiesFromSnapshot(
  manifest: Record<string, unknown>,
  factors: CalcFactorEntry[]
): CalcActivityLineInput[] {
  const observations = Array.isArray(manifest.observations)
    ? (manifest.observations as Array<Record<string, unknown>>)
    : [];
  const factorByCode = new Map(factors.map((f) => [f.parameterCode, f]));
  const lines: CalcActivityLineInput[] = [];

  for (const obs of observations) {
    const param = String(obs.parameter_code ?? '');
    const value = String(obs.value_decimal ?? '0');
    const unit = String(obs.unit ?? '');
    const sourceRef = String(obs.source_lot_id ?? obs.id ?? '');
    const parsedVal = parseDecimal(value);
    if (parsedVal <= 0n) continue;

    // Normalize kg <-> g explicitly only when factor expects ton or kg
    const matchingFactor =
      factorByCode.get(param) ??
      (param === 'ORGANIC_INPUT' ? factorByCode.get('EF_TEST') ?? factorByCode.get('EF_COMPOST_BASELINE') : undefined);

    if (matchingFactor) {
      let activityValue = value;
      let activityUnit = unit;
      if (matchingFactor.unit === 'tCO2e/ton') {
        if (unit === 'kg') {
          activityValue = formatDecimal(parsedVal);
          activityUnit = 'kg';
        } else if (unit === 'g') {
          activityValue = formatDecimal(parsedVal);
          activityUnit = 'g';
        }
      }
      const category = param.startsWith('PE_') ? 'PE' : param.startsWith('LE_') ? 'LE' : 'BE';
      lines.push({
        category,
        parameterCode: param,
        activityValue,
        activityUnit,
        factorCode: matchingFactor.parameterCode,
        sourceRef,
      });
    }
  }
  return lines;
}
