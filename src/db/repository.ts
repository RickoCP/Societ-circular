/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  calculateDiversionRate,
  calculateGreenPointsEarned,
  calculateSlaStatus,
  computeNetWeight,
  computeOfftakerSaleMargin,
} from '../domain/rules';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_CASHFLOW,
  INITIAL_COLLECTORS,
  INITIAL_COMPLAINTS,
  INITIAL_HOUSEHOLDS,
  INITIAL_INVENTORY,
  INITIAL_MATERIALS,
  INITIAL_OFFTAKERS,
  INITIAL_PICKUP_REQUESTS,
  INITIAL_PROCESSING_BATCHES,
  INITIAL_REWARD_CATALOG,
  INITIAL_ROUTE,
  INITIAL_VEHICLES,
  INITIAL_WEIGHINGS,
} from '../mock/seedData';
import {
  AuditLog,
  CashflowEntry,
  Collector,
  ComplaintTicket,
  ContaminationType,
  FailedReason,
  GreenPointTransaction,
  Household,
  InventoryItem,
  MaterialSale,
  Offtaker,
  PickupRequest,
  ProcessingBatch,
  RewardCatalogItem,
  RewardRedemption,
  Route,
  SortingRating,
  UserRole,
  Vehicle,
  WasteBankTransaction,
  WasteMaterial,
  WasteType,
  WeighingRecord,
} from '../types';

export class Tps3rDatabaseRepository {
  private defaultTenantId = 'tenant_001';

  private households: Map<string, Household> = new Map();
  private pickupRequests: Map<string, PickupRequest> = new Map();
  private routes: Map<string, Route> = new Map();
  private vehicles: Map<string, Vehicle> = new Map();
  private collectors: Map<string, Collector> = new Map();
  private materials: Map<string, WasteMaterial> = new Map();
  private inventory: Map<string, InventoryItem> = new Map();
  private batches: Map<string, ProcessingBatch> = new Map();
  private offtakers: Map<string, Offtaker> = new Map();
  private catalog: Map<string, RewardCatalogItem> = new Map();
  private redemptions: Map<string, RewardRedemption> = new Map();
  private complaints: Map<string, ComplaintTicket> = new Map();
  private weighings: Map<string, WeighingRecord> = new Map();
  private cashflow: Map<string, CashflowEntry> = new Map();
  private auditLogs: AuditLog[] = [];
  private bankTransactions: WasteBankTransaction[] = [];
  private pointTransactions: GreenPointTransaction[] = [];
  private processedIdempotencyKeys: Set<string> = new Set();

  constructor() {
    this.seed();
  }

  private seed() {
    INITIAL_HOUSEHOLDS.forEach((h) => this.households.set(h.id, { ...h }));
    INITIAL_PICKUP_REQUESTS.forEach((p) => this.pickupRequests.set(p.id, { ...p }));
    this.routes.set(INITIAL_ROUTE.id, { ...INITIAL_ROUTE });
    INITIAL_VEHICLES.forEach((v) => this.vehicles.set(v.id, { ...v }));
    INITIAL_COLLECTORS.forEach((c) => this.collectors.set(c.id, { ...c }));
    INITIAL_MATERIALS.forEach((m) => this.materials.set(m.id, { ...m }));
    INITIAL_INVENTORY.forEach((inv) => this.inventory.set(inv.id, { ...inv }));
    INITIAL_PROCESSING_BATCHES.forEach((b) => this.batches.set(b.id, { ...b }));
    INITIAL_OFFTAKERS.forEach((o) => this.offtakers.set(o.id, { ...o }));
    INITIAL_REWARD_CATALOG.forEach((r) => this.catalog.set(r.id, { ...r }));
    INITIAL_COMPLAINTS.forEach((c) => this.complaints.set(c.id, { ...c }));
    INITIAL_WEIGHINGS.forEach((w) => this.weighings.set(w.id, { ...w }));
    INITIAL_CASHFLOW.forEach((cf) => this.cashflow.set(cf.id, { ...cf }));
    this.auditLogs = [...INITIAL_AUDIT_LOGS];
  }

  public recordAudit(actorName: string, actorRole: UserRole, action: string, targetEntity: string, details: string) {
    const log: AuditLog = {
      id: `aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      actorName,
      actorRole,
      action,
      targetEntity,
      details,
      timestamp: new Date().toISOString(),
    };
    this.auditLogs.unshift(log);
    return log;
  }

  // --- HOUSEHOLDS ---
  public getHouseholds(tenantId = this.defaultTenantId): Household[] {
    return Array.from(this.households.values());
  }

  public getHouseholdById(id: string, tenantId = this.defaultTenantId): Household | undefined {
    return this.households.get(id);
  }

  // --- PICKUP REQUESTS ---
  public getPickupRequests(tenantId = this.defaultTenantId): PickupRequest[] {
    return Array.from(this.pickupRequests.values()).map((req) => {
      const { ageHours, slaStatus } = calculateSlaStatus(req.reportedAt, req.status);
      return { ...req, ageHours, slaStatus };
    });
  }

  public createPickupRequest(
    params: {
      householdId: string;
      wasteType: WasteType;
      bagCount: number;
      estVolumeLiters: number;
      notes?: string;
    },
    tenantId = this.defaultTenantId,
    actorName = 'Warga'
  ): PickupRequest {
    const hh = this.households.get(params.householdId);
    if (!hh) throw new Error('Household tidak ditemukan');
    if (params.bagCount <= 0) throw new Error('Jumlah kantong minimal 1');

    const newReqId = `req_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();
    const scheduled = nowIso.split('T')[0];
    const slaDeadline = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    const newReq: PickupRequest = {
      id: newReqId,
      householdId: hh.id,
      householdCode: hh.code,
      headName: hh.headName,
      address: hh.address,
      rt: hh.rt,
      rw: hh.rw,
      lat: hh.lat,
      lng: hh.lng,
      wasteType: params.wasteType,
      bagCount: params.bagCount,
      estVolumeLiters: params.estVolumeLiters || 15,
      notes: params.notes,
      status: 'REPORTED',
      reportedAt: nowIso,
      scheduledDate: scheduled,
      slaDeadline,
      ageHours: 0.1,
      slaStatus: 'NORMAL',
    };

    this.pickupRequests.set(newReq.id, newReq);
    hh.currentPickupRequestId = newReq.id;

    this.recordAudit(
      actorName,
      'CITIZEN',
      'CREATE_PICKUP_REQUEST',
      'PickupRequest',
      `Penjemputan ${params.wasteType} dibuat untuk ${hh.headName} (${hh.code})`
    );

    return newReq;
  }

  public verifyAndCompletePickup(
    requestId: string,
    rating: SortingRating,
    contaminations: ContaminationType[] = [],
    notes?: string,
    collectorName = 'Budi Santoso'
  ): { request: PickupRequest; greenPointsEarned: number; newBalance: number } {
    const req = this.pickupRequests.get(requestId);
    if (!req) throw new Error('Request tidak ditemukan');
    if (req.status === 'COLLECTED') throw new Error('Request sudah diselesaikan sebelumnya (Idempotent)');

    const hh = this.households.get(req.householdId);
    const nowIso = new Date().toISOString();

    let earnedPoints = 0;
    let deltaScore = 0;

    if (req.wasteType === 'ORGANIC') {
      const result = calculateGreenPointsEarned(rating, contaminations);
      earnedPoints = result.points;
      deltaScore = result.wasteScoreDelta;

      if (hh && earnedPoints > 0) {
        hh.greenPoints += earnedPoints;
        hh.wasteScore = Math.min(100, Math.max(0, hh.wasteScore + deltaScore));
        hh.tier =
          hh.wasteScore >= 95 ? 'CHAMPION' : hh.wasteScore >= 85 ? 'GOLD' : hh.wasteScore >= 70 ? 'SILVER' : 'BRONZE';

        const pointTx: GreenPointTransaction = {
          id: `gpt_${Date.now()}`,
          householdId: hh.id,
          householdCode: hh.code,
          householdName: hh.headName,
          pointsChange: earnedPoints,
          balanceAfter: hh.greenPoints,
          reason: `Penjemputan Organik (${rating}) - ${result.message}`,
          timestamp: nowIso,
          relatedRequestId: req.id,
        };
        this.pointTransactions.unshift(pointTx);
      }
    }

    req.status = 'COLLECTED';
    req.slaStatus = 'COLLECTED';
    req.collectedAt = nowIso;
    req.sortingRating = rating;
    req.contaminations = contaminations;

    this.recordAudit(
      collectorName,
      'COLLECTOR',
      'COMPLETE_PICKUP',
      'PickupRequest',
      `Pickup selesai untuk ${req.headName} (${req.householdCode}). Rating: ${rating}, +${earnedPoints} Green Point.`
    );

    return { request: req, greenPointsEarned: earnedPoints, newBalance: hh?.greenPoints || 0 };
  }

  public failPickup(requestId: string, reason: FailedReason, notes: string, collectorName = 'Budi Santoso') {
    const req = this.pickupRequests.get(requestId);
    if (!req) throw new Error('Request tidak ditemukan');

    req.status = 'FAILED_PICKUP';
    req.slaStatus = 'FAILED';
    req.failedReason = reason;
    req.failedNotes = notes;

    // Auto generate supervisor ticket
    const ticketNo = `WASTE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;
    const newTicket: ComplaintTicket = {
      id: `comp_${Date.now()}`,
      ticketNo,
      householdId: req.householdId,
      householdName: req.headName,
      householdAddress: req.address,
      phone: req.householdId,
      category: 'MISSED_PICKUP',
      description: `[AUTO-ESCALATION] Pickup Gagal: ${reason}. Catatan: ${notes}`,
      status: 'OPEN',
      priority: 'HIGH',
      createdAt: new Date().toISOString(),
    };
    this.complaints.set(newTicket.id, newTicket);

    this.recordAudit(
      collectorName,
      'COLLECTOR',
      'FAIL_PICKUP',
      'PickupIssue',
      `Pickup gagal untuk ${req.headName}: ${reason}. Tiket eskalasi ${ticketNo} otomatis terbit.`
    );

    return { request: req, ticket: newTicket };
  }

  // --- BANK SAMPAH ---
  public recordWasteBankDeposit(
    params: {
      householdId: string;
      materialId: string;
      grossWeightKg: number;
      deductionKg: number;
      notes?: string;
      idempotencyKey?: string;
    },
    operatorName = 'Operator Bank Sampah'
  ): WasteBankTransaction {
    if (params.idempotencyKey && this.processedIdempotencyKeys.has(params.idempotencyKey)) {
      throw new Error('Transaksi duplikat dicegah (Idempotency Key detected)');
    }

    const hh = this.households.get(params.householdId);
    const mat = this.materials.get(params.materialId);
    if (!hh || !mat) throw new Error('Data Warga atau Material tidak ditemukan');
    if (params.grossWeightKg < 0 || params.deductionKg < 0) throw new Error('Berat tidak boleh bernilai negatif');

    const netWeightKg = Math.max(0, params.grossWeightKg - params.deductionKg);
    const amountRp = Math.round(netWeightKg * mat.purchasePricePerKg);

    hh.bankBalance += amountRp;
    mat.stockKg += netWeightKg;

    // Update inventory item
    for (const inv of this.inventory.values()) {
      if (inv.materialCode === mat.code) {
        inv.currentStockKg += netWeightKg;
      }
    }

    const tx: WasteBankTransaction = {
      id: `wbtx_${Date.now()}`,
      householdId: hh.id,
      householdCode: hh.code,
      householdName: hh.headName,
      materialId: mat.id,
      materialName: mat.name,
      grossWeightKg: params.grossWeightKg,
      deductionKg: params.deductionKg,
      netWeightKg,
      unitPrice: mat.purchasePricePerKg,
      amountRp,
      type: 'DEPOSIT',
      timestamp: new Date().toISOString(),
      operatorName,
      notes: params.notes,
    };
    this.bankTransactions.unshift(tx);

    if (params.idempotencyKey) {
      this.processedIdempotencyKeys.add(params.idempotencyKey);
    }

    this.recordAudit(
      operatorName,
      'WASTE_BANK_OPERATOR',
      'BANK_SAMPAH_DEPOSIT',
      'WasteBankTransaction',
      `Setor ${mat.name} (${netWeightKg}kg @ Rp ${mat.purchasePricePerKg}). Saldo ${hh.headName} bertambah Rp ${amountRp}.`
    );

    return tx;
  }

  public withdrawBankBalance(householdId: string, amountRp: number, operatorName = 'Bendahara'): boolean {
    const hh = this.households.get(householdId);
    if (!hh || hh.bankBalance < amountRp || amountRp <= 0) return false;

    hh.bankBalance -= amountRp;

    const tx: WasteBankTransaction = {
      id: `wbtx_w_${Date.now()}`,
      householdId: hh.id,
      householdCode: hh.code,
      householdName: hh.headName,
      materialId: 'CASH',
      materialName: 'Penarikan Saldo Tunai',
      grossWeightKg: 0,
      deductionKg: 0,
      netWeightKg: 0,
      unitPrice: 0,
      amountRp: -amountRp,
      type: 'WITHDRAWAL',
      timestamp: new Date().toISOString(),
      operatorName,
    };
    this.bankTransactions.unshift(tx);

    this.recordAudit(
      operatorName,
      'TREASURER',
      'BANK_SAMPAH_WITHDRAW',
      'WasteBankTransaction',
      `Penarikan saldo Rp ${amountRp} untuk ${hh.headName}. Sisa saldo: Rp ${hh.bankBalance}.`
    );

    return true;
  }

  // --- OFFTAKER SALES ---
  public sellMaterialToOfftaker(
    params: {
      offtakerId: string;
      materialId: string;
      weightKg: number;
      salePricePerKg: number;
    },
    actorName = 'Manager TPS'
  ): MaterialSale {
    const off = this.offtakers.get(params.offtakerId);
    const mat = this.materials.get(params.materialId);
    if (!off || !mat) throw new Error('Offtaker atau Material tidak valid');
    if (mat.stockKg < params.weightKg) throw new Error('Stok gudang tidak mencukupi');
    if (params.weightKg <= 0 || params.salePricePerKg <= 0) throw new Error('Kuantitas atau harga tidak valid');

    const { totalSale, totalCogs, margin } = computeOfftakerSaleMargin(
      params.weightKg,
      params.salePricePerKg,
      mat.purchasePricePerKg
    );

    mat.stockKg -= params.weightKg;
    for (const inv of this.inventory.values()) {
      if (inv.materialCode === mat.code) {
        inv.currentStockKg = Math.max(0, inv.currentStockKg - params.weightKg);
      }
    }

    const sale: MaterialSale = {
      id: `sls_${Date.now()}`,
      offtakerId: off.id,
      offtakerName: off.companyName,
      materialId: mat.id,
      materialName: mat.name,
      weightKg: params.weightKg,
      salePricePerKg: params.salePricePerKg,
      totalSaleRp: totalSale,
      cogsRp: totalCogs,
      marginRp: margin,
      transactionDate: new Date().toISOString().split('T')[0],
      recordedBy: actorName,
    };

    const cf: CashflowEntry = {
      id: `cf_${Date.now()}`,
      type: 'INCOME',
      category: 'RECYCLABLE_SALE',
      title: `Penjualan ${params.weightKg}kg ${mat.name} ke ${off.companyName}`,
      amountRp: totalSale,
      date: new Date().toISOString().split('T')[0],
      referenceNo: sale.id,
    };
    this.cashflow.set(cf.id, cf);

    this.recordAudit(
      actorName,
      'TPS_MANAGER',
      'MATERIAL_SALE',
      'MaterialSale',
      `Penjualan ${params.weightKg}kg ${mat.name} ke ${off.companyName}. Nilai: Rp ${totalSale}, Margin: Rp ${margin}.`
    );

    return sale;
  }

  // --- TRUCK SCALE WEIGHING ---
  public recordTruckWeighing(
    params: {
      vehiclePlate: string;
      collectorName: string;
      routeZone: string;
      wasteType: WasteType;
      grossKg: number;
      tareKg: number;
    },
    operatorName = 'Operator Timbang TPS'
  ): WeighingRecord {
    if (params.grossKg < params.tareKg) {
      throw new Error('Gross weight tidak boleh lebih kecil dari Tare weight');
    }
    const netKg = computeNetWeight(params.grossKg, params.tareKg);

    const record: WeighingRecord = {
      id: `wgh_${Date.now()}`,
      tpsId: 'tps_001',
      vehiclePlate: params.vehiclePlate,
      collectorName: params.collectorName,
      routeZone: params.routeZone,
      wasteType: params.wasteType,
      grossKg: params.grossKg,
      tareKg: params.tareKg,
      netKg,
      weighedAt: new Date().toISOString(),
      operatorName,
    };

    this.weighings.set(record.id, record);
    this.recordAudit(
      operatorName,
      'TPS_OPERATOR',
      'WEIGH_TRUCK',
      'WeighingRecord',
      `Timbang ${params.vehiclePlate}: Gross ${params.grossKg}kg, Tare ${params.tareKg}kg ➔ Netto ${netKg}kg ${params.wasteType}.`
    );

    return record;
  }

  // --- COMPLAINTS ---
  public getComplaints(): ComplaintTicket[] {
    return Array.from(this.complaints.values());
  }

  public resolveComplaint(ticketId: string, resolutionNotes: string, actorName = 'Koor Lapangan') {
    const t = this.complaints.get(ticketId);
    if (!t) throw new Error('Tiket tidak ditemukan');

    t.status = 'RESOLVED';
    t.resolutionNotes = resolutionNotes;
    t.resolvedAt = new Date().toISOString();

    this.recordAudit(actorName, 'FIELD_COORDINATOR', 'RESOLVE_COMPLAINT', 'ComplaintTicket', `Tiket ${t.ticketNo} diselesaikan: ${resolutionNotes}`);
    return t;
  }

  // --- NORTH STAR METRICS ---
  public getDiversionMetrics() {
    const organicKg = 1240 + 620;
    const recyclableKg = Array.from(this.inventory.values())
      .filter((i) => i.category === 'PLASTIC' || i.category === 'PAPER' || i.category === 'METAL')
      .reduce((sum, item) => sum + item.currentStockKg, 0);
    const residueKg = 2100;

    const rate = calculateDiversionRate(organicKg, recyclableKg, residueKg);
    return {
      diversionRate: rate,
      organicKg,
      recyclableKg,
      residueKg,
      totalReceivedKg: organicKg + recyclableKg + residueKg,
    };
  }
}

export const dbRepository = new Tps3rDatabaseRepository();
