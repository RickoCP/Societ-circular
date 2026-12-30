import type pg from 'pg';
import { isCarbonEnabled } from '../config.ts';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';

interface OutboxCandidate {
  sourceType: string;
  sourceId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

/**
 * Checks whether a weighing record is frozen in any Carbon MRV snapshot before
 * allowing operational updates to proceed.
 */
export async function assertWeighingNotCarbonFrozen(
  client: pg.PoolClient,
  tenantId: string,
  weighingId: string
): Promise<void> {
  if (!isCarbonEnabled()) return;
  const check = await client.query(
    `SELECT id FROM carbon_source_lots
     WHERE tenant_id = $1 AND source_kind = 'WEIGHING' AND source_id = $2 AND is_frozen = true
     LIMIT 1`,
    [tenantId, weighingId]
  );
  if (check.rowCount && check.rowCount > 0) {
    const err = new Error('Penimbangan sudah terkunci (FROZEN) pada laporan MRV Carbon; gunakan alur koreksi berversi');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
}

const ALLOWED_OUTBOX_FIELDS = [
  'id',
  'facilityId',
  'tpsId',
  'wasteType',
  'netKg',
  'grossKg',
  'tareKg',
  'weighedAt',
  'method',
  'inputKg',
  'outputKg',
  'residueKg',
  'sourceWeighingId',
  'sourceInputs',
  'startDate',
  'actualHarvestedAt',
  'weightKg',
  'transferredAt',
  'netWeightKg',
  'timestamp',
  'routeId',
  'externalTicketRef',
  'vehiclePlate',
  'destinationTpa',
  'materialId',
  'salePricePerKg',
  'paymentStatus',
] as const;

function sanitizeOutboxPayload(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of ALLOWED_OUTBOX_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(raw, field) && raw[field] !== undefined) {
      out[field] = raw[field];
    }
  }
  return out;
}

/**
 * Atomically emits transactional outbox events inside the SAME PostgreSQL transaction
 * as the operational state write so Carbon workers can ingest without split commits.
 * Strips personal data (household names, addresses, phones, GPS) via explicit allowlist.
 */
export async function emitCarbonOutbox(
  client: pg.PoolClient,
  tenantId: string,
  method: string,
  routePath: string,
  responseBody: unknown
): Promise<void> {
  if (!isCarbonEnabled()) return;
  if (!responseBody || typeof responseBody !== 'object') return;
  const body = responseBody as Record<string, unknown>;
  const candidates: OutboxCandidate[] = [];

  if (routePath === '/tps/weighing' && method === 'POST' && body.record && typeof body.record === 'object') {
    const r = body.record as Record<string, unknown>;
    if (typeof r.id === 'string') {
      candidates.push({ sourceType: 'WEIGHING', sourceId: r.id, eventType: 'weighing.committed', payload: sanitizeOutboxPayload(r) });
    }
  } else if (routePath.startsWith('/tps/weighing/') && method === 'PATCH' && body.record && typeof body.record === 'object') {
    const r = body.record as Record<string, unknown>;
    if (typeof r.id === 'string') {
      candidates.push({ sourceType: 'WEIGHING', sourceId: r.id, eventType: 'weighing.corrected', payload: sanitizeOutboxPayload(r) });
    }
  } else if (routePath === '/tps/batches' && method === 'POST' && body.batch && typeof body.batch === 'object') {
    const b = body.batch as Record<string, unknown>;
    if (typeof b.id === 'string') {
      candidates.push({ sourceType: 'BATCH_OUTPUT', sourceId: b.id, eventType: 'batch.started', payload: sanitizeOutboxPayload(b) });
    }
  } else if (routePath.endsWith('/harvest') && method === 'POST' && body.batch && typeof body.batch === 'object') {
    const b = body.batch as Record<string, unknown>;
    if (typeof b.id === 'string') {
      candidates.push({ sourceType: 'BATCH_OUTPUT', sourceId: b.id, eventType: 'batch.harvested', payload: sanitizeOutboxPayload(b) });
    }
  } else if (routePath === '/tps/residue-transfer' && method === 'POST' && body.transfer && typeof body.transfer === 'object') {
    const t = body.transfer as Record<string, unknown>;
    if (typeof t.id === 'string') {
      candidates.push({ sourceType: 'RESIDUE', sourceId: t.id, eventType: 'residue.transferred', payload: sanitizeOutboxPayload(t) });
    }
  } else if (routePath === '/waste-bank/transactions' && method === 'POST' && body.transaction && typeof body.transaction === 'object') {
    const tx = body.transaction as Record<string, unknown>;
    if (typeof tx.id === 'string') {
      candidates.push({ sourceType: 'BANK_DEPOSIT', sourceId: tx.id, eventType: 'bank.deposit.created', payload: sanitizeOutboxPayload(tx) });
    }
  } else if (routePath.startsWith('/waste-bank/transactions/') && routePath.endsWith('/void') && method === 'POST' && body.transaction && typeof body.transaction === 'object') {
    const tx = body.transaction as Record<string, unknown>;
    if (typeof tx.id === 'string') {
      candidates.push({ sourceType: 'BANK_DEPOSIT', sourceId: tx.id, eventType: 'bank.deposit.voided', payload: sanitizeOutboxPayload(tx) });
    }
  } else if (routePath === '/offtakers/sales' && method === 'POST' && body.sale && typeof body.sale === 'object') {
    const s = body.sale as Record<string, unknown>;
    if (typeof s.id === 'string') {
      candidates.push({ sourceType: 'MATERIAL_SALE', sourceId: s.id, eventType: 'sale.recorded', payload: sanitizeOutboxPayload(s) });
    }
  } else if (routePath.startsWith('/offtakers/sales/') && routePath.endsWith('/settle') && method === 'POST' && body.sale && typeof body.sale === 'object') {
    const s = body.sale as Record<string, unknown>;
    if (typeof s.id === 'string') {
      candidates.push({ sourceType: 'MATERIAL_SALE', sourceId: s.id, eventType: 'sale.settled', payload: sanitizeOutboxPayload(s) });
    }
  }

  for (const c of candidates) {
    const revRes = await client.query<{ next_rev: number }>(
      `SELECT COALESCE(MAX(revision), 0) + 1 AS next_rev
       FROM carbon_operational_outbox
       WHERE tenant_id = $1 AND source_type = $2 AND source_id = $3`,
      [tenantId, c.sourceType, c.sourceId]
    );
    const revision = Number(revRes.rows[0]?.next_rev ?? 1);
    const payloadHash = sha256Hex(canonicalJson(c.payload));
    await client.query(
      `INSERT INTO carbon_operational_outbox
         (tenant_id, source_type, source_id, revision, event_type, payload, payload_hash)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
       ON CONFLICT (tenant_id, source_type, source_id, revision, event_type) DO NOTHING`,
      [tenantId, c.sourceType, c.sourceId, revision, c.eventType, JSON.stringify(c.payload), payloadHash]
    );
  }
}
