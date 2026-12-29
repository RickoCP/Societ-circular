import { divDec, mulDec, parseDecimal } from './decimal.ts';

export type CarbonUnit =
  | 'g'
  | 'kg'
  | 'ton'
  | 'kWh'
  | 'L'
  | 'km'
  | 'tkm'
  | 'm3'
  | 'tCO2e'
  | 'degC'
  | '%'
  | 'tCO2e/ton'
  | 'tCO2e/kWh'
  | 'tCO2e/L';

const MASS_TO_TON_FACTOR: Record<string, string> = {
  g: '0.000001',
  kg: '0.001',
  ton: '1',
};

const DIMENSION_OF: Record<string, string> = {
  g: 'MASS',
  kg: 'MASS',
  ton: 'MASS',
  kWh: 'ENERGY',
  L: 'VOLUME_LIQUID',
  m3: 'VOLUME_GAS',
  km: 'DISTANCE',
  tkm: 'TRANSPORT_WORK',
  tCO2e: 'EMISSION',
  degC: 'TEMPERATURE',
  '%': 'PERCENT',
  'tCO2e/ton': 'FACTOR_MASS',
  'tCO2e/kWh': 'FACTOR_ENERGY',
  'tCO2e/L': 'FACTOR_LIQUID',
};

export function isSupportedUnit(unit: string): unit is CarbonUnit {
  return Object.hasOwn(DIMENSION_OF, unit);
}

export function assertUnitDimensionCompatible(actualUnit: string, expectedUnit: string): void {
  if (!isSupportedUnit(actualUnit) || !isSupportedUnit(expectedUnit)) {
    throw new Error(`Satuan tidak dikenal atau tidak didukung: ${actualUnit} / ${expectedUnit}`);
  }
  if (DIMENSION_OF[actualUnit] !== DIMENSION_OF[expectedUnit]) {
    throw new Error(`Konversi satuan tidak valid lintas dimensi: ${actualUnit} -> ${expectedUnit}`);
  }
}

export function convertQuantity(value: string | bigint, fromUnit: string, toUnit: string): bigint {
  assertUnitDimensionCompatible(fromUnit, toUnit);
  const val = typeof value === 'bigint' ? value : parseDecimal(value);
  if (fromUnit === toUnit) return val;
  if (DIMENSION_OF[fromUnit] === 'MASS') {
    const inTons = mulDec(val, parseDecimal(MASS_TO_TON_FACTOR[fromUnit]));
    return divDec(inTons, parseDecimal(MASS_TO_TON_FACTOR[toUnit]));
  }
  throw new Error(`Konversi satuan belum diizinkan: ${fromUnit} -> ${toUnit}`);
}

export function checkFactorMatch(
  activityUnit: string,
  factorUnit: string
): { normalizedActivityUnit: CarbonUnit } {
  if (factorUnit === 'tCO2e/ton' && DIMENSION_OF[activityUnit] === 'MASS') {
    return { normalizedActivityUnit: 'ton' };
  }
  if (factorUnit === 'tCO2e/kWh' && activityUnit === 'kWh') {
    return { normalizedActivityUnit: 'kWh' };
  }
  if (factorUnit === 'tCO2e/L' && activityUnit === 'L') {
    return { normalizedActivityUnit: 'L' };
  }
  throw new Error(`Dimensi faktor (${factorUnit}) tidak cocok dengan satuan aktivitas (${activityUnit})`);
}
