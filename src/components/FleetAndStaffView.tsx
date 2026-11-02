/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { VehicleStatus } from '../types';
import {
  AlertCircle,
  BatteryCharging,
  CheckCircle,
  Fuel,
  Gauge,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
  Truck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';

export const FleetAndStaffView: React.FC = () => {
  const { currentUser, vehicles, collectors } = useApp();
  const [activeTab, setActiveTab] = useState<'VEHICLES' | 'STAFF'>('VEHICLES');

  const isFleetManager = ['FIELD_COORDINATOR', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);

  return (
    <div className="space-y-6">
      {/* Role Authorization Status Banner */}
      <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        isFleetManager
          ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
          : 'bg-slate-900 border-slate-800 text-slate-300'
      }`}>
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
            isFleetManager ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'
          }`}>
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
                ? 'Anda berwenang mengawasi ritasi armada Viar/Tossa/Pickup, kondisi baterai/BBM, jadwal servis, dan penugasan sopir.'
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

      {/* TAB 1: ARMADA KENDARAAN (Pasal 31) */}
      {activeTab === 'VEHICLES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => {
            const loadPercent = Math.min(100, Math.round((v.currentLoadKg / v.capacityKg) * 100));
            return (
              <div
                key={v.id}
                className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between hover:shadow-md transition"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold bg-slate-100 px-2.5 py-1 rounded-lg text-slate-800">
                      {v.plateNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        v.status === 'ON_ROUTE'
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

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Lokasi GPS Aktif</span>
                  <span className="text-emerald-600 font-semibold">Terkoneksi</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: PETUGAS LAPANGAN / STAFF (Pasal 32) */}
      {activeTab === 'STAFF' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">Daftar Petugas Pengangkut (Collector)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluasi beban kerja merata, kepatuhan jadwal, dan rating kepuasan pelayanan warga (tanpa sistem ranking pemicu bahaya berkendara).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {collectors.map((c) => (
              <div
                key={c.id}
                className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-col justify-between hover:shadow-md transition text-xs"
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
                    <div className="flex justify-between">
                      <span className="text-slate-400">Armada Ditugaskan:</span>
                      <strong className="text-slate-700">{c.vehicleId || 'Cadangan'}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Pickup Selesai Hari Ini:</span>
                      <strong className="text-emerald-600">{c.completedTodayCount} Rumah</strong>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-2 border-t border-slate-200/80">
                  <span className="text-[10px] bg-white px-2 py-1 rounded-lg border border-slate-200 text-slate-600 block text-center font-medium">
                    SLA Kepatuhan: 98.4%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
