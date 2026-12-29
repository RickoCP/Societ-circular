import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { carbonTransaction, tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import { loadEntities } from '../../db/entityStore.ts';
import { scanOperationalSourcesForCarbon } from '../adapters/circularSourceAdapter.ts';
import { createRegistryAdapter } from '../adapters/registryAdapter.ts';
import { createExchangeAdapter } from '../adapters/exchangeAdapter.ts';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';
import { evaluateProjectEligibility } from '../domain/eligibility.ts';
import { assertExpectedVersion, assertMakerChecker } from '../domain/projectState.ts';
import { getCarbonConfigPublic } from '../config.ts';
import { assertCarbonAccess, isBuyerOnlyActor, loadActiveGrants, resolveScopedProjectIds } from './carbonAuth.ts';
import {
  assertBodySchema,
  isBool,
  isIntStrOrNum,
  isIsoDate,
  isIsoTimestamp,
  isNonNegInt,
  isObj,
  isRequiredText,
  isShortText,
  isText,
  isUuid,
  oneOf,
  parsePaginationLimit,
} from './carbonPolicy.ts';
import { carbonHandler } from './carbonHandler.ts';
import { evidenceRouter } from './evidenceRoutes.ts';
import { carbonMrvRouter } from './carbonMrvRoutes.ts';
import { carbonMarketRouter } from './carbonMarketRoutes.ts';

export const carbonRouter = Router({ caseSensitive: true, strict: true });

// Dedicated transaction + feature-flag + idempotency middleware
carbonRouter.use(carbonTransaction);

// --- Effective Access Discovery (used by LivePortal tab visibility) ---
carbonRouter.get(
  '/access',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const grants = await loadActiveGrants(client, user.tenantId, user.id);
    const caps = new Set<string>(grants.map((g) => g.capability));
    if (user.role === 'TPS_MANAGER' || user.role === 'SUPER_ADMIN') {
      ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'REGISTRY_OPERATOR', 'MARKET_RECONCILER', 'FINANCE_APPROVER'].forEach((c) => caps.add(c));
    } else if (user.role === 'TREASURER') {
      ['FINANCE_APPROVER', 'MARKET_RECONCILER'].forEach((c) => caps.add(c));
    }
    const capabilities = Array.from(caps);
    const scopedProjectIds = resolveScopedProjectIds(user, grants);
    const isBuyerOnly = isBuyerOnlyActor(user, grants);
    const isVerifierOnly =
      !['TPS_MANAGER', 'SUPER_ADMIN', 'TREASURER', 'VILLAGE_ADMIN'].includes(user.role) &&
      grants.length > 0 &&
      grants.every((g) => g.capability === 'VERIFIER');
    await req.carbonCommitJson!(200, {
      canAccess: capabilities.length > 0,
      capabilities,
      scopedProjectIds,
      isBuyerOnly,
      isVerifierOnly,
    });
  })
);

// --- Dashboard ---
carbonRouter.get(
  '/dashboard',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const dashCaps = [
      'PROJECT_MANAGER',
      'MRV_ANALYST',
      'MRV_REVIEWER',
      'VERIFIER',
      'REGISTRY_OPERATOR',
      'MARKET_RECONCILER',
      'FINANCE_APPROVER',
      'ESG_VIEWER',
    ] as const;
    const grants = await assertCarbonAccess(client, user, [...dashCaps]);
    const scopedProjectIds = resolveScopedProjectIds(user, grants, [...dashCaps]);

    const reqProjectId = typeof req.query.projectId === 'string' && isUuid(req.query.projectId) ? req.query.projectId : null;
    const fromDate = typeof req.query.from === 'string' && isIsoDate(req.query.from) ? req.query.from : null;
    const toDate = typeof req.query.to === 'string' && isIsoDate(req.query.to) ? req.query.to : null;

    if (reqProjectId && scopedProjectIds !== null && !scopedProjectIds.includes(reqProjectId)) {
      await req.carbonCommitJson!(403, { error: 'Akses ditolak untuk proyek di luar cakupan grant Anda' });
      return;
    }

    const effectiveProjectIds: string[] | null = reqProjectId
      ? [reqProjectId]
      : scopedProjectIds;

    const projectFilterClause = effectiveProjectIds !== null ? 'AND p.id = ANY($2::uuid[])' : '';
    const projectFilterParams: unknown[] = effectiveProjectIds !== null ? [user.tenantId, effectiveProjectIds] : [user.tenantId];

    const lotParams: unknown[] = [user.tenantId];
    const lotClauses = [`l.tenant_id = $1`, `l.eligibility_status IN ('CANDIDATE','FROZEN')`];
    if (effectiveProjectIds !== null) {
      lotParams.push(effectiveProjectIds);
      lotClauses.push(`EXISTS (SELECT 1 FROM carbon_project_sites ps WHERE ps.tenant_id = l.tenant_id AND ps.facility_id = l.facility_id AND ps.project_id = ANY($${lotParams.length}::uuid[]))`);
    }
    if (fromDate) {
      lotParams.push(fromDate);
      lotClauses.push(`l.observed_at >= $${lotParams.length}::date`);
    }
    if (toDate) {
      lotParams.push(toDate);
      lotClauses.push(`l.observed_at < ($${lotParams.length}::date + interval '1 day')`);
    }
    const lotAgg = await client.query<{ eligible_gram: string }>(
      `SELECT COALESCE(SUM(l.quantity_gram), 0)::text AS eligible_gram
       FROM carbon_source_lots l WHERE ${lotClauses.join(' AND ')}`,
      lotParams
    );

    const calcParams: unknown[] = [user.tenantId];
    const calcClauses: string[] = [];
    if (effectiveProjectIds !== null) {
      calcParams.push(effectiveProjectIds);
      calcClauses.push(`per.project_id = ANY($${calcParams.length}::uuid[])`);
    }
    if (fromDate) {
      calcParams.push(fromDate);
      calcClauses.push(`per.period_end >= $${calcParams.length}::date`);
    }
    if (toDate) {
      calcParams.push(toDate);
      calcClauses.push(`per.period_start <= $${calcParams.length}::date`);
    }
    const calcExtra = calcClauses.length ? `AND ${calcClauses.join(' AND ')}` : '';
    const calcAgg = await client.query<{ sim_qty: string | null; mrv_qty: string | null }>(
      `SELECT
         (SELECT c.candidate_credit_qty::text FROM carbon_calc_runs c JOIN carbon_periods per ON (per.tenant_id, per.id) = (c.tenant_id, c.period_id) WHERE c.tenant_id = $1 AND c.mode = 'SANDBOX' AND c.status = 'COMPLETED' ${calcExtra} ORDER BY c.created_at DESC LIMIT 1) AS sim_qty,
         (SELECT c.candidate_credit_qty::text FROM carbon_calc_runs c JOIN carbon_periods per ON (per.tenant_id, per.id) = (c.tenant_id, c.period_id) WHERE c.tenant_id = $1 AND c.mode = 'MRV_CANDIDATE' AND c.status = 'COMPLETED' ${calcExtra} ORDER BY c.created_at DESC LIMIT 1) AS mrv_qty`,
      calcParams
    );

    const verAgg = await client.query<{ verified_qty: string | null }>(
      `SELECT SUM(c.candidate_credit_qty)::text AS verified_qty
       FROM carbon_mrv_reports r
       JOIN carbon_calc_runs c ON (c.tenant_id, c.id) = (r.tenant_id, r.run_id)
       JOIN carbon_periods per ON (per.tenant_id, per.id) = (r.tenant_id, r.period_id)
       WHERE r.tenant_id = $1 AND r.status = 'VERIFIED' ${calcExtra}`,
      calcParams
    );

    const unitFilter = effectiveProjectIds !== null ? 'AND i.project_id = ANY($2::uuid[])' : '';
    const unitAgg = await client.query<{
      issued: string | null;
      available: string | null;
      sold: string | null;
      retired: string | null;
    }>(
      `SELECT
         SUM(u.original_qty)::text AS issued,
         SUM(u.available_qty)::text AS available,
         SUM(u.transferred_qty)::text AS sold,
         SUM(u.retired_qty)::text AS retired
       FROM carbon_unit_lots u
       JOIN carbon_issuances i ON (i.tenant_id, i.id) = (u.tenant_id, u.issuance_id)
       WHERE u.tenant_id = $1 ${unitFilter}`,
      projectFilterParams
    );

    const finParams: unknown[] = [user.tenantId];
    const finClauses = [`s.tenant_id = $1`, `s.status = 'CONFIRMED'`];
    if (effectiveProjectIds !== null) {
      finParams.push(effectiveProjectIds);
      finClauses.push(`EXISTS (SELECT 1 FROM carbon_trades t JOIN carbon_unit_lots u ON (u.tenant_id, u.id) = (t.tenant_id, t.unit_lot_id) JOIN carbon_issuances i ON (i.tenant_id, i.id) = (u.tenant_id, u.issuance_id) WHERE t.tenant_id = s.tenant_id AND t.id = s.trade_id AND i.project_id = ANY($${finParams.length}::uuid[]))`);
    }
    if (fromDate) {
      finParams.push(fromDate);
      finClauses.push(`s.confirmed_at >= $${finParams.length}::date`);
    }
    if (toDate) {
      finParams.push(toDate);
      finClauses.push(`s.confirmed_at < ($${finParams.length}::date + interval '1 day')`);
    }
    const finAgg = await client.query<{ settled_rp: string | null }>(
      `SELECT SUM(s.net_rp)::text AS settled_rp FROM carbon_settlements s WHERE ${finClauses.join(' AND ')}`,
      finParams
    );

    const critParams: unknown[] = [user.tenantId];
    const critFilter = effectiveProjectIds !== null ? 'AND per.project_id = ANY($2::uuid[])' : '';
    if (effectiveProjectIds !== null) critParams.push(effectiveProjectIds);
    const healthAgg = await client.query<{ crit: string; outbox: string }>(
      `SELECT
         (SELECT COUNT(*)::text FROM carbon_qa_findings q JOIN carbon_periods per ON (per.tenant_id, per.id) = (q.tenant_id, q.period_id) WHERE q.tenant_id = $1 AND q.severity = 'CRITICAL' AND q.status = 'OPEN' ${critFilter}) AS crit,
         (SELECT COUNT(*)::text FROM carbon_operational_outbox WHERE tenant_id = $1 AND status IN ('PENDING','PROCESSING')) AS outbox`,
      critParams
    );

    const reconAgg = await client.query<{ total: string }>(
      `SELECT (
         (SELECT COUNT(*) FROM carbon_unit_lots WHERE tenant_id = $1 AND original_qty <> available_qty + reserved_qty + transferred_qty + retired_qty + revoked_qty) +
         (SELECT COUNT(*) FROM (SELECT l.id FROM carbon_source_lots l JOIN carbon_source_allocations a ON (a.tenant_id, a.lot_id) = (l.tenant_id, l.id) AND a.status = 'ACTIVE' WHERE l.tenant_id = $1 GROUP BY l.id, l.quantity_gram HAVING SUM(a.quantity_gram) > l.quantity_gram) x) +
         (SELECT COUNT(*) FROM carbon_trades WHERE tenant_id = $1 AND status = 'DISPUTED') +
         (SELECT COUNT(*) FROM carbon_settlements WHERE tenant_id = $1 AND status = 'DISPUTED') +
         (SELECT COUNT(*) FROM carbon_issuances WHERE tenant_id = $1 AND status = 'DISPUTED')
       )::text AS total`,
      [user.tenantId]
    );

    const eligibleGram = BigInt(lotAgg.rows[0]?.eligible_gram ?? '0');
    const eligibleWasteKg = eligibleGram > 0n ? (Number(eligibleGram) / 1000).toFixed(3) : null;
    const sim = calcAgg.rows[0]?.sim_qty ?? null;
    const mrv = calcAgg.rows[0]?.mrv_qty ?? null;
    const ver = verAgg.rows[0]?.verified_qty ?? null;
    const u = unitAgg.rows[0] ?? { issued: null, available: null, sold: null, retired: null };
    const unreconciledCount = Number(reconAgg.rows[0]?.total ?? 0);

    // Silence unused-var lint if helper is kept concise
    void projectFilterClause;

    await req.carbonCommitJson!(200, {
      mode: 'live',
      generatedAt: new Date().toISOString(),
      config: getCarbonConfigPublic(),
      projectId: reqProjectId,
      from: fromDate,
      to: toDate,
      eligibleWasteKg,
      simulationEstimateTco2e: sim,
      mrvEstimateTco2e: mrv,
      verifiedTco2e: ver,
      issuedTco2e: u.issued,
      availableTco2e: u.available,
      soldTco2e: u.sold,
      retiredTco2e: u.retired,
      settledCashRp: finAgg.rows[0]?.settled_rp ?? null,
      openCriticalFindings: Number(healthAgg.rows[0]?.crit ?? 0),
      pendingOutboxEvents: Number(healthAgg.rows[0]?.outbox ?? 0),
      unreconciledCount,
      kpis: [
        { label: 'Simulasi', value: sim, unit: 'tCO2e', note: 'Bukan estimasi resmi' },
        { label: 'Estimasi MRV', value: mrv, unit: 'tCO2e', note: 'Menunggu verifikasi independen' },
        { label: 'Terverifikasi', value: ver, unit: 'tCO2e', note: 'Laporan MRV terverifikasi' },
        { label: 'Diterbitkan', value: u.issued, unit: 'tCO2e', note: 'Berdasarkan sertifikat resmi' },
        { label: 'Tersedia', value: u.available, unit: 'tCO2e', note: 'Saldo lot tersedia' },
        { label: 'Terjual', value: u.sold, unit: 'tCO2e', note: 'Transfer settlement terkonfirmasi' },
        { label: 'Retired', value: u.retired, unit: 'tCO2e', note: 'Terminal / tidak dapat dijual lagi' },
      ],
    });
  })
);

// --- Facilities & Verified Legacy Mappings ---
carbonRouter.get(
  '/facilities',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER'] as const;
    const grants = await assertCarbonAccess(client, user, [...caps]);
    const scopedProjectIds = resolveScopedProjectIds(user, grants, [...caps]);
    const limit = parsePaginationLimit(req.query.limit);
    const facs =
      scopedProjectIds === null
        ? await client.query(
            `SELECT id, organization_ref AS "organizationRef", site_code AS "siteCode", name, legal_operator AS "legalOperator",
                    lat, lng, timezone, capacity_gram_day::text AS "capacityGramDay", active, legacy_tps_id AS "legacyTpsId",
                    reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt"
             FROM carbon_facilities WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2`,
            [user.tenantId, limit]
          )
        : await client.query(
            `SELECT DISTINCT f.id, f.organization_ref AS "organizationRef", f.site_code AS "siteCode", f.name, f.legal_operator AS "legalOperator",
                    f.lat, f.lng, f.timezone, f.capacity_gram_day::text AS "capacityGramDay", f.active, f.legacy_tps_id AS "legacyTpsId",
                    f.reviewed_by AS "reviewedBy", f.reviewed_at AS "reviewedAt"
             FROM carbon_facilities f
             JOIN carbon_project_sites ps ON (ps.tenant_id, ps.facility_id) = (f.tenant_id, f.id)
             WHERE f.tenant_id = $1 AND ps.project_id = ANY($2::uuid[])
             LIMIT $3`,
            [user.tenantId, scopedProjectIds, limit]
          );
    const maps =
      scopedProjectIds === null
        ? await client.query(
            `SELECT id, facility_id AS "facilityId", source_system AS "sourceSystem", source_kind AS "sourceKind",
                    legacy_id AS "legacyId", status, created_by AS "createdBy", approved_by AS "approvedBy"
             FROM carbon_source_mappings WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 200`,
            [user.tenantId]
          )
        : await client.query(
            `SELECT DISTINCT m.id, m.facility_id AS "facilityId", m.source_system AS "sourceSystem", m.source_kind AS "sourceKind",
                    m.legacy_id AS "legacyId", m.status, m.created_by AS "createdBy", m.approved_by AS "approvedBy"
             FROM carbon_source_mappings m
             JOIN carbon_project_sites ps ON (ps.tenant_id, ps.facility_id) = (m.tenant_id, m.facility_id)
             WHERE m.tenant_id = $1 AND ps.project_id = ANY($2::uuid[])
             LIMIT 200`,
            [user.tenantId, scopedProjectIds]
          );
    await req.carbonCommitJson!(200, { facilities: facs.rows, mappings: maps.rows });
  })
);

carbonRouter.post(
  '/facilities',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        organizationRef: isShortText,
        siteCode: isShortText,
        name: isShortText,
        legalOperator: isShortText,
        lat: (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 90,
        lng: (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 180,
        timezone: isShortText,
        capacityGramDay: isIntStrOrNum,
        legacyTpsId: isShortText,
      },
      ['organizationRef', 'siteCode', 'name', 'legalOperator']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_facilities
         (tenant_id, id, organization_ref, site_code, name, legal_operator, lat, lng, timezone, capacity_gram_day, legacy_tps_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        user.tenantId,
        id,
        body.organizationRef,
        body.siteCode,
        body.name,
        body.legalOperator,
        body.lat ?? null,
        body.lng ?? null,
        body.timezone ?? 'Asia/Jakarta',
        body.capacityGramDay !== undefined ? String(body.capacityGramDay) : null,
        body.legacyTpsId ?? null,
        user.id,
      ]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'FACILITY_CREATED',
      entityType: 'Facility',
      entityId: id,
      afterObj: body,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id, siteCode: body.siteCode, active: true });
  })
);

carbonRouter.post(
  '/facilities/:id/mappings',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        sourceKind: oneOf('WEIGHING', 'BANK_DEPOSIT', 'BATCH_OUTPUT', 'RESIDUE', 'EXTERNAL_INTAKE', 'TPS_LEGACY'),
        legacyId: isShortText,
        notes: isText,
      },
      ['sourceKind', 'legacyId']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER'], { facilityId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_source_mappings
         (tenant_id, id, facility_id, source_system, source_kind, legacy_id, status, notes, created_by)
       VALUES ($1,$2,$3,'SOCIET_CIRCULAR',$4,$5,'PENDING',$6,$7)`,
      [user.tenantId, id, req.params.id, body.sourceKind, body.legacyId, body.notes ?? null, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'FACILITY_MAPPING_PROPOSED',
      entityType: 'SourceMapping',
      entityId: id,
      afterObj: { facilityId: req.params.id, status: 'PENDING', ...body },
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id, facilityId: req.params.id, status: 'PENDING' });
  })
);

carbonRouter.post(
  '/facilities/mappings/:id/approve',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { decision: oneOf('ACTIVE', 'REVOKED'), reason: isRequiredText },
      ['decision', 'reason']
    );
    const mRes = await client.query<{ id: string; facility_id: string; created_by: string; status: string }>(
      `SELECT id, facility_id, created_by, status FROM carbon_source_mappings WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!mRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Mapping fasilitas tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER'], { facilityId: mRes.rows[0].facility_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(mRes.rows[0].created_by, user.id, 'persetujuan mapping fasilitas');
    await client.query(
      `UPDATE carbon_source_mappings SET status = $3, approved_by = $4, approved_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.decision, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: body.decision === 'ACTIVE' ? 'FACILITY_MAPPING_APPROVED' : 'FACILITY_MAPPING_REVOKED',
      entityType: 'SourceMapping',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: body.decision, approvedBy: user.id });
  })
);

// --- Capability Grants ---
carbonRouter.get(
  '/grants',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    const grants = await client.query(
      `SELECT id, actor_id AS "actorId", issued_by AS "issuedBy", project_id AS "projectId", facility_id AS "facilityId",
              capability, organization_ref AS "organizationRef", expires_at AS "expiresAt", revoked_at AS "revokedAt"
       FROM carbon_project_grants WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [user.tenantId]
    );
    await req.carbonCommitJson!(200, { grants: grants.rows });
  })
);

carbonRouter.post(
  '/grants',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        actorId: isShortText,
        capability: oneOf(
          'PROJECT_MANAGER',
          'MRV_ANALYST',
          'MRV_REVIEWER',
          'VERIFIER',
          'REGISTRY_OPERATOR',
          'MARKET_RECONCILER',
          'FINANCE_APPROVER',
          'ESG_VIEWER'
        ),
        projectId: isUuid,
        facilityId: isUuid,
        organizationRef: isShortText,
        expiresAt: isIsoTimestamp,
        reason: isText,
      },
      ['actorId', 'capability']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (body.actorId === user.id) {
      await req.carbonCommitJson!(403, { error: 'Self-grant tidak diizinkan' });
      return;
    }
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_project_grants (tenant_id, id, actor_id, issued_by, project_id, facility_id, capability, organization_ref, expires_at, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        user.tenantId,
        id,
        body.actorId,
        user.id,
        body.projectId ?? null,
        body.facilityId ?? null,
        body.capability,
        body.organizationRef ?? null,
        body.expiresAt ?? null,
        body.reason ?? null,
      ]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: (body.projectId as string | undefined) ?? null,
      actorId: user.id,
      actorRole: user.role,
      action: 'GRANT_ISSUED',
      entityType: 'Grant',
      entityId: id,
      afterObj: body,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id, actorId: body.actorId, capability: body.capability });
  })
);

carbonRouter.post(
  '/grants/:id/revoke',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText }, ['reason']);
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const upd = await client.query(
      `UPDATE carbon_project_grants SET revoked_at = now(), revoked_by = $3, reason = $4
       WHERE tenant_id = $1 AND id = $2 AND revoked_at IS NULL RETURNING id, actor_id, capability`,
      [user.tenantId, req.params.id, user.id, body.reason]
    );
    if (!upd.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Grant aktif tidak ditemukan' });
      return;
    }
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'GRANT_REVOKED',
      entityType: 'Grant',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, revoked: true });
  })
);

// --- Projects, Versions, Sites, Rights & Eligibility ---
carbonRouter.get(
  '/projects',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER', 'REGISTRY_OPERATOR', 'MARKET_RECONCILER', 'FINANCE_APPROVER'] as const;
    const grants = await assertCarbonAccess(client, user, [...caps]);
    const scopedProjectIds = resolveScopedProjectIds(user, grants, [...caps]);
    const limit = parsePaginationLimit(req.query.limit);
    const rows =
      scopedProjectIds === null
        ? await client.query(
            `SELECT id, proponent_ref AS "proponentRef", title, project_type AS "projectType", status,
                    country, start_date AS "startDate", eligibility_decision AS "eligibilityDecision",
                    eligibility_reason AS "eligibilityReason", registry_system AS "registrySystem",
                    registry_reference AS "registryReference", version, created_at AS "createdAt"
             FROM carbon_projects WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2`,
            [user.tenantId, limit]
          )
        : await client.query(
            `SELECT id, proponent_ref AS "proponentRef", title, project_type AS "projectType", status,
                    country, start_date AS "startDate", eligibility_decision AS "eligibilityDecision",
                    eligibility_reason AS "eligibilityReason", registry_system AS "registrySystem",
                    registry_reference AS "registryReference", version, created_at AS "createdAt"
             FROM carbon_projects WHERE tenant_id = $1 AND id = ANY($2::uuid[]) ORDER BY created_at DESC LIMIT $3`,
            [user.tenantId, scopedProjectIds, limit]
          );
    await req.carbonCommitJson!(200, { projects: rows.rows });
  })
);

carbonRouter.post(
  '/projects',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        proponentRef: isShortText,
        title: isShortText,
        projectType: oneOf('COMPOST_AEROBIC', 'MAGGOT_BSF', 'BIOGAS', 'RECYCLING', 'TRANSPORT', 'BIOCHAR'),
        country: isShortText,
        startDate: isIsoDate,
        projectBoundary: isObj,
      },
      ['proponentRef', 'title', 'projectType']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_projects (tenant_id, id, proponent_ref, title, project_type, status, country, start_date, project_boundary, created_by)
       VALUES ($1,$2,$3,$4,$5,'DRAFT',$6,$7,$8::jsonb,$9)`,
      [
        user.tenantId,
        id,
        body.proponentRef,
        body.title,
        body.projectType,
        body.country ?? 'ID',
        body.startDate ?? null,
        JSON.stringify(body.projectBoundary ?? {}),
        user.id,
      ]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: id,
      actorId: user.id,
      actorRole: user.role,
      action: 'PROJECT_CREATED',
      entityType: 'Project',
      entityId: id,
      entityVersion: 1,
      afterObj: body,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id, status: 'DRAFT', version: 1, ...body });
  })
);

carbonRouter.get(
  '/projects/:id',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const pRes = await client.query(`SELECT * FROM carbon_projects WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Proyek tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER', 'REGISTRY_OPERATOR', 'FINANCE_APPROVER'], {
      projectId: req.params.id,
    });
    const sites = await client.query(`SELECT * FROM carbon_project_sites WHERE tenant_id = $1 AND project_id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    const versions = await client.query(`SELECT * FROM carbon_project_versions WHERE tenant_id = $1 AND project_id = $2 ORDER BY version_no DESC`, [
      user.tenantId,
      req.params.id,
    ]);
    const rights = await client.query(`SELECT * FROM carbon_rights WHERE tenant_id = $1 AND project_id = $2 ORDER BY created_at DESC`, [
      user.tenantId,
      req.params.id,
    ]);
    await req.carbonCommitJson!(200, { project: pRes.rows[0], sites: sites.rows, versions: versions.rows, rights: rights.rows });
  })
);

carbonRouter.post(
  '/projects/:id/versions',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        methodologyVersionId: isUuid,
        boundaryJson: isObj,
        dramSummary: isRequiredText,
      },
      ['dramSummary']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const vRes = await client.query<{ next_v: number }>(
      `SELECT COALESCE(MAX(version_no), 0) + 1 AS next_v FROM carbon_project_versions WHERE tenant_id = $1 AND project_id = $2`,
      [user.tenantId, req.params.id]
    );
    const versionNo = Number(vRes.rows[0].next_v);
    const docHash = sha256Hex(canonicalJson({ projectId: req.params.id, versionNo, ...body }));
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_project_versions (tenant_id, id, project_id, version_no, methodology_version_id, boundary_json, dram_summary, doc_hash, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,'DRAFT',$9)`,
      [user.tenantId, id, req.params.id, versionNo, body.methodologyVersionId ?? null, JSON.stringify(body.boundaryJson ?? {}), body.dramSummary, docHash, user.id]
    );
    await req.carbonCommitJson!(201, { id, versionNo, docHash, status: 'DRAFT' });
  })
);

carbonRouter.post(
  '/projects/:id/sites',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { facilityId: isUuid, effectiveFrom: isIsoDate, effectiveTo: isIsoDate, monitoringScope: isShortText, consentEvidenceId: isUuid },
      ['facilityId', 'effectiveFrom']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_project_sites (tenant_id, id, project_id, facility_id, effective_from, effective_to, monitoring_scope, participant_status, consent_evidence_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.facilityId,
        body.effectiveFrom,
        body.effectiveTo ?? null,
        body.monitoringScope ?? 'ORGANIC_COMPOST',
        body.consentEvidenceId ? 'CONSENTED' : 'PENDING',
        body.consentEvidenceId ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, projectId: req.params.id, facilityId: body.facilityId });
  })
);

carbonRouter.post(
  '/projects/:id/rights',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        sourceScope: isShortText,
        holderParty: isShortText,
        grantorParty: isShortText,
        rightsBps: isNonNegInt,
        claimType: oneOf('CREDIT_OWNERSHIP', 'REPORTING_ONLY', 'AGGREGATION_MANDATE'),
        effectiveFrom: isIsoDate,
        effectiveTo: isIsoDate,
        signedEvidenceId: isUuid,
      },
      ['sourceScope', 'holderParty', 'grantorParty', 'rightsBps', 'claimType', 'effectiveFrom', 'effectiveTo']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const bpsRes = await client.query<{ used: string }>(
      `SELECT COALESCE(SUM(rights_bps), 0)::text AS used FROM carbon_rights
       WHERE tenant_id = $1 AND project_id = $2 AND status IN ('PENDING','APPROVED') AND claim_type = 'CREDIT_OWNERSHIP'`,
      [user.tenantId, req.params.id]
    );
    const conflict = body.claimType === 'CREDIT_OWNERSHIP' && Number(bpsRes.rows[0]?.used ?? 0) + Number(body.rightsBps) > 10000;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_rights
         (tenant_id, id, project_id, source_scope, holder_party, grantor_party, rights_bps, claim_type, effective_from, effective_to, signed_evidence_id, conflict_status, status, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PENDING',$13)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.sourceScope,
        body.holderParty,
        body.grantorParty,
        body.rightsBps,
        body.claimType,
        body.effectiveFrom,
        body.effectiveTo,
        body.signedEvidenceId ?? null,
        conflict ? 'OVERLAP_FLAGGED' : 'CLEAR',
        user.id,
      ]
    );
    await req.carbonCommitJson!(conflict ? 409 : 201, {
      id,
      status: 'PENDING',
      conflictStatus: conflict ? 'OVERLAP_FLAGGED' : 'CLEAR',
    });
  })
);

carbonRouter.post(
  '/rights/:id/approve',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { decision: oneOf('APPROVED', 'REJECTED') }, ['decision']);
    const rRes = await client.query<{ id: string; project_id: string; submitted_by: string; conflict_status: string }>(
      `SELECT id, project_id, submitted_by, conflict_status FROM carbon_rights WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Hak karbon tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER'], { projectId: rRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(rRes.rows[0].submitted_by, user.id, 'persetujuan hak karbon');
    if (body.decision === 'APPROVED' && rRes.rows[0].conflict_status === 'OVERLAP_FLAGGED') {
      await req.carbonCommitJson!(409, { error: 'Tidak dapat menyetujui hak karbon dengan konflik tumpang-tindih' });
      return;
    }
    await client.query(`UPDATE carbon_rights SET status = $3, approved_by = $4, approved_at = now() WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
      body.decision,
      user.id,
    ]);
    await req.carbonCommitJson!(200, { id: req.params.id, status: body.decision });
  })
);

carbonRouter.post(
  '/projects/:id/screen',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { b3Separated: isBool, hasSafeguardEvidence: isBool }, ['b3Separated']);
    const pRes = await client.query<{ id: string; project_type: string; proponent_ref: string }>(
      `SELECT id, project_type, proponent_ref FROM carbon_projects WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Proyek tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;

    const sites = await client.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM carbon_project_sites WHERE tenant_id = $1 AND project_id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    const rights = await client.query<{ total_bps: string; conflicts: string; approved: string }>(
      `SELECT COALESCE(SUM(rights_bps) FILTER (WHERE status = 'APPROVED' AND claim_type = 'CREDIT_OWNERSHIP'), 0)::text AS total_bps,
              COUNT(*) FILTER (WHERE conflict_status = 'OVERLAP_FLAGGED')::text AS conflicts,
              COUNT(*) FILTER (WHERE status = 'APPROVED')::text AS approved
       FROM carbon_rights WHERE tenant_id = $1 AND project_id = $2`,
      [user.tenantId, req.params.id]
    );
    const baselines = await client.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM carbon_baselines WHERE tenant_id = $1 AND project_id = $2 AND status IN ('APPROVED','LOCKED')`, [
      user.tenantId,
      req.params.id,
    ]);
    const methods = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM carbon_project_versions pv
       JOIN carbon_method_versions mv ON (mv.tenant_id, mv.id) = (pv.tenant_id, pv.methodology_version_id)
       JOIN carbon_methods m ON (m.tenant_id, m.id) = (mv.tenant_id, mv.method_id)
       WHERE pv.tenant_id = $1 AND pv.project_id = $2 AND mv.status = 'APPROVED' AND m.project_type = $3`,
      [user.tenantId, req.params.id, pRes.rows[0].project_type]
    );
    const plans = await client.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM carbon_monitoring_plans WHERE tenant_id = $1 AND project_id = $2`, [
      user.tenantId,
      req.params.id,
    ]);

    const result = evaluateProjectEligibility({
      projectType: pRes.rows[0].project_type as 'COMPOST_AEROBIC',
      hasLegalProponent: Boolean(pRes.rows[0].proponent_ref),
      hasActiveFacilityMapping: Number(sites.rows[0]?.cnt ?? 0) > 0,
      hasApprovedRights: Number(rights.rows[0]?.approved ?? 0) > 0,
      totalRightsBps: Number(rights.rows[0]?.total_bps ?? 0),
      hasRightsConflict: Number(rights.rows[0]?.conflicts ?? 0) > 0,
      hasBaselineEvidence: Number(baselines.rows[0]?.cnt ?? 0) > 0,
      hasAdditionalityConclusion: Number(baselines.rows[0]?.cnt ?? 0) > 0,
      hasAcceptedMethodology: Number(methods.rows[0]?.cnt ?? 0) > 0,
      methodologyCoversProjectType: Number(methods.rows[0]?.cnt ?? 0) > 0,
      hasMonitoringPlan: Number(plans.rows[0]?.cnt ?? 0) > 0,
      b3Separated: Boolean(body.b3Separated),
      hasSafeguardEvidence: Boolean(body.hasSafeguardEvidence),
      isDemoData: false,
    });
    await req.carbonCommitJson!(200, { projectId: req.params.id, ...result });
  })
);

carbonRouter.post(
  '/projects/:id/decisions',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { decision: oneOf('GO', 'HOLD', 'NO_GO'), reason: isRequiredText, expectedVersion: isNonNegInt },
      ['decision', 'reason', 'expectedVersion']
    );
    const pRes = await client.query<{ id: string; created_by: string; version: number; status: string }>(
      `SELECT id, created_by, version, status FROM carbon_projects WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Proyek tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(pRes.rows[0].version, Number(body.expectedVersion), 'Project');
    assertMakerChecker(pRes.rows[0].created_by, user.id, 'keputusan eligibility proyek');
    const nextStatus = body.decision === 'GO' ? 'PREPARATION' : body.decision === 'HOLD' ? 'HOLD' : 'REJECTED';
    await client.query(
      `UPDATE carbon_projects
       SET status = $3, eligibility_decision = $4, eligibility_reason = $5, eligibility_decided_by = $6, eligibility_decided_at = now(), version = version + 1
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, nextStatus, body.decision, body.reason, user.id]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, decision: body.decision, status: nextStatus, version: pRes.rows[0].version + 1 });
  })
);

// --- Source Lots, Allocations, Historical Dry-Run & Outcome Receipts ---
carbonRouter.get(
  '/sources',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER'] as const;
    const grants = await assertCarbonAccess(client, user, [...caps]);
    const scopedProjectIds = resolveScopedProjectIds(user, grants, [...caps]);
    const limit = parsePaginationLimit(req.query.limit);
    const siteId = typeof req.query.siteId === 'string' && isUuid(req.query.siteId) ? req.query.siteId : null;
    const statusFilter =
      typeof req.query.status === 'string' && ['CANDIDATE', 'NEEDS_EVIDENCE', 'EXCLUDED', 'FROZEN'].includes(req.query.status)
        ? req.query.status
        : null;

    const params: unknown[] = [user.tenantId];
    const clauses = ['l.tenant_id = $1'];
    if (siteId) {
      params.push(siteId);
      clauses.push(`l.facility_id = $${params.length}::uuid`);
    }
    if (statusFilter) {
      params.push(statusFilter);
      clauses.push(`l.eligibility_status = $${params.length}`);
    }
    if (scopedProjectIds !== null) {
      params.push(scopedProjectIds);
      clauses.push(
        `EXISTS (SELECT 1 FROM carbon_project_sites ps WHERE ps.tenant_id = l.tenant_id AND ps.facility_id = l.facility_id AND ps.project_id = ANY($${params.length}::uuid[]))`
      );
    }
    params.push(limit);

    const lots = await client.query(
      `SELECT l.id, l.facility_id AS "facilityId", l.source_kind AS "sourceKind", l.source_id AS "sourceId",
              l.revision, l.physical_lot_key AS "physicalLotKey", l.observed_at AS "observedAt",
              l.quantity_gram::text AS "quantityGram", l.waste_category AS "wasteCategory",
              l.quality_status AS "qualityStatus", l.eligibility_status AS "eligibilityStatus",
              l.is_frozen AS "isFrozen", l.snapshot_hash AS "snapshotHash",
              COALESCE((SELECT SUM(a.quantity_gram) FROM carbon_source_allocations a WHERE a.tenant_id = l.tenant_id AND a.lot_id = l.id AND a.status = 'ACTIVE'), 0)::text AS "allocatedGram"
       FROM carbon_source_lots l WHERE ${clauses.join(' AND ')} ORDER BY l.observed_at DESC LIMIT $${params.length}`,
      params
    );
    await req.carbonCommitJson!(200, { sources: lots.rows });
  })
);

carbonRouter.get(
  '/sources/historical-dry-run',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER']);
    const stateRes = await client.query(`SELECT state, entity_version FROM societ_tenant_state WHERE tenant_id = $1`, [user.tenantId]);
    const repo = await loadEntities(client, user.tenantId, stateRes.rows[0]);
    const mapRes = await client.query<{ facility_id: string; source_kind: string; legacy_id: string; status: string }>(
      `SELECT facility_id, source_kind, legacy_id, status FROM carbon_source_mappings WHERE tenant_id = $1`,
      [user.tenantId]
    );
    const scan = scanOperationalSourcesForCarbon(
      user.tenantId,
      {
        weighings: repo.getWeighings(),
        batches: repo.getBatches(),
        residueTransfers: repo.getResidueTransfers(),
        bankTransactions: repo.getWasteBankTransactions(),
        materialSales: repo.getMaterialSales(),
      },
      mapRes.rows.map((m) => ({
        facilityId: m.facility_id,
        sourceKind: m.source_kind,
        legacyId: m.legacy_id,
        status: m.status,
      }))
    );
    await req.carbonCommitJson!(200, scan.report);
  })
);

carbonRouter.post(
  '/sources/:id/allocations',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        destinationActivityId: isShortText,
        destinationKind: oneOf('COMPOST_BATCH', 'MAGGOT_BATCH', 'RESIDUE_TRANSFER', 'MATERIAL_SALE', 'PROJECT_PERIOD', 'EXCLUSION'),
        quantityGram: isIntStrOrNum,
        scope: isShortText,
        notes: isText,
      },
      ['destinationActivityId', 'destinationKind', 'quantityGram']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    // Trigger trg_carbon_guard_lot_overallocation enforces FOR UPDATE lock & rejects over-allocation (23514)
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_source_allocations (tenant_id, id, lot_id, destination_activity_id, destination_kind, quantity_gram, status, scope, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,'ACTIVE',$7,$8,$9)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.destinationActivityId,
        body.destinationKind,
        String(body.quantityGram),
        body.scope ?? 'PRIMARY',
        body.notes ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, lotId: req.params.id, status: 'ACTIVE', quantityGram: String(body.quantityGram) });
  })
);

carbonRouter.post(
  '/sources/:id/reviews',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { qualityStatus: oneOf('APPROVED', 'EXCLUDED', 'NEEDS_EVIDENCE'), eligibilityStatus: oneOf('CANDIDATE', 'NEEDS_EVIDENCE', 'EXCLUDED') },
      ['qualityStatus', 'eligibilityStatus']
    );
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const upd = await client.query(
      `UPDATE carbon_source_lots SET quality_status = $3, eligibility_status = $4
       WHERE tenant_id = $1 AND id = $2 AND is_frozen = false RETURNING id`,
      [user.tenantId, req.params.id, body.qualityStatus, body.eligibilityStatus]
    );
    if (!upd.rowCount) {
      await req.carbonCommitJson!(409, { error: 'Sumber tidak ditemukan atau sudah berstatus FROZEN' });
      return;
    }
    await req.carbonCommitJson!(200, { id: req.params.id, ...body });
  })
);

carbonRouter.post(
  '/sources/:id/corrections',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { quantityGram: isIntStrOrNum, reason: isRequiredText }, ['quantityGram', 'reason']);
    const origRes = await client.query<{
      id: string;
      facility_id: string;
      source_kind: string;
      source_id: string;
      revision: number;
      physical_lot_key: string;
      observed_at: string;
      waste_category: string;
      quantity_gram: string;
    }>(`SELECT * FROM carbon_source_lots WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [user.tenantId, req.params.id]);
    if (!origRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Source lot tidak ditemukan' });
      return;
    }
    const orig = origRes.rows[0];
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER'], { facilityId: orig.facility_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const nextRevRes = await client.query<{ next_rev: number }>(
      `SELECT COALESCE(MAX(revision), 0) + 1 AS next_rev FROM carbon_source_lots WHERE tenant_id = $1 AND source_kind = $2 AND source_id = $3`,
      [user.tenantId, orig.source_kind, orig.source_id]
    );
    const nextRev = Number(nextRevRes.rows[0].next_rev);
    const newId = randomUUID();
    const newHash = sha256Hex(canonicalJson({ sourceId: orig.source_id, revision: nextRev, quantityGram: String(body.quantityGram), reason: body.reason }));
    await client.query(
      `INSERT INTO carbon_source_lots
         (tenant_id, id, facility_id, source_kind, source_id, revision, physical_lot_key, observed_at, quantity_gram, waste_category, quality_status, eligibility_status, is_frozen, snapshot_hash, supersedes_lot_id, metadata)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'UNREVIEWED','NEEDS_EVIDENCE',false,$11,$12,$13::jsonb)`,
      [
        user.tenantId,
        newId,
        orig.facility_id,
        orig.source_kind,
        orig.source_id,
        nextRev,
        orig.physical_lot_key,
        orig.observed_at,
        String(body.quantityGram),
        orig.waste_category,
        newHash,
        orig.id,
        JSON.stringify({ correctionReason: body.reason }),
      ]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'SOURCE_LOT_CORRECTED_APPEND',
      entityType: 'SourceLot',
      entityId: newId,
      entityVersion: nextRev,
      beforeObj: { id: orig.id, quantityGram: orig.quantity_gram, revision: orig.revision },
      afterObj: { id: newId, quantityGram: String(body.quantityGram), revision: nextRev },
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id: newId, supersedesLotId: orig.id, revision: nextRev, snapshotHash: newHash });
  })
);

carbonRouter.post(
  '/outcome-receipts',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        lotId: isUuid,
        activityId: isShortText,
        receiverId: isShortText,
        receiverName: isShortText,
        receiptNo: isShortText,
        endTreatment: oneOf('COMPOST_SOIL_APPLICATION', 'COMPOST_SALE', 'RECYCLER_PROCESSED', 'TPA_LANDFILL_DISPOSAL', 'OTHER_VERIFIED'),
        receivedGram: isIntStrOrNum,
        receivedAt: isIsoTimestamp,
        evidenceId: isUuid,
      },
      ['activityId', 'receiverId', 'receiverName', 'receiptNo', 'endTreatment', 'receivedGram', 'receivedAt']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_outcome_receipts
         (tenant_id, id, lot_id, activity_id, receiver_id, receiver_name, receipt_no, end_treatment, received_gram, received_at, evidence_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        user.tenantId,
        id,
        body.lotId ?? null,
        body.activityId,
        body.receiverId,
        body.receiverName,
        body.receiptNo,
        body.endTreatment,
        String(body.receivedGram),
        body.receivedAt,
        body.evidenceId ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, receiptNo: body.receiptNo });
  })
);

// --- Reconciliation, Audit & Worker Health ---
carbonRouter.get(
  '/reconciliation',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER', 'FINANCE_APPROVER', 'MARKET_RECONCILER', 'REGISTRY_OPERATOR']);
    const unitDrift = await client.query(
      `SELECT id, official_serial_key AS "officialSerialKey", original_qty::text AS "originalQty",
              (available_qty + reserved_qty + transferred_qty + retired_qty + revoked_qty)::text AS "sumQty"
       FROM carbon_unit_lots
       WHERE tenant_id = $1 AND original_qty <> available_qty + reserved_qty + transferred_qty + retired_qty + revoked_qty`,
      [user.tenantId]
    );
    const overAllocated = await client.query(
      `SELECT l.id, l.quantity_gram::text AS "quantityGram", SUM(a.quantity_gram)::text AS "allocatedGram"
       FROM carbon_source_lots l
       JOIN carbon_source_allocations a ON (a.tenant_id, a.lot_id) = (l.tenant_id, l.id) AND a.status = 'ACTIVE'
       WHERE l.tenant_id = $1
       GROUP BY l.id, l.quantity_gram
       HAVING SUM(a.quantity_gram) > l.quantity_gram`,
      [user.tenantId]
    );
    const registryHealth = await createRegistryAdapter().health();
    const exchangeHealth = await createExchangeAdapter().health();
    await req.carbonCommitJson!(200, {
      balanced: unitDrift.rowCount === 0 && overAllocated.rowCount === 0,
      unitLedgerDrift: unitDrift.rows,
      overAllocatedLots: overAllocated.rows,
      providers: { registry: registryHealth, exchange: exchangeHealth },
    });
  })
);

carbonRouter.get(
  '/audit',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'MRV_REVIEWER', 'FINANCE_APPROVER', 'VERIFIER'] as const;
    const grants = await assertCarbonAccess(client, user, [...caps]);
    const scopedProjectIds = resolveScopedProjectIds(user, grants, [...caps]);
    const limit = parsePaginationLimit(req.query.limit);
    const cursor = typeof req.query.cursor === 'string' && /^\d+$/.test(req.query.cursor) ? req.query.cursor : null;

    const params: unknown[] = [user.tenantId];
    const clauses = ['tenant_id = $1'];
    if (scopedProjectIds !== null) {
      params.push(scopedProjectIds);
      clauses.push(`project_id = ANY($${params.length}::uuid[])`);
    }
    if (cursor) {
      params.push(cursor);
      clauses.push(`id < $${params.length}::bigint`);
    }
    params.push(limit);

    const rows = await client.query(
      `SELECT id::text, project_id AS "projectId", actor_id AS "actorId", actor_role AS "actorRole",
              action, entity_type AS "entityType", entity_id AS "entityId", entity_version AS "entityVersion",
              before_hash AS "beforeHash", after_hash AS "afterHash", reason, correlation_id AS "correlationId",
              event_digest AS "eventDigest", created_at AS "createdAt"
       FROM carbon_audit_events WHERE ${clauses.join(' AND ')} ORDER BY id DESC LIMIT $${params.length}`,
      params
    );
    const nextCursor = rows.rows.length === limit ? rows.rows[rows.rows.length - 1].id : null;
    await req.carbonCommitJson!(200, { events: rows.rows, nextCursor });
  })
);

carbonRouter.get(
  '/jobs',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    const outboxStats = await client.query(
      `SELECT status, COUNT(*)::int AS count FROM carbon_operational_outbox WHERE tenant_id = $1 GROUP BY status`,
      [user.tenantId]
    );
    const jobStats = await client.query(
      `SELECT state, COUNT(*)::int AS count FROM carbon_integration_jobs WHERE tenant_id = $1 GROUP BY state`,
      [user.tenantId]
    );
    await req.carbonCommitJson!(200, { outbox: outboxStats.rows, integrationJobs: jobStats.rows });
  })
);

// Mount sub-routers
carbonRouter.use('/evidence', evidenceRouter);
carbonRouter.use('/', carbonMrvRouter);
carbonRouter.use('/', carbonMarketRouter);
