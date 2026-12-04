/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  AuditLog,
  CashflowEntry,
  Collector,
  ComplaintTicket,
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
  UserRole,
  UserSession,
  Vehicle,
  WasteBankTransaction,
  WasteMaterial,
  WeighingRecord,
} from '../types/index.ts';

export const CURRENT_USER_SESSIONS: Record<UserRole, UserSession> = {
  SUPER_ADMIN: {
    id: 'u_super',
    name: 'Ir. Hendro Wicaksono',
    email: 'superadmin@tps3r-os.id',
    phone: '0812-9900-1122',
    role: 'SUPER_ADMIN',
    roleLabel: 'Super Administrator',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
  },
  VILLAGE_ADMIN: {
    id: 'u_village',
    name: 'Bapak Ahmad Sobari (Kades)',
    email: 'kades@sukamaju.desa.id',
    phone: '0813-8822-3344',
    role: 'VILLAGE_ADMIN',
    roleLabel: 'Admin Desa Sukamaju',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
  },
  TPS_MANAGER: {
    id: 'u_manager',
    name: 'Bambang Supriyanto, S.T.',
    email: 'bambang.manager@tps3r.id',
    phone: '0811-2345-6789',
    role: 'TPS_MANAGER',
    roleLabel: 'Ketua / Manager TPS 3R',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
  },
  FIELD_COORDINATOR: {
    id: 'u_koor',
    name: 'Rahmat Hidayat (Koor Lapangan)',
    email: 'rahmat.koor@tps3r.id',
    phone: '0812-3344-5566',
    role: 'FIELD_COORDINATOR',
    roleLabel: 'Koordinator Lapangan',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
  },
  COLLECTOR: {
    id: 'col_001',
    name: 'Budi Santoso (Petugas Armada 01)',
    email: 'budi.collector@tps3r.id',
    phone: '0857-1122-3344',
    role: 'COLLECTOR',
    roleLabel: 'Petugas Pengangkut (Collector)',
    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
  },
  TPS_OPERATOR: {
    id: 'u_tpsop',
    name: 'Wawan Gunawan (Operator Sortir & Timbang)',
    email: 'wawan.ops@tps3r.id',
    phone: '0856-7788-9900',
    role: 'TPS_OPERATOR',
    roleLabel: 'Operator TPS 3R',
    avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
  },
  WASTE_BANK_OPERATOR: {
    id: 'u_bankop',
    name: 'Siti Nurhaliza (Admin Bank Sampah)',
    email: 'siti.banksampah@tps3r.id',
    phone: '0878-1234-5678',
    role: 'WASTE_BANK_OPERATOR',
    roleLabel: 'Operator Bank Sampah',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
  },
  TREASURER: {
    id: 'u_treasurer',
    name: 'Ibu Ratna Dewi, S.E. (Bendahara)',
    email: 'ratna.dewi@tps3r.id',
    phone: '0812-4455-6677',
    role: 'TREASURER',
    roleLabel: 'Bendahara Keuangan',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
  },
  CITIZEN: {
    id: 'u_citizen_a',
    name: 'Ibu Dewi Sartika (Warga RT 05)',
    email: 'dewi.sartika@gmail.com',
    phone: '0813-1122-3344',
    role: 'CITIZEN',
    roleLabel: 'Warga / Nasabah (RT 05 / RW 02)',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
    householdId: 'hh_rt05_01',
  },
  BUSINESS_PARTNER: {
    id: 'u_business',
    name: 'H. Anwar (Rumah Makan Padang Sederhana)',
    email: 'rmpadang.sukamaju@gmail.com',
    phone: '0812-7788-9911',
    role: 'BUSINESS_PARTNER',
    roleLabel: 'Mitra Usaha Restoran',
    avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=120&auto=format&fit=crop&q=80',
    organizationId: 'org_001',
    tpsId: 'tps_001',
    householdId: 'biz_001',
  },
};

// Base coordinates: Sukamaju Cluster center
const BASE_LAT = -6.9175;
const BASE_LNG = 107.6191;

export const INITIAL_HOUSEHOLDS: Household[] = [
  // Warga A (Demo 1)
  {
    id: 'hh_rt05_01',
    code: 'BS-RT05-0183',
    headName: 'Ibu Dewi Sartika',
    phone: '0813-1122-3344',
    membersCount: 4,
    address: 'Jl. Melati No. 14, RT 05 / RW 02',
    village: 'Desa Sukamaju',
    rw: 'RW 02',
    rt: 'RT 05',
    zone: 'Zona Barat',
    lat: BASE_LAT + 0.0018,
    lng: BASE_LNG - 0.0022,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 92,
    tier: 'GOLD',
    active: true,
    bankBalance: 145000,
    greenPoints: 240,
    currentPickupRequestId: 'req_001',
  },
  // Warga B (Demo 2: Nasabah Bank Sampah Anorganik)
  {
    id: 'hh_rt03_02',
    code: 'BS-RT03-0092',
    headName: 'Pak Hendra Gunawan',
    phone: '0812-5566-7788',
    membersCount: 3,
    address: 'Jl. Mawar Indah Blok B2 No. 8, RT 03 / RW 01',
    village: 'Desa Sukamaju',
    rw: 'RW 01',
    rt: 'RT 03',
    zone: 'Zona Utara',
    lat: BASE_LAT + 0.0035,
    lng: BASE_LNG + 0.0015,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 88,
    tier: 'SILVER',
    active: true,
    bankBalance: 78500,
    greenPoints: 185,
    currentPickupRequestId: 'req_002',
  },
  // Warga C (Demo 3: Overdue >48h SLA Critical)
  {
    id: 'hh_rt08_03',
    code: 'BS-RT08-0341',
    headName: 'Bapak Bambang Waluyo',
    phone: '0817-9988-7766',
    membersCount: 5,
    address: 'Gang Kenanga V No. 27, RT 08 / RW 03',
    village: 'Desa Sukamaju',
    rw: 'RW 03',
    rt: 'RT 08',
    zone: 'Zona Timur',
    lat: BASE_LAT - 0.0028,
    lng: BASE_LNG + 0.0032,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 74,
    tier: 'BRONZE',
    active: true,
    bankBalance: 32000,
    greenPoints: 95,
    currentPickupRequestId: 'req_003',
  },
  // Warga D: Overdue >= 72h SLA Breach (Merah)
  {
    id: 'hh_rt09_04',
    code: 'BS-RT09-0412',
    headName: 'Ibu Hj. Aminah',
    phone: '0819-3322-1100',
    membersCount: 6,
    address: 'Jl. Flamboyan Timur No. 44, RT 09 / RW 03',
    village: 'Desa Sukamaju',
    rw: 'RW 03',
    rt: 'RT 09',
    zone: 'Zona Timur',
    lat: BASE_LAT - 0.0042,
    lng: BASE_LNG + 0.0018,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 68,
    tier: 'BRONZE',
    active: true,
    bankBalance: 21000,
    greenPoints: 60,
    currentPickupRequestId: 'req_004',
  },
  // Warga E: Pickup Gagal (Ungu)
  {
    id: 'hh_rt02_05',
    code: 'BS-RT02-0045',
    headName: 'Pak Joko Sukoco',
    phone: '0852-6677-8899',
    membersCount: 2,
    address: 'Jl. Anggrek No. 3, RT 02 / RW 01',
    village: 'Desa Sukamaju',
    rw: 'RW 01',
    rt: 'RT 02',
    zone: 'Zona Utara',
    lat: BASE_LAT + 0.0045,
    lng: BASE_LNG - 0.0012,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 62,
    tier: 'BRONZE',
    active: true,
    bankBalance: 15000,
    greenPoints: 45,
    currentPickupRequestId: 'req_005',
  },
  // Warga F: Sudah Diambil Hari Ini (Hijau)
  {
    id: 'hh_rt05_06',
    code: 'BS-RT05-0189',
    headName: 'Ibu Sri Wahyuni',
    phone: '0813-7766-5544',
    membersCount: 4,
    address: 'Jl. Melati No. 20, RT 05 / RW 02',
    village: 'Desa Sukamaju',
    rw: 'RW 02',
    rt: 'RT 05',
    zone: 'Zona Barat',
    lat: BASE_LAT + 0.0012,
    lng: BASE_LNG - 0.0035,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 95,
    tier: 'CHAMPION',
    active: true,
    bankBalance: 210000,
    greenPoints: 410,
    currentPickupRequestId: 'req_006',
  },
  // Warga G: Overdue 24h Warning (Kuning)
  {
    id: 'hh_rt06_07',
    code: 'BS-RT06-0220',
    headName: 'Bapak Agus Setiawan',
    phone: '0858-1144-7788',
    membersCount: 3,
    address: 'Jl. Cempaka No. 11, RT 06 / RW 02',
    village: 'Desa Sukamaju',
    rw: 'RW 02',
    rt: 'RT 06',
    zone: 'Zona Barat',
    lat: BASE_LAT - 0.0005,
    lng: BASE_LNG - 0.0041,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 81,
    tier: 'SILVER',
    active: true,
    bankBalance: 64000,
    greenPoints: 140,
    currentPickupRequestId: 'req_007',
  },
  // Warga H: Tidak ada request aktif (Abu-abu)
  {
    id: 'hh_rt01_08',
    code: 'BS-RT01-0012',
    headName: 'Bapak Rudi Hermawan',
    phone: '0812-9900-3322',
    membersCount: 4,
    address: 'Jl. Dahlia Utama No. 5, RT 01 / RW 01',
    village: 'Desa Sukamaju',
    rw: 'RW 01',
    rt: 'RT 01',
    zone: 'Zona Utara',
    lat: BASE_LAT + 0.0052,
    lng: BASE_LNG + 0.0008,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 90,
    tier: 'GOLD',
    active: true,
    bankBalance: 120000,
    greenPoints: 310,
  },
  // Mitra Usaha 1 (Restoran Padang)
  {
    id: 'biz_001',
    code: 'BM-RT04-0001',
    headName: 'H. Anwar (Resto Padang Sederhana)',
    phone: '0812-7788-9911',
    membersCount: 12,
    address: 'Jl. Raya Sukamaju No. 88, RT 04 / RW 02',
    village: 'Desa Sukamaju',
    rw: 'RW 02',
    rt: 'RT 04',
    zone: 'Zona Pusat Komersial',
    lat: BASE_LAT + 0.0002,
    lng: BASE_LNG + 0.0004,
    type: 'BUSINESS',
    businessName: 'RM Padang Sederhana',
    subscriptionPlan: 'BUSINESS_MEDIUM',
    wasteScore: 85,
    tier: 'SILVER',
    active: true,
    bankBalance: 520000,
    greenPoints: 650,
    currentPickupRequestId: 'req_biz_01',
  },
  // Mitra Usaha 2 (Minimarket Berkah)
  {
    id: 'biz_002',
    code: 'BM-RT04-0002',
    headName: 'Ibu Veronica (Minimarket Berkah Mart)',
    phone: '0811-9988-2233',
    membersCount: 6,
    address: 'Jl. Raya Sukamaju No. 102, RT 04 / RW 02',
    village: 'Desa Sukamaju',
    rw: 'RW 02',
    rt: 'RT 04',
    zone: 'Zona Pusat Komersial',
    lat: BASE_LAT - 0.0003,
    lng: BASE_LNG + 0.0011,
    type: 'BUSINESS',
    businessName: 'Berkah Mart',
    subscriptionPlan: 'BUSINESS_SMALL',
    wasteScore: 91,
    tier: 'GOLD',
    active: true,
    bankBalance: 340000,
    greenPoints: 480,
  },
];

// Generate additional households to simulate 500 households aggregate
for (let i = 11; i <= 60; i++) {
  const rtNum = ((i % 10) + 1).toString().padStart(2, '0');
  const rwNum = ((i % 3) + 1).toString().padStart(2, '0');
  const latOffset = (Math.sin(i * 1.5) * 0.006);
  const lngOffset = (Math.cos(i * 1.2) * 0.006);

  INITIAL_HOUSEHOLDS.push({
    id: `hh_gen_${i}`,
    code: `BS-RT${rtNum}-${String(i * 14).padStart(4, '0')}`,
    headName: `Keluarga ${['Suryadi', 'Nasution', 'Hidayat', 'Kusuma', 'Pratama', 'Siregar', 'Wibowo', 'Mulyadi'][i % 8]} No.${i}`,
    phone: `0812-4000-${String(1000 + i)}`,
    membersCount: 3 + (i % 4),
    address: `Jl. Perintis Gg. ${((i % 7) + 1)} No. ${i}, RT ${rtNum} / RW ${rwNum}`,
    village: 'Desa Sukamaju',
    rw: `RW ${rwNum}`,
    rt: `RT ${rtNum}`,
    zone: i % 2 === 0 ? 'Zona Timur' : 'Zona Barat',
    lat: BASE_LAT + latOffset,
    lng: BASE_LNG + lngOffset,
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
    wasteScore: 70 + (i % 28),
    tier: (i % 5 === 0 ? 'CHAMPION' : i % 3 === 0 ? 'GOLD' : i % 2 === 0 ? 'SILVER' : 'BRONZE'),
    active: true,
    bankBalance: (i * 3200) + 10000,
    greenPoints: (i * 8) + 20,
  });
}

export const INITIAL_PICKUP_REQUESTS: PickupRequest[] = [
  // Req 1: Baru (<24j) - Warga A (Organik)
  {
    id: 'req_001',
    householdId: 'hh_rt05_01',
    householdCode: 'BS-RT05-0183',
    headName: 'Ibu Dewi Sartika',
    address: 'Jl. Melati No. 14, RT 05 / RW 02',
    rt: 'RT 05',
    rw: 'RW 02',
    lat: BASE_LAT + 0.0018,
    lng: BASE_LNG - 0.0022,
    wasteType: 'ORGANIC',
    bagCount: 2,
    estVolumeLiters: 15,
    notes: 'Di depan pintu pagar hitam, terpilah sisa sayur & kulit buah.',
    status: 'ASSIGNED',
    reportedAt: '2026-11-02T06:30:00Z',
    scheduledDate: '2026-11-02',
    slaDeadline: '2026-11-03T06:30:00Z',
    ageHours: 5.5,
    slaStatus: 'NORMAL',
    assignedCollectorId: 'col_001',
    assignedVehicleId: 'veh_001',
    assignedRouteId: 'route_001',
  },
  // Req 2: Bank Sampah Anorganik (Sabtu Bank Sampah Day) - Warga B
  {
    id: 'req_002',
    householdId: 'hh_rt03_02',
    householdCode: 'BS-RT03-0092',
    headName: 'Pak Hendra Gunawan',
    address: 'Jl. Mawar Indah Blok B2 No. 8, RT 03 / RW 01',
    rt: 'RT 03',
    rw: 'RW 01',
    lat: BASE_LAT + 0.0035,
    lng: BASE_LNG + 0.0015,
    wasteType: 'RECYCLABLE',
    bagCount: 3,
    estVolumeLiters: 40,
    notes: 'Botol plastik PET bening sudah diinjak & kardus diikat rapi.',
    status: 'SCHEDULED',
    reportedAt: '2026-11-02T07:15:00Z',
    scheduledDate: '2026-11-02',
    slaDeadline: '2026-11-03T07:15:00Z',
    ageHours: 4.8,
    slaStatus: 'NORMAL',
    assignedCollectorId: 'col_001',
    assignedVehicleId: 'veh_001',
    assignedRouteId: 'route_001',
  },
  // Req 3: Overdue >48h (Orange / Critical) - Warga C
  {
    id: 'req_003',
    householdId: 'hh_rt08_03',
    householdCode: 'BS-RT08-0341',
    headName: 'Bapak Bambang Waluyo',
    address: 'Gang Kenanga V No. 27, RT 08 / RW 03',
    rt: 'RT 08',
    rw: 'RW 03',
    lat: BASE_LAT - 0.0028,
    lng: BASE_LNG + 0.0032,
    wasteType: 'ORGANIC',
    bagCount: 3,
    estVolumeLiters: 25,
    notes: 'Sudah 2 hari belum diambil, sampah basah mulai berbau!',
    status: 'REPORTED',
    reportedAt: '2026-10-31T09:00:00Z',
    scheduledDate: '2026-10-31',
    slaDeadline: '2026-11-01T09:00:00Z',
    ageHours: 51.0,
    slaStatus: 'CRITICAL',
  },
  // Req 4: Overdue >=72h (Red / SLA Breach) - Warga D
  {
    id: 'req_004',
    householdId: 'hh_rt09_04',
    householdCode: 'BS-RT09-0412',
    headName: 'Ibu Hj. Aminah',
    address: 'Jl. Flamboyan Timur No. 44, RT 09 / RW 03',
    rt: 'RT 09',
    rw: 'RW 03',
    lat: BASE_LAT - 0.0042,
    lng: BASE_LNG + 0.0018,
    wasteType: 'RESIDUE',
    bagCount: 4,
    estVolumeLiters: 35,
    notes: 'Terlambat parah sejak 3 hari lalu, butuh penanganan segera.',
    status: 'REPORTED',
    reportedAt: '2026-10-29T11:00:00Z',
    scheduledDate: '2026-10-29',
    slaDeadline: '2026-10-30T11:00:00Z',
    ageHours: 97.0,
    slaStatus: 'BREACH',
  },
  // Req 5: Pickup Gagal (Purple) - Warga E
  {
    id: 'req_005',
    householdId: 'hh_rt02_05',
    householdCode: 'BS-RT02-0045',
    headName: 'Pak Joko Sukoco',
    address: 'Jl. Anggrek No. 3, RT 02 / RW 01',
    rt: 'RT 02',
    rw: 'RW 01',
    lat: BASE_LAT + 0.0045,
    lng: BASE_LNG - 0.0012,
    wasteType: 'ORGANIC',
    bagCount: 1,
    estVolumeLiters: 10,
    notes: 'Pintu gerbang digembok dan sampah tercampur popok.',
    status: 'FAILED_PICKUP',
    reportedAt: '2026-11-01T08:00:00Z',
    scheduledDate: '2026-11-01',
    slaDeadline: '2026-11-02T08:00:00Z',
    ageHours: 28.0,
    slaStatus: 'FAILED',
    failedReason: 'UNSORTED',
    failedNotes: 'Sampah tercampur pembalut & plastik tebal, gerbang terkunci rapat.',
  },
  // Req 6: Sudah Diambil (Green) - Warga F
  {
    id: 'req_006',
    householdId: 'hh_rt05_06',
    householdCode: 'BS-RT05-0189',
    headName: 'Ibu Sri Wahyuni',
    address: 'Jl. Melati No. 20, RT 05 / RW 02',
    rt: 'RT 05',
    rw: 'RW 02',
    lat: BASE_LAT + 0.0012,
    lng: BASE_LNG - 0.0035,
    wasteType: 'ORGANIC',
    bagCount: 2,
    estVolumeLiters: 18,
    status: 'COLLECTED',
    reportedAt: '2026-11-02T05:30:00Z',
    scheduledDate: '2026-11-02',
    slaDeadline: '2026-11-03T05:30:00Z',
    ageHours: 0,
    slaStatus: 'COLLECTED',
    collectedAt: '2026-11-02T07:45:00Z',
    sortingRating: 'EXCELLENT',
  },
  // Req 7: Warning 24-48h (Yellow) - Warga G
  {
    id: 'req_007',
    householdId: 'hh_rt06_07',
    householdCode: 'BS-RT06-0220',
    headName: 'Bapak Agus Setiawan',
    address: 'Jl. Cempaka No. 11, RT 06 / RW 02',
    rt: 'RT 06',
    rw: 'RW 02',
    lat: BASE_LAT - 0.0005,
    lng: BASE_LNG - 0.0041,
    wasteType: 'ORGANIC',
    bagCount: 2,
    estVolumeLiters: 15,
    status: 'REPORTED',
    reportedAt: '2026-11-01T06:00:00Z',
    scheduledDate: '2026-11-01',
    slaDeadline: '2026-11-02T06:00:00Z',
    ageHours: 30.0,
    slaStatus: 'WARNING',
  },
  // Req 8: Mitra Usaha Restoran RM Padang
  {
    id: 'req_biz_01',
    householdId: 'biz_001',
    householdCode: 'BM-RT04-0001',
    headName: 'H. Anwar (RM Padang Sederhana)',
    address: 'Jl. Raya Sukamaju No. 88, RT 04 / RW 02',
    rt: 'RT 04',
    rw: 'RW 02',
    lat: BASE_LAT + 0.0002,
    lng: BASE_LNG + 0.0004,
    wasteType: 'ORGANIC',
    bagCount: 6,
    estVolumeLiters: 120,
    notes: 'Sisa makanan dapur & tulang ayam bersih untuk maggot.',
    status: 'ASSIGNED',
    reportedAt: '2026-11-02T06:00:00Z',
    scheduledDate: '2026-11-02',
    slaDeadline: '2026-11-03T06:00:00Z',
    ageHours: 6.0,
    slaStatus: 'NORMAL',
    assignedCollectorId: 'col_001',
    assignedVehicleId: 'veh_001',
    assignedRouteId: 'route_001',
  },
];

export const INITIAL_VEHICLES: Vehicle[] = [
  {
    id: 'veh_001',
    tpsId: 'tps_001',
    plateNumber: 'D 3341 SKM',
    name: 'Viar Karya 200 (Armada 01)',
    type: 'Motor Roda Tiga',
    capacityKg: 450,
    currentLoadKg: 210,
    status: 'ON_ROUTE',
    driverName: 'Budi Santoso',
    fuelPercent: 78,
    odometerKm: 14210,
    lat: BASE_LAT + 0.0016,
    lng: BASE_LNG - 0.0019,
  },
  {
    id: 'veh_002',
    tpsId: 'tps_001',
    plateNumber: 'D 3342 SKM',
    name: 'Tossa Pico 150 (Armada 02)',
    type: 'Motor Roda Tiga',
    capacityKg: 400,
    currentLoadKg: 0,
    status: 'AVAILABLE',
    driverName: 'Agus Pratama',
    fuelPercent: 92,
    odometerKm: 9840,
    lat: BASE_LAT - 0.0010,
    lng: BASE_LNG - 0.0010,
  },
  {
    id: 'veh_003',
    tpsId: 'tps_001',
    plateNumber: 'D 8912 SKM',
    name: 'Mitsubishi L300 Pick-up (Armada 03)',
    type: 'Pick-up',
    capacityKg: 1200,
    currentLoadKg: 780,
    status: 'ON_ROUTE',
    driverName: 'Hendra Wijaya',
    fuelPercent: 64,
    odometerKm: 48320,
    lat: BASE_LAT + 0.0022,
    lng: BASE_LNG + 0.0028,
  },
  {
    id: 'veh_004',
    tpsId: 'tps_001',
    plateNumber: 'D 8915 SKM',
    name: 'Isuzu Traga Box (Armada 04 Bank Sampah)',
    type: 'Pick-up',
    capacityKg: 1500,
    currentLoadKg: 350,
    status: 'AVAILABLE',
    driverName: 'Slamet Riyadi',
    fuelPercent: 85,
    odometerKm: 31200,
    lat: BASE_LAT,
    lng: BASE_LNG,
  },
  {
    id: 'veh_005',
    tpsId: 'tps_001',
    plateNumber: 'D 9001 SKM',
    name: 'Dump Truck Hino Dutro 130 HD (Residu TPA)',
    type: 'Dump Truck',
    capacityKg: 4000,
    currentLoadKg: 0,
    status: 'MAINTENANCE',
    fuelPercent: 40,
    odometerKm: 92400,
    lat: BASE_LAT - 0.0015,
    lng: BASE_LNG - 0.0015,
  },
];

export const INITIAL_COLLECTORS: Collector[] = [
  {
    id: 'col_001',
    name: 'Budi Santoso',
    phone: '0857-1122-3344',
    tpsId: 'tps_001',
    vehicleId: 'veh_001',
    rating: 4.9,
    active: true,
    activeRouteId: 'route_001',
    completedTodayCount: 14,
    attendanceStatus: 'ON_DUTY',
  },
  {
    id: 'col_002',
    name: 'Agus Pratama',
    phone: '0857-2233-4455',
    tpsId: 'tps_001',
    vehicleId: 'veh_002',
    rating: 4.8,
    active: true,
    completedTodayCount: 18,
    attendanceStatus: 'PRESENT',
  },
  {
    id: 'col_003',
    name: 'Hendra Wijaya',
    phone: '0857-3344-5566',
    tpsId: 'tps_001',
    vehicleId: 'veh_003',
    rating: 4.7,
    active: true,
    completedTodayCount: 12,
    attendanceStatus: 'ON_DUTY',
  },
  {
    id: 'col_004',
    name: 'Slamet Riyadi',
    phone: '0857-4455-6677',
    tpsId: 'tps_001',
    vehicleId: 'veh_004',
    rating: 4.9,
    active: true,
    completedTodayCount: 8,
    attendanceStatus: 'PRESENT',
  },
  {
    id: 'col_005',
    name: 'Dede Kurniawan',
    phone: '0857-5566-7788',
    tpsId: 'tps_001',
    rating: 4.6,
    active: true,
    completedTodayCount: 15,
    attendanceStatus: 'PRESENT',
  },
  {
    id: 'col_006',
    name: 'Joko Susilo',
    phone: '0857-6677-8899',
    tpsId: 'tps_001',
    rating: 4.8,
    active: true,
    completedTodayCount: 10,
    attendanceStatus: 'PRESENT',
  },
  {
    id: 'col_007',
    name: 'Eko Prasetyo',
    phone: '0857-7788-9900',
    tpsId: 'tps_001',
    rating: 4.7,
    active: true,
    completedTodayCount: 11,
    attendanceStatus: 'PRESENT',
  },
  {
    id: 'col_008',
    name: 'Rudi Hartono',
    phone: '0857-8899-0011',
    tpsId: 'tps_001',
    rating: 4.5,
    active: true,
    completedTodayCount: 0,
    attendanceStatus: 'LEAVE',
  },
];

export const INITIAL_ROUTE: Route = {
  id: 'route_001',
  tpsId: 'tps_001',
  name: 'Rute Pagi Zona Barat (RW 02)',
  zone: 'Zona Barat',
  wasteType: 'ORGANIC',
  collectorId: 'col_001',
  collectorName: 'Budi Santoso',
  vehicleId: 'veh_001',
  vehiclePlate: 'D 3341 SKM',
  status: 'IN_PROGRESS',
  date: '2026-11-02',
  totalStops: 6,
  completedStops: 2,
  estDistanceKm: 4.2,
  stops: [
    {
      id: 'stop_01',
      routeId: 'route_001',
      householdId: 'hh_rt05_06',
      pickupRequestId: 'req_006',
      sequence: 1,
      status: 'COMPLETED',
      householdCode: 'BS-RT05-0189',
      headName: 'Ibu Sri Wahyuni',
      address: 'Jl. Melati No. 20, RT 05 / RW 02',
      wasteType: 'ORGANIC',
      bagCount: 2,
      lat: BASE_LAT + 0.0012,
      lng: BASE_LNG - 0.0035,
      priorityScore: 78,
    },
    {
      id: 'stop_02',
      routeId: 'route_001',
      householdId: 'hh_rt05_01',
      pickupRequestId: 'req_001',
      sequence: 2,
      status: 'ARRIVED',
      householdCode: 'BS-RT05-0183',
      headName: 'Ibu Dewi Sartika',
      address: 'Jl. Melati No. 14, RT 05 / RW 02',
      wasteType: 'ORGANIC',
      bagCount: 2,
      lat: BASE_LAT + 0.0018,
      lng: BASE_LNG - 0.0022,
      notes: 'Pintu pagar hitam, terpilah sisa sayur & kulit buah.',
      priorityScore: 89,
    },
    {
      id: 'stop_03',
      routeId: 'route_001',
      householdId: 'biz_001',
      pickupRequestId: 'req_biz_01',
      sequence: 3,
      status: 'PENDING',
      householdCode: 'BM-RT04-0001',
      headName: 'H. Anwar (RM Padang)',
      address: 'Jl. Raya Sukamaju No. 88, RT 04 / RW 02',
      wasteType: 'ORGANIC',
      bagCount: 6,
      lat: BASE_LAT + 0.0002,
      lng: BASE_LNG + 0.0004,
      priorityScore: 84,
    },
    {
      id: 'stop_04',
      routeId: 'route_001',
      householdId: 'hh_rt06_07',
      pickupRequestId: 'req_007',
      sequence: 4,
      status: 'PENDING',
      householdCode: 'BS-RT06-0220',
      headName: 'Bapak Agus Setiawan',
      address: 'Jl. Cempaka No. 11, RT 06 / RW 02',
      wasteType: 'ORGANIC',
      bagCount: 2,
      lat: BASE_LAT - 0.0005,
      lng: BASE_LNG - 0.0041,
      priorityScore: 82,
    },
    {
      id: 'stop_05',
      routeId: 'route_001',
      householdId: 'hh_rt03_02',
      pickupRequestId: 'req_002',
      sequence: 5,
      status: 'PENDING',
      householdCode: 'BS-RT03-0092',
      headName: 'Pak Hendra Gunawan',
      address: 'Jl. Mawar Indah Blok B2 No. 8, RT 03 / RW 01',
      wasteType: 'RECYCLABLE',
      bagCount: 3,
      lat: BASE_LAT + 0.0035,
      lng: BASE_LNG + 0.0015,
      priorityScore: 72,
    },
  ],
};

export const INITIAL_MATERIALS: WasteMaterial[] = [
  {
    id: 'mat_pet_clean',
    code: 'PL-PET-01',
    name: 'Plastik PET Bening (Botol Air)',
    category: 'PLASTIC',
    unit: 'kg',
    grade: 'A',
    purchasePricePerKg: 3800,
    sellingPricePerKg: 5400,
    effectiveDate: '2026-10-01',
    stockKg: 382,
  },
  {
    id: 'mat_pet_color',
    code: 'PL-PET-02',
    name: 'Plastik PET Warna (Minuman Rasa)',
    category: 'PLASTIC',
    unit: 'kg',
    grade: 'B',
    purchasePricePerKg: 2400,
    sellingPricePerKg: 3800,
    effectiveDate: '2026-10-01',
    stockKg: 195,
  },
  {
    id: 'mat_hdpe',
    code: 'PL-HDPE-01',
    name: 'Plastik HDPE (Botol Shampo / Jerigen)',
    category: 'PLASTIC',
    unit: 'kg',
    grade: 'A',
    purchasePricePerKg: 4200,
    sellingPricePerKg: 6200,
    effectiveDate: '2026-10-01',
    stockKg: 198,
  },
  {
    id: 'mat_cardboard',
    code: 'PP-BOX-01',
    name: 'Kardus Box / Coklat Tebal',
    category: 'PAPER',
    unit: 'kg',
    grade: 'A',
    purchasePricePerKg: 2000,
    sellingPricePerKg: 3100,
    effectiveDate: '2026-10-01',
    stockKg: 725,
  },
  {
    id: 'mat_duplex',
    code: 'PP-DUP-01',
    name: 'Kertas HVS / Arsip Putih',
    category: 'PAPER',
    unit: 'kg',
    grade: 'A',
    purchasePricePerKg: 2500,
    sellingPricePerKg: 3600,
    effectiveDate: '2026-10-01',
    stockKg: 310,
  },
  {
    id: 'mat_alu_cans',
    code: 'MT-ALU-01',
    name: 'Kaleng Minuman Aluminium',
    category: 'METAL',
    unit: 'kg',
    grade: 'Super',
    purchasePricePerKg: 14000,
    sellingPricePerKg: 18500,
    effectiveDate: '2026-10-01',
    stockKg: 52,
  },
  {
    id: 'mat_iron',
    code: 'MT-FE-01',
    name: 'Besi Padu / Logam Campur',
    category: 'METAL',
    unit: 'kg',
    grade: 'B',
    purchasePricePerKg: 4500,
    sellingPricePerKg: 6200,
    effectiveDate: '2026-10-01',
    stockKg: 420,
  },
  {
    id: 'mat_glass_bottle',
    code: 'GL-BOT-01',
    name: 'Botol Kaca Utuh (Kecap/Sirup)',
    category: 'GLASS',
    unit: 'kg',
    grade: 'A',
    purchasePricePerKg: 600,
    sellingPricePerKg: 1100,
    effectiveDate: '2026-10-01',
    stockKg: 640,
  },
];

export const INITIAL_INVENTORY: InventoryItem[] = [
  {
    id: 'inv_01',
    tpsId: 'tps_001',
    materialCode: 'PL-PET-01',
    category: 'PLASTIC',
    name: 'PET Bening Terpilah',
    currentStockKg: 382,
    minThresholdKg: 250,
    locationBin: 'Gudang B - Blok Plastik 01',
    avgPurchasePrice: 3800,
    estSalesPrice: 5400,
  },
  {
    id: 'inv_02',
    tpsId: 'tps_001',
    materialCode: 'PP-BOX-01',
    category: 'PAPER',
    name: 'Kardus Kraft Press',
    currentStockKg: 725,
    minThresholdKg: 500,
    locationBin: 'Gudang B - Blok Kertas 02',
    avgPurchasePrice: 2000,
    estSalesPrice: 3100,
  },
  {
    id: 'inv_03',
    tpsId: 'tps_001',
    materialCode: 'PL-HDPE-01',
    category: 'PLASTIC',
    name: 'HDPE Campur',
    currentStockKg: 198,
    minThresholdKg: 150,
    locationBin: 'Gudang B - Blok Plastik 03',
    avgPurchasePrice: 4200,
    estSalesPrice: 6200,
  },
  {
    id: 'inv_04',
    tpsId: 'tps_001',
    materialCode: 'MT-ALU-01',
    category: 'METAL',
    name: 'Aluminium Kaleng Press',
    currentStockKg: 52,
    minThresholdKg: 50,
    locationBin: 'Gudang B - Lemari Logam 01',
    avgPurchasePrice: 14000,
    estSalesPrice: 18500,
  },
  {
    id: 'inv_05',
    tpsId: 'tps_001',
    materialCode: 'ORG-KOMPOS-01',
    category: 'ORGANIC_PROCESSED',
    name: 'Pupuk Kompos Matang Halus',
    currentStockKg: 1240,
    minThresholdKg: 500,
    locationBin: 'Shed Pengomposan - Rak Curah',
    avgPurchasePrice: 0,
    estSalesPrice: 1500,
  },
  {
    id: 'inv_06',
    tpsId: 'tps_001',
    materialCode: 'ORG-MAGGOT-01',
    category: 'ORGANIC_PROCESSED',
    name: 'Maggot BSF Kering (Protein Pakan)',
    currentStockKg: 80,
    minThresholdKg: 40,
    locationBin: 'Shed Maggot - Container Kering',
    avgPurchasePrice: 0,
    estSalesPrice: 35000,
  },
  {
    id: 'inv_07',
    tpsId: 'tps_001',
    materialCode: 'RES-TPA-01',
    category: 'OTHER',
    name: 'Residu Padat Non-Recycle (Siap Transfer TPA)',
    currentStockKg: 2100,
    minThresholdKg: 1000,
    locationBin: 'Bunker Transfer TPA Depan',
    avgPurchasePrice: 0,
    estSalesPrice: 0,
  },
];

export const INITIAL_PROCESSING_BATCHES: ProcessingBatch[] = [
  {
    id: 'batch_kmp_24',
    code: 'BATCH-KOMPOS-24',
    method: 'COMPOST_AEROBIC',
    inputKg: 1500,
    outputKg: 620,
    residueKg: 180,
    startDate: '2026-10-10',
    estimatedFinishDate: '2026-11-05',
    status: 'IN_PROCESS',
    notes: 'Campuran daun kering + sisa sayur warga RW 02, aerasi putar setiap 5 hari.',
  },
  {
    id: 'batch_mag_12',
    code: 'BATCH-MAGGOT-12',
    method: 'MAGGOT_BSF',
    inputKg: 850,
    outputKg: 170,
    residueKg: 85,
    startDate: '2026-10-22',
    estimatedFinishDate: '2026-11-03',
    status: 'IN_PROCESS',
    notes: 'Biokonversi limbah sisa makanan restoran + ampas tahu, fase prepupa.',
  },
  {
    id: 'batch_bal_08',
    code: 'BATCH-PRESS-08',
    method: 'SHREDDING',
    inputKg: 400,
    outputKg: 382,
    residueKg: 18,
    startDate: '2026-10-28',
    estimatedFinishDate: '2026-10-29',
    status: 'HARVESTED',
    notes: 'Pencacahan dan baling botol PET bening siap kirim off-taker.',
  },
];

export const INITIAL_OFFTAKERS: Offtaker[] = [
  {
    id: 'off_001',
    name: 'PT Daur Lestari Nusantara',
    companyName: 'PT Daur Lestari Nusantara',
    phone: '021-8899-7700',
    materialsAccepted: ['Plastik PET Bening', 'Plastik PET Warna', 'Plastik HDPE'],
    paymentTerm: 'Tempo 7 Hari',
    contractStatus: 'ACTIVE',
  },
  {
    id: 'off_002',
    name: 'Pabrik Kertas Subur Makmur',
    companyName: 'PT Subur Makmur Paperindo',
    phone: '022-7711-2233',
    materialsAccepted: ['Kardus Box', 'Kertas HVS / Arsip'],
    paymentTerm: 'Cash on Delivery (COD)',
    contractStatus: 'ACTIVE',
  },
  {
    id: 'off_003',
    name: 'Pengepul Logam Jaya Abadi',
    companyName: 'CV Logam Jaya Abadi',
    phone: '0811-3322-4455',
    materialsAccepted: ['Kaleng Aluminium', 'Besi Padu'],
    paymentTerm: 'Tunai di Timbangan',
    contractStatus: 'ACTIVE',
  },
];

export const INITIAL_REWARD_CATALOG: RewardCatalogItem[] = [
  {
    id: 'rew_01',
    name: 'Bibit Cabai Rawit Merah Unggul (Polibag)',
    category: 'SEED',
    pointsRequired: 50,
    stock: 45,
    description: 'Bibit cabai rawit siap tanam, tinggi 15cm dengan media tanam organik kompos TPS 3R.',
    imageUrl: 'https://images.unsplash.com/photo-1592841200221-a6898f307baa?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'rew_02',
    name: 'Bibit Tomat Ceri Organik',
    category: 'SEED',
    pointsRequired: 50,
    stock: 30,
    description: 'Bibit tomat ceri manis bernutrisi tinggi, cocok untuk pot pekarangan.',
    imageUrl: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'rew_03',
    name: 'Pupuk Kompos Organik TPS3R (5 kg)',
    category: 'FERTILIZER',
    pointsRequired: 70,
    stock: 80,
    description: 'Kompos matang halus bebas bau hasil olahan limbah sayur dan daun warga Sukamaju.',
    imageUrl: 'https://images.unsplash.com/photo-1585336261026-407b4d47e704?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'rew_04',
    name: 'Paket Benih Sayur Sayuran (Kangkung, Bayam, Sawi)',
    category: 'SEED',
    pointsRequired: 40,
    stock: 60,
    description: '3 bungkus benih hortikultura cepat panen (25-30 hari) untuk ketahanan pangan keluarga.',
    imageUrl: 'https://images.unsplash.com/photo-1523348837708-15d4a09cfac2?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'rew_05',
    name: 'Pupuk Kasgot Maggot BSF Premium (3 kg)',
    category: 'FERTILIZER',
    pointsRequired: 60,
    stock: 25,
    description: 'Bekas maggot BSF kaya unsur hara makro dan mikro, merangsang pembungaan.',
    imageUrl: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=240&auto=format&fit=crop&q=80',
  },
  {
    id: 'rew_06',
    name: 'Starter Kit Kebun Rumah (5 Polibag + Sekop Mini + Kompos)',
    category: 'GARDEN_KIT',
    pointsRequired: 120,
    stock: 18,
    description: 'Paket lengkap berkebun rumahan untuk warga peduli lingkungan.',
    imageUrl: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=240&auto=format&fit=crop&q=80',
  },
];

export const INITIAL_COMPLAINTS: ComplaintTicket[] = [
  {
    id: 'comp_001',
    ticketNo: 'WASTE-20261102-0041',
    householdId: 'hh_rt08_03',
    householdName: 'Bapak Bambang Waluyo',
    householdAddress: 'Gang Kenanga V No. 27, RT 08 / RW 03',
    phone: '0817-9988-7766',
    category: 'MISSED_PICKUP',
    description: 'Sampah belum diambil sudah lewat 48 jam, bau menyengat ke jalan lingkungan.',
    status: 'OPEN',
    priority: 'EMERGENCY',
    createdAt: '2026-11-01T15:20:00Z',
  },
  {
    id: 'comp_002',
    ticketNo: 'WASTE-20261101-0038',
    householdId: 'hh_rt09_04',
    householdName: 'Ibu Hj. Aminah',
    householdAddress: 'Jl. Flamboyan Timur No. 44, RT 09 / RW 03',
    phone: '0819-3322-1100',
    category: 'LATE_PICKUP',
    description: 'Terlambat sejak 3 hari, sistem mendeteksi SLA breach otomatis.',
    status: 'ASSIGNED',
    priority: 'HIGH',
    createdAt: '2026-10-31T10:00:00Z',
    assignedStaff: 'Rahmat Hidayat (Koor Lapangan)',
  },
  {
    id: 'comp_003',
    ticketNo: 'WASTE-20261028-0029',
    householdId: 'hh_rt05_06',
    householdName: 'Ibu Sri Wahyuni',
    householdAddress: 'Jl. Melati No. 20, RT 05 / RW 02',
    phone: '0813-7766-5544',
    category: 'SPILLAGE',
    description: 'Ada sedikit sisa cairan lindi menetes di depan selokan.',
    status: 'RESOLVED',
    priority: 'LOW',
    createdAt: '2026-10-28T09:12:00Z',
    assignedStaff: 'Budi Santoso',
    resolutionNotes: 'Petugas membersihkan ceceran dengan disinfektan saat penjemputan berikutnya.',
    resolvedAt: '2026-10-28T14:30:00Z',
  },
];

export const INITIAL_WEIGHINGS: WeighingRecord[] = [
  {
    id: 'wgh_001',
    tpsId: 'tps_001',
    vehiclePlate: 'D 3341 SKM',
    collectorName: 'Budi Santoso',
    routeZone: 'Zona Barat',
    wasteType: 'ORGANIC',
    grossKg: 580,
    tareKg: 220,
    netKg: 360,
    weighedAt: '2026-11-01T11:45:00Z',
    operatorName: 'Wawan Gunawan',
  },
  {
    id: 'wgh_002',
    tpsId: 'tps_001',
    vehiclePlate: 'D 3342 SKM',
    collectorName: 'Agus Pratama',
    routeZone: 'Zona Utara',
    wasteType: 'ORGANIC',
    grossKg: 520,
    tareKg: 215,
    netKg: 305,
    weighedAt: '2026-11-01T12:10:00Z',
    operatorName: 'Wawan Gunawan',
  },
  {
    id: 'wgh_003',
    tpsId: 'tps_001',
    vehiclePlate: 'D 8912 SKM',
    collectorName: 'Hendra Wijaya',
    routeZone: 'Zona Komersial',
    wasteType: 'RESIDUE',
    grossKg: 1980,
    tareKg: 1200,
    netKg: 780,
    weighedAt: '2026-11-01T14:30:00Z',
    operatorName: 'Wawan Gunawan',
  },
];

export const INITIAL_CASHFLOW: CashflowEntry[] = [
  {
    id: 'cf_01',
    type: 'INCOME',
    category: 'SUBSCRIPTION_IURAN',
    title: 'Penerimaan Iuran Sampah Warga RW 02 (Bulan Oktober)',
    amountRp: 7500000,
    date: '2026-10-25',
    referenceNo: 'INV-RW02-1026',
  },
  {
    id: 'cf_02',
    type: 'INCOME',
    category: 'RECYCLABLE_SALE',
    title: 'Penjualan PET Bening & Kardus ke PT Daur Lestari',
    amountRp: 4320000,
    date: '2026-10-28',
    referenceNo: 'SLS-DLN-0081',
  },
  {
    id: 'cf_03',
    type: 'INCOME',
    category: 'COMPOST_SALE',
    title: 'Penjualan Pupuk Kompos Organik (50 karung ke Kelompok Tani)',
    amountRp: 1250000,
    date: '2026-10-29',
    referenceNo: 'SLS-KMP-0012',
  },
  {
    id: 'cf_04',
    type: 'EXPENSE',
    category: 'SALARY',
    title: 'Gaji Honor 8 Petugas Pengangkut & 2 Operator TPS',
    amountRp: 18500000,
    date: '2026-10-31',
    referenceNo: 'PAY-STAFF-1026',
  },
  {
    id: 'cf_05',
    type: 'EXPENSE',
    category: 'FUEL_MAINTENANCE',
    title: 'BBM Pertalite Armada Motor Roda Tiga & Servis Oli Viar',
    amountRp: 2150000,
    date: '2026-10-30',
    referenceNo: 'EXP-FUEL-1026',
  },
  {
    id: 'cf_06',
    type: 'EXPENSE',
    category: 'ELECTRICITY_UTILITY',
    title: 'Listrik Mesin Pencacah & Air Operasional TPS',
    amountRp: 890000,
    date: '2026-10-28',
    referenceNo: 'EXP-PLN-1026',
  },
];

export const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud_01',
    actorName: 'Bambang Supriyanto, S.T.',
    actorRole: 'TPS_MANAGER',
    action: 'PRICE_UPDATE',
    targetEntity: 'WasteMaterial',
    details: 'Menaikkan harga beli PET Bening dari Rp 3.500 menjadi Rp 3.800/kg sesuai kenaikan harga pabrik.',
    timestamp: '2026-10-01T08:00:00Z',
  },
  {
    id: 'aud_02',
    actorName: 'Rahmat Hidayat',
    actorRole: 'FIELD_COORDINATOR',
    action: 'ROUTE_DISPATCH',
    targetEntity: 'Route',
    details: 'Mengalokasikan Rute Pagi Zona Barat (RW 02) kepada Budi Santoso (Viar D 3341 SKM).',
    timestamp: '2026-11-02T06:00:00Z',
  },
  {
    id: 'aud_03',
    actorName: 'Budi Santoso',
    actorRole: 'COLLECTOR',
    action: 'PICKUP_VERIFICATION',
    targetEntity: 'PickupRequest',
    details: 'Scan QR Code BS-RT05-0189, pemilahan dinilai SANGAT BAIK, kredit 15 Green Point.',
    timestamp: '2026-11-02T07:45:00Z',
  },
];

/** Synthetic, deterministic demo extension. Existing scenario IDs remain stable.
 *  The original balances and inventory are opening snapshots, not historical ledger totals.
 *  New movements below are applied to those opening balances exactly once.
 */
export const INITIAL_MATERIAL_SALES: MaterialSale[] = [];
export const INITIAL_REDEMPTIONS: RewardRedemption[] = [];
export const INITIAL_RESIDUE_TRANSFERS: import('../types/index.ts').ResidueTransfer[] = [];
export const INITIAL_BANK_TRANSACTIONS: WasteBankTransaction[] = [];
export const INITIAL_POINT_TRANSACTIONS: GreenPointTransaction[] = [];
const demoNow = Date.now();
const hoursAgo = (h: number) => new Date(demoNow - h * 3600000).toISOString();
const dateAgo = (h: number) => hoursAgo(h).slice(0, 10);
const shiftLegacy = (value: string) => new Date(Date.parse(value) + demoNow - Date.parse('2026-11-02T12:00:00Z')).toISOString();

// Keep the original guided demo scenarios usable on any calendar date.
for (const p of INITIAL_PICKUP_REQUESTS) {
  p.reportedAt = shiftLegacy(p.reportedAt);
  p.slaDeadline = shiftLegacy(p.slaDeadline);
  p.scheduledDate = shiftLegacy(p.scheduledDate).slice(0, 10);
  if (p.collectedAt) p.collectedAt = shiftLegacy(p.collectedAt);
}
INITIAL_ROUTE.date = dateAgo(0);
INITIAL_ROUTE.totalStops = INITIAL_ROUTE.stops.length;
INITIAL_ROUTE.completedStops = INITIAL_ROUTE.stops.filter(s => s.status === 'COMPLETED').length;
for (const s of INITIAL_ROUTE.stops) {
  const p = INITIAL_PICKUP_REQUESTS.find(p => p.id === s.pickupRequestId);
  if (p && s.status === 'ARRIVED') p.status = 'ARRIVED';
}

const zones = ['Zona Barat', 'Zona Utara', 'Zona Timur', 'Zona Selatan'];
const names = ['Melati', 'Kenanga', 'Anggrek', 'Mawar', 'Cempaka', 'Teratai', 'Flamboyan', 'Dahlia'];
const businesses = ['Warung', 'Kedai', 'Kantin', 'Toko', 'Katering', 'Restoran'];
const types = ['ORGANIC', 'RECYCLABLE', 'RESIDUE', 'B3_SPECIAL'] as const;
const statuses = ['REPORTED', 'SCHEDULED', 'ASSIGNED', 'ON_ROUTE', 'ARRIVED', 'COLLECTED', 'DELIVERED_TO_TPS', 'WEIGHED', 'PROCESSED', 'FAILED_PICKUP', 'CANCELLED', 'RESCHEDULED'] as const;
for (let i = 0; i < 60; i++) {
  const no = String(i + 1).padStart(3, '0');
  const business = i >= 48;
  const rw = String(i % 4 + 1).padStart(2, '0');
  const rt = String(i % 12 + 1).padStart(2, '0');
  const hh: Household = {
    id: 'demo_hh_' + no, code: (business ? 'BM' : 'BS') + '-RT' + rt + '-' + (7000 + i),
    headName: (business ? businesses[i % businesses.length] : 'Keluarga') + ' Demo ' + no,
    phone: '', membersCount: business ? 1 : 2 + i % 5,
    address: 'Alamat simulasi Jl. ' + names[i % names.length] + ' No. ' + (100 + i) + ', RT ' + rt + ' / RW ' + rw,
    village: 'Desa Sukamaju', rt: 'RT ' + rt, rw: 'RW ' + rw, zone: zones[i % 4],
    lat: BASE_LAT + ((i % 10) - 4.5) * 0.00065,
    lng: BASE_LNG + (Math.floor(i / 10) - 2.5) * 0.0011,
    type: business ? 'BUSINESS' : 'HOUSEHOLD',
    ...(business ? { businessName: businesses[i % businesses.length] + ' Demo ' + no } : {}),
    subscriptionPlan: business ? (['BUSINESS_SMALL', 'BUSINESS_MEDIUM', 'BUSINESS_LARGE'] as const)[i % 3] : 'RESIDENTIAL',
    wasteScore: 55 + i % 46, tier: (['BRONZE', 'SILVER', 'GOLD', 'CHAMPION'] as const)[i % 4],
    active: i % 17 !== 0, bankBalance: 0, greenPoints: 0,
  };
  INITIAL_HOUSEHOLDS.push(hh);
  if (!hh.active) continue;
  for (let j = 0; j < 3; j++) {
    const current = j === 2;
    const wasteType = current ? types[i % 4] : j === 0 ? 'ORGANIC' : 'RECYCLABLE';
    const status = current ? statuses[i % statuses.length] : 'PROCESSED';
    const age = current ? [4, 28, 52, 76][Math.floor(i / 12) % 4] : 24 * (12 - j * 7) + i % 12;
    const done = ['COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED'].includes(status);
    const p: PickupRequest = {
      id: 'demo_req_' + no + '_' + j, householdId: hh.id, householdCode: hh.code, headName: hh.headName,
      address: hh.address, rt: hh.rt, rw: hh.rw, lat: hh.lat, lng: hh.lng, wasteType,
      bagCount: 1 + i % 4, estVolumeLiters: 10 + (i % 5) * 10,
      notes: 'Sampel demonstrasi — ' + wasteType, status, reportedAt: hoursAgo(age),
      scheduledDate: dateAgo(age), slaDeadline: hoursAgo(age - (wasteType === 'RECYCLABLE' ? 168 : 24)),
      ageHours: done || status === 'FAILED_PICKUP' ? 0 : age,
      slaStatus: done ? 'COLLECTED' : status === 'FAILED_PICKUP' ? 'FAILED' : status === 'CANCELLED' ? 'NO_REQUEST' : age >= 72 ? 'BREACH' : age >= 48 ? 'CRITICAL' : age >= 24 ? 'WARNING' : 'NORMAL',
      ...(done ? {collectedAt: hoursAgo(Math.max(0, age - 2)), sortingRating: i % 5 === 0 ? 'CONTAMINATED' : 'EXCELLENT'} as const : {}),
      ...(status === 'FAILED_PICKUP' ? {failedReason: 'NOT_PUT_OUT', failedNotes: 'Simulasi sampah belum dikeluarkan'} as const : {}),
    };
    if (['ASSIGNED','ON_ROUTE','ARRIVED','COLLECTED','DELIVERED_TO_TPS','WEIGHED','PROCESSED','FAILED_PICKUP'].includes(status)) {
      p.assignedCollectorId = INITIAL_COLLECTORS[0].id;
      p.assignedVehicleId = INITIAL_VEHICLES[0].id;
    }
    INITIAL_PICKUP_REQUESTS.push(p);
    if (current && !done && status !== 'CANCELLED') hh.currentPickupRequestId = p.id;
    if (done && wasteType === 'ORGANIC') {
      const points = i % 5 === 0 ? 10 : 25;
      hh.greenPoints += points;
      INITIAL_POINT_TRANSACTIONS.push({ id: 'demo_pt_' + p.id, householdId: hh.id, householdCode: hh.code, householdName: hh.headName,
        pointsChange: points, balanceAfter: hh.greenPoints, reason: 'Pemilahan organik (demo)', timestamp: p.collectedAt!, relatedRequestId: p.id });
    }
  }
}
for (const [i, hh] of INITIAL_HOUSEHOLDS.entries()) {
  if (!hh.active) continue;
  for (let j = 0; j < 2; j++) {
    const m = INITIAL_MATERIALS[(i + j) % INITIAL_MATERIALS.length];
    const net = 2 + (i + j) % 8;
    const amount = Math.round(net * m.purchasePricePerKg);
    const tx: WasteBankTransaction = {id: 'demo_wb_' + hh.id + '_' + j, householdId: hh.id, householdCode: hh.code, householdName: hh.headName,
      materialId: m.id, materialName: m.name, grossWeightKg: net + 0.5, deductionKg: 0.5, netWeightKg: net,
      unitPrice: m.purchasePricePerKg, amountRp: amount, type: 'DEPOSIT', timestamp: hoursAgo(24 * (10 - j * 6) + i % 12), operatorName: 'Operator Demo', notes: 'Setoran simulasi'};
    hh.bankBalance += amount; m.stockKg += net;
    const inv = INITIAL_INVENTORY.find(v => v.materialCode === m.code);
    if (inv) inv.currentStockKg += net;
    INITIAL_BANK_TRANSACTIONS.push(tx);
  }
  if (i % 4 === 0 && hh.bankBalance >= 5000) {
    hh.bankBalance -= 5000;
    INITIAL_BANK_TRANSACTIONS.push({id: 'demo_withdraw_' + hh.id, householdId: hh.id, householdCode: hh.code, householdName: hh.headName,
      materialId: 'CASH', materialName: 'Penarikan Saldo Tunai', grossWeightKg: 0, deductionKg: 0, netWeightKg: 0,
      unitPrice: 0, amountRp: -5000, type: 'WITHDRAWAL', timestamp: hoursAgo(36), operatorName: 'Bendahara Demo'});
  }
  if (i < 10) {
    // Legacy households have an opening point balance; add an explicit opening entry.
    INITIAL_POINT_TRANSACTIONS.push({id:'demo_open_points_' + hh.id, householdId:hh.id, householdCode:hh.code, householdName:hh.headName,
      pointsChange:hh.greenPoints, balanceAfter:hh.greenPoints, reason:'Saldo awal simulasi', timestamp:hoursAgo(24 * 30)});
  }
  if (i < 10 && i % 2 === 0) {
    const reward = INITIAL_REWARD_CATALOG[i % INITIAL_REWARD_CATALOG.length];
    if (hh.greenPoints >= reward.pointsRequired && reward.stock > 0) {
      hh.greenPoints -= reward.pointsRequired; reward.stock--;
      const id = 'demo_reward_' + hh.id;
      INITIAL_REDEMPTIONS.push({id, householdId: hh.id, householdName: hh.headName, rewardId: reward.id, rewardName: reward.name,
        pointsSpent: reward.pointsRequired, status: (['PENDING','READY_FOR_PICKUP','COLLECTED'] as const)[(i / 2) % 3], timestamp: hoursAgo(20 + i)});
      INITIAL_POINT_TRANSACTIONS.push({id:'demo_pt_' + id, householdId: hh.id, householdCode: hh.code, householdName:hh.headName,
        pointsChange:-reward.pointsRequired, balanceAfter:hh.greenPoints, reason:'Penukaran ' + reward.name, timestamp:hoursAgo(20+i)});
    }
  }
}
for (let i = 0; i < 12; i++) {
  const m = INITIAL_MATERIALS[i % 5];
  const buyer = INITIAL_OFFTAKERS[i % 5 < 3 ? 0 : 1];
  const weight = 10 + i * 2;
  if (m.stockKg < weight) continue;
  const inv = INITIAL_INVENTORY.find(v => v.materialCode === m.code);
  if (inv && inv.currentStockKg < weight) continue;
  m.stockKg -= weight;
  if (inv) inv.currentStockKg -= weight;
  const total = weight * m.sellingPricePerKg;
  const cogs = weight * (m.purchasePricePerKg + 300);
  const id = 'demo_sale_' + i;
  INITIAL_MATERIAL_SALES.push({id, offtakerId:buyer.id, offtakerName:buyer.companyName, materialId:m.id, materialName:m.name,
    weightKg:weight, salePricePerKg:m.sellingPricePerKg, totalSaleRp:total, cogsRp:cogs, marginRp:total-cogs,
    transactionDate:dateAgo(24*(i+1)), recordedBy:'Operator Demo'});
  INITIAL_CASHFLOW.push({id:'demo_cf_'+id, type:'INCOME', category:'RECYCLABLE_SALE', title:'Penjualan ' + m.name + ' (demo)', amountRp:total,
    date:dateAgo(24*(i+1)), referenceNo:id});
}
for (let i = 0; i < 21; i++) {
  const vehicle = INITIAL_VEHICLES[i % INITIAL_VEHICLES.length];
  const net = 60 + i * 5;
  INITIAL_WEIGHINGS.push({id:'demo_weigh_'+i, tpsId:'tps_001', vehiclePlate:vehicle.plateNumber, collectorName:vehicle.driverName || 'Petugas Demo',
    routeZone:zones[i%4], wasteType:types[i%3], grossKg:220+net, tareKg:220, netKg:net, weighedAt:hoursAgo(24*(i+1)), operatorName:'Operator Demo'});
  if (i % 3 === 2) INITIAL_RESIDUE_TRANSFERS.push({id:'demo_residue_'+i, weightKg:net-10, vehiclePlate:vehicle.plateNumber,
    destinationTpa:'TPA Simulasi', transferredAt:hoursAgo(24*(i+1)-2), operatorName:'Operator Demo'});
}
for(let i=0;i<9;i++){
  const method = (['COMPOST_AEROBIC','MAGGOT_BSF','RESIDUE_BALING'] as const)[i%3];
  const status = (['IN_PROCESS','MATURED','HARVESTED'] as const)[Math.floor(i/3)];
  INITIAL_PROCESSING_BATCHES.push({id:'demo_batch_'+i, code:'DEMO-BATCH-'+i, method, inputKg:100+i*10,
    outputKg:status==='IN_PROCESS'?0:40+i*5, residueKg:status==='IN_PROCESS'?0:10,
    startDate:dateAgo(24*(i+3)), estimatedFinishDate:dateAgo(24*(i-2)), status, notes:'Batch simulasi pengolahan'});
}
for(let i=0;i<12;i++){
  const hh=INITIAL_HOUSEHOLDS[10+i];
  const status=(['OPEN','ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED'] as const)[i%5];
  const closed=status==='RESOLVED'||status==='CLOSED';
  INITIAL_COMPLAINTS.push({id:'demo_complaint_'+i, ticketNo:'DEMO-TKT-'+(100+i), householdId:hh.id, householdName:hh.headName,
    householdAddress:hh.address, phone:hh.phone, category:(['MISSED_PICKUP','LATE_PICKUP','SPILLAGE','STAFF_CONDUCT','ODOR','SYSTEM_AUTO_SLA'] as const)[i%6],
    description:'Keluhan simulasi layanan '+(i+1), status, priority:(['LOW','MEDIUM','HIGH','EMERGENCY'] as const)[i%4],
    createdAt:hoursAgo(48+i), ...(status!=='OPEN'?{assignedStaff:INITIAL_COLLECTORS[0].name}:{}),
    ...(closed?{resolutionNotes:'Penanganan simulasi selesai',resolvedAt:hoursAgo(24+i)}:{})});
  INITIAL_AUDIT_LOGS.push({id:'demo_audit_'+i, actorName:'Petugas Demo', actorRole:'FIELD_COORDINATOR', action:'DEMO_COMPLAINT_'+status,
    targetEntity:'ComplaintTicket', details:'Skenario tiket DEMO-TKT-'+(100+i), timestamp:hoursAgo(24+i)});
}
for(let i=0;i<12;i++){
  INITIAL_CASHFLOW.push({id:'demo_expense_'+i,type:'EXPENSE',category:(['SALARY','FUEL_MAINTENANCE','ELECTRICITY_UTILITY','OPERATIONAL_OTHER'] as const)[i%4],
    title:'Biaya operasional simulasi '+(i+1),amountRp:50000+i*12500,date:dateAgo(24*(i+1))});
}
INITIAL_BANK_TRANSACTIONS.sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
INITIAL_POINT_TRANSACTIONS.sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
