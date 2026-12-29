import type { CarbonUnitBalance, CarbonUnitLotStatus, CarbonUnitMovementType } from '../types.ts';
import { addDec, formatDecimal, parseDecimal, subDec } from './decimal.ts';

export function assertBalanceInvariant(bal: CarbonUnitBalance): void {
  const original = parseDecimal(bal.originalQty);
  const available = parseDecimal(bal.availableQty);
  const reserved = parseDecimal(bal.reservedQty);
  const transferred = parseDecimal(bal.transferredQty);
  const retired = parseDecimal(bal.retiredQty);
  const revoked = parseDecimal(bal.revokedQty);

  if (original <= 0n || available < 0n || reserved < 0n || transferred < 0n || retired < 0n || revoked < 0n) {
    throw new Error('Invariant ledger unit gagal: saldo negatif terdeteksi');
  }
  const sum = available + reserved + transferred + retired + revoked;
  if (sum !== original) {
    throw new Error(
      `Invariant ledger unit gagal: total ${formatDecimal(sum)} !== original ${formatDecimal(original)}`
    );
  }
}

function deriveStatus(
  available: bigint,
  reserved: bigint,
  revoked: bigint,
  original: bigint,
  current: CarbonUnitLotStatus
): CarbonUnitLotStatus {
  if (current === 'FROZEN' || current === 'DISPUTED') return current;
  if (revoked === original) return 'REVOKED';
  if (available === 0n && reserved === 0n) return 'DEPLETED';
  if (available === 0n && reserved > 0n) return 'RESERVED';
  return 'AVAILABLE';
}

/**
 * Pure append-only unit ledger transition reducer.
 * - TRANSFER_OUT_FROM_RESERVE consumes reserved_qty into transferred_qty WITHOUT double subtracting available_qty.
 * - Retired/revoked units are terminal and cannot be reserved, listed, or transferred.
 */
export function applyUnitMovement(
  current: CarbonUnitBalance,
  movementType: CarbonUnitMovementType,
  rawQty: string
): CarbonUnitBalance {
  assertBalanceInvariant(current);
  const qty = parseDecimal(rawQty);
  if (qty < 0n || (qty === 0n && !['FREEZE', 'UNFREEZE'].includes(movementType))) {
    throw new Error('Kuantitas pergerakan unit harus positif');
  }

  let original = parseDecimal(current.originalQty);
  let available = parseDecimal(current.availableQty);
  let reserved = parseDecimal(current.reservedQty);
  let transferred = parseDecimal(current.transferredQty);
  let retired = parseDecimal(current.retiredQty);
  let revoked = parseDecimal(current.revokedQty);
  let status: CarbonUnitLotStatus = current.status;

  if (status === 'REVOKED' && movementType !== 'UNFREEZE') {
    throw new Error('Unit lot sudah berstatus REVOKED');
  }
  if ((status === 'FROZEN' || status === 'DISPUTED') && !['UNFREEZE', 'REVOKE'].includes(movementType)) {
    throw new Error(`Unit lot berstatus ${status}: pergerakan ${movementType} diblokir`);
  }

function ledgerConflict(message: string): never {
  const err = new Error(message) as Error & { statusCode?: number };
  err.statusCode = 409;
  throw err;
}

  switch (movementType) {
    case 'ISSUE_IN':
      ledgerConflict('ISSUE_IN hanya digunakan saat inisialisasi lot baru dari penerbitan resmi');
    case 'RESERVE':
      if (qty > available) ledgerConflict('Saldo tersedia tidak cukup untuk reservasi');
      available = subDec(available, qty);
      reserved = addDec(reserved, qty);
      break;
    case 'RELEASE_RESERVE':
      if (qty > reserved) ledgerConflict('Saldo reservasi tidak cukup untuk dilepas');
      reserved = subDec(reserved, qty);
      available = addDec(available, qty);
      break;
    case 'TRANSFER_OUT_FROM_RESERVE':
      if (qty > reserved) ledgerConflict('Saldo reservasi tidak cukup untuk transfer keluar');
      reserved = subDec(reserved, qty);
      transferred = addDec(transferred, qty);
      break;
    case 'TRANSFER_OUT':
      if (qty > available) ledgerConflict('Saldo tersedia tidak cukup untuk transfer keluar');
      available = subDec(available, qty);
      transferred = addDec(transferred, qty);
      break;
    case 'RETIRE':
      if (qty > available) ledgerConflict('Saldo tersedia tidak cukup untuk retirement (unit retired bersifat terminal)');
      available = subDec(available, qty);
      retired = addDec(retired, qty);
      break;
    case 'REVOKE':
      if (qty > available) {
        const fromReserve = qty - available;
        if (fromReserve > reserved) {
          ledgerConflict('Saldo tersedia + reservasi tidak cukup untuk pencabutan resmi');
        }
        available = 0n;
        reserved = subDec(reserved, fromReserve);
      } else {
        available = subDec(available, qty);
      }
      revoked = addDec(revoked, qty);
      break;
    case 'FREEZE':
      status = 'FROZEN';
      break;
    case 'UNFREEZE':
      status = 'AVAILABLE';
      break;
  }

  const next: CarbonUnitBalance = {
    originalQty: formatDecimal(original),
    availableQty: formatDecimal(available),
    reservedQty: formatDecimal(reserved),
    transferredQty: formatDecimal(transferred),
    retiredQty: formatDecimal(retired),
    revokedQty: formatDecimal(revoked),
    status: deriveStatus(available, reserved, revoked, original, status),
  };
  assertBalanceInvariant(next);
  return next;
}
