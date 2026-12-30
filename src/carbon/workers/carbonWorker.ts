import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { getCarbonWorkerBatchSize } from '../config.ts';
import { kgToGramsExact, sha256Hex, canonicalJson } from '../domain/decimal.ts';
import { buildPhysicalLotKey } from '../domain/massTrace.ts';

export interface WorkerCycleResult {
  claimed: number;
  processed: number;
  waitingMapping: number;
  retried: number;
  dlq: number;
  skippedUnmapped: number;
}

/**
 * Processes pending carbon_operational_outbox rows using SKIP LOCKED, lease_token
 * verification, WAITING_MAPPING state for unmapped events (without burning retries),
 * lot origin conflict tracking on downward revisions, idempotent batch allocation
 * mirroring, and DLQ after max attempts.
 */
export async function runCarbonOutboxCycle(
  pool: pg.Pool,
  batchSize = getCarbonWorkerBatchSize(),
  maxAttempts = 5
): Promise<WorkerCycleResult> {
  const result: WorkerCycleResult = {
    claimed: 0,
    processed: 0,
    waitingMapping: 0,
    retried: 0,
    dlq: 0,
    skippedUnmapped: 0,
  };
  const leaseToken = randomUUID();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const claimedRes = await client.query<{
      id: string;
      tenant_id: string;
      source_type: string;
      source_id: string;
      revision: number;
      event_type: string;
      payload: Record<string, unknown>;
      payload_hash: string;
      attempts: number;
    }>(
      `WITH picked AS (
         SELECT id FROM carbon_operational_outbox
         WHERE (status = 'PENDING' AND next_retry_at <= now())
            OR (status = 'PROCESSING' AND lease_until < now())
         ORDER BY id ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE carbon_operational_outbox o
       SET status = 'PROCESSING',
           lease_until = now() + interval '60 seconds',
           lease_token = $2,
           attempts = o.attempts + 1
       FROM picked
       WHERE o.id = picked.id
       RETURNING o.id, o.tenant_id, o.source_type, o.source_id, o.revision, o.event_type, o.payload, o.payload_hash, o.attempts`,
      [batchSize, leaseToken]
    );
    await client.query('COMMIT');

    result.claimed = claimedRes.rowCount ?? 0;

    for (const row of claimedRes.rows) {
      const rowClient = await pool.connect();
      try {
        await rowClient.query('BEGIN');
        // Verify lease ownership before performing work
        const leaseCheck = await rowClient.query(
          `SELECT id FROM carbon_operational_outbox WHERE id = $1 AND status = 'PROCESSING' AND lease_token = $2 FOR UPDATE`,
          [row.id, leaseToken]
        );
        if (!leaseCheck.rowCount) {
          await rowClient.query('ROLLBACK');
          continue;
        }

        const payload = row.payload ?? {};
        let resultRef: string | null = null;

        if (['WEIGHING', 'BANK_DEPOSIT', 'BATCH_OUTPUT', 'RESIDUE'].includes(row.source_type)) {
          let facilityId: string | null =
            typeof payload.facilityId === 'string' && /^[0-9a-f-]{36}$/i.test(payload.facilityId)
              ? payload.facilityId
              : null;

          if (facilityId) {
            const facCheck = await rowClient.query<{ id: string; active: boolean }>(
              `SELECT id, active FROM carbon_facilities WHERE tenant_id = $1 AND id = $2`,
              [row.tenant_id, facilityId]
            );
            if (!facCheck.rowCount || !facCheck.rows[0].active) {
              facilityId = null;
            }
          }

          if (!facilityId) {
            const mapRes = await rowClient.query<{ facility_id: string }>(
              `SELECT m.facility_id
               FROM carbon_source_mappings m
               JOIN carbon_facilities f ON (f.tenant_id, f.id) = (m.tenant_id, m.facility_id)
               WHERE m.tenant_id = $1 AND m.status = 'ACTIVE' AND f.active = true
                 AND ((m.source_kind = $2 AND m.legacy_id = $3) OR (m.source_kind = 'TPS_LEGACY' AND m.legacy_id = $4))
               ORDER BY CASE WHEN m.source_kind = $2 THEN 0 ELSE 1 END
               LIMIT 1`,
              [row.tenant_id, row.source_type, row.source_id, String(payload.tpsId ?? '')]
            );
            facilityId = mapRes.rows[0]?.facility_id ?? null;
          }

          if (!facilityId) {
            // Park event in WAITING_MAPPING without consuming retries or marking PROCESSED
            await rowClient.query(
              `UPDATE carbon_operational_outbox
               SET status = 'WAITING_MAPPING',
                   waiting_since = COALESCE(waiting_since, now()),
                   waiting_reason = 'Fasilitas aktif belum dipetakan untuk sumber ini',
                   lease_until = NULL,
                   lease_token = NULL,
                   attempts = GREATEST(0, attempts - 1)
               WHERE id = $1 AND lease_token = $2`,
              [row.id, leaseToken]
            );
            await rowClient.query('COMMIT');
            result.waitingMapping++;
            result.skippedUnmapped++;
            continue;
          }

          let quantityGram = 0n;
          const rawKg =
            row.source_type === 'WEIGHING'
              ? Number(payload.netKg ?? 0)
              : row.source_type === 'BANK_DEPOSIT'
                ? Number(payload.netWeightKg ?? 0)
                : row.source_type === 'BATCH_OUTPUT'
                  ? Number(payload.outputKg ?? 0)
                  : Number(payload.weightKg ?? 0);
          if (Number.isFinite(rawKg) && rawKg >= 0) {
            quantityGram = kgToGramsExact(rawKg);
          }

          const observedAtRaw = String(
            payload.weighedAt ?? payload.timestamp ?? payload.actualHarvestedAt ?? payload.transferredAt ?? new Date().toISOString()
          );
          const observedAt = Number.isFinite(Date.parse(observedAtRaw))
            ? new Date(observedAtRaw).toISOString()
            : new Date().toISOString();
          const wasteCategory = String(
            payload.wasteType ?? payload.method ?? (row.source_type === 'BANK_DEPOSIT' ? 'RECYCLABLE' : 'RESIDUE')
          );
          const physicalLotKey = buildPhysicalLotKey({
            tenantId: row.tenant_id,
            facilityId,
            sourceKind: row.source_type as 'WEIGHING' | 'BANK_DEPOSIT' | 'BATCH_OUTPUT' | 'RESIDUE',
            sourceId: row.source_id,
          });
          const snapshotHash = sha256Hex(canonicalJson({ ...payload, revision: row.revision, facilityId }));
          const newLotId = randomUUID();

          const insLot = await rowClient.query<{ id: string }>(
            `INSERT INTO carbon_source_lots
               (tenant_id, id, facility_id, source_kind, source_id, revision, physical_lot_key, observed_at, quantity_gram, waste_category, quality_status, eligibility_status, snapshot_hash, metadata)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'UNREVIEWED', $11, $12, $13::jsonb)
             ON CONFLICT (tenant_id, source_kind, source_id, revision) DO NOTHING
             RETURNING id`,
            [
              row.tenant_id,
              newLotId,
              facilityId,
              row.source_type,
              row.source_id,
              row.revision,
              physicalLotKey,
              observedAt,
              quantityGram.toString(),
              wasteCategory,
              wasteCategory === 'B3_SPECIAL' ? 'EXCLUDED' : 'NEEDS_EVIDENCE',
              snapshotHash,
              JSON.stringify({ eventType: row.event_type, outboxId: row.id }),
            ]
          );

          const lotId =
            insLot.rows[0]?.id ??
            (
              await rowClient.query<{ id: string }>(
                `SELECT id FROM carbon_source_lots WHERE tenant_id = $1 AND source_kind = $2 AND source_id = $3 AND revision = $4`,
                [row.tenant_id, row.source_type, row.source_id, row.revision]
              )
            ).rows[0]?.id ??
            newLotId;
          resultRef = lotId;

          // Maintain carbon_lot_origins & detect downward revision allocation conflicts (C04)
          const allocSumRes = await rowClient.query<{ used_gram: string }>(
            `SELECT COALESCE(SUM(a.quantity_gram), 0)::text AS used_gram
             FROM carbon_source_allocations a
             JOIN carbon_source_lots l ON (l.tenant_id, l.id) = (a.tenant_id, a.lot_id)
             WHERE a.tenant_id = $1 AND l.physical_lot_key = $2 AND a.status = 'ACTIVE'`,
            [row.tenant_id, physicalLotKey]
          );
          const usedGram = BigInt(allocSumRes.rows[0]?.used_gram ?? '0');
          const conflictGram = usedGram > quantityGram ? usedGram - quantityGram : 0n;
          const reconStatus = conflictGram > 0n ? 'CONFLICT_OVERALLOCATED' : 'OK';

          await rowClient.query(
            `INSERT INTO carbon_lot_origins
               (tenant_id, id, facility_id, physical_lot_key, active_lot_id, active_revision, active_quantity_gram, conflict_gram, reconciliation_status, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
             ON CONFLICT (tenant_id, physical_lot_key) DO UPDATE
             SET active_lot_id = CASE WHEN EXCLUDED.active_revision >= carbon_lot_origins.active_revision THEN EXCLUDED.active_lot_id ELSE carbon_lot_origins.active_lot_id END,
                 active_revision = GREATEST(carbon_lot_origins.active_revision, EXCLUDED.active_revision),
                 active_quantity_gram = CASE WHEN EXCLUDED.active_revision >= carbon_lot_origins.active_revision THEN EXCLUDED.active_quantity_gram ELSE carbon_lot_origins.active_quantity_gram END,
                 conflict_gram = EXCLUDED.conflict_gram,
                 reconciliation_status = CASE WHEN carbon_lot_origins.reconciliation_status = 'LINKED_SECONDARY' THEN 'LINKED_SECONDARY' ELSE EXCLUDED.reconciliation_status END,
                 updated_at = now()`,
            [
              row.tenant_id,
              randomUUID(),
              facilityId,
              physicalLotKey,
              lotId,
              row.revision,
              quantityGram.toString(),
              conflictGram.toString(),
              reconStatus,
            ]
          );

          // Mirror batch sourceInputs (or legacy sourceWeighingId) into carbon_source_allocations idempotently (C16)
          if (row.event_type === 'batch.started' || row.event_type === 'batch.harvested') {
            const inputs: Array<{ weighingId: string; quantityGram: bigint }> = [];
            if (Array.isArray(payload.sourceInputs)) {
              for (const rawIn of payload.sourceInputs) {
                if (rawIn && typeof rawIn === 'object') {
                  const obj = rawIn as Record<string, unknown>;
                  const wid = String(obj.weighingId ?? '');
                  const qg = Number(obj.quantityGram ?? 0);
                  if (wid && Number.isInteger(qg) && qg > 0) {
                    inputs.push({ weighingId: wid, quantityGram: BigInt(qg) });
                  }
                }
              }
            } else if (typeof payload.sourceWeighingId === 'string' && payload.sourceWeighingId) {
              const kg = Number(payload.inputKg ?? 0);
              if (Number.isFinite(kg) && kg > 0) {
                inputs.push({ weighingId: payload.sourceWeighingId, quantityGram: kgToGramsExact(kg) });
              }
            }

            for (const inp of inputs) {
              const wLot = await rowClient.query<{ id: string }>(
                `SELECT id FROM carbon_source_lots
                 WHERE tenant_id = $1 AND source_kind = 'WEIGHING' AND source_id = $2
                 ORDER BY revision DESC LIMIT 1`,
                [row.tenant_id, inp.weighingId]
              );
              if (wLot.rowCount && wLot.rows[0].id) {
                const existsAlloc = await rowClient.query(
                  `SELECT id FROM carbon_source_allocations
                   WHERE tenant_id = $1 AND lot_id = $2 AND destination_activity_id = $3 AND status = 'ACTIVE'`,
                  [row.tenant_id, wLot.rows[0].id, row.source_id]
                );
                if (!existsAlloc.rowCount) {
                  await rowClient.query(
                    `INSERT INTO carbon_source_allocations
                       (tenant_id, id, lot_id, destination_activity_id, destination_kind, quantity_gram, status, created_by)
                     VALUES ($1,$2,$3,$4,$5,$6,'ACTIVE','carbon_worker')`,
                    [
                      row.tenant_id,
                      randomUUID(),
                      wLot.rows[0].id,
                      row.source_id,
                      String(payload.method ?? 'COMPOST_AEROBIC'),
                      inp.quantityGram.toString(),
                    ]
                  );
                }
              }
            }
          }

          if (row.event_type === 'batch.harvested' || row.event_type === 'residue.transferred') {
            const inputGram =
              row.event_type === 'batch.harvested' ? kgToGramsExact(Number(payload.inputKg ?? 0)) : quantityGram;
            const outputGram =
              row.event_type === 'batch.harvested' ? kgToGramsExact(Number(payload.outputKg ?? 0)) : 0n;
            const residueGram =
              row.event_type === 'batch.harvested' ? kgToGramsExact(Number(payload.residueKg ?? 0)) : quantityGram;
            const unexplainedGapGram =
              row.event_type === 'batch.harvested' ? inputGram - outputGram - residueGram : 0n;
            const processKind =
              row.event_type === 'residue.transferred'
                ? 'RESIDUE_TRANSFER'
                : String(payload.method ?? 'COMPOST_AEROBIC');
            const existingEv = await rowClient.query(
              `SELECT id FROM carbon_process_events WHERE tenant_id = $1 AND activity_id = $2 AND source_hash = $3 LIMIT 1`,
              [row.tenant_id, row.source_id, snapshotHash]
            );
            if (!existingEv.rowCount) {
              await rowClient.query(
                `INSERT INTO carbon_process_events
                   (tenant_id, id, facility_id, activity_id, process_kind, started_at, finished_at, input_gram, output_gram, residue_gram, unexplained_gap_gram, processing_stage, source_hash, created_by)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'carbon_worker')`,
                [
                  row.tenant_id,
                  randomUUID(),
                  facilityId,
                  row.source_id,
                  processKind,
                  typeof payload.startDate === 'string' && Number.isFinite(Date.parse(payload.startDate))
                    ? new Date(payload.startDate).toISOString()
                    : null,
                  observedAt,
                  inputGram.toString(),
                  outputGram.toString(),
                  residueGram.toString(),
                  unexplainedGapGram.toString(),
                  row.event_type === 'batch.harvested' ? 'HARVESTED' : 'TRANSFERRED',
                  snapshotHash,
                ]
              );
            }
          }
        }

        await rowClient.query(
          `UPDATE carbon_operational_outbox
           SET status = 'PROCESSED', processed_at = now(), lease_until = NULL, lease_token = NULL, waiting_since = NULL, waiting_reason = NULL, last_error = NULL, result_ref = $3
           WHERE id = $1 AND lease_token = $2`,
          [row.id, leaseToken, resultRef]
        );
        await rowClient.query('COMMIT');
        result.processed++;
      } catch (e) {
        await rowClient.query('ROLLBACK').catch(() => {});
        const msg = e instanceof Error ? e.message.slice(0, 400) : 'Worker processing error';
        const isDlq = row.attempts >= maxAttempts;
        const backoffSec = Math.min(300, 2 ** row.attempts * 5);
        await pool.query(
          `UPDATE carbon_operational_outbox
           SET status = $2,
               lease_until = NULL,
               lease_token = NULL,
               next_retry_at = now() + ($3 || ' seconds')::interval,
               last_error = $4
           WHERE id = $1 AND lease_token = $5`,
          [row.id, isDlq ? 'DLQ' : 'PENDING', String(backoffSec), msg, leaseToken]
        );
        if (isDlq) result.dlq++;
        else result.retried++;
      } finally {
        rowClient.release();
      }
    }
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }

  return result;
}

export interface IntegrationJobsCycleResult {
  claimed: number;
  completed: number;
  retried: number;
  dlq: number;
}

/**
 * Claims and processes carbon_integration_jobs using SKIP LOCKED, bounded
 * leasing, exponential backoff, and DLQ on max attempts.
 * Never fabricates remote provider success when an authorized endpoint is unconfigured.
 */
export async function runCarbonIntegrationJobsCycle(
  pool: pg.Pool,
  batchSize = getCarbonWorkerBatchSize()
): Promise<IntegrationJobsCycleResult> {
  const result: IntegrationJobsCycleResult = { claimed: 0, completed: 0, retried: 0, dlq: 0 };
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const claimedRes = await client.query<{
      tenant_id: string;
      id: string;
      provider: string;
      job_type: string;
      attempts: number;
      max_attempts: number;
    }>(
      `WITH picked AS (
         SELECT tenant_id, id FROM carbon_integration_jobs
         WHERE (state IN ('PENDING','RETRY') AND next_retry_at <= now())
            OR (state = 'RUNNING' AND lease_until < now())
         ORDER BY created_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE carbon_integration_jobs j
       SET state = 'RUNNING',
           lease_until = now() + interval '60 seconds',
           attempts = j.attempts + 1,
           updated_at = now()
       FROM picked
       WHERE (j.tenant_id, j.id) = (picked.tenant_id, picked.id)
       RETURNING j.tenant_id, j.id, j.provider, j.job_type, j.attempts, j.max_attempts`,
      [batchSize]
    );
    await client.query('COMMIT');
    result.claimed = claimedRes.rowCount ?? 0;

    for (const job of claimedRes.rows) {
      const isManual = job.provider.toLowerCase() === 'manual' || job.provider.toLowerCase() === 'test-only';
      if (isManual) {
        await pool.query(
          `UPDATE carbon_integration_jobs
           SET state = 'COMPLETED', lease_until = NULL, error_code = NULL, error_message = NULL, updated_at = now()
           WHERE tenant_id = $1 AND id = $2`,
          [job.tenant_id, job.id]
        );
        result.completed++;
      } else {
        const isDlq = job.attempts >= job.max_attempts;
        const backoffSec = Math.min(300, 2 ** job.attempts * 5);
        await pool.query(
          `UPDATE carbon_integration_jobs
           SET state = $3,
               lease_until = NULL,
               next_retry_at = now() + ($4 || ' seconds')::interval,
               error_code = 'PROVIDER_NOT_CONFIGURED',
               error_message = 'Integrasi API resmi provider belum dikonfigurasi; gunakan alur manual-first.',
               updated_at = now()
           WHERE tenant_id = $1 AND id = $2`,
          [job.tenant_id, job.id, isDlq ? 'DLQ' : 'RETRY', String(backoffSec)]
        );
        if (isDlq) result.dlq++;
        else result.retried++;
      }
    }
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }

  return result;
}
