/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ComplaintTicket } from '../types';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart2,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  Filter,
  Info,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';

type StatusFilter = 'ALL' | 'OPEN' | 'ASSIGNED' | 'RESOLVED';
type PriorityFilter = 'ALL' | 'EMERGENCY' | 'HIGH' | 'MEDIUM' | 'LOW';

function getCategoryLabel(category: ComplaintTicket['category']): string {
  switch (category) {
    case 'MISSED_PICKUP':
      return 'Sampah belum diambil';
    case 'LATE_PICKUP':
      return 'Terlambat dijemput';
    case 'SPILLAGE':
      return 'Ceceran sampah';
    case 'STAFF_CONDUCT':
      return 'Etika petugas';
    case 'ODOR':
      return 'Bau tidak sedap';
    case 'SYSTEM_AUTO_SLA':
      return 'Auto-Eskalasi SLA';
  }
}

function getPriorityMeta(priority: ComplaintTicket['priority']): {
  label: string;
  badgeClass: string;
  icon: React.ReactNode;
} {
  switch (priority) {
    case 'EMERGENCY':
      return {
        label: 'Darurat',
        badgeClass: 'bg-[#FFE4E6] text-[#BE123C]',
        icon: <Zap className="w-3 h-3 fill-current shrink-0" />,
      };
    case 'HIGH':
      return {
        label: 'Tinggi',
        badgeClass: 'bg-[#FEF3C7] text-[#B45309]',
        icon: <BarChart2 className="w-3 h-3 shrink-0" />,
      };
    case 'MEDIUM':
      return {
        label: 'Sedang',
        badgeClass: 'bg-[#E0F2FE] text-[#0369A1]',
        icon: <AlertCircle className="w-3 h-3 shrink-0" />,
      };
    case 'LOW':
      return {
        label: 'Normal',
        badgeClass: 'bg-[#F1F5F3] text-[#475569]',
        icon: <Clock className="w-3 h-3 shrink-0" />,
      };
  }
}

function getStatusMeta(status: ComplaintTicket['status']): {
  label: string;
  badgeClass: string;
  ticketColor: string;
  actionLabel: string;
  group: Exclude<StatusFilter, 'ALL'>;
} {
  if (status === 'RESOLVED' || status === 'CLOSED') {
    return {
      label: 'Selesai',
      badgeClass: 'bg-[#D8F8E7] text-[#046E42]',
      ticketColor: 'text-[#047857]',
      actionLabel: 'Lihat solusi',
      group: 'RESOLVED',
    };
  }
  if (status === 'ASSIGNED' || status === 'IN_PROGRESS') {
    return {
      label: 'Ditugaskan',
      badgeClass: 'bg-[#DBEAFE] text-[#1D4ED8]',
      ticketColor: 'text-[#D9531E]',
      actionLabel: 'Detail & Solusi',
      group: 'ASSIGNED',
    };
  }
  return {
    label: 'Terbuka',
    badgeClass: 'bg-[#FFE4E6] text-[#BE123C]',
    ticketColor: 'text-[#DC2626]',
    actionLabel: 'Tindak lanjuti',
    group: 'OPEN',
  };
}

function formatShortStaffName(staff?: string): string {
  if (!staff) return 'Belum ada petugas';
  return staff.replace(/\s*\([^)]*\)\s*/g, '').trim() || staff;
}

function formatTicketDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export const ComplaintsView: React.FC = () => {
  const { currentUser, complaints, resolveComplaint, assignComplaint, collectors } = useApp();

  const canResolveComplaint = ['FIELD_COORDINATOR', 'TPS_MANAGER', 'SUPER_ADMIN', 'VILLAGE_ADMIN'].includes(
    currentUser.role
  );
  const isCitizen = currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER';

  const [filterStatus, setFilterStatus] = useState<StatusFilter>('ALL');
  const [filterPriority, setFilterPriority] = useState<PriorityFilter>('ALL');
  const [showPriorityFilter, setShowPriorityFilter] = useState(false);
  const [showSlaInfo, setShowSlaInfo] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedTicket, setSelectedTicket] = useState<ComplaintTicket | null>(null);
  const [resolutionText, setResolutionText] = useState('');
  const [assignedStaff, setAssignedStaff] = useState('Rahmat Hidayat (Koor Lapangan)');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const openTicketModal = (ticket: ComplaintTicket) => {
    setSelectedTicket(ticket);
    setAssignedStaff(
      ticket.assignedStaff ||
        (collectors[0] ? `${collectors[0].name} (Collector)` : 'Rahmat Hidayat (Koor Lapangan)')
    );
    setResolutionText(ticket.resolutionNotes || '');
  };

  // Summary counts
  const counts = useMemo(() => {
    let open = 0;
    let assigned = 0;
    let resolved = 0;
    complaints.forEach((c) => {
      const grp = getStatusMeta(c.status).group;
      if (grp === 'OPEN') open += 1;
      else if (grp === 'ASSIGNED') assigned += 1;
      else resolved += 1;
    });
    return { open, assigned, resolved, total: complaints.length };
  }, [complaints]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((t) => {
      if (filterStatus !== 'ALL' && getStatusMeta(t.status).group !== filterStatus) return false;
      if (filterPriority !== 'ALL' && t.priority !== filterPriority) return false;
      if (!q) return true;
      return (
        t.ticketNo.toLowerCase().includes(q) ||
        t.householdName.toLowerCase().includes(q) ||
        t.householdAddress.toLowerCase().includes(q) ||
        getCategoryLabel(t.category).toLowerCase().includes(q) ||
        (t.assignedStaff || '').toLowerCase().includes(q)
      );
    });
  }, [complaints, filterStatus, filterPriority, searchQuery]);

  const handleAssignSubmit = () => {
    if (!selectedTicket || !canResolveComplaint) return;
    assignComplaint(selectedTicket.id, assignedStaff);
    setSelectedTicket({ ...selectedTicket, status: 'ASSIGNED', assignedStaff });
    setToastMsg(`Tiket ${selectedTicket.ticketNo} ditugaskan kepada ${formatShortStaffName(assignedStaff)}.`);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleResolveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !canResolveComplaint) return;

    resolveComplaint(selectedTicket.id, resolutionText, assignedStaff);
    setToastMsg(`Tiket ${selectedTicket.ticketNo} diselesaikan oleh ${formatShortStaffName(assignedStaff)}.`);
    setSelectedTicket(null);
    setResolutionText('');
    setTimeout(() => setToastMsg(null), 4000);
  };

  const roleBadgeLabel = canResolveComplaint ? 'Mode Admin' : isCitizen ? 'Mode Warga' : 'Mode Pantau';

  return (
    <div className="space-y-4 pb-6">
      {/* Toast Feedback */}
      {toastMsg && (
        <div className="bg-[#029459] text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#A7F3D0] shrink-0" />
            <span className="truncate">{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Compact Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShieldAlert className="w-6 h-6 text-[#DC2626] shrink-0" />
          <h1 className="text-[20px] sm:text-2xl font-extrabold text-[#0E1E19] tracking-tight truncate">
            Pengaduan &amp; SLA
          </h1>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 whitespace-nowrap ${
            canResolveComplaint ? 'bg-[#D8F8E7] text-[#046E42]' : 'bg-[#E9F0ED] text-[#455C53]'
          }`}
          title={currentUser.roleLabel}
        >
          {canResolveComplaint ? (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Eye className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{roleBadgeLabel}</span>
        </span>
      </div>

      {/* 3-Column Interactive Ticket Status Summary */}
      <div className="bg-white rounded-2xl border border-[#E2EBE7] p-2.5 sm:p-3 shadow-[0_2px_10px_rgba(10,36,24,0.03)] grid grid-cols-3 divide-x divide-[#E8F0EC]">
        <button
          type="button"
          onClick={() => setFilterStatus((prev) => (prev === 'OPEN' ? 'ALL' : 'OPEN'))}
          className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
            filterStatus === 'OPEN' ? 'bg-[#FFF1F2] ring-1 ring-[#E11D48]/35' : 'hover:bg-[#FAFDFB]'
          }`}
        >
          <div className="w-9 h-9 rounded-xl bg-[#FFE9EC] text-[#E11D48] flex items-center justify-center shrink-0">
            <FileText className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">{counts.open}</div>
            <div className="text-[11px] font-medium text-[#546B62] truncate">Terbuka</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus((prev) => (prev === 'ASSIGNED' ? 'ALL' : 'ASSIGNED'))}
          className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
            filterStatus === 'ASSIGNED' ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]/35' : 'hover:bg-[#FAFDFB]'
          }`}
        >
          <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
            <User className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">{counts.assigned}</div>
            <div className="text-[11px] font-medium text-[#546B62] truncate">Ditugaskan</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterStatus((prev) => (prev === 'RESOLVED' ? 'ALL' : 'RESOLVED'))}
          className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
            filterStatus === 'RESOLVED' ? 'bg-[#ECFBF3] ring-1 ring-[#029459]/35' : 'hover:bg-[#FAFDFB]'
          }`}
        >
          <div className="w-9 h-9 rounded-xl bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
            <Check className="w-4.5 h-4.5 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">{counts.resolved}</div>
            <div className="text-[11px] font-medium text-[#546B62] truncate">Selesai</div>
          </div>
        </button>
      </div>

      {/* Auto-Eskalasi SLA Threshold Card */}
      <div className="bg-white rounded-2xl border border-[#E2EBE7] p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(10,36,24,0.03)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Clock className="w-5 h-5 text-[#029459] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-[15px] font-extrabold text-[#0E1E19] leading-snug">Auto-Eskalasi SLA</h2>
              <p className="text-xs text-[#647B72]">Batas keterlambatan penjemputan</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSlaInfo((prev) => !prev)}
            aria-label="Informasi Auto-Eskalasi SLA"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 ${
              showSlaInfo ? 'bg-[#E6FAF0] text-[#046E42]' : 'text-[#647B72] hover:bg-[#F2F7F5] hover:text-[#0E1E19]'
            }`}
          >
            <Info className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="rounded-xl bg-[#FEF9E7] border border-[#FDE68A]/70 px-2 sm:px-3 py-2 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#9A5B13] tabular-nums">
            <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
            <span className="truncate">24 jam · Waspada</span>
          </div>
          <div className="rounded-xl bg-[#FFF2E5] border border-[#FDBA74]/70 px-2 sm:px-3 py-2 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#C2410C] tabular-nums">
            <AlertCircle className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
            <span className="truncate">48 jam · Kritis</span>
          </div>
          <div className="rounded-xl bg-[#FFE9EC] border border-[#FECDD3] px-2 sm:px-3 py-2 flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#BE123C] tabular-nums">
            <BellRing className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
            <span className="truncate">72 jam · Breach</span>
          </div>
        </div>

        {showSlaInfo && (
          <div className="mt-3 pt-2.5 border-t border-[#EDF3F0] text-xs text-[#546B62] leading-relaxed">
            Penjemputan yang belum terverifikasi lebih dari 24 jam ditandai Waspada, 48 jam masuk prioritas Kritis, dan
            melewati 72 jam otomatis memicu eskalasi Breach kepada Koordinator Lapangan &amp; Pengelola TPS 3R.
            {isCitizen && (
              <span className="block mt-1 font-semibold text-[#046E42]">
                Untuk membuat pengaduan baru, gunakan tombol &ldquo;Laporkan Kendala&rdquo; di halaman Warga.
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tiket Pengaduan Header + Search + Status Filter */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#029459]" />
            <h2 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight tabular-nums">
              Tiket Pengaduan ({filteredTickets.length})
            </h2>
          </div>

          {(filterPriority !== 'ALL' || filterStatus !== 'ALL' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setFilterStatus('ALL');
                setFilterPriority('ALL');
                setSearchQuery('');
              }}
              className="text-xs font-semibold text-[#029459] hover:underline cursor-pointer"
            >
              Reset filter
            </button>
          )}
        </div>

        {/* Search & Filter Button */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#6A8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau nomor tiket"
              className="w-full h-9 sm:h-10 bg-white border border-[#D4E1DC] focus:border-[#029459] focus:ring-2 focus:ring-[#029459]/15 rounded-xl pl-9 pr-8 text-xs sm:text-sm text-[#0E1E19] placeholder:text-[#7D9289] outline-none transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian tiket"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D9289] hover:text-[#0E1E19] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowPriorityFilter((prev) => !prev)}
            aria-label="Filter prioritas tiket"
            className={`h-9 w-9 sm:h-10 sm:w-10 rounded-xl border flex items-center justify-center transition cursor-pointer shrink-0 ${
              showPriorityFilter || filterPriority !== 'ALL'
                ? 'bg-[#E6FAF0] border-[#029459] text-[#046E42]'
                : 'bg-white border-[#D4E1DC] text-[#455C53] hover:bg-[#F4F8F6]'
            }`}
          >
            <Filter className="w-4 h-4" />
          </button>
        </div>

        {/* Collapsible Priority Filter Row */}
        {showPriorityFilter && (
          <div className="bg-white rounded-xl border border-[#DCE8E2] p-2 flex items-center gap-1.5 overflow-x-auto custom-scroll animate-fadeIn">
            <span className="text-[11px] font-bold text-[#647B72] px-1.5 shrink-0">Prioritas:</span>
            {(
              [
                { key: 'ALL', label: 'Semua' },
                { key: 'EMERGENCY', label: 'Darurat' },
                { key: 'HIGH', label: 'Tinggi' },
                { key: 'MEDIUM', label: 'Sedang' },
                { key: 'LOW', label: 'Normal' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilterPriority(opt.key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  filterPriority === opt.key
                    ? 'bg-[#029459] text-white'
                    : 'bg-[#F2F7F5] text-[#395148] hover:bg-[#E4EFEA]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* 4-Pill Status Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto custom-scroll pb-0.5">
          {(
            [
              { key: 'ALL', label: `Semua (${counts.total})` },
              { key: 'OPEN', label: `Terbuka (${counts.open})` },
              { key: 'ASSIGNED', label: `Ditugaskan (${counts.assigned})` },
              { key: 'RESOLVED', label: `Selesai (${counts.resolved})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterStatus(tab.key)}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer tabular-nums shrink-0 ${
                filterStatus === tab.key
                  ? 'bg-[#029459] text-white shadow-[0_2px_6px_rgba(2,148,89,0.25)]'
                  : 'bg-white border border-[#DCE8E2] text-[#395148] hover:bg-[#F4F8F6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ticket Cards List (1-col mobile, 2-col desktop) */}
      {filteredTickets.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2EBE7] p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#ECFBF3] text-[#029459] flex items-center justify-center mx-auto mb-3">
            <ClipboardList className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-[#0E1E19]">Tidak ada tiket pengaduan</p>
          <p className="text-xs text-[#647B72] mt-1">
            {complaints.length === 0
              ? 'Semua layanan penjemputan berjalan lancar tanpa keluhan terbuka.'
              : 'Coba ubah filter status, prioritas, atau kata kunci pencarian.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredTickets.map((ticket) => {
            const statusMeta = getStatusMeta(ticket.status);
            const priorityMeta = getPriorityMeta(ticket.priority);
            const isResolved = statusMeta.group === 'RESOLVED';

            return (
              <div
                key={ticket.id}
                onClick={() => openTicketModal(ticket)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openTicketModal(ticket);
                  }
                }}
                className="bg-white rounded-2xl border border-[#E2EBE7] hover:border-[#BDD6CB] shadow-[0_2px_8px_rgba(10,36,24,0.03)] hover:shadow-[0_4px_14px_rgba(10,36,24,0.06)] transition p-3.5 sm:p-4 cursor-pointer text-left"
              >
                {/* Top Row: Ticket No & Date */}
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-mono text-xs font-extrabold tracking-tight ${statusMeta.ticketColor}`}>
                    {ticket.ticketNo}
                  </span>
                  <span className="text-xs font-medium text-[#647B72] tabular-nums shrink-0">
                    {formatTicketDate(ticket.createdAt)}
                  </span>
                </div>

                {/* Split Content Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mt-1.5 items-center">
                  {/* Left: Reporter & Issue Category */}
                  <div className="sm:col-span-7 min-w-0">
                    <h3 className="text-[15px] font-extrabold text-[#0E1E19] truncate leading-snug">
                      {ticket.householdName}
                    </h3>
                    <p className="text-xs text-[#546B62] flex items-center gap-1 mt-0.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#7A9087] shrink-0" />
                      <span className="truncate">{ticket.householdAddress}</span>
                    </p>
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F2F6F4] text-[#283E36] text-[11px] font-semibold max-w-full">
                      <Trash2 className="w-3.5 h-3.5 text-[#5D736A] shrink-0" />
                      <span className="truncate">{getCategoryLabel(ticket.category)}</span>
                    </div>
                  </div>

                  {/* Right: Badges, Assigned Staff & CTA */}
                  <div className="sm:col-span-5 sm:border-l sm:border-[#EDF3F0] sm:pl-3.5 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[#EDF3F0] flex flex-col justify-between gap-1.5">
                    <div className="flex items-center flex-wrap gap-1.5">
                      {!isResolved && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${priorityMeta.badgeClass}`}
                        >
                          {priorityMeta.icon}
                          <span>{priorityMeta.label}</span>
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${statusMeta.badgeClass}`}
                      >
                        {isResolved && <Check className="w-3 h-3 stroke-[2.6]" />}
                        {statusMeta.group === 'ASSIGNED' && <User className="w-3 h-3" />}
                        <span>{statusMeta.label}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-[#455C53] min-w-0">
                      <User className="w-3.5 h-3.5 text-[#7A9087] shrink-0" />
                      <span
                        className={`truncate ${
                          ticket.assignedStaff ? 'font-semibold text-[#1E352D]' : 'text-[#7A9087]'
                        }`}
                      >
                        {formatShortStaffName(ticket.assignedStaff)}
                      </span>
                    </div>

                    <div className="pt-0.5">
                      <span className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-extrabold text-[#047857] hover:text-[#025C3A]">
                        <span>{statusMeta.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ======================== RESOLUTION & ASSIGNMENT MODAL ======================== */}
      {selectedTicket && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
          onClick={() => setSelectedTicket(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll border border-[#DCE8E2]"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF3F0]">
              <div>
                <div className="flex items-center flex-wrap gap-1.5">
                  <span className={`font-mono text-xs font-extrabold ${getStatusMeta(selectedTicket.status).ticketColor}`}>
                    {selectedTicket.ticketNo}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      getStatusMeta(selectedTicket.status).badgeClass
                    }`}
                  >
                    {getStatusMeta(selectedTicket.status).label}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                      getPriorityMeta(selectedTicket.priority).badgeClass
                    }`}
                  >
                    {getPriorityMeta(selectedTicket.priority).icon}
                    <span>{getPriorityMeta(selectedTicket.priority).label}</span>
                  </span>
                </div>
                <h3 className="font-extrabold text-[#0E1E19] text-base mt-1">
                  {getCategoryLabel(selectedTicket.category)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="my-4 space-y-3 text-xs">
              {/* Reporter info */}
              <div className="bg-[#F7FBFA] p-3.5 rounded-2xl border border-[#E5EFEA] space-y-1">
                <span className="text-[11px] text-[#647B72] block font-semibold">Pelapor</span>
                <div className="font-extrabold text-[#0E1E19] text-sm">{selectedTicket.householdName}</div>
                <p className="text-[#4B6158] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#7A9087] shrink-0" />
                  <span>{selectedTicket.householdAddress}</span>
                </p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <a
                    href={`tel:${selectedTicket.phone.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex items-center gap-1 text-[#029459] font-bold hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{selectedTicket.phone}</span>
                  </a>
                  {selectedTicket.assignedStaff && (
                    <span className="text-[#1D4ED8] font-bold truncate">
                      Petugas: {formatShortStaffName(selectedTicket.assignedStaff)}
                    </span>
                  )}
                </div>
              </div>

              {/* Complaint Description */}
              <div>
                <span className="text-[#546B62] block font-bold mb-1">Deskripsi Keluhan</span>
                <p className="text-[#283E36] bg-[#FEF9E7] p-3.5 rounded-2xl border border-[#FDE68A]/80 leading-relaxed">
                  {selectedTicket.description}
                </p>
              </div>

              {selectedTicket.status !== 'RESOLVED' && selectedTicket.status !== 'CLOSED' ? (
                canResolveComplaint ? (
                  <form onSubmit={handleResolveSubmit} className="space-y-3.5 pt-1">
                    <div>
                      <label className="font-bold text-[#283E36] block mb-1">Petugas Penindaklanjut</label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={assignedStaff}
                          onChange={(e) => setAssignedStaff(e.target.value)}
                          className="flex-1 min-h-[42px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 text-xs font-semibold outline-none"
                        >
                          <option value="Rahmat Hidayat (Koor Lapangan)">Rahmat Hidayat (Koor Lapangan)</option>
                          {collectors.map((c) => (
                            <option key={c.id} value={`${c.name} (${c.vehicleId || 'Lapangan'})`}>
                              {c.name} ({c.vehicleId || 'Lapangan'})
                            </option>
                          ))}
                        </select>
                        {selectedTicket.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={handleAssignSubmit}
                            className="min-h-[42px] px-3.5 bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold rounded-xl text-xs cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Tugaskan</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-[#283E36] block mb-1">Catatan Penyelesaian</label>
                      <textarea
                        required
                        rows={3}
                        value={resolutionText}
                        onChange={(e) => setResolutionText(e.target.value)}
                        placeholder="Contoh: Telah dijemput khusus oleh Armada 02 pukul 14:15, warga terkonfirmasi puas..."
                        className="w-full bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] focus:ring-2 focus:ring-[#029459]/15 rounded-xl p-3 text-xs outline-none"
                      />
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-[#EDF3F0]">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(null)}
                        className="px-4 py-2.5 text-[#546B62] hover:bg-[#F2F7F5] text-xs font-semibold rounded-xl cursor-pointer text-center"
                      >
                        Tutup
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2.5 bg-[#029459] hover:bg-[#027A48] text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm text-center"
                      >
                        Selesaikan Tiket
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="pt-1 space-y-3">
                    <div className="bg-[#F4F8F6] border border-[#DCE8E2] p-3.5 rounded-2xl text-xs text-[#455C53] space-y-1">
                      <strong className="text-[#0E1E19] block">Tiket Dalam Penanganan Tim Lapangan</strong>
                      <p>
                        Koordinator Lapangan &amp; Petugas Armada sedang menindaklanjuti laporan ini sesuai batas waktu
                        SLA.
                      </p>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(null)}
                        className="px-4 py-2.5 bg-[#0E1E19] text-white text-xs font-bold rounded-xl cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  <div className="bg-[#ECFBF3] border border-[#A7F3D0] p-3.5 rounded-2xl text-xs text-[#065F46] space-y-1">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#029459]" />
                      <span>Tiket Sudah Diselesaikan</span>
                    </div>
                    {selectedTicket.assignedStaff && (
                      <div>
                        Petugas Penindaklanjut: <strong>{selectedTicket.assignedStaff}</strong>
                      </div>
                    )}
                    <div className="pt-0.5 leading-relaxed">Catatan: {selectedTicket.resolutionNotes || '-'}</div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setSelectedTicket(null)}
                      className="px-4 py-2.5 bg-[#0E1E19] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
