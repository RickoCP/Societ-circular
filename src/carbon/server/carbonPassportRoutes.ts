import { Router } from 'express';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import { assertMakerChecker } from '../domain/projectState.ts';
import { assertCarbonAccess, resolveScopedFacilityIds } from './carbonAuth.ts';
import { requireCarbonFeature } from './carbonFeatureGuard.ts';
import { carbonHandler } from './carbonHandler.ts';
import {
  assertBodySchema,
  isIsoTimestamp,
  isObj,
  isRequiredText,
  isShortText,
  isUuid,
  oneOf,
  parsePaginationLimit,
} from './carbonPolicy.ts';
import {
  createPassportRecord,
  issuePassportToken,
  resolvePassportByToken,
  type PassportObjectKind,
  type PassportTokenScope,
} from '../services/passportService.ts';

export const carbonPassportRouter = Router({ caseSensitive: true, strict: true });
const passportGuard = requireCarbonFeature('PASSPORT');

carbonPassportRouter.get(
  '/passports',
  passportGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'SERVICE_VIEWER', 'VERIFIER'] as const;
    const grants = await assertCarbonAccess(client, user, [...caps], { allowScopedList: true });
    const scopedFacilities = resolveScopedFacilityIds(user, grants, [...caps]);
    const limit = parsePaginationLimit(req.query.limit, 50);

    const rows =
      scopedFacilities === null
        ? await client.query(
            `SELECT id, facility_id AS "facilityId", passport_code AS "passportCode",
                    object_kind AS "objectKind", object_ref AS "objectRef", version, status,
                    summary, created_by AS "createdBy", reviewed_by AS "reviewedBy",
                    reviewed_at AS "reviewedAt", created_at AS "createdAt"
             FROM carbon_passports WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2`,
            [user.tenantId, limit]
          )
        : await client.query(
            `SELECT id, facility_id AS "facilityId", passport_code AS "passportCode",
                    object_kind AS "objectKind", object_ref AS "objectRef", version, status,
                    summary, created_by AS "createdBy", reviewed_by AS "reviewedBy",
                    reviewed_at AS "reviewedAt", created_at AS "createdAt"
             FROM carbon_passports WHERE tenant_id = $1 AND facility_id = ANY($2::uuid[]) ORDER BY created_at DESC LIMIT $3`,
            [user.tenantId, scopedFacilities, limit]
          );
    await req.carbonCommitJson!(200, { passports: rows.rows });
  })
);

carbonPassportRouter.post(
  '/passports',
  passportGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        facilityId: isUuid,
        objectKind: oneOf('WEIGHING', 'BATCH', 'RESIDUE'),
        objectRef: isShortText,
        summary: isObj,
        initialQuantityGram: (v) => typeof v === 'string' && /^\d+$/.test(v),
        occurredAt: isIsoTimestamp,
      },
      ['facilityId', 'objectKind', 'objectRef']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], {
      facilityId: String(body.facilityId),
    });
    if (await tryReplayCarbonIdempotency(req, res)) return;

    const created = await createPassportRecord(client, {
      tenantId: user.tenantId,
      facilityId: String(body.facilityId),
      objectKind: body.objectKind as PassportObjectKind,
      objectRef: String(body.objectRef),
      summary: (body.summary as Record<string, unknown>) ?? {},
      actorId: user.id,
      initialQuantityGram: body.initialQuantityGram ? BigInt(String(body.initialQuantityGram)) : undefined,
      occurredAt: body.occurredAt as string | undefined,
    });

    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PASSPORT_CREATED',
      entityType: 'Passport',
      entityId: created.id,
      afterObj: created,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, created);
  })
);

carbonPassportRouter.post(
  '/passports/resolve',
  passportGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { token: isRequiredText }, ['token']);
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'SERVICE_VIEWER', 'VERIFIER', 'ESG_VIEWER'], {
      allowScopedList: true,
    });
    const resolved = await resolvePassportByToken(client, {
      tenantId: user.tenantId,
      rawToken: String(body.token),
    });
    if (!resolved.ok) {
      await req.carbonCommitJson!(resolved.statusCode, { code: resolved.code, error: resolved.error });
      return;
    }
    await req.carbonCommitJson!(200, resolved);
  })
);

carbonPassportRouter.get(
  '/passports/:id',
  passportGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    if (!isUuid(req.params.id)) {
      await req.carbonCommitJson!(400, { error: 'ID paspor tidak valid' });
      return;
    }
    const pRes = await client.query<{
      id: string;
      facility_id: string;
      passport_code: string;
      object_kind: string;
      object_ref: string;
      version: number;
      status: string;
      summary: Record<string, unknown>;
      created_by: string;
      reviewed_by: string | null;
      reviewed_at: string | null;
      created_at: string;
    }>(`SELECT * FROM carbon_passports WHERE tenant_id = $1 AND id = $2`, [user.tenantId, req.params.id]);
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Paspor tidak ditemukan' });
      return;
    }
    const p = pRes.rows[0];
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'SERVICE_VIEWER', 'VERIFIER'], {
      facilityId: p.facility_id,
    });
    const events = await client.query(
      `SELECT id, event_key AS "eventKey", event_kind AS "eventKind", quantity_gram::text AS "quantityGram",
              occurred_at AS "occurredAt", actor_id AS "actorId", payload, evidence_id AS "evidenceId"
       FROM carbon_passport_events WHERE tenant_id = $1 AND passport_id = $2 ORDER BY occurred_at ASC`,
      [user.tenantId, p.id]
    );
    const tokens = await client.query(
      `SELECT id, scope, service_account_id AS "serviceAccountId", expires_at AS "expiresAt",
              revoked_at AS "revokedAt", revoke_reason AS "revokeReason", created_at AS "createdAt"
       FROM carbon_passport_tokens WHERE tenant_id = $1 AND passport_id = $2 ORDER BY created_at DESC`,
      [user.tenantId, p.id]
    );
    await req.carbonCommitJson!(200, {
      passport: {
        id: p.id,
        facilityId: p.facility_id,
        passportCode: p.passport_code,
        objectKind: p.object_kind,
        objectRef: p.object_ref,
        version: p.version,
        status: p.status,
        summary: p.summary,
        createdBy: p.created_by,
        reviewedBy: p.reviewed_by,
        reviewedAt: p.reviewed_at,
        createdAt: p.created_at,
      },
      events: events.rows,
      tokens: tokens.rows,
    });
  })
);

carbonPassportRouter.post(
  '/passports/:id/tokens',
  passportGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { scope: oneOf('INTERNAL', 'CUSTOMER'), serviceAccountId: isUuid, expiresAt: isIsoTimestamp },
      ['scope', 'expiresAt']
    );
    const pRes = await client.query<{ id: string; facility_id: string }>(
      `SELECT id, facility_id FROM carbon_passports WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Paspor tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { facilityId: pRes.rows[0].facility_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;

    const issued = await issuePassportToken(client, {
      tenantId: user.tenantId,
      passportId: pRes.rows[0].id,
      scope: body.scope as PassportTokenScope,
      serviceAccountId: body.serviceAccountId as string | undefined,
      expiresAt: String(body.expiresAt),
      actorId: user.id,
    });
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PASSPORT_TOKEN_ISSUED',
      entityType: 'PassportToken',
      entityId: issued.id,
      afterObj: { passportId: pRes.rows[0].id, scope: issued.scope, expiresAt: issued.expiresAt },
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, {
      id: issued.id,
      passportId: pRes.rows[0].id,
      token: issued.rawToken,
      scope: issued.scope,
      expiresAt: issued.expiresAt,
      notice: 'Simpan token QR ini sekarang; token mentah tidak disimpan di server.',
    });
  })
);

carbonPassportRouter.post(
  '/passport-tokens/:id/revoke',
  passportGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText }, ['reason']);
    const tRes = await client.query<{ id: string; passport_id: string; revoked_at: string | null; facility_id: string }>(
      `SELECT t.id, t.passport_id, t.revoked_at::text, p.facility_id
       FROM carbon_passport_tokens t
       JOIN carbon_passports p ON (p.tenant_id, p.id) = (t.tenant_id, t.passport_id)
       WHERE t.tenant_id = $1 AND t.id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!tRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Token QR paspor tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER'], { facilityId: tRes.rows[0].facility_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (tRes.rows[0].revoked_at) {
      await req.carbonCommitJson!(200, { id: req.params.id, status: 'REVOKED', alreadyRevoked: true });
      return;
    }
    await client.query(
      `UPDATE carbon_passport_tokens SET revoked_at = now(), revoked_by = $3, revoke_reason = $4
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id, String(body.reason)]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PASSPORT_TOKEN_REVOKED',
      entityType: 'PassportToken',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'REVOKED' });
  })
);

carbonPassportRouter.post(
  '/passports/:id/reviews',
  passportGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { status: oneOf('UNDER_REVIEW', 'APPROVED'), notes: isRequiredText },
      ['status', 'notes']
    );
    const pRes = await client.query<{ id: string; facility_id: string; created_by: string; status: string }>(
      `SELECT id, facility_id, created_by, status FROM carbon_passports WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Paspor tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER'], { facilityId: pRes.rows[0].facility_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(pRes.rows[0].created_by, user.id, 'peninjauan paspor digital sampah');
    await client.query(
      `UPDATE carbon_passports SET status = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.status, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PASSPORT_REVIEWED',
      entityType: 'Passport',
      entityId: req.params.id,
      afterObj: { status: body.status },
      reason: String(body.notes),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: body.status, reviewedBy: user.id });
  })
);
