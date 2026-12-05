/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import { useApp, getSubscriptionFeeRp } from '../context/AppContext';
import { getMarkerColor } from '../domain/rules';
import { Household, PickupRequest, SlaStatus, SubscriptionType } from '../types';
import { RealLeafletMap } from './RealLeafletMap';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle,
  Edit3,
  Filter,
  Map as MapIcon,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  UserCheck,
  UserX,
  Users,
  X,
  XCircle,
} from 'lucide-react';

function formatGreetingName(fullName: string): string {
  const cleaned = fullName.split(',')[0].trim();
  if (/^(pak|bpk|ibu|bu)\b/i.test(cleaned)) {
    const parts = cleaned.split(/\s+/);
    return parts.slice(0, 2).join(' ');
  }
  const firstWord = cleaned.split(/\s+/)[0] || cleaned;
  // Common Indonesian honorific for default manager/admin demo account
  if (firstWord.toLowerCase() === 'bambang') return 'Pak Bambang';
  return firstWord;
}

export const CommandCenterView: React.FC<{ onNavigateToCollector?: () => void }> = ({
  onNavigateToCollector,
}) => {
  const {
    currentUser,
    households,
    requests,
    vehicles,
    collectors,
    diversionRate,
    reassignPickup,
    completePickup,
    addHousehold,
    updateHousehold,
    deleteHousehold,
  } = useApp();

  const canManageHouseholds = ['SUPER_ADMIN', 'TPS_MANAGER', 'VILLAGE_ADMIN', 'FIELD_COORDINATOR'].includes(
    currentUser.role
  );

  const mapSectionRef = useRef<HTMLDivElement>(null);

  // State filter
  const [selectedWasteType, setSelectedWasteType] = useState<string>('ALL');
  const [selectedSla, setSelectedSla] = useState<string>('ALL');
  const [selectedRw, setSelectedRw] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string | null>(null);
  const [showHouseholdDirectory, setShowHouseholdDirectory] = useState(false);
  const [directorySearch, setDirectorySearch] = useState('');

  // Re-assign modal state
  const [reassignModalReq, setReassignModalReq] = useState<PickupRequest | null>(null);
  const [newColId, setNewColId] = useState(collectors[1]?.id || collectors[0]?.id || 'col_002');
  const [newVehId, setNewVehId] = useState(vehicles[1]?.id || vehicles[0]?.id || 'veh_002');

  // Household Add/Edit Modal state
  const [hhModalOpen, setHhModalOpen] = useState(false);
  const [editingHh, setEditingHh] = useState<Household | null>(null);
  const [hhHeadName, setHhHeadName] = useState('');
  const [hhPhone, setHhPhone] = useState('');
  const [hhAddress, setHhAddress] = useState('');
  const [hhRt, setHhRt] = useState('01');
  const [hhRw, setHhRw] = useState('01');
  const [hhType, setHhType] = useState<'HOUSEHOLD' | 'BUSINESS'>('HOUSEHOLD');
  const [hhBusinessName, setHhBusinessName] = useState('');
  const [hhPlan, setHhPlan] = useState<SubscriptionType>('RESIDENTIAL');
  const [hhMembersCount, setHhMembersCount] = useState<number>(4);
  const [hhActive, setHhActive] = useState<boolean>(true);
  const [deleteConfirmHh, setDeleteConfirmHh] = useState<Household | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4500);
  };

  const selectedHousehold = useMemo(
    () => (selectedHouseholdId ? households.find((h) => h.id === selectedHouseholdId) || null : null),
    [households, selectedHouseholdId]
  );

  // KPI Calculations
  const totalRequests = requests.length;
  const completedCount = requests.filter((r) => r.status === 'COLLECTED').length;
  const completedPercent = totalRequests > 0 ? Math.round((completedCount / totalRequests) * 100) : 0;
  const pendingCount = requests.filter(
    (r) => r.status === 'REPORTED' || r.status === 'SCHEDULED' || r.status === 'ASSIGNED'
  ).length;
  const warningCount = requests.filter((r) => r.slaStatus === 'WARNING').length;
  const criticalCount = requests.filter((r) => r.slaStatus === 'CRITICAL').length;
  const breachCount = requests.filter((r) => r.slaStatus === 'BREACH').length;
  const overdueCount = warningCount + criticalCount + breachCount;
  const failedCount = requests.filter((r) => r.slaStatus === 'FAILED').length;

  const activeVehicles = vehicles.filter((v) => v.status === 'ON_ROUTE').length;
  const activeCollectors = collectors.filter((c) => c.attendanceStatus === 'ON_DUTY').length;

  const activeFilterCount =
    (selectedWasteType !== 'ALL' ? 1 : 0) +
    (selectedSla !== 'ALL' ? 1 : 0) +
    (selectedRw !== 'ALL' ? 1 : 0);

  // SVG Donut Ring Math (radius 34, circumference ~213.63)
  const clampedDiversion = Math.max(0, Math.min(100, diversionRate));
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - clampedDiversion / 100);

  // Household map data merged with requests
  const mapNodes = useMemo(() => {
    return households.map((hh) => {
      const activeReq = requests.find(
        (r) => r.householdId === hh.id && r.status !== 'DELIVERED_TO_TPS' && r.status !== 'PROCESSED'
      );
      const slaStatus: SlaStatus = activeReq ? activeReq.slaStatus : 'NO_REQUEST';
      const markerMeta = getMarkerColor(slaStatus, !!activeReq);

      return {
        ...hh,
        activeReq,
        slaStatus,
        markerMeta,
      };
    });
  }, [households, requests]);

  // Filtered map nodes
  const filteredNodes = useMemo(() => {
    return mapNodes.filter((node) => {
      if (selectedWasteType !== 'ALL') {
        if (!node.activeReq || node.activeReq.wasteType !== selectedWasteType) return false;
      }
      if (selectedSla !== 'ALL') {
        if (selectedSla === 'OVERDUE') {
          if (node.slaStatus !== 'WARNING' && node.slaStatus !== 'CRITICAL' && node.slaStatus !== 'BREACH')
            return false;
        } else if (selectedSla === 'PENDING') {
          if (
            !node.activeReq ||
            !['REPORTED', 'SCHEDULED', 'ASSIGNED'].includes(node.activeReq.status)
          )
            return false;
        } else if (node.slaStatus !== selectedSla) {
          return false;
        }
      }
      if (selectedRw !== 'ALL' && node.rw !== selectedRw) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = node.code.toLowerCase().includes(q);
        const matchName = node.headName.toLowerCase().includes(q);
        const matchAddress = node.address.toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchAddress) return false;
      }
      return true;
    });
  }, [mapNodes, selectedWasteType, selectedSla, selectedRw, searchQuery]);

  const directoryHouseholds = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return households.filter((h) => {
      if (!q) return true;
      return (
        h.headName.toLowerCase().includes(q) ||
        h.code.toLowerCase().includes(q) ||
        h.address.toLowerCase().includes(q) ||
        h.rt.toLowerCase().includes(q) ||
        h.rw.toLowerCase().includes(q)
      );
    });
  }, [households, directorySearch]);

  const selectedReq = selectedHousehold
    ? requests.find((r) => r.householdId === selectedHousehold.id)
    : null;

  const focusMapWithSla = (sla: string) => {
    setSelectedSla((prev) => (prev === sla ? 'ALL' : sla));
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const resetMapFilters = () => {
    setSelectedWasteType('ALL');
    setSelectedSla('ALL');
    setSelectedRw('ALL');
    setSearchQuery('');
  };

  const openAddHhModal = () => {
    setEditingHh(null);
    setHhHeadName('');
    setHhPhone('');
    setHhAddress('');
    setHhRt('01');
    setHhRw('01');
    setHhType('HOUSEHOLD');
    setHhBusinessName('');
    setHhPlan('RESIDENTIAL');
    setHhMembersCount(4);
    setHhActive(true);
    setHhModalOpen(true);
  };

  const openEditHhModal = (hh: Household) => {
    setEditingHh(hh);
    setHhHeadName(hh.headName);
    setHhPhone(hh.phone);
    setHhAddress(hh.address);
    setHhRt(hh.rt.replace(/\D/g, '').padStart(2, '0') || '01');
    setHhRw(hh.rw.replace(/\D/g, '').padStart(2, '0') || '01');
    setHhType(hh.type);
    setHhBusinessName(hh.businessName || '');
    setHhPlan(hh.subscriptionPlan);
    setHhMembersCount(hh.membersCount);
    setHhActive(hh.active);
    setHhModalOpen(true);
  };

  const handleSaveHousehold = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hhHeadName.trim() || !hhAddress.trim()) return;
    const rtFmt = `RT ${hhRt.replace(/\D/g, '').padStart(2, '0') || '01'}`;
    const rwFmt = `RW ${hhRw.replace(/\D/g, '').padStart(2, '0') || '01'}`;

    if (editingHh) {
      updateHousehold(editingHh.id, {
        headName: hhHeadName.trim(),
        phone: hhPhone.trim() || '-',
        address: hhAddress.trim(),
        rt: rtFmt,
        rw: rwFmt,
        type: hhType,
        businessName: hhType === 'BUSINESS' ? hhBusinessName.trim() || hhHeadName.trim() : undefined,
        subscriptionPlan: hhPlan,
        membersCount: hhMembersCount,
        active: hhActive,
      });
      triggerToast(`Data warga/mitra ${hhHeadName.trim()} berhasil diperbarui.`);
    } else {
      const created = addHousehold({
        headName: hhHeadName.trim(),
        phone: hhPhone.trim() || '-',
        address: hhAddress.trim(),
        rt: rtFmt,
        rw: rwFmt,
        type: hhType,
        businessName: hhType === 'BUSINESS' ? hhBusinessName.trim() || hhHeadName.trim() : undefined,
        subscriptionPlan: hhPlan,
        membersCount: hhMembersCount,
      });
      setSelectedHouseholdId(created.id);
      triggerToast(`Warga/mitra baru ${created.headName} (${created.code}) berhasil ditambahkan.`);
    }
    setHhModalOpen(false);
  };

  const handleConfirmDeleteHh = () => {
    if (!deleteConfirmHh) return;
    const target = deleteConfirmHh;
    deleteHousehold(target.id);
    if (selectedHouseholdId === target.id) {
      setSelectedHouseholdId(null);
    }
    setDeleteConfirmHh(null);
    triggerToast(`Data ${target.headName} (${target.code}) telah dihapus.`);
  };

  const greetingName = formatGreetingName(currentUser.name);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="bg-[#028056] text-white p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            onClick={() => setToastMsg(null)}
            className="text-xs bg-emerald-800/80 px-2.5 py-1 rounded-lg cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 1. Clean Page Title & Greeting Header */}
      <div className="flex items-start justify-between gap-4 pt-0.5">
        <div>
          <h1 className="text-[24px] sm:text-[28px] font-extrabold text-[#111827] tracking-tight leading-tight">
            Command Center
          </h1>
          <div className="flex items-center gap-2.5 mt-1">
            <span className="text-sm sm:text-[15px] font-medium text-slate-500">
              Halo, {greetingName}
            </span>
            <span className="bg-[#D8F9E5] text-[#057A4B] text-xs font-semibold px-2.5 py-0.5 rounded-lg">
              Simulasi
            </span>
          </div>
        </div>

        {/* Desktop Mode Context */}
        <div className="hidden md:flex items-center gap-2.5 pt-1">
          <span className="bg-[#FDF2CE] text-[#6B4E00] text-[11px] font-extrabold tracking-wider px-3 py-1 rounded-lg uppercase">
            DEMO
          </span>
        </div>
      </div>

      {/* 2. SLA Alert Banner */}
      {overdueCount > 0 && (
        <div className="relative overflow-hidden bg-[#FEECEF] border border-[#F9CFD6] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-[0_2px_8px_rgba(220,38,38,0.05)]">
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-[#DC2626]" aria-hidden="true" />
          <div className="flex items-center gap-3 min-w-0 pl-1">
            <AlertCircle className="w-6 h-6 text-[#DC2626] shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-bold text-[#B91C1C] leading-snug">
                {overdueCount} penjemputan melewati SLA
              </div>
              <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                {breachCount > 0 ? '≥72 jam' : '≥24 jam'} • {criticalCount} kritis
              </div>
            </div>
          </div>

          <div className="border-l border-[#F5C2CB] pl-3.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedSla('OVERDUE');
                mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="text-sm font-bold text-[#DC2626] hover:text-[#991B1B] inline-flex items-center gap-1 cursor-pointer min-h-[36px] whitespace-nowrap transition"
            >
              <span>Tinjau</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 3. Hero Diversion Card + Unified 2x2 Operational KPI Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Deep Forest Diversion & Pickup Progress Card */}
        <div className="lg:col-span-6 bg-gradient-to-br from-[#02382B] via-[#033F31] to-[#054A3A] text-white rounded-[22px] px-4 py-4 sm:px-5 sm:py-5 shadow-[0_10px_24px_rgba(2,56,43,0.16)] flex items-center gap-3.5 sm:gap-5">
          {/* Left: Donut Ring + Label */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative w-[82px] h-[82px] sm:w-[88px] sm:h-[88px] shrink-0">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 84 84" aria-hidden="true">
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="8"
                />
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  stroke="#00E087"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-[18px] sm:text-[19px] font-extrabold text-white tracking-tight tabular-nums">
                  {diversionRate}%
                </span>
              </div>
            </div>

            <div className="leading-snug">
              <div className="text-[15px] sm:text-base font-bold text-white">Sampah</div>
              <div className="text-[15px] sm:text-base font-bold text-white">teralihkan</div>
            </div>
          </div>

          {/* Hairline Vertical Divider */}
          <div className="w-px self-stretch bg-white/15 my-1 shrink-0" aria-hidden="true" />

          {/* Right: Pickup Completion & Progress Bar */}
          <div className="flex-1 min-w-0 flex flex-col justify-center gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Truck className="w-5 h-5 text-white/90 shrink-0" />
              <span className="text-[17px] sm:text-lg font-extrabold text-white tabular-nums leading-none">
                {completedCount}/{totalRequests}
              </span>
              <span className="text-xs sm:text-sm font-medium text-white/80 leading-none">
                Pickup selesai
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex-1 h-2.5 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#00E087] rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(completedPercent, completedCount > 0 ? 8 : 0)}%` }}
                />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white/90 tabular-nums shrink-0">
                {completedPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* Unified 2x2 Operational KPI Card */}
        <div className="lg:col-span-6 bg-white rounded-[20px] border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.04)] grid grid-cols-2 overflow-hidden">
          {/* Top-Left: Menunggu */}
          <button
            type="button"
            onClick={() => focusMapWithSla('PENDING')}
            className={`p-4 sm:p-5 border-r border-b border-slate-100 flex items-start gap-3.5 text-left transition cursor-pointer ${
              selectedSla === 'PENDING' ? 'bg-blue-50/70' : 'hover:bg-slate-50/80'
            }`}
          >
            <Calendar className="w-6 h-6 text-[#2563EB] shrink-0 mt-0.5 stroke-[1.8]" />
            <div className="min-w-0">
              <div className="text-2xl font-extrabold text-[#1D4ED8] tabular-nums leading-none">
                {pendingCount}
              </div>
              <div className="text-[13px] font-medium text-slate-600 mt-1.5">Menunggu</div>
            </div>
          </button>

          {/* Top-Right: Overdue */}
          <button
            type="button"
            onClick={() => focusMapWithSla('OVERDUE')}
            className={`p-4 sm:p-5 border-b border-slate-100 flex items-start gap-3.5 text-left transition cursor-pointer ${
              selectedSla === 'OVERDUE' ? 'bg-rose-50/70' : 'hover:bg-slate-50/80'
            }`}
          >
            <AlertTriangle className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5 stroke-[1.8]" />
            <div className="min-w-0">
              <div className="text-2xl font-extrabold text-[#DC2626] tabular-nums leading-none">
                {overdueCount}
              </div>
              <div className="text-[13px] font-medium text-slate-600 mt-1.5">Overdue</div>
            </div>
          </button>

          {/* Bottom-Left: Armada aktif */}
          <button
            type="button"
            onClick={() => {
              if (onNavigateToCollector) onNavigateToCollector();
            }}
            className="p-4 sm:p-5 border-r border-slate-100 flex items-start gap-3.5 text-left hover:bg-slate-50/80 transition cursor-pointer"
          >
            <Truck className="w-6 h-6 text-[#059669] shrink-0 mt-0.5 stroke-[1.8]" />
            <div className="min-w-0">
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums leading-none">
                {activeVehicles}
                <span className="text-slate-400 font-semibold text-lg">/{vehicles.length}</span>
              </div>
              <div className="text-[13px] font-semibold text-slate-700 mt-1.5">Armada aktif</div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {activeCollectors} petugas bertugas
              </div>
            </div>
          </button>

          {/* Bottom-Right: Pickup gagal */}
          <button
            type="button"
            onClick={() => focusMapWithSla('FAILED')}
            className={`p-4 sm:p-5 flex items-start gap-3.5 text-left transition cursor-pointer ${
              selectedSla === 'FAILED' ? 'bg-purple-50/70' : 'hover:bg-slate-50/80'
            }`}
          >
            <XCircle className="w-6 h-6 text-[#9333EA] shrink-0 mt-0.5 stroke-[1.8]" />
            <div className="min-w-0">
              <div className="text-2xl font-extrabold text-[#9333EA] tabular-nums leading-none">
                {failedCount}
              </div>
              <div className="text-[13px] font-medium text-slate-600 mt-1.5">Pickup gagal</div>
            </div>
          </button>
        </div>
      </div>

      {/* 4. Dual Primary Action Buttons Row */}
      {canManageHouseholds && (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={openAddHhModal}
            className="bg-[#028056] hover:bg-[#026B48] active:scale-[0.99] text-white rounded-2xl py-3 px-4 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(2,128,86,0.2)] cursor-pointer transition min-h-[48px] whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
            <span>Warga / Mitra</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHouseholdDirectory((prev) => !prev)}
            className={`rounded-2xl py-3 px-4 font-bold text-sm flex items-center justify-center gap-2 border cursor-pointer transition min-h-[48px] whitespace-nowrap ${
              showHouseholdDirectory
                ? 'bg-[#02382B] text-white border-[#02382B] shadow-sm'
                : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200/90 shadow-[0_2px_6px_rgba(15,23,42,0.04)]'
            }`}
          >
            <Users className={`w-4 h-4 shrink-0 ${showHouseholdDirectory ? 'text-emerald-300' : 'text-slate-700'}`} />
            <span>Master Warga</span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${
                showHouseholdDirectory ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {households.length}
            </span>
          </button>
        </div>
      )}

      {/* Optional Master Warga & Mitra CRUD Table */}
      {canManageHouseholds && showHouseholdDirectory && (
        <div className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.05)] p-4 sm:p-5 space-y-4 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Master Data Warga & Mitra Usaha</h2>
              <p className="text-xs text-slate-500">Kelola data pelanggan, status aktif, serta paket layanan retribusi TPS 3R.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari kode/nama/alamat..."
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs w-full sm:w-56"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowHouseholdDirectory(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup Master Warga"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-96 overflow-y-auto custom-scroll">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200 sticky top-0">
                <tr>
                  <th className="p-3">Kode</th>
                  <th className="p-3">Nama / Usaha</th>
                  <th className="p-3">Wilayah & Alamat</th>
                  <th className="p-3">Paket Layanan</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {directoryHouseholds.map((hh) => (
                  <tr key={hh.id} className="hover:bg-slate-50/80">
                    <td className="p-3 font-mono font-bold text-slate-800">{hh.code}</td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{hh.headName}</div>
                      <div className="text-[10px] text-slate-400">{hh.phone} • {hh.type === 'BUSINESS' ? 'Mitra B2B' : 'Rumah Tangga'}</div>
                    </td>
                    <td className="p-3 text-slate-600">
                      <div>{hh.address}</div>
                      <div className="text-[10px] text-slate-400">{hh.rt} / {hh.rw}</div>
                    </td>
                    <td className="p-3">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 tabular-nums">
                        {hh.subscriptionPlan} (Rp {getSubscriptionFeeRp(hh.subscriptionPlan).toLocaleString('id-ID')})
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          hh.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {hh.active ? 'AKTIF' : 'NONAKTIF'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedHouseholdId(hh.id)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditHhModal(hh)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                          title="Edit Warga/Mitra"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateHousehold(hh.id, { active: !hh.active });
                            triggerToast(`${hh.headName} ${hh.active ? 'dinonaktifkan' : 'diaktifkan kembali'}.`);
                          }}
                          className="p-1.5 text-amber-600 hover:bg-amber-50 rounded cursor-pointer"
                          title={hh.active ? 'Nonaktifkan' : 'Aktifkan'}
                        >
                          {hh.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmHh(hh)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          title="Hapus Warga/Mitra"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Peta Operasional Card */}
      <div
        ref={mapSectionRef}
        className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.05)] overflow-hidden"
      >
        {/* Map Card Header */}
        <div className="px-4 pt-4 pb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <MapIcon className="w-5 h-5 text-[#047857] shrink-0" />
            <h2 className="text-[16px] sm:text-lg font-extrabold text-slate-900 tracking-tight whitespace-nowrap">
              Peta Operasional
            </h2>
            <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
              {filteredNodes.length} titik warga
            </span>
          </div>

          {/* Segmented Peta / Heatmap Control */}
          <div className="inline-flex items-center bg-slate-100/90 border border-slate-200/80 p-1 rounded-xl text-xs font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setShowHeatmap(false)}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                !showHeatmap
                  ? 'bg-[#DCFCE7] text-[#047857] font-bold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Peta</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHeatmap(true)}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                showHeatmap
                  ? 'bg-[#DCFCE7] text-[#047857] font-bold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Heatmap</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="px-4 pb-3 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama, ID, alamat"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilterPanel((prev) => !prev)}
              className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition min-h-[42px] whitespace-nowrap ${
                showFilterPanel || activeFilterCount > 0
                  ? 'bg-emerald-50 text-[#047857] border-emerald-300'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              <Filter className="w-4 h-4" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="bg-[#047857] text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Collapsible Filter Controls */}
          {(showFilterPanel || activeFilterCount > 0) && (
            <div className="flex flex-wrap items-center gap-2 pt-1 animate-fadeIn">
              <select
                value={selectedWasteType}
                onChange={(e) => setSelectedWasteType(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="ALL">Semua Jenis Sampah</option>
                <option value="ORGANIC">Organik</option>
                <option value="RECYCLABLE">Anorganik (Bank Sampah)</option>
                <option value="RESIDUE">Residu TPA</option>
              </select>

              <select
                value={selectedSla}
                onChange={(e) => setSelectedSla(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="ALL">Semua Status SLA</option>
                <option value="PENDING">Menunggu Pickup</option>
                <option value="NORMAL">Baru (&lt;24 Jam)</option>
                <option value="COLLECTED">Sudah Diambil</option>
                <option value="OVERDUE">Semua Overdue (&gt;24 Jam)</option>
                <option value="WARNING">Warning (24-48 Jam)</option>
                <option value="CRITICAL">Kritis (48-72 Jam)</option>
                <option value="BREACH">Breach (&ge;72 Jam)</option>
                <option value="FAILED">Pickup Gagal</option>
                <option value="NO_REQUEST">Tanpa Request</option>
              </select>

              <select
                value={selectedRw}
                onChange={(e) => setSelectedRw(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                <option value="ALL">Semua RW</option>
                <option value="RW 01">RW 01 (Zona Utara)</option>
                <option value="RW 02">RW 02 (Zona Barat)</option>
                <option value="RW 03">RW 03 (Zona Timur)</option>
              </select>

              {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={resetMapFilters}
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Interactive Leaflet Map Canvas + Attached White Legend Bar */}
        <RealLeafletMap
          nodes={filteredNodes}
          selectedHousehold={selectedHousehold}
          onSelectHousehold={(node) => setSelectedHouseholdId(node.id)}
          showHeatmap={showHeatmap}
          onNavigateToCollector={onNavigateToCollector}
          className="w-full h-[300px] sm:h-[420px] lg:h-[480px]"
        />
      </div>

      {/* Household Detail Drawer */}
      {selectedHousehold && (
        <div className="bg-white rounded-[22px] border border-slate-200/90 shadow-lg p-5 relative animate-fadeIn">
          <button
            type="button"
            onClick={() => setSelectedHouseholdId(null)}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="Tutup detail warga"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100 pb-4 pr-8">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-bold text-slate-800">{selectedHousehold.code}</span>
                <span>•</span>
                <span>{selectedHousehold.type === 'BUSINESS' ? 'Mitra Usaha B2B' : 'Rumah Tangga'}</span>
                <span>•</span>
                <span className={selectedHousehold.active ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
                  {selectedHousehold.active ? 'Aktif' : 'Nonaktif'}
                </span>
                <span>•</span>
                <span>Skor {selectedHousehold.wasteScore}/100 ({selectedHousehold.tier})</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">{selectedHousehold.headName}</h2>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {selectedHousehold.address} ({selectedHousehold.rt} / {selectedHousehold.rw}, {selectedHousehold.zone})
              </p>

              {canManageHouseholds && (
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => openEditHhModal(selectedHousehold)}
                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Data</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateHousehold(selectedHousehold.id, { active: !selectedHousehold.active });
                      triggerToast(
                        `${selectedHousehold.headName} ${selectedHousehold.active ? 'dinonaktifkan' : 'diaktifkan kembali'}.`
                      );
                    }}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {selectedHousehold.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                    <span>{selectedHousehold.active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmHh(selectedHousehold)}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-[11px] text-slate-400 font-medium">Saldo Bank Sampah</div>
                <div className="text-sm font-bold text-slate-900 tabular-nums">
                  Rp {selectedHousehold.bankBalance.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div className="text-right">
                <div className="text-[11px] text-slate-400 font-medium">Green Points</div>
                <div className="text-sm font-bold text-emerald-700 tabular-nums">
                  {selectedHousehold.greenPoints} Poin
                </div>
              </div>
            </div>
          </div>

          {/* Active Request Details */}
          <div className="mt-4">
            {selectedReq ? (
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-slate-800">Request Penjemputan Aktif</span>
                    <span className="text-slate-400">•</span>
                    <span className="font-semibold text-emerald-700">{selectedReq.wasteType}</span>
                  </div>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      getMarkerColor(selectedReq.slaStatus, true).tailwindBg
                    } text-white`}
                  >
                    {getMarkerColor(selectedReq.slaStatus, true).label}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-xs">
                  <div>
                    <span className="text-slate-400 block">Jumlah Kantong</span>
                    <strong className="text-slate-800 tabular-nums">
                      {selectedReq.bagCount} Kantong (~{selectedReq.estVolumeLiters}L)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Waktu Lapor</span>
                    <strong className="text-slate-800 tabular-nums">
                      {new Date(selectedReq.reportedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} ({selectedReq.ageHours} jam lalu)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Petugas</span>
                    <strong className="text-slate-800">{selectedReq.assignedCollectorId || 'Belum Dialokasikan'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Batas SLA</span>
                    <strong className={`tabular-nums ${selectedReq.slaStatus === 'BREACH' ? 'text-rose-600' : 'text-slate-800'}`}>
                      {new Date(selectedReq.slaDeadline).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </strong>
                  </div>
                </div>

                {selectedReq.notes && (
                  <div className="mt-2.5 text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/80">
                    <span className="font-semibold text-slate-700">Catatan Warga:</span> {selectedReq.notes}
                  </div>
                )}

                {selectedReq.status !== 'COLLECTED' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => {
                        completePickup({
                          requestId: selectedReq.id,
                          rating: 'EXCELLENT',
                          notes: 'Diselesaikan manual dari Command Center',
                        });
                        triggerToast(`Penjemputan ${selectedReq.householdCode} ditandai selesai.`);
                      }}
                      className="px-3.5 py-2 bg-[#028056] hover:bg-[#026B48] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Tandai Selesai Diambil</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReassignModalReq(selectedReq)}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Re-assign Armada Lain</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span>Saat ini tidak ada request penjemputan aktif dari rumah tangga ini.</span>
                <span className="text-slate-400">Jadwal Rutin: Organik Tiap Hari 06:00-10:00</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Re-assignment Modal */}
      {reassignModalReq && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-amber-500" />
              <span>Re-assignment Armada & Petugas</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Alihkan tugas penjemputan {reassignModalReq.householdCode} ({reassignModalReq.headName}) ke petugas cadangan:
            </p>

            <div className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Pilih Petugas:</label>
                <select
                  value={newColId}
                  onChange={(e) => setNewColId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                >
                  {collectors.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name} ({col.attendanceStatus}) - Rating {col.rating}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Pilih Armada Kendaraan:</label>
                <select
                  value={newVehId}
                  onChange={(e) => setNewVehId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                >
                  {vehicles.map((veh) => (
                    <option key={veh.id} value={veh.id}>
                      {veh.plateNumber} - {veh.name} ({veh.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReassignModalReq(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  reassignPickup(reassignModalReq.id, newColId, newVehId);
                  setReassignModalReq(null);
                  triggerToast(`Armada penjemputan ${reassignModalReq.householdCode} berhasil dialihkan.`);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#028056] hover:bg-[#026B48] text-white cursor-pointer"
              >
                Konfirmasi Re-assign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Household Modal */}
      {hhModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingHh ? `Edit Data: ${editingHh.code}` : 'Tambah Warga / Mitra Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setHhModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHousehold} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tipe Pelanggan:</label>
                  <select
                    value={hhType}
                    onChange={(e) => {
                      const next = e.target.value as 'HOUSEHOLD' | 'BUSINESS';
                      setHhType(next);
                      if (!editingHh) {
                        setHhPlan(next === 'BUSINESS' ? 'BUSINESS_SMALL' : 'RESIDENTIAL');
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-semibold"
                  >
                    <option value="HOUSEHOLD">Rumah Tangga</option>
                    <option value="BUSINESS">Mitra Usaha (B2B)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Paket Langganan:</label>
                  <select
                    value={hhPlan}
                    onChange={(e) => setHhPlan(e.target.value as SubscriptionType)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-semibold"
                  >
                    <option value="RESIDENTIAL">Rumah Tangga (Rp 25.000/bln)</option>
                    <option value="BUSINESS_SMALL">Usaha Kecil (Rp 75.000/bln)</option>
                    <option value="BUSINESS_MEDIUM">Usaha Menengah (Rp 150.000/bln)</option>
                    <option value="BUSINESS_LARGE">Usaha Besar (Rp 350.000/bln)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama Kepala Keluarga / PIC:</label>
                <input
                  type="text"
                  required
                  value={hhHeadName}
                  onChange={(e) => setHhHeadName(e.target.value)}
                  placeholder="Contoh: Bpk. Hendra Kusuma"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                />
              </div>

              {hhType === 'BUSINESS' && (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Nama Tempat Usaha:</label>
                  <input
                    type="text"
                    value={hhBusinessName}
                    onChange={(e) => setHhBusinessName(e.target.value)}
                    placeholder="Contoh: Warung Kopi Sukamaju"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">No. HP / WhatsApp:</label>
                  <input
                    type="text"
                    value={hhPhone}
                    onChange={(e) => setHhPhone(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jumlah Anggota / Penghuni:</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={hhMembersCount}
                    onChange={(e) => setHhMembersCount(Number(e.target.value) || 1)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Alamat Lengkap:</label>
                <input
                  type="text"
                  required
                  value={hhAddress}
                  onChange={(e) => setHhAddress(e.target.value)}
                  placeholder="Jl. Melati No. 18"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">RT:</label>
                  <select
                    value={hhRt}
                    onChange={(e) => setHhRt(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs"
                  >
                    <option value="01">RT 01</option>
                    <option value="02">RT 02</option>
                    <option value="03">RT 03</option>
                    <option value="04">RT 04</option>
                    <option value="05">RT 05</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">RW:</label>
                  <select
                    value={hhRw}
                    onChange={(e) => setHhRw(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs"
                  >
                    <option value="01">RW 01</option>
                    <option value="02">RW 02</option>
                    <option value="03">RW 03</option>
                  </select>
                </div>
              </div>

              {editingHh && (
                <label className="flex items-center gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hhActive}
                    onChange={(e) => setHhActive(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span className="font-semibold text-slate-700">Status Kepesertaan Aktif</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setHhModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#028056] hover:bg-[#026B48] text-white cursor-pointer shadow-sm"
                >
                  {editingHh ? 'Simpan Perubahan' : 'Tambahkan Warga / Mitra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Household Confirmation Modal */}
      {deleteConfirmHh && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-900">Hapus Data Warga / Mitra?</h3>
            <p className="text-xs text-slate-600 mt-1.5">
              Anda yakin ingin menghapus <strong>{deleteConfirmHh.headName}</strong> ({deleteConfirmHh.code})? Tindakan ini tercatat di Jejak Audit.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmHh(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteHh}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Ya, Hapus Data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
