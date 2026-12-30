import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apiRouter } from '../src/server/routes.ts';
import { initPersistence } from '../src/server/persistence.ts';
import { validateAuthConfig } from '../src/server/authMiddleware.ts';
import { databasePool } from '../src/db/pool.ts';
import { runCarbonOutboxCycle, runCarbonIntegrationJobsCycle } from '../src/carbon/workers/carbonWorker.ts';
import { sha256Hex } from '../src/carbon/domain/decimal.ts';
import { migrateCarbonStore } from '../src/carbon/db/migrate.ts';

async function main() {
  if (!process.env.DATABASE_URL || !new URL(process.env.DATABASE_URL).pathname.endsWith('_test')) {
    throw new Error('Carbon PG test requires dedicated DATABASE_URL ending in _test');
  }

  const tmpEvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'carbon-pg-ev-'));
  process.env.SOCIET_DEMO_MODE = 'false';
  process.env.SOCIET_CARBON_ENABLED = 'true';
  process.env.SOCIET_CARBON_MRV_ENABLED = 'true';
  process.env.SOCIET_CARBON_REGISTRY_ENABLED = 'true';
  process.env.SOCIET_CARBON_MARKET_ENABLED = 'true';
  process.env.SOCIET_CARBON_FINANCE_ENABLED = 'true';
  process.env.SOCIET_CARBON_PASSPORT_ENABLED = 'true';
  process.env.SOCIET_CARBON_CORPORATE_ENABLED = 'true';
  process.env.SOCIET_CARBON_READINESS_ENABLED = 'true';
  process.env.SOCIET_CARBON_PORTFOLIO_ENABLED = 'true';
  process.env.SOCIET_CARBON_SPONSOR_ENABLED = 'true';
  process.env.SOCIET_CARBON_FINANCING_ENABLED = 'true';
  process.env.CARBON_REGISTRY_MODE = 'manual';
  process.env.CARBON_EXCHANGE_MODE = 'manual';
  process.env.CARBON_PARTNER_DESADANA_MODE = 'authorized';
  delete process.env.CARBON_PARTNER_DESADANA_ENDPOINT;
  delete process.env.CARBON_PARTNER_DESADANA_TOKEN;
  process.env.CARBON_EVIDENCE_DIR = tmpEvDir;

  const password = 'test-only-' + randomUUID();
  const salt = randomBytes(16);
  const passwordHash = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex');
  const suf = randomUUID().slice(0, 8);
  const tA = `ct_a_${suf}`;
  const tB = `ct_b_${suf}`;

  const acct = (id: string, tenantId: string, role: string) => ({
    id,
    name: id,
    role,
    email: `${id}_${suf}@example.invalid`,
    tenantId,
    passwordHash,
  });

  process.env.SOCIET_ACCOUNTS_JSON = JSON.stringify([
    acct('mgrA1', tA, 'TPS_MANAGER'),
    acct('mgrA2', tA, 'TPS_MANAGER'),
    acct('verA', tA, 'VILLAGE_ADMIN'), // Independent verifier via explicit grant only
    acct('buyerA', tA, 'VILLAGE_ADMIN'), // Corporate buyer via explicit ESG_VIEWER grant
    acct('opA', tA, 'TPS_OPERATOR'),
    acct('mgrB1', tB, 'TPS_MANAGER'),
  ]);

  validateAuthConfig();
  await initPersistence();

  const app = express();
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', apiRouter);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('No listen address');
  const root = `http://127.0.0.1:${addr.port}/api`;

  async function call(p: string, method = 'GET', body?: unknown, token?: string, key?: string) {
    const res = await fetch(`${root}${p}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(key ? { 'Idempotency-Key': key } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = { raw: text };
    }
    return { status: res.status, body: json };
  }

  async function login(id: string) {
    const r = await call('/auth/login', 'POST', { email: `${id}_${suf}@example.invalid`, password });
    assert.equal(r.status, 200, JSON.stringify(r));
    return String(r.body.token);
  }

  const pool = databasePool();

  try {
    const tokA1 = await login('mgrA1');
    const tokA2 = await login('mgrA2');
    const tokVer = await login('verA');
    const tokBuyer = await login('buyerA');
    const tokOp = await login('opA');
    const tokB1 = await login('mgrB1');

    // T12: 20 concurrent identical POST /carbon/facilities with same Idempotency-Key -> ONE row
    const facKey = `idem_fac_${randomUUID()}`;
    const facBody = { organizationRef: 'KSM-A', siteCode: `KRW-${suf}`, name: 'TPS3R Karawang Pilot', legalOperator: 'KSM Berkah' };
    const race = await Promise.all(
      Array.from({ length: 20 }, () => call('/carbon/facilities', 'POST', facBody, tokA1, facKey))
    );
    for (const r of race) assert.equal(r.status, 201, JSON.stringify(r));
    const facId = String(race[0].body.id);
    assert.ok(race.every((r) => r.body.id === facId));

    // Same key + different body -> 409
    const conflict = await call('/carbon/facilities', 'POST', { ...facBody, name: 'Modified' }, tokA1, facKey);
    assert.equal(conflict.status, 409);

    // T10: Cross-tenant isolation (tenant B cannot see tenant A's facility)
    const listB = await call('/carbon/facilities', 'GET', undefined, tokB1);
    assert.equal(listB.status, 200);
    assert.equal((listB.body.facilities as Array<{ id: string }>).some((f) => f.id === facId), false);

    // T11: Self-grant blocked (403)
    const selfGrant = await call('/carbon/grants', 'POST', { actorId: 'mgrA1', capability: 'VERIFIER' }, tokA1, randomUUID());
    assert.equal(selfGrant.status, 403);

    // Grant revocation blocks subsequent calls immediately
    const opGrant = await call('/carbon/grants', 'POST', { actorId: 'opA', capability: 'MRV_ANALYST', facilityId: facId }, tokA1, randomUUID());
    assert.equal(opGrant.status, 201);
    assert.equal((await call('/carbon/sources', 'GET', undefined, tokOp)).status, 200);
    const rev = await call(`/carbon/grants/${String(opGrant.body.id)}/revoke`, 'POST', { reason: 'End shift' }, tokA1, randomUUID());
    assert.equal(rev.status, 200);
    assert.equal((await call('/carbon/sources', 'GET', undefined, tokOp)).status, 403);

    // Operational weighing -> transactional outbox -> worker ingestion (idempotent replay)
    const mapRes = await call(`/carbon/facilities/${facId}/mappings`, 'POST', { sourceKind: 'TPS_LEGACY', legacyId: 'tps_001' }, tokA1, randomUUID());
    assert.equal(mapRes.status, 201);
    assert.equal(mapRes.body.status, 'PENDING');
    const mappingId = String(mapRes.body.id);
    assert.equal((await call(`/carbon/facilities/mappings/${mappingId}/approve`, 'POST', { decision: 'ACTIVE', reason: 'self' }, tokA1, randomUUID())).status, 403);
    const mapApprove = await call(`/carbon/facilities/mappings/${mappingId}/approve`, 'POST', { decision: 'ACTIVE', reason: 'Verified mapping' }, tokA2, randomUUID());
    assert.equal(mapApprove.status, 200);
    assert.equal(mapApprove.body.status, 'ACTIVE');

    const wRes = await call('/tps/weighing', 'POST', {
      vehiclePlate: 'T 1234 XX',
      collectorName: 'Budi',
      routeZone: 'Zona 1',
      wasteType: 'ORGANIC',
      grossKg: 150,
      tareKg: 50,
      facilityId: facId,
    }, tokA1, randomUUID());
    assert.equal(wRes.status, 201, JSON.stringify(wRes));
    const weighingId = String((wRes.body.record as { id: string }).id);

    const w1 = await runCarbonOutboxCycle(pool);
    assert.ok(w1.processed >= 1);
    const w2 = await runCarbonOutboxCycle(pool);
    assert.equal(w2.processed, 0);

    const sourcesRes = await call('/carbon/sources', 'GET', undefined, tokA1);
    assert.equal(sourcesRes.status, 200);
    const lot = (sourcesRes.body.sources as Array<{ id: string; sourceId: string; quantityGram: string }>).find((s) => s.sourceId === weighingId);
    assert.ok(lot, 'Source lot must be ingested by outbox worker');
    assert.equal(lot.quantityGram, '100000');

    // T02: Concurrent allocation race (60kg + 50kg on 100kg lot) -> exactly one succeeds, one rejected (409)
    const allocRace = await Promise.all([
      call(`/carbon/sources/${lot.id}/allocations`, 'POST', { destinationActivityId: 'batch_1', destinationKind: 'COMPOST_BATCH', quantityGram: 60000 }, tokA1, randomUUID()),
      call(`/carbon/sources/${lot.id}/allocations`, 'POST', { destinationActivityId: 'batch_2', destinationKind: 'COMPOST_BATCH', quantityGram: 50000 }, tokA1, randomUUID()),
    ]);
    const allocStatuses = allocRace.map((x) => x.status).sort();
    assert.deepEqual(allocStatuses, [201, 409], JSON.stringify(allocRace));

    // Upload clean evidence for project/rights/issuance/settlement
    const evBytes = Buffer.from('%PDF-1.4\nsynthetic-official-proof-pdf');
    const evIntent = await call('/carbon/evidence/uploads', 'POST', { filename: 'proof.pdf', mimeType: 'application/pdf', byteCount: evBytes.length }, tokA1, randomUUID());
    assert.equal(evIntent.status, 201);
    const evId = String(evIntent.body.evidenceId);
    const upRes = await fetch(`http://127.0.0.1:${addr.port}${String(evIntent.body.uploadUrl)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokA1}`, 'Content-Type': 'application/pdf' },
      body: evBytes,
    });
    assert.equal(upRes.status, 200);
    assert.equal((await call(`/carbon/evidence/${evId}/complete`, 'POST', {}, tokA1, randomUUID())).status, 200);

    // Cross-tenant evidence access denied (404)
    assert.equal((await call(`/carbon/evidence/${evId}/access`, 'GET', undefined, tokB1)).status, 404);

    // T13: EICAR upload quarantined (422) and access blocked (403)
    const eicarBytes = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
    const eicarIntent = await call('/carbon/evidence/uploads', 'POST', { filename: 'eicar.pdf', mimeType: 'application/pdf', byteCount: eicarBytes.length }, tokA1, randomUUID());
    assert.equal(eicarIntent.status, 201);
    const eicarId = String(eicarIntent.body.evidenceId);
    const eicarUp = await fetch(`http://127.0.0.1:${addr.port}${String(eicarIntent.body.uploadUrl)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokA1}`, 'Content-Type': 'application/pdf' },
      body: eicarBytes,
    });
    assert.equal(eicarUp.status, 422);
    const eicarJson = (await eicarUp.json()) as Record<string, unknown>;
    assert.equal(eicarJson.status, 'QUARANTINED');
    assert.equal((await call(`/carbon/evidence/${eicarId}/access`, 'GET', undefined, tokA1)).status, 403);

    // T21 Full lifecycle: Project -> Version -> Rights (maker-checker) -> Method -> Factors -> Baseline -> Period -> Obs -> QA -> Freeze -> Calc -> Report -> Verify
    const proj = await call('/carbon/projects', 'POST', { proponentRef: 'KSM-BERKAH', title: 'Kompos Karawang', projectType: 'COMPOST_AEROBIC' }, tokA1, randomUUID());
    assert.equal(proj.status, 201);
    const projId = String(proj.body.id);

    // Maker cannot self-decide project eligibility (403)
    assert.equal((await call(`/carbon/projects/${projId}/decisions`, 'POST', { decision: 'GO', reason: 'self', expectedVersion: 1 }, tokA1, randomUUID())).status, 403);
    assert.equal((await call(`/carbon/projects/${projId}/sites`, 'POST', { facilityId: facId, effectiveFrom: '2026-01-01', consentEvidenceId: evId }, tokA1, randomUUID())).status, 201);

    const method = await call('/carbon/methodologies', 'POST', { code: `M-${suf}`, title: 'Compost Pilot', standard: 'TEST-ONLY', projectType: 'COMPOST_AEROBIC' }, tokA1, randomUUID());
    assert.equal(method.status, 201);
    const mv = await call(`/carbon/methodologies/${String(method.body.id)}/versions`, 'POST', { versionTag: 'v1', fileHash: sha256Hex('m1'), rulesetId: 'compost-v1', validFrom: '2026-01-01' }, tokA1, randomUUID());
    assert.equal(mv.status, 201);
    const mvId = String(mv.body.id);
    // Maker-checker on methodology approval
    assert.equal((await call(`/carbon/methodologies/versions/${mvId}/approve`, 'POST', { reason: 'self' }, tokA1, randomUUID())).status, 403);
    assert.equal((await call(`/carbon/methodologies/versions/${mvId}/approve`, 'POST', { reason: 'reviewed' }, tokA2, randomUUID())).status, 200);

    const pv = await call(`/carbon/projects/${projId}/versions`, 'POST', { methodologyVersionId: mvId, dramSummary: 'DRAM v1 test' }, tokA1, randomUUID());
    assert.equal(pv.status, 201);
    const pvId = String(pv.body.id);

    const rights = await call(`/carbon/projects/${projId}/rights`, 'POST', {
      sourceScope: 'ALL_ORGANIC',
      holderParty: 'KSM',
      grantorParty: 'Desa',
      rightsBps: 10000,
      claimType: 'CREDIT_OWNERSHIP',
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
      signedEvidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(rights.status, 201);
    assert.equal((await call(`/carbon/rights/${String(rights.body.id)}/approve`, 'POST', { decision: 'APPROVED' }, tokA1, randomUUID())).status, 403);
    assert.equal((await call(`/carbon/rights/${String(rights.body.id)}/approve`, 'POST', { decision: 'APPROVED' }, tokA2, randomUUID())).status, 200);

    const fsRes = await call('/carbon/factor-sets', 'POST', {
      name: 'Pilot Test Factors',
      methodologyVersionId: mvId,
      gwpBasis: 'AR5',
      effectiveFrom: '2026-01-01',
      isSandbox: false,
      factors: [{ parameterCode: 'EF_TEST', value: '0.300000000', unit: 'tCO2e/ton', provenance: 'Test fixture', referenceDoc: 'REF-1' }],
    }, tokA1, randomUUID());
    assert.equal(fsRes.status, 201);
    const fsId = String(fsRes.body.id);
    assert.equal((await call(`/carbon/factor-sets/${fsId}/approve`, 'POST', { reason: 'ok' }, tokA2, randomUUID())).status, 200);

    const bl = await call(`/carbon/projects/${projId}/baselines`, 'POST', {
      projectVersionId: pvId,
      scenarioCode: 'LANDFILL_BAU',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      evidenceHash: sha256Hex('baseline'),
      additionalityConclusion: 'Additional test',
    }, tokA1, randomUUID());
    assert.equal(bl.status, 201);
    const blId = String(bl.body.id);
    assert.equal((await call(`/carbon/baselines/${blId}/approve`, 'POST', { reason: 'locked' }, tokA2, randomUUID())).status, 200);

    const mp = await call(`/carbon/projects/${projId}/monitoring-plans`, 'POST', {
      projectVersionId: pvId,
      parameterCode: 'ORGANIC_INPUT',
      unit: 'kg',
      samplingFrequency: 'PER_LOAD',
      measurementKind: 'SCALE',
      mandatory: true,
      calibrationRequired: false,
    }, tokA1, randomUUID());
    assert.equal(mp.status, 201);

    const per = await call(`/carbon/projects/${projId}/periods`, 'POST', {
      projectVersionId: pvId,
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
    }, tokA1, randomUUID());
    assert.equal(per.status, 201);
    const perId = String(per.body.id);

    const obs = await call(`/carbon/periods/${perId}/observations`, 'POST', {
      sourceLotId: lot.id,
      facilityId: facId,
      parameterCode: 'ORGANIC_INPUT',
      observedAt: '2026-06-15T05:00:00Z',
      value: '100000.000',
      unit: 'kg',
      measurementKind: 'SCALE',
      evidenceIds: [evId],
    }, tokA1, randomUUID());
    assert.equal(obs.status, 201);
    assert.equal((await call(`/carbon/observations/${String(obs.body.id)}/reviews`, 'POST', { decision: 'APPROVED', notes: 'ok' }, tokA2, randomUUID())).status, 200);

    const qa = await call(`/carbon/periods/${perId}/qa`, 'POST', {}, tokA1, randomUUID());
    assert.equal(qa.status, 200);
    assert.equal(qa.body.canFreeze, true);

    const frozen = await call(`/carbon/periods/${perId}/freeze`, 'POST', { expectedVersion: 2, reason: 'Ready for MRV' }, tokA2, randomUUID());
    assert.equal(frozen.status, 200, JSON.stringify(frozen));

    // T09: Editing frozen weighing via legacy operational endpoint is blocked (409)!
    const editFrozen = await call(`/tps/weighing/${weighingId}`, 'PATCH', { grossKg: 200 }, tokA1, randomUUID());
    assert.equal(editFrozen.status, 409, JSON.stringify(editFrozen));
    // Controlled correction appends revision 2 preserving original lot
    const corr = await call(`/carbon/sources/${lot.id}/corrections`, 'POST', { quantityGram: 99000, reason: 'Tare recalibration' }, tokA2, randomUUID());
    assert.equal(corr.status, 201);
    assert.equal(corr.body.revision, 2);

    // v2.0 C07: MRV_CANDIDATE strictly rejects client-supplied activities (422)
    const calcRejected = await call(`/carbon/periods/${perId}/calculations`, 'POST', {
      methodologyVersionId: mvId,
      baselineId: blId,
      factorSetId: fsId,
      mode: 'MRV_CANDIDATE',
      activities: [
        { category: 'BE', parameterCode: 'ORGANIC_INPUT', activityValue: '100000', activityUnit: 'kg', factorCode: 'EF_TEST', sourceRef: lot.id },
      ],
    }, tokA1, randomUUID());
    assert.equal(calcRejected.status, 422, JSON.stringify(calcRejected));

    // Deterministic snapshot-based MRV_CANDIDATE calculation (100000 kg = 100 ton * 0.3 EF_TEST = 30 tCO2e)
    const calc = await call(`/carbon/periods/${perId}/calculations`, 'POST', {
      methodologyVersionId: mvId,
      baselineId: blId,
      factorSetId: fsId,
      snapshotId: frozen.body.snapshotId,
      mode: 'MRV_CANDIDATE',
    }, tokA1, randomUUID());
    assert.equal(calc.status, 201, JSON.stringify(calc));
    assert.equal(calc.body.netReduction, '30.000000000');

    // Report -> submit -> independent verifier (same-org rejected, independent accepted)
    const rep = await call(`/carbon/periods/${perId}/reports`, 'POST', { runId: calc.body.id }, tokA1, randomUUID());
    assert.equal(rep.status, 201);
    const repId = String(rep.body.id);
    assert.equal((await call(`/carbon/reports/${repId}/submit`, 'POST', { expectedVersion: 1 }, tokA1, randomUUID())).status, 200);

    // Same-org verifier rejected (403)
    assert.equal((await call(`/carbon/reports/${repId}/assign-verifier`, 'POST', { verifierActorId: 'verA', verifierOrgRef: 'KSM-BERKAH' }, tokA1, randomUUID())).status, 403);
    // Independent verifier assigned
    assert.equal((await call(`/carbon/reports/${repId}/assign-verifier`, 'POST', { verifierActorId: 'verA', verifierOrgRef: 'LVV-INDEP-01' }, tokA1, randomUUID())).status, 201);
    // Non-verifier cannot issue verification record (403)
    assert.equal((await call(`/carbon/reports/${repId}/verification-record`, 'POST', { reviewType: 'VERIFICATION', decision: 'VERIFIED', verifierOrgRef: 'LVV-INDEP-01', summary: 'self' }, tokA1, randomUUID())).status, 403);
    // v2.0 C09: VALIDATION cannot set verifiedQuantity (422)
    assert.equal((await call(`/carbon/reports/${repId}/verification-record`, 'POST', { reviewType: 'VALIDATION', decision: 'VERIFIED', verifierOrgRef: 'LVV-INDEP-01', verifiedQuantity: '12.000000000', summary: 'bad validation' }, tokVer, randomUUID())).status, 422);
    // Assigned independent verifier verifies report with verifiedQuantity = 12.000000000
    assert.equal((await call(`/carbon/reports/${repId}/verification-record`, 'POST', { reviewType: 'VERIFICATION', decision: 'VERIFIED', verifierOrgRef: 'LVV-INDEP-01', verifiedQuantity: '12.000000000', summary: 'Verified test' }, tokVer, randomUUID())).status, 201);

    // DRAFT report cannot be verified directly (409)
    const draftRep = await call(`/carbon/periods/${perId}/reports`, 'POST', { runId: calc.body.id }, tokA1, randomUUID());
    assert.equal(draftRep.status, 201);
    const draftRepId = String(draftRep.body.id);
    assert.equal((await call(`/carbon/reports/${draftRepId}/verification-record`, 'POST', { reviewType: 'VERIFICATION', decision: 'VERIFIED', verifierOrgRef: 'LVV-INDEP-01', summary: 'Should fail on DRAFT' }, tokVer, randomUUID())).status, 409);

    // Export manifest includes linked evidence & HTML export includes review watermark
    const expJson = await call(`/carbon/reports/${repId}/export`, 'GET', undefined, tokVer);
    assert.equal(expJson.status, 200);
    assert.ok(Array.isArray(expJson.body.evidenceManifest) && (expJson.body.evidenceManifest as unknown[]).length > 0, 'evidenceManifest must be populated');
    const expHtml = await fetch(`${root}/carbon/reports/${repId}/export?format=html`, {
      headers: { Authorization: `Bearer ${tokVer}` },
    });
    assert.equal(expHtml.status, 200);
    const htmlText = await expHtml.text();
    assert.ok(htmlText.includes('DOKUMEN REVIEW INTERNAL'), 'HTML export must include watermark');

    // Project-scoped VERIFIER isolation (Project A vs Project B in same tenant)
    const projB = await call('/carbon/projects', 'POST', { proponentRef: 'KSM-OTHER', title: 'Proyek Rahasia B', projectType: 'COMPOST_AEROBIC' }, tokA1, randomUUID());
    assert.equal(projB.status, 201);
    const projBId = String(projB.body.id);
    const verAccess = await call('/carbon/access', 'GET', undefined, tokVer);
    assert.equal(verAccess.status, 200);
    assert.equal(verAccess.body.canAccess, true);
    assert.ok((verAccess.body.scopedProjectIds as string[]).includes(projId));
    assert.equal((verAccess.body.scopedProjectIds as string[]).includes(projBId), false);
    const verProjects = await call('/carbon/projects', 'GET', undefined, tokVer);
    assert.equal(verProjects.status, 200);
    assert.ok((verProjects.body.projects as Array<{ id: string }>).some((p) => p.id === projId));
    assert.equal((verProjects.body.projects as Array<{ id: string }>).some((p) => p.id === projBId), false);
    assert.equal((await call(`/carbon/projects/${projBId}`, 'GET', undefined, tokVer)).status, 403);
    assert.equal((await call(`/carbon/dashboard?projectId=${projBId}`, 'GET', undefined, tokVer)).status, 403);
    assert.equal((await call(`/carbon/dashboard?projectId=${projId}`, 'GET', undefined, tokVer)).status, 200);
    const verAudit = await call('/carbon/audit', 'GET', undefined, tokVer);
    assert.equal(verAudit.status, 200);
    assert.equal((verAudit.body.events as Array<{ projectId?: string | null }>).some((e) => e.projectId === projBId), false);

    // IoT device + calibration + telemetry valid (201) + counter replay quarantined (202)
    const perIot = await call(`/carbon/projects/${projId}/periods`, 'POST', {
      projectVersionId: pvId,
      periodStart: '2025-01-01',
      periodEnd: '2025-12-31',
    }, tokA1, randomUUID());
    assert.equal(perIot.status, 201);
    const perIotId = String(perIot.body.id);
    const dev = await call('/carbon/devices', 'POST', {
      facilityId: facId,
      serial: `SCALE-${suf}`,
      deviceKind: 'SCALE',
      allowedUnits: ['kg'],
    }, tokA1, randomUUID());
    assert.equal(dev.status, 201);
    const devId = String(dev.body.id);
    const cal = await call(`/carbon/devices/${devId}/calibrations`, 'POST', {
      issuer: 'BALAI-METROLOGI',
      certificateRef: `CAL-${suf}`,
      validFrom: '2025-01-01',
      validTo: '2027-12-31',
      tolerancePct: '1.0',
    }, tokA2, randomUUID());
    assert.equal(cal.status, 201);
    const tel1 = await call(`/carbon/devices/${devId}/telemetry`, 'POST', {
      periodId: perIotId,
      parameterCode: 'ORGANIC_INPUT',
      observedAt: '2025-06-16T05:00:00Z',
      value: '50.000',
      unit: 'kg',
      deviceCounter: 1,
    }, tokA1, randomUUID());
    assert.equal(tel1.status, 201, JSON.stringify(tel1));
    const telReplay = await call(`/carbon/devices/${devId}/telemetry`, 'POST', {
      periodId: perIotId,
      parameterCode: 'ORGANIC_INPUT',
      observedAt: '2025-06-16T06:00:00Z',
      value: '55.000',
      unit: 'kg',
      deviceCounter: 1,
    }, tokA1, randomUUID());
    assert.equal(telReplay.status, 202, JSON.stringify(telReplay));
    assert.equal(telReplay.body.qualityStatus, 'QUARANTINED');

    // Aggregation group maker-checker & non-overlapping membership check (409)
    const grp = await call('/carbon/groups', 'POST', {
      name: `Grup Karawang ${suf}`,
      leadProponent: 'KSM-BERKAH',
      termsSummary: 'Perjanjian agregasi TPS3R',
      eligibilityScope: 'ORGANIC_COMPOST',
      methodologyVersionId: mvId,
    }, tokA1, randomUUID());
    assert.equal(grp.status, 201);
    const grpId = String(grp.body.id);
    assert.equal((await call(`/carbon/groups/${grpId}/approve`, 'POST', { decision: 'APPROVED', reason: 'self' }, tokA1, randomUUID())).status, 403);
    assert.equal((await call(`/carbon/groups/${grpId}/approve`, 'POST', { decision: 'APPROVED', reason: 'Group reviewed' }, tokA2, randomUUID())).status, 200);
    const mem1 = await call(`/carbon/groups/${grpId}/memberships`, 'POST', {
      projectId: projId,
      facilityId: facId,
      consentEvidenceId: evId,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
    }, tokA1, randomUUID());
    assert.equal(mem1.status, 201);
    const memOverlap = await call(`/carbon/groups/${grpId}/memberships`, 'POST', {
      projectId: projId,
      facilityId: facId,
      consentEvidenceId: evId,
      effectiveFrom: '2026-06-01',
      effectiveTo: '2026-12-31',
    }, tokA1, randomUUID());
    assert.equal(memOverlap.status, 409);

    // T14 & T16: Registry record + issuance + global serial uniqueness
    const regRec = await call(`/carbon/projects/${projId}/registry-records`, 'POST', { registrySystem: 'TEST-ONLY', officialProjectRef: `REG-${suf}`, evidenceId: evId }, tokA1, randomUUID());
    assert.equal(regRec.status, 201);
    const regRecId = String(regRec.body.id);
    assert.equal((await call(`/carbon/registry-records/${regRecId}/confirm`, 'POST', { status: 'REGISTERED', evidenceId: evId, expectedVersion: 1, reason: 'Official receipt' }, tokA2, randomUUID())).status, 200);

    // v2.0 C09: Over-issuance above verifiedQuantity (12) rejected (409)
    const overIss = await call(`/carbon/projects/${projId}/issuances`, 'POST', {
      registryRecordId: regRecId,
      reportId: repId,
      issuingAuthority: 'TEST-ONLY',
      certificateRef: `CERT-OVER-${suf}`,
      vintage: 2026,
      issueDate: '2026-12-20',
      eligibleQuantity: '13.000000000',
      officialEvidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(overIss.status, 409, JSON.stringify(overIss));

    const iss = await call(`/carbon/projects/${projId}/issuances`, 'POST', {
      registryRecordId: regRecId,
      reportId: repId,
      issuingAuthority: 'TEST-ONLY',
      certificateRef: `CERT-${suf}`,
      vintage: 2026,
      issueDate: '2026-12-20',
      eligibleQuantity: '10.000000000',
      officialEvidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(iss.status, 201);
    const issId = String(iss.body.id);
    // Duplicate certificate globally rejected (409)
    assert.equal((await call(`/carbon/projects/${projId}/issuances`, 'POST', {
      registryRecordId: regRecId,
      reportId: repId,
      issuingAuthority: 'TEST-ONLY',
      certificateRef: `CERT-${suf}`,
      vintage: 2026,
      issueDate: '2026-12-20',
      eligibleQuantity: '10.000000000',
      officialEvidenceId: evId,
    }, tokA1, randomUUID())).status, 409);

    const confIss = await call(`/carbon/issuances/${issId}/confirm`, 'POST', {
      officialSerialKey: `TEST-SER-${suf}`,
      serialRangeStart: `SER-${suf}-001`,
      serialRangeEnd: `SER-${suf}-010`,
      accountRef: 'ACC-A',
      expectedVersion: 1,
      reason: 'Confirmed',
    }, tokA2, randomUUID());
    assert.equal(confIss.status, 200, JSON.stringify(confIss));
    const unitLotId = String(confIss.body.unitLotId);

    // v2.0 C10: Overlapping serial range rejected (409) on issuance confirmation
    const iss2 = await call(`/carbon/projects/${projId}/issuances`, 'POST', {
      registryRecordId: regRecId,
      reportId: repId,
      issuingAuthority: 'TEST-ONLY',
      certificateRef: `CERT2-${suf}`,
      vintage: 2026,
      issueDate: '2026-12-20',
      eligibleQuantity: '2.000000000',
      officialEvidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(iss2.status, 201, JSON.stringify(iss2));
    const iss2Id = String(iss2.body.id);
    const overlapConf = await call(`/carbon/issuances/${iss2Id}/confirm`, 'POST', {
      officialSerialKey: `TEST-SER2-${suf}`,
      serialRangeStart: `SER-${suf}-010`,
      serialRangeEnd: `SER-${suf}-012`,
      accountRef: 'ACC-A',
      expectedVersion: 1,
      reason: 'Overlap check',
    }, tokA2, randomUUID());
    assert.equal(overlapConf.status, 409, JSON.stringify(overlapConf));
    const okConf2 = await call(`/carbon/issuances/${iss2Id}/confirm`, 'POST', {
      officialSerialKey: `TEST-SER2-${suf}`,
      serialRangeStart: `SER-${suf}-011`,
      serialRangeEnd: `SER-${suf}-012`,
      accountRef: 'ACC-A',
      expectedVersion: 1,
      reason: 'Non-overlapping confirmed',
    }, tokA2, randomUUID());
    assert.equal(okConf2.status, 200, JSON.stringify(okConf2));

    // T15: Concurrent unit reserve race (two 6-unit reserves on 10-unit lot) -> only one succeeds
    const resRace = await Promise.all([
      call('/carbon/listings', 'POST', { unitLotId, qty: '6.000000000', channel: 'TEST-ONLY', evidenceId: evId }, tokA1, randomUUID()),
      call('/carbon/listings', 'POST', { unitLotId, qty: '6.000000000', channel: 'TEST-ONLY', evidenceId: evId }, tokA1, randomUUID()),
    ]);
    assert.deepEqual(resRace.map((x) => x.status).sort(), [201, 409], JSON.stringify(resRace));
    const listingId = String(resRace.find((x) => x.status === 201)!.body.id);

    // v2.0 C11: Mismatched trade gross (6 * 100000 vs 500000) fails reconcile with 422 TRADE_GROSS_MISMATCH
    const badTrd = await call('/carbon/trades/import', 'POST', {
      listingId,
      unitLotId,
      provider: 'TEST-ONLY',
      externalTradeId: `TRD-BAD-${suf}`,
      buyerParty: 'Corp Buyer',
      sellerParty: 'KSM',
      qty: '6.000000000',
      agreedPriceRp: 100000,
      grossRp: 500000,
      tradeDate: '2026-12-22',
      evidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(badTrd.status, 201);
    const badRecon = await call(`/carbon/trades/${String(badTrd.body.id)}/reconcile`, 'POST', { status: 'MATCHED_EVIDENCE', expectedVersion: 1 }, tokA2, randomUUID());
    assert.equal(badRecon.status, 422, JSON.stringify(badRecon));
    assert.equal(badRecon.body.code, 'TRADE_GROSS_MISMATCH');
    assert.equal(badRecon.body.differenceRp, '-100000');

    // T18 & T19: Valid Trade (6 * 100000 = 600000, fee 50000, net 550000) -> exact shares 302500 / 110000 / 82500 / 55000
    const trd = await call('/carbon/trades/import', 'POST', {
      listingId,
      unitLotId,
      provider: 'TEST-ONLY',
      externalTradeId: `TRD-${suf}`,
      buyerParty: 'Corp Buyer',
      sellerParty: 'KSM',
      qty: '6.000000000',
      agreedPriceRp: 100000,
      grossRp: 600000,
      tradeDate: '2026-12-22',
      evidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(trd.status, 201);
    const tradeId = String(trd.body.id);
    assert.equal((await call(`/carbon/trades/${tradeId}/reconcile`, 'POST', { status: 'MATCHED_EVIDENCE', expectedVersion: 1 }, tokA2, randomUUID())).status, 200);

    const setl = await call(`/carbon/trades/${tradeId}/settlements`, 'POST', {
      grossRp: 600000,
      feeRp: 50000,
      taxRp: 0,
      netRp: 550000,
      statementRef: `STMT-${suf}`,
      bankProofEvidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(setl.status, 201);
    const setlId = String(setl.body.id);

    const setlConf = await call(`/carbon/settlements/${setlId}/confirm`, 'POST', { settlementDate: '2026-12-23', consumeReservedUnit: 'YES' }, tokA2, randomUUID());
    assert.equal(setlConf.status, 200, JSON.stringify(setlConf));

    // Verify unit balance: 10 original = 4 available + 0 reserved + 6 transferred (NO double subtract!)
    const unitsAfter = await call('/carbon/units', 'GET', undefined, tokA1);
    const myLot = (unitsAfter.body.units as Array<Record<string, string>>).find((u) => u.id === unitLotId)!;
    assert.equal(myLot.availableQty, '4.000000000');
    assert.equal(myLot.reservedQty, '0.000000000');
    assert.equal(myLot.transferredQty, '6.000000000');

    // v2.0 C12: Partial listing fill (list 3, fill 1 -> PARTIALLY_FILLED, release frees ONLY remaining 2)
    const partList = await call('/carbon/listings', 'POST', { unitLotId, qty: '3.000000000', channel: 'TEST-ONLY', evidenceId: evId }, tokA1, randomUUID());
    assert.equal(partList.status, 201, JSON.stringify(partList));
    const partListId = String(partList.body.id);
    const partTrd = await call('/carbon/trades/import', 'POST', {
      listingId: partListId,
      unitLotId,
      provider: 'TEST-ONLY',
      externalTradeId: `TRD-PART-${suf}`,
      buyerParty: 'Corp Buyer',
      sellerParty: 'KSM',
      qty: '1.000000000',
      agreedPriceRp: 100000,
      grossRp: 100000,
      tradeDate: '2026-12-23',
      evidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(partTrd.status, 201, JSON.stringify(partTrd));
    const partTrdId = String(partTrd.body.id);
    assert.equal((await call(`/carbon/trades/${partTrdId}/reconcile`, 'POST', { status: 'MATCHED_EVIDENCE', expectedVersion: 1 }, tokA2, randomUUID())).status, 200);
    const partSetl = await call(`/carbon/trades/${partTrdId}/settlements`, 'POST', {
      grossRp: 100000,
      feeRp: 0,
      taxRp: 0,
      netRp: 100000,
      statementRef: `STMT-PART-${suf}`,
      bankProofEvidenceId: evId,
    }, tokA1, randomUUID());
    assert.equal(partSetl.status, 201, JSON.stringify(partSetl));
    assert.equal((await call(`/carbon/settlements/${String(partSetl.body.id)}/confirm`, 'POST', { settlementDate: '2026-12-23', consumeReservedUnit: 'YES' }, tokA2, randomUUID())).status, 200);
    const partListRow = await pool.query<{ state: string; filled_qty: string; version: number }>(
      `SELECT state, filled_qty::text, version FROM carbon_listings WHERE tenant_id = $1 AND id = $2`,
      [tA, partListId]
    );
    assert.equal(partListRow.rows[0].state, 'PARTIALLY_FILLED');
    assert.equal(partListRow.rows[0].filled_qty, '1.000000000');
    const relRes = await call(`/carbon/listings/${partListId}/release`, 'POST', { expectedVersion: partListRow.rows[0].version, reason: 'Cancel remaining 2' }, tokA2, randomUUID());
    assert.equal(relRes.status, 200, JSON.stringify(relRes));
    assert.equal(relRes.body.releasedQty, '2.000000000');
    const unitsAfterPart = await call('/carbon/units', 'GET', undefined, tokA1);
    const myLotAfterPart = (unitsAfterPart.body.units as Array<Record<string, string>>).find((u) => u.id === unitLotId)!;
    assert.equal(myLotAfterPart.availableQty, '3.000000000');
    assert.equal(myLotAfterPart.reservedQty, '0.000000000');
    assert.equal(myLotAfterPart.transferredQty, '7.000000000');

    // Verify atomic cashflow bridge posted CARBON_SALE_RECEIPT = 550000 (main) and 100000 (C12 partial) into operational societ_v2_cashflow
    const cfRes = await pool.query<{ payload: { category: string; amountRp: number } }>(
      `SELECT payload FROM societ_v2_cashflow WHERE tenant_id = $1 AND payload->>'category' = 'CARBON_SALE_RECEIPT' ORDER BY (payload->>'amountRp')::int DESC`,
      [tA]
    );
    assert.equal(cfRes.rowCount, 2);
    assert.deepEqual(cfRes.rows.map((r) => r.payload.amountRp), [550000, 100000]);

    // Benefit rule + allocations + distribution_run uniqueness + payout bridge
    const rule = await call('/carbon/benefit-rules', 'POST', {
      projectId: projId,
      agreementVersion: 'v1',
      effectiveFrom: '2026-01-01',
      splits: [
        { partyId: 'tps', partyName: 'TPS3R', basisPoints: 5500 },
        { partyId: 'comm', partyName: 'Komunitas', basisPoints: 2000 },
        { partyId: 'soc', partyName: 'SOCIET', basisPoints: 1500 },
        { partyId: 'env', partyName: 'Dana Lingkungan', basisPoints: 1000 },
      ],
    }, tokA1, randomUUID());
    assert.equal(rule.status, 201);
    const ruleId = String(rule.body.id);
    assert.equal((await call(`/carbon/benefit-rules/${ruleId}/approve`, 'POST', {}, tokA2, randomUUID())).status, 200);
    const allocs = await call(`/carbon/settlements/${setlId}/allocations`, 'POST', { ruleId }, tokA2, randomUUID());
    assert.equal(allocs.status, 201, JSON.stringify(allocs));
    const shares = allocs.body.shares as Array<{ payoutId: string; amountRp: string }>;
    assert.deepEqual(shares.map((s) => s.amountRp), ['302500', '110000', '82500', '55000']);
    // Duplicate active distribution run rejected (409)
    const allocDup = await call(`/carbon/settlements/${setlId}/allocations`, 'POST', { ruleId }, tokA2, randomUUID());
    assert.equal(allocDup.status, 409);
    const firstPayoutId = String(shares[0].payoutId);
    assert.equal((await call(`/carbon/payouts/${firstPayoutId}/approve`, 'POST', { expectedVersion: 1 }, tokA1, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/payouts/${firstPayoutId}/confirm`, 'POST', { paymentRef: `PAY-${suf}`, paidDate: '2026-12-24', expectedVersion: 2 }, tokA1, randomUUID())).status, 200);

    // Payout fail -> retry -> re-approve -> confirm -> reverse (atomic CARBON_REFUND_REVERSAL INCOME bridge + reversalEvidenceId)
    const secondPayoutId = String(shares[1].payoutId);
    assert.equal((await call(`/carbon/payouts/${secondPayoutId}/approve`, 'POST', { expectedVersion: 1 }, tokA1, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/payouts/${secondPayoutId}/fail`, 'POST', { expectedVersion: 2, reason: 'Bank rejected' }, tokA1, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/payouts/${secondPayoutId}/retry`, 'POST', { expectedVersion: 3, reason: 'Account fixed' }, tokA1, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/payouts/${secondPayoutId}/approve`, 'POST', { expectedVersion: 4 }, tokA2, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/payouts/${secondPayoutId}/confirm`, 'POST', { paymentRef: `PAY2-${suf}`, paidDate: '2026-12-24', expectedVersion: 5 }, tokA2, randomUUID())).status, 200);
    const revPay = await call(`/carbon/payouts/${secondPayoutId}/reverse`, 'POST', { expectedVersion: 6, reversalDate: '2026-12-26', reason: 'Returned transfer', reversalEvidenceId: evId }, tokA2, randomUUID());
    assert.equal(revPay.status, 200, JSON.stringify(revPay));
    assert.equal(revPay.body.status, 'REVERSED');
    assert.equal(revPay.body.reversalEvidenceId, evId);
    const revCf = await pool.query<{ payload: { category: string; type: string } }>(
      `SELECT payload FROM societ_v2_cashflow WHERE tenant_id = $1 AND payload->>'category' = 'CARBON_REFUND_REVERSAL'`,
      [tA]
    );
    assert.equal(revCf.rowCount, 1);
    assert.equal(revCf.rows[0].payload.type, 'INCOME');

    // Finance cost bridge (CARBON_VERIFICATION_COST)
    const costRes = await call('/carbon/finance/costs', 'POST', {
      category: 'CARBON_VERIFICATION_COST',
      title: 'Biaya LVV',
      amountRp: 120000,
      date: '2026-12-25',
      referenceRef: `INV-LVV-${suf}`,
      evidenceId: evId,
    }, tokA2, randomUUID());
    assert.equal(costRes.status, 201, JSON.stringify(costRes));
    const costCf = await pool.query(
      `SELECT payload FROM societ_v2_cashflow WHERE tenant_id = $1 AND payload->>'category' = 'CARBON_VERIFICATION_COST'`,
      [tA]
    );
    assert.equal(costCf.rowCount, 1);

    // Unit freeze/unfreeze blocks reserve/listing (409) while frozen
    assert.equal((await call(`/carbon/units/${unitLotId}/freeze`, 'POST', { action: 'FREEZE', reason: 'Audit hold' }, tokA2, randomUUID())).status, 200);
    assert.equal((await call('/carbon/listings', 'POST', { unitLotId, qty: '1.000000000', channel: 'TEST-ONLY', evidenceId: evId }, tokA1, randomUUID())).status, 409);
    assert.equal((await call(`/carbon/units/${unitLotId}/freeze`, 'POST', { action: 'UNFREEZE', reason: 'Audit clear' }, tokA2, randomUUID())).status, 200);

    // Retirement + anti-double claim + maker-checker + corporate ESG scoped access
    const ret = await call(`/carbon/units/${unitLotId}/retirements`, 'POST', { qty: '1.000000000', beneficiary: 'Buyer Corp', purpose: 'Voluntary offset test', retirementRef: `RET-${suf}`, officialEvidenceId: evId }, tokA1, randomUUID());
    assert.equal(ret.status, 201);
    const retId = String(ret.body.id);
    assert.equal((await call(`/carbon/retirements/${retId}/confirm`, 'POST', { retiredDate: '2026-12-25', officialEvidenceId: evId }, tokA2, randomUUID())).status, 200);

    const claim1 = await call('/carbon/claims', 'POST', {
      projectId: projId,
      lotId: unitLotId,
      retirementId: retId,
      claimType: 'RETIRED_OFFSET',
      beneficiary: 'Buyer Corp',
      buyerActorId: 'buyerA',
      scopeDescription: 'Offset 1 tCO2e test',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      claimCopy: 'Retired test claim',
    }, tokA1, randomUUID());
    assert.equal(claim1.status, 201);
    assert.equal(claim1.body.status, 'PENDING');
    const claimId = String(claim1.body.id);
    // Duplicate offset claim blocked (409)
    const claimDup = await call('/carbon/claims', 'POST', {
      projectId: projId,
      lotId: unitLotId,
      retirementId: retId,
      claimType: 'RETIRED_OFFSET',
      beneficiary: 'Buyer Corp 2',
      scopeDescription: 'Dup',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
      claimCopy: 'Dup',
    }, tokA1, randomUUID());
    assert.equal(claimDup.status, 409);

    // Buyer ESG grant sees 0 claims while PENDING, then 1 after maker-checker approval
    assert.equal((await call('/carbon/grants', 'POST', { actorId: 'buyerA', capability: 'ESG_VIEWER', projectId: projId }, tokA1, randomUUID())).status, 201);
    const esgPending = await call('/carbon/esg/reports', 'GET', undefined, tokBuyer);
    assert.equal(esgPending.status, 200);
    assert.equal((esgPending.body.reports as unknown[]).length, 0);
    assert.equal((await call(`/carbon/claims/${claimId}/approve`, 'POST', { decision: 'APPROVED', reason: 'self' }, tokA1, randomUUID())).status, 403);
    assert.equal((await call(`/carbon/claims/${claimId}/approve`, 'POST', { decision: 'APPROVED', reason: 'Claim verified' }, tokA2, randomUUID())).status, 200);
    const esg = await call('/carbon/esg/reports', 'GET', undefined, tokBuyer);
    assert.equal(esg.status, 200);
    assert.equal((esg.body.reports as unknown[]).length, 1);

    // Reconciliation must be balanced before revocation
    const rec = await call('/carbon/reconciliation', 'GET', undefined, tokA1);
    assert.equal(rec.status, 200);
    assert.equal(rec.body.balanced, true);

    // Regulatory issuance revocation revokes remaining balance & blocks listing (409), keeping ledger balanced
    const revokeIss = await call(`/carbon/issuances/${issId}/revoke`, 'POST', { expectedVersion: 2, reason: 'Regulatory recall test' }, tokA2, randomUUID());
    assert.equal(revokeIss.status, 200, JSON.stringify(revokeIss));
    assert.equal(revokeIss.body.status, 'REVOKED');
    assert.equal((await call('/carbon/listings', 'POST', { unitLotId, qty: '1.000000000', channel: 'TEST-ONLY', evidenceId: evId }, tokA1, randomUUID())).status, 409);
    const recAfterRevoke = await call('/carbon/reconciliation', 'GET', undefined, tokA1);
    assert.equal(recAfterRevoke.status, 200);
    assert.equal(recAfterRevoke.body.balanced, true);

    // Worker: batch.harvested -> carbon_process_events
    const harvestPayload = {
      facilityId: facId,
      method: 'COMPOST_AEROBIC',
      inputKg: 200,
      outputKg: 80,
      residueKg: 10,
      actualHarvestedAt: '2026-12-20T05:00:00Z',
    };
    const harvestSourceId = `batch-h-${suf}`;
    await pool.query(
      `INSERT INTO carbon_operational_outbox
         (tenant_id, source_type, source_id, revision, event_type, payload, payload_hash, status)
       VALUES ($1, 'BATCH_OUTPUT', $2, 1, 'batch.harvested', $3::jsonb, $4, 'PENDING')`,
      [tA, harvestSourceId, JSON.stringify(harvestPayload), sha256Hex(JSON.stringify(harvestPayload))]
    );
    await runCarbonOutboxCycle(pool);
    const peRes = await pool.query(
      `SELECT id FROM carbon_process_events WHERE tenant_id = $1 AND activity_id = $2`,
      [tA, harvestSourceId]
    );
    assert.equal(peRes.rowCount, 1, 'Worker must insert carbon_process_events for batch.harvested');

    // Worker: unconfigured external integration job moves cleanly to DLQ (PROVIDER_NOT_CONFIGURED)
    const jobId = randomUUID();
    const jobPayload = { ref: `sync-${suf}` };
    await pool.query(
      `INSERT INTO carbon_integration_jobs
         (tenant_id, id, provider, event_key, job_type, payload, payload_hash, state, attempts, max_attempts)
       VALUES ($1, $2, 'SRUK_OFFICIAL', $3, 'SYNC_ISSUANCE', $4::jsonb, $5, 'PENDING', 0, 1)`,
      [tA, jobId, `ev-${suf}`, JSON.stringify(jobPayload), sha256Hex(JSON.stringify(jobPayload))]
    );
    const jobCycle = await runCarbonIntegrationJobsCycle(pool);
    assert.ok(jobCycle.dlq >= 1);
    const jobRow = await pool.query<{ state: string; error_code: string }>(
      `SELECT state, error_code FROM carbon_integration_jobs WHERE tenant_id = $1 AND id = $2`,
      [tA, jobId]
    );
    assert.equal(jobRow.rows[0].state, 'DLQ');
    assert.equal(jobRow.rows[0].error_code, 'PROVIDER_NOT_CONFIGURED');

    // === v2.0 END-TO-END POSTGRESQL VERIFICATIONS ===
    // C16: Multi-ticket Circular batch (600 + 400 = 1000 kg)
    const wMulti1 = await call('/tps/weighing', 'POST', { vehiclePlate: 'T 1001 MT', collectorName: 'Siti', routeZone: 'Z1', wasteType: 'ORGANIC', grossKg: 700, tareKg: 100, facilityId: facId, externalTicketRef: `TK1-${suf}` }, tokA1, randomUUID());
    const wMulti2 = await call('/tps/weighing', 'POST', { vehiclePlate: 'T 1002 MT', collectorName: 'Joko', routeZone: 'Z2', wasteType: 'ORGANIC', grossKg: 500, tareKg: 100, facilityId: facId, externalTicketRef: `TK2-${suf}` }, tokA1, randomUUID());
    assert.equal(wMulti1.status, 201, JSON.stringify(wMulti1));
    assert.equal(wMulti2.status, 201, JSON.stringify(wMulti2));
    const w1Id = String((wMulti1.body.record as { id: string }).id);
    const w2Id = String((wMulti2.body.record as { id: string }).id);
    const multiBatch = await call('/tps/batches', 'POST', {
      method: 'COMPOST_AEROBIC',
      notes: 'Multi-ticket 600+400=1000',
      sourceInputs: [{ weighingId: w1Id, inputKg: 600 }, { weighingId: w2Id, inputKg: 400 }],
    }, tokA1, randomUUID());
    assert.equal(multiBatch.status, 201, JSON.stringify(multiBatch));
    assert.equal((multiBatch.body.batch as { inputKg: number }).inputKg, 1000);
    await runCarbonOutboxCycle(pool);

    // C17-C18: Waste Digital Passport + QR token + CUSTOMER sanitize + revoke
    const passRes = await call('/carbon/passports', 'POST', {
      facilityId: facId,
      objectKind: 'BATCH',
      objectRef: String((multiBatch.body.batch as { id: string }).id),
      initialQuantityGram: '1000000',
      summary: { wasteType: 'ORGANIC', netGram: '1000000', headName: 'SHOULD_NOT_LEAK_CITIZEN', internalPriceRp: 999999 },
    }, tokA1, randomUUID());
    assert.equal(passRes.status, 201, JSON.stringify(passRes));
    const passId = String(passRes.body.id);
    const tokQr = await call(`/carbon/passports/${passId}/tokens`, 'POST', { scope: 'CUSTOMER', expiresAt: new Date(Date.now() + 86400_000).toISOString() }, tokA1, randomUUID());
    assert.equal(tokQr.status, 201, JSON.stringify(tokQr));
    const rawQr = String(tokQr.body.token);
    const resolvedQr = await call('/carbon/passports/resolve', 'POST', { token: rawQr }, tokBuyer, randomUUID());
    assert.equal(resolvedQr.status, 200, JSON.stringify(resolvedQr));
    const resSum = (resolvedQr.body.passport as { summary: Record<string, unknown> }).summary;
    assert.equal(resSum.headName, undefined, 'CUSTOMER passport scope must strip PII');
    assert.equal(resSum.internalPriceRp, undefined, 'CUSTOMER passport scope must strip internal price');
    assert.equal((await call(`/carbon/passport-tokens/${String(tokQr.body.id)}/revoke`, 'POST', { reason: 'Rotated' }, tokA2, randomUUID())).status, 200);
    assert.equal((await call('/carbon/passports/resolve', 'POST', { token: rawQr }, tokBuyer, randomUUID())).status, 403);

    // C19-C20: Corporate waste service (Customer A 600kg vs B 400kg isolation, Rp 150.000 billing, non-duplicate v2, dispute blocks payment)
    const lotResA = (await call('/carbon/sources', 'GET', undefined, tokA1)).body.sources as Array<{ id: string; sourceId: string; quantityGram: string }>;
    const shareLot = lotResA.find((s) => s.sourceId === w1Id);
    assert.ok(shareLot, 'Multi-ticket source lot w1 must exist');
    const corpA = await call('/carbon/service-accounts', 'POST', { code: `CA-${suf}`, name: 'PT A' }, tokA1, randomUUID());
    const corpB = await call('/carbon/service-accounts', 'POST', { code: `CB-${suf}`, name: 'PT B' }, tokA1, randomUUID());
    assert.equal(corpA.status, 201);
    assert.equal(corpB.status, 201);
    const corpAId = String(corpA.body.id);
    const corpBId = String(corpB.body.id);
    assert.equal((await call(`/carbon/service-accounts/${corpAId}/members`, 'POST', { actorId: 'buyerA', memberRole: 'VIEWER' }, tokA1, randomUUID())).status, 201);
    assert.equal((await call('/carbon/grants', 'POST', { actorId: 'buyerA', capability: 'SERVICE_VIEWER' }, tokA1, randomUUID())).status, 201);
    const ctA = await call(`/carbon/service-accounts/${corpAId}/contracts`, 'POST', { contractCode: `CTA-${suf}`, rateBasis: 'PER_KG_RECEIVED', unitRateRp: 250, validFrom: '2026-01-01' }, tokA1, randomUUID());
    assert.equal(ctA.status, 201);
    const ctAId = String(ctA.body.id);
    assert.equal((await call(`/carbon/service-contracts/${ctAId}/approve`, 'POST', {}, tokA2, randomUUID())).status, 200);
    // Split 600kg lot share (total 600,000 g @ Rp 250/kg = Rp 150,000)
    assert.equal((await call(`/carbon/sources/${shareLot.id}/shares`, 'POST', { serviceAccountId: corpAId, quantityGram: 600000 }, tokA1, randomUUID())).status, 201);
    const repDate = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    const srvRep1 = await call(`/carbon/service-contracts/${ctAId}/reports`, 'POST', { periodStart: repDate, periodEnd: repDate }, tokA1, randomUUID());
    assert.equal(srvRep1.status, 201, JSON.stringify(srvRep1));
    assert.equal((srvRep1.body.report as { subtotalRp: string }).subtotalRp, '150000');
    assert.equal((srvRep1.body.report as { disclosureLabel: string }).disclosureLabel, 'Laporan layanan pengolahan sampah');
    const srvRepId = String((srvRep1.body.report as { id: string }).id);
    const srvLineId = String((srvRep1.body.lines as Array<{ id: string }>)[0].id);
    // Re-running v2 report does NOT double bill the same lot
    const srvRep2 = await call(`/carbon/service-contracts/${ctAId}/reports`, 'POST', { periodStart: repDate, periodEnd: repDate }, tokA1, randomUUID());
    assert.equal(srvRep2.status, 201);
    assert.equal((srvRep2.body.report as { subtotalRp: string }).subtotalRp, '0');
    // Customer B report isolation: buyerA (member of A only) gets 403 on B's report
    const ctB = await call(`/carbon/service-accounts/${corpBId}/contracts`, 'POST', { contractCode: `CTB-${suf}`, rateBasis: 'FIXED_FEE', unitRateRp: 100000, validFrom: '2026-01-01' }, tokA1, randomUUID());
    assert.equal((await call(`/carbon/service-contracts/${String(ctB.body.id)}/approve`, 'POST', {}, tokA2, randomUUID())).status, 200);
    const srvRepB = await call(`/carbon/service-contracts/${String(ctB.body.id)}/reports`, 'POST', { periodStart: repDate, periodEnd: repDate }, tokA1, randomUUID());
    assert.equal(srvRepB.status, 201);
    assert.equal((await call(`/carbon/service-reports/${String((srvRepB.body.report as { id: string }).id)}`, 'GET', undefined, tokBuyer)).status, 403);
    // Customer A accepts -> publishes -> disputes line -> payment blocked (409)
    assert.equal((await call(`/carbon/service-reports/${srvRepId}/publish`, 'POST', {}, tokA2, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/service-reports/${srvRepId}/responses`, 'POST', { action: 'DISPUTE', lineId: srvLineId, reason: 'Selisih timbangan' }, tokBuyer, randomUUID())).status, 201);
    assert.equal((await call(`/carbon/service-reports/${srvRepId}/payments`, 'POST', { referenceNo: `SPAY-${suf}`, amountRp: 150000, paidDate: repDate }, tokA2, randomUUID())).status, 409);

    // C21 & C31: Readiness run + task deduplication (running twice creates no duplicate active task)
    const rr1 = await call(`/carbon/projects/${projId}/readiness-runs`, 'POST', {}, tokA1, randomUUID());
    assert.equal(rr1.status, 201, JSON.stringify(rr1));
    const rr2 = await call(`/carbon/projects/${projId}/readiness-runs`, 'POST', {}, tokA1, randomUUID());
    assert.equal(rr2.status, 201);
    assert.equal(rr2.body.tasksCreated, 0, 'Duplicate active readiness tasks must not be created');

    // C26-C28: Portfolio invite -> accept -> consent -> publish -> summary -> revoke
    const invRes = await call('/carbon/portfolio-invites', 'POST', { portfolioCode: `PF-${suf}`, memberTenantId: tA, allowedColumns: ['uniqueWasteGram', 'totalCostRp'], validFrom: '2026-01-01' }, tokA1, randomUUID());
    assert.equal(invRes.status, 201);
    const invId = String(invRes.body.id);
    assert.equal((await call(`/carbon/portfolio-invites/${invId}/decide`, 'POST', { decision: 'ACCEPTED' }, tokA2, randomUUID())).status, 200);
    const pfConsent = await call('/carbon/share-consents', 'POST', { scopeKind: 'PORTFOLIO', recipientRef: `PF-${suf}`, purpose: 'Agregasi portofolio', allowedFields: ['uniqueWasteGram', 'totalCostRp'] }, tokA1, randomUUID());
    assert.equal(pfConsent.status, 201);
    const pubRes = await call('/carbon/portfolio-publications', 'POST', { portfolioCode: `PF-${suf}`, consentId: pfConsent.body.id, periodStart: '2026-01-01', periodEnd: '2026-12-31', uniqueWasteGram: '1000000', metrics: { totalCostRp: '500000' } }, tokA1, randomUUID());
    assert.equal(pubRes.status, 201, JSON.stringify(pubRes));
    const pfSum1 = await call(`/carbon/portfolio-summary?portfolioCode=PF-${suf}`, 'GET', undefined, tokA1);
    assert.equal(pfSum1.status, 200);
    assert.equal(pfSum1.body.publicationCount, 1);
    assert.equal((await call(`/carbon/portfolio-invites/${invId}/decide`, 'POST', { decision: 'REVOKED' }, tokA2, randomUUID())).status, 200);
    const pfSum2 = await call(`/carbon/portfolio-summary?portfolioCode=PF-${suf}`, 'GET', undefined, tokA1);
    assert.equal(pfSum2.body.publicationCount, 0);
    assert.equal(pfSum2.body.simulatedCostPerTonRp, null);

    // C29-C30: Sponsored rewards budget (1000 - 10 = 990) with 20x replay idempotency on single Circular ledger
    const hhRes = await call('/households', 'POST', { headName: 'Warga Sponsor', phone: '081234567899', address: 'Jl. Uji', rt: '01', rw: '01', village: 'Desa Uji', zone: 'Z1', type: 'HOUSEHOLD', subscriptionPlan: 'RESIDENTIAL', membersCount: 3, lat: -6.3, lng: 107.3 }, tokA1, randomUUID());
    assert.equal(hhRes.status, 201, JSON.stringify(hhRes));
    const hhId = String((hhRes.body.household as { id: string }).id);
    const progRes = await call('/carbon/reward-programs', 'POST', { code: `SP-${suf}`, name: 'Bonus Kompos', sponsorName: 'Mitra Hijau', maxPoints: 1000, bonusPointsPerActivity: 10, validFrom: '2026-01-01' }, tokA1, randomUUID());
    assert.equal(progRes.status, 201, JSON.stringify(progRes));
    const progId = String(progRes.body.id);
    assert.equal((await call(`/carbon/reward-programs/${progId}/approve`, 'POST', {}, tokA2, randomUUID())).status, 200);
    const spRace = await Promise.all(
      Array.from({ length: 20 }, () => call(`/carbon/reward-programs/${progId}/award`, 'POST', { sourceActivityId: `act-${suf}`, householdId: hhId }, tokA1, randomUUID()))
    );
    assert.ok(spRace.every((r) => r.status === 200 || r.status === 201), JSON.stringify(spRace.map((x) => x.status)));
    const spSum = await call(`/carbon/reward-programs/${progId}/summary`, 'GET', undefined, tokA1);
    assert.equal(spSum.status, 200);
    assert.equal(spSum.body.usedPoints, 10);
    assert.equal(spSum.body.remainingPoints, 990);

    // C32-C33: Green financing consent -> case -> packet -> unconfigured DESADANA returns PROVIDER_NOT_CONFIGURED; revoked consent blocks (409)
    const finConsent = await call('/carbon/share-consents', 'POST', { scopeKind: 'FINANCING', recipientRef: 'DESADANA', purpose: 'Pengajuan alat kompos' }, tokA1, randomUUID());
    assert.equal(finConsent.status, 201);
    const finCase = await call('/carbon/financing-cases', 'POST', { facilityId: facId, title: 'Mesin Pencacah', purpose: 'Meningkatkan kapasitas organik', assetKind: 'SHREDDER', requestedAmountRp: 25000000, partnerCode: 'DESADANA', periodStart: '2026-01-01', periodEnd: '2026-12-31' }, tokA1, randomUUID());
    assert.equal(finCase.status, 201);
    const finPkt = await call(`/carbon/financing-cases/${String(finCase.body.id)}/packets`, 'POST', { consentId: finConsent.body.id }, tokA1, randomUUID());
    assert.equal(finPkt.status, 201);
    const finPktId = String(finPkt.body.id);
    assert.equal((await call(`/carbon/financing-packets/${finPktId}/approve`, 'POST', {}, tokA2, randomUUID())).status, 200);
    const finDeliv = await call(`/carbon/financing-packets/${finPktId}/deliveries`, 'POST', { messageRef: `MSG-${suf}` }, tokA2, randomUUID());
    assert.equal(finDeliv.status, 202, JSON.stringify(finDeliv));
    assert.equal(finDeliv.body.status, 'PROVIDER_NOT_CONFIGURED');
    assert.equal((await call(`/carbon/share-consents/${String(finConsent.body.id)}/revoke`, 'POST', { reason: 'Dibatalkan' }, tokA2, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/financing-packets/${finPktId}/deliveries`, 'POST', { messageRef: `MSG2-${suf}` }, tokA2, randomUUID())).status, 409);

    // Deterministic /ai/assist returns structured anomalies
    const aiResp = await call('/carbon/ai/assist', 'POST', { prompt: 'Periksa anomali proyek', projectId: projId }, tokA1, randomUUID());
    assert.equal(aiResp.status, 200, JSON.stringify(aiResp));
    assert.equal(aiResp.body.deterministicChecks, true);
    assert.ok(Array.isArray(aiResp.body.anomalies));

    // v2.0 C16 (quantityGram): Multi-ticket batch accepts exact gram strings
    const wG1 = await call('/tps/weighing', 'POST', { vehiclePlate: 'T 2001 GR', collectorName: 'Budi', routeZone: 'Z1', wasteType: 'ORGANIC', grossKg: 350, tareKg: 50, facilityId: facId, externalTicketRef: `TKG1-${suf}` }, tokA1, randomUUID());
    const wG2 = await call('/tps/weighing', 'POST', { vehiclePlate: 'T 2002 GR', collectorName: 'Ani', routeZone: 'Z2', wasteType: 'ORGANIC', grossKg: 250, tareKg: 50, facilityId: facId, externalTicketRef: `TKG2-${suf}` }, tokA1, randomUUID());
    assert.equal(wG1.status, 201, JSON.stringify(wG1));
    assert.equal(wG2.status, 201, JSON.stringify(wG2));
    const gBatch = await call('/tps/batches', 'POST', {
      method: 'COMPOST_AEROBIC',
      notes: 'Multi-ticket exact quantityGram 300000+200000=500kg',
      sourceInputs: [
        { weighingId: String((wG1.body.record as { id: string }).id), quantityGram: '300000' },
        { weighingId: String((wG2.body.record as { id: string }).id), quantityGram: '200000' },
      ],
    }, tokA1, randomUUID());
    assert.equal(gBatch.status, 201, JSON.stringify(gBatch));
    assert.equal((gBatch.body.batch as { inputKg: number }).inputKg, 500);

    // v2.0 C03: WAITING_MAPPING parking -> mapping approval auto-requeue -> idempotent single lot
    const waitSrcId = `w-wait-${suf}`;
    const waitTpsId = `tps-wait-${suf}`;
    const waitPayload = { tpsId: waitTpsId, wasteType: 'ORGANIC', netKg: 100, weighedAt: '2026-12-10T04:00:00Z' };
    await pool.query(
      `INSERT INTO carbon_operational_outbox
         (tenant_id, source_type, source_id, revision, event_type, payload, payload_hash, status)
       VALUES ($1, 'WEIGHING', $2, 1, 'weighing.created', $3::jsonb, $4, 'PENDING')`,
      [tA, waitSrcId, JSON.stringify(waitPayload), sha256Hex(JSON.stringify(waitPayload))]
    );
    await runCarbonOutboxCycle(pool);
    const waitRow = await pool.query<{ status: string; attempts: number }>(
      `SELECT status, attempts FROM carbon_operational_outbox WHERE tenant_id = $1 AND source_id = $2`,
      [tA, waitSrcId]
    );
    assert.equal(waitRow.rows[0].status, 'WAITING_MAPPING');
    assert.equal(waitRow.rows[0].attempts, 0, 'WAITING_MAPPING must not burn retries');
    const propMap = await call(`/carbon/facilities/${facId}/mappings`, 'POST', { sourceKind: 'TPS_LEGACY', legacyId: waitTpsId, notes: 'Pilot map' }, tokA1, randomUUID());
    assert.equal(propMap.status, 201, JSON.stringify(propMap));
    const appMap = await call(`/carbon/facilities/mappings/${String(propMap.body.id)}/approve`, 'POST', { decision: 'ACTIVE', reason: 'Verified site' }, tokA2, randomUUID());
    assert.equal(appMap.status, 200, JSON.stringify(appMap));
    assert.ok(Number(appMap.body.requeuedCount ?? 0) >= 1, 'Approving mapping must auto-requeue WAITING_MAPPING events');
    await runCarbonOutboxCycle(pool);
    await runCarbonOutboxCycle(pool);
    const waitLotRes = await pool.query<{ id: string }>(
      `SELECT id FROM carbon_source_lots WHERE tenant_id = $1 AND source_kind = 'WEIGHING' AND source_id = $2`,
      [tA, waitSrcId]
    );
    assert.equal(waitLotRes.rowCount, 1, 'Double worker run must produce strictly 1 source lot');
    const revBaseLotId = waitLotRes.rows[0].id;

    // v2.0 C06: Daily monitoring obligations 1/10 = 10% blocks freeze
    const pvDaily = await call(`/carbon/projects/${projId}/versions`, 'POST', { methodologyVersionId: mvId, dramSummary: 'DRAM daily obligation test' }, tokA1, randomUUID());
    assert.equal(pvDaily.status, 201);
    const pvDailyId = String(pvDaily.body.id);
    const mpDaily = await call(`/carbon/projects/${projId}/monitoring-plans`, 'POST', {
      projectVersionId: pvDailyId,
      parameterCode: 'TEMP_PILE',
      unit: 'degC',
      samplingFrequency: 'DAILY',
      measurementKind: 'SENSOR',
      mandatory: true,
      calibrationRequired: false,
    }, tokA1, randomUUID());
    assert.equal(mpDaily.status, 201);
    const perDaily = await call(`/carbon/projects/${projId}/periods`, 'POST', {
      projectVersionId: pvDailyId,
      periodStart: '2026-11-01',
      periodEnd: '2026-11-10',
    }, tokA1, randomUUID());
    assert.equal(perDaily.status, 201);
    const perDailyId = String(perDaily.body.id);
    const obsDay1 = await call(`/carbon/periods/${perDailyId}/observations`, 'POST', {
      facilityId: facId,
      parameterCode: 'TEMP_PILE',
      observedAt: '2026-11-01T05:00:00Z',
      value: '55.000',
      unit: 'degC',
      measurementKind: 'SENSOR',
      evidenceIds: [evId],
    }, tokA1, randomUUID());
    assert.equal(obsDay1.status, 201, JSON.stringify(obsDay1));
    assert.equal((await call(`/carbon/observations/${String(obsDay1.body.id)}/reviews`, 'POST', { decision: 'APPROVED', notes: 'ok' }, tokA2, randomUUID())).status, 200);
    const qaDaily = await call(`/carbon/periods/${perDailyId}/qa`, 'POST', {}, tokA1, randomUUID());
    assert.equal(qaDaily.status, 200, JSON.stringify(qaDaily));
    assert.equal(qaDaily.body.obligationsDue, 10);
    assert.equal(qaDaily.body.obligationsFulfilled, 1);
    assert.equal(qaDaily.body.coverageRatio, '0.100000');
    assert.equal(qaDaily.body.canFreeze, false);

    // v2.0 C07: Return QA_REVIEW -> OPEN preserves QA history; reopen-request maker-checker marks snapshot SUPERSEDED
    const retRes = await call(`/carbon/periods/${perDailyId}/return`, 'POST', { expectedVersion: 2, reason: 'Incomplete daily temp logs' }, tokA2, randomUUID());
    assert.equal(retRes.status, 200, JSON.stringify(retRes));
    assert.equal(retRes.body.status, 'OPEN');
    const qaHist = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM carbon_qa_runs WHERE tenant_id = $1 AND period_id = $2`,
      [tA, perDailyId]
    );
    assert.ok(Number(qaHist.rows[0].cnt) >= 1, 'Returning period must preserve prior QA run history');

    const reopenSrcId = `w-reopen-${suf}`;
    const reopenPayload = { facilityId: facId, wasteType: 'ORGANIC', netKg: 100, weighedAt: '2026-09-01T04:00:00Z' };
    await pool.query(
      `INSERT INTO carbon_operational_outbox
         (tenant_id, source_type, source_id, revision, event_type, payload, payload_hash, status)
       VALUES ($1, 'WEIGHING', $2, 1, 'weighing.created', $3::jsonb, $4, 'PENDING')`,
      [tA, reopenSrcId, JSON.stringify(reopenPayload), sha256Hex(JSON.stringify(reopenPayload))]
    );
    await runCarbonOutboxCycle(pool);
    const reopenLotId = (await pool.query<{ id: string }>(
      `SELECT id FROM carbon_source_lots WHERE tenant_id = $1 AND source_kind = 'WEIGHING' AND source_id = $2`,
      [tA, reopenSrcId]
    )).rows[0].id;
    const perReopen = await call(`/carbon/projects/${projId}/periods`, 'POST', {
      projectVersionId: pvId,
      periodStart: '2026-09-01',
      periodEnd: '2026-09-01',
    }, tokA1, randomUUID());
    assert.equal(perReopen.status, 201);
    const perReopenId = String(perReopen.body.id);
    const obsRe = await call(`/carbon/periods/${perReopenId}/observations`, 'POST', {
      sourceLotId: reopenLotId,
      facilityId: facId,
      parameterCode: 'ORGANIC_INPUT',
      observedAt: '2026-09-01T05:00:00Z',
      value: '100.000',
      unit: 'kg',
      measurementKind: 'SCALE',
      evidenceIds: [evId],
    }, tokA1, randomUUID());
    assert.equal(obsRe.status, 201);
    assert.equal((await call(`/carbon/observations/${String(obsRe.body.id)}/reviews`, 'POST', { decision: 'APPROVED', notes: 'ok' }, tokA2, randomUUID())).status, 200);
    assert.equal((await call(`/carbon/periods/${perReopenId}/qa`, 'POST', {}, tokA1, randomUUID())).status, 200);
    const frozRe = await call(`/carbon/periods/${perReopenId}/freeze`, 'POST', { expectedVersion: 2, reason: 'Initial freeze' }, tokA2, randomUUID());
    assert.equal(frozRe.status, 200, JSON.stringify(frozRe));
    const reopenReq = await call(`/carbon/periods/${perReopenId}/reopen-requests`, 'POST', { reason: 'Late scale audit', impactSummary: 'Need revision' }, tokA1, randomUUID());
    assert.equal(reopenReq.status, 201, JSON.stringify(reopenReq));
    const reopenReqId = String(reopenReq.body.id);
    assert.equal((await call(`/carbon/reopen-requests/${reopenReqId}/decide`, 'POST', { decision: 'APPROVED', decisionNotes: 'self' }, tokA1, randomUUID())).status, 403);
    assert.equal((await call(`/carbon/reopen-requests/${reopenReqId}/decide`, 'POST', { decision: 'APPROVED', decisionNotes: 'Approved by reviewer' }, tokA2, randomUUID())).status, 200);
    const snapAfterReopen = await pool.query<{ status: string }>(
      `SELECT status FROM carbon_period_snapshots WHERE tenant_id = $1 AND id = $2`,
      [tA, String(frozRe.body.snapshotId)]
    );
    assert.equal(snapAfterReopen.rows[0].status, 'SUPERSEDED');

    // v2.0 C04: link-origin blocks secondary allocation & downward revision 100kg->99kg sets conflict_gram=1000
    const secSrcId = `w-sec-${suf}`;
    const secPayload = { facilityId: facId, wasteType: 'ORGANIC', netKg: 50, weighedAt: '2026-12-10T05:00:00Z' };
    await pool.query(
      `INSERT INTO carbon_operational_outbox
         (tenant_id, source_type, source_id, revision, event_type, payload, payload_hash, status)
       VALUES ($1, 'WEIGHING', $2, 1, 'weighing.created', $3::jsonb, $4, 'PENDING')`,
      [tA, secSrcId, JSON.stringify(secPayload), sha256Hex(JSON.stringify(secPayload))]
    );
    await runCarbonOutboxCycle(pool);
    const secLotId = (await pool.query<{ id: string }>(
      `SELECT id FROM carbon_source_lots WHERE tenant_id = $1 AND source_kind = 'WEIGHING' AND source_id = $2`,
      [tA, secSrcId]
    )).rows[0].id;
    const linkRes = await call(`/carbon/sources/${secLotId}/link-origin`, 'POST', { parentLotId: revBaseLotId, evidenceId: evId, reason: 'Duplicate delivery ticket' }, tokA2, randomUUID());
    assert.equal(linkRes.status, 200, JSON.stringify(linkRes));
    const secAlloc = await call(`/carbon/sources/${secLotId}/allocations`, 'POST', { destinationActivityId: `act-sec-${suf}`, destinationKind: 'COMPOST_BATCH', quantityGram: 1000 }, tokA1, randomUUID());
    assert.equal(secAlloc.status, 409, JSON.stringify(secAlloc));
    assert.equal(secAlloc.body.code, 'SECONDARY_SOURCE_LOT');

    const fullAlloc = await call(`/carbon/sources/${revBaseLotId}/allocations`, 'POST', { destinationActivityId: `act-100-${suf}`, destinationKind: 'COMPOST_BATCH', quantityGram: 100000 }, tokA1, randomUUID());
    assert.equal(fullAlloc.status, 201, JSON.stringify(fullAlloc));
    const rev2Payload = { facilityId: facId, wasteType: 'ORGANIC', netKg: 99, weighedAt: '2026-12-10T04:00:00Z' };
    await pool.query(
      `INSERT INTO carbon_operational_outbox
         (tenant_id, source_type, source_id, revision, event_type, payload, payload_hash, status)
       VALUES ($1, 'WEIGHING', $2, 2, 'weighing.updated', $3::jsonb, $4, 'PENDING')`,
      [tA, waitSrcId, JSON.stringify(rev2Payload), sha256Hex(JSON.stringify(rev2Payload))]
    );
    await runCarbonOutboxCycle(pool);
    const originRow = await pool.query<{ conflict_gram: string; reconciliation_status: string }>(
      `SELECT o.conflict_gram::text, o.reconciliation_status
       FROM carbon_lot_origins o
       JOIN carbon_source_lots l ON (l.tenant_id, l.physical_lot_key) = (o.tenant_id, o.physical_lot_key)
       WHERE l.tenant_id = $1 AND l.id = $2`,
      [tA, revBaseLotId]
    );
    assert.equal(originRow.rows[0].conflict_gram, '1000');
    assert.equal(originRow.rows[0].reconciliation_status, 'CONFLICT_OVERALLOCATED');
    const rev2LotId = (await pool.query<{ id: string }>(
      `SELECT id FROM carbon_source_lots WHERE tenant_id = $1 AND source_kind = 'WEIGHING' AND source_id = $2 AND revision = 2`,
      [tA, waitSrcId]
    )).rows[0].id;
    const conflictAlloc = await call(`/carbon/sources/${rev2LotId}/allocations`, 'POST', { destinationActivityId: `act-bad-${suf}`, destinationKind: 'COMPOST_BATCH', quantityGram: 1000 }, tokA1, randomUUID());
    assert.equal(conflictAlloc.status, 409, JSON.stringify(conflictAlloc));
    assert.equal(conflictAlloc.body.code, 'LOT_REVISION_CONFLICT');

    // v2.0 C18: Outcome receipt remaining capacity (320 kg -> 200 kg ok -> 121 kg rejected -> 120 kg ok + review)
    const outActId = `batch-out-${suf}`;
    const outPayload = { facilityId: facId, method: 'COMPOST_AEROBIC', inputKg: 500, outputKg: 320, residueKg: 20, actualHarvestedAt: '2026-12-21T05:00:00Z' };
    await pool.query(
      `INSERT INTO carbon_operational_outbox
         (tenant_id, source_type, source_id, revision, event_type, payload, payload_hash, status)
       VALUES ($1, 'BATCH_OUTPUT', $2, 1, 'batch.harvested', $3::jsonb, $4, 'PENDING')`,
      [tA, outActId, JSON.stringify(outPayload), sha256Hex(JSON.stringify(outPayload))]
    );
    await runCarbonOutboxCycle(pool);
    const rc1 = await call('/carbon/outcome-receipts', 'POST', {
      activityId: outActId,
      receiverId: 'RCV-1',
      receiverName: 'Tani Makmur',
      receiptNo: `RCP1-${suf}`,
      endTreatment: 'COMPOST_SALE',
      receivedGram: 200000,
      receivedAt: '2026-12-22T05:00:00Z',
    }, tokA1, randomUUID());
    assert.equal(rc1.status, 201, JSON.stringify(rc1));
    const rcOver = await call('/carbon/outcome-receipts', 'POST', {
      activityId: outActId,
      receiverId: 'RCV-2',
      receiverName: 'Tani Over',
      receiptNo: `RCP2-${suf}`,
      endTreatment: 'COMPOST_SALE',
      receivedGram: 121000,
      receivedAt: '2026-12-22T06:00:00Z',
    }, tokA1, randomUUID());
    assert.equal(rcOver.status, 409, JSON.stringify(rcOver));
    assert.equal(rcOver.body.code, 'DELIVERY_EXCEEDS_OUTPUT');
    const rc2 = await call('/carbon/outcome-receipts', 'POST', {
      activityId: outActId,
      receiverId: 'RCV-2',
      receiverName: 'Tani Pas',
      receiptNo: `RCP3-${suf}`,
      endTreatment: 'COMPOST_SALE',
      receivedGram: 120000,
      receivedAt: '2026-12-22T07:00:00Z',
    }, tokA1, randomUUID());
    assert.equal(rc2.status, 201, JSON.stringify(rc2));
    assert.equal((await call(`/carbon/outcome-receipts/${String(rc1.body.id)}/reviews`, 'POST', { decision: 'APPROVED', notes: 'self' }, tokA1, randomUUID())).status, 403);
    assert.equal((await call(`/carbon/outcome-receipts/${String(rc1.body.id)}/reviews`, 'POST', { decision: 'APPROVED', notes: 'Verified receipt' }, tokA2, randomUUID())).status, 200);

    // v2.0 C30/C34: Reward redemption concurrency (last stock), double-cancel guard, partner reward exchange + reconcile
    const catRes = await call('/rewards/catalog', 'POST', {
      name: `Bibit Uji ${suf}`,
      category: 'SEED',
      pointsRequired: 5,
      stock: 1,
      description: 'Hadiah uji stok tunggal',
      imageUrl: 'https://example.invalid/seed.png',
    }, tokA1, randomUUID());
    assert.equal(catRes.status, 201, JSON.stringify(catRes));
    const rwId = String((catRes.body.reward as { id: string }).id);
    const redRace = await Promise.all([
      call('/rewards/redemptions', 'POST', { householdId: hhId, rewardId: rwId }, tokA1, randomUUID()),
      call('/rewards/redemptions', 'POST', { householdId: hhId, rewardId: rwId }, tokA1, randomUUID()),
    ]);
    assert.equal(redRace.filter((r) => r.status === 201).length, 1, JSON.stringify(redRace));
    assert.equal(redRace.filter((r) => r.status !== 201).length, 1, JSON.stringify(redRace));
    const redId = String((redRace.find((r) => r.status === 201)!.body.redemption as { id: string }).id);
    const can1 = await call(`/rewards/redemptions/${redId}/cancel`, 'POST', { reason: 'Batal uji' }, tokA1, randomUUID());
    assert.equal(can1.status, 200, JSON.stringify(can1));
    const can2 = await call(`/rewards/redemptions/${redId}/cancel`, 'POST', { reason: 'Batal ganda' }, tokA1, randomUUID());
    assert.ok(can2.status === 400 || can2.status === 409, JSON.stringify(can2));
    const exRes = await call('/carbon/reward-exchanges', 'POST', {
      redemptionId: redId,
      partnerCode: 'DESADANA',
      externalRef: `EX-${suf}`,
      householdId: hhId,
      pointsSpent: 5,
    }, tokA1, randomUUID());
    assert.equal(exRes.status, 201, JSON.stringify(exRes));
    assert.equal(exRes.body.status, 'UNCERTAIN');
    assert.equal(exRes.body.errorCode, 'PROVIDER_NOT_CONFIGURED');
    const exRec = await call(`/carbon/reward-exchanges/${String(exRes.body.id)}/reconcile`, 'POST', { status: 'CANCELLED', errorCode: 'MANUAL_CANCEL' }, tokA2, randomUUID());
    assert.equal(exRec.status, 200, JSON.stringify(exRec));

    // v2.0 C01: Feature flag independence (MRV/MARKET OFF while PASSPORT/CORPORATE ON)
    const savedMrv = process.env.SOCIET_CARBON_MRV_ENABLED;
    const savedMkt = process.env.SOCIET_CARBON_MARKET_ENABLED;
    try {
      process.env.SOCIET_CARBON_MRV_ENABLED = 'false';
      process.env.SOCIET_CARBON_MARKET_ENABLED = 'false';
      assert.equal((await call('/carbon/passports', 'GET', undefined, tokA1)).status, 200);
      assert.equal((await call('/carbon/service-accounts', 'GET', undefined, tokA1)).status, 200);
      assert.equal((await call(`/carbon/periods/${perDailyId}/qa`, 'POST', {}, tokA1, randomUUID())).status, 503);
      assert.equal((await call('/carbon/listings', 'POST', { unitLotId, qty: '1.000000000', channel: 'TEST-ONLY', evidenceId: evId }, tokA1, randomUUID())).status, 503);
    } finally {
      process.env.SOCIET_CARBON_MRV_ENABLED = savedMrv;
      process.env.SOCIET_CARBON_MARKET_ENABLED = savedMkt;
    }

    // v2.0 C15: Re-running migrateCarbonStore twice changes no balances or schema state
    const migClient = await pool.connect();
    try {
      const m1 = await migrateCarbonStore(migClient);
      const m2 = await migrateCarbonStore(migClient);
      assert.equal(m1.applied.length, 0);
      assert.equal(m2.applied.length, 0);
    } finally {
      migClient.release();
    }

    // Append-only trigger blocks DELETE on carbon_audit_events and carbon_unit_events
    await assert.rejects(() => pool.query(`DELETE FROM carbon_audit_events WHERE tenant_id = $1`, [tA]));
    await assert.rejects(() => pool.query(`DELETE FROM carbon_unit_events WHERE tenant_id = $1`, [tA]));

    console.log('Carbon PostgreSQL v2.0 tests passed: T02, T09–T19, T21, C01, C03–C04, C06–C07, C09–C12, C15–C34, scoping, maker-checker, IoT telemetry, multi-ticket batch (inputKg & quantityGram), WAITING_MAPPING, link-origin & revision conflict, obligations 1/10, return/reopen, serial overlap, partial listing fill/release, outcome receipts, passport, corporate isolation, readiness/tasks, portfolio, sponsor 20x replay, reward concurrency & exchange, financing PROVIDER_NOT_CONFIGURED, migration idempotency, append-only triggers');
  } finally {
    server.close();
    fs.rmSync(tmpEvDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Carbon PG test failed:', err);
  process.exit(1);
});
