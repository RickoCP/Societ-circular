import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';

export const CORPORATE_DISCLOSURE_LABEL = 'Laporan layanan pengolahan sampah';

export async function isActiveServiceMember(
  client: pg.PoolClient,
  tenantId: string,
  serviceAccountId: string,
  actorId: string
): Promise<{ isMember: boolean; memberRole: string | null }> {
  const res = await client.query<{ member_role: string }>(
    `SELECT member_role FROM carbon_service_members
     WHERE tenant_id = $1 AND service_account_id = $2 AND actor_id = $3 AND active = true`,
    [tenantId, serviceAccountId, actorId]
  );
  if (!res.rowCount) return { isMember: false, memberRole: null };
  return { isMember: true, memberRole: res.rows[0].member_role };
}

export async function attributeSourceShare(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    sourceLotId: string;
    serviceAccountId: string;
    serviceSiteId?: string;
    quantityGram: bigint;
    attributionMethod?: string;
    notes?: string;
    actorId: string;
  }
): Promise<{ ok: true; id: string; totalSharedGram: string; lotQuantityGram: string } | { ok: false; statusCode: number; code: string; error: string }> {
  const lotRes = await client.query<{ id: string; quantity_gram: string }>(
    `SELECT id, quantity_gram::text FROM carbon_source_lots WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [params.tenantId, params.sourceLotId]
  );
  if (!lotRes.rowCount) {
    return { ok: false, statusCode: 404, code: 'SOURCE_LOT_NOT_FOUND', error: 'Lot sumber tidak ditemukan.' };
  }
  const lotGram = BigInt(lotRes.rows[0].quantity_gram);
  const existingRes = await client.query<{ total: string }>(
    `SELECT COALESCE(SUM(quantity_gram), 0)::text AS total
     FROM carbon_source_shares
     WHERE tenant_id = $1 AND source_lot_id = $2 AND service_account_id <> $3`,
    [params.tenantId, params.sourceLotId, params.serviceAccountId]
  );
  const otherShared = BigInt(existingRes.rows[0]?.total ?? '0');
  if (otherShared + params.quantityGram > lotGram) {
    return {
      ok: false,
      statusCode: 409,
      code: 'SOURCE_SHARE_EXCEEDS_LOT',
      error: `Total atribusi pelanggan (${(otherShared + params.quantityGram).toString()} g) melebihi berat bersih lot (${lotGram.toString()} g).`,
    };
  }
  const id = randomUUID();
  const upsertRes = await client.query<{ id: string }>(
    `INSERT INTO carbon_source_shares
       (tenant_id, id, source_lot_id, service_account_id, service_site_id, quantity_gram, attribution_method, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (tenant_id, source_lot_id, service_account_id)
     DO UPDATE SET quantity_gram = EXCLUDED.quantity_gram, service_site_id = EXCLUDED.service_site_id, notes = EXCLUDED.notes
     RETURNING id`,
    [
      params.tenantId,
      id,
      params.sourceLotId,
      params.serviceAccountId,
      params.serviceSiteId ?? null,
      params.quantityGram.toString(),
      params.attributionMethod ?? 'DIRECT_TICKET',
      params.notes ?? null,
      params.actorId,
    ]
  );
  return {
    ok: true,
    id: upsertRes.rows[0].id,
    totalSharedGram: (otherShared + params.quantityGram).toString(),
    lotQuantityGram: lotGram.toString(),
  };
}

export function computeBillableAmountRp(params: {
  rateBasis: string;
  unitRateRp: bigint;
  quantityGram: bigint;
  pickupCount: number;
}): bigint {
  if (params.rateBasis === 'PER_KG_RECEIVED' || params.rateBasis === 'PER_KG_PROCESSED') {
    // Round half-up: (grams * ratePerKg + 500) / 1000
    return (params.quantityGram * params.unitRateRp + 500n) / 1000n;
  }
  if (params.rateBasis === 'PER_PICKUP') {
    return BigInt(params.pickupCount) * params.unitRateRp;
  }
  return params.unitRateRp;
}

export async function generateCorporateServiceReport(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    contractId: string;
    periodStart: string;
    periodEnd: string;
    actorId: string;
  }
): Promise<
  | { ok: true; report: Record<string, unknown>; lines: Array<Record<string, unknown>> }
  | { ok: false; statusCode: number; code: string; error: string }
> {
  const cRes = await client.query<{
    id: string;
    service_account_id: string;
    contract_code: string;
    rate_basis: string;
    unit_rate_rp: string;
    status: string;
  }>(
    `SELECT id, service_account_id, contract_code, rate_basis, unit_rate_rp::text, status
     FROM carbon_service_contracts WHERE tenant_id = $1 AND id = $2 FOR SHARE`,
    [params.tenantId, params.contractId]
  );
  if (!cRes.rowCount) {
    return { ok: false, statusCode: 404, code: 'CONTRACT_NOT_FOUND', error: 'Kontrak layanan tidak ditemukan.' };
  }
  const contract = cRes.rows[0];
  if (contract.status !== 'ACTIVE') {
    return { ok: false, statusCode: 409, code: 'CONTRACT_NOT_ACTIVE', error: 'Kontrak layanan belum berstatus ACTIVE.' };
  }

  const sharesRes = await client.query<{
    share_id: string;
    source_lot_id: string;
    quantity_gram: string;
    source_id: string;
    waste_type: string;
    occurred_at: string;
  }>(
    `SELECT s.id AS share_id, s.source_lot_id, s.quantity_gram::text, l.source_id, l.waste_category AS waste_type, l.observed_at::text AS occurred_at
     FROM carbon_source_shares s
     JOIN carbon_source_lots l ON (l.tenant_id, l.id) = (s.tenant_id, s.source_lot_id)
     WHERE s.tenant_id = $1
       AND s.service_account_id = $2
       AND l.observed_at >= ($3::date)::timestamp AT TIME ZONE 'Asia/Jakarta'
       AND l.observed_at < (($4::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')
     ORDER BY l.observed_at ASC, s.id ASC`,
    [params.tenantId, contract.service_account_id, params.periodStart, params.periodEnd]
  );

  let receivedGram = 0n;
  let allocatedGram = 0n;
  let wipGram = 0n;
  let deliveredGram = 0n;
  let residueGram = 0n;
  const unitRateRp = BigInt(contract.unit_rate_rp);

  const candidateLines: Array<{
    billableKey: string;
    sourceLotId: string | null;
    quantityGram: bigint;
    amountRp: bigint;
    description: string;
  }> = [];

  for (const sh of sharesRes.rows) {
    const shareGram = BigInt(sh.quantity_gram);
    receivedGram += shareGram;

    // Inspect allocations linked to this source lot proportionally
    const allocRes = await client.query<{
      allocated_gram: string;
      stage: string | null;
      output_gram: string | null;
      residue_gram: string | null;
      input_gram: string | null;
      receipt_gram: string | null;
    }>(
      `SELECT a.quantity_gram::text AS allocated_gram,
              pe.processing_stage AS stage,
              pe.output_gram::text,
              pe.residue_gram::text,
              pe.input_gram::text,
              (SELECT COALESCE(SUM(r.received_gram), 0)::text
               FROM carbon_outcome_receipts r
               WHERE r.tenant_id = a.tenant_id AND r.activity_id = a.destination_activity_id AND r.review_status <> 'REJECTED') AS receipt_gram
       FROM carbon_source_allocations a
       LEFT JOIN carbon_process_events pe
         ON pe.tenant_id = a.tenant_id AND pe.activity_id = a.destination_activity_id
       WHERE a.tenant_id = $1 AND a.lot_id = $2`,
      [params.tenantId, sh.source_lot_id]
    );

    let lotAllocated = 0n;
    for (const al of allocRes.rows) {
      const aGram = BigInt(al.allocated_gram);
      const bounded = aGram < shareGram ? aGram : shareGram;
      lotAllocated += bounded;
      if (al.stage && al.stage !== 'HARVESTED') {
        wipGram += bounded;
      } else if (al.input_gram && BigInt(al.input_gram) > 0n) {
        const inp = BigInt(al.input_gram);
        const rec = BigInt(al.receipt_gram ?? '0');
        const resG = BigInt(al.residue_gram ?? '0');
        deliveredGram += (rec * bounded) / inp;
        residueGram += (resG * bounded) / inp;
      }
    }
    allocatedGram += lotAllocated;

    if (contract.rate_basis === 'PER_KG_RECEIVED' || contract.rate_basis === 'PER_KG_PROCESSED' || contract.rate_basis === 'PER_PICKUP') {
      const qtyForBill = contract.rate_basis === 'PER_KG_PROCESSED' ? lotAllocated : shareGram;
      const amt = computeBillableAmountRp({
        rateBasis: contract.rate_basis,
        unitRateRp,
        quantityGram: qtyForBill,
        pickupCount: 1,
      });
      candidateLines.push({
        billableKey: `${contract.rate_basis}:${sh.source_lot_id}`,
        sourceLotId: sh.source_lot_id,
        quantityGram: qtyForBill,
        amountRp: amt,
        description: `Layanan ${sh.waste_type} (${sh.source_id})`,
      });
    }
  }

  if (contract.rate_basis === 'FIXED_FEE') {
    candidateLines.push({
      billableKey: `FIXED_FEE:${params.periodStart}:${params.periodEnd}`,
      sourceLotId: null,
      quantityGram: receivedGram,
      amountRp: unitRateRp,
      description: `Biaya tetap layanan periode ${params.periodStart} s.d. ${params.periodEnd}`,
    });
  }

  const gapGram = receivedGram - deliveredGram - residueGram - wipGram;
  const reportNo = `SRV-${contract.contract_code}-${params.periodStart.replaceAll('-', '')}`;
  const verRes = await client.query<{ next_v: number }>(
    `SELECT COALESCE(MAX(version), 0) + 1 AS next_v
     FROM carbon_service_reports WHERE tenant_id = $1 AND report_no = $2`,
    [params.tenantId, reportNo]
  );
  const version = Number(verRes.rows[0]?.next_v ?? 1);
  const reportId = randomUUID();

  // Check already-billed keys on this contract to prevent double-billing across versions
  const existingKeysRes = await client.query<{ billable_key: string }>(
    `SELECT billable_key FROM carbon_service_lines WHERE tenant_id = $1 AND contract_id = $2`,
    [params.tenantId, contract.id]
  );
  const alreadyBilled = new Set(existingKeysRes.rows.map((r) => r.billable_key));
  const freshLines = candidateLines.filter((l) => !alreadyBilled.has(l.billableKey));
  const subtotalRp = freshLines.reduce((acc, l) => acc + l.amountRp, 0n);

  const manifest = {
    reportNo,
    version,
    serviceAccountId: contract.service_account_id,
    contractId: contract.id,
    periodStart: params.periodStart,
    periodEnd: params.periodEnd,
    receivedGram: receivedGram.toString(),
    allocatedGram: allocatedGram.toString(),
    wipGram: wipGram.toString(),
    deliveredGram: deliveredGram.toString(),
    residueGram: residueGram.toString(),
    gapGram: gapGram.toString(),
    subtotalRp: subtotalRp.toString(),
    lineKeys: freshLines.map((l) => l.billableKey).sort(),
    disclosureLabel: CORPORATE_DISCLOSURE_LABEL,
  };
  const manifestHash = sha256Hex(canonicalJson(manifest));

  await client.query(
    `INSERT INTO carbon_service_reports
       (tenant_id, id, service_account_id, contract_id, report_no, version, period_start, period_end, status,
        received_gram, allocated_gram, wip_gram, delivered_gram, residue_gram, gap_gram, subtotal_rp,
        disclosure_label, manifest_hash, prepared_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'DRAFT',$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
    [
      params.tenantId,
      reportId,
      contract.service_account_id,
      contract.id,
      reportNo,
      version,
      params.periodStart,
      params.periodEnd,
      receivedGram.toString(),
      allocatedGram.toString(),
      wipGram.toString(),
      deliveredGram.toString(),
      residueGram.toString(),
      gapGram.toString(),
      subtotalRp.toString(),
      CORPORATE_DISCLOSURE_LABEL,
      manifestHash,
      params.actorId,
    ]
  );

  const insertedLines: Array<Record<string, unknown>> = [];
  for (const l of freshLines) {
    const lineId = randomUUID();
    await client.query(
      `INSERT INTO carbon_service_lines
         (tenant_id, id, report_id, contract_id, source_lot_id, billable_key, rate_basis, quantity_gram, unit_rate_rp, amount_rp, status, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'ACTIVE',$11)`,
      [
        params.tenantId,
        lineId,
        reportId,
        contract.id,
        l.sourceLotId,
        l.billableKey,
        contract.rate_basis,
        l.quantityGram.toString(),
        unitRateRp.toString(),
        l.amountRp.toString(),
        l.description,
      ]
    );
    insertedLines.push({
      id: lineId,
      billableKey: l.billableKey,
      sourceLotId: l.sourceLotId,
      quantityGram: l.quantityGram.toString(),
      unitRateRp: unitRateRp.toString(),
      amountRp: l.amountRp.toString(),
      status: 'ACTIVE',
      description: l.description,
    });
  }

  return {
    ok: true,
    report: {
      id: reportId,
      reportNo,
      version,
      serviceAccountId: contract.service_account_id,
      contractId: contract.id,
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      status: 'DRAFT',
      receivedGram: receivedGram.toString(),
      allocatedGram: allocatedGram.toString(),
      wipGram: wipGram.toString(),
      deliveredGram: deliveredGram.toString(),
      residueGram: residueGram.toString(),
      gapGram: gapGram.toString(),
      subtotalRp: subtotalRp.toString(),
      skippedAlreadyBilledCount: candidateLines.length - freshLines.length,
      disclosureLabel: CORPORATE_DISCLOSURE_LABEL,
      manifestHash,
    },
    lines: insertedLines,
  };
}
