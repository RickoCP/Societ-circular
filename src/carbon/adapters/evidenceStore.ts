import fs from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getCarbonEvidenceDir, getCarbonEvidenceSigningSecret, getCarbonUploadMaxBytes } from '../config.ts';
import { sha256Hex } from '../domain/decimal.ts';

export const ALLOWED_EVIDENCE_MIMES = new Set<string>([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

// Standard harmless EICAR test string for automated malware quarantine tests (T13)
const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

// Fallback ephemeral secret per process if env var is not configured (operational prod should configure CARBON_EVIDENCE_SIGNING_SECRET)
const processFallbackSecret = randomBytes(32).toString('hex');

function signingSecret(): string {
  return getCarbonEvidenceSigningSecret() || processFallbackSecret;
}

export function sanitizeFilename(raw: string): string {
  const base = path.basename(raw || 'evidence.bin').replaceAll(/[\x00-\x1f\x7f\\/:*?"<>|]/g, '_');
  const trimmed = base.slice(0, 120).trim();
  return trimmed || 'evidence.bin';
}

export function validateEvidenceIntent(params: {
  filename: string;
  mimeType: string;
  byteCount: number;
}): { ok: true; sanitizedFilename: string } | { ok: false; error: string } {
  const maxBytes = getCarbonUploadMaxBytes();
  if (!ALLOWED_EVIDENCE_MIMES.has(params.mimeType)) {
    return { ok: false, error: `Tipe MIME tidak diizinkan: ${params.mimeType}` };
  }
  if (!Number.isInteger(params.byteCount) || params.byteCount <= 0 || params.byteCount > maxBytes) {
    return { ok: false, error: `Ukuran file wajib antara 1 byte dan ${maxBytes} byte` };
  }
  if (params.filename.includes('..') || params.filename.includes('/') || params.filename.includes('\\')) {
    return { ok: false, error: 'Nama file mengandung karakter traversal tidak diizinkan' };
  }
  return { ok: true, sanitizedFilename: sanitizeFilename(params.filename) };
}

function resolveTenantPath(tenantId: string, objectKey: string): string {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(tenantId)) {
    throw new Error('Invalid tenant partition');
  }
  if (!/^[a-zA-Z0-9_.-]{1,160}$/.test(objectKey) || objectKey.includes('..')) {
    throw new Error('Path traversal rejected');
  }
  const baseDir = getCarbonEvidenceDir();
  const tenantDir = path.resolve(baseDir, tenantId);
  const fullPath = path.resolve(tenantDir, objectKey);
  if (!fullPath.startsWith(tenantDir + path.sep)) {
    throw new Error('Object path escaped tenant partition');
  }
  return fullPath;
}

export function writeEvidenceObject(tenantId: string, objectKey: string, data: Buffer): { sha256: string; byteCount: number } {
  const maxBytes = getCarbonUploadMaxBytes();
  if (data.length === 0 || data.length > maxBytes) {
    throw new Error(`Ukuran payload tidak valid (maks ${maxBytes} byte)`);
  }
  const fullPath = resolveTenantPath(tenantId, objectKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(fullPath, data, { mode: 0o600 });
  return { sha256: sha256Hex(data), byteCount: data.length };
}

export function readEvidenceObject(tenantId: string, objectKey: string): Buffer {
  const fullPath = resolveTenantPath(tenantId, objectKey);
  if (!fs.existsSync(fullPath)) {
    throw new Error('Objek bukti tidak ditemukan');
  }
  return fs.readFileSync(fullPath);
}

export function scanEvidenceBytes(
  data: Buffer,
  mimeType?: string
): { scanState: 'CLEAN' | 'QUARANTINED'; reason?: string } {
  const textSample = data.subarray(0, Math.min(data.length, 4096)).toString('utf8');
  if (textSample.includes(EICAR_SIGNATURE)) {
    return { scanState: 'QUARANTINED', reason: 'Terdeteksi signature uji malware (EICAR) — file dikarantina' };
  }
  if (mimeType === 'application/pdf') {
    const header = data.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return { scanState: 'QUARANTINED', reason: 'Format file tidak sesuai signature PDF (%PDF-) — file dikarantina' };
    }
  } else if (mimeType === 'image/png') {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (data.length < 8 || !data.subarray(0, 8).equals(pngSig)) {
      return { scanState: 'QUARANTINED', reason: 'Format file tidak sesuai signature PNG — file dikarantina' };
    }
  } else if (mimeType === 'image/jpeg') {
    if (data.length < 3 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) {
      return { scanState: 'QUARANTINED', reason: 'Format file tidak sesuai signature JPEG — file dikarantina' };
    }
  } else if (mimeType === 'application/json') {
    try {
      JSON.parse(data.toString('utf8'));
    } catch {
      return { scanState: 'QUARANTINED', reason: 'Isi JSON tidak valid — file dikarantina' };
    }
  }
  return { scanState: 'CLEAN' };
}

export interface SignedEvidenceTokenPayload {
  tenantId: string;
  evidenceId: string;
  purpose: 'UPLOAD' | 'DOWNLOAD';
  actorId: string;
  expMs: number;
}

export function signEvidenceToken(payload: SignedEvidenceTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', signingSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyEvidenceToken(token: string, expectedPurpose: 'UPLOAD' | 'DOWNLOAD'): SignedEvidenceTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = createHmac('sha256', signingSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedEvidenceTokenPayload;
    if (parsed.purpose !== expectedPurpose) return null;
    if (!Number.isFinite(parsed.expMs) || parsed.expMs <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
