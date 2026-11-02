/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useEffect, useState } from 'react';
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
  RegisteredUser,
  RewardCatalogItem,
  RewardRedemption,
  Route,
  SortingRating,
  UserRole,
  UserSession,
  Vehicle,
  WasteBankTransaction,
  WasteMaterial,
  WasteType,
  WeighingRecord,
} from '../types';
import {
  calculateDiversionRate,
  calculateGreenPointsEarned,
  calculateSlaStatus,
  computeNetWeight,
  computeOfftakerSaleMargin,
} from '../domain/rules';
import {
  CURRENT_USER_SESSIONS,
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

interface AppContextType {
  currentUser: UserSession;
  isAuthenticated: boolean;
  registeredUsers: RegisteredUser[];
  switchRole: (role: UserRole) => void;
  login: (email: string, password?: string) => { success: boolean; error?: string };
  register: (params: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    address?: string;
    rt?: string;
    rw?: string;
  }) => { success: boolean; error?: string };
  logout: () => void;
  showAuthModal: boolean;
  setShowAuthModal: (show: boolean) => void;
  authMode: 'LOGIN' | 'REGISTER';
  setAuthMode: (mode: 'LOGIN' | 'REGISTER') => void;
  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (open: boolean) => void;

  households: Household[];
  requests: PickupRequest[];
  route: Route;
  vehicles: Vehicle[];
  collectors: Collector[];
  materials: WasteMaterial[];
  inventory: InventoryItem[];
  batches: ProcessingBatch[];
  offtakers: Offtaker[];
  catalog: RewardCatalogItem[];
  redemptions: RewardRedemption[];
  complaints: ComplaintTicket[];
  weighings: WeighingRecord[];
  cashflow: CashflowEntry[];
  auditLogs: AuditLog[];
  bankTransactions: WasteBankTransaction[];
  pointTransactions: GreenPointTransaction[];

  // Operational Actions
  requestPickup: (params: {
    householdId: string;
    wasteType: WasteType;
    bagCount: number;
    estVolumeLiters: number;
    notes?: string;
    photoUrl?: string;
  }) => PickupRequest;

  startRoute: (routeId: string) => void;
  arriveAtStop: (stopId: string) => void;
  completePickup: (params: {
    requestId: string;
    stopId?: string;
    rating: SortingRating;
    contaminations?: ContaminationType[];
    notes?: string;
  }) => void;
  failPickup: (params: {
    requestId: string;
    stopId?: string;
    reason: FailedReason;
    notes: string;
  }) => void;
  reassignPickup: (requestId: string, newCollectorId: string, newVehicleId: string) => void;

  recordWasteBankDeposit: (params: {
    householdId: string;
    materialId: string;
    grossWeightKg: number;
    deductionKg: number;
    notes?: string;
  }) => WasteBankTransaction;

  withdrawBankBalance: (householdId: string, amountRp: number) => boolean;
  redeemReward: (householdId: string, rewardId: string) => boolean;

  sellMaterialToOfftaker: (params: {
    offtakerId: string;
    materialId: string;
    weightKg: number;
    salePricePerKg: number;
  }) => MaterialSale | null;

  recordTruckWeighing: (params: {
    vehiclePlate: string;
    collectorName: string;
    routeZone: string;
    wasteType: WasteType;
    grossKg: number;
    tareKg: number;
  }) => WeighingRecord;

  startProcessingBatch: (params: {
    method: ProcessingBatch['method'];
    inputKg: number;
    notes: string;
  }) => ProcessingBatch;

  harvestProcessingBatch: (batchId: string, outputKg: number, residueKg: number) => void;

  fileComplaint: (params: {
    householdId: string;
    category: ComplaintTicket['category'];
    description: string;
    priority?: ComplaintTicket['priority'];
  }) => ComplaintTicket;

  resolveComplaint: (ticketId: string, resolutionNotes: string) => void;

  // Demos
  runDemoA: () => void;
  runDemoB: () => void;
  runDemoC: () => void;
  resetToSeed: () => void;

  // North star & metrics
  diversionRate: number;
  activeRequestsCount: number;
  overdueAlertCount: number;
}

const STORAGE_KEY = 'tps3r_management_state_v1';

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const INITIAL_REGISTERED_USERS: RegisteredUser[] = Object.values(CURRENT_USER_SESSIONS).map((u) => ({
    ...u,
    password: 'password123',
    createdAt: '2026-10-01T08:00:00Z',
  }));

  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_users`);
    return saved ? JSON.parse(saved) : INITIAL_REGISTERED_USERS;
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_is_auth`);
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  const [currentUser, setCurrentUser] = useState<UserSession>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_current_user`);
    return saved ? JSON.parse(saved) : CURRENT_USER_SESSIONS.TPS_MANAGER;
  });

  const [households, setHouseholds] = useState<Household[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_households`);
    return saved ? JSON.parse(saved) : INITIAL_HOUSEHOLDS;
  });

  const [requests, setRequests] = useState<PickupRequest[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_requests`);
    return saved ? JSON.parse(saved) : INITIAL_PICKUP_REQUESTS;
  });

  const [route, setRoute] = useState<Route>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_route`);
    return saved ? JSON.parse(saved) : INITIAL_ROUTE;
  });

  const [vehicles, setVehicles] = useState<Vehicle[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_vehicles`);
    return saved ? JSON.parse(saved) : INITIAL_VEHICLES;
  });

  const [collectors, setCollectors] = useState<Collector[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_collectors`);
    return saved ? JSON.parse(saved) : INITIAL_COLLECTORS;
  });

  const [materials, setMaterials] = useState<WasteMaterial[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_materials`);
    return saved ? JSON.parse(saved) : INITIAL_MATERIALS;
  });

  const [inventory, setInventory] = useState<InventoryItem[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_inventory`);
    return saved ? JSON.parse(saved) : INITIAL_INVENTORY;
  });

  const [batches, setBatches] = useState<ProcessingBatch[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_batches`);
    return saved ? JSON.parse(saved) : INITIAL_PROCESSING_BATCHES;
  });

  const [offtakers] = useState<Offtaker[]>(INITIAL_OFFTAKERS);
  const [catalog] = useState<RewardCatalogItem[]>(INITIAL_REWARD_CATALOG);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);

  const [complaints, setComplaints] = useState<ComplaintTicket[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_complaints`);
    return saved ? JSON.parse(saved) : INITIAL_COMPLAINTS;
  });

  const [weighings, setWeighings] = useState<WeighingRecord[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_weighings`);
    return saved ? JSON.parse(saved) : INITIAL_WEIGHINGS;
  });

  const [cashflow, setCashflow] = useState<CashflowEntry[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_cashflow`);
    return saved ? JSON.parse(saved) : INITIAL_CASHFLOW;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY}_audit`);
    return saved ? JSON.parse(saved) : INITIAL_AUDIT_LOGS;
  });

  const [bankTransactions, setBankTransactions] = useState<WasteBankTransaction[]>([]);
  const [pointTransactions, setPointTransactions] = useState<GreenPointTransaction[]>([]);

  // Auto-save changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_households`, JSON.stringify(households));
      localStorage.setItem(`${STORAGE_KEY}_requests`, JSON.stringify(requests));
      localStorage.setItem(`${STORAGE_KEY}_route`, JSON.stringify(route));
      localStorage.setItem(`${STORAGE_KEY}_vehicles`, JSON.stringify(vehicles));
      localStorage.setItem(`${STORAGE_KEY}_inventory`, JSON.stringify(inventory));
      localStorage.setItem(`${STORAGE_KEY}_cashflow`, JSON.stringify(cashflow));
      localStorage.setItem(`${STORAGE_KEY}_users`, JSON.stringify(registeredUsers));
      localStorage.setItem(`${STORAGE_KEY}_is_auth`, JSON.stringify(isAuthenticated));
      localStorage.setItem(`${STORAGE_KEY}_current_user`, JSON.stringify(currentUser));
    } catch {
      // storage quota or private mode fallback
    }
  }, [households, requests, route, vehicles, inventory, cashflow, registeredUsers, isAuthenticated, currentUser]);

  // Recalculate SLA on load and continuously
  useEffect(() => {
    setRequests((prev) =>
      prev.map((req) => {
        const { ageHours, slaStatus } = calculateSlaStatus(req.reportedAt, req.status);
        return { ...req, ageHours, slaStatus };
      })
    );
  }, []);

  const addAudit = (action: string, targetEntity: string, details: string) => {
    const log: AuditLog = {
      id: `aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action,
      targetEntity,
      details,
      timestamp: new Date().toISOString(),
    };
    setAuditLogs((prev) => [log, ...prev]);
  };

  const switchRole = (role: UserRole) => {
    const targetUser = registeredUsers.find((u) => u.role === role) || CURRENT_USER_SESSIONS[role];
    setCurrentUser(targetUser);
    setIsAuthenticated(true);
    addAudit('SWITCH_ROLE', 'UserSession', `Berganti peran pengguna ke ${targetUser.roleLabel}`);
  };

  const login = (email: string, password?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const regUser = registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    const seedUser = Object.values(CURRENT_USER_SESSIONS).find((u) => u.email.toLowerCase() === cleanEmail);
    const user: RegisteredUser | undefined =
      regUser || (seedUser ? { ...seedUser, password: 'password123', createdAt: '2026-10-01T08:00:00Z' } : undefined);

    if (!user) {
      return {
        success: false,
        error: 'Alamat email tidak ditemukan. Silakan cek kembali atau buat akun baru.',
      };
    }

    if (password && user.password && user.password !== password) {
      return {
        success: false,
        error: 'Kata sandi tidak sesuai. (Kata sandi akun demo default: password123)',
      };
    }

    setCurrentUser(user);
    setIsAuthenticated(true);
    setShowAuthModal(false);
    addAudit('USER_LOGIN', 'UserSession', `Pengguna ${user.name} (${user.roleLabel}) berhasil masuk`);
    return { success: true };
  };

  const register = (params: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: UserRole;
    address?: string;
    rt?: string;
    rw?: string;
  }) => {
    const cleanEmail = params.email.trim().toLowerCase();
    const existing = registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      return {
        success: false,
        error: 'Alamat email sudah terdaftar. Silakan gunakan email lain atau langsung Masuk.',
      };
    }

    let createdHouseholdId: string | undefined = undefined;

    if (params.role === 'CITIZEN' || params.role === 'BUSINESS_PARTNER') {
      const hhId = `hh_reg_${Date.now()}`;
      createdHouseholdId = hhId;
      const rtFormatted = params.rt ? `RT ${params.rt.replace(/\D/g, '').padStart(2, '0')}` : 'RT 01';
      const rwFormatted = params.rw ? `RW ${params.rw.replace(/\D/g, '').padStart(2, '0')}` : 'RW 01';
      const newHousehold: Household = {
        id: hhId,
        code: `BS-${rtFormatted.replace(' ', '')}-${Math.floor(1000 + Math.random() * 9000)}`,
        headName: params.name,
        phone: params.phone,
        membersCount: 4,
        address: params.address || `Jl. Melati No. ${Math.floor(Math.random() * 100) + 1}`,
        village: 'Sukamaju',
        rw: rwFormatted,
        rt: rtFormatted,
        zone: rwFormatted === 'RW 01' ? 'Zona Utara (RW 01)' : 'Zona Barat (RW 02)',
        lat: -6.2088 + (Math.random() - 0.5) * 0.01,
        lng: 106.8456 + (Math.random() - 0.5) * 0.01,
        type: params.role === 'BUSINESS_PARTNER' ? 'BUSINESS' : 'HOUSEHOLD',
        subscriptionPlan: params.role === 'BUSINESS_PARTNER' ? 'BUSINESS_SMALL' : 'RESIDENTIAL',
        wasteScore: 85,
        tier: 'BRONZE',
        active: true,
        bankBalance: 0,
        greenPoints: 0,
      };
      setHouseholds((prev) => [newHousehold, ...prev]);
    }

    const roleLabelsMap: Record<UserRole, string> = {
      SUPER_ADMIN: 'Super Administrator',
      VILLAGE_ADMIN: 'Admin Desa Sukamaju',
      TPS_MANAGER: 'Ketua / Manager TPS 3R',
      FIELD_COORDINATOR: 'Koordinator Lapangan',
      COLLECTOR: 'Petugas Pengangkut / Driver Viar',
      TPS_OPERATOR: 'Operator Timbang & Mesin TPS',
      WASTE_BANK_OPERATOR: 'Operator Bank Sampah',
      TREASURER: 'Bendahara KSM TPS 3R',
      CITIZEN: 'Warga / Rumah Tangga',
      BUSINESS_PARTNER: 'Mitra Usaha / Komersial',
    };

    const newUser: RegisteredUser = {
      id: `u_${Date.now()}`,
      name: params.name,
      email: params.email,
      phone: params.phone,
      role: params.role,
      roleLabel: roleLabelsMap[params.role] || params.role,
      avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80',
      organizationId: 'org_001',
      tpsId: 'tps_001',
      householdId: createdHouseholdId,
      password: params.password,
      createdAt: new Date().toISOString(),
    };

    setRegisteredUsers((prev) => [newUser, ...prev]);
    setCurrentUser(newUser);
    setIsAuthenticated(true);
    setShowAuthModal(false);
    addAudit(
      'USER_REGISTERED',
      'UserAccount',
      `Registrasi pengguna baru: ${newUser.name} sebagai ${newUser.roleLabel} (${newUser.email})`
    );

    return { success: true };
  };

  const logout = () => {
    setIsAuthenticated(false);
    addAudit('USER_LOGOUT', 'UserSession', `Pengguna ${currentUser.name} keluar dari sesi`);
  };

  // 1. REQUEST PICKUP ("Sampah Siap Diambil")
  const requestPickup = (params: {
    householdId: string;
    wasteType: WasteType;
    bagCount: number;
    estVolumeLiters: number;
    notes?: string;
    photoUrl?: string;
  }) => {
    const hh = households.find((h) => h.id === params.householdId);
    if (!hh) throw new Error('Household tidak ditemukan');

    const newReqId = `req_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const scheduled = new Date().toISOString().split('T')[0];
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
      estVolumeLiters: params.estVolumeLiters,
      notes: params.notes,
      photoUrl: params.photoUrl,
      status: 'REPORTED',
      reportedAt: nowIso,
      scheduledDate: scheduled,
      slaDeadline,
      ageHours: 0.1,
      slaStatus: 'NORMAL',
    };

    setRequests((prev) => [newReq, ...prev]);
    setHouseholds((prev) =>
      prev.map((h) => (h.id === hh.id ? { ...h, currentPickupRequestId: newReqId } : h))
    );

    addAudit(
      'PICKUP_REQUEST',
      'PickupRequest',
      `${hh.headName} (${hh.code}) mengajukan penjemputan ${params.wasteType} (${params.bagCount} kantong, ~${params.estVolumeLiters}L)`
    );

    return newReq;
  };

  // 2. ROUTE & COLLECTOR ACTIONS
  const startRoute = (routeId: string) => {
    setRoute((prev) => (prev.id === routeId ? { ...prev, status: 'IN_PROGRESS' } : prev));
    addAudit('START_ROUTE', 'Route', `Petugas memulai perjalanan armada ${route.name}`);
  };

  const arriveAtStop = (stopId: string) => {
    setRoute((prev) => ({
      ...prev,
      stops: prev.stops.map((s) => (s.id === stopId ? { ...s, status: 'ARRIVED' } : s)),
    }));
  };

  const completePickup = (params: {
    requestId: string;
    stopId?: string;
    rating: SortingRating;
    contaminations?: ContaminationType[];
    notes?: string;
  }) => {
    const req = requests.find((r) => r.id === params.requestId);
    if (!req) return;

    const hh = households.find((h) => h.id === req.householdId);
    const nowIso = new Date().toISOString();

    // Hitung Green Points jika organik
    let earnedPoints = 0;
    let deltaScore = 0;
    let message = 'Pickup berhasil diselesaikan';

    if (req.wasteType === 'ORGANIC') {
      const result = calculateGreenPointsEarned(params.rating, params.contaminations || []);
      earnedPoints = result.points;
      deltaScore = result.wasteScoreDelta;
      message = result.message;

      // Catat mutasi poin
      if (hh && earnedPoints > 0) {
        const pointTx: GreenPointTransaction = {
          id: `gpt_${Date.now()}`,
          householdId: hh.id,
          householdCode: hh.code,
          householdName: hh.headName,
          pointsChange: earnedPoints,
          balanceAfter: hh.greenPoints + earnedPoints,
          reason: `Penjemputan Organik (${params.rating}) - ${message}`,
          timestamp: nowIso,
          relatedRequestId: req.id,
        };
        setPointTransactions((prev) => [pointTx, ...prev]);
      }
    }

    // Update Request
    setRequests((prev) =>
      prev.map((r) =>
        r.id === req.id
          ? {
              ...r,
              status: 'COLLECTED',
              slaStatus: 'COLLECTED',
              collectedAt: nowIso,
              sortingRating: params.rating,
              contaminations: params.contaminations,
            }
          : r
      )
    );

    // Update Household (Points + Waste Score)
    if (hh) {
      setHouseholds((prev) =>
        prev.map((h) =>
          h.id === hh.id
            ? {
                ...h,
                greenPoints: h.greenPoints + earnedPoints,
                wasteScore: Math.min(100, Math.max(0, h.wasteScore + deltaScore)),
                tier:
                  h.wasteScore + deltaScore >= 95
                    ? 'CHAMPION'
                    : h.wasteScore + deltaScore >= 85
                    ? 'GOLD'
                    : h.wasteScore + deltaScore >= 70
                    ? 'SILVER'
                    : 'BRONZE',
              }
            : h
        )
      );
    }

    // Update Route Stop
    setRoute((prev) => {
      const updatedStops = prev.stops.map((s) => {
        if (s.pickupRequestId === req.id || (params.stopId && s.id === params.stopId)) {
          return { ...s, status: 'COMPLETED' as const };
        }
        return s;
      });
      const completedCount = updatedStops.filter((s) => s.status === 'COMPLETED').length;
      return {
        ...prev,
        completedStops: completedCount,
        stops: updatedStops,
      };
    });

    addAudit(
      'COLLECT_PICKUP',
      'PickupRecord',
      `Pickup selesai: ${req.headName} (${req.householdCode}). Rating: ${params.rating}. +${earnedPoints} Green Point.`
    );
  };

  const failPickup = (params: {
    requestId: string;
    stopId?: string;
    reason: FailedReason;
    notes: string;
  }) => {
    const req = requests.find((r) => r.id === params.requestId);
    if (!req) return;

    setRequests((prev) =>
      prev.map((r) =>
        r.id === req.id
          ? {
              ...r,
              status: 'FAILED_PICKUP',
              slaStatus: 'FAILED',
              failedReason: params.reason,
              failedNotes: params.notes,
            }
          : r
      )
    );

    // Update Stop
    setRoute((prev) => ({
      ...prev,
      stops: prev.stops.map((s) =>
        s.pickupRequestId === req.id || (params.stopId && s.id === params.stopId)
          ? { ...s, status: 'FAILED' as const }
          : s
      ),
    }));

    // Auto-generate ticket for supervisor review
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
      description: `[AUTO-ESCALATION] Pickup Gagal: ${params.reason}. Catatan petugas: ${params.notes}`,
      status: 'OPEN',
      priority: 'HIGH',
      createdAt: new Date().toISOString(),
    };
    setComplaints((prev) => [newTicket, ...prev]);

    addAudit(
      'FAILED_PICKUP',
      'PickupIssue',
      `Pickup gagal untuk ${req.headName}. Alasan: ${params.reason}. Tiket eskalasi ${ticketNo} otomatis dibuat.`
    );
  };

  const reassignPickup = (requestId: string, newCollectorId: string, newVehicleId: string) => {
    const col = collectors.find((c) => c.id === newCollectorId);
    const veh = vehicles.find((v) => v.id === newVehicleId);

    setRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'ASSIGNED',
              slaStatus: 'WARNING',
              assignedCollectorId: newCollectorId,
              assignedVehicleId: newVehicleId,
            }
          : r
      )
    );

    addAudit(
      'REASSIGN_PICKUP',
      'PickupRequest',
      `Re-assignment tiket ${requestId} dialihkan ke ${col?.name || 'Collector'} dengan armada ${veh?.plateNumber || 'Armada'}.`
    );
  };

  // 3. BANK SAMPAH DEPOSIT & WITHDRAWAL
  const recordWasteBankDeposit = (params: {
    householdId: string;
    materialId: string;
    grossWeightKg: number;
    deductionKg: number;
    notes?: string;
  }) => {
    const hh = households.find((h) => h.id === params.householdId);
    const mat = materials.find((m) => m.id === params.materialId);
    if (!hh || !mat) throw new Error('Data Warga atau Material tidak ditemukan');

    const netWeightKg = Math.max(0, params.grossWeightKg - params.deductionKg);
    const amountRp = Math.round(netWeightKg * mat.purchasePricePerKg);
    const nowIso = new Date().toISOString();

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
      timestamp: nowIso,
      operatorName: currentUser.name,
      notes: params.notes,
    };

    setBankTransactions((prev) => [tx, ...prev]);

    // Update Saldo Warga
    setHouseholds((prev) =>
      prev.map((h) => (h.id === hh.id ? { ...h, bankBalance: h.bankBalance + amountRp } : h))
    );

    // Update Stok Material di TPS
    setMaterials((prev) =>
      prev.map((m) => (m.id === mat.id ? { ...m, stockKg: m.stockKg + netWeightKg } : m))
    );
    setInventory((prev) =>
      prev.map((inv) =>
        inv.materialCode === mat.code
          ? { ...inv, currentStockKg: inv.currentStockKg + netWeightKg }
          : inv
      )
    );

    addAudit(
      'BANK_SAMPAH_DEPOSIT',
      'WasteBankTransaction',
      `Setor ${mat.name} (${netWeightKg} kg @ Rp ${mat.purchasePricePerKg.toLocaleString('id-ID')}). Saldo ${hh.headName} bertambah Rp ${amountRp.toLocaleString('id-ID')}.`
    );

    return tx;
  };

  const withdrawBankBalance = (householdId: string, amountRp: number): boolean => {
    const hh = households.find((h) => h.id === householdId);
    if (!hh || hh.bankBalance < amountRp) return false;

    setHouseholds((prev) =>
      prev.map((h) => (h.id === householdId ? { ...h, bankBalance: h.bankBalance - amountRp } : h))
    );

    const tx: WasteBankTransaction = {
      id: `wbtx_w_${Date.now()}`,
      householdId: hh.id,
      householdCode: hh.code,
      householdName: hh.headName,
      materialId: 'CASH',
      materialName: 'Penarikan Tunai Saldo Bank Sampah',
      grossWeightKg: 0,
      deductionKg: 0,
      netWeightKg: 0,
      unitPrice: 0,
      amountRp: -amountRp,
      type: 'WITHDRAWAL',
      timestamp: new Date().toISOString(),
      operatorName: currentUser.name,
    };
    setBankTransactions((prev) => [tx, ...prev]);

    addAudit(
      'BANK_SAMPAH_WITHDRAWAL',
      'WasteBankTransaction',
      `Penarikan tunai saldo Bank Sampah ${hh.headName} sebesar Rp ${amountRp.toLocaleString('id-ID')}.`
    );

    return true;
  };

  const redeemReward = (householdId: string, rewardId: string): boolean => {
    const hh = households.find((h) => h.id === householdId);
    const item = catalog.find((c) => c.id === rewardId);
    if (!hh || !item || hh.greenPoints < item.pointsRequired || item.stock <= 0) return false;

    const nowIso = new Date().toISOString();

    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === householdId ? { ...h, greenPoints: h.greenPoints - item.pointsRequired } : h
      )
    );

    const redemption: RewardRedemption = {
      id: `red_${Date.now()}`,
      householdId: hh.id,
      householdName: hh.headName,
      rewardId: item.id,
      rewardName: item.name,
      pointsSpent: item.pointsRequired,
      status: 'READY_FOR_PICKUP',
      timestamp: nowIso,
    };
    setRedemptions((prev) => [redemption, ...prev]);

    const pointTx: GreenPointTransaction = {
      id: `gpt_r_${Date.now()}`,
      householdId: hh.id,
      householdCode: hh.code,
      householdName: hh.headName,
      pointsChange: -item.pointsRequired,
      balanceAfter: hh.greenPoints - item.pointsRequired,
      reason: `Penukaran Reward: ${item.name}`,
      timestamp: nowIso,
    };
    setPointTransactions((prev) => [pointTx, ...prev]);

    addAudit(
      'REDEEM_REWARD',
      'RewardRedemption',
      `${hh.headName} menukarkan ${item.pointsRequired} Green Point untuk ${item.name}.`
    );

    return true;
  };

  // 4. OFFTAKER SALES & MARGIN
  const sellMaterialToOfftaker = (params: {
    offtakerId: string;
    materialId: string;
    weightKg: number;
    salePricePerKg: number;
  }) => {
    const off = offtakers.find((o) => o.id === params.offtakerId);
    const mat = materials.find((m) => m.id === params.materialId);
    if (!off || !mat || mat.stockKg < params.weightKg) return null;

    const { totalSale, totalCogs, margin } = computeOfftakerSaleMargin(
      params.weightKg,
      params.salePricePerKg,
      mat.purchasePricePerKg
    );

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
      recordedBy: currentUser.name,
    };

    // Kurangi stok
    setMaterials((prev) =>
      prev.map((m) => (m.id === mat.id ? { ...m, stockKg: m.stockKg - params.weightKg } : m))
    );
    setInventory((prev) =>
      prev.map((inv) =>
        inv.materialCode === mat.code
          ? { ...inv, currentStockKg: Math.max(0, inv.currentStockKg - params.weightKg) }
          : inv
      )
    );

    // Tambah kas TPS
    const cf: CashflowEntry = {
      id: `cf_${Date.now()}`,
      type: 'INCOME',
      category: 'RECYCLABLE_SALE',
      title: `Penjualan ${params.weightKg}kg ${mat.name} ke ${off.companyName}`,
      amountRp: totalSale,
      date: new Date().toISOString().split('T')[0],
      referenceNo: sale.id,
    };
    setCashflow((prev) => [cf, ...prev]);

    addAudit(
      'MATERIAL_SALE',
      'MaterialSale',
      `Penjualan ${params.weightKg} kg ${mat.name} ke ${off.companyName}. Nilai: Rp ${totalSale.toLocaleString('id-ID')} (Margin Bersih: Rp ${margin.toLocaleString('id-ID')}).`
    );

    return sale;
  };

  // 5. TRUCK WEIGHING & BATCHING
  const recordTruckWeighing = (params: {
    vehiclePlate: string;
    collectorName: string;
    routeZone: string;
    wasteType: WasteType;
    grossKg: number;
    tareKg: number;
  }) => {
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
      operatorName: currentUser.name,
    };
    setWeighings((prev) => [record, ...prev]);

    addAudit(
      'WEIGH_TRUCK',
      'WeighingRecord',
      `Penimbangan armada ${params.vehiclePlate}: Gross ${params.grossKg}kg, Tare ${params.tareKg}kg ➔ Net ${netKg}kg ${params.wasteType}.`
    );

    return record;
  };

  const startProcessingBatch = (params: {
    method: ProcessingBatch['method'];
    inputKg: number;
    notes: string;
  }) => {
    const code = `BATCH-${params.method.replace('_', '-')}-${Date.now().toString().slice(-4)}`;
    const newBatch: ProcessingBatch = {
      id: `batch_${Date.now()}`,
      code,
      method: params.method,
      inputKg: params.inputKg,
      outputKg: 0,
      residueKg: 0,
      startDate: new Date().toISOString().split('T')[0],
      estimatedFinishDate: new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString().split('T')[0],
      status: 'IN_PROCESS',
      notes: params.notes,
    };
    setBatches((prev) => [newBatch, ...prev]);

    addAudit(
      'START_BATCH',
      'ProcessingBatch',
      `Batch baru ${code} (${params.method}) dimulai dengan input ${params.inputKg} kg.`
    );

    return newBatch;
  };

  const harvestProcessingBatch = (batchId: string, outputKg: number, residueKg: number) => {
    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              outputKg,
              residueKg,
              status: 'HARVESTED',
            }
          : b
      )
    );

    addAudit(
      'HARVEST_BATCH',
      'ProcessingBatch',
      `Panen batch ${batchId}: Output bernilai ${outputKg} kg, Residu tersisa ${residueKg} kg.`
    );
  };

  // 6. COMPLAINTS
  const fileComplaint = (params: {
    householdId: string;
    category: ComplaintTicket['category'];
    description: string;
    priority?: ComplaintTicket['priority'];
  }) => {
    const hh = households.find((h) => h.id === params.householdId);
    const ticketNo = `WASTE-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    const newTicket: ComplaintTicket = {
      id: `comp_${Date.now()}`,
      ticketNo,
      householdId: params.householdId,
      householdName: hh?.headName || 'Warga',
      householdAddress: hh?.address || 'Alamat',
      phone: hh?.phone || '-',
      category: params.category,
      description: params.description,
      status: 'OPEN',
      priority: params.priority || 'MEDIUM',
      createdAt: new Date().toISOString(),
    };

    setComplaints((prev) => [newTicket, ...prev]);
    addAudit(
      'FILE_COMPLAINT',
      'ComplaintTicket',
      `Pengaduan warga ${newTicket.ticketNo} diajukan: ${params.description}`
    );

    return newTicket;
  };

  const resolveComplaint = (ticketId: string, resolutionNotes: string) => {
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === ticketId
          ? {
              ...c,
              status: 'RESOLVED',
              resolutionNotes,
              resolvedAt: new Date().toISOString(),
            }
          : c
      )
    );

    addAudit('RESOLVE_COMPLAINT', 'ComplaintTicket', `Tiket ${ticketId} diselesaikan: ${resolutionNotes}`);
  };

  // 7. DEMO SCENARIOS (#56)
  const runDemoA = () => {
    // Warga A lapor organik -> Map jadi Biru -> Collector jemput & scan -> Sangat Baik -> Green Point + -> Map jadi Hijau
    const req = requests.find((r) => r.id === 'req_001');
    if (!req) return;

    completePickup({
      requestId: 'req_001',
      stopId: 'stop_02',
      rating: 'EXCELLENT',
      contaminations: [],
      notes: 'Demo Skenario A: Pemilahan organik murni sempurna.',
    });
  };

  const runDemoB = () => {
    // Warga B setor Bank Sampah (2kg PET + 4kg Kardus) -> Saldo & Gudang bertambah -> Penjualan Offtaker
    const petTx = recordWasteBankDeposit({
      householdId: 'hh_rt03_02',
      materialId: 'mat_pet_clean',
      grossWeightKg: 2.2,
      deductionKg: 0.2, // net 2.0 kg
      notes: 'Demo Skenario B: Setor botol PET bening',
    });

    const cardTx = recordWasteBankDeposit({
      householdId: 'hh_rt03_02',
      materialId: 'mat_cardboard',
      grossWeightKg: 4.1,
      deductionKg: 0.1, // net 4.0 kg
      notes: 'Demo Skenario B: Setor kardus',
    });

    // Otomatis simulasi penjualan partai besar ke PT Daur Lestari Nusantara
    setTimeout(() => {
      sellMaterialToOfftaker({
        offtakerId: 'off_001',
        materialId: 'mat_pet_clean',
        weightKg: 50,
        salePricePerKg: 5400,
      });
    }, 400);
  };

  const runDemoC = () => {
    // Warga C overdue 48h (Orange/Red) -> Re-assign ke Collector 02 & Armada 02 -> Selesai
    reassignPickup('req_003', 'col_002', 'veh_002');
    setTimeout(() => {
      completePickup({
        requestId: 'req_003',
        rating: 'GOOD',
        notes: 'Demo Skenario C: Penjemputan darurat terselesaikan oleh Armada 02.',
      });
    }, 500);
  };

  const resetToSeed = () => {
    localStorage.clear();
    setHouseholds(INITIAL_HOUSEHOLDS);
    setRequests(INITIAL_PICKUP_REQUESTS);
    setRoute(INITIAL_ROUTE);
    setVehicles(INITIAL_VEHICLES);
    setCollectors(INITIAL_COLLECTORS);
    setMaterials(INITIAL_MATERIALS);
    setInventory(INITIAL_INVENTORY);
    setBatches(INITIAL_PROCESSING_BATCHES);
    setComplaints(INITIAL_COMPLAINTS);
    setWeighings(INITIAL_WEIGHINGS);
    setCashflow(INITIAL_CASHFLOW);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setBankTransactions([]);
    setPointTransactions([]);
  };

  // Metrics
  const organicKg = 1240 + 620; // Kompos & olahan
  const recyclableKg = inventory
    .filter((i) => i.category === 'PLASTIC' || i.category === 'PAPER' || i.category === 'METAL')
    .reduce((sum, item) => sum + item.currentStockKg, 0);
  const residueKg = 2100;
  const diversionRate = calculateDiversionRate(organicKg, recyclableKg, residueKg);

  const activeRequestsCount = requests.filter(
    (r) => r.status === 'REPORTED' || r.status === 'SCHEDULED' || r.status === 'ASSIGNED'
  ).length;

  const overdueAlertCount = requests.filter(
    (r) => r.slaStatus === 'WARNING' || r.slaStatus === 'CRITICAL' || r.slaStatus === 'BREACH'
  ).length;

  return (
    <AppContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        registeredUsers,
        switchRole,
        login,
        register,
        logout,
        showAuthModal,
        setShowAuthModal,
        authMode,
        setAuthMode,
        isMobileSidebarOpen,
        setIsMobileSidebarOpen,
        households,
        requests,
        route,
        vehicles,
        collectors,
        materials,
        inventory,
        batches,
        offtakers,
        catalog,
        redemptions,
        complaints,
        weighings,
        cashflow,
        auditLogs,
        bankTransactions,
        pointTransactions,
        requestPickup,
        startRoute,
        arriveAtStop,
        completePickup,
        failPickup,
        reassignPickup,
        recordWasteBankDeposit,
        withdrawBankBalance,
        redeemReward,
        sellMaterialToOfftaker,
        recordTruckWeighing,
        startProcessingBatch,
        harvestProcessingBatch,
        fileComplaint,
        resolveComplaint,
        runDemoA,
        runDemoB,
        runDemoC,
        resetToSeed,
        diversionRate,
        activeRequestsCount,
        overdueAlertCount,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
