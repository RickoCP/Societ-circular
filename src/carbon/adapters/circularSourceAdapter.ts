import { canonicalJson, kgToGramsExact, sha256Hex } from '../domain/decimal.ts';
import { buildPhysicalLotKey, classifyHistoricalRecord } from '../domain/massTrace.ts';
import type { CarbonHistoricalClass, CarbonSourceKind } from '../types.ts';
import type { WeighingRecord, ProcessingBatch, ResidueTransfer, WasteBankTransaction, MaterialSale } from '../../types/index.ts';

export interface OperationalStateSlice {
  weighings?: WeighingRecord[];
  batches?: ProcessingBatch[];
  residueTransfers?: ResidueTransfer[];
  bankTransactions?: WasteBankTransaction[];
  materialSales?: MaterialSale[];
}

export interface FacilityMappingRef {
  facilityId: string;
  sourceKind: string;
  legacyId: string;
  status: string;
}

export interface ExtractedSourceLot {
  sourceKind: CarbonSourceKind;
  sourceId: string;
  facilityId: string | null;
  physicalLotKey: string;
  observedAt: string;
  quantityGram: bigint;
  wasteCategory: string;
  eligibilityStatus: CarbonHistoricalClass;
  snapshotHash: string;
  reasons: string[];
  metadata: Record<string, unknown>;
}

export interface HistoricalDryRunReport {
  tenantId: string;
  scannedAt: string;
  totalRecords: number;
  counts: Record<CarbonHistoricalClass, number>;
  unmappedFacilityRefs: string[];
  items: Array<{
    sourceKind: CarbonSourceKind;
    sourceId: string;
    classification: CarbonHistoricalClass;
    quantityGram: string;
    reasons: string[];
    snapshotHash: string;
  }>;
}

function resolveFacilityId(
  explicitFacilityId: string | undefined,
  legacyKey: string,
  sourceKind: string,
  mappings: FacilityMappingRef[]
): string | null {
  if (explicitFacilityId) return explicitFacilityId;
  const active = mappings.find(
    (m) => m.status === 'ACTIVE' && (m.sourceKind === sourceKind || m.sourceKind === 'TPS_LEGACY') && m.legacyId === legacyKey
  );
  return active ? active.facilityId : null;
}

/**
 * Pure read-only extraction and classification of operational SOCIET Circular records.
 * Never defaults unmapped facilities to 'tps_001'.
 * Never marks demo or historical records as automatically creditable.
 */
export function scanOperationalSourcesForCarbon(
  tenantId: string,
  state: OperationalStateSlice,
  mappings: FacilityMappingRef[],
  options: {
    frozenSourceIds?: Set<string>;
    rightsFacilityIds?: Set<string>;
    baselineFacilityIds?: Set<string>;
    receiptActivityIds?: Set<string>;
    physicalKeyLinks?: Map<string, string>;
    isDemoSeed?: boolean;
  } = {}
): { extracted: ExtractedSourceLot[]; report: HistoricalDryRunReport } {
  const extracted: ExtractedSourceLot[] = [];
  const unmappedFacilityRefs = new Set<string>();
  const seenPhysicalKeys = new Set<string>();
  const frozen = options.frozenSourceIds ?? new Set<string>();
  const rightsFacilities = options.rightsFacilityIds ?? new Set<string>();
  const baselineFacilities = options.baselineFacilityIds ?? new Set<string>();
  const receiptActivities = options.receiptActivityIds ?? new Set<string>();
  const keyLinks = options.physicalKeyLinks ?? new Map<string, string>();
  const isDemo = Boolean(options.isDemoSeed);

  for (const w of state.weighings ?? []) {
    const facilityId = resolveFacilityId(w.facilityId, w.id, 'WEIGHING', mappings) ??
      resolveFacilityId(undefined, w.tpsId, 'TPS_LEGACY', mappings);
    if (!facilityId) unmappedFacilityRefs.add(`WEIGHING:${w.id}`);

    let quantityGram = 0n;
    let invalidWeight = false;
    try {
      if (!Number.isFinite(w.netKg) || w.netKg < 0 || !Number.isFinite(Date.parse(w.weighedAt))) {
        invalidWeight = true;
      } else {
        quantityGram = kgToGramsExact(w.netKg);
      }
    } catch {
      invalidWeight = true;
    }

    const linkedKey = keyLinks.get(`WEIGHING:${w.id}`);
    const physicalLotKey = buildPhysicalLotKey({
      tenantId,
      facilityId: facilityId ?? 'UNMAPPED',
      sourceKind: 'WEIGHING',
      sourceId: w.id,
      linkedPhysicalKey: linkedKey,
    });
    const isDuplicate = seenPhysicalKeys.has(physicalLotKey);
    seenPhysicalKeys.add(physicalLotKey);

    const hasLinkedBatch = (state.batches ?? []).some((b) => b.sourceWeighingId === w.id && b.status === 'HARVESTED');
    const cls = classifyHistoricalRecord({
      sourceId: w.id,
      isDemoSeed: isDemo,
      isB3: w.wasteType === 'B3_SPECIAL',
      isDuplicate,
      isFrozen: frozen.has(`WEIGHING:${w.id}`),
      invalidWeightOrDate: invalidWeight,
      hasVerifiedFacilityMapping: Boolean(facilityId),
      hasRightsEvidence: facilityId ? rightsFacilities.has(facilityId) : false,
      hasOutcomeEvidence: receiptActivities.has(w.id) || hasLinkedBatch,
      isManualIntake: w.sourceType === 'MANUAL_INTAKE',
      isUnlinkedLegacyBatch: false,
      isUnallocatedTransfer: false,
      hasHistoricalBaseline: facilityId ? baselineFacilities.has(facilityId) : false,
    });

    const snapshotHash = sha256Hex(
      canonicalJson({
        tenantId,
        sourceKind: 'WEIGHING',
        sourceId: w.id,
        facilityId,
        wasteType: w.wasteType,
        grossKg: w.grossKg,
        tareKg: w.tareKg,
        netKg: w.netKg,
        weighedAt: w.weighedAt,
        sourceType: w.sourceType ?? 'MANUAL_INTAKE',
      })
    );

    extracted.push({
      sourceKind: 'WEIGHING',
      sourceId: w.id,
      facilityId,
      physicalLotKey,
      observedAt: Number.isFinite(Date.parse(w.weighedAt)) ? w.weighedAt : new Date().toISOString(),
      quantityGram,
      wasteCategory: w.wasteType,
      eligibilityStatus: cls.classification,
      snapshotHash,
      reasons: cls.reasons,
      metadata: {
        sourceType: w.sourceType ?? 'MANUAL_INTAKE',
        routeId: w.routeId ?? null,
        vehiclePlate: w.vehiclePlate,
        grossKg: w.grossKg,
        tareKg: w.tareKg,
        legacyTpsId: w.tpsId,
      },
    });
  }

  for (const tx of state.bankTransactions ?? []) {
    if (tx.type !== 'DEPOSIT' || tx.voided) continue;
    const facilityId = resolveFacilityId(undefined, tx.id, 'BANK_DEPOSIT', mappings);
    if (!facilityId) unmappedFacilityRefs.add(`BANK_DEPOSIT:${tx.id}`);

    let quantityGram = 0n;
    let invalidWeight = false;
    try {
      if (!Number.isFinite(tx.netWeightKg) || tx.netWeightKg <= 0 || !Number.isFinite(Date.parse(tx.timestamp))) {
        invalidWeight = true;
      } else {
        quantityGram = kgToGramsExact(tx.netWeightKg);
      }
    } catch {
      invalidWeight = true;
    }

    const linkedKey = keyLinks.get(`BANK_DEPOSIT:${tx.id}`);
    const physicalLotKey = buildPhysicalLotKey({
      tenantId,
      facilityId: facilityId ?? 'UNMAPPED',
      sourceKind: 'BANK_DEPOSIT',
      sourceId: tx.id,
      linkedPhysicalKey: linkedKey,
    });
    const isDuplicate = seenPhysicalKeys.has(physicalLotKey);
    seenPhysicalKeys.add(physicalLotKey);

    const cls = classifyHistoricalRecord({
      sourceId: tx.id,
      isDemoSeed: isDemo,
      isB3: false,
      isDuplicate,
      isFrozen: frozen.has(`BANK_DEPOSIT:${tx.id}`),
      invalidWeightOrDate: invalidWeight,
      hasVerifiedFacilityMapping: Boolean(facilityId),
      hasRightsEvidence: facilityId ? rightsFacilities.has(facilityId) : false,
      hasOutcomeEvidence: receiptActivities.has(tx.id),
      isManualIntake: false,
      isUnlinkedLegacyBatch: false,
      isUnallocatedTransfer: false,
      hasHistoricalBaseline: facilityId ? baselineFacilities.has(facilityId) : false,
    });

    const snapshotHash = sha256Hex(
      canonicalJson({
        tenantId,
        sourceKind: 'BANK_DEPOSIT',
        sourceId: tx.id,
        facilityId,
        materialId: tx.materialId,
        netWeightKg: tx.netWeightKg,
        timestamp: tx.timestamp,
      })
    );

    extracted.push({
      sourceKind: 'BANK_DEPOSIT',
      sourceId: tx.id,
      facilityId,
      physicalLotKey,
      observedAt: Number.isFinite(Date.parse(tx.timestamp)) ? tx.timestamp : new Date().toISOString(),
      quantityGram,
      wasteCategory: 'RECYCLABLE',
      eligibilityStatus: cls.classification,
      snapshotHash,
      reasons: cls.reasons,
      metadata: {
        materialId: tx.materialId,
        materialName: tx.materialName,
        householdCodeMasked: '[MASKED]',
      },
    });
  }

  for (const b of state.batches ?? []) {
    if (b.status !== 'HARVESTED') continue;
    const parentWeighing = (state.weighings ?? []).find((w) => w.id === b.sourceWeighingId);
    const facilityId = resolveFacilityId(parentWeighing?.facilityId, b.id, 'BATCH_OUTPUT', mappings) ??
      (parentWeighing ? resolveFacilityId(undefined, parentWeighing.tpsId, 'TPS_LEGACY', mappings) : null);
    if (!facilityId) unmappedFacilityRefs.add(`BATCH_OUTPUT:${b.id}`);

    let quantityGram = 0n;
    let invalidWeight = false;
    try {
      quantityGram = kgToGramsExact(b.outputKg);
    } catch {
      invalidWeight = true;
    }

    const obsAt = b.actualHarvestedAt ?? b.estimatedFinishDate;
    const cls = classifyHistoricalRecord({
      sourceId: b.id,
      isDemoSeed: isDemo,
      isB3: false,
      isDuplicate: false,
      isFrozen: frozen.has(`BATCH_OUTPUT:${b.id}`),
      invalidWeightOrDate: invalidWeight,
      hasVerifiedFacilityMapping: Boolean(facilityId),
      hasRightsEvidence: facilityId ? rightsFacilities.has(facilityId) : false,
      hasOutcomeEvidence: receiptActivities.has(b.id),
      isManualIntake: !b.actualHarvestedAt,
      isUnlinkedLegacyBatch: !b.sourceWeighingId,
      isUnallocatedTransfer: false,
      hasHistoricalBaseline: facilityId ? baselineFacilities.has(facilityId) : false,
    });

    const snapshotHash = sha256Hex(
      canonicalJson({
        tenantId,
        sourceKind: 'BATCH_OUTPUT',
        sourceId: b.id,
        facilityId,
        method: b.method,
        inputKg: b.inputKg,
        outputKg: b.outputKg,
        residueKg: b.residueKg,
        actualHarvestedAt: b.actualHarvestedAt ?? null,
      })
    );

    extracted.push({
      sourceKind: 'BATCH_OUTPUT',
      sourceId: b.id,
      facilityId,
      physicalLotKey: buildPhysicalLotKey({
        tenantId,
        facilityId: facilityId ?? 'UNMAPPED',
        sourceKind: 'BATCH_OUTPUT',
        sourceId: b.id,
      }),
      observedAt: Number.isFinite(Date.parse(obsAt)) ? new Date(obsAt).toISOString() : new Date().toISOString(),
      quantityGram,
      wasteCategory: b.method,
      eligibilityStatus: cls.classification,
      snapshotHash,
      reasons: cls.reasons,
      metadata: {
        sourceWeighingId: b.sourceWeighingId ?? null,
        inputKg: b.inputKg,
        outputKg: b.outputKg,
        residueKg: b.residueKg,
        hasActualHarvestTimestamp: Boolean(b.actualHarvestedAt),
      },
    });
  }

  for (const t of state.residueTransfers ?? []) {
    const facilityId = resolveFacilityId(undefined, t.id, 'RESIDUE', mappings);
    if (!facilityId) unmappedFacilityRefs.add(`RESIDUE:${t.id}`);
    let quantityGram = 0n;
    let invalidWeight = false;
    try {
      quantityGram = kgToGramsExact(t.weightKg);
    } catch {
      invalidWeight = true;
    }

    const cls = classifyHistoricalRecord({
      sourceId: t.id,
      isDemoSeed: isDemo,
      isB3: false,
      isDuplicate: false,
      isFrozen: frozen.has(`RESIDUE:${t.id}`),
      invalidWeightOrDate: invalidWeight,
      hasVerifiedFacilityMapping: Boolean(facilityId),
      hasRightsEvidence: false,
      hasOutcomeEvidence: receiptActivities.has(t.id),
      isManualIntake: false,
      isUnlinkedLegacyBatch: false,
      isUnallocatedTransfer: !t.allocations || t.allocations.length === 0,
      hasHistoricalBaseline: false,
    });

    const snapshotHash = sha256Hex(
      canonicalJson({
        tenantId,
        sourceKind: 'RESIDUE',
        sourceId: t.id,
        weightKg: t.weightKg,
        destinationTpa: t.destinationTpa,
        transferredAt: t.transferredAt,
      })
    );

    extracted.push({
      sourceKind: 'RESIDUE',
      sourceId: t.id,
      facilityId,
      physicalLotKey: buildPhysicalLotKey({
        tenantId,
        facilityId: facilityId ?? 'UNMAPPED',
        sourceKind: 'RESIDUE',
        sourceId: t.id,
      }),
      observedAt: Number.isFinite(Date.parse(t.transferredAt)) ? t.transferredAt : new Date().toISOString(),
      quantityGram,
      wasteCategory: 'RESIDUE',
      eligibilityStatus: cls.classification,
      snapshotHash,
      reasons: cls.reasons,
      metadata: {
        destinationTpa: t.destinationTpa,
        hasAllocations: Boolean(t.allocations && t.allocations.length > 0),
      },
    });
  }

  const counts: Record<CarbonHistoricalClass, number> = {
    CANDIDATE: 0,
    NEEDS_EVIDENCE: 0,
    EXCLUDED: 0,
    FROZEN: 0,
  };
  for (const item of extracted) {
    counts[item.eligibilityStatus]++;
  }

  return {
    extracted,
    report: {
      tenantId,
      scannedAt: new Date().toISOString(),
      totalRecords: extracted.length,
      counts,
      unmappedFacilityRefs: Array.from(unmappedFacilityRefs),
      items: extracted.map((e) => ({
        sourceKind: e.sourceKind,
        sourceId: e.sourceId,
        classification: e.eligibilityStatus,
        quantityGram: e.quantityGram.toString(),
        reasons: e.reasons,
        snapshotHash: e.snapshotHash,
      })),
    },
  };
}
