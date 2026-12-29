import type { CarbonHistoricalClass, CarbonQaFindingInput, CarbonSourceKind } from '../types.ts';
import { kgToGramsExact, sha256Hex, canonicalJson } from './decimal.ts';

export function computeNetWeightGrams(grossKg: number | string, tareKg: number | string): bigint {
  const grossG = kgToGramsExact(grossKg);
  const tareG = kgToGramsExact(tareKg);
  if (tareG < 0n || grossG < 0n) {
    throw new Error('Gross dan tare tidak boleh negatif');
  }
  if (tareG > grossG) {
    throw new Error('Tare tidak boleh melebihi gross');
  }
  return grossG - tareG;
}

export function buildPhysicalLotKey(params: {
  tenantId: string;
  facilityId: string;
  sourceKind: CarbonSourceKind;
  sourceId: string;
  linkedPhysicalKey?: string;
}): string {
  if (params.linkedPhysicalKey && params.linkedPhysicalKey.trim()) {
    return params.linkedPhysicalKey.trim();
  }
  const digest = sha256Hex(
    canonicalJson({
      tenantId: params.tenantId,
      facilityId: params.facilityId,
      sourceKind: params.sourceKind,
      sourceId: params.sourceId,
    })
  ).slice(0, 24);
  return `lot_${digest}`;
}

export interface StreamRecord {
  sourceKind: 'WEIGHING' | 'BANK_DEPOSIT';
  sourceId: string;
  quantityGram: bigint;
  physicalLotKey: string;
  mixedSourceUnresolved?: boolean;
}

export interface DedupeResult {
  countedLots: { physicalLotKey: string; primarySourceId: string; sourceKind: string; quantityGram: bigint }[];
  duplicateRefs: { sourceId: string; sourceKind: string; physicalLotKey: string; reason: string }[];
  ineligibleRefs: { sourceId: string; sourceKind: string; reason: string }[];
  totalUniqueGram: bigint;
}

/**
 * Ensures e.g. a 100kg truck load later logged as a 100kg bank deposit sharing
 * the same physical_lot_key is counted only ONCE, never 200kg.
 */
export function deduplicatePhysicalStreams(records: StreamRecord[]): DedupeResult {
  const seen = new Map<string, StreamRecord>();
  const countedLots: DedupeResult['countedLots'] = [];
  const duplicateRefs: DedupeResult['duplicateRefs'] = [];
  const ineligibleRefs: DedupeResult['ineligibleRefs'] = [];
  let totalUniqueGram = 0n;

  for (const rec of records) {
    if (rec.mixedSourceUnresolved) {
      ineligibleRefs.push({
        sourceId: rec.sourceId,
        sourceKind: rec.sourceKind,
        reason: 'Sumber campuran belum terurai — tidak layak sampai bukti lengkap',
      });
      continue;
    }
    const existing = seen.get(rec.physicalLotKey);
    if (existing) {
      duplicateRefs.push({
        sourceId: rec.sourceId,
        sourceKind: rec.sourceKind,
        physicalLotKey: rec.physicalLotKey,
        reason: `Duplikat kuantitas fisik dengan ${existing.sourceKind}:${existing.sourceId}`,
      });
      continue;
    }
    seen.set(rec.physicalLotKey, rec);
    countedLots.push({
      physicalLotKey: rec.physicalLotKey,
      primarySourceId: rec.sourceId,
      sourceKind: rec.sourceKind,
      quantityGram: rec.quantityGram,
    });
    totalUniqueGram += rec.quantityGram;
  }

  return { countedLots, duplicateRefs, ineligibleRefs, totalUniqueGram };
}

export function validateLotAllocation(
  lotQuantityGram: bigint,
  activeAllocatedGram: bigint,
  requestedGram: bigint
): { ok: true; remainingAfterGram: bigint } | { ok: false; error: string } {
  if (lotQuantityGram < 0n || activeAllocatedGram < 0n) {
    return { ok: false, error: 'Kuantitas lot atau alokasi tidak valid' };
  }
  if (requestedGram <= 0n) {
    return { ok: false, error: 'Alokasi harus lebih besar dari 0 gram' };
  }
  if (activeAllocatedGram + requestedGram > lotQuantityGram) {
    const available = lotQuantityGram - activeAllocatedGram;
    return {
      ok: false,
      error: `Alokasi melebihi stok lot (tersedia ${available.toString()} gram, diminta ${requestedGram.toString()} gram)`,
    };
  }
  return { ok: true, remainingAfterGram: lotQuantityGram - activeAllocatedGram - requestedGram };
}

export interface MassBalanceInput {
  weighingId: string;
  netGram: bigint;
  batches: Array<{
    id: string;
    sourceWeighingId?: string;
    status: string;
    inputGram: bigint;
    outputGram: bigint;
    residueGram: bigint;
    hasCompostEndUseReceipt?: boolean;
  }>;
  residueTransfers: Array<{
    id: string;
    hasAllocations: boolean;
    hasDisposalReceipt?: boolean;
    allocatedFromWeighingGram: bigint;
    allocatedFromBatchGram: bigint;
  }>;
  materialSales?: Array<{
    id: string;
    hasFifoAllocation: boolean;
    hasRecyclerReceipt: boolean;
  }>;
}

export interface MassBalanceQaResult {
  weighingId: string;
  netGram: bigint;
  allocatedGram: bigint;
  directResidueGram: bigint;
  wipGram: bigint;
  outputGram: bigint;
  residueGram: bigint;
  processGapGram: bigint;
  pendingAllocationGram: bigint;
  findings: CarbonQaFindingInput[];
  eligibleForMrv: boolean;
}

export function evaluateMassBalanceQa(input: MassBalanceInput): MassBalanceQaResult {
  const findings: CarbonQaFindingInput[] = [];
  const linked = input.batches.filter((b) => b.sourceWeighingId === input.weighingId);
  const unlinked = input.batches.filter((b) => !b.sourceWeighingId);
  for (const u of unlinked) {
    findings.push({
      severity: 'MAJOR',
      ruleCode: 'UNLINKED_BATCH',
      sourceRef: u.id,
      message: `Batch ${u.id} tidak terhubung ke sumber penimbangan`,
    });
  }

  for (const tr of input.residueTransfers) {
    if (!tr.hasAllocations) {
      findings.push({
        severity: 'MAJOR',
        ruleCode: 'UNALLOCATED_TRANSFER',
        sourceRef: tr.id,
        message: `Transfer residu ${tr.id} belum memiliki alokasi lot sumber`,
      });
    } else if (!tr.hasDisposalReceipt) {
      findings.push({
        severity: 'MINOR',
        ruleCode: 'MISSING_DISPOSAL_RECEIPT',
        sourceRef: tr.id,
        message: `Transfer residu ${tr.id} belum memiliki bukti serah-terima TPA`,
      });
    }
  }

  for (const sale of input.materialSales ?? []) {
    if (sale.hasFifoAllocation && !sale.hasRecyclerReceipt) {
      findings.push({
        severity: 'CRITICAL',
        ruleCode: 'MISSING_RECYCLER_RECEIPT',
        sourceRef: sale.id,
        message: `Penjualan ${sale.id} memiliki alokasi FIFO namun belum ada bukti akhir recycler — klaim daur ulang diblokir`,
      });
    }
  }

  let allocatedGram = 0n;
  let wipGram = 0n;
  let outputGram = 0n;
  let residueGram = 0n;
  let processGapGram = 0n;

  for (const b of linked) {
    allocatedGram += b.inputGram;
    if (b.status !== 'HARVESTED') {
      wipGram += b.inputGram;
      findings.push({
        severity: 'INFO',
        ruleCode: 'WIP_OPEN',
        sourceRef: b.id,
        message: `Batch ${b.id} masih dalam proses (WIP ${b.inputGram.toString()} gram)`,
      });
    } else {
      outputGram += b.outputGram;
      residueGram += b.residueGram;
      const gap = b.inputGram - b.outputGram - b.residueGram;
      if (gap < 0n) {
        findings.push({
          severity: 'CRITICAL',
          ruleCode: 'NEGATIVE_PROCESS_GAP',
          sourceRef: b.id,
          message: `Output + residu batch ${b.id} melebihi input`,
        });
      } else if (gap > 0n) {
        processGapGram += gap;
        findings.push({
          severity: 'MAJOR',
          ruleCode: 'UNCLASSIFIED_PROCESS_GAP',
          sourceRef: b.id,
          message: `Selisih proses ${gap.toString()} gram pada batch ${b.id} tidak otomatis dianggap emisi terhindari`,
        });
      }
      if (!b.hasCompostEndUseReceipt && b.outputGram > 0n) {
        findings.push({
          severity: 'MINOR',
          ruleCode: 'MISSING_COMPOST_END_USE',
          sourceRef: b.id,
          message: `Output batch ${b.id} belum memiliki bukti serah-terima/penggunaan akhir`,
        });
      }
    }
  }

  const directResidueGram = input.residueTransfers.reduce((s, t) => s + t.allocatedFromWeighingGram, 0n);
  const pendingAllocationGram = input.netGram - allocatedGram - directResidueGram;

  if (pendingAllocationGram < 0n) {
    findings.push({
      severity: 'CRITICAL',
      ruleCode: 'OVER_ALLOCATED_WEIGHING',
      sourceRef: input.weighingId,
      message: `Total alokasi melebihi berat bersih penimbangan ${input.weighingId}`,
    });
  }

  const hasBlocking = findings.some((f) => f.severity === 'CRITICAL');
  return {
    weighingId: input.weighingId,
    netGram: input.netGram,
    allocatedGram,
    directResidueGram,
    wipGram,
    outputGram,
    residueGram,
    processGapGram,
    pendingAllocationGram,
    findings,
    eligibleForMrv: !hasBlocking && pendingAllocationGram >= 0n,
  };
}

export interface HistoricalClassificationInput {
  sourceId: string;
  isDemoSeed: boolean;
  isB3: boolean;
  isDuplicate: boolean;
  isFrozen: boolean;
  invalidWeightOrDate: boolean;
  hasVerifiedFacilityMapping: boolean;
  hasRightsEvidence: boolean;
  hasOutcomeEvidence: boolean;
  isManualIntake: boolean;
  isUnlinkedLegacyBatch: boolean;
  isUnallocatedTransfer: boolean;
  hasHistoricalBaseline: boolean;
  expiredMethod?: boolean;
}

export interface HistoricalClassificationResult {
  sourceId: string;
  classification: CarbonHistoricalClass;
  creditableByDefault: false;
  reasons: string[];
}

export function classifyHistoricalRecord(input: HistoricalClassificationInput): HistoricalClassificationResult {
  if (input.isFrozen) {
    return {
      sourceId: input.sourceId,
      classification: 'FROZEN',
      creditableByDefault: false,
      reasons: ['Sudah terkunci pada laporan MRV; perubahan wajib melalui koreksi berversi'],
    };
  }

  const exclusions: string[] = [];
  if (input.isDemoSeed) exclusions.push('Data demo/seed tidak pernah menjadi sumber MRV');
  if (input.isB3) exclusions.push('Limbah B3 dikecualikan dari proyek karbon');
  if (input.isDuplicate) exclusions.push('Duplikat fisik/event terdeteksi');
  if (input.invalidWeightOrDate) exclusions.push('Berat atau timestamp tidak valid');
  if (input.expiredMethod) exclusions.push('Metodologi sudah kedaluwarsa');
  if (exclusions.length > 0) {
    return {
      sourceId: input.sourceId,
      classification: 'EXCLUDED',
      creditableByDefault: false,
      reasons: exclusions,
    };
  }

  const gaps: string[] = [];
  if (!input.hasVerifiedFacilityMapping) gaps.push('Mapping fasilitas belum terverifikasi');
  if (!input.hasRightsEvidence) gaps.push('Bukti hak karbon belum tersedia');
  if (!input.hasOutcomeEvidence) gaps.push('Bukti hasil/penggunaan akhir belum tersedia');
  if (input.isManualIntake) gaps.push('Manual intake memerlukan bukti tiket timbang/asal');
  if (input.isUnlinkedLegacyBatch) gaps.push('Batch historis tidak terhubung ke penimbangan');
  if (input.isUnallocatedTransfer) gaps.push('Transfer residu tanpa alokasi lot');
  if (!input.hasHistoricalBaseline) gaps.push('Baseline historis belum terdokumentasi');
  if (gaps.length > 0) {
    return {
      sourceId: input.sourceId,
      classification: 'NEEDS_EVIDENCE',
      creditableByDefault: false,
      reasons: gaps,
    };
  }

  return {
    sourceId: input.sourceId,
    classification: 'CANDIDATE',
    creditableByDefault: false,
    reasons: ['Memenuhi syarat awal peninjauan — tetap bukan kredit otomatis'],
  };
}
