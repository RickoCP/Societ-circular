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
  isNonNegInt,
  isRequiredText,
  isShortText,
  isText,
  isUuid,
  oneOf,
} from './carbonPolicy.ts';
import {
  attributeSourceShare,
  CORPORATE_DISCLOSURE_LABEL,
  generateCorporateServiceReport,
  isActiveServiceMember,
} from '../services/corporateService.ts';

export const carbonCorporateRouter = Router({ caseSensitive: true, strict: true });
const corporateGuard = requireCarbonFeature('CORPORATE');

carbonCorporateRouter.get(
  '/service-accounts',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const caps = ['PROJECT_MANAGER', 'FINANCE_APPROVER', 'SERVICE_VIEWER', 'MRV_REVIEWER'] as const;
    await assertCarbonAccess(client, user, [...caps], { allowScopedList: true });
    const isManager = ['TPS_MANAGER', 'SUPER_ADMIN', 'TREASURER'].includes(user.role);
    const rows = isManager
      ? await client.query(
          `SELECT id, code, name, industry, billing_email AS "billingEmail", active, created_at AS "createdAt"
           FROM carbon_service_accounts WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
          [user.tenantId]
        )
      : await client.query(
          `SELECT a.id, a.code, a.name, a.industry, a.billing_email AS "billingEmail", a.active, a.created_at AS "createdAt"
           FROM carbon_service_accounts a
           JOIN carbon_service_members m ON (m.tenant_id, m.service_account_id) = (a.tenant_id, a.id)
           WHERE a.tenant_id = $1 AND m.actor_id = $2 AND m.active = true
           ORDER BY a.created_at DESC LIMIT 100`,
          [user.tenantId, user.id]
        );
    await req.carbonCommitJson!(200, { accounts: rows.rows });
  })
);

carbonCorporateRouter.post(
  '/service-accounts',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { code: isShortText, name: isShortText, industry: isShortText, billingEmail: isShortText },
      ['code', 'name']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_service_accounts (tenant_id, id, code, name, industry, billing_email, active, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,true,$7)`,
      [user.tenantId, id, body.code, body.name, body.industry ?? null, body.billingEmail ?? null, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'SERVICE_ACCOUNT_CREATED',
      entityType: 'ServiceAccount',
      entityId: id,
      afterObj: { code: body.code, name: body.name },
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id, code: body.code, name: body.name, active: true });
  })
);

carbonCorporateRouter.post(
  '/service-accounts/:id/sites',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { facilityId: isUuid, siteName: isShortText, addressSummary: isText },
      ['facilityId', 'siteName']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER'], { facilityId: String(body.facilityId) });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_service_sites (tenant_id, id, service_account_id, facility_id, site_name, address_summary, active, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,true,$7)`,
      [user.tenantId, id, req.params.id, body.facilityId, body.siteName, body.addressSummary ?? null, user.id]
    );
    await req.carbonCommitJson!(201, { id, serviceAccountId: req.params.id, facilityId: body.facilityId, siteName: body.siteName });
  })
);

carbonCorporateRouter.post(
  '/service-accounts/:id/members',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { actorId: isShortText, memberRole: oneOf('VIEWER', 'APPROVER', 'BILLING') },
      ['actorId', 'memberRole']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_service_members (tenant_id, id, service_account_id, actor_id, member_role, active, created_by)
       VALUES ($1,$2,$3,$4,$5,true,$6)
       ON CONFLICT (tenant_id, service_account_id, actor_id)
       DO UPDATE SET member_role = EXCLUDED.member_role, active = true`,
      [user.tenantId, id, req.params.id, body.actorId, body.memberRole, user.id]
    );
    await req.carbonCommitJson!(201, { id, serviceAccountId: req.params.id, actorId: body.actorId, memberRole: body.memberRole });
  })
);

carbonCorporateRouter.post(
  '/service-accounts/:id/contracts',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        contractCode: isShortText,
        rateBasis: oneOf('PER_KG_RECEIVED', 'PER_KG_PROCESSED', 'PER_PICKUP', 'FIXED_FEE'),
        unitRateRp: isIntStrOrNum,
        wasteTypes: arrOf(isShortText, 10),
        validFrom: isIsoDate,
        validTo: isIsoDate,
        disputeWindowDays: isNonNegInt,
      },
      ['contractCode', 'rateBasis', 'unitRateRp', 'validFrom']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const verRes = await client.query<{ next_v: number }>(
      `SELECT COALESCE(MAX(version), 0) + 1 AS next_v FROM carbon_service_contracts WHERE tenant_id = $1 AND contract_code = $2`,
      [user.tenantId, body.contractCode]
    );
    const version = Number(verRes.rows[0]?.next_v ?? 1);
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_service_contracts
         (tenant_id, id, service_account_id, contract_code, version, rate_basis, unit_rate_rp, waste_types, valid_from, valid_to, dispute_window_days, carbon_rights_separated, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,true,'DRAFT',$12)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.contractCode,
        version,
        body.rateBasis,
        String(body.unitRateRp),
        JSON.stringify(body.wasteTypes ?? ['ORGANIC']),
        body.validFrom,
        body.validTo ?? null,
        body.disputeWindowDays ?? 7,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, contractCode: body.contractCode, version, status: 'DRAFT', carbonRightsSeparated: true });
  })
);

carbonCorporateRouter.post(
  '/service-contracts/:id/approve',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const cRes = await client.query<{ id: string; created_by: string; status: string }>(
      `SELECT id, created_by, status FROM carbon_service_contracts WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!cRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Kontrak layanan tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(cRes.rows[0].created_by, user.id, 'persetujuan kontrak layanan korporasi');
    await client.query(
      `UPDATE carbon_service_contracts SET status = 'ACTIVE', approved_by = $3 WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'ACTIVE', approvedBy: user.id });
  })
);

carbonCorporateRouter.post(
  '/sources/:id/shares',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        serviceAccountId: isUuid,
        serviceSiteId: isUuid,
        quantityGram: (v) => (typeof v === 'string' && /^\d+$/.test(v) && BigInt(v) > 0n) || (typeof v === 'number' && Number.isSafeInteger(v) && v > 0),
        attributionMethod: isShortText,
        notes: isText,
      },
      ['serviceAccountId', 'quantityGram']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const result = await attributeSourceShare(client, {
      tenantId: user.tenantId,
      sourceLotId: req.params.id,
      serviceAccountId: String(body.serviceAccountId),
      serviceSiteId: body.serviceSiteId as string | undefined,
      quantityGram: BigInt(String(body.quantityGram)),
      attributionMethod: body.attributionMethod as string | undefined,
      notes: body.notes as string | undefined,
      actorId: user.id,
    });
    if (!result.ok) {
      await req.carbonCommitJson!(result.statusCode, { code: result.code, error: result.error });
      return;
    }
    await req.carbonCommitJson!(201, result);
  })
);

carbonCorporateRouter.post(
  '/service-contracts/:id/reports',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { periodStart: isIsoDate, periodEnd: isIsoDate },
      ['periodStart', 'periodEnd']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const generated = await generateCorporateServiceReport(client, {
      tenantId: user.tenantId,
      contractId: req.params.id,
      periodStart: String(body.periodStart),
      periodEnd: String(body.periodEnd),
      actorId: user.id,
    });
    if (!generated.ok) {
      await req.carbonCommitJson!(generated.statusCode, { code: generated.code, error: generated.error });
      return;
    }
    await req.carbonCommitJson!(201, generated);
  })
);

async function assertCanReadServiceReport(
  client: NonNullable<Parameters<typeof isActiveServiceMember>[0]>,
  user: { id: string; role: string; tenantId: string },
  serviceAccountId: string
): Promise<boolean> {
  if (['TPS_MANAGER', 'SUPER_ADMIN', 'TREASURER'].includes(user.role)) return true;
  const membership = await isActiveServiceMember(client, user.tenantId, serviceAccountId, user.id);
  return membership.isMember;
}

carbonCorporateRouter.get(
  '/service-reports/:id',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER', 'SERVICE_VIEWER', 'MRV_REVIEWER'], {
      allowScopedList: true,
    });
    const rRes = await client.query<{
      id: string;
      service_account_id: string;
      contract_id: string;
      report_no: string;
      version: number;
      period_start: string;
      period_end: string;
      status: string;
      received_gram: string;
      allocated_gram: string;
      wip_gram: string;
      delivered_gram: string;
      residue_gram: string;
      gap_gram: string;
      subtotal_rp: string;
      disclosure_label: string;
      manifest_hash: string | null;
      prepared_by: string;
      published_by: string | null;
      published_at: string | null;
    }>(`SELECT * FROM carbon_service_reports WHERE tenant_id = $1 AND id = $2`, [user.tenantId, req.params.id]);
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan layanan tidak ditemukan' });
      return;
    }
    const r = rRes.rows[0];
    const allowed = await assertCanReadServiceReport(client, user, r.service_account_id);
    if (!allowed) {
      await req.carbonCommitJson!(403, { code: 'SERVICE_REPORT_FORBIDDEN', error: 'Akses ditolak untuk laporan pelanggan lain.' });
      return;
    }
    const lines = await client.query(
      `SELECT id, billable_key AS "billableKey", rate_basis AS "rateBasis", quantity_gram::text AS "quantityGram",
              unit_rate_rp::text AS "unitRateRp", amount_rp::text AS "amountRp", status, description
       FROM carbon_service_lines WHERE tenant_id = $1 AND report_id = $2 ORDER BY id ASC`,
      [user.tenantId, r.id]
    );
    const disputes = await client.query(
      `SELECT id, line_id AS "lineId", reason, status, raised_by AS "raisedBy", created_at AS "createdAt"
       FROM carbon_service_disputes WHERE tenant_id = $1 AND report_id = $2 ORDER BY created_at DESC`,
      [user.tenantId, r.id]
    );
    await req.carbonCommitJson!(200, {
      report: {
        id: r.id,
        serviceAccountId: r.service_account_id,
        contractId: r.contract_id,
        reportNo: r.report_no,
        version: r.version,
        periodStart: r.period_start,
        periodEnd: r.period_end,
        status: r.status,
        receivedGram: r.received_gram,
        allocatedGram: r.allocated_gram,
        wipGram: r.wip_gram,
        deliveredGram: r.delivered_gram,
        residueGram: r.residue_gram,
        gapGram: r.gap_gram,
        subtotalRp: r.subtotal_rp,
        disclosureLabel: r.disclosure_label,
        manifestHash: r.manifest_hash,
        preparedBy: r.prepared_by,
        publishedBy: r.published_by,
        publishedAt: r.published_at,
      },
      lines: lines.rows,
      disputes: disputes.rows,
      privacyNotice: 'Hanya menampilkan agregat layanan milik akun pelanggan terkait tanpa PII rumah tangga.',
    });
  })
);

carbonCorporateRouter.post(
  '/service-reports/:id/publish',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const rRes = await client.query<{ id: string; prepared_by: string; status: string }>(
      `SELECT id, prepared_by, status FROM carbon_service_reports WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan layanan tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(rRes.rows[0].prepared_by, user.id, 'penerbitan laporan layanan korporasi');
    await client.query(
      `UPDATE carbon_service_reports SET status = 'PUBLISHED', published_by = $3, published_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'PUBLISHED', publishedBy: user.id });
  })
);

carbonCorporateRouter.post(
  '/service-reports/:id/responses',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { action: oneOf('ACCEPT', 'DISPUTE'), lineId: isUuid, reason: isRequiredText },
      ['action']
    );
    await assertCarbonAccess(client, user, ['SERVICE_VIEWER', 'PROJECT_MANAGER', 'FINANCE_APPROVER'], { allowScopedList: true });
    const rRes = await client.query<{ id: string; service_account_id: string; status: string }>(
      `SELECT id, service_account_id, status FROM carbon_service_reports WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan layanan tidak ditemukan' });
      return;
    }
    const allowed = await assertCanReadServiceReport(client, user, rRes.rows[0].service_account_id);
    if (!allowed) {
      await req.carbonCommitJson!(403, { error: 'Akses ditolak untuk laporan pelanggan lain.' });
      return;
    }
    if (await tryReplayCarbonIdempotency(req, res)) return;

    if (body.action === 'ACCEPT') {
      await client.query(`UPDATE carbon_service_reports SET status = 'ACCEPTED' WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        req.params.id,
      ]);
      await req.carbonCommitJson!(200, { id: req.params.id, status: 'ACCEPTED' });
      return;
    }

    if (!body.reason) {
      await req.carbonCommitJson!(400, { error: 'Alasan keberatan wajib diisi.' });
      return;
    }
    const disputeId = randomUUID();
    await client.query(
      `INSERT INTO carbon_service_disputes (tenant_id, id, report_id, line_id, reason, status, raised_by)
       VALUES ($1,$2,$3,$4,$5,'OPEN',$6)`,
      [user.tenantId, disputeId, req.params.id, body.lineId ?? null, String(body.reason), user.id]
    );
    if (body.lineId) {
      await client.query(
        `UPDATE carbon_service_lines SET status = 'DISPUTED' WHERE tenant_id = $1 AND id = $2 AND report_id = $3`,
        [user.tenantId, body.lineId, req.params.id]
      );
    }
    await client.query(`UPDATE carbon_service_reports SET status = 'DISPUTED' WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    await req.carbonCommitJson!(201, { id: disputeId, reportId: req.params.id, status: 'DISPUTED', lineId: body.lineId ?? null });
  })
);

carbonCorporateRouter.post(
  '/service-reports/:id/payments',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { referenceNo: isShortText, amountRp: isIntStrOrNum, paidDate: isIsoDate, evidenceId: isUuid },
      ['referenceNo', 'amountRp', 'paidDate']
    );
    await assertCarbonAccess(client, user, ['FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const rRes = await client.query<{ id: string; status: string }>(
      `SELECT id, status FROM carbon_service_reports WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan layanan tidak ditemukan' });
      return;
    }
    const openDisputes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM carbon_service_disputes WHERE tenant_id = $1 AND report_id = $2 AND status = 'OPEN'`,
      [user.tenantId, req.params.id]
    );
    if (rRes.rows[0].status === 'DISPUTED' || Number(openDisputes.rows[0]?.cnt ?? 0) > 0) {
      await req.carbonCommitJson!(409, {
        code: 'SERVICE_REPORT_DISPUTED',
        error: 'Pembayaran diblokir selama masih ada sengketa/dispute terbuka pada laporan ini.',
      });
      return;
    }
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_service_payments (tenant_id, id, report_id, reference_no, amount_rp, paid_date, evidence_id, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [user.tenantId, id, req.params.id, body.referenceNo, String(body.amountRp), body.paidDate, body.evidenceId ?? null, user.id]
    );
    await client.query(
      `UPDATE carbon_service_lines SET status = 'PAID' WHERE tenant_id = $1 AND report_id = $2 AND status <> 'DISPUTED'`,
      [user.tenantId, req.params.id]
    );
    await req.carbonCommitJson!(201, { id, reportId: req.params.id, referenceNo: body.referenceNo, amountRp: String(body.amountRp) });
  })
);

carbonCorporateRouter.get(
  '/service-reports/:id/export',
  corporateGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'FINANCE_APPROVER', 'SERVICE_VIEWER'], { allowScopedList: true });
    const rRes = await client.query<{
      id: string;
      service_account_id: string;
      report_no: string;
      version: number;
      period_start: string;
      period_end: string;
      received_gram: string;
      allocated_gram: string;
      delivered_gram: string;
      residue_gram: string;
      gap_gram: string;
      subtotal_rp: string;
      disclosure_label: string;
      manifest_hash: string | null;
    }>(`SELECT * FROM carbon_service_reports WHERE tenant_id = $1 AND id = $2`, [user.tenantId, req.params.id]);
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan layanan tidak ditemukan' });
      return;
    }
    const r = rRes.rows[0];
    if (!(await assertCanReadServiceReport(client, user, r.service_account_id))) {
      await req.carbonCommitJson!(403, { error: 'Akses ditolak untuk ekspor laporan pelanggan lain.' });
      return;
    }
    const lines = await client.query(
      `SELECT billable_key AS "billableKey", quantity_gram::text AS "quantityGram", unit_rate_rp::text AS "unitRateRp", amount_rp::text AS "amountRp", status, description
       FROM carbon_service_lines WHERE tenant_id = $1 AND report_id = $2 ORDER BY id ASC`,
      [user.tenantId, r.id]
    );
    await req.carbonCommitJson!(200, {
      label: CORPORATE_DISCLOSURE_LABEL,
      reportNo: r.report_no,
      version: r.version,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      receivedGram: r.received_gram,
      allocatedGram: r.allocated_gram,
      deliveredGram: r.delivered_gram,
      residueGram: r.residue_gram,
      gapGram: r.gap_gram,
      subtotalRp: r.subtotal_rp,
      manifestHash: r.manifest_hash,
      lines: lines.rows,
      privacyNotice: 'Bebas PII warga, alamat rumah, telepon, foto pickup, atau GPS.',
    });
  })
);
