export function validateSettlementMath(params: {
  grossRp: bigint;
  feeRp: bigint;
  taxRp: bigint;
  netRp: bigint;
}): { ok: true } | { ok: false; error: string } {
  const { grossRp, feeRp, taxRp, netRp } = params;
  if (grossRp < 0n || feeRp < 0n || taxRp < 0n || netRp < 0n) {
    return { ok: false, error: 'Nominal settlement tidak boleh negatif' };
  }
  const expectedNet = grossRp - feeRp - taxRp;
  if (expectedNet < 0n) {
    return { ok: false, error: 'Biaya dan pajak melebihi nilai bruto settlement' };
  }
  if (netRp !== expectedNet) {
    return {
      ok: false,
      error: `Ketidaksesuaian settlement: net ${netRp.toString()} !== gross - fee - tax (${expectedNet.toString()})`,
    };
  }
  return { ok: true };
}
