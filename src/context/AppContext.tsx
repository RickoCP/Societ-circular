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
  ResidueTransfer,
  RewardCatalogItem,
  RewardRedemption,
  Route,
  SortingRating,
  SubscriptionInvoice,
  SubscriptionType,
  TicketStatus,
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
} from '../mock/seedData';

export function getSubscriptionFeeRp(plan: SubscriptionType): number {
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

const ROLE_LABELS_MAP: Record<UserRole, string> = {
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

function buildInitialSubscriptionInvoices(households: Household[]): SubscriptionInvoice[] {
  return households.filter(h => h.active).map((hh, idx) => ({
    id: `inv_${hh.id}_202611`,
    invoiceNo: `INV-202611-${hh.code.slice(-4)}`,
    householdId: hh.id,
    householdCode: hh.code,
    headName: hh.headName,
    rt: hh.rt,
    rw: hh.rw,
    plan: hh.subscriptionPlan,
    period: 'November 2026',
    amountRp: getSubscriptionFeeRp(hh.subscriptionPlan),
    status: idx % 3 === 0 ? 'UNPAID' : 'PAID',
    paidAt: idx % 3 === 0 ? undefined : '2026-11-01T09:00:00Z',
    recordedBy: idx % 3 === 0 ? undefined : 'Ibu Ratna Dewi, S.E.',
  }));
}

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
  updateProfile: (params: { name: string; phone: string; address?: string }) => { success: boolean; error?: string };
  changePassword: (currentPassword: string, newPassword: string) => { success: boolean; error?: string };
  updateUserRole: (userId: string, role: UserRole) => { success: boolean; error?: string };
  deleteUser: (userId: string) => { success: boolean; error?: string };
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
  materialSales: MaterialSale[];
  catalog: RewardCatalogItem[];
  redemptions: RewardRedemption[];
  complaints: ComplaintTicket[];
  weighings: WeighingRecord[];
  residueTransfers: ResidueTransfer[];
  cashflow: CashflowEntry[];
  subscriptionInvoices: SubscriptionInvoice[];
  auditLogs: AuditLog[];
  bankTransactions: WasteBankTransaction[];
  pointTransactions: GreenPointTransaction[];

  // Households CRUD
  addHousehold: (params: {
    headName: string;
    phone: string;
    address: string;
    rt: string;
    rw: string;
    type: 'HOUSEHOLD' | 'BUSINESS';
    subscriptionPlan: SubscriptionType;
    membersCount?: number;
    businessName?: string;
  }) => Household;
  updateHousehold: (
    id: string,
    patch: Partial<Pick<Household, 'headName' | 'phone' | 'address' | 'rt' | 'rw' | 'subscriptionPlan' | 'active' | 'type' | 'businessName' | 'membersCount'>>
  ) => void;
  deleteHousehold: (id: string) => void;

  // Pickup Operational Actions & CRUD
  requestPickup: (params: {
    householdId: string;
    wasteType: WasteType;
    bagCount: number;
    estVolumeLiters: number;
    notes?: string;
    photoUrl?: string;
  }) => PickupRequest;
  updatePickupRequest: (
    requestId: string,
    patch: Partial<Pick<PickupRequest, 'wasteType' | 'bagCount' | 'estVolumeLiters' | 'notes'>>
  ) => boolean;
  cancelPickupRequest: (requestId: string) => boolean;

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

  // Bank Sampah, Materials & Offtaker CRUD
  recordWasteBankDeposit: (params: {
    householdId: string;
    materialId: string;
    grossWeightKg: number;
    deductionKg: number;
    notes?: string;
  }) => WasteBankTransaction;
  voidWasteBankTransaction: (txId: string) => boolean;
  withdrawBankBalance: (householdId: string, amountRp: number) => boolean;
  redeemReward: (householdId: string, rewardId: string) => boolean;

  addMaterial: (params: Omit<WasteMaterial, 'id' | 'effectiveDate'> & { effectiveDate?: string }) => WasteMaterial;
  updateMaterial: (id: string, patch: Partial<WasteMaterial>) => void;
  deleteMaterial: (id: string) => void;

  addOfftaker: (params: Omit<Offtaker, 'id'>) => Offtaker;
  updateOfftaker: (id: string, patch: Partial<Offtaker>) => void;
  deleteOfftaker: (id: string) => void;

  sellMaterialToOfftaker: (params: {
    offtakerId: string;
    materialId: string;
    weightKg: number;
    salePricePerKg: number;
  }) => MaterialSale | null;

  // TPS Weighings, Batches & Residue Transfer CRUD
  recordTruckWeighing: (params: {
    vehiclePlate: string;
    collectorName: string;
    routeZone: string;
    wasteType: WasteType;
    grossKg: number;
    tareKg: number;
  }) => WeighingRecord;
  updateTruckWeighing: (
    id: string,
    patch: Partial<Pick<WeighingRecord, 'vehiclePlate' | 'collectorName' | 'routeZone' | 'wasteType' | 'grossKg' | 'tareKg'>>
  ) => void;
  deleteTruckWeighing: (id: string) => void;

  startProcessingBatch: (params: {
    method: ProcessingBatch['method'];
    inputKg: number;
    notes: string;
  }) => ProcessingBatch;
  updateProcessingBatch: (
    id: string,
    patch: Partial<Pick<ProcessingBatch, 'method' | 'inputKg' | 'outputKg' | 'residueKg' | 'estimatedFinishDate' | 'status' | 'notes'>>
  ) => void;
  harvestProcessingBatch: (batchId: string, outputKg: number, residueKg: number) => void;
  deleteProcessingBatch: (id: string) => void;
  transferResidueToTpa: (params: {
    weightKg: number;
    vehiclePlate: string;
    destinationTpa?: string;
    notes?: string;
  }) => ResidueTransfer;

  // Fleet & Staff CRUD
  addVehicle: (params: Omit<Vehicle, 'id' | 'tpsId' | 'lat' | 'lng'>) => Vehicle;
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void;
  deleteVehicle: (id: string) => void;
  addCollector: (params: Omit<Collector, 'id' | 'tpsId' | 'rating' | 'completedTodayCount'> & { rating?: number }) => Collector;
  updateCollector: (id: string, patch: Partial<Collector>) => void;
  deleteCollector: (id: string) => void;

  // Finance CRUD
  addCashflowEntry: (params: Omit<CashflowEntry, 'id'>) => CashflowEntry;
  updateCashflowEntry: (id: string, patch: Partial<CashflowEntry>) => void;
  deleteCashflowEntry: (id: string) => void;
  recordSubscriptionPayment: (householdId: string, period?: string) => boolean;
  updateHouseholdSubscription: (householdId: string, plan: SubscriptionType) => void;

  // Complaints
  fileComplaint: (params: {
    householdId: string;
    category: ComplaintTicket['category'];
    description: string;
    priority?: ComplaintTicket['priority'];
  }) => ComplaintTicket;
  assignComplaint: (ticketId: string, assignedStaff: string) => void;
  updateComplaintStatus: (
    ticketId: string,
    status: TicketStatus,
    assignedStaff?: string,
    resolutionNotes?: string
  ) => void;
  resolveComplaint: (ticketId: string, resolutionNotes: string, assignedStaff?: string) => void;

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

function loadStorage<T>(suffix: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(`${STORAGE_KEY}_${suffix}`);
    return saved !== null ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const INITIAL_REGISTERED_USERS: RegisteredUser[] = Object.values(CURRENT_USER_SESSIONS).map((u) => ({
    ...u,
    password: 'password123',
    createdAt: '2026-10-01T08:00:00Z',
  }));

  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>(() =>
    loadStorage('users', INITIAL_REGISTERED_USERS)
  );
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => loadStorage('is_auth', true));
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  const [currentUser, setCurrentUser] = useState<UserSession>(() =>
    loadStorage('current_user', CURRENT_USER_SESSIONS.TPS_MANAGER)
  );
  const [households, setHouseholds] = useState<Household[]>(() => loadStorage('households', INITIAL_HOUSEHOLDS));
  const [requests, setRequests] = useState<PickupRequest[]>(() => loadStorage('requests', INITIAL_PICKUP_REQUESTS));
  const [route, setRoute] = useState<Route>(() => loadStorage('route', INITIAL_ROUTE));
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => loadStorage('vehicles', INITIAL_VEHICLES));
  const [collectors, setCollectors] = useState<Collector[]>(() => loadStorage('collectors', INITIAL_COLLECTORS));
  const [materials, setMaterials] = useState<WasteMaterial[]>(() => loadStorage('materials', INITIAL_MATERIALS));
  const [inventory, setInventory] = useState<InventoryItem[]>(() => loadStorage('inventory', INITIAL_INVENTORY));
  const [batches, setBatches] = useState<ProcessingBatch[]>(() => loadStorage('batches', INITIAL_PROCESSING_BATCHES));
  const [offtakers, setOfftakers] = useState<Offtaker[]>(() => loadStorage('offtakers', INITIAL_OFFTAKERS));
  const [materialSales, setMaterialSales] = useState<MaterialSale[]>(() => loadStorage('material_sales', INITIAL_MATERIAL_SALES));
  const [catalog] = useState<RewardCatalogItem[]>(INITIAL_REWARD_CATALOG);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>(() => loadStorage('redemptions', INITIAL_REDEMPTIONS));
  const [complaints, setComplaints] = useState<ComplaintTicket[]>(() => loadStorage('complaints', INITIAL_COMPLAINTS));
  const [weighings, setWeighings] = useState<WeighingRecord[]>(() => loadStorage('weighings', INITIAL_WEIGHINGS));
  const [residueTransfers, setResidueTransfers] = useState<ResidueTransfer[]>(() =>
    loadStorage('residue_transfers', INITIAL_RESIDUE_TRANSFERS)
  );
  const [cashflow, setCashflow] = useState<CashflowEntry[]>(() => loadStorage('cashflow', INITIAL_CASHFLOW));
  const [subscriptionInvoices, setSubscriptionInvoices] = useState<SubscriptionInvoice[]>(() =>
    loadStorage('subscription_invoices', buildInitialSubscriptionInvoices(INITIAL_HOUSEHOLDS))
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => loadStorage('audit', INITIAL_AUDIT_LOGS));
  const [bankTransactions, setBankTransactions] = useState<WasteBankTransaction[]>(() => loadStorage('bank_txs', INITIAL_BANK_TRANSACTIONS));
  const [pointTransactions, setPointTransactions] = useState<GreenPointTransaction[]>(() => loadStorage('point_txs', INITIAL_POINT_TRANSACTIONS));

  // Auto-save all persistent state changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_households`, JSON.stringify(households));
      localStorage.setItem(`${STORAGE_KEY}_requests`, JSON.stringify(requests));
      localStorage.setItem(`${STORAGE_KEY}_route`, JSON.stringify(route));
      localStorage.setItem(`${STORAGE_KEY}_vehicles`, JSON.stringify(vehicles));
      localStorage.setItem(`${STORAGE_KEY}_collectors`, JSON.stringify(collectors));
      localStorage.setItem(`${STORAGE_KEY}_materials`, JSON.stringify(materials));
      localStorage.setItem(`${STORAGE_KEY}_inventory`, JSON.stringify(inventory));
      localStorage.setItem(`${STORAGE_KEY}_batches`, JSON.stringify(batches));
      localStorage.setItem(`${STORAGE_KEY}_offtakers`, JSON.stringify(offtakers));
      localStorage.setItem(`${STORAGE_KEY}_material_sales`, JSON.stringify(materialSales));
      localStorage.setItem(`${STORAGE_KEY}_redemptions`, JSON.stringify(redemptions));
      localStorage.setItem(`${STORAGE_KEY}_complaints`, JSON.stringify(complaints));
      localStorage.setItem(`${STORAGE_KEY}_weighings`, JSON.stringify(weighings));
      localStorage.setItem(`${STORAGE_KEY}_residue_transfers`, JSON.stringify(residueTransfers));
      localStorage.setItem(`${STORAGE_KEY}_cashflow`, JSON.stringify(cashflow));
      localStorage.setItem(`${STORAGE_KEY}_subscription_invoices`, JSON.stringify(subscriptionInvoices));
      localStorage.setItem(`${STORAGE_KEY}_audit`, JSON.stringify(auditLogs));
      localStorage.setItem(`${STORAGE_KEY}_bank_txs`, JSON.stringify(bankTransactions));
      localStorage.setItem(`${STORAGE_KEY}_point_txs`, JSON.stringify(pointTransactions));
      localStorage.setItem(`${STORAGE_KEY}_users`, JSON.stringify(registeredUsers));
      localStorage.setItem(`${STORAGE_KEY}_is_auth`, JSON.stringify(isAuthenticated));
      localStorage.setItem(`${STORAGE_KEY}_current_user`, JSON.stringify(currentUser));
    } catch {
      // storage quota or private mode fallback
    }
  }, [
    households,
    requests,
    route,
    vehicles,
    collectors,
    materials,
    inventory,
    batches,
    offtakers,
    materialSales,
    redemptions,
    complaints,
    weighings,
    residueTransfers,
    cashflow,
    subscriptionInvoices,
    auditLogs,
    bankTransactions,
    pointTransactions,
    registeredUsers,
    isAuthenticated,
    currentUser,
  ]);

  // Recalculate SLA on load
  useEffect(() => {
    const refresh = () => setRequests(prev => prev.map(req => ({ ...req, ...calculateSlaStatus(req.reportedAt, req.status) })));
    refresh();
    const timer = setInterval(refresh, 60000);
    return () => clearInterval(timer);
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

  // --- AUTH & USER MANAGEMENT ---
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
        lat: -6.9175 + (Math.random() - 0.5) * 0.008,
        lng: 107.6191 + (Math.random() - 0.5) * 0.008,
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

    const newUser: RegisteredUser = {
      id: `u_${Date.now()}`,
      name: params.name,
      email: params.email,
      phone: params.phone,
      address: params.address,
      rt: params.rt,
      rw: params.rw,
      role: params.role,
      roleLabel: ROLE_LABELS_MAP[params.role] || params.role,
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

  const updateProfile = (params: { name: string; phone: string; address?: string }) => {
    if (!params.name.trim()) {
      return { success: false, error: 'Nama lengkap tidak boleh kosong.' };
    }
    const updatedSession: UserSession = {
      ...currentUser,
      name: params.name.trim(),
      phone: params.phone.trim(),
      address: params.address?.trim() || currentUser.address,
    };
    setCurrentUser(updatedSession);
    setRegisteredUsers((prev) =>
      prev.map((u) =>
        u.id === currentUser.id
          ? { ...u, name: updatedSession.name, phone: updatedSession.phone, address: updatedSession.address }
          : u
      )
    );
    if (currentUser.householdId) {
      setHouseholds((prev) =>
        prev.map((h) =>
          h.id === currentUser.householdId
            ? {
                ...h,
                headName: updatedSession.name,
                phone: updatedSession.phone,
                address: updatedSession.address || h.address,
              }
            : h
        )
      );
    }
    addAudit('UPDATE_PROFILE', 'UserAccount', `Memperbarui profil ${updatedSession.name} (${updatedSession.phone})`);
    return { success: true };
  };

  const changePassword = (currentPassword: string, newPassword: string) => {
    if (newPassword.length < 6) {
      return { success: false, error: 'Kata sandi baru minimal 6 karakter.' };
    }
    const targetUser = registeredUsers.find((u) => u.id === currentUser.id);
    const existingPwd = targetUser?.password || 'password123';
    if (currentPassword !== existingPwd) {
      return { success: false, error: 'Kata sandi saat ini tidak sesuai.' };
    }
    setRegisteredUsers((prev) =>
      prev.map((u) => (u.id === currentUser.id ? { ...u, password: newPassword } : u))
    );
    addAudit('CHANGE_PASSWORD', 'UserAccount', `Mengubah kata sandi akun ${currentUser.email}`);
    return { success: true };
  };

  const updateUserRole = (userId: string, role: UserRole) => {
    if (currentUser.role !== 'SUPER_ADMIN') {
      return { success: false, error: 'Hanya Super Administrator yang dapat mengubah peran pengguna.' };
    }
    const target = registeredUsers.find((u) => u.id === userId);
    if (!target) return { success: false, error: 'Pengguna tidak ditemukan.' };
    const newRoleLabel = ROLE_LABELS_MAP[role] || role;
    setRegisteredUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role, roleLabel: newRoleLabel } : u))
    );
    if (currentUser.id === userId) {
      setCurrentUser((prev) => ({ ...prev, role, roleLabel: newRoleLabel }));
    }
    addAudit('UPDATE_USER_ROLE', 'UserAccount', `Mengubah peran ${target.name} menjadi ${newRoleLabel}`);
    return { success: true };
  };

  const deleteUser = (userId: string) => {
    if (currentUser.role !== 'SUPER_ADMIN') {
      return { success: false, error: 'Hanya Super Administrator yang dapat menghapus pengguna.' };
    }
    if (userId === currentUser.id) {
      return { success: false, error: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' };
    }
    const target = registeredUsers.find((u) => u.id === userId);
    if (!target) return { success: false, error: 'Pengguna tidak ditemukan.' };
    setRegisteredUsers((prev) => prev.filter((u) => u.id !== userId));
    addAudit('DELETE_USER', 'UserAccount', `Menghapus akun pengguna ${target.name} (${target.email})`);
    return { success: true };
  };

  // --- HOUSEHOLDS CRUD ---
  const addHousehold = (params: {
    headName: string;
    phone: string;
    address: string;
    rt: string;
    rw: string;
    type: 'HOUSEHOLD' | 'BUSINESS';
    subscriptionPlan: SubscriptionType;
    membersCount?: number;
    businessName?: string;
  }): Household => {
    const rtFmt = params.rt.startsWith('RT') ? params.rt : `RT ${params.rt.padStart(2, '0')}`;
    const rwFmt = params.rw.startsWith('RW') ? params.rw : `RW ${params.rw.padStart(2, '0')}`;
    const id = `${params.type === 'BUSINESS' ? 'biz' : 'hh'}_${Date.now()}`;
    const prefix = params.type === 'BUSINESS' ? 'BM' : 'BS';
    const code = `${prefix}-${rtFmt.replace(/\s+/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newHh: Household = {
      id,
      code,
      headName: params.headName.trim(),
      phone: params.phone.trim() || '-',
      membersCount: params.membersCount || (params.type === 'BUSINESS' ? 6 : 4),
      address: params.address.trim(),
      village: 'Desa Sukamaju',
      rw: rwFmt,
      rt: rtFmt,
      zone: rwFmt === 'RW 01' ? 'Zona Utara' : rwFmt === 'RW 03' ? 'Zona Timur' : 'Zona Barat',
      lat: -6.9175 + (Math.random() - 0.5) * 0.008,
      lng: 107.6191 + (Math.random() - 0.5) * 0.008,
      type: params.type,
      businessName: params.businessName,
      subscriptionPlan: params.subscriptionPlan,
      wasteScore: 82,
      tier: 'SILVER',
      active: true,
      bankBalance: 0,
      greenPoints: 0,
    };
    setHouseholds((prev) => [newHh, ...prev]);

    const newInv: SubscriptionInvoice = {
      id: `inv_${newHh.id}_202611`,
      invoiceNo: `INV-202611-${newHh.code.slice(-4)}`,
      householdId: newHh.id,
      householdCode: newHh.code,
      headName: newHh.headName,
      rt: newHh.rt,
      rw: newHh.rw,
      plan: newHh.subscriptionPlan,
      period: 'November 2026',
      amountRp: getSubscriptionFeeRp(newHh.subscriptionPlan),
      status: 'UNPAID',
    };
    setSubscriptionInvoices((prev) => [newInv, ...prev]);

    addAudit('CREATE_HOUSEHOLD', 'Household', `Menambahkan warga/mitra baru ${newHh.headName} (${newHh.code})`);
    return newHh;
  };

  const updateHousehold = (
    id: string,
    patch: Partial<Pick<Household, 'headName' | 'phone' | 'address' | 'rt' | 'rw' | 'subscriptionPlan' | 'active' | 'type' | 'businessName' | 'membersCount'>>
  ) => {
    const existing = households.find((h) => h.id === id);
    if (!existing) return;
    setHouseholds((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));
    setSubscriptionInvoices((prev) =>
      prev.map((inv) =>
        inv.householdId === id
          ? {
              ...inv,
              headName: patch.headName ?? inv.headName,
              rt: patch.rt ?? inv.rt,
              rw: patch.rw ?? inv.rw,
              plan: patch.subscriptionPlan ?? inv.plan,
              amountRp: patch.subscriptionPlan ? getSubscriptionFeeRp(patch.subscriptionPlan) : inv.amountRp,
            }
          : inv
      )
    );
    addAudit('UPDATE_HOUSEHOLD', 'Household', `Memperbarui data ${patch.headName || existing.headName} (${existing.code})`);
  };

  const deleteHousehold = (id: string) => {
    const existing = households.find((h) => h.id === id);
    if (!existing) return;
    setHouseholds((prev) => prev.filter((h) => h.id !== id));
    setSubscriptionInvoices((prev) => prev.filter((inv) => inv.householdId !== id));
    addAudit('DELETE_HOUSEHOLD', 'Household', `Menghapus data warga/mitra ${existing.headName} (${existing.code})`);
  };

  // --- 1. REQUEST PICKUP CRUD ---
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

  const updatePickupRequest = (
    requestId: string,
    patch: Partial<Pick<PickupRequest, 'wasteType' | 'bagCount' | 'estVolumeLiters' | 'notes'>>
  ): boolean => {
    const existing = requests.find((r) => r.id === requestId);
    if (!existing) return false;
    if (existing.status !== 'REPORTED' && existing.status !== 'SCHEDULED') return false;

    setRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, ...patch } : r)));
    addAudit(
      'UPDATE_PICKUP_REQUEST',
      'PickupRequest',
      `Mengubah jadwal penjemputan ${existing.householdCode} (${patch.wasteType || existing.wasteType}, ${patch.bagCount ?? existing.bagCount} kantong)`
    );
    return true;
  };

  const cancelPickupRequest = (requestId: string): boolean => {
    const existing = requests.find((r) => r.id === requestId);
    if (!existing) return false;
    if (existing.status !== 'REPORTED' && existing.status !== 'SCHEDULED') return false;

    setRequests((prev) => prev.filter((r) => r.id !== requestId));
    setHouseholds((prev) =>
      prev.map((h) =>
        h.id === existing.householdId && h.currentPickupRequestId === requestId
          ? { ...h, currentPickupRequestId: undefined }
          : h
      )
    );
    addAudit(
      'CANCEL_PICKUP_REQUEST',
      'PickupRequest',
      `Membatalkan permintaan penjemputan ${existing.householdCode} (${existing.wasteType})`
    );
    return true;
  };

  // --- 2. ROUTE & COLLECTOR ACTIONS ---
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

    let earnedPoints = 0;
    let deltaScore = 0;
    let message = 'Pickup berhasil diselesaikan';

    if (req.wasteType === 'ORGANIC') {
      const result = calculateGreenPointsEarned(params.rating, params.contaminations || []);
      earnedPoints = result.points;
      deltaScore = result.wasteScoreDelta;
      message = result.message;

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

    setRoute((prev) => ({
      ...prev,
      stops: prev.stops.map((s) =>
        s.pickupRequestId === req.id || (params.stopId && s.id === params.stopId)
          ? { ...s, status: 'FAILED' as const }
          : s
      ),
    }));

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

  // --- 3. BANK SAMPAH DEPOSIT, VOID, MATERIALS & OFFTAKERS ---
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
      id: `wbtx_${Date.now()}_${Math.floor(Math.random() * 100)}`,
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
    setHouseholds((prev) =>
      prev.map((h) => (h.id === hh.id ? { ...h, bankBalance: h.bankBalance + amountRp } : h))
    );
    setMaterials((prev) =>
      prev.map((m) => (m.id === mat.id ? { ...m, stockKg: m.stockKg + netWeightKg } : m))
    );
    setInventory((prev) =>
      prev.map((inv) =>
        inv.materialCode === mat.code ? { ...inv, currentStockKg: inv.currentStockKg + netWeightKg } : inv
      )
    );

    addAudit(
      'BANK_SAMPAH_DEPOSIT',
      'WasteBankTransaction',
      `Setor ${mat.name} (${netWeightKg} kg @ Rp ${mat.purchasePricePerKg.toLocaleString('id-ID')}). Saldo ${hh.headName} bertambah Rp ${amountRp.toLocaleString('id-ID')}.`
    );

    return tx;
  };

  const voidWasteBankTransaction = (txId: string): boolean => {
    const tx = bankTransactions.find((t) => t.id === txId);
    if (!tx || tx.voided) return false;

    const nowIso = new Date().toISOString();
    setBankTransactions((prev) =>
      prev.map((t) =>
        t.id === txId ? { ...t, voided: true, voidedAt: nowIso, voidedBy: currentUser.name } : t
      )
    );

    // Revert saldo warga
    setHouseholds((prev) =>
      prev.map((h) => {
        if (h.id !== tx.householdId) return h;
        const nextBalance =
          tx.type === 'DEPOSIT'
            ? Math.max(0, h.bankBalance - tx.amountRp)
            : h.bankBalance + Math.abs(tx.amountRp);
        return { ...h, bankBalance: nextBalance };
      })
    );

    // Revert stok gudang jika DEPOSIT
    if (tx.type === 'DEPOSIT' && tx.netWeightKg > 0) {
      const mat = materials.find((m) => m.id === tx.materialId);
      setMaterials((prev) =>
        prev.map((m) =>
          m.id === tx.materialId ? { ...m, stockKg: Math.max(0, m.stockKg - tx.netWeightKg) } : m
        )
      );
      if (mat) {
        setInventory((prev) =>
          prev.map((inv) =>
            inv.materialCode === mat.code
              ? { ...inv, currentStockKg: Math.max(0, inv.currentStockKg - tx.netWeightKg) }
              : inv
          )
        );
      }
    }

    addAudit(
      'VOID_WASTE_BANK_TX',
      'WasteBankTransaction',
      `Membatalkan (VOID) transaksi ${tx.id} milik ${tx.householdName} (${tx.materialName}, Rp ${Math.abs(tx.amountRp).toLocaleString('id-ID')}). Saldo & stok otomatis dikembalikan.`
    );
    return true;
  };

  const withdrawBankBalance = (householdId: string, amountRp: number): boolean => {
    const hh = households.find((h) => h.id === householdId);
    if (!hh || hh.bankBalance < amountRp || amountRp <= 0) return false;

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

  const addMaterial = (params: Omit<WasteMaterial, 'id' | 'effectiveDate'> & { effectiveDate?: string }) => {
    const mat: WasteMaterial = {
      id: `mat_${Date.now()}`,
      ...params,
      effectiveDate: params.effectiveDate || new Date().toISOString().split('T')[0],
    };
    setMaterials((prev) => [mat, ...prev]);
    addAudit('CREATE_MATERIAL', 'WasteMaterial', `Menambah material baru ${mat.code} (${mat.name})`);
    return mat;
  };

  const updateMaterial = (id: string, patch: Partial<WasteMaterial>) => {
    const existing = materials.find((m) => m.id === id);
    if (!existing) return;
    const effectiveDate = patch.effectiveDate || new Date().toISOString().split('T')[0];
    setMaterials((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch, effectiveDate } : m))
    );
    addAudit(
      'UPDATE_MATERIAL',
      'WasteMaterial',
      `Memperbarui ${patch.name || existing.name} (Beli: Rp ${(patch.purchasePricePerKg ?? existing.purchasePricePerKg).toLocaleString('id-ID')}, Jual: Rp ${(patch.sellingPricePerKg ?? existing.sellingPricePerKg).toLocaleString('id-ID')})`
    );
  };

  const deleteMaterial = (id: string) => {
    const existing = materials.find((m) => m.id === id);
    if (!existing) return;
    setMaterials((prev) => prev.filter((m) => m.id !== id));
    addAudit('DELETE_MATERIAL', 'WasteMaterial', `Menghapus material ${existing.code} (${existing.name})`);
  };

  const addOfftaker = (params: Omit<Offtaker, 'id'>) => {
    const off: Offtaker = { id: `off_${Date.now()}`, ...params };
    setOfftakers((prev) => [off, ...prev]);
    addAudit('CREATE_OFFTAKER', 'Offtaker', `Menambah mitra off-taker ${off.companyName}`);
    return off;
  };

  const updateOfftaker = (id: string, patch: Partial<Offtaker>) => {
    const existing = offtakers.find((o) => o.id === id);
    if (!existing) return;
    setOfftakers((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    addAudit(
      'UPDATE_OFFTAKER',
      'Offtaker',
      `Memperbarui mitra ${patch.companyName || existing.companyName} (${patch.contractStatus || existing.contractStatus})`
    );
  };

  const deleteOfftaker = (id: string) => {
    const existing = offtakers.find((o) => o.id === id);
    if (!existing) return;
    setOfftakers((prev) => prev.filter((o) => o.id !== id));
    addAudit('DELETE_OFFTAKER', 'Offtaker', `Menghapus mitra off-taker ${existing.companyName}`);
  };

  // --- 4. OFFTAKER SALES & MARGIN ---
  const sellMaterialToOfftaker = (params: {
    offtakerId: string;
    materialId: string;
    weightKg: number;
    salePricePerKg: number;
  }) => {
    const off = offtakers.find((o) => o.id === params.offtakerId);
    const mat = materials.find((m) => m.id === params.materialId);
    if (!off || !mat || mat.stockKg < params.weightKg || params.weightKg <= 0) return null;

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

    setMaterialSales((prev) => [sale, ...prev]);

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

  // --- 5. TRUCK WEIGHING, BATCHING & RESIDUE TRANSFER ---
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

  const updateTruckWeighing = (
    id: string,
    patch: Partial<Pick<WeighingRecord, 'vehiclePlate' | 'collectorName' | 'routeZone' | 'wasteType' | 'grossKg' | 'tareKg'>>
  ) => {
    const existing = weighings.find((w) => w.id === id);
    if (!existing) return;
    const grossKg = patch.grossKg ?? existing.grossKg;
    const tareKg = patch.tareKg ?? existing.tareKg;
    const netKg = computeNetWeight(grossKg, tareKg);
    setWeighings((prev) =>
      prev.map((w) => (w.id === id ? { ...w, ...patch, grossKg, tareKg, netKg } : w))
    );
    addAudit(
      'UPDATE_WEIGHING',
      'WeighingRecord',
      `Memperbarui timbangan ${patch.vehiclePlate || existing.vehiclePlate} (Netto ${netKg} kg)`
    );
  };

  const deleteTruckWeighing = (id: string) => {
    const existing = weighings.find((w) => w.id === id);
    if (!existing) return;
    setWeighings((prev) => prev.filter((w) => w.id !== id));
    addAudit('DELETE_WEIGHING', 'WeighingRecord', `Menghapus catatan timbangan ${existing.vehiclePlate} (${existing.netKg} kg)`);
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

  const updateProcessingBatch = (
    id: string,
    patch: Partial<Pick<ProcessingBatch, 'method' | 'inputKg' | 'outputKg' | 'residueKg' | 'estimatedFinishDate' | 'status' | 'notes'>>
  ) => {
    const existing = batches.find((b) => b.id === id);
    if (!existing) return;
    setBatches((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    addAudit('UPDATE_BATCH', 'ProcessingBatch', `Memperbarui batch pengolahan ${existing.code}`);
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

  const deleteProcessingBatch = (id: string) => {
    const existing = batches.find((b) => b.id === id);
    if (!existing) return;
    setBatches((prev) => prev.filter((b) => b.id !== id));
    addAudit('DELETE_BATCH', 'ProcessingBatch', `Menghapus batch ${existing.code}`);
  };

  const transferResidueToTpa = (params: {
    weightKg: number;
    vehiclePlate: string;
    destinationTpa?: string;
    notes?: string;
  }) => {
    const transfer: ResidueTransfer = {
      id: `res_${Date.now()}`,
      weightKg: params.weightKg,
      vehiclePlate: params.vehiclePlate,
      destinationTpa: params.destinationTpa || 'TPA Sarimukti',
      transferredAt: new Date().toISOString(),
      operatorName: currentUser.name,
      notes: params.notes,
    };
    setResidueTransfers((prev) => [transfer, ...prev]);
    addAudit(
      'TRANSFER_RESIDUE_TPA',
      'ResidueTransfer',
      `Transfer ${params.weightKg} kg residu dari bunker ke ${transfer.destinationTpa} via armada ${params.vehiclePlate}`
    );
    return transfer;
  };

  // --- 6. FLEET & STAFF CRUD ---
  const addVehicle = (params: Omit<Vehicle, 'id' | 'tpsId' | 'lat' | 'lng'>) => {
    const veh: Vehicle = {
      id: `veh_${Date.now()}`,
      tpsId: 'tps_001',
      lat: -6.9175,
      lng: 107.6191,
      ...params,
    };
    setVehicles((prev) => [veh, ...prev]);
    addAudit('CREATE_VEHICLE', 'Vehicle', `Menambah armada baru ${veh.plateNumber} - ${veh.name}`);
    return veh;
  };

  const updateVehicle = (id: string, patch: Partial<Vehicle>) => {
    const existing = vehicles.find((v) => v.id === id);
    if (!existing) return;
    setVehicles((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));
    addAudit(
      'UPDATE_VEHICLE',
      'Vehicle',
      `Memperbarui armada ${patch.plateNumber || existing.plateNumber} (${patch.status || existing.status})`
    );
  };

  const deleteVehicle = (id: string) => {
    const existing = vehicles.find((v) => v.id === id);
    if (!existing) return;
    setVehicles((prev) => prev.filter((v) => v.id !== id));
    addAudit('DELETE_VEHICLE', 'Vehicle', `Menghapus armada ${existing.plateNumber} (${existing.name})`);
  };

  const addCollector = (
    params: Omit<Collector, 'id' | 'tpsId' | 'rating' | 'completedTodayCount'> & { rating?: number }
  ) => {
    const col: Collector = {
      id: `col_${Date.now()}`,
      tpsId: 'tps_001',
      rating: params.rating ?? 4.8,
      completedTodayCount: 0,
      ...params,
    };
    setCollectors((prev) => [col, ...prev]);
    addAudit('CREATE_COLLECTOR', 'Collector', `Menambah petugas lapangan baru ${col.name}`);
    return col;
  };

  const updateCollector = (id: string, patch: Partial<Collector>) => {
    const existing = collectors.find((c) => c.id === id);
    if (!existing) return;
    setCollectors((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    addAudit(
      'UPDATE_COLLECTOR',
      'Collector',
      `Memperbarui data petugas ${patch.name || existing.name} (${patch.attendanceStatus || existing.attendanceStatus})`
    );
  };

  const deleteCollector = (id: string) => {
    const existing = collectors.find((c) => c.id === id);
    if (!existing) return;
    setCollectors((prev) => prev.filter((c) => c.id !== id));
    addAudit('DELETE_COLLECTOR', 'Collector', `Menghapus petugas lapangan ${existing.name}`);
  };

  // --- 7. FINANCE CASHFLOW & SUBSCRIPTIONS CRUD ---
  const addCashflowEntry = (params: Omit<CashflowEntry, 'id'>): CashflowEntry => {
    const entry: CashflowEntry = {
      id: `cf_${Date.now()}_${Math.floor(Math.random() * 100)}`,
      ...params,
    };
    setCashflow((prev) => [entry, ...prev]);
    addAudit(
      'ADD_CASHFLOW',
      'CashflowEntry',
      `Mencatat mutasi kas ${entry.type}: ${entry.title} sebesar Rp ${entry.amountRp.toLocaleString('id-ID')}`
    );
    return entry;
  };

  const updateCashflowEntry = (id: string, patch: Partial<CashflowEntry>) => {
    const existing = cashflow.find((c) => c.id === id);
    if (!existing) return;
    setCashflow((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    addAudit(
      'UPDATE_CASHFLOW',
      'CashflowEntry',
      `Memperbarui mutasi kas ${patch.title || existing.title} (Rp ${(patch.amountRp ?? existing.amountRp).toLocaleString('id-ID')})`
    );
  };

  const deleteCashflowEntry = (id: string) => {
    const existing = cashflow.find((c) => c.id === id);
    if (!existing) return;
    setCashflow((prev) => prev.filter((c) => c.id !== id));
    addAudit(
      'DELETE_CASHFLOW',
      'CashflowEntry',
      `Menghapus mutasi kas ${existing.title} (Rp ${existing.amountRp.toLocaleString('id-ID')})`
    );
  };

  const recordSubscriptionPayment = (householdId: string, period = 'November 2026'): boolean => {
    const hh = households.find((h) => h.id === householdId);
    if (!hh) return false;
    const fee = getSubscriptionFeeRp(hh.subscriptionPlan);
    const invId = `inv_${hh.id}_202611`;
    const existing = subscriptionInvoices.find((i) => i.id === invId || i.householdId === householdId);
    if (existing?.status === 'PAID') return false;

    const nowIso = new Date().toISOString();
    const invoiceNo = existing?.invoiceNo || `INV-202611-${hh.code.slice(-4)}`;

    if (existing) {
      setSubscriptionInvoices((prev) =>
        prev.map((inv) =>
          inv.id === existing.id
            ? { ...inv, plan: hh.subscriptionPlan, amountRp: fee, status: 'PAID', paidAt: nowIso, recordedBy: currentUser.name }
            : inv
        )
      );
    } else {
      const newInv: SubscriptionInvoice = {
        id: invId,
        invoiceNo,
        householdId: hh.id,
        householdCode: hh.code,
        headName: hh.headName,
        rt: hh.rt,
        rw: hh.rw,
        plan: hh.subscriptionPlan,
        period,
        amountRp: fee,
        status: 'PAID',
        paidAt: nowIso,
        recordedBy: currentUser.name,
      };
      setSubscriptionInvoices((prev) => [newInv, ...prev]);
    }

    const cf: CashflowEntry = {
      id: `cf_iuran_${Date.now()}`,
      type: 'INCOME',
      category: 'SUBSCRIPTION_IURAN',
      title: `Pembayaran Iuran ${period} - ${hh.headName} (${hh.code})`,
      amountRp: fee,
      date: nowIso.split('T')[0],
      referenceNo: invoiceNo,
    };
    setCashflow((prev) => [cf, ...prev]);

    addAudit(
      'SUBSCRIPTION_PAID',
      'SubscriptionInvoice',
      `Mencatat pelunasan iuran ${period} ${hh.headName} (${hh.code}) sebesar Rp ${fee.toLocaleString('id-ID')}`
    );
    return true;
  };

  const updateHouseholdSubscription = (householdId: string, plan: SubscriptionType) => {
    const hh = households.find((h) => h.id === householdId);
    if (!hh) return;
    const newFee = getSubscriptionFeeRp(plan);
    setHouseholds((prev) => prev.map((h) => (h.id === householdId ? { ...h, subscriptionPlan: plan } : h)));
    setSubscriptionInvoices((prev) =>
      prev.map((inv) =>
        inv.householdId === householdId ? { ...inv, plan, amountRp: newFee } : inv
      )
    );
    addAudit(
      'UPDATE_SUBSCRIPTION_PLAN',
      'Household',
      `Mengubah paket langganan ${hh.headName} (${hh.code}) menjadi ${plan} (Rp ${newFee.toLocaleString('id-ID')}/bln)`
    );
  };

  // --- 8. COMPLAINTS ---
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

  const assignComplaint = (ticketId: string, assignedStaff: string) => {
    const existing = complaints.find((c) => c.id === ticketId);
    if (!existing) return;
    setComplaints((prev) =>
      prev.map((c) => (c.id === ticketId ? { ...c, assignedStaff, status: 'ASSIGNED' } : c))
    );
    addAudit(
      'ASSIGN_COMPLAINT',
      'ComplaintTicket',
      `Menugaskan tiket ${existing.ticketNo} kepada ${assignedStaff}`
    );
  };

  const updateComplaintStatus = (
    ticketId: string,
    status: TicketStatus,
    assignedStaff?: string,
    resolutionNotes?: string
  ) => {
    const existing = complaints.find((c) => c.id === ticketId);
    if (!existing) return;
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === ticketId
          ? {
              ...c,
              status,
              assignedStaff: assignedStaff ?? c.assignedStaff,
              resolutionNotes: resolutionNotes ?? c.resolutionNotes,
              resolvedAt: status === 'RESOLVED' || status === 'CLOSED' ? new Date().toISOString() : c.resolvedAt,
            }
          : c
      )
    );
    addAudit(
      'UPDATE_COMPLAINT_STATUS',
      'ComplaintTicket',
      `Mengubah status tiket ${existing.ticketNo} menjadi ${status}${assignedStaff ? ` (Petugas: ${assignedStaff})` : ''}`
    );
  };

  const resolveComplaint = (ticketId: string, resolutionNotes: string, assignedStaff?: string) => {
    const existing = complaints.find((c) => c.id === ticketId);
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === ticketId
          ? {
              ...c,
              status: 'RESOLVED',
              assignedStaff: assignedStaff ?? c.assignedStaff,
              resolutionNotes,
              resolvedAt: new Date().toISOString(),
            }
          : c
      )
    );

    addAudit(
      'RESOLVE_COMPLAINT',
      'ComplaintTicket',
      `Tiket ${existing?.ticketNo || ticketId} diselesaikan (${assignedStaff || existing?.assignedStaff || 'Tim TPS'}): ${resolutionNotes}`
    );
  };

  // --- 9. DEMO SCENARIOS ---
  const runDemoA = () => {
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
    recordWasteBankDeposit({
      householdId: 'hh_rt03_02',
      materialId: 'mat_pet_clean',
      grossWeightKg: 2.2,
      deductionKg: 0.2,
      notes: 'Demo Skenario B: Setor botol PET bening',
    });

    recordWasteBankDeposit({
      householdId: 'hh_rt03_02',
      materialId: 'mat_cardboard',
      grossWeightKg: 4.1,
      deductionKg: 0.1,
      notes: 'Demo Skenario B: Setor kardus',
    });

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
    Object.keys(localStorage).filter(key => key.startsWith(STORAGE_KEY + '_')).forEach(key => localStorage.removeItem(key));
    setRegisteredUsers(INITIAL_REGISTERED_USERS);
    setHouseholds(INITIAL_HOUSEHOLDS);
    setRequests(INITIAL_PICKUP_REQUESTS);
    setRoute(INITIAL_ROUTE);
    setVehicles(INITIAL_VEHICLES);
    setCollectors(INITIAL_COLLECTORS);
    setMaterials(INITIAL_MATERIALS);
    setInventory(INITIAL_INVENTORY);
    setBatches(INITIAL_PROCESSING_BATCHES);
    setOfftakers(INITIAL_OFFTAKERS);
    setMaterialSales(INITIAL_MATERIAL_SALES);
    setRedemptions(INITIAL_REDEMPTIONS);
    setComplaints(INITIAL_COMPLAINTS);
    setWeighings(INITIAL_WEIGHINGS);
    setResidueTransfers(INITIAL_RESIDUE_TRANSFERS);
    setCashflow(INITIAL_CASHFLOW);
    setSubscriptionInvoices(buildInitialSubscriptionInvoices(INITIAL_HOUSEHOLDS));
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setBankTransactions(INITIAL_BANK_TRANSACTIONS);
    setPointTransactions(INITIAL_POINT_TRANSACTIONS);
  };

  // Metrics
  const organicKg =
    1240 +
    batches
      .filter((b) => b.method === 'COMPOST_AEROBIC' || b.method === 'MAGGOT_BSF')
      .reduce((sum, b) => sum + b.outputKg, 0);
  const recyclableKg = inventory
    .filter((i) => i.category === 'PLASTIC' || i.category === 'PAPER' || i.category === 'METAL')
    .reduce((sum, item) => sum + item.currentStockKg, 0);
  const residueFromWeighings = weighings
    .filter((w) => w.wasteType === 'RESIDUE')
    .reduce((sum, w) => sum + w.netKg, 0);
  const residueFromBatches = batches.reduce((sum, b) => sum + b.residueKg, 0);
  const transferredResidueKg = residueTransfers.reduce((sum, t) => sum + t.weightKg, 0);
  const residueKg = Math.max(0, 1037 + residueFromWeighings + residueFromBatches - transferredResidueKg);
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
        updateProfile,
        changePassword,
        updateUserRole,
        deleteUser,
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
        materialSales,
        catalog,
        redemptions,
        complaints,
        weighings,
        residueTransfers,
        cashflow,
        subscriptionInvoices,
        auditLogs,
        bankTransactions,
        pointTransactions,
        addHousehold,
        updateHousehold,
        deleteHousehold,
        requestPickup,
        updatePickupRequest,
        cancelPickupRequest,
        startRoute,
        arriveAtStop,
        completePickup,
        failPickup,
        reassignPickup,
        recordWasteBankDeposit,
        voidWasteBankTransaction,
        withdrawBankBalance,
        redeemReward,
        addMaterial,
        updateMaterial,
        deleteMaterial,
        addOfftaker,
        updateOfftaker,
        deleteOfftaker,
        sellMaterialToOfftaker,
        recordTruckWeighing,
        updateTruckWeighing,
        deleteTruckWeighing,
        startProcessingBatch,
        updateProcessingBatch,
        harvestProcessingBatch,
        deleteProcessingBatch,
        transferResidueToTpa,
        addVehicle,
        updateVehicle,
        deleteVehicle,
        addCollector,
        updateCollector,
        deleteCollector,
        addCashflowEntry,
        updateCashflowEntry,
        deleteCashflowEntry,
        recordSubscriptionPayment,
        updateHouseholdSubscription,
        fileComplaint,
        assignComplaint,
        updateComplaintStatus,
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
