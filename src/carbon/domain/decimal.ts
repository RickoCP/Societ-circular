import { createHash } from 'node:crypto';

export const DECIMAL_SCALE = 9;
const SCALE_FACTOR = 10n ** BigInt(DECIMAL_SCALE);

/**
 * Exact 9-decimal fixed-point BigInt math for MRV/emissions/unit quantities.
 * Avoids floating-point rounding drift in ledgers and calculations.
 */
export function parseDecimal(raw: string | number | bigint): bigint {
  if (typeof raw === 'bigint') return raw * SCALE_FACTOR;
  const s = typeof raw === 'number' ? raw.toString() : raw.trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) {
    throw new Error(`Invalid decimal value: "${s}"`);
  }
  const neg = s.startsWith('-');
  const unsigned = neg ? s.slice(1) : s;
  const [intPart, fracPart = ''] = unsigned.split('.');
  if (fracPart.length > DECIMAL_SCALE) {
    throw new Error(`Decimal precision exceeds ${DECIMAL_SCALE} places: "${s}"`);
  }
  const padded = fracPart.padEnd(DECIMAL_SCALE, '0');
  const magnitude = BigInt(intPart) * SCALE_FACTOR + BigInt(padded);
  return neg ? -magnitude : magnitude;
}

export function formatDecimal(value: bigint, places = DECIMAL_SCALE): string {
  const neg = value < 0n;
  const abs = neg ? -value : value;
  const intPart = abs / SCALE_FACTOR;
  const fracRaw = (abs % SCALE_FACTOR).toString().padStart(DECIMAL_SCALE, '0');
  const fracPart = places <= 0 ? '' : fracRaw.slice(0, Math.min(places, DECIMAL_SCALE));
  const prefix = neg && abs !== 0n ? '-' : '';
  return fracPart.length > 0 ? `${prefix}${intPart}.${fracPart}` : `${prefix}${intPart}`;
}

export function addDec(a: bigint, b: bigint): bigint {
  return a + b;
}

export function subDec(a: bigint, b: bigint): bigint {
  return a - b;
}

export function mulDec(a: bigint, b: bigint): bigint {
  const prod = a * b;
  // Half-away-from-zero rounding to preserve exact decimal expectations
  if (prod >= 0n) return (prod + SCALE_FACTOR / 2n) / SCALE_FACTOR;
  return -((-prod + SCALE_FACTOR / 2n) / SCALE_FACTOR);
}

export function divDec(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new Error('Division by zero in decimal math');
  const neg = (a < 0n) !== (b < 0n);
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  const scaled = absA * SCALE_FACTOR;
  const q = (scaled + absB / 2n) / absB;
  return neg && q !== 0n ? -q : q;
}

export function cmpDec(a: bigint, b: bigint): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function maxZeroDec(a: bigint): bigint {
  return a > 0n ? a : 0n;
}

export function kgToGramsExact(kg: number | string): bigint {
  const scaled = parseDecimal(kg);
  if (scaled < 0n) throw new Error('Weight cannot be negative');
  // 1 kg = 1000 g => shift by 1000 / SCALE_FACTOR
  const thousand = scaled * 1000n;
  if (thousand % SCALE_FACTOR !== 0n) {
    throw new Error(`Weight precision finer than 1 gram: "${kg}"`);
  }
  return thousand / SCALE_FACTOR;
}

export function gramsToKgString(grams: bigint): string {
  const neg = grams < 0n;
  const abs = neg ? -grams : grams;
  const intPart = abs / 1000n;
  const fracPart = (abs % 1000n).toString().padStart(3, '0');
  return `${neg && abs !== 0n ? '-' : ''}${intPart}.${fracPart}`;
}

export function gramsToTonsDec(grams: bigint): bigint {
  // 1 ton = 1,000,000 grams
  return (grams * SCALE_FACTOR) / 1_000_000n;
}

export function canonicalJson(value: unknown): string {
  const normalize = (x: unknown): unknown => {
    if (typeof x === 'bigint') return x.toString();
    if (Array.isArray(x)) return x.map(normalize);
    if (x && typeof x === 'object') {
      const entries = Object.entries(x as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, normalize(v)]);
      return Object.fromEntries(entries);
    }
    return x;
  };
  return JSON.stringify(normalize(value));
}

export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Prevents spreadsheet formula injection (CWE-1236) in exported CSV cells.
 */
export function sanitizeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}
