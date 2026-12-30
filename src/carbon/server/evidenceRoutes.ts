import express, { Router } from 'express';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { getCarbonRetentionPolicyVersion, getCarbonUploadMaxBytes } from '../config.ts';
import type { CarbonRequest } from '../db/carbonTransaction.ts';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import {
  readEvidenceObject,
  scanEvidenceBytes,
  signEvidenceToken,
  validateEvidenceIntent,
  verifyEvidenceToken,
  writeEvidenceObject,
} from '../adapters/evidenceStore.ts';
import { assertCarbonAccess } from './carbonAuth.ts';
import { assertBodySchema, isIsoTimestamp, isPosInt, isRequiredText, isShortText, isUuid } from './carbonPolicy.ts';

export const evidenceRouter = Router({ caseSensitive: true, strict: true });

// Step 1: Create signed upload intent (keeps JSON body limit at 64kb)
evidenceRouter.post('/uploads', (req: CarbonRequest, res: Response) => {
  void (async () => {
    const client = req.carbonClient!;
    const user = req.user!;
    try {
      const body = assertBodySchema(
        req.body,
        {
          filename: isShortText,
          mimeType: isShortText,
          byteCount: isPosInt,
          projectId: isUuid,
          facilityId: isUuid,
          capturedAt: isIsoTimestamp,
        },
        ['filename', 'mimeType', 'byteCount']
      );

      await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'REGISTRY_OPERATOR', 'MARKET_RECONCILER', 'FINANCE_APPROVER'], {
        projectId: body.projectId as string | undefined,
        facilityId: body.facilityId as string | undefined,
      });
      if (await tryReplayCarbonIdempotency(req, res)) return;

      const check = validateEvidenceIntent({
        filename: String(body.filename),
        mimeType: String(body.mimeType),
        byteCount: Number(body.byteCount),
      });
      if (!check.ok) {
        await req.carbonCommitJson!(400, { error: check.error });
        return;
      }

      const id = randomUUID();
      const objectKey = `${id}_${check.sanitizedFilename}`;
      await client.query(
        `INSERT INTO carbon_evidence
           (tenant_id, id, project_id, facility_id, object_key, original_filename, mime_type, byte_count, captured_at, uploaded_by, status, scan_state, retention_policy_version)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'PENDING_UPLOAD','PENDING',$11)`,
        [
          user.tenantId,
          id,
          (body.projectId as string | undefined) ?? null,
          (body.facilityId as string | undefined) ?? null,
          objectKey,
          check.sanitizedFilename,
          body.mimeType,
          body.byteCount,
          (body.capturedAt as string | undefined) ?? null,
          user.id,
          getCarbonRetentionPolicyVersion(),
        ]
      );

      const uploadToken = signEvidenceToken({
        tenantId: user.tenantId,
        evidenceId: id,
        purpose: 'UPLOAD',
        actorId: user.id,
        expMs: Date.now() + 5 * 60_000,
      });

      await appendCarbonAudit(client, {
        tenantId: user.tenantId,
        projectId: (body.projectId as string | undefined) ?? null,
        actorId: user.id,
        actorRole: user.role,
        action: 'EVIDENCE_INTENT_CREATED',
        entityType: 'Evidence',
        entityId: id,
        afterObj: { mimeType: body.mimeType, byteCount: body.byteCount, filename: check.sanitizedFilename },
        correlationId: req.correlationId!,
      });

      await req.carbonCommitJson!(201, {
        evidenceId: id,
        status: 'PENDING_UPLOAD',
        uploadUrl: `/api/carbon/evidence/${id}/upload?token=${encodeURIComponent(uploadToken)}`,
        expiresInSeconds: 300,
      });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 400;
      await req.carbonCommitJson!(code, { error: e instanceof Error ? e.message : 'Gagal membuat intent upload bukti' });
    }
  })();
});

// Step 2: Protected raw binary upload outside the 64kb JSON parser limit
evidenceRouter.put(
  '/:id/upload',
  (req, res, next) => express.raw({ type: '*/*', limit: getCarbonUploadMaxBytes() })(req, res, next),
  (req: CarbonRequest, res: Response) => {
    void (async () => {
      const client = req.carbonClient!;
      const user = req.user!;
      try {
        const token = typeof req.query.token === 'string' ? req.query.token : '';
        const claims = verifyEvidenceToken(token, 'UPLOAD');
        if (!claims || claims.tenantId !== user.tenantId || claims.evidenceId !== req.params.id || claims.actorId !== user.id) {
          await req.carbonCommitJson!(403, { error: 'Token upload bukti tidak valid atau kedaluwarsa' });
          return;
        }
        const evRes = await client.query<{ id: string; object_key: string; byte_count: string; status: string; mime_type: string }>(
          `SELECT id, object_key, byte_count, status, mime_type FROM carbon_evidence WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
          [user.tenantId, req.params.id]
        );
        if (!evRes.rowCount) {
          await req.carbonCommitJson!(404, { error: 'Bukti tidak ditemukan' });
          return;
        }
        const ev = evRes.rows[0];
        if (ev.status !== 'PENDING_UPLOAD') {
          await req.carbonCommitJson!(409, { error: 'Status bukti tidak menerima upload ulang' });
          return;
        }
        const payloadBuf = Buffer.isBuffer(req.body)
          ? req.body
          : req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0
            ? Buffer.from(JSON.stringify(req.body), 'utf8')
            : Buffer.alloc(0);
        if (payloadBuf.length === 0) {
          await req.carbonCommitJson!(400, { error: 'Isi file bukti kosong atau tidak valid' });
          return;
        }
        if (payloadBuf.length > Number(ev.byte_count)) {
          await req.carbonCommitJson!(400, { error: 'Ukuran payload melebihi byteCount yang didaftarkan' });
          return;
        }

        const stored = writeEvidenceObject(user.tenantId, ev.object_key, payloadBuf);
        const scan = scanEvidenceBytes(payloadBuf, ev.mime_type);
        const nextStatus = scan.scanState === 'CLEAN' ? 'SCANNED' : 'QUARANTINED';

        await client.query(
          `UPDATE carbon_evidence
           SET sha256 = $3, byte_count = $4, received_at = now(), scan_state = $5, status = $6
           WHERE tenant_id = $1 AND id = $2`,
          [user.tenantId, ev.id, stored.sha256, stored.byteCount, scan.scanState, nextStatus]
        );

        await appendCarbonAudit(client, {
          tenantId: user.tenantId,
          actorId: user.id,
          actorRole: user.role,
          action: scan.scanState === 'CLEAN' ? 'EVIDENCE_UPLOADED_SCANNED' : 'EVIDENCE_QUARANTINED',
          entityType: 'Evidence',
          entityId: ev.id,
          afterObj: { sha256: stored.sha256, byteCount: stored.byteCount, scanState: scan.scanState },
          reason: scan.reason ?? null,
          correlationId: req.correlationId!,
        });

        if (scan.scanState === 'QUARANTINED') {
          await req.carbonCommitJson!(
            422,
            {
              evidenceId: ev.id,
              status: 'QUARANTINED',
              scanState: 'QUARANTINED',
              error: scan.reason,
            },
            { forceCommit: true }
          );
          return;
        }
        await req.carbonCommitJson!(200, {
          evidenceId: ev.id,
          status: nextStatus,
          scanState: scan.scanState,
          sha256: stored.sha256,
          byteCount: stored.byteCount,
        });
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode ?? 400;
        await req.carbonCommitJson!(code, { error: e instanceof Error ? e.message : 'Upload bukti gagal' });
      }
    })();
  }
);

// Step 3: Complete / accept scanned evidence and optionally link to target entity
evidenceRouter.post('/:id/complete', (req: CarbonRequest, res: Response) => {
  void (async () => {
    const client = req.carbonClient!;
    const user = req.user!;
    try {
      const body = assertBodySchema(
        req.body,
        {
          targetType: isShortText,
          targetId: isShortText,
          purpose: isRequiredText,
        },
        []
      );
      await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'REGISTRY_OPERATOR', 'MARKET_RECONCILER', 'FINANCE_APPROVER']);
      if (await tryReplayCarbonIdempotency(req, res)) return;

      const evRes = await client.query<{ id: string; status: string; scan_state: string; sha256: string | null }>(
        `SELECT id, status, scan_state, sha256 FROM carbon_evidence WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
        [user.tenantId, req.params.id]
      );
      if (!evRes.rowCount) {
        await req.carbonCommitJson!(404, { error: 'Bukti tidak ditemukan' });
        return;
      }
      const ev = evRes.rows[0];
      if (ev.scan_state !== 'CLEAN' || !['SCANNED', 'ACCEPTED'].includes(ev.status)) {
        await req.carbonCommitJson!(409, { error: `Bukti belum lulus pemindaian (${ev.status}/${ev.scan_state})` });
        return;
      }
      await client.query(`UPDATE carbon_evidence SET status = 'ACCEPTED' WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        ev.id,
      ]);
      if (body.targetType && body.targetId && body.purpose) {
        await client.query(
          `INSERT INTO carbon_evidence_links (tenant_id, id, evidence_id, target_type, target_id, purpose, linked_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (tenant_id, evidence_id, target_type, target_id) DO NOTHING`,
          [user.tenantId, randomUUID(), ev.id, body.targetType, body.targetId, body.purpose, user.id]
        );
      }
      await req.carbonCommitJson!(200, { evidenceId: ev.id, status: 'ACCEPTED', sha256: ev.sha256 });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 400;
      await req.carbonCommitJson!(code, { error: e instanceof Error ? e.message : 'Gagal menyelesaikan bukti' });
    }
  })();
});

// Step 4: Issue short-lived audited signed GET token
evidenceRouter.get('/:id/access', (req: CarbonRequest, res: Response) => {
  void (async () => {
    const client = req.carbonClient!;
    const user = req.user!;
    try {
      const evRes = await client.query<{ id: string; project_id: string | null; status: string; scan_state: string; sha256: string | null; mime_type: string; original_filename: string }>(
        `SELECT id, project_id, status, scan_state, sha256, mime_type, original_filename FROM carbon_evidence WHERE tenant_id = $1 AND id = $2`,
        [user.tenantId, req.params.id]
      );
      if (!evRes.rowCount) {
        await req.carbonCommitJson!(404, { error: 'Bukti tidak ditemukan' });
        return;
      }
      const ev = evRes.rows[0];
      await assertCarbonAccess(
        client,
        user,
        ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER', 'REGISTRY_OPERATOR', 'MARKET_RECONCILER', 'FINANCE_APPROVER'],
        { projectId: ev.project_id }
      );
      if (ev.scan_state === 'QUARANTINED' || ev.status === 'QUARANTINED') {
        await req.carbonCommitJson!(403, { error: 'Bukti dikarantina dan tidak dapat diakses' });
        return;
      }

      const token = signEvidenceToken({
        tenantId: user.tenantId,
        evidenceId: ev.id,
        purpose: 'DOWNLOAD',
        actorId: user.id,
        expMs: Date.now() + 120_000,
      });

      await appendCarbonAudit(client, {
        tenantId: user.tenantId,
        projectId: ev.project_id,
        actorId: user.id,
        actorRole: user.role,
        action: 'EVIDENCE_ACCESS_GRANTED',
        entityType: 'Evidence',
        entityId: ev.id,
        correlationId: req.correlationId!,
      });

      await req.carbonCommitJson!(200, {
        evidenceId: ev.id,
        filename: ev.original_filename,
        mimeType: ev.mime_type,
        sha256: ev.sha256,
        downloadUrl: `/api/carbon/evidence/${ev.id}/download?token=${encodeURIComponent(token)}`,
        expiresInSeconds: 120,
      });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 400;
      await req.carbonCommitJson!(code, { error: e instanceof Error ? e.message : 'Akses bukti ditolak' });
    }
  })();
});

// Step 5: Stream private evidence bytes only with valid signed short-lived token
evidenceRouter.get('/:id/download', (req: CarbonRequest, res: Response) => {
  void (async () => {
    const client = req.carbonClient!;
    const user = req.user!;
    try {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      const claims = verifyEvidenceToken(token, 'DOWNLOAD');
      if (!claims || claims.tenantId !== user.tenantId || claims.evidenceId !== req.params.id || claims.actorId !== user.id) {
        await req.carbonCommitJson!(403, { error: 'Tautan unduh bukti tidak valid atau kedaluwarsa' });
        return;
      }
      const evRes = await client.query<{ object_key: string; mime_type: string; original_filename: string; scan_state: string }>(
        `SELECT object_key, mime_type, original_filename, scan_state FROM carbon_evidence WHERE tenant_id = $1 AND id = $2`,
        [user.tenantId, req.params.id]
      );
      if (!evRes.rowCount || evRes.rows[0].scan_state !== 'CLEAN') {
        await req.carbonCommitJson!(404, { error: 'Bukti tidak tersedia' });
        return;
      }
      const ev = evRes.rows[0];
      const bytes = readEvidenceObject(user.tenantId, ev.object_key);
      await req.carbonSendBuffer!(
        {
          'Content-Type': ev.mime_type,
          'Content-Disposition': `attachment; filename="${ev.original_filename.replaceAll('"', '')}"`,
          'X-Content-Type-Options': 'nosniff',
        },
        bytes
      );
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 404;
      await req.carbonCommitJson!(code, { error: e instanceof Error ? e.message : 'Bukti tidak dapat diunduh' });
    }
  })();
});
