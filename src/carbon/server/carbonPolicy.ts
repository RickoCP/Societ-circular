export type FieldCheck = (v: unknown) => boolean;

export const isUuid: FieldCheck = (v) =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const isSafeId: FieldCheck = (v) => typeof v === 'string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(v);
export const isText: FieldCheck = (v) => typeof v === 'string' && v.length <= 2000;
export const isRequiredText: FieldCheck = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 2000;
export const isShortText: FieldCheck = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
export const isIsoDate: FieldCheck = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));
export const isIsoTimestamp: FieldCheck = (v) => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
export const isDecimalStr: FieldCheck = (v) => typeof v === 'string' && /^-?\d+(\.\d{1,9})?$/.test(v.trim());
export const isPosDecimalStr: FieldCheck = (v) => typeof v === 'string' && /^\d+(\.\d{1,9})?$/.test(v.trim()) && Number(v) > 0;
export const isIntStrOrNum: FieldCheck = (v) =>
  (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0) ||
  (typeof v === 'string' && /^\d{1,18}$/.test(v.trim()));
export const isPosInt: FieldCheck = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
export const isNonNegInt: FieldCheck = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
export const isBool: FieldCheck = (v) => typeof v === 'boolean';
export const isSha256: FieldCheck = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
export const isObj: FieldCheck = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export const oneOf = (...values: string[]): FieldCheck => (v) => typeof v === 'string' && values.includes(v);
export const arrOf = (check: FieldCheck, max = 100): FieldCheck => (v) =>
  Array.isArray(v) && v.length <= max && v.every(check);

/**
 * Strict whitelist payload validator rejecting unknown keys.
 */
export function assertBodySchema(
  body: unknown,
  rules: Record<string, FieldCheck>,
  required: string[]
): Record<string, unknown> {
  if (!isObj(body)) {
    const err = new Error('Payload JSON wajib berupa objek');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const obj = body as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!Object.hasOwn(rules, key)) {
      const err = new Error(`Field tidak diizinkan pada skema Carbon: ${key}`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    if (!rules[key](obj[key])) {
      const err = new Error(`Nilai field tidak valid: ${key}`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
  }
  for (const reqKey of required) {
    if (!Object.hasOwn(obj, reqKey) || obj[reqKey] === undefined) {
      const err = new Error(`Field wajib belum diisi: ${reqKey}`);
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
  }
  return obj;
}

export function parsePaginationLimit(raw: unknown, fallback = 50): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(100, n);
}
