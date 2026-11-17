/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp, getSubscriptionFeeRp } from '../context/AppContext';
import { getMarkerColor } from '../domain/rules';
import { Household, PickupRequest, SlaStatus, SubscriptionType } from '../types';
import { RealLeafletMap } from './RealLeafletMap';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CheckCircle,
  Clock,
  Edit3,
  Flame,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';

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

  // State filter
  const [selectedWasteType, setSelectedWasteType] = useState<string>('ALL');
  const [selectedSla, setSelectedSla] = useState<string>('ALL');
  const [selectedRw, setSelectedRw] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showHeatmap, setShowHeatmap] = useState(false);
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
  const pendingCount = requests.filter(
    (r) => r.status === 'REPORTED' || r.status === 'SCHEDULED' || r.status === 'ASSIGNED'
  ).length;
  const warningCount = requests.filter((r) => r.slaStatus === 'WARNING').length;
  const criticalCount = requests.filter((r) => r.slaStatus === 'CRITICAL').length;
  const breachCount = requests.filter((r) => r.slaStatus === 'BREACH').length;
  const failedCount = requests.filter((r) => r.slaStatus === 'FAILED').length;

  const activeVehicles = vehicles.filter((v) => v.status === 'ON_ROUTE').length;
  const activeCollectors = collectors.filter((c) => c.attendanceStatus === 'ON_DUTY').length;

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

  // Selected request details
  const selectedReq = selectedHousehold
    ? requests.find((r) => r.householdId === selectedHousehold.id)
    : null;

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

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="bg-emerald-600 text-white p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            onClick={() => setToastMsg(null)}
            className="text-xs bg-emerald-700 px-2.5 py-1 rounded-lg cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Role Banner */}
      <div className="bg-slate-900 border border-slate-800 text-slate-300 p-3 sm:p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-sm">
        <div className="flex items-center gap-2.5">
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-7 h-7 rounded-full object-cover border border-emerald-400 shrink-0"
          />
          <div>
            <span className="font-bold text-white block sm:inline sm:mr-2">
              {currentUser.name} ({currentUser.roleLabel})
            </span>
            <span className="text-[11px] text-slate-400">
              {currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'TPS_MANAGER'
                ? 'Supervisi Penuh Operasional TPS & Disposisi Armada'
                : currentUser.role === 'FIELD_COORDINATOR'
                ? 'Pusat Disposisi Jemputan & Tanggap Cepat SLA'
                : currentUser.role === 'VILLAGE_ADMIN'
                ? 'Pengawasan Kinerja TPS 3R & Transparansi Lingkungan Desa'
                : 'Pemantauan Visual Kinerja Ekologis TPS 3R'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            Diversion: {diversionRate}%
          </span>
        </div>
      </div>

      {/* Top Header & Emergency Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5 flex-wrap">
            <span>Command Center & Pemetaan Operasional</span>
            <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-semibold border border-emerald-300">
              Live Real-Time
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Monitoring armada, status SLA penjemputan warga, hotspot residu, dan titik koordinat household.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {canManageHouseholds && (
            <>
              <button
                onClick={openAddHhModal}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 cursor-pointer shadow-sm transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Warga / Mitra</span>
              </button>
              <button
                onClick={() => setShowHouseholdDirectory(!showHouseholdDirectory)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition ${
                  showHouseholdDirectory
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Master Warga ({households.length})</span>
              </button>
            </>
          )}

          <button
            onClick={() => setShowHeatmap(!showHeatmap)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition ${
              showHeatmap
                ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{showHeatmap ? 'Matikan Heatmap' : 'Aktifkan Heatmap'}</span>
          </button>
        </div>
      </div>

      {/* SLA Breach Emergency Alert Bar */}
      {(breachCount > 0 || criticalCount > 0) && (
        <div className="bg-rose-50 border-l-4 border-rose-600 p-4 rounded-xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm text-rose-900">
                Peringatan Operasional: {breachCount} SLA Breach (&ge;72 Jam) & {criticalCount} Kritis (&ge;48 Jam)
              </div>
              <p className="text-xs text-rose-700 mt-0.5">
                Terdapat titik penjemputan yang belum terlayani melewati batas komitmen layanan TPS 3R. Segera lakukan re-assignment armada cadangan.
              </p>
            </div>
          </div>
          <button
            onClick={() => setSelectedSla('OVERDUE')}
            className="self-start md:self-center px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow transition cursor-pointer"
          >
            Filter Titik Overdue
          </button>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-3.5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-emerald-100 text-[11px] font-medium">
            <span>North Star</span>
            <Award className="w-4 h-4 text-emerald-200" />
          </div>
          <div className="text-2xl font-extrabold mt-1">{diversionRate}%</div>
          <div className="text-[10px] text-emerald-100 mt-1">Waste Diversion Rate</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-medium">
            <span>Pickup Hari Ini</span>
            <CheckCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {completedCount} <span className="text-xs text-slate-400 font-normal">/ {totalRequests}</span>
          </div>
          <div className="text-[10px] text-emerald-600 font-medium mt-1">
            {totalRequests > 0 ? Math.round((completedCount / totalRequests) * 100) : 0}% Selesai
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-medium">
            <span>Menunggu Pickup</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-blue-600 mt-1">{pendingCount}</div>
          <div className="text-[10px] text-slate-400 mt-1">&lt;24 jam: {requests.filter((r) => r.slaStatus === 'NORMAL').length} titik</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-medium">
            <span>Overdue / Breach</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-1">
            {warningCount + criticalCount + breachCount}
          </div>
          <div className="text-[10px] text-rose-500 font-medium mt-1">
            {breachCount} SLA Breach (Merah)
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-medium">
            <span>Armada Beroperasi</span>
            <Truck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {activeVehicles} <span className="text-xs text-slate-400 font-normal">/ {vehicles.length}</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{activeCollectors} Petugas On-Duty</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-medium">
            <span>Pickup Gagal</span>
            <AlertCircle className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-purple-600 mt-1">{failedCount}</div>
          <div className="text-[10px] text-purple-500 mt-1">Butuh Review Supervisor</div>
        </div>
      </div>

      {/* Optional Master Warga & Mitra CRUD Table */}
      {canManageHouseholds && showHouseholdDirectory && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Master Data Warga & Mitra Usaha</h2>
              <p className="text-xs text-slate-500">Kelola data pelanggan, status aktif, serta paket layanan retribusi TPS 3R.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari kode/nama/alamat..."
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs w-48 sm:w-56"
                />
              </div>
              <button
                onClick={openAddHhModal}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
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
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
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
                          onClick={() => setSelectedHouseholdId(hh.id)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          onClick={() => openEditHhModal(hh)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                          title="Edit Warga/Mitra"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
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

      {/* Main Map & Filter Area */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari ID (BS-RT05..), Nama, Jalan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs w-48 sm:w-64 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <select
              value={selectedWasteType}
              onChange={(e) => setSelectedWasteType(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">Semua Jenis Sampah</option>
              <option value="ORGANIC">Organik</option>
              <option value="RECYCLABLE">Anorganik (Bank Sampah)</option>
              <option value="RESIDUE">Residu TPA</option>
            </select>

            <select
              value={selectedSla}
              onChange={(e) => setSelectedSla(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">Semua Status SLA</option>
              <option value="NORMAL">Baru (&lt;24 Jam - Biru)</option>
              <option value="COLLECTED">Sudah Diambil (Hijau)</option>
              <option value="OVERDUE">Semua Overdue (&gt;24 Jam)</option>
              <option value="WARNING">Terlambat 1 Hari (Kuning)</option>
              <option value="CRITICAL">Terlambat 2 Hari (Oranye)</option>
              <option value="BREACH">SLA Breach &ge;3 Hari (Merah)</option>
              <option value="FAILED">Pickup Gagal (Ungu)</option>
              <option value="NO_REQUEST">Tanpa Request (Abu-abu)</option>
            </select>

            <select
              value={selectedRw}
              onChange={(e) => setSelectedRw(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">Semua RW</option>
              <option value="RW 01">RW 01 (Zona Utara)</option>
              <option value="RW 02">RW 02 (Zona Barat & Pusat)</option>
              <option value="RW 03">RW 03 (Zona Timur)</option>
            </select>
          </div>

          <div className="text-slate-500 text-[11px] font-medium flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
            <span>Menampilkan <strong>{filteredNodes.length}</strong> titik dari <strong>{households.length}</strong> rumah</span>
          </div>
        </div>

        <RealLeafletMap
          nodes={filteredNodes}
          selectedHousehold={selectedHousehold}
          onSelectHousehold={(node) => setSelectedHouseholdId(node.id)}
          showHeatmap={showHeatmap}
          onNavigateToCollector={onNavigateToCollector}
          className="w-full h-[500px] sm:h-[560px]"
        />
      </div>

      {/* Household Detail Drawer */}
      {selectedHousehold && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl p-5 relative animate-fadeIn">
          <button
            onClick={() => setSelectedHouseholdId(null)}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-200 pb-4 pr-8">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-slate-800 text-white font-mono text-xs font-bold">
                  {selectedHousehold.code}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                    selectedHousehold.type === 'BUSINESS'
                      ? 'bg-purple-100 text-purple-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {selectedHousehold.type === 'BUSINESS' ? 'Mitra Usaha B2B' : 'Rumah Tangga'}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                    selectedHousehold.active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {selectedHousehold.active ? 'Aktif' : 'Nonaktif'}
                </span>
                <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-semibold">
                  Waste Score: {selectedHousehold.wasteScore}/100 ({selectedHousehold.tier})
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">
                {selectedHousehold.headName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {selectedHousehold.address} ({selectedHousehold.rt} / {selectedHousehold.rw}, {selectedHousehold.zone})
              </p>

              {canManageHouseholds && (
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <button
                    onClick={() => openEditHhModal(selectedHousehold)}
                    className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit Data Warga</span>
                  </button>
                  <button
                    onClick={() => {
                      updateHousehold(selectedHousehold.id, { active: !selectedHousehold.active });
                      triggerToast(
                        `${selectedHousehold.headName} ${selectedHousehold.active ? 'dinonaktifkan' : 'diaktifkan kembali'}.`
                      );
                    }}
                    className="px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    {selectedHousehold.active ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3" />}
                    <span>{selectedHousehold.active ? 'Nonaktifkan' : 'Aktifkan'}</span>
                  </button>
                  <button
                    onClick={() => setDeleteConfirmHh(selectedHousehold)}
                    className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Hapus</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Balances */}
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] text-slate-400 font-medium">Saldo Bank Sampah</div>
                <div className="text-sm font-bold text-slate-900">
                  Rp {selectedHousehold.bankBalance.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="h-8 w-px bg-slate-200"></div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400 font-medium">Green Points</div>
                <div className="text-sm font-bold text-emerald-600">
                  {selectedHousehold.greenPoints} Poin
                </div>
              </div>
            </div>
          </div>

          {/* Active Request Details */}
          <div className="mt-4">
            {selectedReq ? (
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-700">Request Penjemputan Aktif:</span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        selectedReq.wasteType === 'ORGANIC'
                          ? 'bg-emerald-100 text-emerald-800'
                          : selectedReq.wasteType === 'RECYCLABLE'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {selectedReq.wasteType}
                    </span>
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
                    <span className="text-slate-400 block">Jumlah Kantong:</span>
                    <strong className="text-slate-800">{selectedReq.bagCount} Kantong (~{selectedReq.estVolumeLiters} Liter)</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Waktu Lapor:</span>
                    <strong className="text-slate-800">
                      {new Date(selectedReq.reportedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} ({selectedReq.ageHours} jam lalu)
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Petugas Ditugaskan:</span>
                    <strong className="text-slate-800">{selectedReq.assignedCollectorId || 'Belum Dialokasikan'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Batas SLA:</span>
                    <strong className={selectedReq.slaStatus === 'BREACH' ? 'text-rose-600' : 'text-slate-800'}>
                      {new Date(selectedReq.slaDeadline).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </strong>
                  </div>
                </div>

                {selectedReq.notes && (
                  <div className="mt-2 text-xs text-slate-600 bg-white p-2 rounded border border-slate-200">
                    <span className="font-semibold text-slate-700">Catatan Warga:</span> {selectedReq.notes}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  {selectedReq.status !== 'COLLECTED' && (
                    <>
                      <button
                        onClick={() => {
                          completePickup({
                            requestId: selectedReq.id,
                            rating: 'EXCELLENT',
                            notes: 'Diselesaikan manual dari Command Center',
                          });
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Tandai Selesai Diambil</span>
                      </button>

                      <button
                        onClick={() => setReassignModalReq(selectedReq)}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Re-assign Armada Lain</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200 flex items-center justify-between">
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
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs"
                >
                  {collectors.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name} ({col.attendanceStatus}) - Rating {col.rating}⭐
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Pilih Armada Kendaraan:</label>
                <select
                  value={newVehId}
                  onChange={(e) => setNewVehId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs"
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
                onClick={() => setReassignModalReq(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  reassignPickup(reassignModalReq.id, newColId, newVehId);
                  setReassignModalReq(null);
                  triggerToast(`Armada penjemputan ${reassignModalReq.householdCode} berhasil dialihkan.`);
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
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
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-sm"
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
                onClick={() => setDeleteConfirmHh(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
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
