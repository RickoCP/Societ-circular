import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import { assertMakerChecker } from '../domain/projectState.ts';
import { isPartnerConnectorEnabled } from '../config.ts';
import { assertCarbonAccess } from './carbonAuth.ts';
import { requireCarbonFeature } from './carbonFeatureGuard.ts';
import { carbonHandler } from './carbonHandler.ts';
import {
  assertBodySchema,
  isBool,
  isIsoDate,
  isPosInt,
  isShortText,
  isText,
  isUuid,
  oneOf,
} from './carbonPolicy.ts';
import { awardSponsoredPoints } from '../services/rewardProgramService.ts';

export const carbonRewardRouter = Router({ caseSensitive: true, strict: true });
const sponsorGuard = requireCarbonFeature('SPONSOR');

carbonRewardRouter.get(
  '/reward-programs',
  sponsorGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['SPONSOR_MANAGER', 'PROJECT_MANAGER', 'FINANCE_APPROVER'], { allowScopedList: true });
    const rows = await client.query(
      `SELECT id, code, name, sponsor_name AS "sponsorName", budget_evidence_id AS "budgetEvidenceId",
              max_points AS "maxPoints", used_points AS "usedPoints",
              (max_points - used_points) AS "remainingPoints",
              bonus_points_per_activity AS "bonusPointsPerActivity",
              daily_limit_per_household AS "dailyLimitPerHousehold",
              allow_stack_with_regular AS "allowStackWithRegular",
              eligible_activity AS "eligibleActivity",
              valid_from::text AS "validFrom", valid_to::text AS "validTo",
              status, created_by AS "createdBy", approved_by AS "approvedBy", created_at AS "createdAt"
       FROM carbon_reward_programs WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [user.tenantId]
    );
    await req.carbonCommitJson!(200, { programs: rows.rows });
  })
);

carbonRewardRouter.post(
  '/reward-programs',
  sponsorGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        code: isShortText,
        name: isShortText,
        sponsorName: isShortText,
        budgetEvidenceId: isUuid,
        maxPoints: isPosInt,
        bonusPointsPerActivity: isPosInt,
        dailyLimitPerHousehold: isPosInt,
        allowStackWithRegular: isBool,
        eligibleActivity: isShortText,
        validFrom: isIsoDate,
        validTo: isIsoDate,
      },
      ['code', 'name', 'sponsorName', 'maxPoints', 'bonusPointsPerActivity', 'validFrom']
    );
    await assertCarbonAccess(client, user, ['SPONSOR_MANAGER', 'PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_reward_programs
         (tenant_id, id, code, name, sponsor_name, budget_evidence_id, max_points, used_points, bonus_points_per_activity,
          daily_limit_per_household, allow_stack_with_regular, eligible_activity, valid_from, valid_to, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,0,$8,$9,$10,$11,$12,$13,'DRAFT',$14)`,
      [
        user.tenantId,
        id,
        body.code,
        body.name,
        body.sponsorName,
        body.budgetEvidenceId ?? null,
        body.maxPoints,
        body.bonusPointsPerActivity,
        body.dailyLimitPerHousehold ?? 1,
        body.allowStackWithRegular ?? false,
        body.eligibleActivity ?? 'ORGANIC_PICKUP',
        body.validFrom,
        body.validTo ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, code: body.code, status: 'DRAFT', maxPoints: body.maxPoints, remainingPoints: body.maxPoints });
  })
);

carbonRewardRouter.post(
  '/reward-programs/:id/approve',
  sponsorGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const pRes = await client.query<{ id: string; created_by: string; status: string }>(
      `SELECT id, created_by, status FROM carbon_reward_programs WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Program reward tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['SPONSOR_MANAGER', 'FINANCE_APPROVER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(pRes.rows[0].created_by, user.id, 'persetujuan program reward sponsor');
    await client.query(
      `UPDATE carbon_reward_programs SET status = 'ACTIVE', approved_by = $3, approved_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'REWARD_PROGRAM_APPROVED',
      entityType: 'RewardProgram',
      entityId: req.params.id,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'ACTIVE', approvedBy: user.id });
  })
);

carbonRewardRouter.post(
  '/reward-programs/:id/award',
  sponsorGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        sourceActivityId: isShortText,
        householdId: isShortText,
        benefitKind: isShortText,
        awardDay: isIsoDate,
        reason: isText,
      },
      ['sourceActivityId', 'householdId']
    );
    await assertCarbonAccess(client, user, ['SPONSOR_MANAGER', 'PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const out = await awardSponsoredPoints(client, {
      tenantId: user.tenantId,
      programId: req.params.id,
      sourceActivityId: String(body.sourceActivityId),
      householdId: String(body.householdId),
      benefitKind: body.benefitKind as string | undefined,
      awardDay: body.awardDay as string | undefined,
      reason: body.reason as string | undefined,
      actorId: user.id,
    });
    if (!out.ok) {
      await req.carbonCommitJson!(out.statusCode, { code: out.code, error: out.error });
      return;
    }
    await req.carbonCommitJson!(out.replayed ? 200 : 201, out);
  })
);

carbonRewardRouter.get(
  '/reward-programs/:id/summary',
  sponsorGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['SPONSOR_MANAGER', 'PROJECT_MANAGER', 'FINANCE_APPROVER'], { allowScopedList: true });
    const pRes = await client.query<{
      id: string;
      code: string;
      name: string;
      sponsor_name: string;
      max_points: number;
      used_points: number;
      status: string;
    }>(
      `SELECT id, code, name, sponsor_name, max_points, used_points, status
       FROM carbon_reward_programs WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Program reward tidak ditemukan' });
      return;
    }
    const p = pRes.rows[0];
    const agg = await client.query<{ awards_count: string; households_count: string }>(
      `SELECT COUNT(*)::text AS awards_count, COUNT(DISTINCT household_id)::text AS households_count
       FROM carbon_reward_awards WHERE tenant_id = $1 AND program_id = $2 AND status = 'AWARDED'`,
      [user.tenantId, p.id]
    );
    await req.carbonCommitJson!(200, {
      id: p.id,
      code: p.code,
      name: p.name,
      sponsorName: p.sponsor_name,
      status: p.status,
      maxPoints: p.max_points,
      usedPoints: p.used_points,
      remainingPoints: p.max_points - p.used_points,
      awardsCount: Number(agg.rows[0]?.awards_count ?? 0),
      uniqueHouseholdsReached: Number(agg.rows[0]?.households_count ?? 0),
      privacyNotice: 'Ringkasan agregat sponsor tanpa identitas/PII rumah tangga.',
    });
  })
);

carbonRewardRouter.post(
  '/reward-exchanges',
  sponsorGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        redemptionId: isShortText,
        partnerCode: isShortText,
        externalRef: isShortText,
        householdId: isShortText,
        pointsSpent: isPosInt,
      },
      ['redemptionId', 'partnerCode', 'externalRef', 'householdId', 'pointsSpent']
    );
    await assertCarbonAccess(client, user, ['SPONSOR_MANAGER', 'PROJECT_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const normCode = String(body.partnerCode).trim().toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const liveEnabled =
      isPartnerConnectorEnabled(String(body.partnerCode)) &&
      Boolean(process.env[`CARBON_PARTNER_${normCode}_ENDPOINT`] && process.env[`CARBON_PARTNER_${normCode}_TOKEN`]);
    const initialStatus = liveEnabled ? 'PENDING' : 'UNCERTAIN';
    const errorCode = liveEnabled ? null : 'PROVIDER_NOT_CONFIGURED';
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_reward_exchanges
         (tenant_id, id, redemption_id, partner_code, external_ref, household_id, points_spent, status, error_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [user.tenantId, id, body.redemptionId, body.partnerCode, body.externalRef, body.householdId, body.pointsSpent, initialStatus, errorCode]
    );
    await req.carbonCommitJson!(201, {
      id,
      status: initialStatus,
      errorCode,
      notice: liveEnabled
        ? 'Tercatat untuk konfirmasi mitra.'
        : 'Konektor mitra penukaran belum aktif; status ditahan sebagai UNCERTAIN untuk rekonsiliasi manual.',
    });
  })
);

carbonRewardRouter.post(
  '/reward-exchanges/:id/reconcile',
  sponsorGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { status: oneOf('CONFIRMED', 'CANCELLED', 'FAILED'), errorCode: isText },
      ['status']
    );
    await assertCarbonAccess(client, user, ['SPONSOR_MANAGER', 'FINANCE_APPROVER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const upd = await client.query(
      `UPDATE carbon_reward_exchanges SET status = $3, error_code = $4, reconciled_by = $5, updated_at = now()
       WHERE tenant_id = $1 AND id = $2 RETURNING id, status`,
      [user.tenantId, req.params.id, body.status, body.errorCode ?? null, user.id]
    );
    if (!upd.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Catatan penukaran mitra tidak ditemukan' });
      return;
    }
    await req.carbonCommitJson!(200, { id: req.params.id, status: body.status, reconciledBy: user.id });
  })
);
