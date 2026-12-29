import type { CarbonBenefitShareResult, CarbonBenefitSplit } from '../types.ts';

export const TOTAL_BASIS_POINTS = 10000;

export function validateBenefitSplits(splits: CarbonBenefitSplit[]): void {
  if (!Array.isArray(splits) || splits.length === 0) {
    throw new Error('Aturan bagi hasil wajib memiliki minimal satu pihak');
  }
  const seen = new Set<string>();
  let total = 0;
  for (const s of splits) {
    if (!s.partyId || !s.partyName) throw new Error('ID dan nama pihak wajib diisi');
    if (seen.has(s.partyId)) throw new Error(`Pihak duplikat pada aturan bagi hasil: ${s.partyId}`);
    seen.add(s.partyId);
    if (!Number.isInteger(s.basisPoints) || s.basisPoints < 0 || s.basisPoints > TOTAL_BASIS_POINTS) {
      throw new Error(`Basis points tidak valid untuk ${s.partyId}: ${s.basisPoints}`);
    }
    total += s.basisPoints;
  }
  if (total !== TOTAL_BASIS_POINTS) {
    throw new Error(`Total basis points wajib tepat ${TOTAL_BASIS_POINTS}, ditemukan ${total}`);
  }
}

/**
 * Largest-remainder integer Rupiah allocation with deterministic tie-breaking
 * (higher bps, then lexical partyId). Guarantees sum(amounts) === distributableRp.
 */
export function allocateRevenueRp(
  distributableRp: bigint,
  splits: CarbonBenefitSplit[]
): CarbonBenefitShareResult[] {
  if (distributableRp < 0n) {
    throw new Error('Nilai yang didistribusikan tidak boleh negatif');
  }
  validateBenefitSplits(splits);

  const bpsTotal = BigInt(TOTAL_BASIS_POINTS);
  const rows = splits.map((s) => {
    const numerator = distributableRp * BigInt(s.basisPoints);
    const floorAmt = numerator / bpsTotal;
    const remainder = numerator % bpsTotal;
    return { split: s, floorAmt, remainder };
  });

  const sumFloor = rows.reduce((acc, r) => acc + r.floorAmt, 0n);
  let left = distributableRp - sumFloor;

  const order = [...rows].sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    if (a.split.basisPoints !== b.split.basisPoints) return b.split.basisPoints - a.split.basisPoints;
    return a.split.partyId.localeCompare(b.split.partyId);
  });

  const bonus = new Map<string, bigint>();
  for (let i = 0; left > 0n && i < order.length; i++, left -= 1n) {
    bonus.set(order[i].split.partyId, 1n);
  }

  return rows.map((r) => ({
    ...r.split,
    amountRp: (r.floorAmt + (bonus.get(r.split.partyId) ?? 0n)).toString(),
  }));
}
