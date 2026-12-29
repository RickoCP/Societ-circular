import type { CarbonEligibilityDecision, CarbonProjectType } from '../types.ts';

export interface EligibilityInput {
  projectType: CarbonProjectType;
  hasLegalProponent: boolean;
  hasActiveFacilityMapping: boolean;
  hasApprovedRights: boolean;
  totalRightsBps: number;
  hasRightsConflict: boolean;
  hasBaselineEvidence: boolean;
  hasAdditionalityConclusion: boolean;
  hasAcceptedMethodology: boolean;
  methodologyCoversProjectType: boolean;
  hasMonitoringPlan: boolean;
  b3Separated: boolean;
  hasSafeguardEvidence: boolean;
  isDemoData: boolean;
}

export interface EligibilityResult {
  decision: CarbonEligibilityDecision;
  passedGates: string[];
  blockingIssues: string[];
  warnings: string[];
  canEnterMrvCandidate: boolean;
}

const PILOT_TYPES = new Set<CarbonProjectType>(['COMPOST_AEROBIC']);

export function evaluateProjectEligibility(input: EligibilityInput): EligibilityResult {
  const passedGates: string[] = [];
  const blockingIssues: string[] = [];
  const warnings: string[] = [];

  if (input.isDemoData) {
    blockingIssues.push('Data demo/simulasi tidak dapat masuk seleksi resmi');
  }

  if (input.hasLegalProponent) passedGates.push('LEGAL_PROPONENT');
  else blockingIssues.push('Penanggung jawab hukum proyek belum ditetapkan');

  if (input.hasActiveFacilityMapping) passedGates.push('FACILITY_MAPPING');
  else blockingIssues.push('Fasilitas aktif belum memiliki mapping terverifikasi');

  if (input.hasApprovedRights && !input.hasRightsConflict && input.totalRightsBps > 0 && input.totalRightsBps <= 10000) {
    passedGates.push('CARBON_RIGHTS');
  } else {
    if (!input.hasApprovedRights) blockingIssues.push('Hak karbon belum disetujui (maker-checker)');
    if (input.hasRightsConflict) blockingIssues.push('Konflik/tumpang-tindih hak karbon terdeteksi');
    if (input.totalRightsBps <= 0 || input.totalRightsBps > 10000) {
      blockingIssues.push(`Total porsi hak karbon tidak valid (${input.totalRightsBps} bps; maks 10000 bps)`);
    }
  }

  if (input.hasBaselineEvidence && input.hasAdditionalityConclusion) passedGates.push('BASELINE_ADDITIONALITY');
  else blockingIssues.push('Bukti baseline dan/atau kesimpulan additionality belum lengkap');

  if (input.hasAcceptedMethodology && input.methodologyCoversProjectType) {
    passedGates.push('METHODOLOGY_ACCEPTED');
  } else {
    blockingIssues.push('Metodologi belum berstatus ACCEPTED atau tidak mencakup jenis proyek ini');
  }

  if (!PILOT_TYPES.has(input.projectType) && !input.methodologyCoversProjectType) {
    blockingIssues.push(`Jenis proyek ${input.projectType} belum memiliki cakupan metodologi yang disetujui (gate P3)`);
  } else if (!PILOT_TYPES.has(input.projectType)) {
    warnings.push(`Jenis proyek ${input.projectType} di luar pilot pengomposan — pastikan approval regulator dan verifikator`);
  }

  if (input.hasMonitoringPlan) passedGates.push('MONITORING_PLAN');
  else blockingIssues.push('Rencana monitoring (parameter, satuan, frekuensi) belum lengkap');

  if (input.b3Separated) passedGates.push('B3_SEPARATION');
  else blockingIssues.push('Pemisahan limbah B3 belum dikonfirmasi');

  if (input.hasSafeguardEvidence) passedGates.push('SAFEGUARDS');
  else warnings.push('Dokumentasi safeguard lingkungan/sosial & mekanisme pengaduan belum lengkap');

  const decision: CarbonEligibilityDecision = input.isDemoData || input.hasRightsConflict || !input.b3Separated
    ? 'NO_GO'
    : blockingIssues.length === 0
      ? 'GO'
      : 'HOLD';

  return {
    decision,
    passedGates,
    blockingIssues,
    warnings,
    canEnterMrvCandidate: decision === 'GO',
  };
}
