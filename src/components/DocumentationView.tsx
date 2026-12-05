/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  ClipboardList,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FlaskConical,
  Handshake,
  Home,
  Landmark,
  Laptop,
  Layers,
  Leaf,
  MapPin,
  Network,
  Route as RouteIcon,
  Scale,
  Settings,
  ShieldCheck,
  Truck,
  User,
  Users,
  Wifi,
  Workflow,
  X,
} from 'lucide-react';

type DocTab = 'ARCH' | 'DB' | 'RBAC' | 'WORKFLOW' | 'API' | 'TEST';

const DOC_TABS: { key: DocTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'ARCH', label: 'Arsitektur', icon: Layers },
  { key: 'DB', label: 'Database & ERD', icon: Database },
  { key: 'RBAC', label: 'RBAC · 10 Peran', icon: ShieldCheck },
  { key: 'WORKFLOW', label: 'Alur Proses', icon: Workflow },
  { key: 'API', label: 'Kontrak API', icon: Code2 },
  { key: 'TEST', label: 'Pengujian TDD', icon: FlaskConical },
];

const BUSINESS_DOMAINS = [
  { label: 'Identity & Household', icon: Users },
  { label: 'Pickup & SLA', icon: Truck },
  { label: 'VRP & Rute', icon: MapPin },
  { label: 'TPS 3R & Timbang', icon: Scale },
  { label: 'Bank Sampah & Ledger', icon: Landmark },
  { label: 'Green Point Loyalty', icon: Leaf },
  { label: 'Off-taker & Inventori', icon: Box },
  { label: 'Laporan Keuangan', icon: BarChart3 },
];

const ERD_RELATIONS = [
  {
    from: 'Household',
    fromIcon: Users,
    fromTint: 'bg-[#0D4A36] text-[#6EE7B7]',
    to: 'PickupRequest',
    rel: 'requests',
    toIcon: ClipboardList,
    toTint: 'bg-[#1D3557] text-[#93C5FD]',
  },
  {
    from: 'Vehicle',
    fromIcon: Truck,
    fromTint: 'bg-[#1E293B] text-[#E2E8F0]',
    to: 'Route',
    rel: 'assigned_to',
    toIcon: RouteIcon,
    toTint: 'bg-[#173042] text-[#7DD3FC]',
  },
  {
    from: 'Collector',
    fromIcon: User,
    fromTint: 'bg-[#3B3314] text-[#FDE047]',
    to: 'Route',
    rel: 'drives',
    toIcon: RouteIcon,
    toTint: 'bg-[#173042] text-[#7DD3FC]',
  },
  {
    from: 'Route',
    fromIcon: RouteIcon,
    fromTint: 'bg-[#173042] text-[#7DD3FC]',
    to: 'TpsDelivery',
    rel: 'delivers',
    toIcon: Box,
    toTint: 'bg-[#1E293B] text-[#CBD5E1]',
  },
  {
    from: 'TpsDelivery',
    fromIcon: Box,
    fromTint: 'bg-[#1E293B] text-[#CBD5E1]',
    to: 'WeighingRecord',
    rel: 'measures',
    toIcon: Scale,
    toTint: 'bg-[#133A4A] text-[#67E8F9]',
  },
  {
    from: 'WeighingRecord',
    fromIcon: Scale,
    fromTint: 'bg-[#133A4A] text-[#67E8F9]',
    to: 'ProcessingBatch',
    rel: 'feeds',
    toIcon: Settings,
    toTint: 'bg-[#2B244D] text-[#C4B5FD]',
  },
  {
    from: 'ProcessingBatch',
    fromIcon: Settings,
    fromTint: 'bg-[#2B244D] text-[#C4B5FD]',
    to: 'InventoryItem',
    rel: 'stores',
    toIcon: Box,
    toTint: 'bg-[#0F4236] text-[#6EE7B7]',
  },
  {
    from: 'InventoryItem',
    fromIcon: Box,
    fromTint: 'bg-[#0F4236] text-[#6EE7B7]',
    to: 'MaterialSale',
    rel: 'sells_to_offtaker',
    toIcon: Handshake,
    toTint: 'bg-[#1E3A5F] text-[#93C5FD]',
  },
];

const FULL_ENTITY_GROUPS = [
  {
    group: 'Wilayah & Identitas (7)',
    entities: ['Organization', 'TpsFacility', 'Village', 'RW', 'RT', 'UserAccount', 'Household'],
  },
  {
    group: 'Penjemputan, Armada & SLA (8)',
    entities: ['PickupRequest', 'PickupPhotoEvidence', 'Route', 'RouteStop', 'Vehicle', 'Collector', 'GpsPing', 'SlaEscalation'],
  },
  {
    group: 'Operasional TPS 3R & Residu (6)',
    entities: ['TpsDelivery', 'WeighingRecord', 'ProcessingBatch', 'BatchHarvestLog', 'ResidueTransfer', 'InventoryItem'],
  },
  {
    group: 'Bank Sampah & Loyalty (7)',
    entities: ['WasteMaterial', 'MaterialPriceHistory', 'WasteBankTransaction', 'Offtaker', 'MaterialSale', 'GreenPointTransaction', 'RewardRedemption'],
  },
  {
    group: 'Keuangan, Pengaduan & Audit (8)',
    entities: ['CashflowEntry', 'SubscriptionInvoice', 'ComplaintTicket', 'ComplaintAssignment', 'AuditLog', 'OutboxEvent', 'PushSubscription', 'IdempotencyKey'],
  },
];

const RBAC_ROLES = [
  { role: 'Super Admin', code: 'SUPER_ADMIN', scope: 'Seluruh Modul & Tenant', access: 'Kontrol penuh lintas modul, void transaksi, audit & konfigurasi.' },
  { role: 'Admin Desa', code: 'VILLAGE_ADMIN', scope: 'Transparansi & Pengawasan', access: 'Monitoring peta, analitik, pengaduan SLA & audit keuangan desa.' },
  { role: 'Manager TPS 3R', code: 'TPS_MANAGER', scope: 'Operasional Penuh', access: 'Command Center, rute, TPS 3R, bank sampah, keuangan & persetujuan.' },
  { role: 'Koordinator Lapangan', code: 'FIELD_COORDINATOR', scope: 'Armada, Rute & SLA', access: 'Penugasan petugas, re-assign rute, armada & tindak lanjut keluhan.' },
  { role: 'Petugas Pengangkut', code: 'COLLECTOR', scope: 'Mobile Lapangan', access: 'Daftar stop harian, navigasi rute, scan QR & validasi pilah.' },
  { role: 'Operator TPS 3R', code: 'TPS_OPERATOR', scope: 'Timbang & Pengolahan', access: 'Jembatan timbang armada, batch kompos/maggot & transfer residu.' },
  { role: 'Operator Bank Sampah', code: 'WASTE_BANK_OPERATOR', scope: 'Kasir & Off-taker', access: 'Timbang setor nasabah, katalog harga material & penjualan off-taker.' },
  { role: 'Bendahara', code: 'TREASURER', scope: 'Keuangan & Iuran', access: 'Buku kas masuk/keluar, pelunasan iuran warga & paket langganan.' },
  { role: 'Warga RT', code: 'CITIZEN', scope: 'Portal Warga Mandiri', access: 'Lapor sampah siap diambil, QR rumah, saldo bank sampah & reward.' },
  { role: 'Mitra Usaha B2B', code: 'BUSINESS_PARTNER', scope: 'Portal Mitra Usaha', access: 'Permintaan pickup rutin/komersial, riwayat poin & status iuran.' },
];

const LIFECYCLE_STATES = [
  'REPORTED',
  'SCHEDULED',
  'ASSIGNED',
  'ON_ROUTE',
  'ARRIVED',
  'COLLECTED',
  'DELIVERED_TO_TPS',
  'WEIGHED',
  'PROCESSED',
];

const API_ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/v1/pickups/request',
    desc: 'Lapor "Sampah Siap Diambil" dari Portal Warga',
    role: 'CITIZEN / MANAGER',
    sample: '{ "householdId": "hh_rt05_01", "wasteType": "ORGANIC", "bagCount": 2, "estVolumeLiters": 15 }',
  },
  {
    method: 'POST',
    path: '/api/v1/pickups/:id/verify',
    desc: 'Scan QR rumah, geofence GPS & validasi kualitas sortir',
    role: 'COLLECTOR',
    sample: '{ "qrCode": "BS-RT05-0183", "sortingRating": "EXCELLENT", "idempotencyKey": "pk_001" }',
  },
  {
    method: 'POST',
    path: '/api/v1/waste-bank/transactions',
    desc: 'Setor timbangan anorganik & kredit saldo nasabah',
    role: 'WASTE_BANK_OPERATOR',
    sample: '{ "householdId": "hh_rt03_02", "materialId": "mat_pet", "grossKg": 5.2, "rafaksiKg": 0.2 }',
  },
  {
    method: 'POST',
    path: '/api/v1/tps/weighing',
    desc: 'Pencatatan jembatan timbang armada (Gross − Tare = Netto)',
    role: 'TPS_OPERATOR',
    sample: '{ "vehicleId": "veh_001", "grossKg": 560, "tareKg": 210, "wasteType": "ORGANIC" }',
  },
  {
    method: 'POST',
    path: '/api/v1/offtakers/sales',
    desc: 'Penjualan stok material daur ulang ke mitra off-taker',
    role: 'WASTE_BANK_OPERATOR',
    sample: '{ "offtakerId": "off_01", "materialId": "mat_pet", "weightKg": 120, "pricePerKg": 5500 }',
  },
];

const TDD_SCENARIOS = [
  {
    code: 'Skenario A',
    title: 'Penjemputan Organik & Green Points',
    flow: 'Warga A lapor organik → Marker Biru → Collector Scan QR → Sortir Sangat Baik → +25 Green Points → Marker Hijau.',
    badge: 'E2E Teruji',
  },
  {
    code: 'Skenario B',
    title: 'Setoran Bank Sampah hingga Off-taker',
    flow: 'Warga B setor PET & Kardus → Gross − Rafaksi = Netto → Saldo nasabah bertambah → Stok gudang naik → Jual ke Off-taker.',
    badge: 'E2E Teruji',
  },
  {
    code: 'Skenario C',
    title: 'Pickup Gagal & Auto-Eskalasi SLA',
    flow: 'Pickup gagal / Overdue >48 jam → Marker Oranye/Merah → Auto-tiket pengaduan → Supervisor assign petugas pengganti.',
    badge: 'E2E Teruji',
  },
  {
    code: 'Skenario D',
    title: 'Penyelesaian Tiket & Jejak Audit',
    flow: 'Koordinator mengisi catatan penyelesaian → Tiket RESOLVED → Seluruh mutasi & rollback tercatat permanen di Audit Log.',
    badge: 'E2E Teruji',
  },
];

const MERMAID_ERD_SNIPPET = `Household ||--o{ PickupRequest : requests
Vehicle ||--o{ Route : assigned_to
Collector ||--o{ Route : drives
Route ||--o{ TpsDelivery : delivers
TpsDelivery ||--o{ WeighingRecord : measures
WeighingRecord ||--o{ ProcessingBatch : feeds
ProcessingBatch ||--o{ InventoryItem : stores
InventoryItem ||--o{ MaterialSale : sells_to_offtaker`;

export const DocumentationView: React.FC = () => {
  const [activeDoc, setActiveDoc] = useState<DocTab>('ARCH');
  const [schemaModalOpen, setSchemaModalOpen] = useState(false);
  const [copiedErd, setCopiedErd] = useState(false);
  const [expandedApiIdx, setExpandedApiIdx] = useState<number | null>(0);

  const handleCopyErd = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(MERMAID_ERD_SNIPPET).catch(() => {});
    }
    setCopiedErd(true);
    setTimeout(() => setCopiedErd(false), 2000);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <BookOpen className="w-6 h-6 text-[#029459] shrink-0 mt-1" />
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-2xl font-extrabold text-[#0E1E19] tracking-tight leading-tight">
              Dokumentasi Sistem
            </h1>
            <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">Arsitektur &amp; referensi teknis</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#DCE8E2] text-[11px] font-bold text-[#1E352D] whitespace-nowrap">
            <Database className="w-3.5 h-3.5 text-[#029459]" />
            <span>35+ entitas</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#DCE8E2] text-[11px] font-bold text-[#1E352D] whitespace-nowrap">
            <Users className="w-3.5 h-3.5 text-[#029459]" />
            <span>10 peran</span>
          </span>
        </div>
      </div>

      {/* 3x2 (mobile) / 6x1 (desktop) Icon Navigation Tile Grid */}
      <div className="grid grid-cols-3 lg:grid-cols-6 gap-2">
        {DOC_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeDoc === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveDoc(tab.key)}
              className={`min-h-[56px] sm:min-h-[68px] rounded-2xl border p-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition cursor-pointer ${
                isActive
                  ? 'bg-[#D7F9E8] border-[#10B968] text-[#064E31] shadow-[0_2px_8px_rgba(16,185,104,0.16)]'
                  : 'bg-white border-[#E2EBE7] text-[#1E352D] hover:border-[#BFD7CC] hover:bg-[#FAFDFB]'
              }`}
            >
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#029459]' : 'text-[#047857]'}`} />
              <span className="text-[11px] sm:text-xs font-extrabold leading-tight whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Content Surface */}
      <div className="bg-white rounded-3xl border border-[#E2EBE7] p-4 sm:p-6 shadow-[0_2px_10px_rgba(10,36,24,0.03)]">
        {/* ======================== TAB 1: ARSITEKTUR ======================== */}
        {activeDoc === 'ARCH' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0E1E19] tracking-tight">
                Arsitektur Clean Domain
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#D8F8E7] text-[#046E42] text-[11px] font-bold whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Multi-tenant ready</span>
              </span>
            </div>

            {/* Dark Stacked Architecture Diagram */}
            <div className="bg-gradient-to-b from-[#072627] via-[#061C24] to-[#081523] rounded-2xl p-3.5 sm:p-5 space-y-1.5">
              {[
                {
                  title: 'Frontend',
                  subtitle: 'PWA · Mobile · Desktop',
                  icon: Laptop,
                  iconBox: 'bg-[#0C5138] text-[#6EE7B7]',
                },
                {
                  title: 'Access Guard',
                  subtitle: 'RBAC · Tenant Isolation',
                  icon: ShieldCheck,
                  iconBox: 'bg-[#123A52] text-[#7DD3FC]',
                },
                {
                  title: 'Clean Domain Services',
                  subtitle: 'Logika bisnis',
                  icon: Layers,
                  iconBox: 'bg-[#423815] text-[#FDE047]',
                },
                {
                  title: 'Data Store',
                  subtitle: 'Idempotency',
                  icon: Database,
                  iconBox: 'bg-[#2E2552] text-[#C4B5FD]',
                },
              ].map((layer, idx, arr) => {
                const Icon = layer.icon;
                return (
                  <React.Fragment key={layer.title}>
                    <div className="rounded-xl bg-white/[0.06] border border-white/15 px-3.5 py-3 flex items-center gap-3.5">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${layer.iconBox}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="border-l border-white/15 pl-3.5 min-w-0">
                        <div className="text-sm sm:text-base font-extrabold text-white leading-snug">
                          {layer.title}
                        </div>
                        <div className="text-xs text-[#B7D6CB] mt-0.5">{layer.subtitle}</div>
                      </div>
                    </div>
                    {idx < arr.length - 1 && (
                      <div className="flex justify-center py-0.5">
                        <ArrowDown className="w-4 h-4 text-[#4ADE80]" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Domain Bisnis Grid */}
            <div className="space-y-2.5">
              <h3 className="text-[16px] font-extrabold text-[#0E1E19] tracking-tight">Domain Bisnis</h3>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {BUSINESS_DOMAINS.map((domain) => {
                  const Icon = domain.icon;
                  return (
                    <div
                      key={domain.label}
                      className="rounded-xl bg-[#FAFDFB] border border-[#E5EFEA] p-2.5 flex items-center gap-2.5"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-[#0E1E19] leading-tight">{domain.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Key Architectural Capabilities */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-[#FAFDFB] border border-[#E5EFEA] p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="border-l border-[#E5EFEA] pl-3 min-w-0">
                  <strong className="text-sm font-extrabold text-[#0E1E19] block">Multi-Tenant</strong>
                  <p className="text-xs text-[#546B62] mt-0.5">
                    Isolasi <code className="font-mono text-[#046E42]">tenant_id</code> dan{' '}
                    <code className="font-mono text-[#046E42]">organization_id</code>.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAFDFB] border border-[#E5EFEA] p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
                  <Wifi className="w-5 h-5" />
                </div>
                <div className="border-l border-[#E5EFEA] pl-3 min-w-0">
                  <strong className="text-sm font-extrabold text-[#0E1E19] block">Offline-First Collector</strong>
                  <p className="text-xs text-[#546B62] mt-0.5">
                    Validasi QR, simpan offline, sinkron saat online.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ======================== TAB 2: DATABASE & ERD ======================== */}
        {activeDoc === 'DB' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0E1E19] tracking-tight">
                Skema Database &amp; ERD
              </h2>
              <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">Relasi data inti &amp; hierarki wilayah</p>
            </div>

            {/* Hierarki Wilayah Flow */}
            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-[#0E1E19]">Hierarki Wilayah</h3>
              <div className="flex items-center gap-1.5 overflow-x-auto custom-scroll pb-1">
                {[
                  { label: 'Organization', icon: Network },
                  { label: 'Village', icon: MapPin },
                  { label: 'RW', icon: Users },
                  { label: 'RT', icon: Home },
                  { label: 'Household', icon: Users },
                ].map((node, idx, arr) => {
                  const Icon = node.icon;
                  return (
                    <React.Fragment key={node.label}>
                      <div className="min-w-[68px] flex-1 rounded-xl bg-[#E9FBF1] border border-[#C6EED8] px-2.5 py-2 flex flex-col items-center justify-center gap-1 shrink-0">
                        <Icon className="w-4 h-4 text-[#029459]" />
                        <span className="text-[11px] font-bold text-[#0E1E19] whitespace-nowrap">{node.label}</span>
                      </div>
                      {idx < arr.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-[#546B62] shrink-0" />}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Relasi Operasional Dark Blueprint */}
            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-[#0E1E19]">Relasi Operasional</h3>
              <div className="bg-gradient-to-b from-[#081D26] to-[#091522] rounded-2xl p-3 sm:p-4 space-y-2 overflow-x-auto custom-scroll">
                <div className="min-w-[320px] space-y-2">
                  {ERD_RELATIONS.map((r) => {
                    const FromIcon = r.fromIcon;
                    const ToIcon = r.toIcon;
                    return (
                      <div
                        key={`${r.from}-${r.to}-${r.rel}`}
                        className="rounded-xl bg-white/[0.05] border border-white/12 px-2.5 sm:px-3 py-2 grid grid-cols-[1fr_auto_1.25fr] items-center gap-2 text-xs text-white"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${r.fromTint}`}
                          >
                            <FromIcon className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-bold truncate">{r.from}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-[#D8F8E7] text-[#046E42] text-[10px] font-black tabular-nums">
                            1 : N
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-white/75" />
                        </div>

                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${r.toTint}`}
                          >
                            <ToIcon className="w-3.5 h-3.5" />
                          </span>
                          <div className="truncate">
                            <strong className="font-bold text-white">{r.to}</strong>{' '}
                            <span className="text-[11px] text-[#9BB4C0]">({r.rel})</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <p className="text-xs text-[#546B62]">1 : N = satu ke banyak</p>
            </div>

            {/* Referential Integrity Strip */}
            <div className="rounded-2xl bg-[#E7F9EF] border border-[#C6EED8] p-3.5 flex items-center gap-3">
              <Database className="w-5 h-5 text-[#029459] shrink-0" />
              <div className="border-l border-[#9FE2BE] pl-3">
                <strong className="text-sm font-extrabold text-[#064E31] block">Referential Integrity</strong>
                <p className="text-xs text-[#285B45] mt-0.5">
                  Relasi wilayah, penjemputan, TPS, inventori &amp; penjualan.
                </p>
              </div>
            </div>

            {/* Full Schema CTA */}
            <button
              type="button"
              onClick={() => setSchemaModalOpen(true)}
              className="w-full min-h-[46px] rounded-xl bg-[#055B34] hover:bg-[#044728] active:scale-[0.99] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Lihat skema lengkap</span>
            </button>
          </div>
        )}

        {/* ======================== TAB 3: RBAC 10 PERAN ======================== */}
        {activeDoc === 'RBAC' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0E1E19] tracking-tight">
                  Matriks RBAC 10 Peran
                </h2>
                <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">
                  Pemisahan hak akses berbasis peran dan isolasi data rumah tangga
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#D8F8E7] text-[#046E42] text-[11px] font-bold">
                10 Role Aktif
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {RBAC_ROLES.map((item) => (
                <div
                  key={item.code}
                  className="rounded-2xl bg-[#FAFDFB] border border-[#E5EFEA] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm font-extrabold text-[#0E1E19]">{item.role}</strong>
                    <span className="font-mono text-[10px] font-bold bg-[#E6FAF0] text-[#046E42] px-2 py-0.5 rounded-md">
                      {item.code}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#029459]">{item.scope}</div>
                  <p className="text-xs text-[#546B62] leading-relaxed">{item.access}</p>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-[#E7F9EF] border border-[#C6EED8] p-3.5 space-y-1.5 text-xs text-[#1E4B38]">
              <strong className="text-sm font-extrabold text-[#064E31] block">Prinsip Hak Akses</strong>
              <p>• Petugas pengangkut hanya melihat rute harian, daftar stop rumah, navigasi, dan scanner QR.</p>
              <p>• Warga hanya mengakses profil rumah tangga sendiri, tombol request, dompet, dan penukaran poin.</p>
              <p>• Operator Bank Sampah &amp; Bendahara berwenang atas transaksi kas, iuran, dan katalog harga.</p>
              <p>• Manager &amp; Koordinator Lapangan memiliki kontrol penuh Command Center dan re-assign rute.</p>
            </div>
          </div>
        )}

        {/* ======================== TAB 4: ALUR PROSES ======================== */}
        {activeDoc === 'WORKFLOW' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0E1E19] tracking-tight">
                Lifecycle &amp; Formula Green Point
              </h2>
              <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">
                Siklus penjemputan end-to-end dan mekanisme insentif pemilahan warga
              </p>
            </div>

            {/* Dark Lifecycle Pipeline */}
            <div className="bg-gradient-to-b from-[#072627] to-[#081523] rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-[#6EE7B7]">Siklus Status Penjemputan (9 Tahap)</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {LIFECYCLE_STATES.map((state, idx) => (
                  <React.Fragment key={state}>
                    <span className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] border border-white/15 font-mono text-[11px] font-bold text-white">
                      {idx + 1}. {state}
                    </span>
                    {idx < LIFECYCLE_STATES.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Green Point Formula Card */}
            <div className="rounded-2xl bg-[#E7F9EF] border border-[#C6EED8] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Leaf className="w-5 h-5 text-[#029459]" />
                <h3 className="text-sm font-extrabold text-[#064E31]">Formula Green Point Organik</h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-white rounded-xl p-2.5 border border-[#C6EED8]">
                  <span className="text-[11px] text-[#546B62] block">Dasar</span>
                  <strong className="text-sm font-black text-[#046E42]">+10 poin</strong>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-[#C6EED8]">
                  <span className="text-[11px] text-[#546B62] block">Konsistensi Rutin</span>
                  <strong className="text-sm font-black text-[#046E42]">+5 poin</strong>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-[#C6EED8]">
                  <span className="text-[11px] text-[#546B62] block">Kualitas Pilah</span>
                  <strong className="text-sm font-black text-[#046E42]">+5 s/d +10</strong>
                </div>
                <div className="bg-white rounded-xl p-2.5 border border-[#FECDD3]">
                  <span className="text-[11px] text-[#9F1239] block">Penalti Kontaminasi</span>
                  <strong className="text-sm font-black text-[#BE123C]">−5 s/d −15</strong>
                </div>
              </div>

              <p className="text-xs text-[#1E4B38] leading-relaxed">
                Green Points terpisah dari Saldo Rupiah Bank Sampah untuk menjaga insentif edukasi keberlanjutan
                penukaran bibit, kompos, dan produk ramah lingkungan.
              </p>
            </div>
          </div>
        )}

        {/* ======================== TAB 5: KONTRAK API ======================== */}
        {activeDoc === 'API' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0E1E19] tracking-tight">
                Kontrak API REST / RPC
              </h2>
              <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">
                Endpoint mutasi utama dengan validasi idempotency key dan guard RBAC
              </p>
            </div>

            <div className="space-y-2.5">
              {API_ENDPOINTS.map((ep, idx) => {
                const isOpen = expandedApiIdx === idx;
                return (
                  <div
                    key={ep.path}
                    className="rounded-2xl bg-[#FAFDFB] border border-[#E5EFEA] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedApiIdx(isOpen ? null : idx)}
                      className="w-full p-3.5 text-left flex items-start justify-between gap-2 cursor-pointer hover:bg-[#F2F9F5] transition"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#029459] text-white font-mono text-[10px] font-extrabold">
                            {ep.method}
                          </span>
                          <code className="font-mono text-xs font-bold text-[#0E1E19] break-all">{ep.path}</code>
                        </div>
                        <p className="text-xs text-[#546B62]">{ep.desc}</p>
                      </div>
                      <span className="text-[10px] font-bold bg-[#E6FAF0] text-[#046E42] px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                        {ep.role}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-3.5">
                        <div className="rounded-xl bg-[#081C26] text-[#86EFAC] p-3 font-mono text-[11px] overflow-x-auto">
                          {ep.sample}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ======================== TAB 6: PENGUJIAN TDD ======================== */}
        {activeDoc === 'TEST' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0E1E19] tracking-tight">
                  Skenario Pengujian TDD
                </h2>
                <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">
                  Verifikasi unit, integrasi repositori, integritas negatif &amp; E2E
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D8F8E7] text-[#046E42] text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>59+ Test Cases</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {TDD_SCENARIOS.map((sc) => (
                <div
                  key={sc.code}
                  className="rounded-2xl bg-[#FAFDFB] border border-[#E5EFEA] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#029459]">{sc.code}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D8F8E7] text-[#046E42]">
                      {sc.badge}
                    </span>
                  </div>
                  <strong className="text-sm font-extrabold text-[#0E1E19] block">{sc.title}</strong>
                  <p className="text-xs text-[#546B62] leading-relaxed">{sc.flow}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ======================== FULL SCHEMA MODAL ======================== */}
      {schemaModalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
          onClick={() => setSchemaModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-[#DCE8E2] max-h-[88vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF3F0]">
              <div>
                <h3 className="text-base font-extrabold text-[#0E1E19]">Skema Lengkap (36 Entitas)</h3>
                <p className="text-xs text-[#647B72] mt-0.5">
                  Daftar entitas inti beserta definisi relasi Mermaid ERD.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSchemaModalOpen(false)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {FULL_ENTITY_GROUPS.map((g) => (
                <div key={g.group} className="rounded-2xl bg-[#F7FBFA] border border-[#E4EFEA] p-3">
                  <div className="text-xs font-extrabold text-[#046E42] mb-2">{g.group}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.entities.map((ent) => (
                      <span
                        key={ent}
                        className="px-2 py-0.5 rounded-md bg-white border border-[#DCE8E2] font-mono text-[11px] font-semibold text-[#1E352D]"
                      >
                        {ent}
                      </span>
                    ))}
                  </div>
                </div>
              ))}

              <div className="rounded-2xl bg-[#081C26] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#6EE7B7]">Sintaks Relasi ERD</span>
                  <button
                    type="button"
                    onClick={handleCopyErd}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {copiedErd ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedErd ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
                <pre className="font-mono text-[11px] text-[#DCE9F0] overflow-x-auto whitespace-pre leading-relaxed">
                  {MERMAID_ERD_SNIPPET}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
