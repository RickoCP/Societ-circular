/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ComplaintTicket, TicketStatus } from '../types';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Clock,
  Filter,
  MessageSquare,
  Phone,
  Search,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';

export const ComplaintsView: React.FC = () => {
  const { currentUser, complaints, resolveComplaint, collectors } = useApp();

  const canResolveComplaint = ['FIELD_COORDINATOR', 'TPS_MANAGER', 'SUPER_ADMIN', 'VILLAGE_ADMIN'].includes(currentUser.role);
  const isCitizen = currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER';

  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [selectedTicket, setSelectedTicket] = useState<ComplaintTicket | null>(null);
  const [resolutionText, setResolutionText] = useState('');
  const [assignedStaff, setAssignedStaff] = useState('Rahmat Hidayat (Koor Lapangan)');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const filteredTickets = complaints.filter((t) => {
    if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;
    return true;
  });

  const handleResolveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;

    resolveComplaint(selectedTicket.id, resolutionText);
    setToastMsg(`Tiket ${selectedTicket.ticketNo} berhasil diselesaikan.`);
    setSelectedTicket(null);
    setResolutionText('');
    setTimeout(() => setToastMsg(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {toastMsg && (
        <div className="bg-emerald-600 text-white p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="text-xs bg-emerald-700 px-2.5 py-1 rounded-lg cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Role Authorization Status Banner */}
      <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        canResolveComplaint
          ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
          : 'bg-slate-900 border-slate-800 text-slate-300'
      }`}>
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
            canResolveComplaint ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'
          }`}>
            {canResolveComplaint ? 'SLA' : 'WRG'}
          </div>
          <div>
            <div className="font-bold flex items-center gap-2">
              <span>
                {canResolveComplaint
                  ? `Hak Akses Tindak Lanjut Keluhan: ${currentUser.roleLabel}`
                  : 'Hak Akses: Pemantauan Status Pengaduan Warga (Transparansi SLA)'}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {canResolveComplaint
                ? 'Anda berwenang menugaskan staf pengganti, menginvestigasi keterlambatan penjemputan, dan menyelesaikan tiket pengaduan.'
                : 'Status penanganan tiket disajikan secara terbuka untuk memastikan kepuasan layanan sampah desa.'}
            </p>
          </div>
        </div>

        {isCitizen && (
          <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-950/60 px-3 py-1.5 rounded-xl border border-emerald-800 shrink-0">
            Kirim keluhan baru via Portal Warga
          </span>
        )}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-rose-600" />
            <span>Layanan Pengaduan & Auto-Eskalasi SLA</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manajemen tiket keluhan warga dan eskalasi otomatis keterlambatan penjemputan sampah (&gt;24j, &gt;48j, &gt;72j).
          </p>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1 bg-slate-100 p-1.5 rounded-xl border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setFilterStatus('ALL')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
              filterStatus === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Semua ({complaints.length})
          </button>
          <button
            onClick={() => setFilterStatus('OPEN')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
              filterStatus === 'OPEN' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Terbuka ({complaints.filter((c) => c.status === 'OPEN').length})
          </button>
          <button
            onClick={() => setFilterStatus('RESOLVED')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
              filterStatus === 'RESOLVED' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Selesai ({complaints.filter((c) => c.status === 'RESOLVED').length})
          </button>
        </div>
      </div>

      {/* Ticket List */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-sm">
        {/* Mobile View: Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredTickets.map((ticket) => (
            <div key={ticket.id} className="py-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-xs text-rose-600">{ticket.ticketNo}</span>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                    ticket.status === 'OPEN'
                      ? 'bg-rose-100 text-rose-800 animate-pulse'
                      : ticket.status === 'ASSIGNED'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {ticket.status}
                </span>
              </div>
              <div>
                <div className="font-bold text-slate-900 text-sm">{ticket.householdName}</div>
                <div className="text-xs text-slate-500 mt-0.5">{ticket.householdAddress}</div>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-semibold">{ticket.category}</span>
                <span className="text-[11px] text-slate-400 font-mono">
                  {new Date(ticket.createdAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}
                </span>
              </div>
              <div className="pt-1">
                <button
                  onClick={() => setSelectedTicket(ticket)}
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-sm text-center"
                >
                  Detail & Solusi
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop & Tablet View: Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[650px]">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
              <tr>
                <th className="p-3">No. Tiket</th>
                <th className="p-3">Waktu</th>
                <th className="p-3">Pelapor / Rumah</th>
                <th className="p-3">Kategori Masalah</th>
                <th className="p-3">Prioritas</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filteredTickets.map((ticket) => (
                <tr key={ticket.id} className="hover:bg-slate-50/80 transition">
                  <td className="p-3 font-mono font-bold text-slate-900">{ticket.ticketNo}</td>
                  <td className="p-3 text-slate-500 font-mono">
                    {new Date(ticket.createdAt).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="p-3">
                    <div className="font-bold text-slate-900">{ticket.householdName}</div>
                    <div className="text-[10px] text-slate-400">{ticket.householdAddress}</div>
                  </td>
                  <td className="p-3 font-semibold text-slate-700">{ticket.category}</td>
                  <td className="p-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        ticket.priority === 'EMERGENCY'
                          ? 'bg-rose-100 text-rose-800'
                          : ticket.priority === 'HIGH'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {ticket.priority}
                    </span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        ticket.status === 'OPEN'
                          ? 'bg-rose-100 text-rose-800 animate-pulse'
                          : ticket.status === 'ASSIGNED'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {ticket.status}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => setSelectedTicket(ticket)}
                      className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-sm transition"
                    >
                      Detail & Solusi
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Resolution Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <span className="font-mono text-xs font-bold text-rose-600 block">
                  {selectedTicket.ticketNo}
                </span>
                <h3 className="font-bold text-slate-900 text-base">{selectedTicket.category}</h3>
              </div>
              <button
                onClick={() => setSelectedTicket(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="my-4 space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-semibold">Pelapor:</span>
                <strong className="text-slate-900 text-sm">{selectedTicket.householdName}</strong>
                <p className="text-slate-600 mt-0.5">{selectedTicket.householdAddress} ({selectedTicket.phone})</p>
              </div>

              <div>
                <span className="text-slate-400 block font-semibold">Deskripsi Keluhan:</span>
                <p className="text-slate-800 mt-1 bg-amber-50 p-3 rounded-xl border border-amber-200">
                  {selectedTicket.description}
                </p>
              </div>

              {selectedTicket.status !== 'RESOLVED' ? (
                canResolveComplaint ? (
                  <form onSubmit={handleResolveSubmit} className="space-y-3 pt-2">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Petugas Penindaklanjut:</label>
                      <select
                        value={assignedStaff}
                        onChange={(e) => setAssignedStaff(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                      >
                        <option value="Rahmat Hidayat (Koor Lapangan)">Rahmat Hidayat (Koor Lapangan)</option>
                        <option value="Budi Santoso (Viar 01)">Budi Santoso (Armada 01)</option>
                        <option value="Agus Pratama (Tossa 02)">Agus Pratama (Armada 02)</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Catatan Penyelesaian:</label>
                      <textarea
                        required
                        rows={3}
                        value={resolutionText}
                        onChange={(e) => setResolutionText(e.target.value)}
                        placeholder="Contoh: Telah dijemput khusus oleh Armada 02 pukul 14:15, warga terkonfirmasi puas..."
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(null)}
                        className="px-4 py-2 text-slate-600 hover:bg-slate-100 text-xs rounded-xl cursor-pointer text-center"
                      >
                        Tutup
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md text-center"
                      >
                        Selesaikan Tiket
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="pt-2 space-y-3">
                    <div className="bg-slate-100 border border-slate-200 p-3.5 rounded-xl text-xs text-slate-600 space-y-1">
                      <strong className="text-slate-800 block">Tiket Dalam Penanganan Tim Lapangan</strong>
                      <p>Koordinator Lapangan & Petugas Armada sedang menindaklanjuti laporan ini sesuai batas waktu SLA.</p>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(null)}
                        className="px-4 py-2 bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-xs text-emerald-800">
                  <div className="font-bold">Status: Tiket Sudah Diselesaikan</div>
                  <div className="mt-1">Catatan: {selectedTicket.resolutionNotes}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
