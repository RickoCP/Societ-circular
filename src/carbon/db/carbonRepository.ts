import type pg from 'pg';
import { randomUUID } from 'node:crypto';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';
import { applyUnitMovement } from '../domain/creditLedger.ts';
import type { CarbonUnitBalance, CarbonUnitMovementType } from '../types.ts';
import { loadEntities, saveEntities } from '../../db/entityStore.ts';
import { Tps3rDatabaseRepository } from '../../db/repository.ts';

export async function appendCarbonAudit(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    projectId?: string | null;
    actorId: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    entityVersion?: number | null;
    beforeObj?: unknown;
    afterObj?: unknown;
    reason?: string | null;
    correlationId: string;
  }
): Promise<string> {
  const prevRes = await client.query<{ event_digest: string }>(
    `SELECT event_digest FROM carbon_audit_events WHERE tenant_id = $1 ORDER BY id DESC LIMIT 1`,
    [params.tenantId]
  );
  const prevDigest = prevRes.rows[0]?.event_digest ?? null;
  const beforeHash = params.beforeObj !== undefined ? sha256Hex(canonicalJson(params.beforeObj)) : null;
  const afterHash = params.afterObj !== undefined ? sha256Hex(canonicalJson(params.afterObj)) : null;
  const eventDigest = sha256Hex(
    canonicalJson({
      tenantId: params.tenantId,
      projectId: params.projectId ?? null,
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      entityVersion: params.entityVersion ?? null,
      beforeHash,
      afterHash,
      reason: params.reason ?? null,
      correlationId: params.correlationId,
      prevDigest,
    })
  );

  await client.query(
    `INSERT INTO carbon_audit_events
       (tenant_id, project_id, actor_id, actor_role, action, entity_type, entity_id, entity_version, before_hash, after_hash, reason, correlation_id, prev_digest, event_digest)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      params.tenantId,
      params.projectId ?? null,
      params.actorId,
      params.actorRole,
      params.action,
      params.entityType,
      params.entityId,
      params.entityVersion ?? null,
      beforeHash,
      afterHash,
      params.reason ?? null,
      params.correlationId,
      prevDigest,
      eventDigest,
    ]
  );

  return eventDigest;
}

/**
 * Concurrency-safe unit ledger movement executed inside the caller's PG transaction.
 * Locks the carbon_unit_lots row FOR UPDATE, validates ledger invariants, updates
 * materialized balances, and appends an immutable carbon_unit_events row.
 */
export async function postUnitMovement(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    lotId: string;
    movementType: CarbonUnitMovementType;
    qty: string;
    fromAccount?: string | null;
    toAccount?: string | null;
    externalRef?: string | null;
    postedBy: string;
    reversalRef?: string | null;
    idempotencyKey: string;
    notes?: string | null;
  }
): Promise<{ lot: Record<string, unknown>; eventId: string }> {
  const existingEv = await client.query<{ id: string }>(
    `SELECT id FROM carbon_unit_events WHERE tenant_id = $1 AND idempotency_key = $2`,
    [params.tenantId, params.idempotencyKey]
  );
  if (existingEv.rowCount && existingEv.rowCount > 0) {
    const lotRes = await client.query(
      `SELECT * FROM carbon_unit_lots WHERE tenant_id = $1 AND id = $2`,
      [params.tenantId, params.lotId]
    );
    return { lot: lotRes.rows[0], eventId: existingEv.rows[0].id };
  }

  const lotRes = await client.query<{
    id: string;
    original_qty: string;
    available_qty: string;
    reserved_qty: string;
    transferred_qty: string;
    retired_qty: string;
    revoked_qty: string;
    status: CarbonUnitBalance['status'];
    version: number;
  }>(
    `SELECT * FROM carbon_unit_lots WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [params.tenantId, params.lotId]
  );
  if (!lotRes.rowCount) {
    const err = new Error('Unit lot tidak ditemukan');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const row = lotRes.rows[0];
  const next = applyUnitMovement(
    {
      originalQty: row.original_qty,
      availableQty: row.available_qty,
      reservedQty: row.reserved_qty,
      transferredQty: row.transferred_qty,
      retiredQty: row.retired_qty,
      revokedQty: row.revoked_qty,
      status: row.status,
    },
    params.movementType,
    params.qty
  );

  const upd = await client.query(
    `UPDATE carbon_unit_lots
     SET available_qty = $3::numeric,
         reserved_qty = $4::numeric,
         transferred_qty = $5::numeric,
         retired_qty = $6::numeric,
         revoked_qty = $7::numeric,
         status = $8,
         version = version + 1,
         updated_at = now()
     WHERE tenant_id = $1 AND id = $2
     RETURNING *`,
    [
      params.tenantId,
      params.lotId,
      next.availableQty,
      next.reservedQty,
      next.transferredQty,
      next.retiredQty,
      next.revokedQty,
      next.status,
    ]
  );

  const eventId = randomUUID();
  await client.query(
    `INSERT INTO carbon_unit_events
       (tenant_id, id, lot_id, movement_type, qty, from_account, to_account, external_ref, posted_by, reversal_ref, idempotency_key, notes)
     VALUES ($1,$2,$3,$4,$5::numeric,$6,$7,$8,$9,$10,$11,$12)`,
    [
      params.tenantId,
      eventId,
      params.lotId,
      params.movementType,
      params.qty,
      params.fromAccount ?? null,
      params.toAccount ?? null,
      params.externalRef ?? null,
      params.postedBy,
      params.reversalRef ?? null,
      params.idempotencyKey,
      params.notes ?? null,
    ]
  );

  return { lot: upd.rows[0], eventId };
}

/**
 * Atomic same-transaction bridge posting a confirmed Carbon financial event into
 * both carbon_finance_postings AND operational societ_v2_cashflow.
 */
export async function postCarbonFinanceBridge(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    sourceType: string;
    sourceId: string;
    accountingEvent: string;
    category:
      | 'CARBON_SALE_RECEIPT'
      | 'CARBON_PROJECT_COST'
      | 'CARBON_VERIFICATION_COST'
      | 'CARBON_EXCHANGE_FEE'
      | 'CARBON_BENEFIT_PAYOUT'
      | 'CARBON_REFUND_REVERSAL';
    direction: 'INCOME' | 'EXPENSE';
    amountRp: bigint;
    title: string;
    date: string;
    actorId: string;
    actorName: string;
  }
): Promise<{ postingId: string; cashflowId: string }> {
  if (params.amountRp <= 0n || params.amountRp > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Nominal bridge tidak valid untuk posting kas');
  }
  const cashflowRef = `carbon_${params.sourceType.toLowerCase()}:${params.sourceId}:${params.accountingEvent}`;

  const existing = await client.query<{ id: string; cashflow_ref: string }>(
    `SELECT id, cashflow_ref FROM carbon_finance_postings
     WHERE tenant_id = $1 AND source_type = $2 AND source_id = $3 AND accounting_event = $4`,
    [params.tenantId, params.sourceType, params.sourceId, params.accountingEvent]
  );
  if (existing.rowCount && existing.rowCount > 0) {
    return { postingId: existing.rows[0].id, cashflowId: existing.rows[0].cashflow_ref };
  }

  // Lock tenant state row and update operational cashflow in the SAME transaction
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
  const entry = repo.recordCarbonBridgeCashflow(
    {
      type: params.direction,
      category: params.category,
      title: params.title,
      amountRp: Number(params.amountRp),
      date: params.date,
      referenceNo: cashflowRef,
    },
    params.actorName,
    'TREASURER'
  );
  await saveEntities(client, params.tenantId, repo.exportState());

  const postingId = randomUUID();
  await client.query(
    `INSERT INTO carbon_finance_postings
       (tenant_id, id, source_type, source_id, accounting_event, category, direction, amount_rp, cashflow_ref, posted_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      params.tenantId,
      postingId,
      params.sourceType,
      params.sourceId,
      params.accountingEvent,
      params.category,
      params.direction,
      params.amountRp.toString(),
      entry.id,
      params.actorId,
    ]
  );

  return { postingId, cashflowId: entry.id };
}
