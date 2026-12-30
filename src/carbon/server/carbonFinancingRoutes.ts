import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import { assertMakerChecker } from '../domain/projectState.ts';
import { assertCarbonAccess } from './carbonAuth.ts';
import { requireCarbonFeature } from './carbonFeatureGuard.ts';
import { carbonHandler } from './carbonHandler.ts';
import {
  arrOf,
  assertBodySchema,
  isIntStrOrNum,
  isIsoDate,
  isIsoTimestamp,
  isRequiredText,
  isShortText,
  isText,
  isUuid,
  oneOf,
} from './carbonPolicy.ts';
import { createFinancingPacketFromAggregates, dispatchFinancingPacket } from '../services/financingService.ts';

import { isCarbonFinancingEnabled, isCarbonPortfolioEnabled } from '../config.ts';
import type { RequestHandler } from 'express';
import type { CarbonRequest } from '../db/carbonTransaction.ts';

export const carbonFinancingRouter = Router({ caseSensitive: true, strict: true });
const financingGuard = requireCarbonFeature('FINANCING');
const consentGuard: RequestHandler = (req, res, next) => {
  if (isCarbonFinancingEnabled() || isCarbonPortfolioEnabled()) {
    next();
    return;
  }
  const cReq = req as CarbonRequest;
  const payload = {
    code: 'CARBON_CONSENT_DISABLED',
    error: 'Fitur Persetujuan Berbagi Data memerlukan Portofolio atau Pembiayaan Hijau aktif.',
  };
  if (cReq.carbonCommitJson) {
    void cReq.carbonCommitJson(503, payload);
  } else {
    res.status(503).json(payload);
  }
};

carbonFinancingRouter.post(
  '/share-consents',
  consentGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        scopeKind: oneOf('PORTFOLIO', 'FINANCING', 'PARTNER'),
        recipientRef: isShortText,
        purpose: isRequiredText,
        allowedFields: arrOf(isShortText, 30),
        validTo: isIsoTimestamp,
      },
      ['scopeKind', 'recipientRef', 'purpose']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'PACKET_APPROVER', 'FINANCE_APPROVER', 'PORTFOLIO_PUBLISHER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_share_consents
         (tenant_id, id, scope_kind, recipient_ref, purpose, allowed_fields, status, valid_to, granted_by)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,'ACTIVE',$7,$8)`,
      [
        user.tenantId,
        id,
        body.scopeKind,
        body.recipientRef,
        body.purpose,
        JSON.stringify(body.allowedFields ?? []),
        body.validTo ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, scopeKind: body.scopeKind, status: 'ACTIVE' });
  })
);

carbonFinancingRouter.post(
  '/share-consents/:id/revoke',
  consentGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText }, ['reason']);
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'PACKET_APPROVER', 'FINANCE_APPROVER', 'PORTFOLIO_PUBLISHER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const upd = await client.query(
      `UPDATE carbon_share_consents SET status = 'REVOKED', revoked_by = $3, revoke_reason = $4, revoked_at = now()
       WHERE tenant_id = $1 AND id = $2 RETURNING id`,
      [user.tenantId, req.params.id, user.id, String(body.reason)]
    );
    if (!upd.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Persetujuan berbagi data tidak ditemukan' });
      return;
    }
    await client.query(
      `UPDATE carbon_financing_packets SET status = 'REVOKED'
       WHERE tenant_id = $1 AND consent_id = $2 AND status IN ('DRAFT','CONSENTED','READY')`,
      [user.tenantId, req.params.id]
    );
    await client.query(
      `UPDATE carbon_portfolio_publications SET status = 'REVOKED', revoked_at = now()
       WHERE tenant_id = $1 AND consent_id = $2 AND status = 'ACTIVE'`,
      [user.tenantId, req.params.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'SHARE_CONSENT_REVOKED',
      entityType: 'ShareConsent',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'REVOKED' });
  })
);

carbonFinancingRouter.get(
  '/financing-cases',
  financingGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'PACKET_APPROVER', 'FINANCE_APPROVER'], { allowScopedList: true });
    const rows = await client.query(
      `SELECT id, facility_id AS "facilityId", title, purpose, asset_kind AS "assetKind",
              requested_amount_rp::text AS "requestedAmountRp", vendor_quote_ref AS "vendorQuoteRef",
              partner_code AS "partnerCode", period_start::text AS "periodStart", period_end::text AS "periodEnd",
              status, created_by AS "createdBy", created_at AS "createdAt"
       FROM carbon_financing_cases WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [user.tenantId]
    );
    await req.carbonCommitJson!(200, { cases: rows.rows });
  })
);

carbonFinancingRouter.post(
  '/financing-cases',
  financingGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        facilityId: isUuid,
        title: isShortText,
        purpose: isRequiredText,
        assetKind: isShortText,
        requestedAmountRp: isIntStrOrNum,
        vendorQuoteRef: isShortText,
        partnerCode: oneOf('DESADANA', 'ADAMODAL', 'OTHER_MANUAL'),
        periodStart: isIsoDate,
        periodEnd: isIsoDate,
      },
      ['facilityId', 'title', 'purpose', 'assetKind', 'requestedAmountRp', 'partnerCode', 'periodStart', 'periodEnd']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER'], { facilityId: String(body.facilityId) });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_financing_cases
         (tenant_id, id, facility_id, title, purpose, asset_kind, requested_amount_rp, vendor_quote_ref, partner_code, period_start, period_end, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'ACTIVE',$12)`,
      [
        user.tenantId,
        id,
        body.facilityId,
        body.title,
        body.purpose,
        body.assetKind,
        String(body.requestedAmountRp),
        body.vendorQuoteRef ?? null,
        body.partnerCode,
        body.periodStart,
        body.periodEnd,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, status: 'ACTIVE', partnerCode: body.partnerCode });
  })
);

carbonFinancingRouter.post(
  '/financing-cases/:id/packets',
  financingGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { consentId: isUuid }, ['consentId']);
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER', 'PACKET_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const out = await createFinancingPacketFromAggregates(client, {
      tenantId: user.tenantId,
      caseId: req.params.id,
      consentId: String(body.consentId),
      actorId: user.id,
    });
    if (!out.ok) {
      await req.carbonCommitJson!(out.statusCode, { code: out.code, error: out.error });
      return;
    }
    await req.carbonCommitJson!(201, out);
  })
);

carbonFinancingRouter.post(
  '/financing-packets/:id/approve',
  financingGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const pRes = await client.query<{ id: string; created_by: string; status: string }>(
      `SELECT id, created_by, status FROM carbon_financing_packets WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Paket pembiayaan tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PACKET_APPROVER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(pRes.rows[0].created_by, user.id, 'persetujuan paket pembiayaan');
    await client.query(
      `UPDATE carbon_financing_packets SET status = 'READY', approved_by = $3 WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'READY', approvedBy: user.id });
  })
);

carbonFinancingRouter.post(
  '/financing-packets/:id/deliveries',
  financingGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { messageRef: isShortText }, ['messageRef']);
    await assertCarbonAccess(client, user, ['PACKET_APPROVER', 'FINANCE_APPROVER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const out = await dispatchFinancingPacket(client, {
      tenantId: user.tenantId,
      packetId: req.params.id,
      messageRef: String(body.messageRef),
      actorId: user.id,
    });
    if (!out.ok) {
      await req.carbonCommitJson!(out.statusCode, { code: out.code, error: out.error });
      return;
    }
    await req.carbonCommitJson!(out.status === 'PROVIDER_NOT_CONFIGURED' ? 202 : 201, out);
  })
);

carbonFinancingRouter.post(
  '/partner-deliveries/:id/receipts',
  financingGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { externalReceiptRef: isShortText, receivedStatus: isShortText, evidenceId: isUuid, notes: isText },
      ['externalReceiptRef', 'receivedStatus']
    );
    await assertCarbonAccess(client, user, ['PACKET_APPROVER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_partner_receipts (tenant_id, id, delivery_id, external_receipt_ref, received_status, evidence_id)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [user.tenantId, id, req.params.id, body.externalReceiptRef, body.receivedStatus, body.evidenceId ?? null]
    );
    await client.query(
      `UPDATE carbon_partner_deliveries SET status = 'ACKNOWLEDGED', updated_at = now() WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id]
    );
    await req.carbonCommitJson!(201, { id, deliveryId: req.params.id, status: 'ACKNOWLEDGED' });
  })
);
