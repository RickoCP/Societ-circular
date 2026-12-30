import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';
import { createPartnerAdapter, type PartnerCode } from '../adapters/partnerAdapter.ts';

export async function createFinancingPacketFromAggregates(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    caseId: string;
    consentId: string;
    actorId: string;
  }
): Promise<
  | { ok: true; id: string; version: number; payloadHash: string; status: string; summary: Record<string, unknown> }
  | { ok: false; statusCode: number; code: string; error: string }
> {
  const cRes = await client.query<{
    id: string;
    facility_id: string;
    title: string;
    purpose: string;
    asset_kind: string;
    requested_amount_rp: string;
    partner_code: PartnerCode;
    period_start: string;
    period_end: string;
  }>(
    `SELECT id, facility_id, title, purpose, asset_kind, requested_amount_rp::text, partner_code, period_start::text, period_end::text
     FROM carbon_financing_cases WHERE tenant_id = $1 AND id = $2 FOR SHARE`,
    [params.tenantId, params.caseId]
  );
  if (!cRes.rowCount) {
    return { ok: false, statusCode: 404, code: 'FINANCING_CASE_NOT_FOUND', error: 'Kasus pembiayaan tidak ditemukan.' };
  }
  const fCase = cRes.rows[0];

  const conRes = await client.query<{ id: string; status: string; scope_kind: string }>(
    `SELECT id, status, scope_kind FROM carbon_share_consents WHERE tenant_id = $1 AND id = $2 FOR SHARE`,
    [params.tenantId, params.consentId]
  );
  if (!conRes.rowCount || conRes.rows[0].status !== 'ACTIVE' || conRes.rows[0].scope_kind !== 'FINANCING') {
    return {
      ok: false,
      statusCode: 409,
      code: 'FINANCING_CONSENT_INACTIVE',
      error: 'Persetujuan berbagi data pembiayaan tidak aktif atau telah dicabut.',
    };
  }

  // Build strictly sanitized operational aggregates (zero citizen PII)
  const sourceAgg = await client.query<{ total_gram: string; lot_count: string }>(
    `SELECT COALESCE(SUM(quantity_gram), 0)::text AS total_gram, COUNT(*)::text AS lot_count
     FROM carbon_source_lots
     WHERE tenant_id = $1 AND facility_id = $2
       AND observed_at >= ($3::date)::timestamp AT TIME ZONE 'Asia/Jakarta'
       AND observed_at < (($4::date + 1)::timestamp AT TIME ZONE 'Asia/Jakarta')`,
    [params.tenantId, fCase.facility_id, fCase.period_start, fCase.period_end]
  );
  const evAgg = await client.query<{ accepted_count: string }>(
    `SELECT COUNT(*)::text AS accepted_count FROM carbon_evidence WHERE tenant_id = $1 AND status = 'ACCEPTED'`,
    [params.tenantId]
  );

  const summary = {
    caseId: fCase.id,
    title: fCase.title,
    purpose: fCase.purpose,
    assetKind: fCase.asset_kind,
    requestedAmountRp: fCase.requested_amount_rp,
    partnerCode: fCase.partner_code,
    periodStart: fCase.period_start,
    periodEnd: fCase.period_end,
    aggregates: {
      totalSourceGram: sourceAgg.rows[0]?.total_gram ?? '0',
      sourceLotCount: Number(sourceAgg.rows[0]?.lot_count ?? 0),
      acceptedEvidenceCount: Number(evAgg.rows[0]?.accepted_count ?? 0),
    },
    disclosure: 'Paket data pembiayaan agregat tanpa PII warga — bukan persetujuan kredit.',
  };

  const verRes = await client.query<{ next_v: number }>(
    `SELECT COALESCE(MAX(version), 0) + 1 AS next_v FROM carbon_financing_packets WHERE tenant_id = $1 AND case_id = $2`,
    [params.tenantId, fCase.id]
  );
  const version = Number(verRes.rows[0]?.next_v ?? 1);
  const payloadHash = sha256Hex(canonicalJson({ version, summary }));
  const id = randomUUID();

  await client.query(
    `INSERT INTO carbon_financing_packets
       (tenant_id, id, case_id, version, partner_code, consent_id, summary, payload_hash, status, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'CONSENTED',$9)`,
    [params.tenantId, id, fCase.id, version, fCase.partner_code, fCase.id ? params.consentId : null, JSON.stringify(summary), payloadHash, params.actorId]
  );

  return { ok: true, id, version, payloadHash, status: 'CONSENTED', summary };
}

export async function dispatchFinancingPacket(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    packetId: string;
    messageRef: string;
    actorId: string;
  }
): Promise<
  | { ok: true; deliveryId: string; status: string; mode: string; errorCode: string | null; errorMessage: string | null; notice: string }
  | { ok: false; statusCode: number; code: string; error: string }
> {
  const pRes = await client.query<{
    id: string;
    partner_code: PartnerCode;
    consent_id: string | null;
    summary: Record<string, unknown>;
    payload_hash: string;
    status: string;
  }>(
    `SELECT id, partner_code, consent_id, summary, payload_hash, status
     FROM carbon_financing_packets WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
    [params.tenantId, params.packetId]
  );
  if (!pRes.rowCount) {
    return { ok: false, statusCode: 404, code: 'PACKET_NOT_FOUND', error: 'Paket pembiayaan tidak ditemukan.' };
  }
  const pkt = pRes.rows[0];
  if (pkt.status === 'REVOKED' || pkt.status === 'EXPIRED') {
    return { ok: false, statusCode: 409, code: 'PACKET_REVOKED', error: `Paket sudah berstatus ${pkt.status}.` };
  }
  if (pkt.consent_id) {
    const conRes = await client.query<{ status: string }>(
      `SELECT status FROM carbon_share_consents WHERE tenant_id = $1 AND id = $2`,
      [params.tenantId, pkt.consent_id]
    );
    if (!conRes.rowCount || conRes.rows[0].status !== 'ACTIVE') {
      await client.query(`UPDATE carbon_financing_packets SET status = 'REVOKED' WHERE tenant_id = $1 AND id = $2`, [
        params.tenantId,
        pkt.id,
      ]);
      return { ok: false, statusCode: 409, code: 'CONSENT_REVOKED', error: 'Persetujuan berbagi data telah dicabut.' };
    }
  }

  const adapter = createPartnerAdapter(pkt.partner_code);
  const res = await adapter.dispatchPacket({
    partnerCode: pkt.partner_code,
    messageRef: params.messageRef,
    payloadHash: pkt.payload_hash,
    summary: pkt.summary,
  });

  const deliveryId = randomUUID();
  await client.query(
    `INSERT INTO carbon_partner_deliveries
       (tenant_id, id, packet_id, partner_code, message_ref, mode, status, error_code, error_message, attempted_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      params.tenantId,
      deliveryId,
      pkt.id,
      pkt.partner_code,
      params.messageRef,
      res.mode,
      res.status,
      res.errorCode,
      res.errorMessage,
      params.actorId,
    ]
  );

  const nextPacketStatus = res.status === 'SENT' ? 'SENT' : res.status === 'PROVIDER_NOT_CONFIGURED' ? 'READY' : 'READY';
  await client.query(`UPDATE carbon_financing_packets SET status = $3 WHERE tenant_id = $1 AND id = $2`, [
    params.tenantId,
    pkt.id,
    nextPacketStatus,
  ]);

  return {
    ok: true,
    deliveryId,
    status: res.status,
    mode: res.mode,
    errorCode: res.errorCode,
    errorMessage: res.errorMessage,
    notice: res.notice,
  };
}
