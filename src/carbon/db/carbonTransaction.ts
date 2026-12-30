import type { Response, NextFunction } from 'express';
import type pg from 'pg';
import { databasePool } from '../../db/pool.ts';
import { isDemoMode, type AuthenticatedRequest } from '../../server/authMiddleware.ts';
import { Tps3rDatabaseRepository } from '../../db/repository.ts';
import { isCarbonEnabled, isTenantCarbonAllowed } from '../config.ts';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';

const emptyOperationalState = () => JSON.stringify(new Tps3rDatabaseRepository(false).exportState());

export interface CarbonRequest extends AuthenticatedRequest {
  carbonClient?: pg.PoolClient;
  correlationId?: string;
  carbonIdempotencyKey?: string;
  carbonFingerprint?: string;
  carbonWrite?: boolean;
  carbonCommitJson?: (status: number, body: unknown, options?: { forceCommit?: boolean }) => Promise<void>;
  carbonSendBuffer?: (headers: Record<string, string>, bytes: Buffer) => Promise<void>;
}

/**
 * Dedicated transaction, auth-revocation, feature-flag, and concurrency-safe
 * idempotency middleware for /api/carbon/*.
 * Uses an advisory lock scoped to (tenant, actor, idempotency_key) so 20
 * concurrent duplicate requests serialize cleanly into ONE durable write.
 * Never mounts behind legacy tenantRepository full-state load/save.
 */
export function carbonTransaction(req: CarbonRequest, res: Response, next: NextFunction): void {
  res.set('Cache-Control', 'no-store');
  if (!isCarbonEnabled()) {
    res.status(503).json({
      error: 'Modul SOCIET Carbon belum diaktifkan pada lingkungan ini (SOCIET_CARBON_ENABLED=false).',
      code: 'CARBON_DISABLED',
    });
    return;
  }
  if (!req.user) {
    res.status(401).json({ error: 'Autentikasi diperlukan' });
    return;
  }
  if (!isTenantCarbonAllowed(req.user.tenantId)) {
    res.status(403).json({
      error: 'Tenant ini belum diaktifkan dalam daftar pilot SOCIET Carbon.',
      code: 'TENANT_CARBON_DISABLED',
    });
    return;
  }
  if (isDemoMode()) {
    res.status(403).json({
      error: 'API operasional SOCIET Carbon tidak tersedia pada mode demo; gunakan sandbox demo di antarmuka.',
      code: 'DEMO_MODE_BLOCKED',
    });
    return;
  }

  const user = req.user;
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  const key = req.get('Idempotency-Key') || '';
  const isBinaryUpload = req.method === 'PUT' && /^\/evidence\/[^/]+\/upload$/.test(req.path);

  if (write && !isBinaryUpload && !/^[a-zA-Z0-9_-]{16,128}$/.test(key)) {
    res.status(400).json({ error: 'Idempotency-Key wajib (16–128 karakter alfanumerik/-/_) untuk mutasi Carbon' });
    return;
  }

  const correlationId = req.get('X-Correlation-Id')?.slice(0, 80) || `car_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const bodyForFingerprint = Buffer.isBuffer(req.body)
    ? sha256Hex(req.body)
    : req.body ?? null;
  const fingerprint = sha256Hex(
    canonicalJson({
      method: req.method,
      path: req.originalUrl,
      body: bodyForFingerprint,
    })
  );

  req.correlationId = correlationId;
  req.carbonIdempotencyKey = key;
  req.carbonFingerprint = fingerprint;
  req.carbonWrite = write && !isBinaryUpload;

  void (async () => {
    const client = await databasePool().connect();
    let finalized = false;

    const release = async (commit: boolean) => {
      if (finalized) return;
      finalized = true;
      try {
        await client.query(commit ? 'COMMIT' : 'ROLLBACK');
      } finally {
        client.release();
      }
    };

    try {
      await client.query('BEGIN');

      // Re-verify active session inside transaction to serialize with revocation
      const authRes = await client.query(
        `SELECT a.id FROM societ_sessions s
         JOIN societ_accounts a ON (a.tenant_id, a.id) = (s.tenant_id, s.actor_id)
         WHERE s.token_hash = $1 AND s.expires_at > now()
           AND a.active AND a.tenant_id = $2 AND a.id = $3 AND a.role = $4
         FOR SHARE OF a, s`,
        [req.sessionHash, user.tenantId, user.id, user.role]
      );
      if (!authRes.rowCount) {
        await release(false);
        if (!res.destroyed) res.status(401).json({ error: 'Sesi sudah tidak berlaku' });
        return;
      }

      // Ensure tenant anchor row exists with valid empty operational collections
      await client.query(
        `INSERT INTO societ_tenant_state(tenant_id, state) VALUES($1, $2::jsonb) ON CONFLICT DO NOTHING`,
        [user.tenantId, emptyOperationalState()]
      );

      // Serialize concurrent duplicate requests with identical actor+key
      if (req.carbonWrite && key) {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `carbon_idem:${user.tenantId}:${user.id}:${key}`,
        ]);
      }

      req.carbonClient = client;
      req.carbonCommitJson = async (status: number, body: unknown, options?: { forceCommit?: boolean }) => {
        if (finalized) return;
        const ok = status < 400;
        const shouldCommit = ok || Boolean(options?.forceCommit);
        if (ok && req.carbonWrite && key) {
          await client.query(
            `INSERT INTO carbon_idempotency
               (tenant_id, actor_id, route_key, request_key, fingerprint, response_status, response_body)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
             ON CONFLICT (tenant_id, actor_id, request_key) DO NOTHING`,
            [user.tenantId, user.id, `${req.method} ${req.path}`, key, fingerprint, status, JSON.stringify(body)]
          );
        }
        await release(shouldCommit);
        if (!res.destroyed && !res.headersSent) {
          res.set('X-Correlation-Id', correlationId).status(status).json(body);
        }
      };

      req.carbonSendBuffer = async (headers: Record<string, string>, bytes: Buffer) => {
        if (finalized) return;
        await release(true);
        if (!res.destroyed && !res.headersSent) {
          res.set('X-Correlation-Id', correlationId);
          for (const [k, v] of Object.entries(headers)) res.set(k, v);
          res.send(bytes);
        }
      };

      res.once('close', () => {
        if (!finalized) {
          void release(false).catch(() => {});
        }
      });

      next();
    } catch (e) {
      await release(false).catch(() => {});
      if (!res.headersSent && !res.destroyed) {
        res.status(503).json({ error: 'Layanan database Carbon tidak tersedia' });
      }
    }
  })();
}

/**
 * Checks carbon_idempotency AFTER current authorization/scope checks succeed
 * (so revoked grants cannot replay cached responses). Returns true if replayed.
 */
export async function tryReplayCarbonIdempotency(req: CarbonRequest, res: Response): Promise<boolean> {
  if (!req.carbonWrite || !req.carbonIdempotencyKey || !req.carbonClient || !req.user) {
    return false;
  }
  const prev = await req.carbonClient.query<{
    fingerprint: string;
    response_status: number;
    response_body: unknown;
  }>(
    `SELECT fingerprint, response_status, response_body
     FROM carbon_idempotency
     WHERE tenant_id = $1 AND actor_id = $2 AND request_key = $3
       AND expires_at > now()`,
    [req.user.tenantId, req.user.id, req.carbonIdempotencyKey]
  );
  if (!prev.rowCount) return false;
  const row = prev.rows[0];
  if (row.fingerprint !== req.carbonFingerprint) {
    await req.carbonCommitJson?.(409, {
      error: 'Idempotency-Key telah digunakan untuk payload yang berbeda',
      code: 'IDEMPOTENCY_CONFLICT',
    });
    return true;
  }
  await req.carbonCommitJson?.(row.response_status, row.response_body);
  return true;
}
