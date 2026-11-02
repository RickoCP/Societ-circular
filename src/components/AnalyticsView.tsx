/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Award,
  BarChart3,
  CheckCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Medal,
  PieChart,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';

export const AnalyticsView: React.FC = () => {
  const { diversionRate } = useApp();
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  // Leaderboard data for RT 01 to RT 10 based on lowest residue, high sorting, low contamination
  const rtPerformanceData = [
    {
      rt: 'RT 05',
      rw: 'RW 02',
      participationRate: 96,
      sortingComplianceRate: 95,
      residueRate: 14.2,
      contaminationRate: 3.1,
      rank: 1,
      badge: 'Juara 1 Zero-Waste Champion',
    },
    {
      rt: 'RT 01',
      rw: 'RW 01',
      participationRate: 92,
      sortingComplianceRate: 91,
      residueRate: 18.5,
      contaminationRate: 4.5,
      rank: 2,
      badge: 'Juara 2 Konsistensi Pemilahan',
    },
    {
      rt: 'RT 03',
      rw: 'RW 01',
      participationRate: 88,
      sortingComplianceRate: 89,
      residueRate: 21.0,
      contaminationRate: 5.2,
      rank: 3,
      badge: 'Juara 3 Bank Sampah Teraktif',
    },
    {
      rt: 'RT 04',
      rw: 'RW 02',
      participationRate: 85,
      sortingComplianceRate: 84,
      residueRate: 24.3,
      contaminationRate: 7.0,
      rank: 4,
      badge: 'Gold Level',
    },
    {
      rt: 'RT 06',
      rw: 'RW 02',
      participationRate: 82,
      sortingComplianceRate: 81,
      residueRate: 28.1,
      contaminationRate: 8.4,
      rank: 5,
      badge: 'Silver Level',
    },
    {
      rt: 'RT 02',
      rw: 'RW 01',
      participationRate: 76,
      sortingComplianceRate: 74,
      residueRate: 32.5,
      contaminationRate: 11.2,
      rank: 6,
      badge: 'Bronze Level',
    },
    {
      rt: 'RT 07',
      rw: 'RW 02',
      participationRate: 71,
      sortingComplianceRate: 70,
      residueRate: 36.8,
      contaminationRate: 14.5,
      rank: 7,
      badge: 'Perlu Edukasi Sortir',
    },
    {
      rt: 'RT 08',
      rw: 'RW 03',
      participationRate: 68,
      sortingComplianceRate: 66,
      residueRate: 39.4,
      contaminationRate: 17.2,
      rank: 8,
      badge: 'Perlu Edukasi Sortir',
    },
    {
      rt: 'RT 10',
      rw: 'RW 03',
      participationRate: 65,
      sortingComplianceRate: 62,
      residueRate: 42.1,
      contaminationRate: 19.8,
      rank: 9,
      badge: 'Intervensi Koordinator',
    },
    {
      rt: 'RT 09',
      rw: 'RW 03',
      participationRate: 60,
      sortingComplianceRate: 58,
      residueRate: 48.6,
      contaminationRate: 23.4,
      rank: 10,
      badge: 'Prioritas Pendampingan RT',
    },
  ];

  const handleSimulateExport = (reportName: string, format: 'PDF' | 'EXCEL' | 'CSV') => {
    setDownloadToast(`Laporan "${reportName}.${format.toLowerCase()}" berhasil diekspor.`);
    setTimeout(() => setDownloadToast(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {downloadToast && (
        <div className="bg-emerald-600 text-white p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{downloadToast}</span>
          </div>
          <button onClick={() => setDownloadToast(null)} className="text-xs bg-emerald-700 px-2.5 py-1 rounded-lg cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-emerald-600" />
            <span>Analitik, Leaderboard RT/RW & Laporan Ekspor</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Evaluasi Waste Diversion Rate, perbandingan partisipasi warga antar-RT, dan download laporan operasional.
          </p>
        </div>
      </div>

      {/* North Star Hero Metric (Pasal 34) */}
      <div className="bg-gradient-to-r from-emerald-800 via-teal-900 to-slate-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-emerald-700/40 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <Award className="w-4 h-4 text-emerald-400" />
              <span>North Star Metric Utama</span>
            </div>
            <div className="flex items-baseline gap-3 mt-2">
              <h2 className="text-4xl sm:text-5xl font-black text-white">{diversionRate}%</h2>
              <span className="text-sm sm:text-base font-semibold text-emerald-300">
                Sampah Teralihkan dari TPA (Zero-Waste Target 70%)
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-2 max-w-xl">
              Dihitung dari total fraksi organik yang diolah menjadi pupuk kompos & maggot ditambah material anorganik yang terserap daur ulang industri dibagi total sampah masuk ke TPS 3R.
            </p>
          </div>

          {/* Mini Visual Meter */}
          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10 text-xs text-slate-200 space-y-2 min-w-[240px]">
            <div className="flex justify-between font-semibold">
              <span>Organik (Kompos & Maggot):</span>
              <strong className="text-emerald-300">54.0%</strong>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Anorganik Daur Ulang:</span>
              <strong className="text-blue-300">8.4%</strong>
            </div>
            <div className="flex justify-between font-semibold text-rose-300">
              <span>Residu ke TPA (Harus Turun):</span>
              <strong>37.6%</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Gamification: Leaderboard RT/RW (Pasal 27 & 28) */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>Leaderboard Kinerja Pemilahan Antar-RT</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Peringkat dinilai berdasarkan: Residu Paling Sedikit, Kepatuhan Pemilahan Organik, dan Kontaminasi Terendah.
            </p>
          </div>
        </div>

        {/* Mobile View: Leaderboard Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {rtPerformanceData.map((item) => (
            <div
              key={item.rt}
              className={`py-3.5 space-y-2.5 rounded-2xl p-3 ${
                item.rank === 1 ? 'bg-amber-50/50 border border-amber-200/60 mb-2' : ''
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {item.rank === 1 ? (
                    <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black inline-flex items-center justify-center text-xs shadow">
                      1
                    </span>
                  ) : item.rank === 2 ? (
                    <span className="w-6 h-6 rounded-full bg-slate-300 text-slate-800 font-black inline-flex items-center justify-center text-xs">
                      2
                    </span>
                  ) : item.rank === 3 ? (
                    <span className="w-6 h-6 rounded-full bg-amber-700 text-white font-black inline-flex items-center justify-center text-xs">
                      3
                    </span>
                  ) : (
                    <span className="w-6 h-6 font-bold text-slate-500 inline-flex items-center justify-center text-xs">
                      #{item.rank}
                    </span>
                  )}
                  <div>
                    <span className="font-bold text-slate-900 text-sm">{item.rt}</span>
                    <span className="text-slate-500 text-xs ml-1">({item.rw})</span>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                    item.rank <= 3
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : item.rank <= 6
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {item.badge}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-400 block">Kepatuhan Pilah:</span>
                  <strong className="text-emerald-700 text-sm font-black">{item.sortingComplianceRate}%</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Partisipasi Warga:</span>
                  <strong className="text-slate-800 text-sm font-black">{item.participationRate}%</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Rasio Residu TPA:</span>
                  <strong className="text-slate-900 font-bold">{item.residueRate}%</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Tingkat Kontaminasi:</span>
                  <strong className="text-rose-600 font-bold">{item.contaminationRate}%</strong>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop & Tablet View: Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[650px]">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
              <tr>
                <th className="p-3 text-center">Peringkat</th>
                <th className="p-3">Wilayah RT / RW</th>
                <th className="p-3">Status Kategori</th>
                <th className="p-3 text-center">Partisipasi Warga</th>
                <th className="p-3 text-center">Kepatuhan Pemilahan</th>
                <th className="p-3 text-center">Rasio Residu (Makin Rendah Makin Baik)</th>
                <th className="p-3 text-center">Tingkat Kontaminasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {rtPerformanceData.map((item) => (
                <tr
                  key={item.rt}
                  className={`hover:bg-slate-50/80 transition ${
                    item.rank === 1 ? 'bg-amber-50/40 font-semibold' : ''
                  }`}
                >
                  <td className="p-3 text-center">
                    {item.rank === 1 ? (
                      <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black inline-flex items-center justify-center text-xs shadow">
                        1
                      </span>
                    ) : item.rank === 2 ? (
                      <span className="w-6 h-6 rounded-full bg-slate-300 text-slate-800 font-black inline-flex items-center justify-center text-xs">
                        2
                      </span>
                    ) : item.rank === 3 ? (
                      <span className="w-6 h-6 rounded-full bg-amber-700 text-white font-black inline-flex items-center justify-center text-xs">
                        3
                      </span>
                    ) : (
                      <span className="font-bold text-slate-500">{item.rank}</span>
                    )}
                  </td>
                  <td className="p-3">
                    <span className="font-bold text-slate-900">{item.rt}</span>
                    <span className="text-slate-500 ml-1">({item.rw})</span>
                  </td>
                  <td className="p-3">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        item.rank <= 3
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : item.rank <= 6
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {item.badge}
                    </span>
                  </td>
                  <td className="p-3 text-center font-bold text-slate-800">{item.participationRate}%</td>
                  <td className="p-3 text-center font-bold text-emerald-600">{item.sortingComplianceRate}%</td>
                  <td className="p-3 text-center font-bold text-slate-900">
                    <span className={item.residueRate < 20 ? 'text-emerald-600' : 'text-slate-800'}>
                      {item.residueRate}%
                    </span>
                  </td>
                  <td className="p-3 text-center font-bold text-rose-600">{item.contaminationRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ekspor Laporan Resmi (Pasal 51) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-2">
          <FileText className="w-5 h-5 text-emerald-600" />
          <span>Pusat Ekspor Laporan Operasional & Keuangan (PDF / Excel / CSV)</span>
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Ekspor laporan terverifikasi untuk audit Dinas Lingkungan Hidup, pertanggungjawaban Kepala Desa, dan rapat KSM.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            'Laporan Operasional Harian (Daily)',
            'Laporan Pengambilan Mingguan (Weekly)',
            'Laporan Bulanan TPS 3R Sukamaju',
            'Laporan Pengalihan Sampah (Diversion Rate)',
            'Laporan Keuangan & Iuran Nasabah',
            'Laporan Penjualan Off-taker & Gudang',
          ].map((title, i) => (
            <div
              key={i}
              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between"
            >
              <div>
                <span className="font-bold text-slate-900 block">{title}</span>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Periode: Oktober - November 2026</span>
              </div>
              <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-slate-200">
                <button
                  onClick={() => handleSimulateExport(title, 'PDF')}
                  className="px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  PDF
                </button>
                <button
                  onClick={() => handleSimulateExport(title, 'EXCEL')}
                  className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  Excel
                </button>
                <button
                  onClick={() => handleSimulateExport(title, 'CSV')}
                  className="px-2.5 py-1 bg-slate-200 text-slate-700 hover:bg-slate-300 rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  CSV
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
