import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { loadEntities, saveEntities } from '../../db/entityStore.ts';
import { Tps3rDatabaseRepository } from '../../db/repository.ts';

function jakartaToday(now = new Date()): string {
  return now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
}

export async function awardSponsoredPoints(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    programId: string;
    sourceActivityId: string;
    householdId: string;
    benefitKind?: string;
    awardDay?: string;
    actorId: string;
    reason?: string;
  }
): Promise<
  | {
      ok: true;
      replayed: boolean;
      awardId: string;
      pointsAwarded: number;
      remainingBudget: number;
      circularPointTxId: string | null;
      householdGreenPoints?: number;
    }
  | { ok: false; statusCode: number; code: string; error: string }
> {
  const benefitKind = params.benefitKind ?? 'SPONSOR_BONUS';
  const awardDay = params.awardDay ?? jakartaToday();

  const progRes = await client.query<{
    id: string;
    name: string;
    max_points: number;
    used_points: number;
    bonus_points_per_activity: number;
    daily_limit_per_household: number;
    status: string;
    valid_from: string;
    valid_to: string | null;
  }>(
    `SELECT id, name, max_points, used_points, bonus_points_per_activity, daily_limit_per_household,
            status, valid_from::text, valid_to::text
     FROM carbon_reward_programs WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [params.tenantId, params.programId]
  );
  if (!progRes.rowCount) {
    return { ok: false, statusCode: 404, code: 'REWARD_PROGRAM_NOT_FOUND', error: 'Program reward sponsor tidak ditemukan.' };
  }
  const prog = progRes.rows[0];
  if (prog.status !== 'ACTIVE') {
    return { ok: false, statusCode: 409, code: 'REWARD_PROGRAM_NOT_ACTIVE', error: `Program reward belum ACTIVE (saat ini ${prog.status}).` };
  }

  // Idempotent replay check BEFORE deducting budget
  const existingAward = await client.query<{
    id: string;
    points_awarded: number;
    circular_point_tx_id: string | null;
  }>(
    `SELECT id, points_awarded, circular_point_tx_id
     FROM carbon_reward_awards
     WHERE tenant_id = $1 AND program_id = $2 AND source_activity_id = $3 AND household_id = $4 AND benefit_kind = $5`,
    [params.tenantId, prog.id, params.sourceActivityId, params.householdId, benefitKind]
  );
  if (existingAward.rowCount) {
    return {
      ok: true,
      replayed: true,
      awardId: existingAward.rows[0].id,
      pointsAwarded: existingAward.rows[0].points_awarded,
      remainingBudget: prog.max_points - prog.used_points,
      circularPointTxId: existingAward.rows[0].circular_point_tx_id,
    };
  }

  if (awardDay < prog.valid_from || (prog.valid_to && awardDay > prog.valid_to)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'REWARD_PROGRAM_OUT_OF_WINDOW',
      error: `Tanggal ${awardDay} di luar masa berlaku program (${prog.valid_from}..${prog.valid_to ?? '∞'}).`,
    };
  }

  const dailyCountRes = await client.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM carbon_reward_awards
     WHERE tenant_id = $1 AND program_id = $2 AND household_id = $3 AND award_day = $4 AND status = 'AWARDED'`,
    [params.tenantId, prog.id, params.householdId, awardDay]
  );
  if (Number(dailyCountRes.rows[0]?.cnt ?? 0) >= prog.daily_limit_per_household) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DAILY_LIMIT_EXCEEDED',
      error: `Batas harian reward sponsor (${prog.daily_limit_per_household}/hari) tercapai untuk rumah tangga ini.`,
    };
  }

  const bonus = Number(prog.bonus_points_per_activity);
  if (prog.used_points + bonus > prog.max_points) {
    return {
      ok: false,
      statusCode: 409,
      code: 'BUDGET_EXHAUSTED',
      error: `Anggaran program sponsor tidak mencukupi (sisa ${prog.max_points - prog.used_points}, butuh ${bonus}).`,
    };
  }

  // Same-transaction update to single Circular greenPoints ledger
  const emptyState = new Tps3rDatabaseRepository(false).exportState();
  await client.query(
    `INSERT INTO societ_tenant_state(tenant_id, state) VALUES($1, $2::jsonb) ON CONFLICT DO NOTHING`,
    [params.tenantId, JSON.stringify(emptyState)]
  );
  const stateRes = await client.query(
    `SELECT state, entity_version FROM societ_tenant_state WHERE tenant_id = $1 FOR UPDATE`,
    [params.tenantId]
  );
  const repo = await loadEntities(client, params.tenantId, stateRes.rows[0]);
  const ptTx = repo.recordSponsoredGreenPoints({
    householdId: params.householdId,
    pointsChange: bonus,
    reason: params.reason ?? `Bonus sponsor: ${prog.name} (${params.sourceActivityId})`,
    programId: prog.id,
    sourceActivityId: params.sourceActivityId,
  });
  await saveEntities(client, params.tenantId, repo.exportState());

  await client.query(
    `UPDATE carbon_reward_programs SET used_points = used_points + $3 WHERE tenant_id = $1 AND id = $2`,
    [params.tenantId, prog.id, bonus]
  );
  const awardId = randomUUID();
  await client.query(
    `INSERT INTO carbon_reward_awards
       (tenant_id, id, program_id, source_activity_id, household_id, benefit_kind, award_day, points_awarded, circular_point_tx_id, status, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'AWARDED',$10)`,
    [params.tenantId, awardId, prog.id, params.sourceActivityId, params.householdId, benefitKind, awardDay, bonus, ptTx.id, params.actorId]
  );

  return {
    ok: true,
    replayed: false,
    awardId,
    pointsAwarded: bonus,
    remainingBudget: prog.max_points - (prog.used_points + bonus),
    circularPointTxId: ptTx.id,
    householdGreenPoints: ptTx.balanceAfter,
  };
}
