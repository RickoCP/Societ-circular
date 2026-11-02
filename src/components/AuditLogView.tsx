/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowRight,
  CheckCircle,
  Clock,
  Database,
  History,
  Lock,
  Search,
  Shield,
  Truck,
  UserCheck,
} from 'lucide-react';

export const AuditLogView: React.FC = () => {
  const { auditLogs } = useApp();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <History className="w-6 h-6 text-emerald-600" />
          <span>Jejak Audit & Ketertelusuran Aliran Sampah (Traceability)</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Audit log lengkap (Who, What, When) untuk memastikan integritas data penimbangan, perubahan saldo, dan alur sampah dari rumah hingga pabrik.
        </p>
      </div>

      {/* Visual Waste Traceability Pipeline (Pasal 50) */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 shadow-xl">
        <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400 mb-2">
          End-to-End Waste Traceability Pipeline
        </h2>
        <p className="text-xs text-slate-400 mb-5">
          Setiap kilogram sampah dapat ditelusuri riwayat asalnya dari rumah warga hingga produk akhir:
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center text-xs">
          <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">1. Sumber</span>
            <strong className="text-emerald-400 block mt-1">Household</strong>
            <span className="text-[10px] text-slate-400">QR Code</span>
          </div>

          <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">2. Penjemputan</span>
            <strong className="text-blue-400 block mt-1">Collector</strong>
            <span className="text-[10px] text-slate-400">Geofence GPS</span>
          </div>

          <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">3. Armada</span>
            <strong className="text-amber-400 block mt-1">Route & Truck</strong>
            <span className="text-[10px] text-slate-400">Viar / Pick-up</span>
          </div>

          <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">4. Timbang TPS</span>
            <strong className="text-teal-400 block mt-1">Gross - Tare</strong>
            <span className="text-[10px] text-slate-400">Berat Netto</span>
          </div>

          <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">5. Pemrosesan</span>
            <strong className="text-purple-400 block mt-1">Batching</strong>
            <span className="text-[10px] text-slate-400">Kompos / Maggot</span>
          </div>

          <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">6. Inventori</span>
            <strong className="text-indigo-400 block mt-1">Gudang TPS</strong>
            <span className="text-[10px] text-slate-400">Stok Kg</span>
          </div>

          <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700">
            <span className="text-[10px] text-slate-400 font-bold block">7. Hilir</span>
            <strong className="text-emerald-400 block mt-1">Off-taker / TPA</strong>
            <span className="text-[10px] text-slate-400">Recycle & Residu</span>
          </div>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 mb-4">Catatan Aktivitas Sistem (Audit Trail)</h2>

        {/* Mobile View: Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-slate-400">
                  {new Date(log.timestamp).toLocaleString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                  {log.actorRole}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs">{log.actorName}</span>
                <span className="font-mono font-bold text-xs text-emerald-700">{log.action}</span>
              </div>
              <div className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <div className="font-mono text-[10px] text-slate-400 mb-1 font-semibold">{log.targetEntity}</div>
                <div>{log.details}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop & Tablet View: Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[650px]">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
              <tr>
                <th className="p-3">Waktu</th>
                <th className="p-3">Pelaku (Who)</th>
                <th className="p-3">Peran</th>
                <th className="p-3">Aksi (Action)</th>
                <th className="p-3">Target Entitas</th>
                <th className="p-3">Detail Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80">
                  <td className="p-3 text-slate-500 font-mono">
                    {new Date(log.timestamp).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>
                  <td className="p-3 font-bold text-slate-900">{log.actorName}</td>
                  <td className="p-3">
                    <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                      {log.actorRole}
                    </span>
                  </td>
                  <td className="p-3 font-mono font-bold text-emerald-700">{log.action}</td>
                  <td className="p-3 text-slate-600 font-mono text-[11px]">{log.targetEntity}</td>
                  <td className="p-3 text-slate-800 max-w-md">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
