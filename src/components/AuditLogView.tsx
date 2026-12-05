/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { AuditLog } from '../types';
import {
  Box,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Coins,
  Eye,
  FileText,
  History,
  Home,
  Leaf,
  Recycle,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  X,
} from 'lucide-react';

const TRACEABILITY_STEPS = [
  {
    step: 1,
    title: '1. Sumber',
    subtitle: 'QR Code',
    detail: 'Identifikasi rumah tangga/mitra lewat QR unik saat warga melaporkan sampah siap dijemput.',
    icon: Home,
  },
  {
    step: 2,
    title: '2. Penjemputan',
    subtitle: 'GPS',
    detail: 'Verifikasi titik penjemputan berbasis geofence GPS dan penilaian kualitas pilah oleh petugas.',
    icon: Truck,
  },
  {
    step: 3,
    title: '3. Armada',
    subtitle: 'Rute',
    detail: 'Pencatatan plat kendaraan, beban muatan, dan daftar titik stop pada rute harian.',
    icon: Truck,
  },
  {
    step: 4,
    title: '4. Timbang TPS',
    subtitle: 'Netto',
    detail: 'Penimbangan masuk di jembatan timbang TPS 3R dengan kalkulasi otomatis Gross − Tare = Netto.',
    icon: Scale,
  },
  {
    step: 5,
    title: '5. Pemrosesan',
    subtitle: 'Batch',
    detail: 'Pengolahan organik (kompos aerobik, maggot BSF) dan pencacahan anorganik tercatat per batch.',
    icon: Settings,
  },
  {
    step: 6,
    title: '6. Inventori',
    subtitle: 'Stok',
    detail: 'Pembaruan stok gudang material daur ulang & hasil panen organik secara real-time.',
    icon: Box,
  },
  {
    step: 7,
    title: '7. Hilir',
    subtitle: 'Off-taker · TPA',
    detail: 'Penjualan material terpilah ke mitra off-taker dan pelacakan pemindahan residu ke TPA.',
    icon: Leaf,
  },
] as const;

function getFriendlyRole(role: string): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return 'Super Administrator';
    case 'VILLAGE_ADMIN':
      return 'Admin Desa';
    case 'TPS_MANAGER':
      return 'Manager TPS 3R';
    case 'FIELD_COORDINATOR':
      return 'Koor Lapangan';
    case 'COLLECTOR':
      return 'Collector';
    case 'TPS_OPERATOR':
      return 'Operator TPS';
    case 'WASTE_BANK_OPERATOR':
      return 'Kasir Bank Sampah';
    case 'TREASURER':
      return 'Bendahara';
    case 'CITIZEN':
      return 'Warga';
    case 'BUSINESS_PARTNER':
      return 'Mitra Usaha';
    default:
      return role;
  }
}

function getFriendlyActionTitle(action: string): string {
  const a = action.toUpperCase();
  if (a.includes('COMPLETE_PICKUP') || a.includes('COLLECT_PICKUP')) return 'Sampah diambil';
  if (a.includes('FAIL_PICKUP')) return 'Penjemputan gagal dicatat';
  if (a.includes('CREATE_PICKUP') || a.includes('REPORT_PICKUP')) return 'Penjemputan dicatat';
  if (a.includes('UPDATE_PICKUP')) return 'Permintaan jemput diperbarui';
  if (a.includes('CANCEL_PICKUP') || a.includes('DELETE_PICKUP')) return 'Permintaan jemput dibatalkan';
  if (a.includes('WEIGH')) return 'Penimbangan TPS';
  if (a.includes('BATCH') && a.includes('HARVEST')) return 'Panen batch pengolahan';
  if (a.includes('BATCH')) return 'Batch pengolahan diperbarui';
  if (a.includes('RESIDUE')) return 'Transfer residu ke TPA';
  if (a.includes('VOID')) return 'Transaksi dibatalkan (Void)';
  if (a.includes('DEPOSIT') || a.includes('WITHDRAW') || a.includes('BANK')) return 'Saldo bank sampah';
  if (a.includes('SALE') || a.includes('OFFTAKER')) return 'Penjualan off-taker';
  if (a.includes('CASHFLOW') || a.includes('SUBSCRIPTION') || a.includes('IURAN')) return 'Mutasi keuangan & iuran';
  if (a.includes('COMPLAINT') || a.includes('TICKET')) return 'Tindak lanjut pengaduan';
  if (a.includes('VEHICLE') || a.includes('COLLECTOR')) return 'Data armada & petugas';
  if (a.includes('HOUSEHOLD')) return 'Data warga & mitra';
  if (a.includes('MATERIAL')) return 'Katalog harga material';
  if (a.includes('REWARD')) return 'Penukaran reward hijau';
  if (a.includes('CONFIG') || a.includes('SYSTEM') || a.includes('RESET')) return 'Pengaturan diperbarui';
  return action
    .toLowerCase()
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function getAuditVisualTheme(log: AuditLog): {
  circleBg: string;
  roleBadge: string;
  actionBadge: string;
  icon: React.ReactNode;
} {
  const act = `${log.action} ${log.targetEntity}`.toUpperCase();

  if (act.includes('WEIGH') || act.includes('BATCH') || act.includes('RESIDUE') || act.includes('TPS')) {
    return {
      circleBg: 'bg-[#2563EB] text-white',
      roleBadge: 'bg-[#DBEAFE] text-[#1D4ED8]',
      actionBadge: 'bg-[#DBEAFE] text-[#1D4ED8]',
      icon: <Scale className="w-4.5 h-4.5" />,
    };
  }

  if (
    act.includes('BANK') ||
    act.includes('DEPOSIT') ||
    act.includes('WITHDRAW') ||
    act.includes('SALE') ||
    act.includes('CASHFLOW') ||
    act.includes('SUBSCRIPTION') ||
    act.includes('OFFTAKER') ||
    act.includes('MATERIAL')
  ) {
    return {
      circleBg: 'bg-[#059669] text-white',
      roleBadge: 'bg-[#CCFBF1] text-[#0F766E]',
      actionBadge: 'bg-[#CCFBF1] text-[#0F766E]',
      icon: <Coins className="w-4.5 h-4.5" />,
    };
  }

  if (
    act.includes('PICKUP') ||
    act.includes('COLLECT') ||
    act.includes('ROUTE') ||
    act.includes('VEHICLE')
  ) {
    return {
      circleBg: 'bg-[#16A34A] text-white',
      roleBadge: 'bg-[#D8F8E7] text-[#046E42]',
      actionBadge: 'bg-[#D8F8E7] text-[#046E42]',
      icon: <Truck className="w-4.5 h-4.5" />,
    };
  }

  return {
    circleBg: 'bg-[#6D28D9] text-white',
    roleBadge: 'bg-[#EDE9FE] text-[#5B21B6]',
    actionBadge: 'bg-[#EDE9FE] text-[#5B21B6]',
    icon: <ShieldCheck className="w-4.5 h-4.5" />,
  };
}

function formatDateGroup(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Tanggal Lainnya';
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTimeHm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');
}

export const AuditLogView: React.FC = () => {
  const { auditLogs } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [showFilters, setShowFilters] = useState(true);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(() => auditLogs[0]?.id || null);
  const [visibleCount, setVisibleCount] = useState(8);
  const [detailLog, setDetailLog] = useState<AuditLog | null>(null);

  const uniqueRoles = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.actorRole))).sort(),
    [auditLogs]
  );
  const uniqueActions = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))).sort(),
    [auditLogs]
  );
  const uniqueEntities = useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.targetEntity))).sort(),
    [auditLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (roleFilter !== 'ALL' && log.actorRole !== roleFilter) return false;
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (entityFilter !== 'ALL' && log.targetEntity !== entityFilter) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        getFriendlyRole(log.actorRole).toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        getFriendlyActionTitle(log.action).toLowerCase().includes(q) ||
        log.targetEntity.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, searchQuery, roleFilter, actionFilter, entityFilter]);

  const visibleLogs = useMemo(() => filteredLogs.slice(0, visibleCount), [filteredLogs, visibleCount]);

  // Group visible logs by date label while preserving chronological order
  const groupedLogs = useMemo(() => {
    const groups: { dateLabel: string; items: AuditLog[] }[] = [];
    visibleLogs.forEach((log) => {
      const label = formatDateGroup(log.timestamp);
      const last = groups[groups.length - 1];
      if (last && last.dateLabel === label) {
        last.items.push(log);
      } else {
        groups.push({ dateLabel: label, items: [log] });
      }
    });
    return groups;
  }, [visibleLogs]);

  const hasActiveFilter =
    searchQuery.trim() !== '' || roleFilter !== 'ALL' || actionFilter !== 'ALL' || entityFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setRoleFilter('ALL');
    setActionFilter('ALL');
    setEntityFilter('ALL');
  };

  const selectedTraceStep = activeStep ? TRACEABILITY_STEPS.find((s) => s.step === activeStep) : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Header */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#DDF7E9] text-[#046E42] flex items-center justify-center shrink-0 mt-0.5">
          <History className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-2xl font-extrabold text-[#0E1E19] tracking-tight leading-tight">
            Jejak Audit Sistem
          </h1>
          <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">
            Ketertelusuran aliran sampah &amp; aktivitas sistem
          </p>
        </div>
      </div>

      {/* Dark Emerald 7-Step Traceability Pipeline Hero */}
      <div className="bg-gradient-to-br from-[#064B32] via-[#042E28] to-[#081C26] text-white rounded-3xl p-4 sm:p-5 shadow-[0_8px_24px_rgba(4,40,32,0.2)]">
        <div className="flex items-center gap-3 pb-4">
          <div className="w-10 h-10 rounded-xl bg-[#047A4B]/60 text-[#3EE88A] flex items-center justify-center shrink-0">
            <Recycle className="w-6 h-6" />
          </div>
          <div className="border-l border-white/15 pl-3 min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight leading-snug">
              Ketertelusuran Sampah
            </h2>
            <p className="text-xs text-[#A8D8C4]">Dari rumah hingga produk akhir</p>
          </div>
        </div>

        {/* Mobile / Tablet: 4-step top row + 3-step bottom row; Desktop lg+: single 7-step row */}
        <div className="lg:hidden space-y-4">
          {/* Top Row (Steps 1–4) */}
          <div className="relative grid grid-cols-4 gap-1.5 text-center">
            <div className="absolute top-5 left-[12%] right-[12%] h-[2px] bg-[#3EE88A]/45" aria-hidden="true" />
            {TRACEABILITY_STEPS.slice(0, 4).map((s) => {
              const Icon = s.icon;
              const isSelected = activeStep === s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setActiveStep(isSelected ? null : s.step)}
                  className="relative z-10 flex flex-col items-center cursor-pointer group"
                >
                  <div
                    className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition ${
                      isSelected
                        ? 'bg-[#10B968] border-[#A7F3D0] text-white scale-105'
                        : 'bg-[#083B2C] border-[#3EE88A] text-[#E6FFF2] group-hover:bg-[#0D563F]'
                    }`}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <span className="text-[11px] font-bold text-white mt-1.5 leading-tight">{s.title}</span>
                  <span className="text-[10px] text-[#A8D8C4] leading-tight mt-0.5">{s.subtitle}</span>
                </button>
              );
            })}
          </div>

          {/* Bottom Row (Steps 5–7) */}
          <div className="relative grid grid-cols-3 gap-2 text-center max-w-[86%] mx-auto">
            <div className="absolute top-5 left-[16%] right-[16%] h-[2px] bg-[#3EE88A]/45" aria-hidden="true" />
            {TRACEABILITY_STEPS.slice(4, 7).map((s) => {
              const Icon = s.icon;
              const isSelected = activeStep === s.step;
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setActiveStep(isSelected ? null : s.step)}
                  className="relative z-10 flex flex-col items-center cursor-pointer group"
                >
                  <div
                    className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition ${
                      isSelected
                        ? 'bg-[#10B968] border-[#A7F3D0] text-white scale-105'
                        : 'bg-[#083B2C] border-[#3EE88A] text-[#E6FFF2] group-hover:bg-[#0D563F]'
                    }`}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <span className="text-[11px] font-bold text-white mt-1.5 leading-tight">{s.title}</span>
                  <span className="text-[10px] text-[#A8D8C4] leading-tight mt-0.5">{s.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Desktop (lg+): Single 7-step connected pipeline */}
        <div className="hidden lg:grid relative grid-cols-7 gap-2 text-center pt-1">
          <div className="absolute top-6 left-[7%] right-[7%] h-[2px] bg-[#3EE88A]/45" aria-hidden="true" />
          {TRACEABILITY_STEPS.map((s) => {
            const Icon = s.icon;
            const isSelected = activeStep === s.step;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => setActiveStep(isSelected ? null : s.step)}
                className="relative z-10 flex flex-col items-center cursor-pointer group"
              >
                <div
                  className={`w-11 h-11 rounded-full border-2 flex items-center justify-center transition ${
                    isSelected
                      ? 'bg-[#10B968] border-[#A7F3D0] text-white scale-105'
                      : 'bg-[#083B2C] border-[#3EE88A] text-[#E6FFF2] group-hover:bg-[#0D563F]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-white mt-2 leading-tight">{s.title}</span>
                <span className="text-[11px] text-[#A8D8C4] leading-tight mt-0.5">{s.subtitle}</span>
              </button>
            );
          })}
        </div>

        {/* Optional Interactive Step Detail Caption */}
        {selectedTraceStep && (
          <div className="mt-4 pt-3 border-t border-white/12 flex items-start justify-between gap-3 text-xs text-[#D6F5E5] animate-fadeIn">
            <div>
              <strong className="text-white">{selectedTraceStep.title}:</strong> {selectedTraceStep.detail}
            </div>
            <button
              type="button"
              onClick={() => setActiveStep(null)}
              className="text-white/70 hover:text-white p-0.5 cursor-pointer shrink-0"
              aria-label="Tutup keterangan tahap"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Catatan Aktivitas Header & Controls */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#DDF7E9] text-[#046E42] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight leading-snug">
                Catatan Aktivitas
              </h2>
              <p className="text-xs text-[#647B72] tabular-nums">
                {filteredLogs.length} dari {auditLogs.length} catatan audit
              </p>
            </div>
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-1.5 rounded-xl bg-[#ECFBF3] hover:bg-[#D8F5E5] text-[#046E42] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Search + Filter Toggle Button */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#6A8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari pelaku, aksi, detail..."
              className="w-full h-9 sm:h-10 bg-white border border-[#D4E1DC] focus:border-[#029459] focus:ring-2 focus:ring-[#029459]/15 rounded-xl pl-9 pr-8 text-xs sm:text-sm text-[#0E1E19] placeholder:text-[#7D9289] outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian audit"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D9289] hover:text-[#0E1E19] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            aria-label="Tampilkan atau sembunyikan filter audit"
            className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
              showFilters
                ? 'bg-[#E6FAF0] border-[#029459] text-[#046E42]'
                : 'bg-white border-[#D4E1DC] text-[#455C53] hover:bg-[#F4F8F6]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Filter Dropdowns */}
        {showFilters && (
          <div className="grid grid-cols-3 gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter peran"
              className="min-h-[38px] bg-white border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-2.5 text-xs font-semibold text-[#1E352D] outline-none cursor-pointer truncate"
            >
              <option value="ALL">Semua Peran</option>
              {uniqueRoles.map((r) => (
                <option key={r} value={r}>
                  {getFriendlyRole(r)}
                </option>
              ))}
            </select>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              aria-label="Filter aksi"
              className="min-h-[38px] bg-white border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-2.5 text-xs font-semibold text-[#1E352D] outline-none cursor-pointer truncate"
            >
              <option value="ALL">Semua Aksi</option>
              {uniqueActions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              aria-label="Filter entitas"
              className="min-h-[38px] bg-white border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-2.5 text-xs font-semibold text-[#1E352D] outline-none cursor-pointer truncate"
            >
              <option value="ALL">Semua Entitas</option>
              {uniqueEntities.map((ent) => (
                <option key={ent} value={ent}>
                  {ent}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Date-Grouped Audit Timeline */}
      {filteredLogs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2EBE7] p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#ECFBF3] text-[#029459] flex items-center justify-center mx-auto mb-3">
            <History className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-[#0E1E19]">Tidak ada catatan audit</p>
          <p className="text-xs text-[#647B72] mt-1">
            Tidak ditemukan aktivitas yang cocok dengan filter atau kata kunci saat ini.
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 px-4 py-2 rounded-xl bg-[#ECFBF3] text-[#046E42] text-xs font-bold cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedLogs.map((group) => (
            <div key={group.dateLabel} className="space-y-3">
              {/* Date Group Header Pill */}
              <div className="inline-flex items-center gap-1.5 bg-[#D8F5E5] text-[#064E31] px-3 py-1.5 rounded-xl text-xs font-extrabold tabular-nums">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>{group.dateLabel}</span>
              </div>

              {/* Timeline Stack */}
              <div className="relative space-y-2.5">
                {/* Continuous vertical spine */}
                <div
                  className="absolute left-[19px] top-4 bottom-4 w-[2px] bg-[#DCE7E1]"
                  aria-hidden="true"
                />

                {group.items.map((log) => {
                  const theme = getAuditVisualTheme(log);
                  const isExpanded = expandedLogId === log.id;
                  const roleLabel = getFriendlyRole(log.actorRole);

                  return (
                    <div key={log.id} className="relative flex items-start gap-3">
                      {/* Left Circular Category Node */}
                      <div
                        className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-1 shadow-xs ring-4 ring-[#F3F8F6] ${theme.circleBg}`}
                      >
                        {theme.icon}
                      </div>

                      {/* Right Audit Card */}
                      <div className="flex-1 min-w-0 bg-white rounded-2xl border border-[#E2EBE7] hover:border-[#C2DAD0] shadow-[0_2px_8px_rgba(10,36,24,0.03)] transition p-3.5">
                        <button
                          type="button"
                          onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                          className="w-full text-left cursor-pointer"
                        >
                          {/* Top Row: Time · Role | Action Tag + Chevron */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                              <span className="text-xs font-bold text-[#546B62] tabular-nums">
                                {formatTimeHm(log.timestamp)}
                              </span>
                              <span className="text-[#CBD8D2]" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${theme.roleBadge}`}
                              >
                                {roleLabel}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`font-mono text-[10px] sm:text-[11px] font-extrabold px-2 py-0.5 rounded-md max-w-[130px] sm:max-w-none truncate ${theme.actionBadge}`}
                              >
                                {log.action}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-[#5D736A]" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-[#5D736A]" />
                              )}
                            </div>
                          </div>

                          {/* Title & Actor */}
                          <div className="mt-1">
                            <h3 className="text-[15px] font-extrabold text-[#0E1E19] leading-snug">
                              {getFriendlyActionTitle(log.action)}
                            </h3>
                            <p className="text-xs font-semibold text-[#334B43] mt-0.5 break-words sm:truncate">
                              {log.actorName} · <span className="font-normal text-[#647B72]">{roleLabel}</span>
                            </p>
                          </div>

                          {/* Target & Detail */}
                          <div className="mt-2 space-y-1 text-xs text-[#455C53]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Box className="w-3.5 h-3.5 text-[#70867D] shrink-0" />
                              <span className="truncate">
                                <strong className="text-[#1E352D]">Target:</strong>{' '}
                                <span className="font-mono text-[11px]">{log.targetEntity}</span>
                              </span>
                            </div>
                            <div className="flex items-start gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-[#70867D] shrink-0 mt-0.5" />
                              <span className={isExpanded ? 'leading-relaxed' : 'line-clamp-2 leading-relaxed'}>
                                <strong className="text-[#1E352D]">Detail:</strong> {log.details}
                              </span>
                            </div>
                          </div>
                        </button>

                        {/* Expanded Inspect Action Strip */}
                        {isExpanded && (
                          <div className="mt-2.5 pt-1">
                            <button
                              type="button"
                              onClick={() => setDetailLog(log)}
                              className="w-full min-h-[36px] rounded-xl bg-[#E3F7EC] hover:bg-[#D1F2E0] text-[#046E42] px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Lihat detail</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Load More Pagination */}
          {filteredLogs.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 10)}
              className="w-full min-h-[44px] rounded-2xl bg-[#E5F7ED] hover:bg-[#D4F2E2] border border-[#C6EAD7] text-[#046E42] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
              <span>Muat lebih banyak ({filteredLogs.length - visibleCount} lagi)</span>
            </button>
          )}
        </div>
      )}

      {/* ======================== AUDIT LOG DETAIL MODAL ======================== */}
      {detailLog && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
          onClick={() => setDetailLog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-[#DCE8E2] max-h-[88vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF3F0]">
              <div>
                <span className="font-mono text-[11px] font-extrabold text-[#029459] block">
                  {detailLog.action}
                </span>
                <h3 className="text-base font-extrabold text-[#0E1E19] mt-0.5">
                  {getFriendlyActionTitle(detailLog.action)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailLog(null)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E5EFEA]">
                  <span className="text-[11px] text-[#647B72] block">Waktu Pencatatan</span>
                  <strong className="text-[#0E1E19] mt-0.5 block tabular-nums">
                    {new Date(detailLog.timestamp).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E5EFEA]">
                  <span className="text-[11px] text-[#647B72] block">ID Log</span>
                  <strong className="font-mono text-[#0E1E19] mt-0.5 block truncate">{detailLog.id}</strong>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E5EFEA] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#647B72]">Pelaku (Who)</span>
                  <strong className="text-[#0E1E19]">{detailLog.actorName}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#647B72]">Peran</span>
                  <strong className="text-[#046E42]">{getFriendlyRole(detailLog.actorRole)}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#647B72]">Target Entitas</span>
                  <strong className="font-mono text-[#0E1E19]">{detailLog.targetEntity}</strong>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#ECFBF3] border border-[#C6EAD7] text-[#064E31]">
                <span className="text-[11px] font-bold block mb-1">Detail Perubahan</span>
                <p className="leading-relaxed">{detailLog.details}</p>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailLog(null)}
                className="px-4 py-2.5 rounded-xl bg-[#0E1E19] text-white text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
