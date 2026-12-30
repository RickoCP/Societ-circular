import { DECIMAL_SCALE, parseDecimal } from '../domain/decimal.ts';

const SCALE = 10n ** BigInt(DECIMAL_SCALE);

/**
 * Exact integer Rupiah gross calculation using round-half-up on scaled decimal qty * priceRp.
 * Example: 6.000000000 * 100000 = 600000 Rp.
 */
export function computeExpectedGrossRp(qtyStr: string, agreedPriceRp: bigint): bigint {
  const scaledQty = parseDecimal(qtyStr);
  const numerator = scaledQty * agreedPriceRp;
  const half = SCALE / 2n;
  return numerator >= 0n ? (numerator + half) / SCALE : (numerator - half) / SCALE;
}

export interface TradeGrossReconciliation {
  ok: boolean;
  expectedGrossRp: string;
  reportedGrossRp: string;
  approvedAdjustmentsRp: string;
  differenceRp: string;
}

export function reconcileTradeGross(params: {
  qtyStr: string;
  agreedPriceRp: bigint;
  reportedGrossRp: bigint;
  approvedAdjustmentsRp: bigint;
}): TradeGrossReconciliation {
  const baseGross = computeExpectedGrossRp(params.qtyStr, params.agreedPriceRp);
  const expected = baseGross + params.approvedAdjustmentsRp;
  const diff = params.reportedGrossRp - expected;
  return {
    ok: diff === 0n,
    expectedGrossRp: expected.toString(),
    reportedGrossRp: params.reportedGrossRp.toString(),
    approvedAdjustmentsRp: params.approvedAdjustmentsRp.toString(),
    differenceRp: diff.toString(),
  };
}
