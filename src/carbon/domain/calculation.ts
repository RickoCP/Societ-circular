import type { CarbonCalcLine, CarbonCalcMode, CarbonVersionStatus } from '../types.ts';
import {
  addDec,
  canonicalJson,
  formatDecimal,
  maxZeroDec,
  mulDec,
  parseDecimal,
  sha256Hex,
  subDec,
} from './decimal.ts';
import { checkFactorMatch, convertQuantity } from './methodology.ts';

export const CARBON_ENGINE_VERSION = 'carbon-engine-1.0.0';

export interface CalcFactorEntry {
  parameterCode: string;
  value: string;
  unit: string;
  referenceDoc: string;
}

export interface CalcActivityLineInput {
  category: 'BE' | 'PE' | 'LE' | 'DEDUCTION';
  parameterCode: string;
  /** Either direct tCO2e emission line (e.g. reference/sandbox fixture) OR activity * factor */
  directEmissionTco2e?: string;
  activityValue?: string;
  activityUnit?: string;
  factorCode?: string;
  sourceRef?: string;
}

export interface CalculationInput {
  periodId: string;
  projectVersionId: string;
  methodologyVersionId: string;
  methodologyStatus: CarbonVersionStatus;
  baselineId: string | null;
  baselineStatus?: string;
  factorSetId: string;
  factorSetStatus: CarbonVersionStatus;
  factorSetIsSandbox: boolean;
  rightsApproved: boolean;
  periodFrozen: boolean;
  hasCriticalQaFindings: boolean;
  hasExcludedOrDemoSources: boolean;
  mode: CarbonCalcMode;
  factors: CalcFactorEntry[];
  activities: CalcActivityLineInput[];
  excludedLots?: string[];
}

export interface CalculationResult {
  engineVersion: string;
  mode: CarbonCalcMode;
  inputHash: string;
  status: 'COMPLETED' | 'BLOCKED';
  baselineEmissions: string;
  projectEmissions: string;
  leakageEmissions: string;
  grossReduction: string;
  deductions: string;
  netReduction: string;
  candidateCreditQty: string;
  calcLines: CarbonCalcLine[];
  blockingFindings: string[];
  excludedLots: string[];
  watermark: string | null;
}

/**
 * Deterministic, decimal-exact emission reduction calculator.
 * Never fabricates default emission factors; missing factors block execution.
 * Preserves negative net ER without clipping individual lines.
 */
export function calculateEmissions(input: CalculationInput): CalculationResult {
  const blockingFindings: string[] = [];

  if (input.mode === 'MRV_CANDIDATE') {
    if (input.methodologyStatus !== 'APPROVED') {
      blockingFindings.push('Metodologi belum berstatus APPROVED untuk mode MRV_CANDIDATE');
    }
    if (input.factorSetStatus !== 'APPROVED' || input.factorSetIsSandbox) {
      blockingFindings.push('Factor set belum APPROVED atau masih bersifat sandbox');
    }
    if (!input.baselineId || !['APPROVED', 'LOCKED'].includes(input.baselineStatus ?? '')) {
      blockingFindings.push('Baseline belum dikunci/disetujui');
    }
    if (!input.rightsApproved) {
      blockingFindings.push('Hak karbon proyek belum disetujui');
    }
    if (!input.periodFrozen) {
      blockingFindings.push('Periode monitoring belum berstatus FROZEN');
    }
    if (input.hasCriticalQaFindings) {
      blockingFindings.push('Masih terdapat temuan QA berstatus CRITICAL');
    }
    if (input.hasExcludedOrDemoSources) {
      blockingFindings.push('Sumber demo/seed/B3/excluded terdeteksi pada input MRV');
    }
  }

  const factorMap = new Map<string, CalcFactorEntry>();
  for (const f of [...input.factors].sort((a, b) => a.parameterCode.localeCompare(b.parameterCode))) {
    factorMap.set(f.parameterCode, f);
  }

  const sortedActivities = [...input.activities].sort((a, b) =>
    `${a.category}:${a.parameterCode}:${a.sourceRef ?? ''}`.localeCompare(
      `${b.category}:${b.parameterCode}:${b.sourceRef ?? ''}`
    )
  );

  const inputHash = sha256Hex(
    canonicalJson({
      engineVersion: CARBON_ENGINE_VERSION,
      periodId: input.periodId,
      projectVersionId: input.projectVersionId,
      methodologyVersionId: input.methodologyVersionId,
      baselineId: input.baselineId,
      factorSetId: input.factorSetId,
      mode: input.mode,
      factors: [...factorMap.values()],
      activities: sortedActivities,
      excludedLots: [...(input.excludedLots ?? [])].sort(),
    })
  );

  let be = 0n;
  let pe = 0n;
  let le = 0n;
  let deductions = 0n;
  const calcLines: CarbonCalcLine[] = [];

  for (const act of sortedActivities) {
    let emissionVal: bigint | null = null;
    let expression = '';
    let resolvedInputs: Record<string, string> = {};

    if (act.directEmissionTco2e !== undefined) {
      emissionVal = parseDecimal(act.directEmissionTco2e);
      expression = `direct(${act.parameterCode})`;
      resolvedInputs = { directEmissionTco2e: formatDecimal(emissionVal) };
    } else if (act.activityValue !== undefined && act.activityUnit && act.factorCode) {
      const factor = factorMap.get(act.factorCode);
      if (!factor) {
        blockingFindings.push(`Faktor emisi tidak ditemukan untuk ${act.factorCode} (aktivitas ${act.parameterCode})`);
        continue;
      }
      try {
        const { normalizedActivityUnit } = checkFactorMatch(act.activityUnit, factor.unit);
        const normalizedQty = convertQuantity(act.activityValue, act.activityUnit, normalizedActivityUnit);
        const factorVal = parseDecimal(factor.value);
        emissionVal = mulDec(normalizedQty, factorVal);
        expression = `${act.parameterCode} [${normalizedActivityUnit}] * ${act.factorCode} [${factor.unit}]`;
        resolvedInputs = {
          activityRaw: `${act.activityValue} ${act.activityUnit}`,
          activityNormalized: `${formatDecimal(normalizedQty)} ${normalizedActivityUnit}`,
          factorCode: factor.parameterCode,
          factorValue: `${factor.value} ${factor.unit}`,
          factorRef: factor.referenceDoc,
        };
      } catch (e) {
        blockingFindings.push(
          `Gagal menghitung ${act.parameterCode}: ${e instanceof Error ? e.message : 'konversi tidak valid'}`
        );
        continue;
      }
    } else {
      blockingFindings.push(`Input aktivitas ${act.parameterCode} tidak lengkap (memerlukan nilai, satuan, dan kode faktor)`);
      continue;
    }

    if (emissionVal === null) continue;
    if (act.category === 'BE') be = addDec(be, emissionVal);
    else if (act.category === 'PE') pe = addDec(pe, emissionVal);
    else if (act.category === 'LE') le = addDec(le, emissionVal);
    else deductions = addDec(deductions, emissionVal);

    calcLines.push({
      category: act.category,
      parameterCode: act.parameterCode,
      expression,
      resolvedInputs,
      emissionValue: formatDecimal(emissionVal),
      unit: 'tCO2e',
      sourceRef: act.sourceRef,
    });
  }

  const grossReduction = subDec(subDec(be, pe), le);
  const netReduction = subDec(grossReduction, deductions);
  const candidateCredit = maxZeroDec(netReduction);
  const blocked = blockingFindings.length > 0;

  return {
    engineVersion: CARBON_ENGINE_VERSION,
    mode: input.mode,
    inputHash,
    status: blocked ? 'BLOCKED' : 'COMPLETED',
    baselineEmissions: formatDecimal(be),
    projectEmissions: formatDecimal(pe),
    leakageEmissions: formatDecimal(le),
    grossReduction: formatDecimal(grossReduction),
    deductions: formatDecimal(deductions),
    netReduction: formatDecimal(netReduction),
    candidateCreditQty: blocked ? '0.000000000' : formatDecimal(candidateCredit),
    calcLines,
    blockingFindings,
    excludedLots: input.excludedLots ?? [],
    watermark:
      input.mode === 'SANDBOX'
        ? 'SIMULASI / SANDBOX — BUKAN ESTIMASI RESMI DAN TIDAK DAPAT DITERBITKAN MENJADI KREDIT'
        : null,
  };
}
