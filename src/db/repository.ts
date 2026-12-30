/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { randomUUID,createHash } from 'node:crypto';
import {validateFleetPosition} from '../domain/fleetRouting.ts';
import {historicalFifo,missingCashEntry} from '../domain/historicalReconciliation.ts';
import {allocateStock,grams,type StockSource} from '../domain/stockAllocation.ts';
import {planStops,assessRouteCapacity} from '../domain/routePlanning.ts';
import {jakartaDate,eligibleForRoutine} from '../domain/serviceRoutine.ts';
import {completedPickupCounts} from '../domain/operationalProjection.ts';
import {cashReversal,rewardStockAfter,rewardRefund,validateOpeningDifference,validateRewardOpening} from '../domain/ledgerCorrections.ts';
import {
  calculateDiversionRate,
  calculateGreenPointsEarned,
  calculateSlaStatus,
  calculatePickupDeadlineStatus,
  computeNetWeight,
  computeOfftakerSaleMargin,
} from '../domain/rules.ts';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_MATERIAL_SALES,
  INITIAL_REDEMPTIONS,
  INITIAL_RESIDUE_TRANSFERS,
  INITIAL_BANK_TRANSACTIONS,
  INITIAL_POINT_TRANSACTIONS,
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
} from '../mock/seedData.ts';
import type {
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
  ResidueTransfer,
  RewardCatalogItem,
  RewardRedemption,
  Route,
  SortingRating,
  SubscriptionInvoice,
  SubscriptionType,
  TicketStatus,
  UserRole,
  Vehicle,
  WasteBankTransaction,
  WasteMaterial,
  WasteType,
  WeighingRecord,
} from '../types/index.ts';

export function currentInvoicePeriod(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).formatToParts(now);
  return parts.find(p=>p.type==='year')!.value+'-'+parts.find(p=>p.type==='month')!.value;
}
export function invoicePeriodKey(period: string): string {
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return period.replace('-','');
  const m=/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/.exec(period);
  if(!m) throw new Error('Periode tagihan tidak valid');
  const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
  return m[2]+String(months.indexOf(m[1])+1).padStart(2,'0');
}
export function getSubscriptionFee(plan: SubscriptionType): number {
  switch (plan) {
    case 'BUSINESS_LARGE':
      return 350000;
    case 'BUSINESS_MEDIUM':
      return 150000;
    case 'BUSINESS_SMALL':
      return 75000;
    case 'RESIDENTIAL':
    default:
      return 25000;
  }
}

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
  private materialSales: MaterialSale[] = [];
  private catalog: Map<string, RewardCatalogItem> = new Map();
  private redemptions: Map<string, RewardRedemption> = new Map();
  private complaints: Map<string, ComplaintTicket> = new Map();
  private weighings: Map<string, WeighingRecord> = new Map();
  private residueTransfers: ResidueTransfer[] = [];
  private cashflow: Map<string, CashflowEntry> = new Map();
  private subscriptionInvoices: Map<string, SubscriptionInvoice> = new Map();
  private auditLogs: AuditLog[] = [];
  private bankTransactions: WasteBankTransaction[] = [];
  private pointTransactions: GreenPointTransaction[] = [];
  private processedIdempotencyKeys: Set<string> = new Set();
  private priceChanges=new Map<string,import('../types/index.ts').PriceChange>();
  private maintenanceRecords=new Map<string,import('../types/index.ts').MaintenanceRecord>();
  private safetyChecks=new Map<string,import('../types/index.ts').SafetyCheck>();
  private pickupEvidence=new Map<string,import('../types/index.ts').PickupEvidence>();
  private rewardMovements=new Map<string,import('../types/index.ts').RewardStockMovement>();
  private fleetPositions=new Map<string,import('../types/index.ts').FleetPosition>();
  private historicalReviews=new Map<string,import('../types/index.ts').HistoricalLedgerReview>();
  private rewardOpeningReviews=new Map<string,import('../types/index.ts').RewardOpeningReview>();
  private openingReviews=new Map<string,import('../types/index.ts').OpeningBalanceReview>();

  constructor(private seedDemo = true) {
    if (seedDemo) this.seed();
  }

  // Transitional persistence adapter: each tenant owns an independently locked snapshot.
  // Only explicitly declared collections are serialized; no user-provided property names.
  private static readonly mapKeys = ['households','pickupRequests','routes','vehicles','collectors','materials','inventory','batches','offtakers','catalog','redemptions','complaints','weighings','cashflow','subscriptionInvoices','priceChanges','maintenanceRecords','safetyChecks','pickupEvidence','rewardMovements','openingReviews','rewardOpeningReviews','historicalReviews','fleetPositions'] as const;
  private static readonly arrayKeys = ['materialSales','residueTransfers','auditLogs','bankTransactions','pointTransactions'] as const;
  public exportState(): Record<string, unknown> {
    const state: Record<string, unknown> = {};
    for (const key of Tps3rDatabaseRepository.mapKeys) state[key] = Array.from((this[key] as Map<string, unknown>).entries());
    for (const key of Tps3rDatabaseRepository.arrayKeys) state[key] = this[key];
    state.processedIdempotencyKeys = Array.from(this.processedIdempotencyKeys);
    return structuredClone(state);
  }
  public static fromState(state: Record<string, any>): Tps3rDatabaseRepository {
    const repo = new Tps3rDatabaseRepository(false);
    for (const key of this.mapKeys) {
      if(['priceChanges','maintenanceRecords','safetyChecks','pickupEvidence','rewardMovements','openingReviews','rewardOpeningReviews','historicalReviews','fleetPositions'].includes(key)&&state[key]===undefined)continue;
      if (!Array.isArray(state[key])) throw new Error('Invalid repository snapshot: '+key);
      (repo as any)[key] = new Map(state[key]);
    }
    for (const key of this.arrayKeys) {
      if (!Array.isArray(state[key])) throw new Error('Invalid repository snapshot: '+key);
      (repo as any)[key] = state[key];
    }
    if (!Array.isArray(state.processedIdempotencyKeys)) throw new Error('Invalid idempotency snapshot');
    repo.processedIdempotencyKeys = new Set(state.processedIdempotencyKeys);
    return repo;
  }

  private seed() {
    INITIAL_HOUSEHOLDS.forEach((h) => this.households.set(h.id, { ...h }));
    INITIAL_PICKUP_REQUESTS.forEach((p) => this.pickupRequests.set(p.id, { ...p }));
    this.routes.set(INITIAL_ROUTE.id, structuredClone(INITIAL_ROUTE));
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
    this.materialSales = INITIAL_MATERIAL_SALES.map(x => ({ ...x }));
    this.redemptions = new Map(INITIAL_REDEMPTIONS.map(x => [x.id, { ...x }]));
    this.residueTransfers = INITIAL_RESIDUE_TRANSFERS.map(x => ({ ...x }));
    this.bankTransactions = INITIAL_BANK_TRANSACTIONS.map(x => ({ ...x }));
    this.pointTransactions = INITIAL_POINT_TRANSACTIONS.map(x => ({ ...x }));

    // Seed monthly subscription invoices for households
    INITIAL_HOUSEHOLDS.filter(h => h.active).forEach((hh, idx) => {
      const inv: SubscriptionInvoice = {
        id: `inv_${hh.id}_202611`,
        invoiceNo: `INV-202611-${hh.code.slice(-4)}`,
        householdId: hh.id,
        householdCode: hh.code,
        headName: hh.headName,
        rt: hh.rt,
        rw: hh.rw,
        plan: hh.subscriptionPlan,
        period: 'November 2026',
        amountRp: getSubscriptionFee(hh.subscriptionPlan),
        status: idx % 3 === 0 ? 'UNPAID' : 'PAID',
        paidAt: idx % 3 === 0 ? undefined : '2026-11-01T09:00:00Z',
        recordedBy: idx % 3 === 0 ? undefined : 'Ibu Ratna Dewi, S.E.',
      };
      this.subscriptionInvoices.set(inv.id, inv);
    });
  }

  public recordAudit(actorName: string, actorRole: UserRole, action: string, targetEntity: string, details: string) {
    const log: AuditLog = {
      id: `aud_${randomUUID()}`,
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

  public getAuditLogs(): AuditLog[] {
    return this.auditLogs;
  }

  // --- HOUSEHOLDS CRUD ---
  public getHouseholds(_tenantId = this.defaultTenantId): Household[] {
    return Array.from(this.households.values());
  }

  public getHouseholdById(id: string, _tenantId = this.defaultTenantId): Household | undefined {
    return this.households.get(id);
  }

  public createHousehold(
    params: {
      headName: string;
      phone: string;
      address: string;
      rt: string;
      rw: string;
      type?: 'HOUSEHOLD' | 'BUSINESS';
      subscriptionPlan?: SubscriptionType;
      membersCount?: number;
      businessName?: string;
      lat?: number;
      lng?: number;
      village?:string;
      zone?:string;
    },
    actorName = 'Admin TPS',
    actorRole: UserRole = 'TPS_MANAGER'
  ): Household {
    if (!params.headName?.trim() || !params.address?.trim()) {
      throw new Error('Nama dan alamat warga/mitra wajib diisi');
    }
    const rtFmt = params.rt.startsWith('RT') ? params.rt : `RT ${params.rt.padStart(2, '0')}`;
    const rwFmt = params.rw.startsWith('RW') ? params.rw : `RW ${params.rw.padStart(2, '0')}`;
    const type = params.type || 'HOUSEHOLD';
    const plan = params.subscriptionPlan || (type === 'BUSINESS' ? 'BUSINESS_SMALL' : 'RESIDENTIAL');
    if(!this.seedDemo&&(type==='BUSINESS')===(plan==='RESIDENTIAL'))throw new Error('Paket tidak sesuai jenis pelanggan');
    const id = `${type === 'BUSINESS' ? 'biz' : 'hh'}_${randomUUID()}`;
    const prefix = type === 'BUSINESS' ? 'BM' : 'BS';
    const code = `${prefix}-${rtFmt.replace(/\s+/g, '')}-${randomUUID().slice(0,8)}`;

    const newHh: Household = {
      id,
      code,
      headName: params.headName.trim(),
      phone: params.phone || '-',
      membersCount: params.membersCount || (type === 'BUSINESS' ? 6 : 4),
      address: params.address.trim(),
      village: params.village?.trim()||(this.seedDemo?'Desa Sukamaju':'Belum ditetapkan'),
      rw: rwFmt,
      rt: rtFmt,
      zone: params.zone?.trim()||(this.seedDemo?(rwFmt==='RW 01'?'Zona Utara':rwFmt==='RW 03'?'Zona Timur':'Zona Barat'):rwFmt),
      lat: params.lat ?? 0,
      lng: params.lng ?? 0,
      type,
      businessName: params.businessName,
      subscriptionPlan: plan,
      wasteScore: 80,
      tier: 'SILVER',
      active: true,
      bankBalance: 0,
      greenPoints: 0,
    };
    this.households.set(newHh.id, newHh);

    const period = currentInvoicePeriod();
    const periodKey = invoicePeriodKey(period);
    const inv: SubscriptionInvoice = {
      id: `inv_${newHh.id}_${periodKey}`,
      invoiceNo: `INV-${periodKey}-${newHh.id}`,
      householdId: newHh.id,
      householdCode: newHh.code,
      headName: newHh.headName,
      rt: newHh.rt,
      rw: newHh.rw,
      plan,
      period,
      amountRp: getSubscriptionFee(plan),
      status: 'UNPAID',
    };
    this.subscriptionInvoices.set(inv.id, inv);

    this.recordAudit(actorName, actorRole, 'CREATE_HOUSEHOLD', 'Household', `Menambahkan data warga/mitra baru ${newHh.headName} (${newHh.code})`);
    return newHh;
  }

  public updateHousehold(
    id: string,
    patch: Partial<Pick<Household, 'headName' | 'phone' | 'address' | 'rt' | 'rw' | 'subscriptionPlan' | 'active' | 'type' | 'businessName' | 'lat' | 'lng' | 'membersCount' | 'village' | 'zone'>>,
    actorName = 'Admin TPS',
    actorRole: UserRole = 'TPS_MANAGER'
  ): Household {
    const existing = this.households.get(id);
    if (!existing) throw new Error('Data warga/mitra tidak ditemukan');
    const updated: Household = { ...existing, ...patch };
    if(!this.seedDemo){
      if(updated.type!==existing.type)throw new Error('Perubahan tipe pelanggan perlu migrasi akun');
      if(!updated.active&&Array.from(this.pickupRequests.values()).some(p=>p.householdId===id&&!['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED'].includes(p.status)))throw new Error('Selesaikan laporan aktif sebelum menonaktifkan pelanggan');
      if((updated.type==='BUSINESS')===(updated.subscriptionPlan==='RESIDENTIAL'))throw new Error('Paket tidak sesuai jenis pelanggan');
    }
    this.households.set(id, updated);

    if (this.seedDemo && (patch.subscriptionPlan || patch.headName || patch.rt || patch.rw)) {
      for (const inv of this.subscriptionInvoices.values()) {
        if (inv.householdId === id) {
          inv.headName = updated.headName;
          inv.rt = updated.rt;
          inv.rw = updated.rw;
          if (patch.subscriptionPlan && inv.status !== 'PAID') {
            inv.plan = patch.subscriptionPlan;
            inv.amountRp = getSubscriptionFee(patch.subscriptionPlan);
          }
        }
      }
    }

    this.recordAudit(actorName, actorRole, 'UPDATE_HOUSEHOLD', 'Household', `Memperbarui data ${updated.headName} (${updated.code})`);
    return updated;
  }

  public deleteHousehold(id: string, actorName = 'Admin TPS', actorRole: UserRole = 'TPS_MANAGER'): boolean {
    const existing = this.households.get(id);
    if (!existing) return false;
    this.households.delete(id);
    this.recordAudit(actorName, actorRole, 'DELETE_HOUSEHOLD', 'Household', `Menghapus data warga/mitra ${existing.headName} (${existing.code})`);
    return true;
  }

  // --- PICKUP REQUESTS ---
  public getPickupRequests(_tenantId = this.defaultTenantId): PickupRequest[] {
    return Array.from(this.pickupRequests.values()).map((req) => {
      const { ageHours, slaStatus } = this.seedDemo ? calculateSlaStatus(req.reportedAt, req.status) : calculatePickupDeadlineStatus(req);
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
    _tenantId = this.defaultTenantId,
    actorName = 'Warga'
  ): PickupRequest {
    const hh = this.households.get(params.householdId);
    if (!hh || !hh.active) throw new Error('Household tidak ditemukan atau tidak aktif');
    if (!Number.isSafeInteger(params.bagCount) || params.bagCount <= 0 || !Number.isFinite(params.estVolumeLiters) || params.estVolumeLiters <= 0) throw new Error('Jumlah kantong minimal 1');

    const newReqId = `req_${randomUUID()}`;
    const nowIso = new Date().toISOString();
    const scheduled = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(nowIso));
    const slaDeadline = new Date(Date.now() + (params.wasteType === 'RECYCLABLE' ? 168 : 24) * 3600 * 1000).toISOString();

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

    if(!this.seedDemo && Array.from(this.pickupRequests.values()).some(p=>p.householdId===hh.id&&p.wasteType===params.wasteType&&!['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED'].includes(p.status)))throw new Error('Masih ada laporan aktif untuk jenis sampah ini');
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

  public updatePickupRequest(
    requestId: string,
    patch: Partial<Pick<PickupRequest, 'wasteType' | 'bagCount' | 'estVolumeLiters' | 'notes'>>,
    actorName = 'Warga',
    actorRole: UserRole = 'CITIZEN'
  ): PickupRequest {
    const existing = this.pickupRequests.get(requestId);
    if (!existing) throw new Error('Request penjemputan tidak ditemukan');
    if (existing.status !== 'REPORTED' && existing.status !== 'SCHEDULED') {
      throw new Error('Hanya permintaan berstatus REPORTED atau SCHEDULED yang dapat diubah');
    }
    const updated: PickupRequest = { ...existing, ...patch };
    if(patch.wasteType&&patch.wasteType!==existing.wasteType){
      if(!this.seedDemo&&Array.from(this.pickupRequests.values()).some(p=>p.id!==existing.id&&p.householdId===existing.householdId&&p.wasteType===patch.wasteType&&!['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED'].includes(p.status)))throw new Error('Laporan aktif untuk jenis tersebut sudah ada');
      updated.slaDeadline=new Date(Date.parse(existing.reportedAt)+(patch.wasteType==='RECYCLABLE'?168:24)*3600000).toISOString();
    }
    this.pickupRequests.set(requestId, updated);
    this.recordAudit(actorName, actorRole, 'UPDATE_PICKUP_REQUEST', 'PickupRequest', `Mengubah request ${updated.id} (${updated.wasteType}, ${updated.bagCount} kantong)`);
    return updated;
  }

  public cancelPickupRequest(
    requestId: string,
    actorName = 'Warga',
    actorRole: UserRole = 'CITIZEN'
  ): boolean {
    const existing = this.pickupRequests.get(requestId);
    if (!existing) return false;
    if (existing.status !== 'REPORTED' && existing.status !== 'SCHEDULED') {
      throw new Error('Hanya permintaan berstatus REPORTED atau SCHEDULED yang dapat dibatalkan');
    }
    existing.status = 'CANCELLED';
    existing.slaStatus = 'NO_REQUEST';
    const hh = this.households.get(existing.householdId);
    if (hh && hh.currentPickupRequestId === requestId) {
      hh.currentPickupRequestId = undefined;
    }
    this.recordAudit(actorName, actorRole, 'CANCEL_PICKUP_REQUEST', 'PickupRequest', `Membatalkan permintaan penjemputan ${requestId} milik ${existing.headName}`);
    return true;
  }

  public verifyAndCompletePickup(
    requestId: string,
    rating: SortingRating,
    contaminations: ContaminationType[] = [],
    _notes?: string,
    collectorName = 'Budi Santoso'
  ): { request: PickupRequest; greenPointsEarned: number; newBalance: number } {
    const req = this.pickupRequests.get(requestId);
    if (!req) throw new Error('Request tidak ditemukan');
    if (['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED'].includes(req.status)) throw new Error('Request sudah diselesaikan sebelumnya (Idempotent)');

    if(req.wasteType==='B3_SPECIAL')throw new Error('B3 memerlukan proses pengelolaan khusus');
    if(!this.seedDemo&&req.status!=='ARRIVED')throw new Error('Petugas harus tiba sebelum verifikasi');
    const hh = this.households.get(req.householdId);
    if(!hh)throw new Error('Warga tidak ditemukan');
    const nowIso = new Date().toISOString();

    let earnedPoints = 0;
    let deltaScore = 0;

    if (req.wasteType === 'ORGANIC') {
      const previousDay=new Date(Date.now()-86400000).toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
      const consecutive=this.seedDemo||Array.from(this.pickupRequests.values()).some(p=>p.id!==req.id&&p.householdId===req.householdId&&p.wasteType==='ORGANIC'&&p.collectedAt&&new Date(p.collectedAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})===previousDay);
      const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
      const alreadyRewarded=!this.seedDemo&&this.pointTransactions.some(t=>t.householdId===req.householdId&&t.relatedRequestId&&new Date(t.timestamp).toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'})===today);
      const result = alreadyRewarded?{points:0,wasteScoreDelta:0,message:'Poin pickup harian telah diberikan'}:calculateGreenPointsEarned(rating, contaminations,consecutive);
      earnedPoints = result.points;
      deltaScore = result.wasteScoreDelta;

      if (hh) {
        hh.greenPoints += earnedPoints;
        hh.wasteScore = Math.min(100, Math.max(0, hh.wasteScore + deltaScore));
        hh.tier =
          hh.wasteScore >= 95 ? 'CHAMPION' : hh.wasteScore >= 85 ? 'GOLD' : hh.wasteScore >= 70 ? 'SILVER' : 'BRONZE';

        const pointTx: GreenPointTransaction = {
          id: `gpt_${randomUUID()}`,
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
    if(_notes)req.notes=[req.notes,_notes].filter(Boolean).join('\n');
    this.updateRouteStop(req,'COMPLETED');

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

    if(!this.seedDemo&&!['ASSIGNED','ON_ROUTE','ARRIVED'].includes(req.status))throw new Error('Pickup belum ditugaskan');
    if (['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','CANCELLED','FAILED_PICKUP'].includes(req.status)) throw new Error('Status pickup tidak dapat digagalkan');
    req.status = 'FAILED_PICKUP';
    req.slaStatus = 'FAILED';
    req.failedReason = reason;
    req.failedNotes = notes;

    this.updateRouteStop(req,'FAILED');
    const ticketNo = `WASTE-${randomUUID()}`;
    const newTicket: ComplaintTicket = {
      id: `comp_${randomUUID()}`,
      ticketNo,
      householdId: req.householdId,
      householdName: req.headName,
      householdAddress: req.address,
      phone: this.households.get(req.householdId)?.phone || '-',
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

  // --- VEHICLES CRUD ---

  public assignPickup(requestId:string,collectorId:string,vehicleId:string,actorName:string,actorRole:UserRole):PickupRequest{
    const p=this.pickupRequests.get(requestId),c=this.collectors.get(collectorId),v=this.vehicles.get(vehicleId);
    if(!p||!['REPORTED','SCHEDULED','RESCHEDULED','FAILED_PICKUP','ASSIGNED'].includes(p.status)||p.wasteType==='B3_SPECIAL')throw new Error('Pickup tidak dapat ditugaskan');
    if(!c?.active||!['PRESENT','ON_DUTY'].includes(c.attendanceStatus)||!v||['FULL','MAINTENANCE','BROKEN'].includes(v.status)||v.currentLoadKg>=v.capacityKg)throw new Error('Petugas atau kendaraan tidak tersedia');
    if(c.vehicleId&&c.vehicleId!==v.id)throw new Error('Armada tidak sesuai penugasan petugas');
    if(Array.from(this.pickupRequests.values()).some(q=>q.id!==p.id&&['ASSIGNED','ON_ROUTE','ARRIVED'].includes(q.status)&&((q.assignedVehicleId===v.id&&q.assignedCollectorId!==c.id)||(q.assignedCollectorId===c.id&&q.assignedVehicleId!==v.id))))throw new Error('Armada atau petugas telah ditugaskan');
    if(p.assignedRouteId&&this.routes.get(p.assignedRouteId)?.status!=='COMPLETED')throw new Error('Pickup sudah berada dalam rute aktif');
    if(!this.seedDemo){
      this.createRoute({name:'Pickup '+p.householdCode,zone:this.households.get(p.householdId)?.zone||'Operasional',date:p.scheduledDate,collectorId:c.id,vehicleId:v.id,pickupIds:[p.id]},actorName,actorRole);
      return p;
    }
    p.status='ASSIGNED';p.assignedCollectorId=c.id;p.assignedVehicleId=v.id;p.assignedRouteId=undefined;p.failedReason=undefined;p.failedNotes=undefined;
    this.recordAudit(actorName,actorRole,'ASSIGN_PICKUP','PickupRequest',p.id+' -> '+c.id+'/'+v.id);
    return p;
  }

  public transitionPickup(requestId:string,status:PickupRequest['status'],actorName:string,actorRole:UserRole):PickupRequest{
    const p=this.pickupRequests.get(requestId);
    const allowed:Partial<Record<PickupRequest['status'],PickupRequest['status'][]>>={ASSIGNED:['ON_ROUTE'],ON_ROUTE:['ARRIVED'],COLLECTED:['DELIVERED_TO_TPS'],DELIVERED_TO_TPS:['WEIGHED'],WEIGHED:['PROCESSED']};
    if(!p||!allowed[p.status]?.includes(status))throw new Error('Transisi pickup tidak valid');
    if(['ON_ROUTE','ARRIVED','DELIVERED_TO_TPS'].includes(status)&&!['COLLECTOR','FIELD_COORDINATOR','TPS_MANAGER','SUPER_ADMIN'].includes(actorRole))throw new Error('Akses ditolak');
    if(!this.seedDemo&&['WEIGHED','PROCESSED'].includes(status))throw new Error('Gunakan transaksi penimbangan atau pengolahan terkait');
    if(['WEIGHED','PROCESSED'].includes(status)&&!['TPS_OPERATOR','TPS_MANAGER','SUPER_ADMIN'].includes(actorRole))throw new Error('Akses ditolak');
    p.status=status;if(status==='ON_ROUTE'&&p.assignedRouteId){const route=this.routes.get(p.assignedRouteId);if(route)route.status='IN_PROGRESS';const v=p.assignedVehicleId?this.vehicles.get(p.assignedVehicleId):undefined;if(v&&v.status==='ASSIGNED')v.status='ON_ROUTE';}if(status==='ARRIVED')this.updateRouteStop(p,'ARRIVED');if(status==='DELIVERED_TO_TPS')this.updateRouteStop(p,'COMPLETED');this.recordAudit(actorName,actorRole,'PICKUP_TRANSITION','PickupRequest',p.id+' -> '+status);return p;
  }

  private updateRouteStop(p:PickupRequest,status:'ARRIVED'|'COMPLETED'|'FAILED'){
    if(!p.assignedRouteId)return;
    const route=this.routes.get(p.assignedRouteId);
    if(!route)return;
    const stop=route.stops.find(s=>s.pickupRequestId===p.id);
    if(stop)stop.status=status;
    route.completedStops=route.stops.filter(s=>s.status==='COMPLETED').length;
    if(route.stops.every(s=>s.status==='FAILED'||(s.status==='COMPLETED'&&['DELIVERED_TO_TPS','WEIGHED','PROCESSED'].includes(this.pickupRequests.get(s.pickupRequestId)?.status||'')))){route.status='COMPLETED';this.fleetPositions.delete(route.vehicleId);const c=this.collectors.get(route.collectorId);if(c?.activeRouteId===route.id){c.activeRouteId=undefined;if(c.attendanceStatus==='ON_DUTY')c.attendanceStatus='PRESENT';}const v=this.vehicles.get(route.vehicleId);if(v&&['ASSIGNED','ON_ROUTE'].includes(v.status))v.status='AVAILABLE';}
    else route.status='IN_PROGRESS';
  }

  public createRoute(input:{name:string;zone:string;date:string;collectorId:string;vehicleId:string;pickupIds:string[];ordering?:'MANUAL'|'OPTIMIZED';estimatedLoadKg?:number},actor:string,role:UserRole):Route{
    const c=this.collectors.get(input.collectorId),v=this.vehicles.get(input.vehicleId);
    if(!c?.active||!v||!['PRESENT','ON_DUTY'].includes(c.attendanceStatus)||!['AVAILABLE','ASSIGNED','ON_ROUTE'].includes(v.status)||v.currentLoadKg>=v.capacityKg)throw new Error('Petugas atau kendaraan tidak tersedia');
    if(c.vehicleId&&c.vehicleId!==v.id)throw new Error('Armada tidak sesuai petugas');
    if(Array.from(this.routes.values()).some(x=>x.status!=='COMPLETED'&&(x.collectorId===c.id||x.vehicleId===v.id)))throw new Error('Rute aktif sudah tersedia');
    if(!input.pickupIds.length||input.pickupIds.length>100||new Set(input.pickupIds).size!==input.pickupIds.length)throw new Error('Daftar pickup tidak valid');
    const pickups=input.pickupIds.map(id=>this.pickupRequests.get(id));
    if(pickups.some(p=>!p||!['REPORTED','SCHEDULED','RESCHEDULED','FAILED_PICKUP','ASSIGNED'].includes(p.status)||p.wasteType==='B3_SPECIAL'||(p.assignedRouteId&&this.routes.get(p.assignedRouteId)?.status!=='COMPLETED')))throw new Error('Pickup tidak tersedia');
    const capacity=assessRouteCapacity(v.capacityKg,v.currentLoadKg,input.estimatedLoadKg);
    const planning=planStops(pickups as PickupRequest[],v,input.ordering==='OPTIMIZED');
    const requests=planning.ordered;
    if(requests.some(p=>p.wasteType!==requests[0].wasteType))throw new Error('Satu rute untuk satu jenis sampah');
    if(requests.some(p=>p.status==='ASSIGNED'&&(p.assignedCollectorId!==c.id||p.assignedVehicleId!==v.id)))throw new Error('Pickup telah ditugaskan ke petugas/armada lain');
    if(Array.from(this.pickupRequests.values()).some(p=>!input.pickupIds.includes(p.id)&&['ASSIGNED','ON_ROUTE','ARRIVED','COLLECTED'].includes(p.status)&&(p.assignedCollectorId===c.id||p.assignedVehicleId===v.id)))throw new Error('Masih ada pickup aktif di luar rute');
    const id='route_'+randomUUID();
    const route:Route={...capacity,id,tpsId:v.tpsId,name:input.name,zone:input.zone,wasteType:requests[0].wasteType,collectorId:c.id,collectorName:c.name,vehicleId:v.id,vehiclePlate:v.plateNumber,status:'PLANNED',date:input.date,totalStops:requests.length,completedStops:0,estDistanceKm:planning.estimatedStraightLineKm??0,distanceEstimateType:planning.estimatedStraightLineKm===null?'UNAVAILABLE':'STRAIGHT_LINE',stops:requests.map((p,i)=>({id:'stop_'+randomUUID(),routeId:id,householdId:p.householdId,pickupRequestId:p.id,sequence:i+1,status:'PENDING',householdCode:p.householdCode,headName:p.headName,address:p.address,wasteType:p.wasteType,bagCount:p.bagCount,lat:p.lat,lng:p.lng,priorityScore:planning.scores[p.id]}))};
    this.routes.set(id,route);
    for(const p of requests){p.status='ASSIGNED';p.assignedCollectorId=c.id;p.assignedVehicleId=v.id;p.assignedRouteId=id;p.scheduledDate=input.date;p.failedReason=undefined;p.failedNotes=undefined;}
    c.activeRouteId=id;c.attendanceStatus='ON_DUTY';v.status='ASSIGNED';
    this.recordAudit(actor,role,'CREATE_ROUTE','Route',id+' ('+requests.length+' stops)');return route;
  }

  public getRoutes(){return Array.from(this.routes.values());}
  public getFleetPositions(collectorId?:string,now=Date.now()){
    return Array.from(this.fleetPositions.values()).filter(p=>(!collectorId||p.collectorId===collectorId)&&!!this.routes.get(p.routeId)&&this.routes.get(p.routeId)?.status!=='COMPLETED'&&this.collectors.get(p.collectorId)?.activeRouteId===p.routeId&&now-Date.parse(p.receivedAt)<=120000);
  }
  public reportFleetPosition(routeId:string,input:{lat:number;lng:number;accuracyMeters:number;capturedAt:string},collectorId:string,actorId:string){
    const route=this.routes.get(routeId);if(!route||route.status==='COMPLETED'||route.collectorId!==collectorId||this.collectors.get(collectorId)?.activeRouteId!==route.id)throw new Error('Rute aktif petugas diperlukan');
    validateFleetPosition(input);
    const old=this.fleetPositions.get(route.vehicleId);
    if(old&&old.routeId===routeId&&Date.parse(input.capturedAt)<=Date.parse(old.capturedAt))throw new Error('GPS lebih lama dari posisi terakhir');
    const row={...input,id:route.vehicleId,vehicleId:route.vehicleId,routeId,collectorId,actorId,receivedAt:new Date().toISOString()};
    this.fleetPositions.set(row.id,row);return row;
  }
  public stopFleetPosition(collectorId:string,actorId:string){for(const p of this.fleetPositions.values())if(p.collectorId===collectorId&&p.actorId===actorId)this.fleetPositions.delete(p.id);}
  public getRoadPlanningInput(routeId:string){
    const route=this.routes.get(routeId),vehicle=route?this.vehicles.get(route.vehicleId):undefined;
    if(!route||!vehicle||route.status!=='PLANNED'||route.stops.some(s=>s.status!=='PENDING'))throw new Error('Hanya rute belum berjalan dapat dioptimasi');
    const latest=this.getFleetPositions(route.collectorId).find(p=>p.routeId===route.id);
    return {origin:latest||vehicle,stops:route.stops.map(s=>({id:s.id,lat:s.lat,lng:s.lng,priorityScore:s.priorityScore}))};
  }
  public applyRoadPlan(routeId:string,plan:{ids:string[];distanceKm:number;durationSeconds:number},actor:string,role:UserRole){
    const route=this.routes.get(routeId);this.getRoadPlanningInput(routeId);
    if(!route||plan.ids.length!==route.stops.length||new Set(plan.ids).size!==plan.ids.length||plan.ids.some(id=>!route.stops.some(s=>s.id===id)))throw new Error('Rute jalan tidak sesuai pemberhentian');
    route.stops=plan.ids.map((id,i)=>({...route.stops.find(s=>s.id===id)!,sequence:i+1}));
    route.estDistanceKm=plan.distanceKm;route.distanceEstimateType='ROAD';route.roadDurationSeconds=plan.durationSeconds;route.roadPlannedAt=new Date().toISOString();
    this.recordAudit(actor,role,'ROAD_PLAN','Route',routeId);return route;
  }

  public getInventory(){return Array.from(this.inventory.values());}
  public getPointTransactions(){return this.pointTransactions;}
  public getRewardCatalog(){return Array.from(this.catalog.values());}
  public getRedemptions(){return Array.from(this.redemptions.values());}
  public createReward(input:Omit<RewardCatalogItem,'id'>,actor:string,role:UserRole){
    if(!Number.isSafeInteger(input.pointsRequired)||input.pointsRequired<=0||!Number.isSafeInteger(input.stock)||input.stock<0||!input.name.trim())throw new Error('Reward tidak valid');
    const item={...input,id:'reward_'+randomUUID()};
    this.catalog.set(item.id,item);
    if(!this.seedDemo)this.recordRewardMovement(item,item.stock,'OPENING','Stok awal katalog',actor);
    this.recordAudit(actor,role,'CREATE_REWARD','RewardCatalogItem',item.id);return item;
  }
  public getRewardMovements(){return Array.from(this.rewardMovements.values());}
  public getRewardOpeningReviews(){return Array.from(this.rewardOpeningReviews.values());}
  public getRewardOpeningCandidates(){
    const moves=this.getRewardMovements(),reviews=this.getRewardOpeningReviews();
    return this.getRewardCatalog().flatMap(item=>{
      const own=moves.filter(m=>m.rewardId===item.id);
      if(own.some(m=>m.kind==='OPENING')||reviews.some(r=>r.rewardId===item.id&&r.status==='APPROVED'))return [];
      const openingStock=item.stock-own.reduce((sum,m)=>sum+m.delta,0);
      const status=reviews.some(r=>r.rewardId===item.id&&r.status==='PENDING')?'PENDING':Number.isSafeInteger(openingStock)&&openingStock>=0?'REVIEW_REQUIRED':'INVESTIGATE';
      return [{id:item.id,rewardId:item.id,rewardName:item.name,stock:item.stock,openingStock,status}];
    });
  }
  private rewardOpeningDifference(id:string,claimed:number){
    const item=this.catalog.get(id),moves=this.getRewardMovements().filter(x=>x.rewardId===id);
    if(!item||moves.some(x=>x.kind==='OPENING'))throw new Error('Reward sudah memiliki ledger stok awal atau tidak ditemukan');
    validateRewardOpening(item.stock,moves.map(x=>x.delta),claimed);
    return item;
  }
  public proposeRewardOpening(input:{rewardId:string;openingStock:number;reference:string;reason:string},actorId:string,actor:string,role:UserRole){
    const item=this.rewardOpeningDifference(input.rewardId,input.openingStock);
    if(!input.reference.trim()||!input.reason.trim()||this.getRewardOpeningReviews().some(x=>x.rewardId===item.id&&x.status!=='REJECTED'))throw new Error('Pengajuan stok awal tidak valid atau sudah tersedia');
    const review:import('../types/index.ts').RewardOpeningReview={...input,id:'rewardopening_'+randomUUID(),rewardName:item.name,status:'PENDING',proposedBy:actorId,proposedAt:new Date().toISOString()};
    this.rewardOpeningReviews.set(review.id,review);this.recordAudit(actor,role,'REWARD_OPENING_PROPOSE','RewardOpeningReview',review.id);return review;
  }
  public decideRewardOpening(id:string,decision:'APPROVED'|'REJECTED',reason:string,actorId:string,actor:string,role:UserRole){
    const review=this.rewardOpeningReviews.get(id);
    if(!review||review.status!=='PENDING'||review.proposedBy===actorId||!reason.trim()||!['APPROVED','REJECTED'].includes(decision))throw new Error('Perlu pemeriksa berbeda dan pengajuan aktif');
    if(decision==='APPROVED')this.rewardOpeningDifference(review.rewardId,review.openingStock);
    review.status=decision;review.decidedBy=actorId;review.decidedAt=new Date().toISOString();review.decisionNotes=reason.trim();
    this.recordAudit(actor,role,'REWARD_OPENING_'+decision,'RewardOpeningReview',id);return review;
  }
  private recordRewardMovement(item:RewardCatalogItem,delta:number,kind:import('../types/index.ts').RewardStockMovement['kind'],reason:string,actorName:string,redemptionId?:string){
    const movement:import('../types/index.ts').RewardStockMovement={id:'rewardstock_'+randomUUID(),rewardId:item.id,rewardName:item.name,delta,stockAfter:item.stock,kind,redemptionId,reason,actorName,timestamp:new Date().toISOString()};
    this.rewardMovements.set(movement.id,movement);return movement;
  }
  public restockReward(id:string,quantity:number,reason:string,actor:string,role:UserRole){
    const item=this.catalog.get(id);
    if(!item||!Number.isSafeInteger(quantity)||quantity<=0||!reason.trim())throw new Error('Penambahan stok tidak valid');
    item.stock=rewardStockAfter(item.stock,quantity);
    const movement=this.recordRewardMovement(item,quantity,'RESTOCK',reason.trim(),actor);
    this.recordAudit(actor,role,'REWARD_RESTOCK','RewardCatalogItem',movement.id);return movement;
  }
  public cancelRedemption(id:string,reason:string,actor:string,role:UserRole){
    const x=this.redemptions.get(id),h=x?this.households.get(x.householdId):undefined,item=x?this.catalog.get(x.rewardId):undefined;
    if(!x||!h||!item||!reason.trim())throw new Error('Penukaran tidak valid');
    const refunded=rewardRefund(item.stock,h.greenPoints,x.pointsSpent,x.status);
    item.stock=refunded.stock;h.greenPoints=refunded.balance;x.status='CANCELLED';x.cancelledAt=new Date().toISOString();x.cancellationReason=reason.trim();
    this.pointTransactions.unshift({id:'gpt_'+randomUUID(),householdId:h.id,householdCode:h.code,householdName:h.headName,pointsChange:x.pointsSpent,balanceAfter:h.greenPoints,reason:'Pengembalian penukaran '+x.id,timestamp:x.cancelledAt});
    this.recordRewardMovement(item,1,'REFUND',reason.trim(),actor,x.id);
    this.recordAudit(actor,role,'CANCEL_REDEMPTION','RewardRedemption',x.id);return x;
  }
  public redeemReward(householdId:string,rewardId:string,actor:string,role:UserRole){
    const h=this.households.get(householdId),reward=this.catalog.get(rewardId);
    if(!h?.active||!reward||reward.stock<1||h.greenPoints<reward.pointsRequired)throw new Error('Poin atau stok tidak cukup');
    const remaining=rewardStockAfter(reward.stock,-1);
    h.greenPoints-=reward.pointsRequired;reward.stock=remaining;
    const redemption:RewardRedemption={id:'redemption_'+randomUUID(),householdId:h.id,householdName:h.headName,rewardId:reward.id,rewardName:reward.name,pointsSpent:reward.pointsRequired,status:'PENDING',timestamp:new Date().toISOString()};
    this.redemptions.set(redemption.id,redemption);
    if(!this.seedDemo)this.recordRewardMovement(reward,-1,'REDEEM','Penukaran Green Point',actor,redemption.id);
    this.pointTransactions.unshift({id:'gpt_'+randomUUID(),householdId:h.id,householdCode:h.code,householdName:h.headName,pointsChange:-reward.pointsRequired,balanceAfter:h.greenPoints,reason:'Penukaran reward '+reward.name,timestamp:redemption.timestamp});
    this.recordAudit(actor,role,'REDEEM_REWARD','RewardRedemption',redemption.id);return redemption;
  }
  public transitionRedemption(id:string,status:RewardRedemption['status'],actor:string,role:UserRole){
    const x=this.redemptions.get(id);
    if(!x||!((x.status==='PENDING'&&status==='READY_FOR_PICKUP')||(x.status==='READY_FOR_PICKUP'&&status==='COLLECTED')))throw new Error('Transisi reward tidak valid');
    x.status=status;this.recordAudit(actor,role,'REWARD_TRANSITION','RewardRedemption',id+' -> '+status);return x;
  }

  public getVehicles(): Vehicle[] {
    return Array.from(this.vehicles.values());
  }

  public createVehicle(
    params: Omit<Vehicle, 'id' | 'tpsId' | 'lat' | 'lng'> & { lat?: number; lng?: number },
    actorName = 'Koordinator Armada',
    actorRole: UserRole = 'FIELD_COORDINATOR'
  ): Vehicle {
    if(!this.seedDemo&&Array.from(this.vehicles.values()).some(v=>v.plateNumber.toUpperCase()===params.plateNumber.trim().toUpperCase()))throw new Error('Nomor polisi sudah terdaftar');
    if(!this.seedDemo&&((params.currentLoadKg||0)!==0||!Number.isFinite(params.capacityKg)||params.capacityKg<=0))throw new Error('Armada baru wajib kosong dan kapasitas valid');
    const vehicle: Vehicle = {
      id: `veh_${randomUUID()}`,
      tpsId: 'tps_001',
      plateNumber: params.plateNumber.trim().toUpperCase(),
      name: params.name,
      type: params.type,
      capacityKg: params.capacityKg,
      currentLoadKg: params.currentLoadKg || 0,
      status: params.status || 'AVAILABLE',
      driverName: params.driverName,
      fuelPercent: params.fuelPercent ?? 100,
      odometerKm: params.odometerKm ?? 0,
      lat: params.lat ?? (this.seedDemo?-6.9175:0),
      lng: params.lng ?? (this.seedDemo?107.6191:0),
    };
    this.vehicles.set(vehicle.id, vehicle);
    this.recordAudit(actorName, actorRole, 'CREATE_VEHICLE', 'Vehicle', `Menambah armada ${vehicle.plateNumber} (${vehicle.name})`);
    return vehicle;
  }

  public updateVehicle(
    id: string,
    patch: Partial<Vehicle>,
    actorName = 'Koordinator Armada',
    actorRole: UserRole = 'FIELD_COORDINATOR'
  ): Vehicle {
    const existing = this.vehicles.get(id);
    if (!existing) throw new Error('Armada tidak ditemukan');
    const updated: Vehicle = { ...existing, ...patch,plateNumber:(patch.plateNumber??existing.plateNumber).trim().toUpperCase() };
    if(!this.seedDemo&&(updated.currentLoadKg>updated.capacityKg||Array.from(this.vehicles.values()).some(v=>v.id!==id&&v.plateNumber.toUpperCase()===updated.plateNumber.trim().toUpperCase())))throw new Error('Kapasitas atau nomor polisi tidak valid');
    if(!this.seedDemo&&patch.status&&patch.status!=='MAINTENANCE'&&Array.from(this.maintenanceRecords.values()).some(m=>m.vehicleId===id&&m.status==='IN_PROGRESS'))throw new Error('Maintenance masih berjalan');
    if(!this.seedDemo&&patch.status==='AVAILABLE'&&Array.from(this.pickupRequests.values()).some(p=>p.assignedVehicleId===id&&['ASSIGNED','ON_ROUTE','ARRIVED','COLLECTED'].includes(p.status)))throw new Error('Armada masih memiliki pickup aktif');
    this.vehicles.set(id, updated);
    this.recordAudit(actorName, actorRole, 'UPDATE_VEHICLE', 'Vehicle', `Memperbarui armada ${updated.plateNumber} (status: ${updated.status})`);
    return updated;
  }

  public deleteVehicle(id: string, actorName = 'Koordinator Armada', actorRole: UserRole = 'FIELD_COORDINATOR'): boolean {
    const existing = this.vehicles.get(id);
    if (!existing) return false;
    this.vehicles.delete(id);
    this.recordAudit(actorName, actorRole, 'DELETE_VEHICLE', 'Vehicle', `Menghapus armada ${existing.plateNumber}`);
    return true;
  }

  // --- COLLECTORS CRUD ---
  public getCollectors(): Collector[] {
    if(this.seedDemo)return Array.from(this.collectors.values());
    const counts=completedPickupCounts(Array.from(this.pickupRequests.values()));
    return Array.from(this.collectors.values(),c=>({...c,completedTodayCount:counts.get(c.id)||0}));
  }

  public createCollector(
    params: Omit<Collector, 'id' | 'tpsId' | 'rating' | 'completedTodayCount'> & { rating?: number; completedTodayCount?: number },
    actorName = 'Koordinator Lapangan',
    actorRole: UserRole = 'FIELD_COORDINATOR'
  ): Collector {
    if(params.vehicleId&&!this.vehicles.has(params.vehicleId))throw new Error('Armada tidak ditemukan');
    const collector: Collector = {
      id: `col_${randomUUID()}`,
      name: params.name,
      phone: params.phone,
      tpsId: 'tps_001',
      vehicleId: params.vehicleId,
      rating: this.seedDemo?(params.rating??4.8):0,
      active: params.active ?? true,
      completedTodayCount: this.seedDemo?(params.completedTodayCount??0):0,
      attendanceStatus: params.attendanceStatus || 'PRESENT',
    };
    this.collectors.set(collector.id, collector);
    this.recordAudit(actorName, actorRole, 'CREATE_COLLECTOR', 'Collector', `Menambah petugas baru ${collector.name}`);
    return collector;
  }

  public updateCollector(
    id: string,
    patch: Partial<Collector>,
    actorName = 'Koordinator Lapangan',
    actorRole: UserRole = 'FIELD_COORDINATOR'
  ): Collector {
    const existing = this.collectors.get(id);
    if (!existing) throw new Error('Petugas tidak ditemukan');
    const updated: Collector = { ...existing, ...patch };
    if(updated.vehicleId&&!this.vehicles.has(updated.vehicleId))throw new Error('Armada tidak ditemukan');
    if(!this.seedDemo&&Array.from(this.pickupRequests.values()).some(p=>p.assignedCollectorId===id&&['ASSIGNED','ON_ROUTE','ARRIVED','COLLECTED'].includes(p.status))&&(updated.active===false||['LEAVE','OFF'].includes(updated.attendanceStatus)||updated.vehicleId!==existing.vehicleId))throw new Error('Petugas masih memiliki pickup aktif');
    this.collectors.set(id, updated);
    this.recordAudit(actorName, actorRole, 'UPDATE_COLLECTOR', 'Collector', `Memperbarui petugas ${updated.name} (status: ${updated.attendanceStatus})`);
    return updated;
  }

  public deleteCollector(id: string, actorName = 'Koordinator Lapangan', actorRole: UserRole = 'FIELD_COORDINATOR'): boolean {
    const existing = this.collectors.get(id);
    if (!existing) return false;
    this.collectors.delete(id);
    this.recordAudit(actorName, actorRole, 'DELETE_COLLECTOR', 'Collector', `Menghapus petugas ${existing.name}`);
    return true;
  }

  // --- MATERIALS CRUD ---
  public getMaterials(): WasteMaterial[] {
    return Array.from(this.materials.values());
  }

  public createMaterial(
    params: Omit<WasteMaterial, 'id' | 'effectiveDate'> & { effectiveDate?: string },
    actorName = 'Operator Bank Sampah',
    actorRole: UserRole = 'WASTE_BANK_OPERATOR'
  ): WasteMaterial {
    if (!Number.isSafeInteger(params.purchasePricePerKg) || !Number.isSafeInteger(params.sellingPricePerKg) || params.purchasePricePerKg < 0 || params.sellingPricePerKg < params.purchasePricePerKg || Array.from(this.materials.values()).some(m=>m.code===params.code)) throw new Error('Kode atau harga material tidak valid');
    const mat: WasteMaterial = {
      id: `mat_${randomUUID()}`,
      code: params.code,
      name: params.name,
      category: params.category,
      unit: params.unit || 'kg',
      grade: params.grade || 'A',
      purchasePricePerKg: params.purchasePricePerKg,
      sellingPricePerKg: params.sellingPricePerKg,
      effectiveDate: params.effectiveDate || new Date().toISOString().split('T')[0],
      stockKg: params.stockKg ?? 0,
    };
    this.materials.set(mat.id, mat);
    const inv:InventoryItem={id:'inventory_'+randomUUID(),tpsId:'tps_001',materialCode:mat.code,category:mat.category,name:mat.name,currentStockKg:mat.stockKg,minThresholdKg:0,locationBin:'UNASSIGNED',avgPurchasePrice:mat.purchasePricePerKg,estSalesPrice:mat.sellingPricePerKg};
    this.inventory.set(inv.id,inv);
    this.recordAudit(actorName, actorRole, 'CREATE_MATERIAL', 'WasteMaterial', `Menambah katalog material ${mat.code} - ${mat.name}`);
    return mat;
  }

  public updateMaterial(
    id: string,
    patch: Partial<WasteMaterial>,
    actorName = 'Operator Bank Sampah',
    actorRole: UserRole = 'WASTE_BANK_OPERATOR'
  ): WasteMaterial {
    const existing = this.materials.get(id);
    if (!existing) throw new Error('Material tidak ditemukan');
    if(!this.seedDemo&&(patch.purchasePricePerKg!==undefined||patch.sellingPricePerKg!==undefined||patch.effectiveDate!==undefined))throw new Error('Gunakan pengajuan dan persetujuan harga');
    const updated: WasteMaterial = {
      ...existing,
      ...patch,
      effectiveDate: patch.effectiveDate || existing.effectiveDate,
    };
    if (!Number.isSafeInteger(updated.purchasePricePerKg) || !Number.isSafeInteger(updated.sellingPricePerKg) || updated.purchasePricePerKg < 0 || updated.sellingPricePerKg < updated.purchasePricePerKg || Array.from(this.materials.values()).some(m=>m.id!==id&&m.code===updated.code)) throw new Error('Kode atau harga material tidak valid');
    this.materials.set(id, updated);
    for(const inv of this.inventory.values())if(inv.materialCode===existing.code){inv.materialCode=updated.code;inv.name=updated.name;inv.category=updated.category;inv.avgPurchasePrice=updated.purchasePricePerKg;inv.estSalesPrice=updated.sellingPricePerKg;}
    this.recordAudit(actorName, actorRole, 'UPDATE_MATERIAL', 'WasteMaterial', `Memperbarui harga/data ${updated.name} (Beli Rp ${updated.purchasePricePerKg}, Jual Rp ${updated.sellingPricePerKg})`);
    return updated;
  }

  public deleteMaterial(id: string, actorName = 'Operator Bank Sampah', actorRole: UserRole = 'WASTE_BANK_OPERATOR'): boolean {
    const existing = this.materials.get(id);
    if (!existing) return false;
    this.materials.delete(id);
    for(const [key,inv] of this.inventory)if(inv.materialCode===existing.code)this.inventory.delete(key);
    this.recordAudit(actorName, actorRole, 'DELETE_MATERIAL', 'WasteMaterial', `Menghapus material ${existing.name}`);
    return true;
  }

  public getPriceChanges(){return Array.from(this.priceChanges.values());}
  public proposePrice(input:{materialId:string;purchasePricePerKg:number;sellingPricePerKg:number;reason:string},actorId:string,actor:string,role:UserRole){
    const material=this.materials.get(input.materialId);
    if(!material||!Number.isSafeInteger(input.purchasePricePerKg)||!Number.isSafeInteger(input.sellingPricePerKg)||input.purchasePricePerKg<0||input.sellingPricePerKg<input.purchasePricePerKg||!input.reason.trim())throw new Error('Pengajuan harga tidak valid');
    if(Array.from(this.priceChanges.values()).some(p=>p.materialId===material.id&&p.status==='PENDING'))throw new Error('Masih ada pengajuan harga aktif');
    const change:import('../types/index.ts').PriceChange={...input,id:'price_'+randomUUID(),materialName:material.name,oldPurchasePricePerKg:material.purchasePricePerKg,oldSellingPricePerKg:material.sellingPricePerKg,status:'PENDING',proposedBy:actorId,proposedByName:actor,proposedAt:new Date().toISOString()};
    this.priceChanges.set(change.id,change);this.recordAudit(actor,role,'PRICE_PROPOSE','PriceChange',change.id);return change;
  }
  public decidePrice(id:string,decision:'APPROVED'|'REJECTED',reason:string,actorId:string,actor:string,role:UserRole){
    const x=this.priceChanges.get(id),m=x?this.materials.get(x.materialId):undefined;
    if(!x||!m||x.status!=='PENDING'||x.proposedBy===actorId||!reason.trim())throw new Error('Butuh peninjau lain dan pengajuan aktif');
    if(decision==='APPROVED'){
      if(m.purchasePricePerKg!==x.oldPurchasePricePerKg||m.sellingPricePerKg!==x.oldSellingPricePerKg)throw new Error('Harga dasar berubah; tolak dan ajukan ulang');
      m.purchasePricePerKg=x.purchasePricePerKg;m.sellingPricePerKg=x.sellingPricePerKg;m.effectiveDate=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
      for(const inv of this.inventory.values())if(inv.materialCode===m.code){inv.avgPurchasePrice=m.purchasePricePerKg;inv.estSalesPrice=m.sellingPricePerKg;}
    }
    x.status=decision;x.decidedBy=actorId;x.decidedByName=actor;x.decidedAt=new Date().toISOString();x.decisionNotes=reason;
    this.recordAudit(actor,role,'PRICE_'+decision,'PriceChange',id);return x;
  }
  public getMaintenanceRecords(){return Array.from(this.maintenanceRecords.values());}
  public createMaintenance(input:{vehicleId:string;scheduledDate:string;description:string},actor:string,role:UserRole){
    const v=this.vehicles.get(input.vehicleId);
    if(!v||!input.description.trim())throw new Error('Armada tidak valid');
    const x:import('../types/index.ts').MaintenanceRecord={...input,id:'maintenance_'+randomUUID(),vehiclePlate:v.plateNumber,status:'PLANNED',createdAt:new Date().toISOString()};
    this.maintenanceRecords.set(x.id,x);this.recordAudit(actor,role,'MAINTENANCE_PLAN','MaintenanceRecord',x.id);return x;
  }
  public transitionMaintenance(id:string,status:'IN_PROGRESS'|'COMPLETED',notes:string,actor:string,role:UserRole){
    const x=this.maintenanceRecords.get(id),v=x?this.vehicles.get(x.vehicleId):undefined;
    if(!x||!v||!notes.trim()||!((x.status==='PLANNED'&&status==='IN_PROGRESS')||(x.status==='IN_PROGRESS'&&status==='COMPLETED')))throw new Error('Transisi maintenance tidak valid');
    if(status==='IN_PROGRESS'){
      if(v.status!=='AVAILABLE'||Array.from(this.routes.values()).some(r=>r.vehicleId===v.id&&r.status!=='COMPLETED')||Array.from(this.maintenanceRecords.values()).some(m=>m.vehicleId===v.id&&m.status==='IN_PROGRESS'))throw new Error('Armada sedang digunakan atau maintenance lain aktif');
      v.status='MAINTENANCE';
    }else{if(v.status==='MAINTENANCE')v.status='AVAILABLE';x.completedAt=new Date().toISOString();}
    x.status=status;x.notes=notes;this.recordAudit(actor,role,'MAINTENANCE_'+status,'MaintenanceRecord',id);return x;
  }
  public getPickupEvidence(pickupId:string){return Array.from(this.pickupEvidence.values()).filter(e=>e.pickupId===pickupId);}
  public recordPickupEvidence(pickupId:string,input:{capturedAt:string;latitude?:number;longitude?:number;accuracyMeters?:number;photoJpeg?:string;notes:string},actorId:string,actorName:string,role:UserRole){
    const p=this.pickupRequests.get(pickupId);
    if(!p||!['ARRIVED','COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','FAILED_PICKUP'].includes(p.status))throw new Error('Pickup belum mencapai tahap bukti lapangan');
    const captured=Date.parse(input.capturedAt),now=Date.now();
    if(!Number.isFinite(captured)||captured>now+300000||captured<now-86400000*7)throw new Error('Waktu bukti tidak valid');
    const gps=input.latitude!==undefined||input.longitude!==undefined||input.accuracyMeters!==undefined;
    if(gps&&(!Number.isFinite(input.latitude)||!Number.isFinite(input.longitude)||!Number.isFinite(input.accuracyMeters)||Math.abs(input.latitude!)>90||Math.abs(input.longitude!)>180||input.accuracyMeters!<0||input.accuracyMeters!>10000))throw new Error('GPS tidak lengkap atau tidak valid');
    if(!gps&&!input.photoJpeg)throw new Error('Minimal GPS atau foto');
    if(input.photoJpeg){const bytes=Buffer.from(input.photoJpeg,'base64');if(bytes.length<4||bytes.length>30000||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217||bytes.toString('base64')!==input.photoJpeg)throw new Error('Foto JPEG tidak valid');}
    if(this.getPickupEvidence(pickupId).length>=3)throw new Error('Maksimal tiga bukti per pickup');
    const e:import('../types/index.ts').PickupEvidence={...input,id:'evidence_'+randomUUID(),pickupId,householdId:p.householdId,actorId,actorName,receivedAt:new Date(now).toISOString()};
    this.pickupEvidence.set(e.id,e);this.recordAudit(actorName,role,'PICKUP_EVIDENCE','PickupEvidence',e.id+' / '+pickupId);return e;
  }
  public getSafetyChecks(){return Array.from(this.safetyChecks.values());}
  public recordSafetyCheck(input:{collectorId:string;gloves:boolean;mask:boolean;boots:boolean;vest:boolean;tools:boolean;notes:string},actor:string,role:UserRole){
    const c=this.collectors.get(input.collectorId);
    if(!c?.active)throw new Error('Petugas tidak valid');
    const x:import('../types/index.ts').SafetyCheck={...input,id:'safety_'+randomUUID(),collectorName:c.name,passed:input.gloves&&input.mask&&input.boots&&input.vest&&input.tools,checkedAt:new Date().toISOString(),checkedBy:actor};
    this.safetyChecks.set(x.id,x);this.recordAudit(actor,role,'SAFETY_CHECK','SafetyCheck',x.id);return x;
  }
  public runServiceRoutine(weeklyDay:number,actor:string,role:UserRole){
    if(!Number.isInteger(weeklyDay)||weeklyDay<1||weeklyDay>7)throw new Error('Hari mingguan harus 1–7');
    const now=Date.now(),date=jakartaDate(now),scheduled:string[]=[];
    for(const p of this.pickupRequests.values()){
      if(!this.households.get(p.householdId)?.active||!eligibleForRoutine(p,weeklyDay,now)||(p.assignedRouteId&&this.routes.get(p.assignedRouteId)?.status!=='COMPLETED'))continue;
      this.schedulePickup(p.id,date,actor,role);scheduled.push(p.id);
    }
    const invoices=this.generateInvoices(date.slice(0,7),actor,role);
    return {date,weeklyDay,scheduled:scheduled.length,invoicesCreated:invoices.created};
  }
  public schedulePickup(id:string,date:string,actor:string,role:UserRole){
    const p=this.pickupRequests.get(id);
    if(!p||!['REPORTED','SCHEDULED','RESCHEDULED','FAILED_PICKUP'].includes(p.status)||p.wasteType==='B3_SPECIAL'||(p.assignedRouteId&&this.routes.get(p.assignedRouteId)?.status!=='COMPLETED'))throw new Error('Laporan tidak dapat dijadwalkan');
    const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'});
    if(date<today)throw new Error('Tanggal jadwal sudah lewat');
    p.status=p.status==='REPORTED'?'SCHEDULED':'RESCHEDULED';p.scheduledDate=date;p.assignedRouteId=undefined;p.assignedCollectorId=undefined;p.assignedVehicleId=undefined;
    this.recordAudit(actor,role,'PICKUP_SCHEDULE','PickupRequest',id+' '+date);return p;
  }

  // --- OFFTAKERS CRUD ---
  public getOfftakers(): Offtaker[] {
    return Array.from(this.offtakers.values());
  }

  public createOfftaker(
    params: Omit<Offtaker, 'id'>,
    actorName = 'Manager TPS',
    actorRole: UserRole = 'TPS_MANAGER'
  ): Offtaker {
    const off: Offtaker = {
      id: `off_${randomUUID()}`,
      ...params,
    };
    this.offtakers.set(off.id, off);
    this.recordAudit(actorName, actorRole, 'CREATE_OFFTAKER', 'Offtaker', `Menambah mitra off-taker ${off.companyName}`);
    return off;
  }

  public updateOfftaker(
    id: string,
    patch: Partial<Offtaker>,
    actorName = 'Manager TPS',
    actorRole: UserRole = 'TPS_MANAGER'
  ): Offtaker {
    const existing = this.offtakers.get(id);
    if (!existing) throw new Error('Mitra off-taker tidak ditemukan');
    const updated: Offtaker = { ...existing, ...patch };
    this.offtakers.set(id, updated);
    this.recordAudit(actorName, actorRole, 'UPDATE_OFFTAKER', 'Offtaker', `Memperbarui mitra ${updated.companyName} (${updated.contractStatus})`);
    return updated;
  }

  public deleteOfftaker(id: string, actorName = 'Manager TPS', actorRole: UserRole = 'TPS_MANAGER'): boolean {
    const existing = this.offtakers.get(id);
    if (!existing) return false;
    this.offtakers.delete(id);
    this.recordAudit(actorName, actorRole, 'DELETE_OFFTAKER', 'Offtaker', `Menghapus mitra off-taker ${existing.companyName}`);
    return true;
  }

  public getMaterialSales(): MaterialSale[] {
    return this.materialSales;
  }

  // --- BANK SAMPAH ---
  public getWasteBankTransactions(): WasteBankTransaction[] {
    return this.bankTransactions;
  }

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
    if (!hh || !hh.active || !mat) throw new Error('Data Warga atau Material tidak ditemukan atau tidak aktif');
    if (!Number.isFinite(params.grossWeightKg) || !Number.isFinite(params.deductionKg) || params.grossWeightKg <= params.deductionKg || params.deductionKg < 0) throw new Error('Berat tidak boleh bernilai negatif');

    const netWeightKg = this.seedDemo?Math.max(0,params.grossWeightKg-params.deductionKg):(grams(params.grossWeightKg)-grams(params.deductionKg))/1000;
    const amountRp = Math.round(netWeightKg * mat.purchasePricePerKg);
    if (!Number.isSafeInteger(amountRp) || !Number.isSafeInteger(hh.bankBalance + amountRp)) throw new Error('Nominal melebihi batas');

    hh.bankBalance += amountRp;
    mat.stockKg = this.seedDemo?mat.stockKg+netWeightKg:(grams(mat.stockKg)+grams(netWeightKg))/1000;

    for (const inv of this.inventory.values()) {
      if (inv.materialCode === mat.code) {
        inv.currentStockKg = this.seedDemo?inv.currentStockKg+netWeightKg:(grams(inv.currentStockKg)+grams(netWeightKg))/1000;
      }
    }

    const tx: WasteBankTransaction = {
      id: `wbtx_${randomUUID()}`,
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

  public voidWasteBankTransaction(txId: string, actorName = 'Manager TPS', actorRole: UserRole = 'TPS_MANAGER'): WasteBankTransaction {
    const tx = this.bankTransactions.find((t) => t.id === txId);
    if (!tx) throw new Error('Transaksi Bank Sampah tidak ditemukan');
    if (tx.voided) throw new Error('Transaksi sudah di-void sebelumnya');

    if (tx.type === 'DEPOSIT') {
      if(!this.seedDemo&&this.materialSales.some(s=>s.materialId===tx.materialId&&(!s.allocations||s.allocations.some(a=>a.sourceId===tx.id))))throw new Error('Setoran telah digunakan atau histori penjualan belum direkonsiliasi');
      const account = this.households.get(tx.householdId);
      const material = this.materials.get(tx.materialId);
      const bins = Array.from(this.inventory.values()).filter(v => v.materialCode === material?.code);
      if (!account || !material || account.bankBalance < tx.amountRp || material.stockKg < tx.netWeightKg ||
          bins.some(b => b.currentStockKg < tx.netWeightKg)) throw new Error('Void ditolak: saldo atau stok tidak mencukupi');
    }
    if(!this.seedDemo&&tx.type==='WITHDRAWAL'){
      const cash=Array.from(this.cashflow.values()).filter(c=>c.category==='BANK_WITHDRAWAL'&&c.referenceNo===tx.id&&c.type==='EXPENSE');
      if(cash.length!==1||cash[0].amountRp!==Math.abs(tx.amountRp))throw new Error('Penarikan lama perlu rekonsiliasi kas sebelum koreksi');
      if(!this.households.has(tx.householdId)||!Number.isSafeInteger(this.households.get(tx.householdId)!.bankBalance+Math.abs(tx.amountRp)))throw new Error('Saldo hasil koreksi tidak valid');
      this.addCashflowEntry({type:'INCOME',category:'BANK_WITHDRAWAL_REVERSAL',title:'Koreksi penarikan '+tx.householdCode,amountRp:Math.abs(tx.amountRp),date:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'}),referenceNo:tx.id},actorName,actorRole);
    }
    tx.voided = true;
    tx.voidedAt = new Date().toISOString();
    tx.voidedBy = actorName;

    const hh = this.households.get(tx.householdId);
    if (hh) {
      if (tx.type === 'DEPOSIT') {
        hh.bankBalance = hh.bankBalance - tx.amountRp;
      } else {
        hh.bankBalance += Math.abs(tx.amountRp);
      }
    }

    if (tx.type === 'DEPOSIT' && tx.netWeightKg > 0) {
      const mat = this.materials.get(tx.materialId);
      if (mat) {
        mat.stockKg = this.seedDemo?mat.stockKg-tx.netWeightKg:(grams(mat.stockKg)-grams(tx.netWeightKg))/1000;
        for (const inv of this.inventory.values()) {
          if (inv.materialCode === mat.code) {
            inv.currentStockKg = this.seedDemo?inv.currentStockKg-tx.netWeightKg:(grams(inv.currentStockKg)-grams(tx.netWeightKg))/1000;
          }
        }
      }
    }

    this.recordAudit(
      actorName,
      actorRole,
      'VOID_WASTE_BANK_TX',
      'WasteBankTransaction',
      `Membatalkan (VOID) transaksi ${tx.id} milik ${tx.householdName} senilai Rp ${Math.abs(tx.amountRp).toLocaleString('id-ID')}`
    );

    return tx;
  }

  public withdrawBankBalance(householdId: string, amountRp: number, operatorName = 'Bendahara'): boolean {
    const hh = this.households.get(householdId);
    if (!hh || !hh.active || !Number.isSafeInteger(amountRp) || hh.bankBalance < amountRp || amountRp <= 0) return false;

    hh.bankBalance -= amountRp;

    const tx: WasteBankTransaction = {
      id: `wbtx_w_${randomUUID()}`,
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
    if(!this.seedDemo)this.addCashflowEntry({type:'EXPENSE',category:'BANK_WITHDRAWAL',title:'Penarikan tabungan '+hh.code,amountRp,date:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'}),referenceNo:tx.id},operatorName,'TREASURER');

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
      paymentMode?: 'CASH' | 'CREDIT';
      paymentReference?: string;
    },
    actorName = 'Manager TPS'
  ): MaterialSale {
    const off = this.offtakers.get(params.offtakerId);
    const mat = this.materials.get(params.materialId);
    if (!off || !mat || off.contractStatus!=='ACTIVE') throw new Error('Offtaker aktif atau Material tidak valid');
    if(!this.seedDemo&&!off.materialsAccepted.some(x=>[mat.code,mat.category,mat.name].some(v=>v.trim().toLowerCase()===x.trim().toLowerCase())))throw new Error('Material tidak tercantum dalam kontrak pengepul');
    if (Array.from(this.inventory.values()).some(v=>v.materialCode===mat.code && v.currentStockKg<params.weightKg)) throw new Error('Stok inventaris tidak mencukupi');
    if (mat.stockKg < params.weightKg) throw new Error('Stok gudang tidak mencukupi');
    if (!Number.isFinite(params.weightKg) || !Number.isSafeInteger(params.salePricePerKg) || params.weightKg <= 0 || params.salePricePerKg <= 0) throw new Error('Kuantitas atau harga tidak valid');

    let { totalSale, totalCogs, margin } = computeOfftakerSaleMargin(
      params.weightKg,
      params.salePricePerKg,
      mat.purchasePricePerKg
    );

    let allocations:MaterialSale['allocations'];
    if(!this.seedDemo){
      const previous=this.materialSales.filter(s=>s.materialId===mat.id);
      if(previous.some(s=>!s.allocations))throw new Error('Histori penjualan lama perlu rekonsiliasi sumber');
      const deposits=this.bankTransactions.filter(t=>t.type==='DEPOSIT'&&!t.voided&&t.materialId===mat.id).sort((a,b)=>a.timestamp.localeCompare(b.timestamp)||a.id.localeCompare(b.id));
      const sources:StockSource[]=deposits.map(t=>({id:t.id,capacityKg:t.netWeightKg,usedKg:previous.flatMap(s=>s.allocations||[]).filter(a=>a.sourceId===t.id).reduce((sum,a)=>sum+grams(a.weightKg),0)/1000,costRp:t.amountRp}));
      const remaining=sources.reduce((sum,s)=>sum+grams(s.capacityKg)-grams(s.usedKg),0);
      if(remaining!==grams(mat.stockKg))throw new Error('Stok buku tidak sesuai lot setoran');
      allocations=allocateStock(sources,params.weightKg);
      totalSale=Math.round(params.weightKg*params.salePricePerKg);
      totalCogs=allocations.reduce((sum,a)=>sum+(a.costRp||0),0);margin=totalSale-totalCogs;
      if(totalSale<=0)throw new Error('Nilai penjualan wajib positif');
    }
    if (![totalSale,totalCogs,margin].every(Number.isFinite) || Math.abs(totalSale)>Number.MAX_SAFE_INTEGER || Math.abs(totalCogs)>Number.MAX_SAFE_INTEGER) throw new Error('Nominal melebihi batas');
    mat.stockKg=this.seedDemo?mat.stockKg-params.weightKg:(grams(mat.stockKg)-grams(params.weightKg))/1000;
    for (const inv of this.inventory.values()) {
      if (inv.materialCode === mat.code) {
        inv.currentStockKg=this.seedDemo?Math.max(0,inv.currentStockKg-params.weightKg):(grams(inv.currentStockKg)-grams(params.weightKg))/1000;
      }
    }

    const sale: MaterialSale = {
      allocations,
      paymentStatus:params.paymentMode==='CREDIT'?'UNPAID':'PAID',
      paidAt:params.paymentMode==='CREDIT'?undefined:new Date().toISOString(),
      paymentReference:params.paymentMode==='CREDIT'?undefined:params.paymentReference,
      id: `sls_${randomUUID()}`,
      offtakerId: off.id,
      offtakerName: off.companyName,
      materialId: mat.id,
      materialName: mat.name,
      weightKg: params.weightKg,
      salePricePerKg: params.salePricePerKg,
      totalSaleRp: totalSale,
      cogsRp: totalCogs,
      marginRp: margin,
      transactionDate: jakartaDate(),
      recordedAt: new Date().toISOString(),
      recordedBy: actorName,
    };
    this.materialSales.unshift(sale);

    const cf: CashflowEntry = {
      id: `cf_${randomUUID()}`,
      type: 'INCOME',
      category: 'RECYCLABLE_SALE',
      title: `Penjualan ${params.weightKg}kg ${mat.name} ke ${off.companyName}`,
      amountRp: totalSale,
      date: jakartaDate(),
      referenceNo: sale.id,
    };
    if(sale.paymentStatus==='PAID')this.cashflow.set(cf.id, cf);

    this.recordAudit(
      actorName,
      'TPS_MANAGER',
      'MATERIAL_SALE',
      'MaterialSale',
      `Penjualan ${params.weightKg}kg ${mat.name} ke ${off.companyName}. Nilai: Rp ${totalSale}, Margin: Rp ${margin}.`
    );

    return sale;
  }

  public settleMaterialSale(id:string,reference:string,actorName:string,actorRole:UserRole):MaterialSale{
    const sale=this.materialSales.find(s=>s.id===id);
    if(!sale||sale.paymentStatus!=='UNPAID')throw new Error('Piutang tidak ditemukan atau sudah lunas');
    if(!reference.trim()||reference.length>200)throw new Error('Referensi pembayaran wajib diisi');
    if(Array.from(this.cashflow.values()).some(c=>c.category==='RECYCLABLE_SALE'&&c.referenceNo===id))throw new Error('Pembayaran telah tercatat');
    sale.paymentStatus='PAID';sale.paidAt=new Date().toISOString();sale.paymentReference=reference.trim();
    this.addCashflowEntry({type:'INCOME',category:'RECYCLABLE_SALE',title:'Pelunasan '+sale.materialName+' - '+sale.offtakerName,amountRp:sale.totalSaleRp,date:sale.paidAt.slice(0,10),referenceNo:id},actorName,actorRole);
    this.recordAudit(actorName,actorRole,'SETTLE_MATERIAL_SALE','MaterialSale',id);return sale;
  }

  // --- TRUCK SCALE WEIGHING & BATCHES ---
  public getWeighings(): WeighingRecord[] {
    return Array.from(this.weighings.values());
  }

  public recordTruckWeighing(
    params: {
      vehiclePlate: string;
      collectorName: string;
      routeZone: string;
      wasteType: WasteType;
      grossKg: number;
      tareKg: number;
      routeId?: string;
      facilityId?: string;
      externalTicketRef?: string;
    },
    operatorName = 'Operator Timbang TPS'
  ): WeighingRecord {
    if (!Number.isFinite(params.grossKg) || !Number.isFinite(params.tareKg) || params.tareKg < 0 || params.grossKg < params.tareKg) {
      throw new Error('Gross weight tidak boleh lebih kecil dari Tare weight');
    }
    const netKg = this.seedDemo?computeNetWeight(params.grossKg,params.tareKg):(grams(params.grossKg)-grams(params.tareKg))/1000;

    const route=params.routeId?this.routes.get(params.routeId):undefined;
    if(!this.seedDemo){
      if(params.wasteType==='B3_SPECIAL')throw new Error('B3 membutuhkan penanganan khusus');
      if(params.routeId&&(!route||route.status!=='COMPLETED'||route.wasteType!==params.wasteType||route.vehiclePlate!==params.vehiclePlate||Array.from(this.weighings.values()).some(w=>w.routeId===route.id)))throw new Error('Rute tidak valid atau telah ditimbang');
      if(route&&!route.stops.some(s=>this.pickupRequests.get(s.pickupRequestId)?.status==='DELIVERED_TO_TPS'))throw new Error('Tidak ada pickup yang diserahterimakan');
      if(netKg<=0)throw new Error('Berat bersih wajib positif');
    }
    const record: WeighingRecord = {
      routeId:route?.id,
      sourceType:route?'ROUTE':'MANUAL_INTAKE',
      capacityAtDispatchKg:route?.remainingCapacityKg,
      capacityExceeded:route?.remainingCapacityKg===undefined?undefined:netKg>route.remainingCapacityKg,
      id: `wgh_${randomUUID()}`,
      tpsId: 'tps_001',
      ...(params.facilityId ? { facilityId: params.facilityId } : {}),
      ...(params.externalTicketRef ? { externalTicketRef: params.externalTicketRef } : {}),
      vehiclePlate: params.vehiclePlate,
      collectorName: route?.collectorName||params.collectorName,
      routeZone: route?.zone||params.routeZone,
      wasteType: params.wasteType,
      grossKg: params.grossKg,
      tareKg: params.tareKg,
      netKg,
      weighedAt: new Date().toISOString(),
      operatorName,
    };

    this.weighings.set(record.id, record);
    if(route)for(const stop of route.stops){const p=this.pickupRequests.get(stop.pickupRequestId);if(p?.status==='DELIVERED_TO_TPS')p.status='WEIGHED';}
    if(record.capacityExceeded)this.recordAudit(operatorName,'TPS_OPERATOR','CAPACITY_EXCEEDED','WeighingRecord',record.id+' : '+netKg+' kg melebihi estimasi kapasitas tersedia '+record.capacityAtDispatchKg+' kg');
    this.recordAudit(
      operatorName,
      'TPS_OPERATOR',
      'WEIGH_TRUCK',
      'WeighingRecord',
      `Timbang ${params.vehiclePlate}: Gross ${params.grossKg}kg, Tare ${params.tareKg}kg ➔ Netto ${netKg}kg ${params.wasteType}.`
    );

    return record;
  }

  private batchInputKgForWeighing(weighingId: string): number {
    let totalGrams = 0;
    for (const b of this.batches.values()) {
      if (Array.isArray(b.sourceInputs) && b.sourceInputs.length > 0) {
        for (const si of b.sourceInputs) {
          if (si.weighingId === weighingId) totalGrams += grams(si.inputKg);
        }
      } else if (b.sourceWeighingId === weighingId) {
        totalGrams += grams(b.inputKg);
      }
    }
    return totalGrams / 1000;
  }

  private batchReferencesWeighing(batch: ProcessingBatch, weighingId: string): boolean {
    if (Array.isArray(batch.sourceInputs) && batch.sourceInputs.length > 0) {
      return batch.sourceInputs.some((si) => si.weighingId === weighingId);
    }
    return batch.sourceWeighingId === weighingId;
  }

  public updateTruckWeighing(
    id: string,
    patch: Partial<Pick<WeighingRecord, 'vehiclePlate' | 'collectorName' | 'routeZone' | 'wasteType' | 'grossKg' | 'tareKg' | 'facilityId' | 'externalTicketRef'>>,
    operatorName = 'Operator Timbang TPS'
  ): WeighingRecord {
    const existing = this.weighings.get(id);
    if (!existing) throw new Error('Data timbangan tidak ditemukan');
    if(!this.seedDemo&&(existing.routeId||Array.from(this.batches.values()).some(b=>this.batchReferencesWeighing(b,id))||this.residueTransfers.some(t=>t.allocations?.some(a=>a.sourceId==='weighing:'+id)||!t.allocations)))throw new Error('Penimbangan terhubung tidak dapat diubah tanpa prosedur koreksi');
    const grossKg = patch.grossKg ?? existing.grossKg;
    const tareKg = patch.tareKg ?? existing.tareKg;
    if (!Number.isFinite(grossKg) || !Number.isFinite(tareKg) || tareKg < 0 || grossKg < tareKg) throw new Error('Gross weight tidak boleh lebih kecil dari Tare weight');
    const netKg = this.seedDemo?computeNetWeight(grossKg,tareKg):(grams(grossKg)-grams(tareKg))/1000;
    if(!this.seedDemo&&(netKg<=0||patch.wasteType==='B3_SPECIAL'))throw new Error('Netto wajib positif dan jenis sampah harus sesuai layanan reguler');
    const updated: WeighingRecord = { ...existing, ...patch, grossKg, tareKg, netKg };
    this.weighings.set(id, updated);
    this.recordAudit(operatorName, 'TPS_OPERATOR', 'UPDATE_WEIGHING', 'WeighingRecord', `Mengedit timbangan ${updated.vehiclePlate} (Netto: ${netKg}kg)`);
    return updated;
  }

  public deleteTruckWeighing(id: string, operatorName = 'Operator Timbang TPS'): boolean {
    const existing = this.weighings.get(id);
    if (!existing) return false;
    this.weighings.delete(id);
    this.recordAudit(operatorName, 'TPS_OPERATOR', 'DELETE_WEIGHING', 'WeighingRecord', `Menghapus catatan timbangan ${existing.vehiclePlate}`);
    return true;
  }

  public getBatches(): ProcessingBatch[] {
    return Array.from(this.batches.values());
  }

  public startProcessingBatch(
    params: {
      method: ProcessingBatch['method'];
      inputKg?: number;
      notes: string;
      sourceWeighingId?: string;
      sourceInputs?: Array<{ weighingId: string; inputKg?: number; quantityGram?: number | string }>;
    },
    operatorName = 'Operator TPS'
  ): ProcessingBatch {
    const hasMulti = Array.isArray(params.sourceInputs) && params.sourceInputs.length > 0;
    if (hasMulti && params.sourceWeighingId) {
      throw new Error('Pilih salah satu: sourceWeighingId atau sourceInputs (tidak boleh keduanya)');
    }
    const kind = params.method === 'COMPOST_AEROBIC' || params.method === 'MAGGOT_BSF' ? 'ORGANIC' : params.method === 'SHREDDING' ? 'RECYCLABLE' : 'RESIDUE';
    let totalInputKg = params.inputKg ?? 0;
    let normalizedSourceInputs: Array<{ weighingId: string; inputKg: number; quantityGram: string }> | undefined;
    let singleSourceId: string | undefined;

    if (hasMulti) {
      const seen = new Set<string>();
      let sumGrams = 0;
      const list: Array<{ weighingId: string; inputKg: number; quantityGram: string }> = [];
      for (const si of params.sourceInputs!) {
        if (!si.weighingId || seen.has(si.weighingId)) {
          throw new Error('Duplikat atau ID penimbangan tidak valid pada sourceInputs');
        }
        seen.add(si.weighingId);
        const w = this.weighings.get(si.weighingId);
        if (!w) throw new Error(`Sumber penimbangan ${si.weighingId} tidak ditemukan`);
        let reqGrams: number;
        if (si.quantityGram !== undefined) {
          const parsedG = typeof si.quantityGram === 'string' ? (/^[1-9]\d{0,14}$/.test(si.quantityGram) ? Number(si.quantityGram) : NaN) : si.quantityGram;
          if (!Number.isSafeInteger(parsedG) || parsedG <= 0) {
            throw new Error('quantityGram pada sourceInputs wajib bilangan bulat positif');
          }
          reqGrams = parsedG;
          if (si.inputKg !== undefined && grams(si.inputKg) !== reqGrams) {
            throw new Error('Nilai inputKg dan quantityGram pada sourceInputs tidak cocok');
          }
        } else {
          if (typeof si.inputKg !== 'number' || !Number.isFinite(si.inputKg) || si.inputKg <= 0) {
            throw new Error('Berat input pada sourceInputs wajib positif');
          }
          reqGrams = grams(si.inputKg);
        }
        if (!this.seedDemo) {
          if (w.wasteType !== kind) throw new Error('Jenis sampah tiket tidak sesuai metode batch');
          const alreadyAllocatedGrams = grams(this.batchInputKgForWeighing(w.id));
          if (alreadyAllocatedGrams + reqGrams > grams(w.netKg)) {
            throw new Error(`Berat alokasi melebihi sisa stok penimbangan ${w.id}`);
          }
          if (kind === 'RESIDUE') {
            const raw = this.residueSources().find((s) => s.id === 'weighing:' + w.id);
            if (!raw || reqGrams > grams(raw.capacityKg) - grams(raw.usedKg)) {
              throw new Error(`Sumber residu mentah ${w.id} tidak cukup`);
            }
          }
        }
        sumGrams += reqGrams;
        list.push({ weighingId: w.id, inputKg: reqGrams / 1000, quantityGram: String(reqGrams) });
      }
      totalInputKg = sumGrams / 1000;
      normalizedSourceInputs = list;
    } else {
      const source = params.sourceWeighingId ? this.weighings.get(params.sourceWeighingId) : undefined;
      if (!Number.isFinite(totalInputKg) || totalInputKg <= 0) {
        throw new Error('inputKg wajib positif');
      }
      if (!this.seedDemo) {
        if (!source) throw new Error('Sumber penimbangan wajib dipilih');
        if (source.wasteType !== kind) throw new Error('Jenis atau berat batch tidak valid');
        const reqGrams = grams(totalInputKg);
        const allocatedGrams = grams(this.batchInputKgForWeighing(source.id));
        if (allocatedGrams + reqGrams > grams(source.netKg)) throw new Error('Berat batch melebihi stok penimbangan');
        if (kind === 'RESIDUE') {
          const raw = this.residueSources().find((s) => s.id === 'weighing:' + source.id);
          if (!raw || reqGrams > grams(raw.capacityKg) - grams(raw.usedKg)) throw new Error('Sumber residu mentah tidak cukup');
        }
      }
      singleSourceId = source?.id;
    }

    const code = `BATCH-${params.method.replace('_', '-')}-${randomUUID().slice(0,12)}`;
    const newBatch: ProcessingBatch = {
      ...(singleSourceId ? { sourceWeighingId: singleSourceId } : {}),
      ...(normalizedSourceInputs ? { sourceInputs: normalizedSourceInputs } : {}),
      id: `batch_${randomUUID()}`,
      code,
      method: params.method,
      inputKg: totalInputKg,
      outputKg: 0,
      residueKg: 0,
      startDate: new Date().toISOString().split('T')[0],
      estimatedFinishDate: new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString().split('T')[0],
      status: 'IN_PROCESS',
      notes: params.notes,
    };
    this.batches.set(newBatch.id, newBatch);
    this.recordAudit(operatorName, 'TPS_OPERATOR', 'START_BATCH', 'ProcessingBatch', `Memulai batch ${code} (${totalInputKg}kg)`);
    return newBatch;
  }

  public updateProcessingBatch(
    id: string,
    patch: Partial<Pick<ProcessingBatch, 'method' | 'inputKg' | 'outputKg' | 'residueKg' | 'estimatedFinishDate' | 'status' | 'notes'>>,
    operatorName = 'Operator TPS'
  ): ProcessingBatch {
    const existing = this.batches.get(id);
    if (!existing) throw new Error('Batch pengolahan tidak ditemukan');
    const hasSourceLink = Boolean(existing.sourceWeighingId || (existing.sourceInputs && existing.sourceInputs.length > 0));
    if(!this.seedDemo&&hasSourceLink&&(patch.inputKg!==undefined||patch.method!==undefined))throw new Error('Alokasi sumber dan metode tidak dapat diubah');
    const updated: ProcessingBatch = { ...existing, ...patch };
    if(existing.status==='HARVESTED'||updated.inputKg<updated.outputKg+updated.residueKg)throw new Error('Batch tidak dapat diubah');
    this.batches.set(id, updated);
    this.recordAudit(operatorName, 'TPS_OPERATOR', 'UPDATE_BATCH', 'ProcessingBatch', `Memperbarui batch ${updated.code}`);
    return updated;
  }

  public harvestProcessingBatch(batchId: string, outputKg: number, residueKg: number, operatorName = 'Operator TPS'): ProcessingBatch {
    const existing = this.batches.get(batchId);
    if (!existing) throw new Error('Batch tidak ditemukan');
    if (existing.status === 'HARVESTED' || !Number.isFinite(outputKg) || !Number.isFinite(residueKg) || outputKg < 0 || residueKg < 0 || outputKg + residueKg > existing.inputKg) throw new Error('Hasil panen atau status batch tidak valid');
    if(!this.seedDemo){grams(outputKg);grams(residueKg);}
    const updated: ProcessingBatch = { ...existing, outputKg, residueKg, actualHarvestedAt: new Date().toISOString(), status: 'HARVESTED' };
    this.batches.set(batchId, updated);
    const affectedWeighingIds = existing.sourceInputs?.length
      ? existing.sourceInputs.map((si) => si.weighingId)
      : existing.sourceWeighingId
        ? [existing.sourceWeighingId]
        : [];
    for (const wId of affectedWeighingIds) {
      const source = this.weighings.get(wId);
      const linked = Array.from(this.batches.values()).filter((b) => this.batchReferencesWeighing(b, wId));
      if (
        source?.routeId &&
        linked.every((b) => b.status === 'HARVESTED') &&
        Math.abs(this.batchInputKgForWeighing(wId) - source.netKg) < 1e-8
      ) {
        const route = this.routes.get(source.routeId);
        for (const stop of route?.stops || []) {
          const p = this.pickupRequests.get(stop.pickupRequestId);
          if (p?.status === 'WEIGHED') p.status = 'PROCESSED';
        }
      }
    }
    this.recordAudit(operatorName, 'TPS_OPERATOR', 'HARVEST_BATCH', 'ProcessingBatch', `Panen batch ${updated.code}: Output ${outputKg}kg, Residu ${residueKg}kg`);
    return updated;
  }

  public deleteProcessingBatch(id: string, operatorName = 'Operator TPS'): boolean {
    const existing = this.batches.get(id);
    if (!existing) return false;
    this.batches.delete(id);
    this.recordAudit(operatorName, 'TPS_OPERATOR', 'DELETE_BATCH', 'ProcessingBatch', `Menghapus batch ${existing.code}`);
    return true;
  }

  public getResidueTransfers(): ResidueTransfer[] {
    return this.residueTransfers;
  }

  private residueSources():StockSource[]{
    if(this.residueTransfers.some(t=>!t.allocations))throw new Error('Transfer residu lama perlu rekonsiliasi sumber');
    const transferred=this.residueTransfers.flatMap(t=>t.allocations||[]);
    const used=(id:string)=>transferred.filter(a=>a.sourceId===id).reduce((s,a)=>s+grams(a.weightKg),0);
    const raw=Array.from(this.weighings.values()).filter(w=>w.wasteType==='RESIDUE').sort((a,b)=>a.weighedAt.localeCompare(b.weighedAt)||a.id.localeCompare(b.id)).map(w=>({id:'weighing:'+w.id,capacityKg:w.netKg,usedKg:(used('weighing:'+w.id)+grams(this.batchInputKgForWeighing(w.id)))/1000}));
    const processed=Array.from(this.batches.values()).filter(b=>b.status==='HARVESTED').sort((a,b)=>a.startDate.localeCompare(b.startDate)||a.id.localeCompare(b.id)).map(b=>({id:'batch:'+b.id,capacityKg:(grams(b.residueKg)+(b.method==='RESIDUE_BALING'?grams(b.outputKg):0))/1000,usedKg:used('batch:'+b.id)/1000}));
    return [...raw,...processed];
  }

  public getResidueStock(){
    const sources=this.residueSources().map(s=>({...s,availableKg:(grams(s.capacityKg)-grams(s.usedKg))/1000}));
    return {sources,availableKg:sources.reduce((s,x)=>s+grams(x.availableKg),0)/1000};
  }

  public transferResidueToTpa(
    params: { weightKg: number; vehiclePlate: string; destinationTpa?: string; notes?: string },
    operatorName = 'Operator TPS'
  ): ResidueTransfer {
    if (!Number.isFinite(params.weightKg)||params.weightKg <= 0) throw new Error('Berat transfer residu harus lebih dari 0 kg');
    const allocations=this.seedDemo?undefined:allocateStock(this.residueSources(),params.weightKg);
    const transfer: ResidueTransfer = {
      allocations,
      id: `res_${randomUUID()}`,
      weightKg: params.weightKg,
      vehiclePlate: params.vehiclePlate,
      destinationTpa: params.destinationTpa || 'TPA Sarimukti',
      transferredAt: new Date().toISOString(),
      operatorName,
      notes: params.notes,
    };
    this.residueTransfers.unshift(transfer);
    this.recordAudit(
      operatorName,
      'TPS_OPERATOR',
      'TRANSFER_RESIDUE_TPA',
      'ResidueTransfer',
      `Mengangkut ${params.weightKg}kg residu dari bunker ke ${transfer.destinationTpa} (${params.vehiclePlate})`
    );
    return transfer;
  }

  // --- FINANCE: CASHFLOW & SUBSCRIPTIONS ---
  public getCashflow(): CashflowEntry[] {
    return Array.from(this.cashflow.values());
  }

  public addCashflowEntry(
    params: Omit<CashflowEntry, 'id'>,
    actorName = 'Bendahara',
    actorRole: UserRole = 'TREASURER'
  ): CashflowEntry {
    const entry: CashflowEntry = {
      id: `cf_${randomUUID()}`,
      ...params,
    };
    this.cashflow.set(entry.id, entry);
    this.recordAudit(
      actorName,
      actorRole,
      'ADD_CASHFLOW',
      'CashflowEntry',
      `Menambah mutasi kas ${entry.type}: ${entry.title} sebesar Rp ${entry.amountRp.toLocaleString('id-ID')}`
    );
    return entry;
  }

  public recordCarbonBridgeCashflow(
    params: {
      type: 'INCOME' | 'EXPENSE';
      category:
        | 'CARBON_SALE_RECEIPT'
        | 'CARBON_PROJECT_COST'
        | 'CARBON_VERIFICATION_COST'
        | 'CARBON_EXCHANGE_FEE'
        | 'CARBON_BENEFIT_PAYOUT'
        | 'CARBON_REFUND_REVERSAL';
      title: string;
      amountRp: number;
      date: string;
      referenceNo: string;
    },
    actorName = 'SOCIET Carbon Bridge',
    actorRole: UserRole = 'TREASURER'
  ): CashflowEntry {
    if (!Number.isSafeInteger(params.amountRp) || params.amountRp <= 0) {
      throw new Error('Nominal bridge karbon wajib bilangan bulat positif');
    }
    if (!params.referenceNo.startsWith('carbon_')) {
      throw new Error('Referensi bridge karbon tidak valid');
    }
    const existing = Array.from(this.cashflow.values()).find(
      (c) => c.category === params.category && c.referenceNo === params.referenceNo
    );
    if (existing) {
      throw new Error('Mutasi bridge karbon sudah tercatat');
    }
    return this.addCashflowEntry(params, actorName, actorRole);
  }

  public recordSponsoredGreenPoints(params: {
    householdId: string;
    pointsChange: number;
    reason: string;
    programId: string;
    sourceActivityId: string;
    timestamp?: string;
  }): GreenPointTransaction {
    if (!Number.isSafeInteger(params.pointsChange) || params.pointsChange <= 0) {
      throw new Error('Poin sponsor wajib bilangan bulat positif');
    }
    const existing = this.pointTransactions.find(
      (t) =>
        t.sourceOrigin === 'SPONSORED' &&
        t.programId === params.programId &&
        t.sourceActivityId === params.sourceActivityId &&
        t.householdId === params.householdId
    );
    if (existing) return existing;
    const h = this.households.get(params.householdId);
    if (!h) throw new Error(`Rumah tangga ${params.householdId} tidak ditemukan`);
    h.greenPoints += params.pointsChange;
    const tx: GreenPointTransaction = {
      id: `gpt_sp_${randomUUID()}`,
      householdId: h.id,
      householdCode: h.code,
      householdName: h.headName,
      pointsChange: params.pointsChange,
      balanceAfter: h.greenPoints,
      reason: params.reason,
      timestamp: params.timestamp ?? new Date().toISOString(),
      sourceOrigin: 'SPONSORED',
      programId: params.programId,
      sourceActivityId: params.sourceActivityId,
    };
    this.pointTransactions.unshift(tx);
    return tx;
  }

  public reverseCashflowEntry(id:string,reason:string,actor:string,role:UserRole){
    const original=this.cashflow.get(id);if(!original)throw new Error('Mutasi kas tidak ditemukan');
    const reversal=cashReversal(original,Array.from(this.cashflow.values()),reason);
    const entry=this.addCashflowEntry({...reversal,category:original.category,title:'Koreksi: '+original.title,date:jakartaDate(),referenceNo:original.id},actor,role);
    this.recordAudit(actor,role,'REVERSE_CASHFLOW','CashflowEntry',id+' -> '+entry.id);return entry;
  }

  public updateCashflowEntry(
    id: string,
    patch: Partial<CashflowEntry>,
    actorName = 'Bendahara',
    actorRole: UserRole = 'TREASURER'
  ): CashflowEntry {
    const existing = this.cashflow.get(id);
    if (!existing) throw new Error('Data mutasi kas tidak ditemukan');
    const updated: CashflowEntry = { ...existing, ...patch };
    this.cashflow.set(id, updated);
    this.recordAudit(
      actorName,
      actorRole,
      'UPDATE_CASHFLOW',
      'CashflowEntry',
      `Memperbarui mutasi kas ${updated.title} menjadi Rp ${updated.amountRp.toLocaleString('id-ID')}`
    );
    return updated;
  }

  public deleteCashflowEntry(id: string, actorName = 'Bendahara', actorRole: UserRole = 'TREASURER'): boolean {
    const existing = this.cashflow.get(id);
    if (!existing) return false;
    this.cashflow.delete(id);
    this.recordAudit(
      actorName,
      actorRole,
      'DELETE_CASHFLOW',
      'CashflowEntry',
      `Menghapus mutasi kas ${existing.title} (Rp ${existing.amountRp.toLocaleString('id-ID')})`
    );
    return true;
  }

  public generateInvoices(period:string,actor:string,role:UserRole){
    const key=invoicePeriodKey(period);
    if(key>invoicePeriodKey(currentInvoicePeriod()))throw new Error('Periode masa depan belum dapat ditagih');
    let created=0;
    for(const hh of this.households.values()){
      if(!hh.active)continue;
      const id='inv_'+hh.id+'_'+key;
      if(this.subscriptionInvoices.has(id))continue;
      this.subscriptionInvoices.set(id,{id,invoiceNo:'INV-'+key+'-'+hh.id,householdId:hh.id,householdCode:hh.code,headName:hh.headName,rt:hh.rt,rw:hh.rw,plan:hh.subscriptionPlan,period:key.slice(0,4)+'-'+key.slice(4),amountRp:getSubscriptionFee(hh.subscriptionPlan),status:'UNPAID'});
      created++;
    }
    this.recordAudit(actor,role,'GENERATE_INVOICES','SubscriptionInvoice',key+' : '+created);return {created,period:key.slice(0,4)+'-'+key.slice(4)};
  }
  public getSubscriptionInvoices(): SubscriptionInvoice[] {
    return Array.from(this.subscriptionInvoices.values());
  }

  public recordSubscriptionPayment(
    householdId: string,
    period = currentInvoicePeriod(),
    actorName = 'Bendahara',
    actorRole: UserRole = 'TREASURER'
  ): { invoice: SubscriptionInvoice; cashflowEntry: CashflowEntry } {
    const hh = this.households.get(householdId);
    if (!hh || !hh.active) throw new Error('Warga / Pelanggan tidak ditemukan atau tidak aktif');
    const periodKey = invoicePeriodKey(period);
    const key = `inv_${hh.id}_${periodKey}`;
    const existing = this.subscriptionInvoices.get(key);
    if(!this.seedDemo&&!existing)throw new Error('Tagihan belum diterbitkan');
    const fee = existing?.amountRp ?? getSubscriptionFee(hh.subscriptionPlan);
    if (existing && existing.status === 'PAID') {
      throw new Error('Tagihan periode ini sudah lunas');
    }

    const invoice: SubscriptionInvoice = existing
      ? {
          ...existing,
          amountRp: fee,
          status: 'PAID',
          paidAt: new Date().toISOString(),
          recordedBy: actorName,
        }
      : {
          id: key,
          invoiceNo: `INV-${periodKey}-${hh.id}`,
          householdId: hh.id,
          householdCode: hh.code,
          headName: hh.headName,
          rt: hh.rt,
          rw: hh.rw,
          plan: hh.subscriptionPlan,
          period,
          amountRp: fee,
          status: 'PAID',
          paidAt: new Date().toISOString(),
          recordedBy: actorName,
        };
    this.subscriptionInvoices.set(invoice.id, invoice);

    const cashflowEntry = this.addCashflowEntry(
      {
        type: 'INCOME',
        category: 'SUBSCRIPTION_IURAN',
        title: `Pembayaran Iuran ${period} - ${hh.headName} (${hh.code})`,
        amountRp: fee,
        date: new Date().toISOString().split('T')[0],
        referenceNo: invoice.invoiceNo,
      },
      actorName,
      actorRole
    );

    return { invoice, cashflowEntry };
  }

  // --- COMPLAINTS ---
  public getComplaints(): ComplaintTicket[] {
    return Array.from(this.complaints.values());
  }

  public createComplaint(
    params: { householdId: string; category: ComplaintTicket['category']; description: string; priority?: ComplaintTicket['priority'] },
    actorName = 'Warga'
  ): ComplaintTicket {
    const hh = this.households.get(params.householdId);
    if (!hh) throw new Error('Household tidak ditemukan');
    const ticketNo = `WASTE-${randomUUID()}`;
    const ticket: ComplaintTicket = {
      id: `comp_${randomUUID()}`,
      ticketNo,
      householdId: params.householdId,
      householdName: hh?.headName || actorName,
      householdAddress: hh?.address || '-',
      phone: hh?.phone || '-',
      category: params.category,
      description: params.description,
      status: 'OPEN',
      priority: params.priority || 'MEDIUM',
      createdAt: new Date().toISOString(),
    };
    this.complaints.set(ticket.id, ticket);
    this.recordAudit(actorName, 'CITIZEN', 'FILE_COMPLAINT', 'ComplaintTicket', `Pengaduan ${ticketNo}: ${params.description}`);
    return ticket;
  }

  public assignComplaint(
    ticketId: string,
    assignedStaff: string,
    actorName = 'Koor Lapangan',
    actorRole: UserRole = 'FIELD_COORDINATOR'
  ): ComplaintTicket {
    const t = this.complaints.get(ticketId);
    if (!t) throw new Error('Tiket tidak ditemukan');
    if(!this.seedDemo)return this.updateComplaintStatus(ticketId,'ASSIGNED',assignedStaff,undefined,actorName,actorRole);
    t.assignedStaff = assignedStaff;
    t.status = 'ASSIGNED';
    this.recordAudit(actorName, actorRole, 'ASSIGN_COMPLAINT', 'ComplaintTicket', `Tiket ${t.ticketNo} ditugaskan ke ${assignedStaff}`);
    return t;
  }

  public updateComplaintStatus(
    ticketId: string,
    status: TicketStatus,
    assignedStaff?: string,
    resolutionNotes?: string,
    actorName = 'Koor Lapangan',
    actorRole: UserRole = 'FIELD_COORDINATOR'
  ): ComplaintTicket {
    const t = this.complaints.get(ticketId);
    if (!t) throw new Error('Tiket tidak ditemukan');
    if(!this.seedDemo){const transitions:Record<TicketStatus,TicketStatus[]>={OPEN:['ASSIGNED'],ASSIGNED:['IN_PROGRESS'],IN_PROGRESS:['RESOLVED'],RESOLVED:['CLOSED'],CLOSED:[]};if(t.status!==status&&!transitions[t.status].includes(status))throw new Error('Transisi pengaduan tidak valid');if(status==='ASSIGNED'&&!assignedStaff&&!t.assignedStaff)throw new Error('Petugas penanganan wajib ditetapkan');if(status==='RESOLVED'&&!resolutionNotes?.trim())throw new Error('Catatan penyelesaian wajib diisi');}
    t.status = status;
    if (assignedStaff) t.assignedStaff = assignedStaff;
    if (resolutionNotes) t.resolutionNotes = resolutionNotes;
    if (status === 'RESOLVED' || status === 'CLOSED') {
      t.resolvedAt = new Date().toISOString();
    }
    this.recordAudit(actorName, actorRole, 'UPDATE_COMPLAINT_STATUS', 'ComplaintTicket', `Status tiket ${t.ticketNo} diubah ke ${status}`);
    return t;
  }

  public resolveComplaint(
    ticketId: string,
    resolutionNotes: string,
    actorName = 'Koor Lapangan',
    assignedStaff?: string
  ): ComplaintTicket {
    const t = this.complaints.get(ticketId);
    if (!t) throw new Error('Tiket tidak ditemukan');

    if(!this.seedDemo)return this.updateComplaintStatus(ticketId,'RESOLVED',assignedStaff,resolutionNotes,actorName,'FIELD_COORDINATOR');
    t.status = 'RESOLVED';
    if (assignedStaff) t.assignedStaff = assignedStaff;
    t.resolutionNotes = resolutionNotes;
    t.resolvedAt = new Date().toISOString();

    this.recordAudit(actorName, 'FIELD_COORDINATOR', 'RESOLVE_COMPLAINT', 'ComplaintTicket', `Tiket ${t.ticketNo} diselesaikan (${t.assignedStaff || 'Tim TPS'}): ${resolutionNotes}`);
    return t;
  }

  // --- NORTH STAR METRICS ---
  // Read-only reconciliation: nonzero differences are findings, not auto-adjustments.
  // For imported data, a reviewed opening ledger is required before reconciliation can pass.
  public getOpeningReviews(){return Array.from(this.openingReviews.values());}
  private householdLedgerDifference(id:string){
    const h=this.households.get(id);if(!h)throw new Error('Warga tidak ditemukan');
    const bank=this.bankTransactions.filter(x=>x.householdId===id&&!x.voided).reduce((s,x)=>s+x.amountRp,0);
    const points=this.pointTransactions.filter(x=>x.householdId===id).reduce((s,x)=>s+x.pointsChange,0);
    return {h,bankDifference:h.bankBalance-bank,pointDifference:h.greenPoints-points};
  }
  public proposeOpening(input:{householdId:string;bankRp:number;points:number;reference:string;reason:string},actorId:string,actor:string,role:UserRole){
    const {h,bankDifference,pointDifference}=this.householdLedgerDifference(input.householdId);
    if(!input.reference.trim()||!input.reason.trim()||this.getOpeningReviews().some(x=>x.householdId===h.id&&x.status!=='REJECTED'))throw new Error('Pengajuan saldo awal tidak valid atau sudah tersedia');
    validateOpeningDifference(bankDifference,pointDifference,input.bankRp,input.points);
    const review:import('../types/index.ts').OpeningBalanceReview={...input,id:'opening_'+randomUUID(),householdName:h.headName,status:'PENDING',proposedBy:actorId,proposedAt:new Date().toISOString()};
    this.openingReviews.set(review.id,review);this.recordAudit(actor,role,'OPENING_PROPOSE','OpeningBalanceReview',review.id);return review;
  }
  public decideOpening(id:string,decision:'APPROVED'|'REJECTED',reason:string,actorId:string,actor:string,role:UserRole){
    const x=this.openingReviews.get(id);
    if(!x||x.status!=='PENDING'||x.proposedBy===actorId||!reason.trim())throw new Error('Perlu pemeriksa berbeda dan pengajuan aktif');
    if(decision==='APPROVED'){
      const {bankDifference,pointDifference}=this.householdLedgerDifference(x.householdId);
      validateOpeningDifference(bankDifference,pointDifference,x.bankRp,x.points);
    }
    x.status=decision;x.decidedBy=actorId;x.decidedAt=new Date().toISOString();x.decisionNotes=reason.trim();
    this.recordAudit(actor,role,'OPENING_'+decision,'OpeningBalanceReview',id);return x;
  }
  public getHistoricalReviews(){return Array.from(this.historicalReviews.values());}
  private historicalPlan(kind:import('../types/index.ts').HistoricalLedgerReview['kind'],targetId:string){
    if(kind==='FIFO'){
      const mat=this.materials.get(targetId);if(!mat)throw new Error('Material tidak ditemukan');
      const rows=historicalFifo(targetId,mat.stockKg,this.bankTransactions,this.materialSales);
      if(!rows.length)throw new Error('Tidak ada penjualan historis tanpa alokasi');
      const stock=Array.from(this.inventory.values()).filter(x=>x.materialCode===mat.code).reduce((n,x)=>n+grams(x.currentStockKg),0);
      if(stock!==grams(mat.stockKg))throw new Error('Stok gudang tidak cocok');
      return {kind:'FIFO' as const,rows};
    }
    return {kind:'CASH' as const,entry:missingCashEntry(kind,targetId,this.materialSales,this.getSubscriptionInvoices(),this.bankTransactions,this.getCashflow())};
  }
  public proposeHistoricalReview(input:{kind:import('../types/index.ts').HistoricalLedgerReview['kind'];targetId:string;reference:string;reason:string},actorId:string,actor:string,role:UserRole){
    if(!input.reference.trim()||!input.reason.trim()||this.getHistoricalReviews().some(x=>x.kind===input.kind&&x.targetId===input.targetId&&x.status!=='REJECTED'))throw new Error('Pengajuan tidak valid');
    const plan=this.historicalPlan(input.kind,input.targetId);
    const review:import('../types/index.ts').HistoricalLedgerReview={...input,id:'hist_'+randomUUID(),fingerprint:createHash('sha256').update(JSON.stringify(plan)).digest('hex'),status:'PENDING',proposedBy:actorId,proposedAt:new Date().toISOString()};
    this.historicalReviews.set(review.id,review);this.recordAudit(actor,role,'HISTORICAL_PROPOSE','HistoricalLedgerReview',review.id);return {review,plan};
  }
  public decideHistoricalReview(id:string,decision:'APPROVED'|'REJECTED',reason:string,actorId:string,actor:string,role:UserRole){
    const r=this.historicalReviews.get(id);if(!r||r.status!=='PENDING'||r.proposedBy===actorId||!reason.trim()||!['APPROVED','REJECTED'].includes(decision))throw new Error('Pemeriksa berbeda diperlukan');
    if(decision==='APPROVED'){
      const plan=this.historicalPlan(r.kind,r.targetId);
      if(createHash('sha256').update(JSON.stringify(plan)).digest('hex')!==r.fingerprint)throw new Error('Data berubah; ajukan ulang');
      if(plan.kind==='FIFO'){for(const row of plan.rows)this.materialSales.find(s=>s.id===row.saleId)!.allocations=row.allocations;}
      else this.addCashflowEntry(plan.entry,actor,role);
    }
    r.status=decision;r.decidedBy=actorId;r.decidedAt=new Date().toISOString();r.decisionNotes=reason.trim();this.recordAudit(actor,role,'HISTORICAL_'+decision,'HistoricalLedgerReview',id);return r;
  }
  public reconcileLedgers() {
    const money=new Map<string,number>(),points=new Map<string,number>(),stock=new Map<string,number>();
    const add=(map:Map<string,number>,key:string,value:number)=>map.set(key,(map.get(key)||0)+value);
    for(const tx of this.bankTransactions)if(!tx.voided){
      add(money,tx.householdId,tx.amountRp);
      if(tx.type==='DEPOSIT')add(stock,tx.materialId,tx.netWeightKg);
    }
    for(const tx of this.pointTransactions)add(points,tx.householdId,tx.pointsChange);
    for(const x of this.openingReviews.values())if(x.status==='APPROVED'){add(money,x.householdId,x.bankRp);add(points,x.householdId,x.points);}
    for(const sale of this.materialSales)add(stock,sale.materialId,-sale.weightKg);
    const h=Array.from(this.households.values()).flatMap(x=>{
      const bankDifference=x.bankBalance-(money.get(x.id)||0),pointDifference=x.greenPoints-(points.get(x.id)||0);
      return bankDifference||pointDifference?[{householdId:x.id,bankDifference,pointDifference}]:[];
    });
    const m=Array.from(this.materials.values()).flatMap(x=>{
      const ledgerDifference=Math.round((x.stockKg-(stock.get(x.id)||0))*1e6)/1e6;
      const inventoryDifference=Math.round((x.stockKg-Array.from(this.inventory.values()).filter(v=>v.materialCode===x.code).reduce((s,v)=>s+v.currentStockKg,0))*1e6)/1e6;
      return ledgerDifference||inventoryDifference?[{materialId:x.id,ledgerDifference,inventoryDifference}]:[];
    });
    const cash=Array.from(this.cashflow.values());
    const referenceAmount=(ref:string,category:CashflowEntry['category'])=>cash.filter(c=>c.type==='INCOME'&&c.category===category&&c.referenceNo===ref).reduce((s,c)=>s+c.amountRp,0);
    const invoices=Array.from(this.subscriptionInvoices.values()).filter(i=>i.status==='PAID'&&referenceAmount(i.invoiceNo,'SUBSCRIPTION_IURAN')!==i.amountRp).map(i=>({invoiceId:i.id,difference:i.amountRp-referenceAmount(i.invoiceNo,'SUBSCRIPTION_IURAN')}));
    const expectedSale=(x:MaterialSale)=>x.paymentStatus==='UNPAID'?0:x.totalSaleRp;
    const sales=this.materialSales.filter(x=>referenceAmount(x.id,'RECYCLABLE_SALE')!==expectedSale(x)).map(x=>({saleId:x.id,difference:expectedSale(x)-referenceAmount(x.id,'RECYCLABLE_SALE')}));
    const outstandingReceivables=this.materialSales.filter(x=>x.paymentStatus==='UNPAID').reduce((s,x)=>s+x.totalSaleRp,0);
    const withdrawals=this.bankTransactions.filter(t=>t.type==='WITHDRAWAL').flatMap(t=>{
      const expense=cash.filter(c=>c.referenceNo===t.id&&c.category==='BANK_WITHDRAWAL'&&c.type==='EXPENSE').reduce((s,c)=>s+c.amountRp,0);
      const reversal=referenceAmount(t.id,'BANK_WITHDRAWAL_REVERSAL');
      const expected=Math.abs(t.amountRp);
      return expense!==expected||reversal!==(t.voided?expected:0)?[{transactionId:t.id,expenseDifference:expected-expense,reversalDifference:(t.voided?expected:0)-reversal}]:[];
    });
    const bankLiabilities=Array.from(this.households.values()).reduce((s,h)=>s+h.bankBalance,0);
    const cashBalance=cash.reduce((s,c)=>s+(c.type==='INCOME'?c.amountRp:-c.amountRp),0);
    const orphanedCash=cash.filter(c=>['BANK_WITHDRAWAL','BANK_WITHDRAWAL_REVERSAL'].includes(c.category)&&!this.bankTransactions.some(t=>t.type==='WITHDRAWAL'&&t.id===c.referenceNo)||c.category==='SUBSCRIPTION_IURAN'&&!Array.from(this.subscriptionInvoices.values()).some(i=>i.status==='PAID'&&i.invoiceNo===c.referenceNo)||c.category==='RECYCLABLE_SALE'&&!this.materialSales.some(s=>s.id===c.referenceNo)).map(c=>c.id);
    const approvedRewards=new Map(this.getRewardOpeningReviews().filter(x=>x.status==='APPROVED').map(x=>[x.rewardId,x.openingStock]));
    const generatedCashDirections:Record<string,string>={BANK_WITHDRAWAL:'EXPENSE',BANK_WITHDRAWAL_REVERSAL:'INCOME',SUBSCRIPTION_IURAN:'INCOME',RECYCLABLE_SALE:'INCOME'};
    const generatedCash=cash.filter(c=>Object.hasOwn(generatedCashDirections,c.category));
    const cashCounts=new Map<string,number>(),cashKey=(c:CashflowEntry)=>JSON.stringify([c.category,c.referenceNo]);
    for(const c of generatedCash)add(cashCounts,cashKey(c),1);
    const cashAnomalies=generatedCash.filter(c=>c.type!==generatedCashDirections[c.category]||(cashCounts.get(cashKey(c))||0)>1).map(c=>c.id);
    const unallocatedSales=this.materialSales.filter(x=>!x.allocations?.length).map(x=>x.id);
    const rewardStock=this.getRewardCatalog().flatMap(item=>{
      const moves=this.getRewardMovements().filter(x=>x.rewardId===item.id);
      if(!moves.some(x=>x.kind==='OPENING')&&!approvedRewards.has(item.id))return [];
      const difference=item.stock-moves.reduce((n,x)=>n+x.delta,approvedRewards.get(item.id)??0);
      return difference?[{rewardId:item.id,difference}]:[];
    });
    const rewardOpeningFindings=this.getRewardOpeningCandidates().map(({rewardId,openingStock})=>({rewardId,openingStock}));
    const unreviewedRewardStock=rewardOpeningFindings.map(x=>x.rewardId);
    const cashReversals=cash.filter(x=>x.reversalOf).flatMap(x=>{
      const original=cash.find(c=>c.id===x.reversalOf);
      return !original||original.reversalOf||original.type===x.type||original.category!==x.category||original.amountRp!==x.amountRp||cash.filter(c=>c.reversalOf===x.reversalOf).length!==1?[{cashflowId:x.id,originalId:x.reversalOf}]:[];
    });
    return {balanced:!(h.length||m.length||invoices.length||sales.length||orphanedCash.length||rewardStock.length||cashReversals.length||cashAnomalies.length||(!this.seedDemo&&(withdrawals.length||unreviewedRewardStock.length||unallocatedSales.length))),households:h,materials:m,invoices,sales,orphanedCash,withdrawals,rewardStock,unreviewedRewardStock,rewardOpeningFindings,cashReversals,cashAnomalies,unallocatedSales,approvedRewardOpeningBalances:approvedRewards.size,bankLiabilities,cashBalance,outstandingReceivables,approvedOpeningBalances:this.getOpeningReviews().filter(x=>x.status==='APPROVED').length,scope:'recorded transactions and reviewed household/reward opening balances; historic material and cash discrepancies still require review'};
  }

  public getMassBalance(){
    const batches=Array.from(this.batches.values());
    const transfers=this.residueTransfers.flatMap(t=>t.allocations||[]);
    const allocatedTo=(id:string)=>transfers.filter(a=>a.sourceId===id).reduce((s,a)=>s+a.weightKg,0);
    const rows=Array.from(this.weighings.values()).map(w=>{
      const linked=batches.filter(b=>this.batchReferencesWeighing(b,w.id));
      const shareOf=(b:ProcessingBatch)=>{
        if(Array.isArray(b.sourceInputs)&&b.sourceInputs.length>0){
          const si=b.sourceInputs.find(x=>x.weighingId===w.id);
          return si?si.inputKg:0;
        }
        return b.sourceWeighingId===w.id?b.inputKg:0;
      };
      const ratioOf=(b:ProcessingBatch)=>b.inputKg>0?shareOf(b)/b.inputKg:0;
      const allocatedKg=linked.reduce((s,b)=>s+shareOf(b),0),directResidueKg=allocatedTo('weighing:'+w.id);
      const harvested=linked.filter(b=>b.status==='HARVESTED');
      const workInProcessKg=linked.filter(b=>b.status!=='HARVESTED').reduce((s,b)=>s+shareOf(b),0);
      const outputKg=harvested.reduce((s,b)=>s+b.outputKg*ratioOf(b),0),residueKg=harvested.reduce((s,b)=>s+b.residueKg*ratioOf(b),0);
      const processDifferenceKg=harvested.reduce((s,b)=>s+shareOf(b)-b.outputKg*ratioOf(b)-b.residueKg*ratioOf(b),0);
      const pendingAllocationKg=w.netKg-allocatedKg-directResidueKg;
      const transferredBatchResidueKg=harvested.reduce((s,b)=>s+allocatedTo('batch:'+b.id)*ratioOf(b),0);
      return {id:w.id,vehiclePlate:w.vehiclePlate,wasteType:w.wasteType,weighedAt:w.weighedAt,netKg:w.netKg,allocatedKg,directResidueKg,workInProcessKg,outputKg,residueKg,processDifferenceKg,pendingAllocationKg,transferredBatchResidueKg,status:pendingAllocationKg < -0.000001||processDifferenceKg < -0.000001?'REVIEW':pendingAllocationKg>0.000001||workInProcessKg>0?'IN_PROGRESS':'ALLOCATED'};
    });
    return {rows,unlinkedBatches:batches.filter(b=>!b.sourceWeighingId&&!(b.sourceInputs&&b.sourceInputs.length>0)).map(b=>b.id),unallocatedTransfers:this.residueTransfers.filter(t=>!t.allocations).map(t=>t.id),scope:'weighing and processing only; bank deposits are a separate inventory stream; process differences are not verified loss'};
  }

  public getDiversionMetrics() {
    const organicKg = Array.from(this.batches.values()).filter(b=>b.status==='HARVESTED'&&['COMPOST_AEROBIC','MAGGOT_BSF'].includes(b.method)).reduce((s,b)=>s+b.outputKg,0);
    const recyclableKg = this.materialSales.reduce((sum, sale) => sum + sale.weightKg, 0);
    const residueKg = this.residueTransfers.reduce((s,x)=>s+x.weightKg,0);

    const rate = calculateDiversionRate(organicKg, recyclableKg, residueKg);
    return {
      diversionRate: rate, // Legacy field: share of recorded outputs, not a verified mass-balance rate.
      verifiedDiversionRate: null,
      organicKg,
      recyclableKg,
      residueKg,
      totalReceivedKg: Array.from(this.weighings.values()).reduce((s,w)=>s+w.netKg,0),
      metricScope: 'recorded_outputs_only',
    };
  }
}

export const dbRepository = new Tps3rDatabaseRepository();
