import type { CarbonClaimType } from '../types.ts';

export interface ClaimValidationInput {
  claimType: CarbonClaimType;
  retirementId?: string;
  retirementConfirmed?: boolean;
  existingRetiredClaimForSameRetirement?: boolean;
  existingActiveOffsetSameLotAndPeriod?: boolean;
}

export function validateClaimRequest(input: ClaimValidationInput): { ok: true; disclosureLabel: string } | { ok: false; error: string } {
  if (input.claimType === 'RETIRED_OFFSET') {
    if (!input.retirementId) {
      return { ok: false, error: 'Klaim offset wajib merujuk bukti retirement resmi' };
    }
    if (!input.retirementConfirmed) {
      return { ok: false, error: 'Retirement belum dikonfirmasi secara resmi' };
    }
    if (input.existingRetiredClaimForSameRetirement) {
      return { ok: false, error: 'Double claim diblokir: retirement ini sudah pernah diklaim sebagai offset' };
    }
    if (input.existingActiveOffsetSameLotAndPeriod) {
      return { ok: false, error: 'Double counting diblokir: lot dan periode yang sama sudah memiliki klaim offset aktif' };
    }
    return { ok: true, disclosureLabel: 'Klaim Offset (Retired Resmi)' };
  }
  if (input.claimType === 'REPORTING_ONLY') {
    return { ok: true, disclosureLabel: 'Pelaporan Dampak Internal (Bukan Kredit Offset)' };
  }
  return { ok: true, disclosureLabel: 'Pengungkapan Emisi Terhindari (Non-Offset)' };
}
