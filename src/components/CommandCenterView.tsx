/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getMarkerColor } from '../domain/rules';
import { Household, PickupRequest, SlaStatus, WasteType } from '../types';
import { RealLeafletMap } from './RealLeafletMap';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle,
  Clock,
  Compass,
  Filter,
  Flame,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Truck,
  User,
  Users,
  X,
  Zap,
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
  } = useApp();

  // State filter
  const [selectedWasteType, setSelectedWasteType] = useState<string>('ALL');
  const [selectedSla, setSelectedSla] = useState<string>('ALL');
  const [selectedRw, setSelectedRw] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [selectedHousehold, setSelectedHousehold] = useState<Household | null>(null);

  // Re-assign modal state
  const [reassignModalReq, setReassignModalReq] = useState<PickupRequest | null>(null);
  const [newColId, setNewColId] = useState('col_002');
  const [newVehId, setNewVehId] = useState('veh_002');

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

  // Selected request details
  const selectedReq = selectedHousehold
    ? requests.find((r) => r.householdId === selectedHousehold.id)
    : null;

  return (
    <div className="space-y-6">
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
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Command Center & Pemetaan Operasional</span>
            <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-semibold border border-emerald-300">
              Live Real-Time
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Monitoring armada, status SLA penjemputan warga, hotspot residu, dan titik koordinat household.
          </p>
        </div>

        {/* Quick Legend Modal or Info */}
        <div className="flex items-center gap-2">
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

      {/* SLA Breach Emergency Alert Bar (If breach or critical exists) */}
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
            onClick={() => {
              setSelectedSla('OVERDUE');
            }}
            className="self-start md:self-center px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold shadow transition cursor-pointer"
          >
            Filter Titik Overdue
          </button>
        </div>
      )}

      {/* KPI Cards Grid (Pasal 33) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Card 1: North Star Diversion */}
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-3.5 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-emerald-100 text-[11px] font-medium">
            <span>North Star</span>
            <Award className="w-4 h-4 text-emerald-200" />
          </div>
          <div className="text-2xl font-extrabold mt-1">{diversionRate}%</div>
          <div className="text-[10px] text-emerald-100 mt-1">Waste Diversion Rate</div>
        </div>

        {/* Card 2: Pickup Selesai vs Total */}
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

        {/* Card 3: Menunggu (Pending) */}
        <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-medium">
            <span>Menunggu Pickup</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-blue-600 mt-1">{pendingCount}</div>
          <div className="text-[10px] text-slate-400 mt-1">&lt;24 jam: {requests.filter((r) => r.slaStatus === 'NORMAL').length} titik</div>
        </div>

        {/* Card 4: Overdue & SLA Breach */}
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

        {/* Card 5: Armada & Petugas Aktif */}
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

        {/* Card 6: Pickup Gagal */}
        <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-medium">
            <span>Pickup Gagal</span>
            <AlertCircle className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-purple-600 mt-1">{failedCount}</div>
          <div className="text-[10px] text-purple-500 mt-1">Butuh Review Supervisor</div>
        </div>
      </div>

      {/* Main Map & Filter Area */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Filter Bar */}
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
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

            {/* Waste Type */}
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

            {/* SLA Filter */}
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

            {/* RW Filter */}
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

          {/* Map Node Count */}
          <div className="text-slate-500 text-[11px] font-medium flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
            <span>Menampilkan <strong>{filteredNodes.length}</strong> titik dari <strong>{households.length}</strong> rumah</span>
          </div>
        </div>

        {/* Real Interactive Leaflet Map Canvas (Token-Free OpenStreetMap & CARTO) */}
        <RealLeafletMap
          nodes={filteredNodes}
          selectedHousehold={selectedHousehold}
          onSelectHousehold={(node) => setSelectedHousehold(node)}
          showHeatmap={showHeatmap}
          onNavigateToCollector={onNavigateToCollector}
          className="w-full h-[500px] sm:h-[560px]"
        />
      </div>

      {/* Household Detail Drawer (Opens on Marker Click) */}
      {selectedHousehold && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl p-5 relative animate-fadeIn">
          <button
            onClick={() => setSelectedHousehold(null)}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="flex items-center gap-2">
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

                {/* Actions on Request */}
                <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  {selectedReq.status !== 'COLLECTED' && (
                    <>
                      <button
                        onClick={() => {
                          completePickup({
                            requestId: selectedReq.id,
                            rating: 'SANGAT BAIK' as any,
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
                }}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              >
                Konfirmasi Re-assign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
