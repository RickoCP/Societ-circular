import { randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';
import { sha256Hex } from '../domain/decimal.ts';

export type PassportObjectKind = 'WEIGHING' | 'BATCH' | 'RESIDUE';
export type PassportTokenScope = 'INTERNAL' | 'CUSTOMER';

export function sanitizePassportSummary(
  rawSummary: Record<string, unknown>,
  scope: PassportTokenScope
): Record<string, unknown> {
  if (scope === 'INTERNAL') {
    return rawSummary;
  }
  // CUSTOMER scope strictly strips citizen PII, GPS, photos, phone, internal prices
  const allowedKeys = [
    'wasteType',
    'netGram',
    'inputGram',
    'outputGram',
    'residueGram',
    'method',
    'stage',
    'facilityName',
    'recordedAt',
    'disclosureLabel',
    'serviceAccountId',
  ];
  const out: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (Object.hasOwn(rawSummary, key) && rawSummary[key] !== undefined) {
      out[key] = rawSummary[key];
    }
  }
  out.privacyScope = 'CUSTOMER_SANITIZED';
  return out;
}

export async function createPassportRecord(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    facilityId: string;
    objectKind: PassportObjectKind;
    objectRef: string;
    summary: Record<string, unknown>;
    actorId: string;
    initialQuantityGram?: bigint;
    occurredAt?: string;
  }
): Promise<{ id: string; passportCode: string; version: number; status: string }> {
  const verRes = await client.query<{ next_v: number }>(
    `SELECT COALESCE(MAX(version), 0) + 1 AS next_v
     FROM carbon_passports WHERE tenant_id = $1 AND object_kind = $2 AND object_ref = $3`,
    [params.tenantId, params.objectKind, params.objectRef]
  );
  const version = Number(verRes.rows[0]?.next_v ?? 1);
  const id = randomUUID();
  const shortDigest = sha256Hex(`${params.tenantId}:${params.objectKind}:${params.objectRef}:${version}`).slice(0, 8).toUpperCase();
  const passportCode = `WDP-${params.objectKind.slice(0, 3)}-${shortDigest}-V${version}`;

  const safeSummary = {
    ...params.summary,
    disclosureLabel: 'Paspor Digital Sampah — bukan sertifikat kredit karbon resmi.',
  };

  await client.query(
    `INSERT INTO carbon_passports
       (tenant_id, id, facility_id, passport_code, object_kind, object_ref, version, status, summary, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'ACTIVE',$8::jsonb,$9)`,
    [params.tenantId, id, params.facilityId, passportCode, params.objectKind, params.objectRef, version, JSON.stringify(safeSummary), params.actorId]
  );

  await client.query(
    `INSERT INTO carbon_passport_events
       (tenant_id, id, passport_id, event_key, event_kind, quantity_gram, occurred_at, actor_id, payload)
     VALUES ($1,$2,$3,$4,'PASSPORT_CREATED',$5,$6,$7,$8::jsonb)`,
    [
      params.tenantId,
      randomUUID(),
      id,
      `created:v${version}`,
      params.initialQuantityGram !== undefined ? params.initialQuantityGram.toString() : null,
      params.occurredAt ?? new Date().toISOString(),
      params.actorId,
      JSON.stringify({ objectKind: params.objectKind, objectRef: params.objectRef }),
    ]
  );

  return { id, passportCode, version, status: 'ACTIVE' };
}

export async function issuePassportToken(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    passportId: string;
    scope: PassportTokenScope;
    serviceAccountId?: string;
    expiresAt: string;
    actorId: string;
  }
): Promise<{ id: string; rawToken: string; scope: PassportTokenScope; expiresAt: string }> {
  const rawToken = `wdp_${randomBytes(24).toString('base64url')}`;
  const tokenHash = sha256Hex(rawToken);
  const id = randomUUID();
  await client.query(
    `INSERT INTO carbon_passport_tokens
       (tenant_id, id, passport_id, token_hash, scope, service_account_id, expires_at, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [params.tenantId, id, params.passportId, tokenHash, params.scope, params.serviceAccountId ?? null, params.expiresAt, params.actorId]
  );
  return { id, rawToken, scope: params.scope, expiresAt: params.expiresAt };
}

export async function resolvePassportByToken(
  client: pg.PoolClient,
  params: {
    tenantId: string;
    rawToken: string;
  }
): Promise<
  | { ok: true; passport: Record<string, unknown>; events: Array<Record<string, unknown>>; scope: PassportTokenScope }
  | { ok: false; statusCode: number; code: string; error: string }
> {
  const tokenHash = sha256Hex(params.rawToken);
  const tokRes = await client.query<{
    id: string;
    passport_id: string;
    scope: PassportTokenScope;
    service_account_id: string | null;
    expires_at: string;
    revoked_at: string | null;
  }>(
    `SELECT id, passport_id, scope, service_account_id, expires_at::text, revoked_at::text
     FROM carbon_passport_tokens
     WHERE tenant_id = $1 AND token_hash = $2`,
    [params.tenantId, tokenHash]
  );
  if (!tokRes.rowCount) {
    return { ok: false, statusCode: 404, code: 'PASSPORT_TOKEN_NOT_FOUND', error: 'Token QR paspor tidak ditemukan.' };
  }
  const tok = tokRes.rows[0];
  if (tok.revoked_at) {
    return { ok: false, statusCode: 403, code: 'PASSPORT_TOKEN_REVOKED', error: 'Token QR paspor telah dicabut.' };
  }
  if (Date.parse(tok.expires_at) <= Date.now()) {
    return { ok: false, statusCode: 403, code: 'PASSPORT_TOKEN_EXPIRED', error: 'Token QR paspor telah kedaluwarsa.' };
  }

  const pRes = await client.query<{
    id: string;
    passport_code: string;
    object_kind: string;
    object_ref: string;
    version: number;
    status: string;
    summary: Record<string, unknown>;
    facility_id: string;
    created_at: string;
  }>(
    `SELECT id, passport_code, object_kind, object_ref, version, status, summary, facility_id, created_at::text
     FROM carbon_passports WHERE tenant_id = $1 AND id = $2`,
    [params.tenantId, tok.passport_id]
  );
  if (!pRes.rowCount) {
    return { ok: false, statusCode: 404, code: 'PASSPORT_NOT_FOUND', error: 'Paspor tidak ditemukan.' };
  }
  const p = pRes.rows[0];
  const evRes = await client.query<{
    id: string;
    event_key: string;
    event_kind: string;
    quantity_gram: string | null;
    occurred_at: string;
    payload: Record<string, unknown>;
  }>(
    `SELECT id, event_key, event_kind, quantity_gram::text, occurred_at::text, payload
     FROM carbon_passport_events WHERE tenant_id = $1 AND passport_id = $2 ORDER BY occurred_at ASC, id ASC`,
    [params.tenantId, p.id]
  );

  const sanitizedSummary = sanitizePassportSummary(p.summary ?? {}, tok.scope);
  const events = evRes.rows.map((e) => ({
    id: e.id,
    eventKey: e.event_key,
    eventKind: e.event_kind,
    quantityGram: e.quantity_gram,
    occurredAt: e.occurred_at,
    ...(tok.scope === 'INTERNAL' ? { payload: e.payload } : {}),
  }));

  return {
    ok: true,
    scope: tok.scope,
    passport: {
      id: p.id,
      passportCode: p.passport_code,
      objectKind: p.object_kind,
      objectRef: tok.scope === 'INTERNAL' ? p.object_ref : undefined,
      version: p.version,
      status: p.status,
      facilityId: p.facility_id,
      summary: sanitizedSummary,
      serviceAccountId: tok.service_account_id,
      createdAt: p.created_at,
    },
    events,
  };
}
