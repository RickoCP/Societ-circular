import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';

const ALLOWED_AGGREGATE_COLUMNS = new Set([
  'uniqueWasteGram',
  'organicProcessedGram',
  'recyclableSoldGram',
  'residueTransferredGram',
  'candidateTco2e',
  'verifiedTco2e',
  'totalCostRp',
  'facilityCount',
]);

export function filterAllowedPortfolioFields(
  raw: Record<string, unknown>,
  allowedColumns: string[]
): Record<string, unknown> {
  const allowed = new Set(allowedColumns.filter((c) => ALLOWED_AGGREGATE_COLUMNS.has(c)));
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(raw)) {
    if (allowed.has(key)) {
      out[key] = raw[key];
    }
  }
  return out;
}

export async function publishPortfolioAggregate(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    portfolioCode: string;
    consentId: string;
    periodStart: string;
    periodEnd: string;
    uniqueWasteGram: bigint;
    metrics: Record<string, unknown>;
    actorId: string;
  }
): Promise<{ ok: true; id: string; version: number; payloadHash: string; summary: Record<string, unknown> } | { ok: false; statusCode: number; code: string; error: string }> {
  const invRes = await client.query<{ id: string; status: string; allowed_columns: string[] }>(
    `SELECT id, status, allowed_columns FROM carbon_portfolio_invites
     WHERE tenant_id = $1 AND portfolio_code = $2 AND member_tenant_id = $3 AND status = 'ACCEPTED'
     ORDER BY created_at DESC LIMIT 1`,
    [params.tenantId, params.portfolioCode, params.tenantId]
  );
  if (!invRes.rowCount) {
    return {
      ok: false,
      statusCode: 403,
      code: 'PORTFOLIO_INVITE_NOT_ACCEPTED',
      error: 'Undangan portofolio belum berstatus ACCEPTED atau sudah dicabut.',
    };
  }
  const consentRes = await client.query<{ id: string; status: string; scope_kind: string; allowed_fields: string[] }>(
    `SELECT id, status, scope_kind, allowed_fields FROM carbon_share_consents
     WHERE tenant_id = $1 AND id = $2 FOR SHARE`,
    [params.tenantId, params.consentId]
  );
  if (!consentRes.rowCount || consentRes.rows[0].status !== 'ACTIVE' || consentRes.rows[0].scope_kind !== 'PORTFOLIO') {
    return {
      ok: false,
      statusCode: 409,
      code: 'PORTFOLIO_CONSENT_INACTIVE',
      error: 'Persetujuan berbagi data portofolio tidak aktif atau telah dicabut.',
    };
  }

  const inviteCols = Array.isArray(invRes.rows[0].allowed_columns) ? invRes.rows[0].allowed_columns : [];
  const consentCols = Array.isArray(consentRes.rows[0].allowed_fields) ? consentRes.rows[0].allowed_fields : [];
  const intersection = inviteCols.filter((c) => consentCols.length === 0 || consentCols.includes(c));
  const summary = filterAllowedPortfolioFields(
    { ...params.metrics, uniqueWasteGram: params.uniqueWasteGram.toString() },
    intersection.length > 0 ? intersection : ['uniqueWasteGram']
  );

  const verRes = await client.query<{ next_v: number }>(
    `SELECT COALESCE(MAX(version), 0) + 1 AS next_v
     FROM carbon_portfolio_publications
     WHERE tenant_id = $1 AND portfolio_code = $2 AND source_tenant_id = $3`,
    [params.tenantId, params.portfolioCode, params.tenantId]
  );
  const version = Number(verRes.rows[0]?.next_v ?? 1);
  const payloadHash = sha256Hex(canonicalJson({ portfolioCode: params.portfolioCode, version, summary, periodStart: params.periodStart, periodEnd: params.periodEnd }));
  const id = randomUUID();

  await client.query(
    `UPDATE carbon_portfolio_publications SET status = 'SUPERSEDED'
     WHERE tenant_id = $1 AND portfolio_code = $2 AND source_tenant_id = $3 AND status = 'ACTIVE'`,
    [params.tenantId, params.portfolioCode, params.tenantId]
  );

  await client.query(
    `INSERT INTO carbon_portfolio_publications
       (tenant_id, id, portfolio_code, source_tenant_id, consent_id, version, period_start, period_end, unique_waste_gram, summary, payload_hash, status, published_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,'ACTIVE',$12)`,
    [
      params.tenantId,
      id,
      params.portfolioCode,
      params.tenantId,
      params.consentId,
      version,
      params.periodStart,
      params.periodEnd,
      params.uniqueWasteGram.toString(),
      JSON.stringify(summary),
      payloadHash,
      params.actorId,
    ]
  );

  return { ok: true, id, version, payloadHash, summary };
}

export function simulateCostPerTonRp(totalCostRp: bigint, totalTonsStr: string): string | null {
  const num = Number(totalTonsStr);
  if (!Number.isFinite(num) || num <= 0) return null;
  const result = Number(totalCostRp) / num;
  return Number.isFinite(result) ? Math.round(result).toString() : null;
}
