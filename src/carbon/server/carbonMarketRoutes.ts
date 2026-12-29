import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { isCarbonFinanceEnabled, isCarbonMarketEnabled, isCarbonRegistryEnabled } from '../config.ts';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit, postCarbonFinanceBridge, postUnitMovement } from '../db/carbonRepository.ts';
import { createRegistryAdapter } from '../adapters/registryAdapter.ts';
import { createExchangeAdapter } from '../adapters/exchangeAdapter.ts';
import { addDec, canonicalJson, formatDecimal, parseDecimal, sha256Hex } from '../domain/decimal.ts';
import { validateClaimRequest } from '../domain/claims.ts';
import { assertExpectedVersion, assertIssuanceTransition, assertListingTransition, assertMakerChecker, assertPayoutTransition, assertTradeTransition } from '../domain/projectState.ts';
import { allocateRevenueRp, validateBenefitSplits } from '../domain/revenueSharing.ts';
import { validateSettlementMath } from '../domain/settlement.ts';
import { buildNonOfficialAiSuggestion } from '../domain/aiGuard.ts';
import type { CarbonBenefitSplit } from '../types.ts';
import { assertCarbonAccess, isBuyerOnlyActor, loadActiveGrants, resolveScopedProjectIds } from './carbonAuth.ts';
import {
  arrOf,
  assertBodySchema,
  isIntStrOrNum,
  isIsoDate,
  isNonNegInt,
  isObj,
  isPosDecimalStr,
  isPosInt,
  isRequiredText,
  isShortText,
  isText,
  isUuid,
  oneOf,
} from './carbonPolicy.ts';
import { carbonHandler } from './carbonHandler.ts';

export const carbonMarketRouter = Router({ caseSensitive: true, strict: true });

// --- Aggregation Groups (P2) ---
carbonMarketRouter.post(
  '/groups',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        name: isShortText,
        leadProponent: isShortText,
        termsSummary: isRequiredText,
        eligibilityScope: isRequiredText,
        methodologyVersionId: isUuid,
      },
      ['name', 'leadProponent', 'termsSummary', 'eligibilityScope']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_aggregation_groups (tenant_id, id, name, lead_proponent, terms_summary, eligibility_scope, methodology_version_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [user.tenantId, id, body.name, body.leadProponent, body.termsSummary, body.eligibilityScope, body.methodologyVersionId ?? null, user.id]
    );
    await req.carbonCommitJson!(201, { id, groupingApprovalStatus: 'PENDING' });
  })
);

carbonMarketRouter.post(
  '/groups/:id/approve',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { decision: oneOf('APPROVED', 'REJECTED'), reason: isRequiredText }, ['decision', 'reason']);
    const gRes = await client.query<{ id: string; created_by: string; methodology_version_id: string | null }>(
      `SELECT id, created_by, methodology_version_id FROM carbon_aggregation_groups WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!gRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Grup agregasi tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(gRes.rows[0].created_by, user.id, 'persetujuan grup agregasi');
    if (body.decision === 'APPROVED') {
      if (!gRes.rows[0].methodology_version_id) {
        await req.carbonCommitJson!(409, { error: 'Grup agregasi wajib memiliki metodologi APPROVED sebelum disetujui' });
        return;
      }
      const mv = await client.query<{ status: string }>(
        `SELECT status FROM carbon_method_versions WHERE tenant_id = $1 AND id = $2`,
        [user.tenantId, gRes.rows[0].methodology_version_id]
      );
      if (mv.rows[0]?.status !== 'APPROVED') {
        await req.carbonCommitJson!(409, { error: 'Versi metodologi grup belum berstatus APPROVED' });
        return;
      }
    }
    await client.query(
      `UPDATE carbon_aggregation_groups SET grouping_approval_status = $3, approved_by = $4, approved_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.decision, user.id]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, groupingApprovalStatus: body.decision });
  })
);

carbonMarketRouter.post(
  '/groups/:id/memberships',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        projectId: isUuid,
        facilityId: isUuid,
        consentEvidenceId: isUuid,
        effectiveFrom: isIsoDate,
        effectiveTo: isIsoDate,
      },
      ['projectId', 'facilityId', 'effectiveFrom']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER'], { projectId: String(body.projectId) });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (!body.consentEvidenceId) {
      await req.carbonCommitJson!(422, { error: 'Bukti consent peserta (consentEvidenceId) wajib untuk keanggotaan agregasi' });
      return;
    }
    const gRes = await client.query<{ grouping_approval_status: string; methodology_version_id: string | null }>(
      `SELECT grouping_approval_status, methodology_version_id FROM carbon_aggregation_groups WHERE tenant_id = $1 AND id = $2 FOR SHARE`,
      [user.tenantId, req.params.id]
    );
    if (!gRes.rowCount || gRes.rows[0].grouping_approval_status !== 'APPROVED' || !gRes.rows[0].methodology_version_id) {
      await req.carbonCommitJson!(409, { error: 'Grup agregasi belum APPROVED atau metodologi belum ditetapkan' });
      return;
    }
    const overlap = await client.query(
      `SELECT id FROM carbon_aggregation_members
       WHERE tenant_id = $1 AND facility_id = $2 AND status <> 'WITHDRAWN'
         AND daterange(effective_from, COALESCE(effective_to, '9999-12-31'::date), '[]')
             && daterange($3::date, COALESCE($4::date, '9999-12-31'::date), '[]')`,
      [user.tenantId, body.facilityId, body.effectiveFrom, body.effectiveTo ?? null]
    );
    if (overlap.rowCount && overlap.rowCount > 0) {
      await req.carbonCommitJson!(409, { error: 'Fasilitas sudah tergabung pada grup agregasi aktif di periode yang tumpang-tindih' });
      return;
    }
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_aggregation_members (tenant_id, id, group_id, project_id, facility_id, consent_evidence_id, effective_from, effective_to, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDING',$9)`,
      [user.tenantId, id, req.params.id, body.projectId, body.facilityId, body.consentEvidenceId, body.effectiveFrom, body.effectiveTo ?? null, user.id]
    );
    await req.carbonCommitJson!(201, { id, groupId: req.params.id, status: 'PENDING' });
  })
);

// --- Registry (SRUK manual-first) ---
carbonMarketRouter.post(
  '/projects/:id/registry-records',
  carbonHandler(async (req, res) => {
    if (!isCarbonRegistryEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Registry Carbon belum diaktifkan (SOCIET_CARBON_REGISTRY_ENABLED=false)' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        registrySystem: isShortText,
        officialProjectRef: isShortText,
        evidenceId: isUuid,
        notes: isText,
      },
      ['registrySystem', 'officialProjectRef']
    );
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'PROJECT_MANAGER'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;

    const adapter = createRegistryAdapter();
    const staged = await adapter.importEvidence(String(body.officialProjectRef));
    const payloadHash = sha256Hex(canonicalJson({ projectId: req.params.id, ...body }));
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_registry_records
         (tenant_id, id, project_id, registry_system, official_project_ref, lifecycle_status, evidence_id, payload_hash, submitted_by, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.registrySystem,
        body.officialProjectRef,
        staged.status,
        body.evidenceId ?? null,
        payloadHash,
        user.id,
        body.notes ?? null,
      ]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: req.params.id,
      actorId: user.id,
      actorRole: user.role,
      action: 'REGISTRY_RECORD_STAGED',
      entityType: 'RegistryRecord',
      entityId: id,
      afterObj: { registrySystem: body.registrySystem, officialProjectRef: body.officialProjectRef, status: staged.status },
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, {
      id,
      stagingId: staged.stagingId,
      lifecycleStatus: staged.status,
      warnings: staged.warnings,
      version: 1,
    });
  })
);

carbonMarketRouter.post(
  '/registry-records/:id/confirm',
  carbonHandler(async (req, res) => {
    if (!isCarbonRegistryEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Registry Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        status: oneOf('REGISTERED', 'DISPUTED', 'REVOKED', 'REJECTED'),
        evidenceId: isUuid,
        expectedVersion: isNonNegInt,
        reason: isRequiredText,
      },
      ['status', 'expectedVersion', 'reason']
    );
    const recRes = await client.query<{ id: string; project_id: string; submitted_by: string; version: number; evidence_id: string | null }>(
      `SELECT id, project_id, submitted_by, version, evidence_id FROM carbon_registry_records WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!recRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Catatan registry tidak ditemukan' });
      return;
    }
    const rec = recRes.rows[0];
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'MRV_REVIEWER'], { projectId: rec.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(rec.version, Number(body.expectedVersion), 'RegistryRecord');
    assertMakerChecker(rec.submitted_by, user.id, 'konfirmasi registry resmi');
    if (body.status === 'REGISTERED' && !body.evidenceId && !rec.evidence_id) {
      await req.carbonCommitJson!(422, { error: 'Dokumen bukti resmi registry wajib dilampirkan untuk status REGISTERED' });
      return;
    }
    await client.query(
      `UPDATE carbon_registry_records
       SET lifecycle_status = $3, reviewer_id = $4, evidence_id = COALESCE($5, evidence_id), confirmed_at = now(), version = version + 1
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, rec.id, body.status, user.id, body.evidenceId ?? null]
    );
    if (body.status === 'REGISTERED') {
      await client.query(`UPDATE carbon_projects SET status = 'REGISTERED', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        rec.project_id,
      ]);
    }
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: rec.project_id,
      actorId: user.id,
      actorRole: user.role,
      action: `REGISTRY_${String(body.status)}`,
      entityType: 'RegistryRecord',
      entityId: rec.id,
      entityVersion: rec.version + 1,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: rec.id, lifecycleStatus: body.status, version: rec.version + 1 });
  })
);

// --- Issuances & Unit Ledger ---
carbonMarketRouter.post(
  '/projects/:id/issuances',
  carbonHandler(async (req, res) => {
    if (!isCarbonRegistryEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Registry Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        registryRecordId: isUuid,
        reportId: isUuid,
        issuingAuthority: isShortText,
        certificateRef: isShortText,
        vintage: isPosInt,
        issueDate: isIsoDate,
        eligibleQuantity: isPosDecimalStr,
        restrictions: isText,
        officialEvidenceId: isUuid,
      },
      ['registryRecordId', 'reportId', 'issuingAuthority', 'certificateRef', 'vintage', 'issueDate', 'eligibleQuantity', 'officialEvidenceId']
    );
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'PROJECT_MANAGER'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;

    const repRes = await client.query<{ status: string }>(`SELECT status FROM carbon_mrv_reports WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      body.reportId,
    ]);
    if (!repRes.rowCount || repRes.rows[0].status !== 'VERIFIED') {
      await req.carbonCommitJson!(409, { error: 'Penerbitan resmi hanya dapat diajukan dari laporan MRV berstatus VERIFIED' });
      return;
    }
    const regRes = await client.query<{ registry_system: string; lifecycle_status: string }>(
      `SELECT registry_system, lifecycle_status FROM carbon_registry_records WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, body.registryRecordId]
    );
    if (!regRes.rowCount || regRes.rows[0].lifecycle_status !== 'REGISTERED') {
      await req.carbonCommitJson!(409, { error: 'Catatan registry proyek belum berstatus REGISTERED' });
      return;
    }

    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_issuances
         (tenant_id, id, project_id, registry_record_id, registry_system, report_id, issuing_authority, certificate_ref, vintage, issue_date, eligible_quantity, restrictions, official_evidence_id, status, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::numeric,$12,$13,'PENDING_REGISTRY',$14)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.registryRecordId,
        regRes.rows[0].registry_system,
        body.reportId,
        body.issuingAuthority,
        body.certificateRef,
        body.vintage,
        body.issueDate,
        body.eligibleQuantity,
        body.restrictions ?? null,
        body.officialEvidenceId,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, status: 'PENDING_REGISTRY', version: 1 });
  })
);

carbonMarketRouter.post(
  '/issuances/:id/confirm',
  carbonHandler(async (req, res) => {
    if (!isCarbonRegistryEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Registry Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        officialSerialKey: isShortText,
        accountRef: isShortText,
        expectedVersion: isNonNegInt,
        reason: isRequiredText,
      },
      ['officialSerialKey', 'accountRef', 'expectedVersion', 'reason']
    );
    const issRes = await client.query<{
      id: string;
      project_id: string;
      registry_system: string;
      vintage: number;
      eligible_quantity: string;
      status: string;
      submitted_by: string;
      restrictions: string | null;
      version: number;
      certificate_ref: string;
    }>(`SELECT * FROM carbon_issuances WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [user.tenantId, req.params.id]);
    if (!issRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Pengajuan penerbitan tidak ditemukan' });
      return;
    }
    const iss = issRes.rows[0];
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'PROJECT_MANAGER', 'MRV_REVIEWER'], { projectId: iss.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(iss.version, Number(body.expectedVersion), 'Issuance');
    assertIssuanceTransition(iss.status as 'PENDING_REGISTRY', 'CONFIRMED');
    assertMakerChecker(iss.submitted_by, user.id, 'konfirmasi penerbitan unit resmi');

    await client.query(
      `UPDATE carbon_issuances SET status = 'CONFIRMED', confirmed_by = $3, confirmed_at = now(), version = version + 1
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, iss.id, user.id]
    );
    const lotId = randomUUID();
    await client.query(
      `INSERT INTO carbon_unit_lots
         (tenant_id, id, issuance_id, registry_system, official_serial_key, vintage, account_ref, original_qty, available_qty, status, restrictions)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::numeric,$8::numeric,'AVAILABLE',$9)`,
      [user.tenantId, lotId, iss.id, iss.registry_system, body.officialSerialKey, iss.vintage, body.accountRef, iss.eligible_quantity, iss.restrictions]
    );
    await client.query(
      `INSERT INTO carbon_unit_events
         (tenant_id, id, lot_id, movement_type, qty, to_account, external_ref, posted_by, idempotency_key, notes)
       VALUES ($1,$2,$3,'ISSUE_IN',$4::numeric,$5,$6,$7,$8,$9)`,
      [user.tenantId, randomUUID(), lotId, iss.eligible_quantity, body.accountRef, iss.certificate_ref, user.id, `issue:${iss.id}`, body.reason]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: iss.project_id,
      actorId: user.id,
      actorRole: user.role,
      action: 'ISSUANCE_CONFIRMED',
      entityType: 'Issuance',
      entityId: iss.id,
      afterObj: { lotId, officialSerialKey: body.officialSerialKey, qty: iss.eligible_quantity },
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { issuanceId: iss.id, status: 'CONFIRMED', unitLotId: lotId, version: iss.version + 1 });
  })
);

carbonMarketRouter.post(
  '/issuances/:id/revoke',
  carbonHandler(async (req, res) => {
    if (!isCarbonRegistryEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Registry Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { expectedVersion: isNonNegInt, reason: isRequiredText, officialEvidenceId: isUuid },
      ['expectedVersion', 'reason']
    );
    const issRes = await client.query<{ id: string; project_id: string; status: string; version: number; certificate_ref: string }>(
      `SELECT id, project_id, status, version, certificate_ref FROM carbon_issuances WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!issRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Penerbitan tidak ditemukan' });
      return;
    }
    const iss = issRes.rows[0];
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'MRV_REVIEWER'], { projectId: iss.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(iss.version, Number(body.expectedVersion), 'Issuance');
    assertIssuanceTransition(iss.status as 'CONFIRMED', 'REVOKED');

    const lotsRes = await client.query<{ id: string; available_qty: string; reserved_qty: string }>(
      `SELECT id, available_qty::text, reserved_qty::text FROM carbon_unit_lots WHERE tenant_id = $1 AND issuance_id = $2 FOR UPDATE`,
      [user.tenantId, iss.id]
    );
    for (const lot of lotsRes.rows) {
      const rem = addDec(parseDecimal(lot.available_qty), parseDecimal(lot.reserved_qty));
      if (rem > 0n) {
        await postUnitMovement(client, {
          tenantId: user.tenantId,
          lotId: lot.id,
          movementType: 'REVOKE',
          qty: formatDecimal(rem),
          externalRef: iss.certificate_ref,
          postedBy: user.id,
          idempotencyKey: `revoke_iss:${iss.id}:${lot.id}`,
          notes: String(body.reason),
        });
      }
      await client.query(`UPDATE carbon_unit_lots SET status = 'REVOKED', updated_at = now() WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        lot.id,
      ]);
    }
    await client.query(`UPDATE carbon_issuances SET status = 'REVOKED', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      iss.id,
    ]);
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: iss.project_id,
      actorId: user.id,
      actorRole: user.role,
      action: 'ISSUANCE_REVOKED',
      entityType: 'Issuance',
      entityId: iss.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: iss.id, status: 'REVOKED', version: iss.version + 1 });
  })
);

carbonMarketRouter.post(
  '/units/:id/freeze',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { action: oneOf('FREEZE', 'UNFREEZE'), reason: isRequiredText },
      ['action', 'reason']
    );
    const lRes = await client.query<{ project_id: string }>(
      `SELECT i.project_id FROM carbon_unit_lots u JOIN carbon_issuances i ON (i.tenant_id, i.id) = (u.tenant_id, u.issuance_id)
       WHERE u.tenant_id = $1 AND u.id = $2`,
      [user.tenantId, req.params.id]
    );
    if (!lRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Unit lot tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'MRV_REVIEWER'], { projectId: lRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const mv = await postUnitMovement(client, {
      tenantId: user.tenantId,
      lotId: req.params.id,
      movementType: body.action as 'FREEZE' | 'UNFREEZE',
      qty: '0',
      postedBy: user.id,
      idempotencyKey: `unit_${String(body.action)}:${req.params.id}:${req.carbonIdempotencyKey}`,
      notes: String(body.reason),
    });
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: lRes.rows[0].project_id,
      actorId: user.id,
      actorRole: user.role,
      action: `UNIT_${String(body.action)}`,
      entityType: 'UnitLot',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { lot: mv.lot, eventId: mv.eventId });
  })
);

carbonMarketRouter.get(
  '/units',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'REGISTRY_OPERATOR', 'MARKET_RECONCILER', 'FINANCE_APPROVER', 'VERIFIER'] as const;
    const grants = await assertCarbonAccess(client, user, [...caps]);
    const scopedProjectIds = resolveScopedProjectIds(user, grants, [...caps]);
    const lots =
      scopedProjectIds === null
        ? await client.query(
            `SELECT id, issuance_id AS "issuanceId", registry_system AS "registrySystem", official_serial_key AS "officialSerialKey",
                    vintage, account_ref AS "accountRef", original_qty::text AS "originalQty", available_qty::text AS "availableQty",
                    reserved_qty::text AS "reservedQty", transferred_qty::text AS "transferredQty", retired_qty::text AS "retiredQty",
                    revoked_qty::text AS "revokedQty", status, restrictions, version
             FROM carbon_unit_lots WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
            [user.tenantId]
          )
        : await client.query(
            `SELECT u.id, u.issuance_id AS "issuanceId", u.registry_system AS "registrySystem", u.official_serial_key AS "officialSerialKey",
                    u.vintage, u.account_ref AS "accountRef", u.original_qty::text AS "originalQty", u.available_qty::text AS "availableQty",
                    u.reserved_qty::text AS "reservedQty", u.transferred_qty::text AS "transferredQty", u.retired_qty::text AS "retiredQty",
                    u.revoked_qty::text AS "revokedQty", u.status, u.restrictions, u.version
             FROM carbon_unit_lots u
             JOIN carbon_issuances i ON (i.tenant_id, i.id) = (u.tenant_id, u.issuance_id)
             WHERE u.tenant_id = $1 AND i.project_id = ANY($2::uuid[]) ORDER BY u.created_at DESC LIMIT 100`,
            [user.tenantId, scopedProjectIds]
          );
    await req.carbonCommitJson!(200, { units: lots.rows });
  })
);

// --- Retirements & Claims ---
carbonMarketRouter.post(
  '/units/:id/retirements',
  carbonHandler(async (req, res) => {
    if (!isCarbonRegistryEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Registry Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { qty: isPosDecimalStr, beneficiary: isShortText, purpose: isRequiredText, retirementRef: isShortText, officialEvidenceId: isUuid },
      ['qty', 'beneficiary', 'purpose', 'retirementRef']
    );
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_retirements (tenant_id, id, lot_id, qty, beneficiary, purpose, retirement_ref, official_evidence_id, status, submitted_by)
       VALUES ($1,$2,$3,$4::numeric,$5,$6,$7,$8,'PENDING_CONFIRMATION',$9)`,
      [user.tenantId, id, req.params.id, body.qty, body.beneficiary, body.purpose, body.retirementRef, body.officialEvidenceId ?? null, user.id]
    );
    await req.carbonCommitJson!(201, { id, status: 'PENDING_CONFIRMATION' });
  })
);

carbonMarketRouter.post(
  '/retirements/:id/confirm',
  carbonHandler(async (req, res) => {
    if (!isCarbonRegistryEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Registry Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { retiredDate: isIsoDate, officialEvidenceId: isUuid }, ['retiredDate', 'officialEvidenceId']);
    const rRes = await client.query<{
      id: string;
      lot_id: string;
      qty: string;
      retirement_ref: string;
      submitted_by: string;
      status: string;
    }>(`SELECT * FROM carbon_retirements WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [user.tenantId, req.params.id]);
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Pengajuan retirement tidak ditemukan' });
      return;
    }
    const ret = rRes.rows[0];
    await assertCarbonAccess(client, user, ['REGISTRY_OPERATOR', 'MRV_REVIEWER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(ret.submitted_by, user.id, 'konfirmasi retirement resmi');
    const movement = await postUnitMovement(client, {
      tenantId: user.tenantId,
      lotId: ret.lot_id,
      movementType: 'RETIRE',
      qty: ret.qty,
      externalRef: ret.retirement_ref,
      postedBy: user.id,
      idempotencyKey: `retire:${ret.id}`,
      notes: 'Konfirmasi retirement resmi',
    });
    await client.query(
      `UPDATE carbon_retirements SET status = 'CONFIRMED', retired_date = $3, official_evidence_id = $4, confirmed_by = $5, confirmed_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, ret.id, body.retiredDate, body.officialEvidenceId, user.id]
    );
    await req.carbonCommitJson!(200, { id: ret.id, status: 'CONFIRMED', lot: movement.lot, eventId: movement.eventId });
  })
);

carbonMarketRouter.post(
  '/claims',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        projectId: isUuid,
        lotId: isUuid,
        retirementId: isUuid,
        claimType: oneOf('RETIRED_OFFSET', 'REPORTING_ONLY', 'AVOIDED_EMISSIONS_DISCLOSURE'),
        beneficiary: isShortText,
        buyerActorId: isShortText,
        scopeDescription: isRequiredText,
        periodStart: isIsoDate,
        periodEnd: isIsoDate,
        claimCopy: isRequiredText,
      },
      ['projectId', 'claimType', 'beneficiary', 'scopeDescription', 'periodStart', 'periodEnd', 'claimCopy']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'REGISTRY_OPERATOR'], { projectId: String(body.projectId) });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    let retirementConfirmed = false;
    let dupRetirement = false;
    if (body.retirementId) {
      const rr = await client.query<{ status: string }>(`SELECT status FROM carbon_retirements WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        body.retirementId,
      ]);
      retirementConfirmed = rr.rows[0]?.status === 'CONFIRMED';
      const ex = await client.query(`SELECT id FROM carbon_claims WHERE retirement_id = $1 AND claim_type = 'RETIRED_OFFSET' AND status <> 'REVOKED'`, [
        body.retirementId,
      ]);
      dupRetirement = (ex.rowCount ?? 0) > 0;
    }
    const check = validateClaimRequest({
      claimType: body.claimType as 'RETIRED_OFFSET' | 'REPORTING_ONLY' | 'AVOIDED_EMISSIONS_DISCLOSURE',
      retirementId: body.retirementId as string | undefined,
      retirementConfirmed,
      existingRetiredClaimForSameRetirement: dupRetirement,
    });
    if (!check.ok) {
      await req.carbonCommitJson!(409, { error: check.error });
      return;
    }
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_claims
         (tenant_id, id, project_id, lot_id, retirement_id, claim_type, beneficiary, buyer_actor_id, scope_description, period_start, period_end, claim_copy, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PENDING',$13)`,
      [
        user.tenantId,
        id,
        body.projectId,
        body.lotId ?? null,
        body.retirementId ?? null,
        body.claimType,
        body.beneficiary,
        body.buyerActorId ?? null,
        body.scopeDescription,
        body.periodStart,
        body.periodEnd,
        body.claimCopy,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, status: 'PENDING', claimType: body.claimType, disclosureLabel: check.disclosureLabel });
  })
);

carbonMarketRouter.post(
  '/claims/:id/approve',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { decision: oneOf('APPROVED', 'REVOKED'), reason: isRequiredText }, ['decision', 'reason']);
    const cRes = await client.query<{ id: string; project_id: string; created_by: string; status: string }>(
      `SELECT id, project_id, created_by, status FROM carbon_claims WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!cRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Klaim karbon tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER'], { projectId: cRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(cRes.rows[0].created_by, user.id, 'persetujuan klaim karbon');
    await client.query(
      `UPDATE carbon_claims SET status = $3, approved_by = $4, approved_at = now() WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.decision, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: cRes.rows[0].project_id,
      actorId: user.id,
      actorRole: user.role,
      action: body.decision === 'APPROVED' ? 'CLAIM_APPROVED' : 'CLAIM_REVOKED',
      entityType: 'Claim',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: body.decision, approvedBy: user.id });
  })
);

// --- Market Operations (manual-first IDXCarbon) ---
carbonMarketRouter.post(
  '/listings',
  carbonHandler(async (req, res) => {
    if (!isCarbonMarketEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Market Carbon belum diaktifkan (SOCIET_CARBON_MARKET_ENABLED=false)' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { unitLotId: isUuid, qty: isPosDecimalStr, channel: isShortText, evidenceId: isUuid },
      ['unitLotId', 'qty', 'channel']
    );
    await assertCarbonAccess(client, user, ['MARKET_RECONCILER', 'REGISTRY_OPERATOR', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    const mv = await postUnitMovement(client, {
      tenantId: user.tenantId,
      lotId: String(body.unitLotId),
      movementType: 'RESERVE',
      qty: String(body.qty),
      postedBy: user.id,
      idempotencyKey: `list_reserve:${id}`,
      notes: `Reserve untuk listing channel ${String(body.channel)}`,
    });
    await client.query(
      `INSERT INTO carbon_listings (tenant_id, id, unit_lot_id, qty, channel, state, evidence_id, submitted_by)
       VALUES ($1,$2,$3,$4::numeric,$5,'REQUESTED',$6,$7)`,
      [user.tenantId, id, body.unitLotId, body.qty, body.channel, body.evidenceId ?? null, user.id]
    );
    await req.carbonCommitJson!(201, { id, state: 'REQUESTED', lot: mv.lot, version: 1 });
  })
);

carbonMarketRouter.post(
  '/listings/:id/confirm',
  carbonHandler(async (req, res) => {
    if (!isCarbonMarketEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Market Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { providerListingRef: isShortText, evidenceId: isUuid, expectedVersion: isNonNegInt },
      ['providerListingRef', 'evidenceId', 'expectedVersion']
    );
    const lRes = await client.query<{ id: string; state: string; submitted_by: string; version: number }>(
      `SELECT id, state, submitted_by, version FROM carbon_listings WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!lRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Listing tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['MARKET_RECONCILER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(lRes.rows[0].version, Number(body.expectedVersion), 'Listing');
    assertListingTransition(lRes.rows[0].state as 'REQUESTED', 'LISTED');
    assertMakerChecker(lRes.rows[0].submitted_by, user.id, 'konfirmasi listing resmi');
    await client.query(
      `UPDATE carbon_listings SET state = 'LISTED', provider_listing_ref = $3, evidence_id = $4, approved_by = $5, version = version + 1, updated_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.providerListingRef, body.evidenceId, user.id]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, state: 'LISTED', providerListingRef: body.providerListingRef });
  })
);

carbonMarketRouter.post(
  '/listings/:id/release',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText, expectedVersion: isNonNegInt }, ['reason', 'expectedVersion']);
    const lRes = await client.query<{ id: string; unit_lot_id: string; qty: string; state: string; version: number }>(
      `SELECT * FROM carbon_listings WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!lRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Listing tidak ditemukan' });
      return;
    }
    const listing = lRes.rows[0];
    await assertCarbonAccess(client, user, ['MARKET_RECONCILER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(listing.version, Number(body.expectedVersion), 'Listing');
    assertListingTransition(listing.state as 'REQUESTED', 'CANCELLED');
    const mv = await postUnitMovement(client, {
      tenantId: user.tenantId,
      lotId: listing.unit_lot_id,
      movementType: 'RELEASE_RESERVE',
      qty: listing.qty,
      postedBy: user.id,
      idempotencyKey: `list_release:${listing.id}`,
      notes: String(body.reason),
    });
    await client.query(`UPDATE carbon_listings SET state = 'CANCELLED', version = version + 1, updated_at = now() WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      listing.id,
    ]);
    await req.carbonCommitJson!(200, { id: listing.id, state: 'CANCELLED', lot: mv.lot });
  })
);

carbonMarketRouter.post(
  '/trades/import',
  carbonHandler(async (req, res) => {
    if (!isCarbonMarketEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Market Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        listingId: isUuid,
        unitLotId: isUuid,
        provider: isShortText,
        externalTradeId: isShortText,
        buyerParty: isShortText,
        sellerParty: isShortText,
        qty: isPosDecimalStr,
        agreedPriceRp: isIntStrOrNum,
        grossRp: isIntStrOrNum,
        tradeDate: isIsoDate,
        evidenceId: isUuid,
      },
      ['provider', 'externalTradeId', 'buyerParty', 'sellerParty', 'qty', 'agreedPriceRp', 'grossRp', 'tradeDate']
    );
    await assertCarbonAccess(client, user, ['MARKET_RECONCILER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const exchange = createExchangeAdapter();
    const staged = await exchange.importStatement(String(body.externalTradeId));
    const statementHash = sha256Hex(canonicalJson(body));
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_trades
         (tenant_id, id, listing_id, unit_lot_id, provider, external_trade_id, buyer_party, seller_party, qty, agreed_price_rp, gross_rp, trade_date, status, evidence_id, statement_hash, imported_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::numeric,$10,$11,$12,'REPORTED',$13,$14,$15)`,
      [
        user.tenantId,
        id,
        body.listingId ?? null,
        body.unitLotId ?? null,
        body.provider,
        body.externalTradeId,
        body.buyerParty,
        body.sellerParty,
        body.qty,
        String(body.agreedPriceRp),
        String(body.grossRp),
        body.tradeDate,
        body.evidenceId ?? null,
        statementHash,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, {
      id,
      stagingId: staged.stagingId,
      status: 'REPORTED',
      conflicts: staged.conflicts,
      version: 1,
    });
  })
);

carbonMarketRouter.post(
  '/trades/:id/reconcile',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { status: oneOf('MATCHED_EVIDENCE', 'SETTLEMENT_PENDING', 'DISPUTED', 'CANCELLED'), expectedVersion: isNonNegInt },
      ['status', 'expectedVersion']
    );
    const tRes = await client.query<{ id: string; status: string; version: number }>(
      `SELECT id, status, version FROM carbon_trades WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!tRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Trade tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['MARKET_RECONCILER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(tRes.rows[0].version, Number(body.expectedVersion), 'Trade');
    assertTradeTransition(tRes.rows[0].status as 'REPORTED', body.status as 'MATCHED_EVIDENCE');
    await client.query(
      `UPDATE carbon_trades SET status = $3, reconciled_by = $4, reconciled_at = now(), version = version + 1
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.status, user.id]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, status: body.status, version: tRes.rows[0].version + 1 });
  })
);

carbonMarketRouter.post(
  '/trades/:id/settlements',
  carbonHandler(async (req, res) => {
    if (!isCarbonFinanceEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Finance Carbon belum diaktifkan (SOCIET_CARBON_FINANCE_ENABLED=false)' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        grossRp: isIntStrOrNum,
        feeRp: isIntStrOrNum,
        taxRp: isIntStrOrNum,
        netRp: isIntStrOrNum,
        statementRef: isShortText,
        bankProofEvidenceId: isUuid,
        unitTransferRef: isShortText,
      },
      ['grossRp', 'feeRp', 'taxRp', 'netRp', 'statementRef']
    );
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER', 'MARKET_RECONCILER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const math = validateSettlementMath({
      grossRp: BigInt(String(body.grossRp)),
      feeRp: BigInt(String(body.feeRp)),
      taxRp: BigInt(String(body.taxRp)),
      netRp: BigInt(String(body.netRp)),
    });
    if (!math.ok) {
      await req.carbonCommitJson!(422, { error: math.error });
      return;
    }
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_settlements
         (tenant_id, id, trade_id, gross_rp, fee_rp, tax_rp, net_rp, statement_ref, bank_proof_evidence_id, unit_transfer_ref, status, submitted_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'PENDING',$11)`,
      [
        user.tenantId,
        id,
        req.params.id,
        String(body.grossRp),
        String(body.feeRp),
        String(body.taxRp),
        String(body.netRp),
        body.statementRef,
        body.bankProofEvidenceId ?? null,
        body.unitTransferRef ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, status: 'PENDING', netRp: String(body.netRp) });
  })
);

// Confirm settlement + consume reserved unit (if linked) + atomic cashflow bridge posting
carbonMarketRouter.post(
  '/settlements/:id/confirm',
  carbonHandler(async (req, res) => {
    if (!isCarbonFinanceEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Finance Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { settlementDate: isIsoDate, consumeReservedUnit: oneOf('YES', 'NO') },
      ['settlementDate']
    );
    const sRes = await client.query<{
      id: string;
      trade_id: string;
      gross_rp: string;
      fee_rp: string;
      tax_rp: string;
      net_rp: string;
      statement_ref: string;
      status: string;
      submitted_by: string;
    }>(`SELECT * FROM carbon_settlements WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [user.tenantId, req.params.id]);
    if (!sRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Settlement tidak ditemukan' });
      return;
    }
    const settlement = sRes.rows[0];
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (settlement.status === 'CONFIRMED') {
      await req.carbonCommitJson!(409, { error: 'Settlement sudah dikonfirmasi' });
      return;
    }
    assertMakerChecker(settlement.submitted_by, user.id, 'konfirmasi settlement & posting kas');

    const tradeRes = await client.query<{ id: string; unit_lot_id: string | null; qty: string; external_trade_id: string; listing_id: string | null }>(
      `SELECT id, unit_lot_id, qty::text, external_trade_id, listing_id FROM carbon_trades WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, settlement.trade_id]
    );
    const trade = tradeRes.rows[0];

    let unitEventId: string | null = null;
    if (trade?.unit_lot_id) {
      const movementType = body.consumeReservedUnit === 'NO' ? 'TRANSFER_OUT' : 'TRANSFER_OUT_FROM_RESERVE';
      const mv = await postUnitMovement(client, {
        tenantId: user.tenantId,
        lotId: trade.unit_lot_id,
        movementType,
        qty: trade.qty,
        externalRef: settlement.statement_ref,
        postedBy: user.id,
        idempotencyKey: `settle_xfer:${settlement.id}`,
        notes: `Transfer unit settlement trade ${trade.external_trade_id}`,
      });
      unitEventId = mv.eventId;
    }

    await client.query(
      `UPDATE carbon_settlements SET status = 'CONFIRMED', confirmed_by = $3, confirmed_at = now() WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, settlement.id, user.id]
    );
    if (trade) {
      await client.query(`UPDATE carbon_trades SET status = 'SETTLED', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        trade.id,
      ]);
      if (trade.listing_id) {
        await client.query(`UPDATE carbon_listings SET state = 'FILLED', version = version + 1, updated_at = now() WHERE tenant_id = $1 AND id = $2`, [
          user.tenantId,
          trade.listing_id,
        ]);
      }
    }

    // Post NET cash receipt once via atomic same-transaction bridge (never duplicate gross+net)
    const bridge = await postCarbonFinanceBridge(client, {
      tenantId: user.tenantId,
      sourceType: 'SETTLEMENT',
      sourceId: settlement.id,
      accountingEvent: 'NET_RECEIPT',
      category: 'CARBON_SALE_RECEIPT',
      direction: 'INCOME',
      amountRp: BigInt(settlement.net_rp),
      title: `Penerimaan bersih settlement karbon ${settlement.statement_ref}`,
      date: String(body.settlementDate),
      actorId: user.id,
      actorName: user.name,
    });

    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'SETTLEMENT_CONFIRMED_BRIDGED',
      entityType: 'Settlement',
      entityId: settlement.id,
      afterObj: { netRp: settlement.net_rp, bridge, unitEventId },
      correlationId: req.correlationId!,
    });

    await req.carbonCommitJson!(200, {
      id: settlement.id,
      status: 'CONFIRMED',
      netRp: settlement.net_rp,
      unitEventId,
      financeBridge: bridge,
    });
  })
);

// --- Benefit Sharing & Payouts ---
carbonMarketRouter.post(
  '/benefit-rules',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        projectId: isUuid,
        agreementVersion: isShortText,
        effectiveFrom: isIsoDate,
        effectiveTo: isIsoDate,
        splits: arrOf(isObj, 20),
      },
      ['projectId', 'agreementVersion', 'effectiveFrom', 'splits']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER'], { projectId: String(body.projectId) });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const splits = body.splits as unknown as CarbonBenefitSplit[];
    validateBenefitSplits(splits);
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_benefit_rules
         (tenant_id, id, project_id, agreement_version, effective_from, effective_to, splits_json, total_bps, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,10000,'DRAFT',$8)`,
      [user.tenantId, id, body.projectId, body.agreementVersion, body.effectiveFrom, body.effectiveTo ?? null, JSON.stringify(splits), user.id]
    );
    await req.carbonCommitJson!(201, { id, totalBps: 10000, status: 'DRAFT' });
  })
);

carbonMarketRouter.post(
  '/benefit-rules/:id/approve',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const rule = await client.query<{ id: string; created_by: string }>(`SELECT id, created_by FROM carbon_benefit_rules WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!rule.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Aturan bagi hasil tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(rule.rows[0].created_by, user.id, 'persetujuan aturan bagi hasil');
    await client.query(`UPDATE carbon_benefit_rules SET status = 'APPROVED', approved_by = $3, approved_at = now() WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
      user.id,
    ]);
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'APPROVED' });
  })
);

carbonMarketRouter.post(
  '/settlements/:id/allocations',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { ruleId: isUuid }, ['ruleId']);
    const sRes = await client.query<{ id: string; status: string; net_rp: string }>(
      `SELECT id, status, net_rp FROM carbon_settlements WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!sRes.rowCount || sRes.rows[0].status !== 'CONFIRMED') {
      await req.carbonCommitJson!(409, { error: 'Alokasi bagi hasil hanya dapat dihitung untuk settlement berstatus CONFIRMED' });
      return;
    }
    const ruleRes = await client.query<{ id: string; status: string; splits_json: CarbonBenefitSplit[] }>(
      `SELECT id, status, splits_json FROM carbon_benefit_rules WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, body.ruleId]
    );
    if (!ruleRes.rowCount || ruleRes.rows[0].status !== 'APPROVED') {
      await req.carbonCommitJson!(409, { error: 'Aturan bagi hasil belum berstatus APPROVED' });
      return;
    }
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;

    const shares = allocateRevenueRp(BigInt(sRes.rows[0].net_rp), ruleRes.rows[0].splits_json);
    const created: Array<Record<string, unknown>> = [];
    for (const share of shares) {
      const allocId = randomUUID();
      await client.query(
        `INSERT INTO carbon_benefit_allocations (tenant_id, id, settlement_id, rule_id, party_id, party_name, basis_points, amount_rp, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDING')`,
        [user.tenantId, allocId, sRes.rows[0].id, ruleRes.rows[0].id, share.partyId, share.partyName, share.basisPoints, share.amountRp]
      );
      const payoutId = randomUUID();
      if (BigInt(share.amountRp) > 0n) {
        await client.query(
          `INSERT INTO carbon_payouts (tenant_id, id, allocation_id, beneficiary, amount_rp, status, created_by)
           VALUES ($1,$2,$3,$4,$5,'DRAFT',$6)`,
          [user.tenantId, payoutId, allocId, share.partyName, share.amountRp, user.id]
        );
      }
      created.push({ allocationId: allocId, payoutId: BigInt(share.amountRp) > 0n ? payoutId : null, ...share });
    }
    await req.carbonCommitJson!(201, { settlementId: sRes.rows[0].id, distributableRp: sRes.rows[0].net_rp, shares: created });
  })
);

carbonMarketRouter.post(
  '/payouts/:id/approve',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { expectedVersion: isNonNegInt }, ['expectedVersion']);
    const pRes = await client.query<{ id: string; status: string; created_by: string; version: number }>(
      `SELECT id, status, created_by, version FROM carbon_payouts WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Payout tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(pRes.rows[0].version, Number(body.expectedVersion), 'Payout');
    assertPayoutTransition(pRes.rows[0].status as 'DRAFT', 'APPROVED');
    assertMakerChecker(pRes.rows[0].created_by, user.id, 'persetujuan payout');
    await client.query(`UPDATE carbon_payouts SET status = 'APPROVED', approved_by = $3, approved_at = now(), version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
      user.id,
    ]);
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'APPROVED', version: pRes.rows[0].version + 1 });
  })
);

carbonMarketRouter.post(
  '/payouts/:id/confirm',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { paymentRef: isShortText, paidDate: isIsoDate, evidenceId: isUuid, expectedVersion: isNonNegInt },
      ['paymentRef', 'paidDate', 'expectedVersion']
    );
    const pRes = await client.query<{ id: string; allocation_id: string; beneficiary: string; amount_rp: string; status: string; version: number }>(
      `SELECT * FROM carbon_payouts WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Payout tidak ditemukan' });
      return;
    }
    const payout = pRes.rows[0];
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(payout.version, Number(body.expectedVersion), 'Payout');
    assertPayoutTransition(payout.status as 'APPROVED', 'PAID');
    await client.query(
      `UPDATE carbon_payouts SET status = 'PAID', payment_ref = $3, evidence_id = $4, confirmed_by = $5, confirmed_at = now(), version = version + 1
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, payout.id, body.paymentRef, body.evidenceId ?? null, user.id]
    );
    await client.query(`UPDATE carbon_benefit_allocations SET status = 'PAID' WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      payout.allocation_id,
    ]);
    const bridge = await postCarbonFinanceBridge(client, {
      tenantId: user.tenantId,
      sourceType: 'PAYOUT',
      sourceId: payout.id,
      accountingEvent: 'PAID',
      category: 'CARBON_BENEFIT_PAYOUT',
      direction: 'EXPENSE',
      amountRp: BigInt(payout.amount_rp),
      title: `Penyaluran bagi hasil karbon ke ${payout.beneficiary} (${String(body.paymentRef)})`,
      date: String(body.paidDate),
      actorId: user.id,
      actorName: user.name,
    });
    await req.carbonCommitJson!(200, { id: payout.id, status: 'PAID', financeBridge: bridge });
  })
);

carbonMarketRouter.post(
  '/payouts/:id/fail',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText, expectedVersion: isNonNegInt }, ['reason', 'expectedVersion']);
    const pRes = await client.query<{ id: string; status: string; version: number }>(
      `SELECT id, status, version FROM carbon_payouts WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Payout tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(pRes.rows[0].version, Number(body.expectedVersion), 'Payout');
    assertPayoutTransition(pRes.rows[0].status as 'APPROVED', 'FAILED');
    await client.query(
      `UPDATE carbon_payouts SET status = 'FAILED', failure_reason = $3, version = version + 1 WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.reason]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PAYOUT_FAILED',
      entityType: 'Payout',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'FAILED', version: pRes.rows[0].version + 1 });
  })
);

carbonMarketRouter.post(
  '/payouts/:id/retry',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { expectedVersion: isNonNegInt, reason: isRequiredText }, ['expectedVersion', 'reason']);
    const pRes = await client.query<{ id: string; status: string; version: number }>(
      `SELECT id, status, version FROM carbon_payouts WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Payout tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(pRes.rows[0].version, Number(body.expectedVersion), 'Payout');
    assertPayoutTransition(pRes.rows[0].status as 'FAILED', 'DRAFT');
    await client.query(
      `UPDATE carbon_payouts SET status = 'DRAFT', approved_by = NULL, approved_at = NULL, created_by = $3, version = version + 1 WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PAYOUT_RETRY_RESET',
      entityType: 'Payout',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'DRAFT', version: pRes.rows[0].version + 1 });
  })
);

carbonMarketRouter.post(
  '/payouts/:id/reverse',
  carbonHandler(async (req, res) => {
    if (!isCarbonFinanceEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Finance Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { expectedVersion: isNonNegInt, reversalDate: isIsoDate, reason: isRequiredText }, ['expectedVersion', 'reversalDate', 'reason']);
    const pRes = await client.query<{ id: string; allocation_id: string; beneficiary: string; amount_rp: string; status: string; version: number }>(
      `SELECT id, allocation_id, beneficiary, amount_rp, status, version FROM carbon_payouts WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Payout tidak ditemukan' });
      return;
    }
    const payout = pRes.rows[0];
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(payout.version, Number(body.expectedVersion), 'Payout');
    assertPayoutTransition(payout.status as 'PAID', 'REVERSED');
    await client.query(`UPDATE carbon_payouts SET status = 'REVERSED', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      payout.id,
    ]);
    await client.query(`UPDATE carbon_benefit_allocations SET status = 'REVERSED' WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      payout.allocation_id,
    ]);
    const bridge = await postCarbonFinanceBridge(client, {
      tenantId: user.tenantId,
      sourceType: 'PAYOUT',
      sourceId: payout.id,
      accountingEvent: 'REVERSED',
      category: 'CARBON_REFUND_REVERSAL',
      direction: 'INCOME',
      amountRp: BigInt(payout.amount_rp),
      title: `Reversal payout karbon ${payout.beneficiary}: ${String(body.reason)}`,
      date: String(body.reversalDate),
      actorId: user.id,
      actorName: user.name,
    });
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PAYOUT_REVERSED_BRIDGED',
      entityType: 'Payout',
      entityId: payout.id,
      afterObj: { bridge },
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: payout.id, status: 'REVERSED', financeBridge: bridge });
  })
);

carbonMarketRouter.post(
  '/finance/costs',
  carbonHandler(async (req, res) => {
    if (!isCarbonFinanceEnabled()) {
      await req.carbonCommitJson!(503, { error: 'Fitur Finance Carbon belum diaktifkan' });
      return;
    }
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        category: oneOf('CARBON_PROJECT_COST', 'CARBON_VERIFICATION_COST', 'CARBON_EXCHANGE_FEE'),
        title: isShortText,
        amountRp: isIntStrOrNum,
        date: isIsoDate,
        referenceRef: isShortText,
        evidenceId: isUuid,
      },
      ['category', 'title', 'amountRp', 'date', 'referenceRef']
    );
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const costId = randomUUID();
    const bridge = await postCarbonFinanceBridge(client, {
      tenantId: user.tenantId,
      sourceType: 'COST',
      sourceId: costId,
      accountingEvent: String(body.referenceRef),
      category: body.category as 'CARBON_PROJECT_COST' | 'CARBON_VERIFICATION_COST' | 'CARBON_EXCHANGE_FEE',
      direction: 'EXPENSE',
      amountRp: BigInt(String(body.amountRp)),
      title: `${String(body.title)} (${String(body.referenceRef)})`,
      date: String(body.date),
      actorId: user.id,
      actorName: user.name,
    });
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'CARBON_COST_POSTED',
      entityType: 'FinancePosting',
      entityId: bridge.postingId,
      afterObj: { category: body.category, amountRp: String(body.amountRp), bridge },
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id: costId, category: body.category, amountRp: String(body.amountRp), financeBridge: bridge });
  })
);

// --- Corporate ESG Disclosures (privacy-safe, zero household PII) ---
carbonMarketRouter.get(
  '/esg/reports',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const grants = await loadActiveGrants(client, user.tenantId, user.id);
    await assertCarbonAccess(client, user, ['ESG_VIEWER', 'PROJECT_MANAGER', 'FINANCE_APPROVER']);
    const buyerOnly = isBuyerOnlyActor(user, grants);
    const claims = buyerOnly
      ? await client.query(
          `SELECT id, project_id AS "projectId", claim_type AS "claimType", beneficiary, scope_description AS "scopeDescription",
                  period_start AS "periodStart", period_end AS "periodEnd", claim_copy AS "claimCopy", status
           FROM carbon_claims
           WHERE tenant_id = $1 AND status = 'APPROVED' AND buyer_actor_id = $2
           ORDER BY created_at DESC LIMIT 100`,
          [user.tenantId, user.id]
        )
      : await client.query(
          `SELECT id, project_id AS "projectId", claim_type AS "claimType", beneficiary, scope_description AS "scopeDescription",
                  period_start AS "periodStart", period_end AS "periodEnd", claim_copy AS "claimCopy", status
           FROM carbon_claims
           WHERE tenant_id = $1 AND status = 'APPROVED'
           ORDER BY created_at DESC LIMIT 100`,
          [user.tenantId]
        );
    await req.carbonCommitJson!(200, {
      privacyNotice: 'Data agregat tanpa PII rumah tangga, alamat, foto pickup, atau GPS.',
      reports: claims.rows,
    });
  })
);

// --- P3 Optional Non-Authoritative AI Assistant ---
carbonMarketRouter.post(
  '/ai/assist',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { prompt: isRequiredText, projectId: isUuid }, ['prompt']);
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER'], {
      projectId: body.projectId as string | undefined,
    });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const openFindings = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM carbon_qa_findings WHERE tenant_id = $1 AND status = 'OPEN'`,
      [user.tenantId]
    );
    const suggestion = buildNonOfficialAiSuggestion({
      prompt: String(body.prompt),
      missingFields: [],
      openFindingsCount: Number(openFindings.rows[0]?.cnt ?? 0),
      anomalies: [],
    });
    await req.carbonCommitJson!(200, suggestion);
  })
);
