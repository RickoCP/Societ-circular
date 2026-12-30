import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { apiRouter } from '../src/server/routes.ts';
import { assertBodySchema, isShortText } from '../src/carbon/server/carbonPolicy.ts';
import {
  scanEvidenceBytes,
  signEvidenceToken,
  validateEvidenceIntent,
  verifyEvidenceToken,
  writeEvidenceObject,
} from '../src/carbon/adapters/evidenceStore.ts';
import { createRegistryAdapter } from '../src/carbon/adapters/registryAdapter.ts';
import { createExchangeAdapter } from '../src/carbon/adapters/exchangeAdapter.ts';
import { buildReportCsv } from '../src/carbon/server/carbonExport.ts';

async function main() {
  const prevDemo = process.env.SOCIET_DEMO_MODE;
  const prevEnabled = process.env.SOCIET_CARBON_ENABLED;
  const prevEvDir = process.env.CARBON_EVIDENCE_DIR;
  const prevRegMode = process.env.CARBON_REGISTRY_MODE;
  const prevExMode = process.env.CARBON_EXCHANGE_MODE;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'carbon-api-test-'));

  try {
    process.env.CARBON_EVIDENCE_DIR = tmpDir;
    process.env.SOCIET_DEMO_MODE = 'true';
    process.env.SOCIET_CARBON_ENABLED = 'false';

    const app = express();
    app.use(express.json({ limit: '64kb' }));
    app.use('/api', apiRouter);
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('No listen address');
    const base = `http://127.0.0.1:${addr.port}/api`;

    try {
      // Demo login to obtain valid bearer token
      const loginRes = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bambang.manager@tps3r.id', password: 'password123' }),
      });
      const loginBody = (await loginRes.json()) as { token?: string };
      assert.equal(loginRes.status, 200);
      assert.ok(loginBody.token);

      // Feature flag OFF -> 503 cleanly (no fallback mock)
      const disabledRes = await fetch(`${base}/carbon/dashboard`, {
        headers: { Authorization: `Bearer ${loginBody.token}` },
      });
      assert.equal(disabledRes.status, 503);
      const disabledJson = (await disabledRes.json()) as { code?: string };
      assert.equal(disabledJson.code, 'CARBON_DISABLED');

      // Demo mode + enabled -> 403 cleanly (operational API never serves demo data)
      process.env.SOCIET_CARBON_ENABLED = 'true';
      const demoRes = await fetch(`${base}/carbon/dashboard`, {
        headers: { Authorization: `Bearer ${loginBody.token}` },
      });
      assert.equal(demoRes.status, 403);
      const demoJson = (await demoRes.json()) as { code?: string };
      assert.equal(demoJson.code, 'DEMO_MODE_BLOCKED');

      // New v2.0 tenant allowlist check (live HTTP test runs with PG in carbon-postgres.ts)
      const { isTenantCarbonAllowed } = await import('../src/carbon/config.ts');
      const prevAllow = process.env.SOCIET_CARBON_ALLOWED_TENANTS;
      try {
        process.env.SOCIET_CARBON_ALLOWED_TENANTS = 'only-allowed-tenant';
        assert.equal(isTenantCarbonAllowed('unlisted-tenant'), false);
        assert.equal(isTenantCarbonAllowed('only-allowed-tenant'), true);
      } finally {
        if (prevAllow === undefined) delete process.env.SOCIET_CARBON_ALLOWED_TENANTS;
        else process.env.SOCIET_CARBON_ALLOWED_TENANTS = prevAllow;
      }

      // Check feature guard directly for all 6 new default-off flags (passport, corporate, readiness, portfolio, sponsor, financing)
      const { requireCarbonFeature } = await import('../src/carbon/server/carbonFeatureGuard.ts');
      for (const feat of ['PASSPORT', 'CORPORATE', 'READINESS', 'PORTFOLIO', 'SPONSOR', 'FINANCING', 'MRV'] as const) {
        let capturedStatus = 0;
        let nextCalled = false;
        const guard = requireCarbonFeature(feat);
        guard(
          {
            carbonCommitJson: async (code: number) => {
              capturedStatus = code;
            },
          } as never,
          {} as never,
          () => {
            nextCalled = true;
          }
        );
        assert.equal(nextCalled, false, `${feat} must default OFF`);
        assert.equal(capturedStatus, 503, `${feat} must return 503 when OFF`);
      }
    } finally {
      server.close();
    }

    // Strict policy whitelist rejects unknown keys
    assert.throws(() => assertBodySchema({ name: 'ok', evil: true }, { name: isShortText }, ['name']));

    // Evidence store T13: MIME, traversal, size, magic-bytes, EICAR quarantine, signed token expiry
    assert.equal(validateEvidenceIntent({ filename: 'doc.exe', mimeType: 'application/x-msdownload', byteCount: 100 }).ok, false);
    assert.equal(validateEvidenceIntent({ filename: '../secret.pdf', mimeType: 'application/pdf', byteCount: 100 }).ok, false);
    assert.equal(validateEvidenceIntent({ filename: 'huge.pdf', mimeType: 'application/pdf', byteCount: 99_999_999 }).ok, false);
    assert.equal(validateEvidenceIntent({ filename: 'valid.pdf', mimeType: 'application/pdf', byteCount: 512 }).ok, true);

    assert.throws(() => writeEvidenceObject('tenant_a', '../tenant_b/steal.pdf', Buffer.from('x')));
    const clean = scanEvidenceBytes(Buffer.from('%PDF-1.4\nnormal pdf bytes'), 'application/pdf');
    assert.equal(clean.scanState, 'CLEAN');
    const fakePdf = scanEvidenceBytes(Buffer.from('not-a-real-pdf-header'), 'application/pdf');
    assert.equal(fakePdf.scanState, 'QUARANTINED');
    const eicar = scanEvidenceBytes(Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'), 'application/pdf');
    assert.equal(eicar.scanState, 'QUARANTINED');

    const expiredToken = signEvidenceToken({
      tenantId: 't1',
      evidenceId: randomUUID(),
      purpose: 'DOWNLOAD',
      actorId: 'u1',
      expMs: Date.now() - 1000,
    });
    assert.equal(verifyEvidenceToken(expiredToken, 'DOWNLOAD'), null);
    const validToken = signEvidenceToken({
      tenantId: 't1',
      evidenceId: 'ev1',
      purpose: 'UPLOAD',
      actorId: 'u1',
      expMs: Date.now() + 60_000,
    });
    assert.equal(verifyEvidenceToken(validToken, 'DOWNLOAD'), null);
    assert.equal(verifyEvidenceToken(validToken, 'UPLOAD')?.tenantId, 't1');

    // CSV formula injection protection
    const csv = buildReportCsv('rep_1', 'hash_1', [
      { category: 'BE', parameter_code: '=SUM(A1)', expression: 'direct', emission_value: '1.000000000', unit: 'tCO2e', source_ref: '+1+1' },
    ]);
    assert.ok(csv.includes("'=SUM(A1)"));
    assert.ok(csv.includes("'+1+1"));

    // T20: Manual-first adapters & safe 503 when authorized mode is unconfigured
    process.env.CARBON_REGISTRY_MODE = 'manual';
    process.env.CARBON_EXCHANGE_MODE = 'manual';
    const reg = createRegistryAdapter();
    const ex = createExchangeAdapter();
    assert.equal((await reg.health()).mode, 'manual');
    assert.equal((await reg.importEvidence('DOC-001')).status, 'AWAITING_OFFICIAL_CONFIRMATION');
    assert.equal((await ex.importStatement('BLOTTER-001')).status, 'AWAITING_OFFICIAL_CONFIRMATION');

    process.env.CARBON_REGISTRY_MODE = 'authorized';
    process.env.CARBON_EXCHANGE_MODE = 'authorized';
    await assert.rejects(() => reg.fetchStatus!('EXT-1'), (err: Error & { statusCode?: number }) => err.statusCode === 503);
    await assert.rejects(() => ex.fetchTrade!('TRD-1'), (err: Error & { statusCode?: number }) => err.statusCode === 503);

    console.log('Carbon API/storage/adapter tests passed: flag-off 503 (incl. v2.0 flags), allowlist 403, demo-block 403, T13 magic-bytes, T20, CSV');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.env.SOCIET_DEMO_MODE = prevDemo;
    process.env.SOCIET_CARBON_ENABLED = prevEnabled;
    process.env.CARBON_EVIDENCE_DIR = prevEvDir;
    process.env.CARBON_REGISTRY_MODE = prevRegMode;
    process.env.CARBON_EXCHANGE_MODE = prevExMode;
  }
}

main().catch((err) => {
  console.error('Carbon API test failed:', err);
  process.exit(1);
});
