/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Collector, Vehicle, VehicleStatus } from '../types';
import {
  CheckCircle,
  Edit3,
  Fuel,
  Gauge,
  Phone,
  Plus,
  Star,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

export const FleetAndStaffView: React.FC = () => {
  const {
    currentUser,
    vehicles,
    collectors,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    addCollector,
    updateCollector,
    deleteCollector,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'VEHICLES' | 'STAFF'>('VEHICLES');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isFleetManager = ['FIELD_COORDINATOR', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);

  // Vehicle Modal State
  const [vehModalOpen, setVehModalOpen] = useState(false);
  const [editingVeh, setEditingVeh] = useState<Vehicle | null>(null);
  const [vehPlate, setVehPlate] = useState('');
  const [vehName, setVehName] = useState('');
  const [vehType, setVehType] = useState<Vehicle['type']>('Motor Roda Tiga');
  const [vehStatus, setVehStatus] = useState<VehicleStatus>('AVAILABLE');
  const [vehCapacity, setVehCapacity] = useState(500);
  const [vehLoad, setVehLoad] = useState(0);
  const [vehFuel, setVehFuel] = useState(90);
  const [vehOdo, setVehOdo] = useState(1200);
  const [vehDriver, setVehDriver] = useState('');
  const [deleteConfirmVeh, setDeleteConfirmVeh] = useState<Vehicle | null>(null);

  // Collector Modal State
  const [colModalOpen, setColModalOpen] = useState(false);
  const [editingCol, setEditingCol] = useState<Collector | null>(null);
  const [colName, setColName] = useState('');
  const [colPhone, setColPhone] = useState('');
  const [colAttendance, setColAttendance] = useState<Collector['attendanceStatus']>('PRESENT');
  const [colVehicleId, setColVehicleId] = useState('');
  const [colActive, setColActive] = useState(true);
  const [deleteConfirmCol, setDeleteConfirmCol] = useState<Collector | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4500);
  };

  // Vehicle handlers
  const openAddVehicle = () => {
    setEditingVeh(null);
    setVehPlate('');
    setVehName('');
    setVehType('Motor Roda Tiga');
    setVehStatus('AVAILABLE');
    setVehCapacity(500);
    setVehLoad(0);
    setVehFuel(95);
    setVehOdo(1000);
    setVehDriver('');
    setVehModalOpen(true);
  };

  const openEditVehicle = (v: Vehicle) => {
    setEditingVeh(v);
    setVehPlate(v.plateNumber);
    setVehName(v.name);
    setVehType(v.type);
    setVehStatus(v.status);
    setVehCapacity(v.capacityKg);
    setVehLoad(v.currentLoadKg);
    setVehFuel(v.fuelPercent);
    setVehOdo(v.odometerKm);
    setVehDriver(v.driverName || '');
    setVehModalOpen(true);
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehPlate.trim() || !vehName.trim()) return;
    if (editingVeh) {
      updateVehicle(editingVeh.id, {
        plateNumber: vehPlate.trim().toUpperCase(),
        name: vehName.trim(),
        type: vehType,
        status: vehStatus,
        capacityKg: vehCapacity,
        currentLoadKg: vehLoad,
        fuelPercent: vehFuel,
        odometerKm: vehOdo,
        driverName: vehDriver.trim() || undefined,
      });
      triggerToast(`Armada ${vehPlate.trim().toUpperCase()} berhasil diperbarui.`);
    } else {
      addVehicle({
        plateNumber: vehPlate.trim().toUpperCase(),
        name: vehName.trim(),
        type: vehType,
        status: vehStatus,
        capacityKg: vehCapacity,
        currentLoadKg: vehLoad,
        fuelPercent: vehFuel,
        odometerKm: vehOdo,
        driverName: vehDriver.trim() || undefined,
      });
      triggerToast(`Armada baru ${vehPlate.trim().toUpperCase()} berhasil ditambahkan.`);
    }
    setVehModalOpen(false);
  };

  // Collector handlers
  const openAddCollector = () => {
    setEditingCol(null);
    setColName('');
    setColPhone('');
    setColAttendance('PRESENT');
    setColVehicleId('');
    setColActive(true);
    setColModalOpen(true);
  };

  const openEditCollector = (c: Collector) => {
    setEditingCol(c);
    setColName(c.name);
    setColPhone(c.phone);
    setColAttendance(c.attendanceStatus);
    setColVehicleId(c.vehicleId || '');
    setColActive(c.active);
    setColModalOpen(true);
  };

  const handleSaveCollector = (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim() || !colPhone.trim()) return;
    if (editingCol) {
      updateCollector(editingCol.id, {
        name: colName.trim(),
        phone: colPhone.trim(),
        attendanceStatus: colAttendance,
        vehicleId: colVehicleId || undefined,
        active: colActive,
      });
      triggerToast(`Data petugas ${colName.trim()} berhasil diperbarui.`);
    } else {
      addCollector({
        name: colName.trim(),
        phone: colPhone.trim(),
        attendanceStatus: colAttendance,
        vehicleId: colVehicleId || undefined,
        active: colActive,
      });
      triggerToast(`Petugas baru ${colName.trim()} berhasil ditambahkan.`);
    }
    setColModalOpen(false);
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

      {/* Role Authorization Status Banner */}
      <div
        className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          isFleetManager
            ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
            : 'bg-slate-900 border-slate-800 text-slate-300'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              isFleetManager ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {isFleetManager ? 'FLT' : 'AUD'}
          </div>
          <div>
            <div className="font-bold flex items-center gap-2">
              <span>
                {isFleetManager
                  ? `Hak Akses Manajemen Armada & Koor Lapangan: ${currentUser.roleLabel}`
                  : 'Hak Akses: Monitoring Status Operasional Armada (Read-Only)'}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {isFleetManager
                ? 'Anda berwenang menambah/mengubah data armada Viar/Pickup, status kendaraan, jadwal servis, dan penugasan petugas.'
                : 'Menampilkan ketersediaan armada aktif dan data petugas pengangkut sampah desa.'}
            </p>
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Truck className="w-6 h-6 text-emerald-600" />
            <span>Manajemen Armada & Petugas Pengangkut</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Monitoring kondisi kendaraan pengangkut sampah, kapasitas bak, bahan bakar, dan kehadiran petugas di lapangan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFleetManager && (
            <button
              onClick={activeTab === 'VEHICLES' ? openAddVehicle : openAddCollector}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>{activeTab === 'VEHICLES' ? 'Tambah Armada' : 'Tambah Petugas'}</span>
            </button>
          )}

          {/* Tab Switch */}
          <div className="flex items-center gap-1 bg-slate-100 p-1.5 rounded-xl border border-slate-200 text-xs font-semibold overflow-x-auto custom-scroll max-w-full shrink-0 whitespace-nowrap">
            <button
              onClick={() => setActiveTab('VEHICLES')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 ${
                activeTab === 'VEHICLES' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Armada Kendaraan ({vehicles.length})
            </button>
            <button
              onClick={() => setActiveTab('STAFF')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 ${
                activeTab === 'STAFF' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Petugas Lapangan ({collectors.length})
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: ARMADA KENDARAAN */}
      {activeTab === 'VEHICLES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => {
            const loadPercent = v.capacityKg > 0 ? Math.min(100, Math.round((v.currentLoadKg / v.capacityKg) * 100)) : 0;
            return (
              <div
                key={v.id}
                className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between hover:shadow-md transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold bg-slate-100 px-2.5 py-1 rounded-lg text-slate-800">
                      {v.plateNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        v.status === 'ON_ROUTE' || v.status === 'ASSIGNED'
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : v.status === 'AVAILABLE'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-sm mt-3">{v.name}</h3>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Tipe: <strong>{v.type}</strong> • Driver: <strong>{v.driverName || 'Belum Ditugaskan'}</strong>
                  </div>

                  {/* Load Capacity Bar */}
                  <div className="mt-4 bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-slate-500 font-semibold">Beban Muatan Bak:</span>
                      <strong className="text-slate-800">
                        {v.currentLoadKg} / {v.capacityKg} kg ({loadPercent}%)
                      </strong>
                    </div>
                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-2 rounded-full ${
                          loadPercent > 80 ? 'bg-rose-500' : loadPercent > 50 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${loadPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Fuel & Odometer */}
                  <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
                      <Fuel className="w-4 h-4 text-amber-500" />
                      <div>
                        <span className="text-[10px] text-slate-400 block">Bahan Bakar:</span>
                        <strong className="text-slate-800">{v.fuelPercent}%</strong>
                      </div>
                    </div>

                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-blue-500" />
                      <div>
                        <span className="text-[10px] text-slate-400 block">Odometer:</span>
                        <strong className="text-slate-800">{v.odometerKm.toLocaleString('id-ID')} km</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-emerald-600 font-semibold">GPS Terkoneksi</span>
                  {isFleetManager && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditVehicle(v)}
                        className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => setDeleteConfirmVeh(v)}
                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: PETUGAS LAPANGAN / STAFF */}
      {activeTab === 'STAFF' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Daftar Petugas Pengangkut (Collector)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Evaluasi beban kerja merata, kepatuhan jadwal, dan penugasan armada lapangan.
              </p>
            </div>
            {isFleetManager && (
              <button
                onClick={openAddCollector}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Petugas</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {collectors.map((c) => {
              const assignedVeh = vehicles.find((v) => v.id === c.vehicleId);
              return (
                <div
                  key={c.id}
                  className={`rounded-2xl p-4 border flex flex-col justify-between hover:shadow-md transition text-xs ${
                    c.active ? 'bg-slate-50 border-slate-200' : 'bg-rose-50/40 border-rose-200 opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          c.attendanceStatus === 'ON_DUTY'
                            ? 'bg-amber-100 text-amber-800'
                            : c.attendanceStatus === 'PRESENT'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {c.attendanceStatus}
                      </span>

                      <span className="flex items-center gap-1 font-bold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{c.rating}</span>
                      </span>
                    </div>

                    <h3 className="font-bold text-slate-900 text-sm mt-2">{c.name}</h3>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-slate-400" />
                      <span>{c.phone}</span>
                    </p>

                    <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-1 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Armada:</span>
                        <strong className="text-slate-700 truncate">
                          {assignedVeh ? `${assignedVeh.plateNumber}` : c.vehicleId || 'Cadangan'}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Pickup Hari Ini:</span>
                        <strong className="text-emerald-600">{c.completedTodayCount} Rumah</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Status Akun:</span>
                        <strong className={c.active ? 'text-emerald-700' : 'text-rose-600'}>
                          {c.active ? 'Aktif' : 'Nonaktif'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-2 border-t border-slate-200/80">
                    {isFleetManager ? (
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          onClick={() => openEditCollector(c)}
                          className="flex-1 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-lg font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => setDeleteConfirmCol(c)}
                          className="py-1.5 px-2.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg font-bold flex items-center justify-center cursor-pointer"
                          title="Hapus Petugas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] bg-white px-2 py-1 rounded-lg border border-slate-200 text-slate-600 block text-center font-medium">
                        SLA Kepatuhan: 98.4%
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add / Edit Vehicle Modal */}
      {vehModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingVeh ? `Edit Armada: ${editingVeh.plateNumber}` : 'Tambah Armada Baru'}
              </h3>
              <button
                onClick={() => setVehModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVehicle} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Nomor Polisi / Plat:</label>
                  <input
                    type="text"
                    required
                    value={vehPlate}
                    onChange={(e) => setVehPlate(e.target.value)}
                    placeholder="D 4451 SKM"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Status Operasional:</label>
                  <select
                    value={vehStatus}
                    onChange={(e) => setVehStatus(e.target.value as VehicleStatus)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-semibold"
                  >
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="ON_ROUTE">ON_ROUTE</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                    <option value="ASSIGNED">ASSIGNED</option>
                    <option value="FULL">FULL</option>
                    <option value="BROKEN">BROKEN</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama / Unit Armada:</label>
                <input
                  type="text"
                  required
                  value={vehName}
                  onChange={(e) => setVehName(e.target.value)}
                  placeholder="Viar Karya 200L - Unit 04"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tipe Kendaraan:</label>
                  <select
                    value={vehType}
                    onChange={(e) => setVehType(e.target.value as Vehicle['type'])}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  >
                    <option value="Motor Roda Tiga">Motor Roda Tiga</option>
                    <option value="Pick-up">Pick-up</option>
                    <option value="Dump Truck">Dump Truck</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Driver / Sopir:</label>
                  <input
                    type="text"
                    value={vehDriver}
                    onChange={(e) => setVehDriver(e.target.value)}
                    placeholder="Nama Petugas"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kapasitas Bak (kg):</label>
                  <input
                    type="number"
                    min={50}
                    required
                    value={vehCapacity}
                    onChange={(e) => setVehCapacity(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Muatan Saat Ini (kg):</label>
                  <input
                    type="number"
                    min={0}
                    value={vehLoad}
                    onChange={(e) => setVehLoad(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">BBM / Baterai (%):</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={vehFuel}
                    onChange={(e) => setVehFuel(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Odometer (km):</label>
                  <input
                    type="number"
                    min={0}
                    value={vehOdo}
                    onChange={(e) => setVehOdo(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setVehModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  {editingVeh ? 'Simpan Perubahan' : 'Tambahkan Armada'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Vehicle Confirmation */}
      {deleteConfirmVeh && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-900">Hapus Armada Kendaraan?</h3>
            <p className="text-xs text-slate-600 mt-1.5">
              Yakin ingin menghapus armada <strong>{deleteConfirmVeh.plateNumber}</strong> ({deleteConfirmVeh.name})?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmVeh(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  deleteVehicle(deleteConfirmVeh.id);
                  triggerToast(`Armada ${deleteConfirmVeh.plateNumber} berhasil dihapus.`);
                  setDeleteConfirmVeh(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Collector Modal */}
      {colModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingCol ? `Edit Petugas: ${editingCol.name}` : 'Tambah Petugas Pengangkut'}
              </h3>
              <button
                onClick={() => setColModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCollector} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama Petugas:</label>
                <input
                  type="text"
                  required
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="Asep Supriatna"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nomor HP / WhatsApp:</label>
                <input
                  type="text"
                  required
                  value={colPhone}
                  onChange={(e) => setColPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kehadiran:</label>
                  <select
                    value={colAttendance}
                    onChange={(e) => setColAttendance(e.target.value as Collector['attendanceStatus'])}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-semibold"
                  >
                    <option value="PRESENT">PRESENT</option>
                    <option value="ON_DUTY">ON_DUTY</option>
                    <option value="OFF">OFF</option>
                    <option value="LEAVE">LEAVE</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Penugasan Armada:</label>
                  <select
                    value={colVehicleId}
                    onChange={(e) => setColVehicleId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  >
                    <option value="">Cadangan (Tanpa Unit)</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plateNumber} - {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={colActive}
                  onChange={(e) => setColActive(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                <span className="font-semibold text-slate-700">Petugas Aktif Bertugas</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setColModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  {editingCol ? 'Simpan Perubahan' : 'Tambahkan Petugas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Collector Confirmation */}
      {deleteConfirmCol && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-900">Hapus Data Petugas?</h3>
            <p className="text-xs text-slate-600 mt-1.5">
              Hapus petugas <strong>{deleteConfirmCol.name}</strong> dari daftar petugas lapangan TPS 3R?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmCol(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  deleteCollector(deleteConfirmCol.id);
                  triggerToast(`Petugas ${deleteConfirmCol.name} berhasil dihapus.`);
                  setDeleteConfirmCol(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
