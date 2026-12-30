import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { tryReplayCarbonIdempotency } from '../db/carbonTransaction.ts';
import { appendCarbonAudit } from '../db/carbonRepository.ts';
import { canonicalJson, sha256Hex } from '../domain/decimal.ts';
import { validateObservation } from '../domain/monitoring.ts';
import { calculateEmissions } from '../domain/calculation.ts';
import type { CalcActivityLineInput, CalcFactorEntry } from '../domain/calculation.ts';
import { assertExpectedVersion, assertMakerChecker, assertPeriodTransition, assertReportTransition } from '../domain/projectState.ts';
import { assertCarbonAccess, assertIndependentVerifier } from './carbonAuth.ts';
import { requireCarbonFeature } from './carbonFeatureGuard.ts';
import {
  buildCandidateActivitiesFromSnapshot,
  freezePeriodWithSnapshot,
  runPeriodQa,
} from '../services/mrvSnapshotService.ts';
import {
  arrOf,
  assertBodySchema,
  isBool,
  isDecimalStr,
  isIsoDate,
  isIsoTimestamp,
  isNonNegInt,
  isObj,
  isPosDecimalStr,
  isRequiredText,
  isSha256,
  isShortText,
  isText,
  isUuid,
  oneOf,
} from './carbonPolicy.ts';
import { buildReportCsv, buildReportManifest, buildReportReviewHtml } from './carbonExport.ts';
import type { CarbonReportStatus } from '../types.ts';
import { carbonHandler } from './carbonHandler.ts';

export const carbonMrvRouter = Router({ caseSensitive: true, strict: true });
const mrvGuard = requireCarbonFeature('MRV');

// --- Methodologies & Factor Sets ---
carbonMrvRouter.get(
  '/methodologies',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER', 'REGISTRY_OPERATOR']);
    const methods = await client.query(
      `SELECT id, code, title, standard, project_type AS "projectType", status, created_at AS "createdAt"
       FROM carbon_methods WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [user.tenantId]
    );
    const versions = await client.query(
      `SELECT id, method_id AS "methodId", version_tag AS "versionTag", source_url AS "sourceUrl",
              file_hash AS "fileHash", accepted_scope AS "acceptedScope", ruleset_id AS "rulesetId",
              valid_from AS "validFrom", valid_to AS "validTo", status, created_by AS "createdBy", approved_by AS "approvedBy"
       FROM carbon_method_versions WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [user.tenantId]
    );
    await req.carbonCommitJson!(200, { methodologies: methods.rows, versions: versions.rows });
  })
);

carbonMrvRouter.post(
  '/methodologies',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        code: isShortText,
        title: isShortText,
        standard: isShortText,
        projectType: oneOf('COMPOST_AEROBIC', 'MAGGOT_BSF', 'BIOGAS', 'RECYCLING', 'TRANSPORT', 'BIOCHAR'),
      },
      ['code', 'title', 'standard', 'projectType']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_methods (tenant_id, id, code, title, standard, project_type, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,'CANDIDATE',$7)`,
      [user.tenantId, id, body.code, body.title, body.standard, body.projectType, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'METHOD_CREATED',
      entityType: 'Methodology',
      entityId: id,
      afterObj: body,
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, { id, status: 'CANDIDATE', ...body });
  })
);

carbonMrvRouter.post(
  '/methodologies/:id/versions',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        versionTag: isShortText,
        sourceUrl: isText,
        fileHash: isSha256,
        acceptedScope: isObj,
        acceptanceEvidenceId: isUuid,
        rulesetId: isShortText,
        validFrom: isIsoDate,
        validTo: isIsoDate,
      },
      ['versionTag', 'fileHash', 'rulesetId', 'validFrom']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_method_versions
         (tenant_id, id, method_id, version_tag, source_url, file_hash, accepted_scope, acceptance_evidence_id, ruleset_id, valid_from, valid_to, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,'DRAFT',$12)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.versionTag,
        body.sourceUrl ?? null,
        body.fileHash,
        JSON.stringify(body.acceptedScope ?? {}),
        body.acceptanceEvidenceId ?? null,
        body.rulesetId,
        body.validFrom,
        body.validTo ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, methodId: req.params.id, status: 'DRAFT', versionTag: body.versionTag });
  })
);

carbonMrvRouter.post(
  '/methodologies/versions/:id/approve',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText }, ['reason']);
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const mv = await client.query<{ id: string; method_id: string; created_by: string; status: string }>(
      `SELECT id, method_id, created_by, status FROM carbon_method_versions WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!mv.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Versi metodologi tidak ditemukan' });
      return;
    }
    assertMakerChecker(mv.rows[0].created_by, user.id, 'persetujuan metodologi');
    await client.query(
      `UPDATE carbon_method_versions SET status = 'APPROVED', approved_by = $3, approved_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await client.query(`UPDATE carbon_methods SET status = 'ACCEPTED' WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      mv.rows[0].method_id,
    ]);
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'METHOD_VERSION_APPROVED',
      entityType: 'MethodologyVersion',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'APPROVED', approvedBy: user.id });
  })
);

carbonMrvRouter.get(
  '/factor-sets',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER']);
    const sets = await client.query(
      `SELECT id, name, methodology_version_id AS "methodologyVersionId", region, gwp_basis AS "gwpBasis",
              effective_from AS "effectiveFrom", effective_to AS "effectiveTo", status, is_sandbox AS "isSandbox",
              created_by AS "createdBy", approved_by AS "approvedBy"
       FROM carbon_factor_sets WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [user.tenantId]
    );
    const factors = await client.query(
      `SELECT id, set_id AS "setId", parameter_code AS "parameterCode", value_decimal::text AS value,
              unit, provenance, reference_doc AS "referenceDoc", effective_from AS "effectiveFrom"
       FROM carbon_factors WHERE tenant_id = $1 LIMIT 500`,
      [user.tenantId]
    );
    await req.carbonCommitJson!(200, { factorSets: sets.rows, factors: factors.rows });
  })
);

carbonMrvRouter.post(
  '/factor-sets',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        name: isShortText,
        methodologyVersionId: isUuid,
        region: isShortText,
        gwpBasis: isShortText,
        effectiveFrom: isIsoDate,
        effectiveTo: isIsoDate,
        isSandbox: isBool,
        factors: arrOf(isObj, 50),
      },
      ['name', 'methodologyVersionId', 'gwpBasis', 'effectiveFrom', 'factors']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const setId = randomUUID();
    await client.query(
      `INSERT INTO carbon_factor_sets
         (tenant_id, id, name, methodology_version_id, region, gwp_basis, effective_from, effective_to, status, is_sandbox, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'DRAFT',$9,$10)`,
      [
        user.tenantId,
        setId,
        body.name,
        body.methodologyVersionId,
        body.region ?? 'ID',
        body.gwpBasis,
        body.effectiveFrom,
        body.effectiveTo ?? null,
        Boolean(body.isSandbox),
        user.id,
      ]
    );
    for (const raw of body.factors as unknown[]) {
      const f = assertBodySchema(
        raw,
        {
          parameterCode: isShortText,
          value: isDecimalStr,
          unit: isShortText,
          provenance: isRequiredText,
          referenceDoc: isRequiredText,
          effectiveFrom: isIsoDate,
        },
        ['parameterCode', 'value', 'unit', 'provenance', 'referenceDoc']
      );
      await client.query(
        `INSERT INTO carbon_factors
           (tenant_id, id, set_id, parameter_code, value_decimal, unit, provenance, reference_doc, effective_from)
         VALUES ($1,$2,$3,$4,$5::numeric,$6,$7,$8,$9)`,
        [user.tenantId, randomUUID(), setId, f.parameterCode, f.value, f.unit, f.provenance, f.referenceDoc, f.effectiveFrom ?? body.effectiveFrom]
      );
    }
    await req.carbonCommitJson!(201, { id: setId, status: 'DRAFT', isSandbox: Boolean(body.isSandbox) });
  })
);

carbonMrvRouter.post(
  '/factor-sets/:id/approve',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText }, ['reason']);
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const row = await client.query<{ id: string; created_by: string; is_sandbox: boolean }>(
      `SELECT id, created_by, is_sandbox FROM carbon_factor_sets WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!row.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Factor set tidak ditemukan' });
      return;
    }
    assertMakerChecker(row.rows[0].created_by, user.id, 'persetujuan factor set');
    await client.query(
      `UPDATE carbon_factor_sets SET status = 'APPROVED', approved_by = $3, approved_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      actorId: user.id,
      actorRole: user.role,
      action: 'FACTOR_SET_APPROVED',
      entityType: 'FactorSet',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'APPROVED', approvedBy: user.id });
  })
);

// --- Baselines & Monitoring Plans ---
carbonMrvRouter.post(
  '/projects/:id/baselines',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        projectVersionId: isUuid,
        scenarioCode: isShortText,
        periodStart: isIsoDate,
        periodEnd: isIsoDate,
        modelInputs: isObj,
        evidenceHash: isSha256,
        additionalityConclusion: isRequiredText,
      },
      ['projectVersionId', 'scenarioCode', 'periodStart', 'periodEnd', 'evidenceHash', 'additionalityConclusion']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_baselines
         (tenant_id, id, project_id, project_version_id, scenario_code, period_start, period_end, model_inputs, evidence_hash, additionality_conclusion, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,'DRAFT',$11)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.projectVersionId,
        body.scenarioCode,
        body.periodStart,
        body.periodEnd,
        JSON.stringify(body.modelInputs ?? {}),
        body.evidenceHash,
        body.additionalityConclusion,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, projectId: req.params.id, status: 'DRAFT' });
  })
);

carbonMrvRouter.post(
  '/baselines/:id/approve',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText }, ['reason']);
    const bRes = await client.query<{ id: string; project_id: string; created_by: string }>(
      `SELECT id, project_id, created_by FROM carbon_baselines WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!bRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Baseline tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER'], { projectId: bRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(bRes.rows[0].created_by, user.id, 'penguncian baseline');
    await client.query(
      `UPDATE carbon_baselines SET status = 'LOCKED', approved_by = $3, approved_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: bRes.rows[0].project_id,
      actorId: user.id,
      actorRole: user.role,
      action: 'BASELINE_LOCKED',
      entityType: 'Baseline',
      entityId: req.params.id,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'LOCKED', approvedBy: user.id });
  })
);

carbonMrvRouter.post(
  '/projects/:id/monitoring-plans',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        projectVersionId: isUuid,
        parameterCode: isShortText,
        unit: isShortText,
        samplingFrequency: isShortText,
        measurementKind: oneOf('SCALE', 'METER', 'INVOICE', 'SENSOR', 'LAB_SAMPLE', 'RECEIPT', 'TRIP_LOG'),
        mandatory: isBool,
        calibrationRequired: isBool,
        responsibleActorId: isShortText,
      },
      ['projectVersionId', 'parameterCode', 'unit', 'samplingFrequency', 'measurementKind']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_monitoring_plans
         (tenant_id, id, project_id, project_version_id, parameter_code, unit, sampling_frequency, measurement_kind, mandatory, calibration_required, responsible_actor_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.projectVersionId,
        body.parameterCode,
        body.unit,
        body.samplingFrequency,
        body.measurementKind,
        body.mandatory ?? true,
        body.calibrationRequired ?? false,
        body.responsibleActorId ?? null,
        user.id,
      ]
    );
    await req.carbonCommitJson!(201, { id, parameterCode: body.parameterCode });
  })
);

// --- Devices & Calibrations (P3 foundation) ---
carbonMrvRouter.post(
  '/devices',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        facilityId: isUuid,
        serial: isShortText,
        deviceKind: oneOf('SCALE', 'ELECTRICITY_METER', 'TEMP_SENSOR', 'MOISTURE_SENSOR', 'GAS_METER', 'FUEL_METER'),
        allowedUnits: arrOf(isShortText, 10),
        publicKeyPem: isText,
      },
      ['facilityId', 'serial', 'deviceKind', 'allowedUnits']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { facilityId: String(body.facilityId) });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_devices (tenant_id, id, facility_id, serial, device_kind, allowed_units, public_key_pem, created_by)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8)`,
      [user.tenantId, id, body.facilityId, body.serial, body.deviceKind, JSON.stringify(body.allowedUnits), body.publicKeyPem ?? null, user.id]
    );
    await req.carbonCommitJson!(201, { id, serial: body.serial, calibrationStatus: 'UNCALIBRATED' });
  })
);

carbonMrvRouter.post(
  '/devices/:id/calibrations',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        issuer: isShortText,
        certificateRef: isShortText,
        certificateEvidenceId: isUuid,
        validFrom: isIsoDate,
        validTo: isIsoDate,
        tolerancePct: isDecimalStr,
      },
      ['issuer', 'certificateRef', 'validFrom', 'validTo']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_calibration_records
         (tenant_id, id, device_id, issuer, certificate_ref, certificate_evidence_id, valid_from, valid_to, tolerance_pct, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::numeric,$10)`,
      [
        user.tenantId,
        id,
        req.params.id,
        body.issuer,
        body.certificateRef,
        body.certificateEvidenceId ?? null,
        body.validFrom,
        body.validTo,
        body.tolerancePct ?? null,
        user.id,
      ]
    );
    const today = new Date().toISOString().slice(0, 10);
    const calStatus = String(body.validTo) >= today ? 'VALID' : 'EXPIRED';
    await client.query(`UPDATE carbon_devices SET calibration_status = $3 WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
      calStatus,
    ]);
    await req.carbonCommitJson!(201, { id, deviceId: req.params.id, calibrationStatus: calStatus });
  })
);

carbonMrvRouter.post(
  '/devices/:id/telemetry',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        periodId: isUuid,
        parameterCode: isShortText,
        observedAt: isIsoTimestamp,
        value: isDecimalStr,
        unit: isShortText,
        deviceCounter: isNonNegInt,
        minAllowed: isDecimalStr,
        maxAllowed: isDecimalStr,
      },
      ['periodId', 'parameterCode', 'observedAt', 'value', 'unit', 'deviceCounter']
    );

    const devRes = await client.query<{
      id: string;
      facility_id: string;
      active: boolean;
      calibration_status: string;
      last_counter: string;
      allowed_units: string[];
    }>(`SELECT id, facility_id, active, calibration_status, last_counter, allowed_units FROM carbon_devices WHERE tenant_id = $1 AND id = $2 FOR UPDATE`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!devRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Perangkat tidak ditemukan' });
      return;
    }
    const dev = devRes.rows[0];
    if (!dev.active) {
      await req.carbonCommitJson!(403, { error: 'Perangkat tidak aktif' });
      return;
    }

    const pRes = await client.query<{ id: string; project_id: string; period_start: string; period_end: string; status: string }>(
      `SELECT id, project_id, period_start::text, period_end::text, status FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, body.periodId]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    const period = pRes.rows[0];
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], {
      projectId: period.project_id,
      facilityId: dev.facility_id,
    });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (period.status !== 'OPEN') {
      await req.carbonCommitJson!(409, { error: `Periode berstatus ${period.status}; telemetri ditolak` });
      return;
    }

    const cal = await client.query<{ valid_from: string; valid_to: string }>(
      `SELECT valid_from::text, valid_to::text FROM carbon_calibration_records
       WHERE tenant_id = $1 AND device_id = $2 ORDER BY valid_to DESC LIMIT 1`,
      [user.tenantId, dev.id]
    );

    const validation = validateObservation({
      parameterCode: String(body.parameterCode),
      value: String(body.value),
      unit: String(body.unit),
      observedAt: String(body.observedAt),
      periodStart: period.period_start,
      periodEnd: period.period_end,
      deviceStatus: dev.calibration_status as 'UNCALIBRATED' | 'VALID' | 'EXPIRED' | 'REVOKED',
      calibrationValidFrom: cal.rows[0]?.valid_from,
      calibrationValidTo: cal.rows[0]?.valid_to,
      calibrationRequired: true,
      deviceCounter: Number(body.deviceCounter),
      lastDeviceCounter: Number(dev.last_counter),
      allowedUnits: Array.isArray(dev.allowed_units) ? dev.allowed_units : undefined,
      minAllowed: body.minAllowed as string | undefined,
      maxAllowed: body.maxAllowed as string | undefined,
    });

    if (!validation.ok && !validation.quarantine) {
      await req.carbonCommitJson!(422, { error: validation.reason });
      return;
    }

    const obsId = randomUUID();
    const qualityStatus = validation.quarantine ? 'QUARANTINED' : 'UNREVIEWED';
    await client.query(
      `INSERT INTO carbon_observations
         (tenant_id, id, period_id, facility_id, device_id, parameter_code, observed_at, value_decimal, unit, measurement_kind, quality_status, status, device_counter, submitted_by, review_notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::numeric,$9,'SENSOR',$10,'PENDING_QA',$11,$12,$13)`,
      [
        user.tenantId,
        obsId,
        period.id,
        dev.facility_id,
        dev.id,
        body.parameterCode,
        body.observedAt,
        body.value,
        body.unit,
        qualityStatus,
        body.deviceCounter,
        user.id,
        validation.reason ?? null,
      ]
    );
    if (!validation.quarantine) {
      await client.query(`UPDATE carbon_devices SET last_counter = $3 WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        dev.id,
        body.deviceCounter,
      ]);
    }
    await req.carbonCommitJson!(validation.quarantine ? 202 : 201, {
      id: obsId,
      deviceId: dev.id,
      qualityStatus,
      quarantined: validation.quarantine,
      creditEligible: false,
      ...(validation.reason ? { warning: validation.reason } : {}),
    });
  })
);

// --- Periods, Observations, QA & Freeze ---
carbonMrvRouter.post(
  '/projects/:id/periods',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        projectVersionId: isUuid,
        periodStart: isIsoDate,
        periodEnd: isIsoDate,
        timezone: isShortText,
      },
      ['projectVersionId', 'periodStart', 'periodEnd']
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { projectId: req.params.id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_periods (tenant_id, id, project_id, project_version_id, period_start, period_end, timezone, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'OPEN',$8)`,
      [user.tenantId, id, req.params.id, body.projectVersionId, body.periodStart, body.periodEnd, body.timezone ?? 'Asia/Jakarta', user.id]
    );
    await req.carbonCommitJson!(201, { id, projectId: req.params.id, status: 'OPEN', version: 1 });
  })
);

carbonMrvRouter.get(
  '/periods/:id',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const pRes = await client.query(`SELECT * FROM carbon_periods WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER'], {
      projectId: pRes.rows[0].project_id,
    });
    const obs = await client.query(
      `SELECT id, facility_id AS "facilityId", parameter_code AS "parameterCode", value_decimal::text AS value,
              unit, observed_at AS "observedAt", status, quality_status AS "qualityStatus",
              measurement_kind AS "measurementKind", submitted_by AS "submittedBy", reviewed_by AS "reviewedBy"
       FROM carbon_observations WHERE tenant_id = $1 AND period_id = $2 ORDER BY observed_at DESC LIMIT 100`,
      [user.tenantId, req.params.id]
    );
    const findings = await client.query(
      `SELECT id, severity, rule_code AS "ruleCode", source_ref AS "sourceRef", message, status
       FROM carbon_qa_findings WHERE tenant_id = $1 AND period_id = $2 ORDER BY created_at DESC LIMIT 100`,
      [user.tenantId, req.params.id]
    );
    await req.carbonCommitJson!(200, { period: pRes.rows[0], observations: obs.rows, findings: findings.rows });
  })
);

carbonMrvRouter.post(
  '/periods/:id/observations',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        sourceLotId: isUuid,
        facilityId: isUuid,
        deviceId: isUuid,
        parameterCode: isShortText,
        observedAt: isIsoTimestamp,
        value: isDecimalStr,
        unit: isShortText,
        measurementKind: oneOf('SCALE', 'METER', 'INVOICE', 'SENSOR', 'LAB_SAMPLE', 'RECEIPT', 'TRIP_LOG'),
        deviceCounter: isNonNegInt,
        evidenceIds: arrOf(isUuid, 20),
      },
      ['facilityId', 'parameterCode', 'observedAt', 'value', 'unit', 'measurementKind']
    );
    const pRes = await client.query<{ id: string; project_id: string; project_version_id: string; period_start: string; period_end: string; status: string }>(
      `SELECT id, project_id, project_version_id, period_start::text, period_end::text, status FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    const period = pRes.rows[0];
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], {
      projectId: period.project_id,
      facilityId: String(body.facilityId),
    });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (period.status !== 'OPEN') {
      await req.carbonCommitJson!(409, { error: `Periode berstatus ${period.status}; observasi baru ditolak` });
      return;
    }

    let deviceStatus: 'UNCALIBRATED' | 'VALID' | 'EXPIRED' | 'REVOKED' | undefined;
    let lastCounter: number | undefined;
    let allowedUnits: string[] | undefined;
    let calFrom: string | undefined;
    let calTo: string | undefined;
    if (body.deviceId) {
      const dev = await client.query<{ calibration_status: string; last_counter: string; allowed_units: string[] }>(
        `SELECT calibration_status, last_counter, allowed_units FROM carbon_devices WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
        [user.tenantId, body.deviceId]
      );
      if (!dev.rowCount) {
        await req.carbonCommitJson!(404, { error: 'Perangkat tidak ditemukan' });
        return;
      }
      deviceStatus = dev.rows[0].calibration_status as 'UNCALIBRATED' | 'VALID' | 'EXPIRED' | 'REVOKED';
      lastCounter = Number(dev.rows[0].last_counter);
      allowedUnits = Array.isArray(dev.rows[0].allowed_units) ? dev.rows[0].allowed_units : undefined;
      const cal = await client.query<{ valid_from: string; valid_to: string }>(
        `SELECT valid_from::text, valid_to::text FROM carbon_calibration_records
         WHERE tenant_id = $1 AND device_id = $2 ORDER BY valid_to DESC LIMIT 1`,
        [user.tenantId, body.deviceId]
      );
      calFrom = cal.rows[0]?.valid_from;
      calTo = cal.rows[0]?.valid_to;
    }

    const planRes = await client.query<{ calibration_required: boolean }>(
      `SELECT calibration_required FROM carbon_monitoring_plans
       WHERE tenant_id = $1 AND project_version_id = $2 AND parameter_code = $3`,
      [user.tenantId, period.project_version_id, body.parameterCode]
    );

    const validation = validateObservation({
      parameterCode: String(body.parameterCode),
      value: String(body.value),
      unit: String(body.unit),
      observedAt: String(body.observedAt),
      periodStart: period.period_start,
      periodEnd: period.period_end,
      deviceStatus,
      calibrationValidFrom: calFrom,
      calibrationValidTo: calTo,
      calibrationRequired: Boolean(planRes.rows[0]?.calibration_required),
      deviceCounter: body.deviceCounter as number | undefined,
      lastDeviceCounter: lastCounter,
      allowedUnits,
    });

    if (!validation.ok && !validation.quarantine) {
      await req.carbonCommitJson!(422, { error: validation.reason });
      return;
    }

    const id = randomUUID();
    const qualityStatus = validation.quarantine ? 'QUARANTINED' : 'UNREVIEWED';
    await client.query(
      `INSERT INTO carbon_observations
         (tenant_id, id, period_id, facility_id, source_lot_id, device_id, parameter_code, observed_at, value_decimal, unit, measurement_kind, quality_status, status, device_counter, submitted_by, review_notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::numeric,$10,$11,$12,'PENDING_QA',$13,$14,$15)`,
      [
        user.tenantId,
        id,
        period.id,
        body.facilityId,
        body.sourceLotId ?? null,
        body.deviceId ?? null,
        body.parameterCode,
        body.observedAt,
        body.value,
        body.unit,
        body.measurementKind,
        qualityStatus,
        body.deviceCounter ?? null,
        user.id,
        validation.reason ?? null,
      ]
    );

    if (body.deviceId && body.deviceCounter !== undefined && !validation.quarantine) {
      await client.query(`UPDATE carbon_devices SET last_counter = $3 WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        body.deviceId,
        body.deviceCounter,
      ]);
    }
    for (const evId of (body.evidenceIds as string[] | undefined) ?? []) {
      await client.query(
        `INSERT INTO carbon_evidence_links (tenant_id, id, evidence_id, target_type, target_id, purpose, linked_by)
         VALUES ($1,$2,$3,'OBSERVATION',$4,'OBSERVATION_SUPPORT',$5) ON CONFLICT DO NOTHING`,
        [user.tenantId, randomUUID(), evId, id, user.id]
      );
    }

    await req.carbonCommitJson!(validation.quarantine ? 202 : 201, {
      id,
      status: 'PENDING_QA',
      quantity: { value: String(body.value), unit: String(body.unit) },
      quality: qualityStatus,
      creditEligible: false,
      ...(validation.reason ? { warning: validation.reason } : {}),
    });
  })
);

carbonMrvRouter.post(
  '/observations/:id/reviews',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { decision: oneOf('APPROVED', 'REJECTED'), notes: isRequiredText },
      ['decision', 'notes']
    );
    const oRes = await client.query<{ id: string; period_id: string; submitted_by: string }>(
      `SELECT id, period_id, submitted_by FROM carbon_observations WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!oRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Observasi tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertMakerChecker(oRes.rows[0].submitted_by, user.id, 'QA observasi');
    const nextStatus = body.decision === 'APPROVED' ? 'ACCEPTED' : 'REJECTED';
    await client.query(
      `UPDATE carbon_observations SET quality_status = $3, status = $4, reviewed_by = $5, reviewed_at = now(), review_notes = $6
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.decision, nextStatus, user.id, body.notes]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, qualityStatus: body.decision, status: nextStatus });
  })
);

carbonMrvRouter.post(
  '/periods/:id/qa',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const pRes = await client.query<{ id: string; project_id: string; status: string }>(
      `SELECT id, project_id, status FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['MRV_ANALYST', 'MRV_REVIEWER', 'PROJECT_MANAGER'], { projectId: pRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const qa = await runPeriodQa(client, user.tenantId, req.params.id, user.id);
    if (pRes.rows[0].status === 'OPEN') {
      await client.query(`UPDATE carbon_periods SET status = 'QA_REVIEW', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        req.params.id,
      ]);
    }
    await req.carbonCommitJson!(200, { periodId: req.params.id, ...qa });
  })
);

carbonMrvRouter.post(
  '/periods/:id/return',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { expectedVersion: isNonNegInt, reason: isRequiredText }, ['expectedVersion', 'reason']);
    const pRes = await client.query<{ id: string; project_id: string; status: string; version: number }>(
      `SELECT id, project_id, status, version FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    const period = pRes.rows[0];
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER'], { projectId: period.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(period.version, Number(body.expectedVersion), 'Period');
    if (period.status !== 'QA_REVIEW') {
      await req.carbonCommitJson!(409, { error: `Periode berstatus ${period.status}; hanya QA_REVIEW yang dapat dikembalikan` });
      return;
    }
    await client.query(`UPDATE carbon_periods SET status = 'OPEN', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      period.id,
    ]);
    await client.query(
      `INSERT INTO carbon_tasks
         (tenant_id, id, project_id, target_type, target_id, rule_code, title, description, severity, status, created_by)
       VALUES ($1,$2,$3,'PERIOD',$4,'PERIOD_RETURNED','Perbaikan data periode MRV',$5,'MAJOR','OPEN',$6)
       ON CONFLICT DO NOTHING`,
      [user.tenantId, randomUUID(), period.project_id, period.id, String(body.reason), user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: period.project_id,
      actorId: user.id,
      actorRole: user.role,
      action: 'PERIOD_RETURNED_TO_OPEN',
      entityType: 'Period',
      entityId: period.id,
      entityVersion: period.version + 1,
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, { id: period.id, status: 'OPEN', version: period.version + 1 });
  })
);

carbonMrvRouter.post(
  '/periods/:id/reopen-requests',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { reason: isRequiredText, impactSummary: isRequiredText }, ['reason', 'impactSummary']);
    const pRes = await client.query<{ id: string; project_id: string; status: string }>(
      `SELECT id, project_id, status FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    const period = pRes.rows[0];
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { projectId: period.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (!['FROZEN', 'REPORT_SUBMITTED', 'VERIFIED'].includes(period.status)) {
      await req.carbonCommitJson!(409, { error: 'Pembukaan ulang hanya berlaku untuk periode yang sudah dikunci' });
      return;
    }
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_period_reopen_requests (tenant_id, id, period_id, reason, impact_summary, status, requested_by)
       VALUES ($1,$2,$3,$4,$5,'PENDING',$6)`,
      [user.tenantId, id, period.id, body.reason, body.impactSummary, user.id]
    );
    await req.carbonCommitJson!(201, { id, periodId: period.id, status: 'PENDING' });
  })
);

carbonMrvRouter.post(
  '/reopen-requests/:id/decide',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { decision: oneOf('APPROVED', 'REJECTED'), decisionNotes: isRequiredText }, ['decision', 'decisionNotes']);
    const rrRes = await client.query<{ id: string; period_id: string; requested_by: string; status: string; project_id: string }>(
      `SELECT rr.id, rr.period_id, rr.requested_by, rr.status, per.project_id
       FROM carbon_period_reopen_requests rr
       JOIN carbon_periods per ON (per.tenant_id, per.id) = (rr.tenant_id, rr.period_id)
       WHERE rr.tenant_id = $1 AND rr.id = $2 FOR UPDATE OF rr`,
      [user.tenantId, req.params.id]
    );
    if (!rrRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Permintaan reopen tidak ditemukan' });
      return;
    }
    const rr = rrRes.rows[0];
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER'], { projectId: rr.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    if (rr.status !== 'PENDING') {
      await req.carbonCommitJson!(409, { error: `Permintaan sudah berstatus ${rr.status}` });
      return;
    }
    assertMakerChecker(rr.requested_by, user.id, 'keputusan reopen periode MRV');
    await client.query(
      `UPDATE carbon_period_reopen_requests SET status = $3, decided_by = $4, decision_notes = $5, decided_at = now()
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, rr.id, body.decision, user.id, body.decisionNotes]
    );
    if (body.decision === 'APPROVED') {
      await client.query(`UPDATE carbon_periods SET status = 'OPEN', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        rr.period_id,
      ]);
      await client.query(`UPDATE carbon_period_snapshots SET status = 'SUPERSEDED' WHERE tenant_id = $1 AND period_id = $2 AND status = 'LOCKED'`, [
        user.tenantId,
        rr.period_id,
      ]);
    }
    await req.carbonCommitJson!(200, { id: rr.id, status: body.decision, periodId: rr.period_id });
  })
);

carbonMrvRouter.post(
  '/periods/:id/freeze',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { expectedVersion: isNonNegInt, reason: isRequiredText }, ['expectedVersion', 'reason']);
    const pRes = await client.query<{ id: string; project_id: string; status: string; version: number }>(
      `SELECT id, project_id, status, version FROM carbon_periods WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    const period = pRes.rows[0];
    await assertCarbonAccess(client, user, ['MRV_REVIEWER', 'PROJECT_MANAGER'], { projectId: period.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(period.version, Number(body.expectedVersion), 'Period');
    assertPeriodTransition(period.status as 'QA_REVIEW', 'FROZEN');

    const snap = await freezePeriodWithSnapshot(client, user.tenantId, period.id, user.id, String(body.reason));

    await client.query(
      `UPDATE carbon_periods SET status = 'FROZEN', freeze_hash = $3, frozen_by = $4, frozen_at = now(), version = version + 1
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, period.id, snap.freezeHash, user.id]
    );
    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: period.project_id,
      actorId: user.id,
      actorRole: user.role,
      action: 'PERIOD_FROZEN',
      entityType: 'Period',
      entityId: period.id,
      entityVersion: period.version + 1,
      afterObj: { freezeHash: snap.freezeHash, snapshotId: snap.snapshotId, snapshotVersion: snap.snapshotVersion },
      reason: String(body.reason),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(200, {
      id: period.id,
      status: 'FROZEN',
      freezeHash: snap.freezeHash,
      snapshotId: snap.snapshotId,
      snapshotVersion: snap.snapshotVersion,
      version: period.version + 1,
    });
  })
);

// --- Calculations ---
carbonMrvRouter.post(
  '/periods/:id/calculations',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        mode: oneOf('SANDBOX', 'MRV_CANDIDATE'),
        snapshotId: isUuid,
        expectedVersion: isNonNegInt,
        methodologyVersionId: isUuid,
        baselineId: isUuid,
        factorSetId: isUuid,
        activities: arrOf(isObj, 200),
      },
      ['mode']
    );
    const pRes = await client.query<{ id: string; project_id: string; project_version_id: string; status: string; version: number }>(
      `SELECT id, project_id, project_version_id, status, version FROM carbon_periods WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id]
    );
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    const period = pRes.rows[0];
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER'], { projectId: period.project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;

    const mode = body.mode as 'SANDBOX' | 'MRV_CANDIDATE';
    let snapshotId: string | null = null;
    let snapshotManifest: Record<string, unknown> | null = null;

    if (mode === 'MRV_CANDIDATE') {
      // C08: Reject free-form client activities or directEmissionTco2e on MRV_CANDIDATE
      if (body.activities !== undefined) {
        await req.carbonCommitJson!(422, {
          code: 'CLIENT_ACTIVITIES_REJECTED',
          error: 'Perhitungan MRV_CANDIDATE wajib memakai snapshotId terkunci server; input activities bebas ditolak.',
        });
        return;
      }
      if (!body.snapshotId) {
        await req.carbonCommitJson!(422, {
          code: 'SNAPSHOT_REQUIRED',
          error: 'snapshotId wajib untuk perhitungan mode MRV_CANDIDATE.',
        });
        return;
      }
      if (body.expectedVersion !== undefined) {
        assertExpectedVersion(period.version, Number(body.expectedVersion), 'Period');
      }
      const sRes = await client.query<{ id: string; manifest: Record<string, unknown>; status: string }>(
        `SELECT id, manifest, status FROM carbon_period_snapshots WHERE tenant_id = $1 AND id = $2 AND period_id = $3`,
        [user.tenantId, body.snapshotId, period.id]
      );
      if (!sRes.rowCount || sRes.rows[0].status !== 'LOCKED') {
        await req.carbonCommitJson!(409, { error: 'Snapshot periode tidak ditemukan atau sudah SUPERSEDED' });
        return;
      }
      snapshotId = sRes.rows[0].id;
      snapshotManifest = sRes.rows[0].manifest;
    } else if (!body.activities) {
      await req.carbonCommitJson!(422, { error: 'activities wajib untuk perhitungan mode SANDBOX' });
      return;
    }

    const methodVersionId =
      (body.methodologyVersionId as string | undefined) ??
      (snapshotManifest?.methodologyVersionId as string | undefined);
    if (!methodVersionId) {
      await req.carbonCommitJson!(422, { error: 'methodologyVersionId wajib tersedia' });
      return;
    }

    const mv = await client.query<{ status: string }>(`SELECT status FROM carbon_method_versions WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      methodVersionId,
    ]);
    let factorSetId = body.factorSetId as string | undefined;
    if (!factorSetId) {
      const latestFs = await client.query<{ id: string }>(
        `SELECT id FROM carbon_factor_sets WHERE tenant_id = $1 AND methodology_version_id = $2 AND status = 'APPROVED' AND is_sandbox = false ORDER BY effective_from DESC LIMIT 1`,
        [user.tenantId, methodVersionId]
      );
      factorSetId = latestFs.rows[0]?.id;
    }
    if (!mv.rowCount || !factorSetId) {
      await req.carbonCommitJson!(404, { error: 'Metodologi atau factor set APPROVED tidak ditemukan' });
      return;
    }

    const fsRes = await client.query<{ status: string; is_sandbox: boolean }>(
      `SELECT status, is_sandbox FROM carbon_factor_sets WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, factorSetId]
    );
    if (!fsRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Factor set tidak ditemukan' });
      return;
    }

    const factorsRes = await client.query<{ parameter_code: string; value: string; unit: string; reference_doc: string }>(
      `SELECT parameter_code, value_decimal::text AS value, unit, reference_doc
       FROM carbon_factors WHERE tenant_id = $1 AND set_id = $2`,
      [user.tenantId, factorSetId]
    );

    let baselineId = (body.baselineId as string | undefined) ?? null;
    let baselineStatus: string | undefined;
    if (!baselineId && mode === 'MRV_CANDIDATE') {
      const latestBl = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM carbon_baselines WHERE tenant_id = $1 AND project_id = $2 AND status = 'APPROVED' ORDER BY created_at DESC LIMIT 1`,
        [user.tenantId, period.project_id]
      );
      baselineId = latestBl.rows[0]?.id ?? null;
      baselineStatus = latestBl.rows[0]?.status;
    } else if (baselineId) {
      const bRes = await client.query<{ status: string }>(`SELECT status FROM carbon_baselines WHERE tenant_id = $1 AND id = $2`, [
        user.tenantId,
        baselineId,
      ]);
      baselineStatus = bRes.rows[0]?.status;
    }

    const rightsRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM carbon_rights WHERE tenant_id = $1 AND project_id = $2 AND status = 'APPROVED'`,
      [user.tenantId, period.project_id]
    );
    const critRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM carbon_qa_findings WHERE tenant_id = $1 AND period_id = $2 AND severity = 'CRITICAL' AND status = 'OPEN'`,
      [user.tenantId, period.id]
    );

    const factors: CalcFactorEntry[] = factorsRes.rows.map((f) => ({
      parameterCode: f.parameter_code,
      value: f.value,
      unit: f.unit,
      referenceDoc: f.reference_doc,
    }));

    const activities: CalcActivityLineInput[] =
      mode === 'MRV_CANDIDATE' && snapshotManifest
        ? buildCandidateActivitiesFromSnapshot(snapshotManifest, factors)
        : (body.activities as unknown[]).map((raw) => {
            const a = assertBodySchema(
              raw,
              {
                category: oneOf('BE', 'PE', 'LE', 'DEDUCTION'),
                parameterCode: isShortText,
                directEmissionTco2e: isDecimalStr,
                activityValue: isDecimalStr,
                activityUnit: isShortText,
                factorCode: isShortText,
                sourceRef: isShortText,
              },
              ['category', 'parameterCode']
            );
            return a as unknown as CalcActivityLineInput;
          });

    const hasExcludedOrDemoSources = Boolean(snapshotManifest?.hasExcludedOrDemoSources);
    const calc = calculateEmissions({
      periodId: period.id,
      projectVersionId: period.project_version_id,
      methodologyVersionId: methodVersionId,
      methodologyStatus: mv.rows[0].status as 'APPROVED',
      baselineId,
      baselineStatus,
      factorSetId,
      factorSetStatus: fsRes.rows[0].status as 'APPROVED',
      factorSetIsSandbox: fsRes.rows[0].is_sandbox,
      rightsApproved: Number(rightsRes.rows[0]?.cnt ?? 0) > 0,
      periodFrozen: period.status === 'FROZEN',
      hasCriticalQaFindings: Number(critRes.rows[0]?.cnt ?? 0) > 0,
      hasExcludedOrDemoSources,
      mode,
      factors,
      activities,
    });

    const existingRun = await client.query<{ id: string }>(
      `SELECT id FROM carbon_calc_runs WHERE tenant_id = $1 AND period_id = $2 AND input_hash = $3 AND mode = $4`,
      [user.tenantId, period.id, calc.inputHash, calc.mode]
    );
    if (existingRun.rowCount && existingRun.rowCount > 0) {
      await req.carbonCommitJson!(200, { id: existingRun.rows[0].id, reused: true, snapshotId, ...calc });
      return;
    }

    const runId = randomUUID();
    await client.query(
      `INSERT INTO carbon_calc_runs
         (tenant_id, id, period_id, snapshot_id, methodology_version_id, baseline_id, factor_set_id, engine_version, mode, input_hash,
          baseline_emissions, project_emissions, leakage_emissions, gross_reduction, deductions, net_reduction,
          candidate_credit_qty, status, blocking_findings, excluded_lots, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::numeric,$12::numeric,$13::numeric,$14::numeric,$15::numeric,$16::numeric,$17::numeric,$18,$19::jsonb,$20::jsonb,$21)`,
      [
        user.tenantId,
        runId,
        period.id,
        snapshotId,
        methodVersionId,
        baselineId,
        factorSetId,
        calc.engineVersion,
        calc.mode,
        calc.inputHash,
        calc.baselineEmissions,
        calc.projectEmissions,
        calc.leakageEmissions,
        calc.grossReduction,
        calc.deductions,
        calc.netReduction,
        calc.candidateCreditQty,
        calc.status,
        JSON.stringify(calc.blockingFindings),
        JSON.stringify(calc.excludedLots),
        user.id,
      ]
    );
    for (const line of calc.calcLines) {
      await client.query(
        `INSERT INTO carbon_calc_lines
           (tenant_id, id, run_id, category, parameter_code, expression, resolved_inputs, emission_value, unit, source_ref)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::numeric,$9,$10)`,
        [
          user.tenantId,
          randomUUID(),
          runId,
          line.category,
          line.parameterCode,
          line.expression,
          JSON.stringify(line.resolvedInputs),
          line.emissionValue,
          line.unit,
          line.sourceRef ?? null,
        ]
      );
    }
    await req.carbonCommitJson!(calc.status === 'BLOCKED' ? 422 : 201, { id: runId, reused: false, snapshotId, ...calc });
  })
);

carbonMrvRouter.get(
  '/calculations/:id',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const r = await client.query(`SELECT * FROM carbon_calc_runs WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!r.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Calculation run tidak ditemukan' });
      return;
    }
    const pRes = await client.query<{ project_id: string }>(
      `SELECT project_id FROM carbon_periods WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, r.rows[0].period_id]
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER'], {
      projectId: pRes.rows[0]?.project_id,
    });
    const lines = await client.query(
      `SELECT category, parameter_code AS "parameterCode", expression, resolved_inputs AS "resolvedInputs",
              emission_value::text AS "emissionValue", unit, source_ref AS "sourceRef"
       FROM carbon_calc_lines WHERE tenant_id = $1 AND run_id = $2`,
      [user.tenantId, req.params.id]
    );
    await req.carbonCommitJson!(200, { run: r.rows[0], lines: lines.rows });
  })
);

// --- MRV Reports, Verifier Portal, Findings & Exports ---
carbonMrvRouter.post(
  '/periods/:id/reports',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { runId: isUuid }, ['runId']);
    const pRes = await client.query<{ id: string; project_id: string }>(`SELECT id, project_id FROM carbon_periods WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!pRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Periode tidak ditemukan' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { projectId: pRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const runRes = await client.query<{ id: string; status: string; mode: string; input_hash: string }>(
      `SELECT id, status, mode, input_hash FROM carbon_calc_runs WHERE tenant_id = $1 AND id = $2 AND period_id = $3`,
      [user.tenantId, body.runId, req.params.id]
    );
    if (!runRes.rowCount || runRes.rows[0].status !== 'COMPLETED') {
      await req.carbonCommitJson!(409, { error: 'Laporan membutuhkan calculation run berstatus COMPLETED' });
      return;
    }
    const verRes = await client.query<{ next_v: number }>(
      `SELECT COALESCE(MAX(version_no), 0) + 1 AS next_v FROM carbon_mrv_reports WHERE tenant_id = $1 AND period_id = $2`,
      [user.tenantId, req.params.id]
    );
    const versionNo = Number(verRes.rows[0].next_v);
    const id = randomUUID();
    const manifest = { runId: body.runId, inputHash: runRes.rows[0].input_hash, mode: runRes.rows[0].mode, versionNo };
    const reportHash = sha256Hex(canonicalJson(manifest));
    await client.query(
      `INSERT INTO carbon_mrv_reports (tenant_id, id, period_id, run_id, version_no, status, report_hash, manifest, prepared_by)
       VALUES ($1,$2,$3,$4,$5,'DRAFT',$6,$7::jsonb,$8)`,
      [user.tenantId, id, req.params.id, body.runId, versionNo, reportHash, JSON.stringify(manifest), user.id]
    );
    await req.carbonCommitJson!(201, { id, versionNo, status: 'DRAFT', reportHash, version: 1 });
  })
);

carbonMrvRouter.post(
  '/reports/:id/submit',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(req.body, { expectedVersion: isNonNegInt }, ['expectedVersion']);
    const rRes = await client.query<{ id: string; period_id: string; status: string; version: number; run_id: string }>(
      `SELECT id, period_id, status, version, run_id FROM carbon_mrv_reports WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan MRV tidak ditemukan' });
      return;
    }
    const rep = rRes.rows[0];
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_REVIEWER']);
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertExpectedVersion(rep.version, Number(body.expectedVersion), 'MRVReport');
    assertReportTransition(rep.status as 'DRAFT', 'SUBMITTED');
    const run = await client.query<{ mode: string }>(`SELECT mode FROM carbon_calc_runs WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      rep.run_id,
    ]);
    if (run.rows[0]?.mode !== 'MRV_CANDIDATE') {
      await req.carbonCommitJson!(409, { error: 'Laporan sandbox/simulasi tidak dapat diajukan sebagai laporan MRV resmi' });
      return;
    }
    await client.query(
      `UPDATE carbon_mrv_reports SET status = 'SUBMITTED', submitted_by = $3, submitted_at = now(), version = version + 1
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, rep.id, user.id]
    );
    await req.carbonCommitJson!(200, { id: rep.id, status: 'SUBMITTED', version: rep.version + 1 });
  })
);

carbonMrvRouter.post(
  '/reports/:id/assign-verifier',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { verifierActorId: isShortText, verifierOrgRef: isShortText, expiresAt: isIsoTimestamp },
      ['verifierActorId', 'verifierOrgRef']
    );
    const rRes = await client.query<{ id: string; period_id: string; prepared_by: string; submitted_by: string | null }>(
      `SELECT id, period_id, prepared_by, submitted_by FROM carbon_mrv_reports WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan MRV tidak ditemukan' });
      return;
    }
    const pRes = await client.query<{ project_id: string; proponent_ref: string }>(
      `SELECT p.id AS project_id, p.proponent_ref FROM carbon_periods per
       JOIN carbon_projects p ON (p.tenant_id, p.id) = (per.tenant_id, per.project_id)
       WHERE per.tenant_id = $1 AND per.id = $2`,
      [user.tenantId, rRes.rows[0].period_id]
    );
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER'], { projectId: pRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertIndependentVerifier({
      verifierActorId: String(body.verifierActorId),
      verifierOrgRef: String(body.verifierOrgRef),
      projectProponentRef: pRes.rows[0].proponent_ref,
      reportSubmitterId: rRes.rows[0].submitted_by ?? '',
      reportPreparerId: rRes.rows[0].prepared_by,
    });
    const grantId = randomUUID();
    await client.query(
      `INSERT INTO carbon_project_grants (tenant_id, id, actor_id, issued_by, project_id, capability, organization_ref, expires_at, reason)
       VALUES ($1,$2,$3,$4,$5,'VERIFIER',$6,$7,'Assigned independent verifier')`,
      [user.tenantId, grantId, body.verifierActorId, user.id, pRes.rows[0].project_id, body.verifierOrgRef, body.expiresAt ?? null]
    );
    await client.query(`UPDATE carbon_mrv_reports SET status = 'UNDER_REVIEW', version = version + 1 WHERE tenant_id = $1 AND id = $2 AND status IN ('SUBMITTED','RESUBMITTED')`, [
      user.tenantId,
      req.params.id,
    ]);
    await req.carbonCommitJson!(201, { grantId, reportId: req.params.id, status: 'UNDER_REVIEW' });
  })
);

carbonMrvRouter.post(
  '/reports/:id/findings',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { severity: oneOf('CRITICAL', 'MAJOR', 'MINOR'), description: isRequiredText, ownerId: isShortText, dueDate: isIsoDate },
      ['severity', 'description', 'ownerId']
    );
    const rRes = await client.query<{ id: string; period_id: string }>(`SELECT id, period_id FROM carbon_mrv_reports WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan MRV tidak ditemukan' });
      return;
    }
    const pRes = await client.query<{ project_id: string }>(`SELECT project_id FROM carbon_periods WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      rRes.rows[0].period_id,
    ]);
    await assertCarbonAccess(client, user, ['VERIFIER'], { projectId: pRes.rows[0].project_id });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    const id = randomUUID();
    await client.query(
      `INSERT INTO carbon_corrective_actions (tenant_id, id, report_id, severity, description, raised_by, owner_id, due_date, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'OPEN')`,
      [user.tenantId, id, req.params.id, body.severity, body.description, user.id, body.ownerId, body.dueDate ?? null]
    );
    await req.carbonCommitJson!(201, { id, status: 'OPEN', severity: body.severity });
  })
);

carbonMrvRouter.post(
  '/findings/:id/resolve',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      { resolutionText: isRequiredText, resolutionEvidenceId: isUuid, close: isBool },
      ['resolutionText']
    );
    const fRes = await client.query<{ id: string; report_id: string; raised_by: string; project_id: string }>(
      `SELECT ca.id, ca.report_id, ca.raised_by, per.project_id
       FROM carbon_corrective_actions ca
       JOIN carbon_mrv_reports r ON (r.tenant_id, r.id) = (ca.tenant_id, ca.report_id)
       JOIN carbon_periods per ON (per.tenant_id, per.id) = (r.tenant_id, r.period_id)
       WHERE ca.tenant_id = $1 AND ca.id = $2 FOR UPDATE OF ca`,
      [user.tenantId, req.params.id]
    );
    if (!fRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Temuan tidak ditemukan' });
      return;
    }
    const projectId = fRes.rows[0].project_id;
    if (body.close) {
      await assertCarbonAccess(client, user, ['VERIFIER'], { projectId });
      if (await tryReplayCarbonIdempotency(req, res)) return;
      await client.query(
        `UPDATE carbon_corrective_actions SET status = 'CLOSED', closed_by = $3, closed_at = now(), resolution_text = COALESCE($4, resolution_text)
         WHERE tenant_id = $1 AND id = $2`,
        [user.tenantId, req.params.id, user.id, body.resolutionText]
      );
      await req.carbonCommitJson!(200, { id: req.params.id, status: 'CLOSED' });
      return;
    }
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST'], { projectId });
    if (await tryReplayCarbonIdempotency(req, res)) return;
    await client.query(
      `UPDATE carbon_corrective_actions SET status = 'RESPONDED', resolution_text = $3, resolution_evidence_id = $4
       WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, req.params.id, body.resolutionText, body.resolutionEvidenceId ?? null]
    );
    await req.carbonCommitJson!(200, { id: req.params.id, status: 'RESPONDED' });
  })
);

carbonMrvRouter.post(
  '/reports/:id/verification-record',
  mrvGuard,
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const body = assertBodySchema(
      req.body,
      {
        reviewType: oneOf('VALIDATION', 'VERIFICATION'),
        decision: oneOf('VERIFIED', 'CORRECTION_REQUIRED', 'REJECTED'),
        signedRef: isShortText,
        signedEvidenceId: isUuid,
        summary: isRequiredText,
        verifierOrgRef: isShortText,
        verifiedQuantity: isPosDecimalStr,
        verifiedUnit: oneOf('tCO2e'),
        exceptionReason: isText,
      },
      ['reviewType', 'decision', 'summary', 'verifierOrgRef']
    );
    const rRes = await client.query<{ id: string; period_id: string; status: string; version: number; prepared_by: string; submitted_by: string | null }>(
      `SELECT id, period_id, status, version, prepared_by, submitted_by FROM carbon_mrv_reports WHERE tenant_id = $1 AND id = $2 FOR UPDATE`,
      [user.tenantId, req.params.id]
    );
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan MRV tidak ditemukan' });
      return;
    }
    const report = rRes.rows[0];
    const pRes = await client.query<{ id: string; project_id: string; proponent_ref: string }>(
      `SELECT per.id, p.id AS project_id, p.proponent_ref FROM carbon_periods per
       JOIN carbon_projects p ON (p.tenant_id, p.id) = (per.tenant_id, per.project_id)
       WHERE per.tenant_id = $1 AND per.id = $2`,
      [user.tenantId, report.period_id]
    );
    const grants = await assertCarbonAccess(client, user, ['VERIFIER'], { projectId: pRes.rows[0].project_id });
    const activeGrant = grants.find(
      (g) => g.capability === 'VERIFIER' && (!g.projectId || g.projectId === pRes.rows[0].project_id)
    );
    if (await tryReplayCarbonIdempotency(req, res)) return;
    assertIndependentVerifier({
      verifierActorId: user.id,
      verifierOrgRef: String(body.verifierOrgRef),
      projectProponentRef: pRes.rows[0].proponent_ref,
      reportSubmitterId: report.submitted_by ?? '',
      reportPreparerId: report.prepared_by,
    });

    if (body.reviewType === 'VALIDATION' && body.verifiedQuantity !== undefined) {
      await req.carbonCommitJson!(422, {
        error: 'Keputusan VALIDATION tidak boleh menetapkan kuantitas terverifikasi (verifiedQuantity).',
      });
      return;
    }

    if (body.reviewType === 'VERIFICATION') {
      try {
        assertReportTransition(report.status as CarbonReportStatus, body.decision as CarbonReportStatus);
      } catch (e) {
        await req.carbonCommitJson!(409, { error: e instanceof Error ? e.message : 'Transisi laporan tidak valid' });
        return;
      }
      if (body.decision === 'VERIFIED') {
        const openCrit = await client.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM carbon_corrective_actions
           WHERE tenant_id = $1 AND report_id = $2 AND severity = 'CRITICAL' AND status <> 'CLOSED'`,
          [user.tenantId, req.params.id]
        );
        if (Number(openCrit.rows[0]?.cnt ?? 0) > 0) {
          await req.carbonCommitJson!(409, { error: 'Tidak dapat memverifikasi: masih ada temuan CRITICAL belum ditutup' });
          return;
        }
        if (body.signedEvidenceId) {
          const evCheck = await client.query<{ status: string }>(
            `SELECT status FROM carbon_evidence WHERE tenant_id = $1 AND id = $2`,
            [user.tenantId, body.signedEvidenceId]
          );
          if (!evCheck.rowCount || !['SCANNED', 'ACCEPTED'].includes(evCheck.rows[0].status)) {
            await req.carbonCommitJson!(422, { error: 'Bukti tanda tangan verifikasi harus berstatus SCANNED atau ACCEPTED' });
            return;
          }
        }
      }
    }

    const id = randomUUID();
    const verifiedQty =
      body.reviewType === 'VERIFICATION' && body.decision === 'VERIFIED'
        ? (body.verifiedQuantity as string | undefined) ?? null
        : null;

    await client.query(
      `INSERT INTO carbon_reviews
         (tenant_id, id, report_id, verifier_actor_id, verifier_org_ref, review_type, decision, signed_ref, signed_evidence_id, summary, verified_quantity, verified_unit, grant_id, report_version, period_id, exception_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::numeric,$12,$13,$14,$15,$16)`,
      [
        user.tenantId,
        id,
        req.params.id,
        user.id,
        body.verifierOrgRef,
        body.reviewType,
        body.decision,
        body.signedRef ?? null,
        body.signedEvidenceId ?? null,
        body.summary,
        verifiedQty,
        body.verifiedUnit ?? 'tCO2e',
        activeGrant?.id ?? null,
        report.version,
        report.period_id,
        body.exceptionReason ?? null,
      ]
    );

    if (body.reviewType === 'VERIFICATION') {
      await client.query(
        `UPDATE carbon_mrv_reports SET status = $3, verified_at = CASE WHEN $3 = 'VERIFIED' THEN now() ELSE verified_at END, version = version + 1
         WHERE tenant_id = $1 AND id = $2`,
        [user.tenantId, req.params.id, body.decision]
      );
      if (body.decision === 'VERIFIED') {
        await client.query(`UPDATE carbon_periods SET status = 'VERIFIED', version = version + 1 WHERE tenant_id = $1 AND id = $2`, [
          user.tenantId,
          report.period_id,
        ]);
      }
    }

    await appendCarbonAudit(client, {
      tenantId: user.tenantId,
      projectId: pRes.rows[0].project_id,
      actorId: user.id,
      actorRole: 'VERIFIER',
      action: `${String(body.reviewType)}_${String(body.decision)}`,
      entityType: 'MRVReport',
      entityId: req.params.id,
      afterObj: { reviewType: body.reviewType, decision: body.decision, verifiedQuantity: verifiedQty },
      reason: String(body.summary),
      correlationId: req.correlationId!,
    });
    await req.carbonCommitJson!(201, {
      id,
      reportId: req.params.id,
      reviewType: body.reviewType,
      decision: body.decision,
      verifiedQuantity: verifiedQty,
    });
  })
);

carbonMrvRouter.get(
  '/reports/:id/export',
  carbonHandler(async (req, res) => {
    const client = req.carbonClient!;
    const user = req.user!;
    const rRes = await client.query(`SELECT * FROM carbon_mrv_reports WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      req.params.id,
    ]);
    if (!rRes.rowCount) {
      await req.carbonCommitJson!(404, { error: 'Laporan MRV tidak ditemukan' });
      return;
    }
    const report = rRes.rows[0];
    const pRes = await client.query<{ project_id: string }>(
      `SELECT project_id FROM carbon_periods WHERE tenant_id = $1 AND id = $2`,
      [user.tenantId, report.period_id]
    );
    const projectId = pRes.rows[0]?.project_id;
    await assertCarbonAccess(client, user, ['PROJECT_MANAGER', 'MRV_ANALYST', 'MRV_REVIEWER', 'VERIFIER'], {
      projectId,
    });
    const runRes = await client.query(`SELECT * FROM carbon_calc_runs WHERE tenant_id = $1 AND id = $2`, [
      user.tenantId,
      report.run_id,
    ]);
    const linesRes = await client.query<{
      category: string;
      parameter_code: string;
      expression: string;
      emission_value: string;
      unit: string;
      source_ref: string | null;
    }>(
      `SELECT category, parameter_code, expression, emission_value::text, unit, source_ref
       FROM carbon_calc_lines WHERE tenant_id = $1 AND run_id = $2`,
      [user.tenantId, report.run_id]
    );
    const findingsRes = await client.query(`SELECT * FROM carbon_corrective_actions WHERE tenant_id = $1 AND report_id = $2`, [
      user.tenantId,
      report.id,
    ]);
    const evRes = await client.query<{
      id: string;
      sha256: string | null;
      mime_type: string;
      captured_at: string | null;
      status: string;
    }>(
      `SELECT DISTINCT e.id, e.sha256, e.mime_type, e.captured_at::text, e.status
       FROM carbon_evidence e
       JOIN carbon_evidence_links l ON (l.tenant_id, l.evidence_id) = (e.tenant_id, e.id)
       WHERE e.tenant_id = $1
         AND (
           (l.target_type = 'MRV_REPORT' AND l.target_id = $2)
           OR (l.target_type = 'PROJECT' AND l.target_id = $3)
           OR (l.target_type = 'OBSERVATION' AND l.target_id IN (SELECT id::text FROM carbon_observations WHERE tenant_id = $1 AND period_id = $4))
         )
       ORDER BY e.id`,
      [user.tenantId, report.id, projectId ?? '', report.period_id]
    );
    const evidenceManifest = evRes.rows.map((e) => ({
      id: e.id,
      sha256: e.sha256,
      mimeType: e.mime_type,
      capturedAt: e.captured_at,
      status: e.status,
    }));

    const format = String(req.query.format ?? 'json');
    if (format === 'csv') {
      const csv = buildReportCsv(report.id, runRes.rows[0]?.input_hash ?? '', linesRes.rows);
      await req.carbonSendBuffer!(
        {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="mrv-report-${report.id}.csv"`,
        },
        Buffer.from(csv, 'utf8')
      );
      return;
    }
    const manifest = buildReportManifest({
      report,
      run: runRes.rows[0] ?? {},
      lines: linesRes.rows,
      findings: findingsRes.rows,
      evidenceManifest,
    });
    if (format === 'html') {
      const html = buildReportReviewHtml(manifest);
      await req.carbonSendBuffer!(
        {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
          'X-Content-Type-Options': 'nosniff',
        },
        Buffer.from(html, 'utf8')
      );
      return;
    }
    await req.carbonCommitJson!(200, manifest);
  })
);
