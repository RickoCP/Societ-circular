import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import { assertCarbonAccess } from './carbonAuth.ts';
import { requireCarbonFeature } from './carbonFeatureGuard.ts';
import { carbonHandler } from './carbonHandler.ts';
import {
  arrOf,
  assertBodySchema,
  isIntStrOrNum,
  isIsoDate,
  isObj,
  isRequiredText,
  isShortText,
  isText,
  isUuid,
  oneOf,
} from './carbonPolicy.ts';
import { publishPortfolioAggregate, simulateCostPerTonRp } from '../services/portfolioService.ts';

export const carbonPortfolioRouter = Router({ caseSensitive: true, strict: true });
const portfolioGuard = requireCarbonFeature('PORTFOLIO');

carbonPortfolioRouter.post(
  '/portfolio-invites',
  portfolioGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        portfolioCode: isShortText,
        memberTenantId: isShortText,
        allowedColumns: arrOf(isShortText, 20),
        validFrom: isIsoDate,
        validTo: isIsoDate,
      },
      ['portfolioCode', 'memberTenantId', 'allowedColumns', 'validFrom']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'PORTFOLIO_PUBLISHER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_portfolio_invites
         (tenant_id, id, portfolio_code, organizer_tenant_id, member_tenant_id, allowed_columns, valid_from, valid_to, status, invited_by)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,'PENDING',$9)`,
      [
        user.tenantId,
        id,
        body.portfolioCode,
        user.tenantId,
        body.memberTenantId,
        JSON.stringify(body.allowedColumns),
        body.validFrom,
        body.validTo ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, portfolioCode: body.portfolioCode, status: 'PENDING' });
  })
);

carbonPortfolioRouter.post(
  '/portfolio-invites/:id/decide',
  portfolioGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { decision: oneOf('ACCEPTED', 'REJECTED', 'REVOKED'), notes: isText },
      ['decision']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'PORTFOLIO_PUBLISHER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const iRes = await client.query<{ id: string; portfolio_code: string; member_tenant_id: string }>(
      `SELECT id, portfolio_code, member_tenant_id FROM carbon_portfolio_invites WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!iRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Undangan portofolio tidak ditemukan' });
      return;
    }
    const inv = iRes.rows[0];
    await client.query(
      `UPDATE carbon_portfolio_invites SET status = $3, decided_by = $4, decision_notes = $5, decided_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, inv.id, body.decision, user.id, body.notes ?? null]
    );
    if (body.decision === 'REVOKED') {
      await client.query(
        `UPDATE carbon_portfolio_publications SET status = 'REVOKED', revoked_at = now()
         WHERE tenant_id = $1 AND portfolio_code = $2 AND source_tenant_id = $3 AND status = 'ACTIVE'`,
        [user.tenantId, inv.portfolio_code, inv.member_tenant_id]
      );
    }
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: `PORTFOLIO_INVITE_${String(body.decision)}`,
      entityType: 'PortfolioInvite',
      entityId: inv.id,
      reason: body.notes as string | undefined,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: inv.id, status: body.decision });
  })
);

carbonPortfolioRouter.post(
  '/portfolio-publications',
  portfolioGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        portfolioCode: isShortText,
        consentId: isUuid,
        periodStart: isIsoDate,
        periodEnd: isIsoDate,
        uniqueWasteGram: (v) => typeof v === 'string' && /^\d+$/.test(v),
        metrics: isObj,
      },
      ['portfolioCode', 'consentId', 'periodStart', 'periodEnd', 'uniqueWasteGram']
    );
    await assertCarbonAccess(client, user, ['PORTFOLIO_PUBLISHER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const result = await publishPortfolioAggregate(client, {
      tenantId: user.tenantId,
      portfolioCode: String(body.portfolioCode),
      consentId: String(body.consentId),
      periodStart: String(body.periodStart),
      periodEnd: String(body.periodEnd),
      uniqueWasteGram: BigInt(String(body.uniqueWasteGram)),
      metrics: (body.metrics as Record<string, unknown>) ?? {},
      actorId: user.id,
    });
    if (!result.ok) {
      await req.carbonCommitJson!(result.statusCode, { code: result.code, error: result.error });
      return;
    }
    await req.carbonCommitJson!(201, result);
  })
);

carbonPortfolioRouter.get(
  '/portfolio-summary',
  portfolioGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'PORTFOLIO_PUBLISHER', 'FINANCE_APPROVER', 'ESG_VIEWER'], {
      allowScopedList: true,
    });
    const codeFilter = typeof req.query.portfolioCode === 'string' ? req.query.portfolioCode : null;
    const pubs = await client.query<{
      id: string;
      portfolio_code: string;
      source_tenant_id: string;
      version: number;
      period_start: string;
      period_end: string;
      unique_waste_gram: string;
      summary: Record<string, unknown>;
      payload_hash: string;
    }>(
      codeFilter
        ? `SELECT p.id, p.portfolio_code, p.source_tenant_id, p.version, p.period_start::text, p.period_end::text,
                  p.unique_waste_gram::text, p.summary, p.payload_hash
           FROM carbon_portfolio_publications p
           LEFT JOIN carbon_share_consents c ON (c.tenant_id, c.id) = (p.tenant_id, p.consent_id)
           WHERE p.tenant_id = $1 AND p.portfolio_code = $2 AND p.status = 'ACTIVE' AND (c.id IS NULL OR c.status = 'ACTIVE')
           ORDER BY p.created_at DESC`
        : `SELECT p.id, p.portfolio_code, p.source_tenant_id, p.version, p.period_start::text, p.period_end::text,
                  p.unique_waste_gram::text, p.summary, p.payload_hash
           FROM carbon_portfolio_publications p
           LEFT JOIN carbon_share_consents c ON (c.tenant_id, c.id) = (p.tenant_id, p.consent_id)
           WHERE p.tenant_id = $1 AND p.status = 'ACTIVE' AND (c.id IS NULL OR c.status = 'ACTIVE')
           ORDER BY p.created_at DESC`,
      codeFilter ? [user.tenantId, codeFilter] : [user.tenantId]
    );

    const totalWasteGram = pubs.rows.reduce((sum, r) => sum + BigInt(r.unique_waste_gram), 0n);
    const totalCostRp = pubs.rows.reduce((sum, r) => sum + BigInt(String(r.summary?.totalCostRp ?? '0')), 0n);
    const totalTonsNum = Number(totalWasteGram) / 1_000_000;
    const simCostRp = typeof req.query.simulatedCostRp === 'string' && isIntStrOrNum(req.query.simulatedCostRp)
      ? BigInt(req.query.simulatedCostRp)
      : totalCostRp;
    const costPerTonRp = simulateCostPerTonRp(simCostRp, totalTonsNum.toString());

    await req.carbonCommitJson!(200, {
      privacyNotice: 'Hanya agregat publikasi aktif dengan persetujuan aktif; tanpa PII warga.',
      publicationCount: pubs.rowCount ?? 0,
      totalUniqueWasteGram: totalWasteGram.toString(),
      totalCostRp: totalCostRp.toString(),
      simulatedCostPerTonRp: costPerTonRp,
      publications: pubs.rows.map((r) => ({
        id: r.id,
        portfolioCode: r.portfolio_code,
        sourceTenantId: r.source_tenant_id,
        version: r.version,
        periodStart: r.period_start,
        periodEnd: r.period_end,
        uniqueWasteGram: r.unique_waste_gram,
        summary: r.summary,
        payloadHash: r.payload_hash,
      })),
    });
  })
);

carbonPortfolioRouter.post(
  '/portfolio-publications/:id/revoke',
  portfolioGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText }, ['reason']);
    await assertCarbonAccess(client, user, ['PORTFOLIO_PUBLISHER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const upd = await client.query(
      `UPDATE carbon_portfolio_publications SET status = 'REVOKED', revoked_at = now()
       WHERE tenant_id = $1 AND id = $2 RETURNING id`,
      [user.tenantId, req.params.id]
    );
    if (!upd.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Publikasi portofolio tidak ditemukan' });
      return;
    }
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'PORTFOLIO_PUBLICATION_REVOKED',
      entityType: 'PortfolioPublication',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'REVOKED' });
  })
);
