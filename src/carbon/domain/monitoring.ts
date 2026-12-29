import type { CarbonQaFindingInput } from '../types.ts';
import { parseDecimal } from './decimal.ts';
import { isSupportedUnit } from './methodology.ts';

export interface ObservationValidationInput {
  parameterCode: string;
  value: string;
  unit: string;
  observedAt: string;
  periodStart: string;
  periodEnd: string;
  now?: Date;
  deviceStatus?: 'UNCALIBRATED' | 'VALID' | 'EXPIRED' | 'REVOKED';
  calibrationValidFrom?: string;
  calibrationValidTo?: string;
  calibrationRequired?: boolean;
  deviceCounter?: number;
  lastDeviceCounter?: number;
  allowedUnits?: string[];
  minAllowed?: string;
  maxAllowed?: string;
}

export interface ObservationValidationResult {
  ok: boolean;
  quarantine: boolean;
  reason?: string;
}

export function validateObservation(input: ObservationValidationInput): ObservationValidationResult {
  if (!input.parameterCode || !/^[A-Z0-9_]{2,64}$/.test(input.parameterCode)) {
    return { ok: false, quarantine: false, reason: 'Kode parameter tidak valid' };
  }
  if (!isSupportedUnit(input.unit)) {
    return { ok: false, quarantine: false, reason: `Satuan tidak didukung: ${input.unit}` };
  }
  if (input.allowedUnits && input.allowedUnits.length > 0 && !input.allowedUnits.includes(input.unit)) {
    return { ok: false, quarantine: true, reason: `Satuan ${input.unit} tidak diizinkan oleh perangkat` };
  }

  let parsed: bigint;
  try {
    parsed = parseDecimal(input.value);
  } catch {
    return { ok: false, quarantine: false, reason: 'Nilai desimal tidak valid' };
  }

  const obsTime = Date.parse(input.observedAt);
  if (!Number.isFinite(obsTime)) {
    return { ok: false, quarantine: false, reason: 'Timestamp observasi tidak valid' };
  }
  const nowMs = (input.now ?? new Date()).getTime();
  if (obsTime > nowMs + 5 * 60_000) {
    return { ok: false, quarantine: false, reason: 'Timestamp observasi tidak boleh di masa depan' };
  }

  const startMs = Date.parse(`${input.periodStart}T00:00:00Z`);
  const endMs = Date.parse(`${input.periodEnd}T23:59:59Z`);
  if (Number.isFinite(startMs) && Number.isFinite(endMs) && (obsTime < startMs || obsTime > endMs)) {
    return { ok: false, quarantine: false, reason: 'Timestamp observasi berada di luar periode monitoring' };
  }

  if (input.deviceStatus === 'REVOKED') {
    return { ok: false, quarantine: true, reason: 'Perangkat telah dicabut (REVOKED)' };
  }
  if (input.calibrationRequired) {
    if (input.deviceStatus !== 'VALID') {
      return { ok: false, quarantine: true, reason: `Kalibrasi perangkat tidak valid (${input.deviceStatus ?? 'MISSING'})` };
    }
    if (input.calibrationValidFrom && input.calibrationValidTo) {
      const obsDate = new Date(obsTime).toISOString().slice(0, 10);
      if (obsDate < input.calibrationValidFrom || obsDate > input.calibrationValidTo) {
        return { ok: false, quarantine: true, reason: 'Tanggal pengukuran di luar masa berlaku sertifikat kalibrasi' };
      }
    }
  }

  if (input.deviceCounter !== undefined && input.lastDeviceCounter !== undefined) {
    if (!Number.isInteger(input.deviceCounter) || input.deviceCounter <= input.lastDeviceCounter) {
      return { ok: false, quarantine: true, reason: 'Counter perangkat tidak monotonik (indikasi replay)' };
    }
  }

  if (input.minAllowed !== undefined && parsed < parseDecimal(input.minAllowed)) {
    return { ok: false, quarantine: true, reason: `Nilai di bawah batas minimum (${input.minAllowed})` };
  }
  if (input.maxAllowed !== undefined && parsed > parseDecimal(input.maxAllowed)) {
    return { ok: false, quarantine: true, reason: `Nilai di atas batas maksimum (${input.maxAllowed})` };
  }

  // Generic sanity bounds for physical sensors
  if (input.unit === '%' && (parsed < 0n || parsed > parseDecimal('100'))) {
    return { ok: false, quarantine: true, reason: 'Persentase di luar rentang 0–100%' };
  }
  if (['kg', 'g', 'ton', 'kWh', 'L', 'km', 'tkm', 'm3'].includes(input.unit) && parsed < 0n) {
    return { ok: false, quarantine: false, reason: 'Kuantitas fisik tidak boleh negatif' };
  }

  return { ok: true, quarantine: false };
}

export interface PeriodQaInput {
  mandatoryParameters: string[];
  observations: Array<{
    parameterCode: string;
    status: string;
    qualityStatus: string;
    hasEvidence: boolean;
  }>;
  openUnresolvedDiscrepancies?: number;
}

export function evaluatePeriodQa(input: PeriodQaInput): {
  findings: CarbonQaFindingInput[];
  completenessPct: number;
  canFreeze: boolean;
} {
  const findings: CarbonQaFindingInput[] = [];
  const acceptedParams = new Set(
    input.observations
      .filter((o) => o.status === 'ACCEPTED' || o.qualityStatus === 'APPROVED')
      .map((o) => o.parameterCode)
  );

  let covered = 0;
  for (const param of input.mandatoryParameters) {
    if (acceptedParams.has(param)) {
      covered++;
    } else {
      findings.push({
        severity: 'CRITICAL',
        ruleCode: 'MISSING_MANDATORY_PARAMETER',
        sourceRef: param,
        message: `Parameter wajib ${param} belum memiliki observasi yang disetujui QA`,
      });
    }
  }

  const quarantined = input.observations.filter((o) => o.qualityStatus === 'QUARANTINED').length;
  if (quarantined > 0) {
    findings.push({
      severity: 'MAJOR',
      ruleCode: 'QUARANTINED_OBSERVATIONS',
      message: `${quarantined} observasi masih dalam status karantina dan perlu peninjauan`,
    });
  }

  const unreviewed = input.observations.filter((o) => o.qualityStatus === 'UNREVIEWED' && o.status !== 'SUPERSEDED').length;
  if (unreviewed > 0) {
    findings.push({
      severity: 'CRITICAL',
      ruleCode: 'UNREVIEWED_OBSERVATIONS',
      message: `${unreviewed} observasi belum ditinjau QA`,
    });
  }

  const missingEvidence = input.observations.filter((o) => !o.hasEvidence && o.status !== 'SUPERSEDED').length;
  if (missingEvidence > 0) {
    findings.push({
      severity: 'MAJOR',
      ruleCode: 'MISSING_OBSERVATION_EVIDENCE',
      message: `${missingEvidence} observasi belum memiliki lampiran bukti`,
    });
  }

  if ((input.openUnresolvedDiscrepancies ?? 0) > 0) {
    findings.push({
      severity: 'CRITICAL',
      ruleCode: 'UNRESOLVED_MASS_DISCREPANCY',
      message: `${input.openUnresolvedDiscrepancies} diskrepansi neraca massa belum diselesaikan`,
    });
  }

  const totalMandatory = input.mandatoryParameters.length;
  const completenessPct = totalMandatory === 0 ? 100 : Math.round((covered / totalMandatory) * 100);
  const canFreeze = !findings.some((f) => f.severity === 'CRITICAL');
  return { findings, completenessPct, canFreeze };
}
