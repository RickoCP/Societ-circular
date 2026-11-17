/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Award,
  BarChart3,
  CheckCircle,
  FileText,
  Trophy,
} from 'lucide-react';

export const AnalyticsView: React.FC = () => {
  const {
    diversionRate,
    households,
    requests,
    weighings,
    inventory,
    batches,
    residueTransfers,
    cashflow,
    materialSales,
  } = useApp();
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  // Dynamic Waste Composition from weighings, batches, inventory, residueTransfers
  const composition = useMemo(() => {
    const organicWeighed = weighings
      .filter((w) => w.wasteType === 'ORGANIC')
      .reduce((sum, w) => sum + w.netKg, 0);
    const organicBatch = batches
      .filter((b) => b.method === 'COMPOST_AEROBIC' || b.method === 'MAGGOT_BSF')
      .reduce((sum, b) => sum + b.outputKg, 0);
    const organicKg = organicWeighed + organicBatch + 1240;

    const recyclableKg = inventory
      .filter((i) => i.category === 'PLASTIC' || i.category === 'PAPER' || i.category === 'METAL' || i.category === 'GLASS')
      .reduce((sum, i) => sum + i.currentStockKg, 0);

    const residueWeighed = weighings
      .filter((w) => w.wasteType === 'RESIDUE')
      .reduce((sum, w) => sum + w.netKg, 0);
    const residueBatch = batches.reduce((sum, b) => sum + b.residueKg, 0);
    const transferred = residueTransfers.reduce((sum, t) => sum + t.weightKg, 0);
    const residueKg = Math.max(0, 1037 + residueWeighed + residueBatch - transferred);

    const total = organicKg + recyclableKg + residueKg || 1;
    return {
      organicPct: ((organicKg / total) * 100).toFixed(1),
      recyclablePct: ((recyclableKg / total) * 100).toFixed(1),
      residuePct: ((residueKg / total) * 100).toFixed(1),
    };
  }, [weighings, batches, inventory, residueTransfers]);

  // Dynamic Leaderboard RT/RW computed from households & requests
  const rtPerformanceData = useMemo(() => {
    const groups = new Map<
      string,
      { rt: string; rw: string; householdsCount: number; activeCount: number; scoreSum: number; reqsCount: number; contaminatedCount: number; residueReqCount: number }
    >();

    households.forEach((hh) => {
      const key = `${hh.rt}|${hh.rw}`;
      const existing = groups.get(key) || {
        rt: hh.rt,
        rw: hh.rw,
        householdsCount: 0,
        activeCount: 0,
        scoreSum: 0,
        reqsCount: 0,
        contaminatedCount: 0,
        residueReqCount: 0,
      };
      existing.householdsCount += 1;
      if (hh.active) existing.activeCount += 1;
      existing.scoreSum += hh.wasteScore;
      groups.set(key, existing);
    });

    requests.forEach((req) => {
      const key = `${req.rt}|${req.rw}`;
      const g = groups.get(key);
      if (!g) return;
      g.reqsCount += 1;
      if (
        req.sortingRating === 'CONTAMINATED' ||
        req.sortingRating === 'UNSORTED' ||
        (req.contaminations && req.contaminations.length > 0)
      ) {
        g.contaminatedCount += 1;
      }
      if (req.wasteType === 'RESIDUE') {
        g.residueReqCount += 1;
      }
    });

    const rows = Array.from(groups.values()).map((g) => {
      const avgScore = g.householdsCount > 0 ? g.scoreSum / g.householdsCount : 75;
      const participationRate = Math.min(
        100,
        Math.round((g.activeCount / Math.max(1, g.householdsCount)) * 85 + Math.min(15, g.reqsCount * 3))
      );
      const sortingComplianceRate = Math.round(avgScore);
      const residueRate = Math.max(
        8,
        Math.round((100 - avgScore) * 1.15 * 10 + (g.residueReqCount * 20)) / 10
      );
      const contaminationRate =
        g.reqsCount > 0
          ? Math.round(((g.contaminatedCount / g.reqsCount) * 40 + (100 - avgScore) * 0.25) * 10) / 10
          : Math.round((100 - avgScore) * 0.35 * 10) / 10;

      const compositeScore = sortingComplianceRate * 0.5 + participationRate * 0.3 - residueRate * 0.2;
      return {
        rt: g.rt,
        rw: g.rw,
        participationRate,
        sortingComplianceRate,
        residueRate,
        contaminationRate,
        compositeScore,
      };
    });

    rows.sort((a, b) => b.compositeScore - a.compositeScore);

    return rows.map((row, idx) => {
      const rank = idx + 1;
      const badge =
        rank === 1
          ? 'Juara 1 Zero-Waste Champion'
          : rank === 2
          ? 'Juara 2 Konsistensi Pemilahan'
          : rank === 3
          ? 'Juara 3 Bank Sampah Teraktif'
          : rank <= 5
          ? 'Gold Level'
          : rank <= 7
          ? 'Silver Level'
          : 'Perlu Pendampingan RT';
      return { ...row, rank, badge };
    });
  }, [households, requests]);

  const buildCsvContent = (reportName: string): string => {
    const escapeCell = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    if (reportName.includes('Keuangan')) {
      const headers = ['Tanggal', 'Referensi', 'Tipe', 'Kategori', 'Uraian', 'Nominal (Rp)'];
      const rows = cashflow.map((c) => [c.date, c.referenceNo || '-', c.type, c.category, c.title, c.amountRp]);
      return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    }
    if (reportName.includes('Off-taker')) {
      const headers = ['ID', 'Tanggal', 'Off-taker', 'Material', 'Berat (kg)', 'Total (Rp)', 'Margin (Rp)'];
      const rows =
        materialSales.length > 0
          ? materialSales.map((s) => [s.id, s.transactionDate, s.offtakerName, s.materialName, s.weightKg, s.totalSaleRp, s.marginRp])
          : inventory.map((i) => [i.id, new Date().toISOString().split('T')[0], i.locationBin, i.name, i.currentStockKg, i.currentStockKg * i.estSalesPrice, 0]);
      return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    }
    if (reportName.includes('Diversion') || reportName.includes('Bulanan')) {
      const headers = ['Peringkat', 'RT', 'RW', 'Kategori', 'Partisipasi (%)', 'Kepatuhan Pilah (%)', 'Rasio Residu (%)', 'Kontaminasi (%)'];
      const rows = rtPerformanceData.map((r) => [
        r.rank,
        r.rt,
        r.rw,
        r.badge,
        r.participationRate,
        r.sortingComplianceRate,
        r.residueRate,
        r.contaminationRate,
      ]);
      return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    }
    const headers = ['Waktu Timbang', 'Plat Armada', 'Driver', 'Zona', 'Jenis Sampah', 'Gross (kg)', 'Tare (kg)', 'Netto (kg)'];
    const rows = weighings.map((w) => [w.weighedAt, w.vehiclePlate, w.collectorName, w.routeZone, w.wasteType, w.grossKg, w.tareKg, w.netKg]);
    return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
  };

  const handleExport = (reportName: string, format: 'PDF' | 'EXCEL' | 'CSV') => {
    const slug = reportName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (format === 'CSV' || format === 'EXCEL') {
      const csv = '\uFEFF' + buildCsvContent(reportName);
      const ext = format === 'CSV' ? 'csv' : 'csv';
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadToast(`Laporan "${slug}.${ext}" berhasil diunduh.`);
    } else {
      window.print();
      setDownloadToast(`Siapkan pencetakan / simpan PDF untuk "${reportName}".`);
    }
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
            <span>Analitik, Leaderboard RT/RW &amp; Laporan Ekspor</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Evaluasi Waste Diversion Rate, perbandingan partisipasi warga antar-RT, dan download laporan operasional.
          </p>
        </div>
      </div>

      {/* North Star Hero Metric */}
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
              Dihitung secara dinamis dari total fraksi organik terolah (kompos &amp; maggot) ditambah material anorganik daur ulang dibagi total sampah masuk ke TPS 3R.
            </p>
          </div>

          {/* Dynamic Visual Composition Meter */}
          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10 text-xs text-slate-200 space-y-2 min-w-[240px]">
            <div className="flex justify-between font-semibold">
              <span>Organik (Kompos &amp; Maggot):</span>
              <strong className="text-emerald-300">{composition.organicPct}%</strong>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Anorganik Daur Ulang:</span>
              <strong className="text-blue-300">{composition.recyclablePct}%</strong>
            </div>
            <div className="flex justify-between font-semibold text-rose-300">
              <span>Residu ke TPA (Harus Turun):</span>
              <strong>{composition.residuePct}%</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Gamification: Dynamic Leaderboard RT/RW */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>Leaderboard Kinerja Pemilahan Antar-RT (Dinamis)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Peringkat dihitung real-time dari data warga &amp; riwayat penjemputan: kepatuhan pilah, partisipasi, residu, dan kontaminasi.
            </p>
          </div>
        </div>

        {/* Mobile View: Leaderboard Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {rtPerformanceData.map((item) => (
            <div
              key={`${item.rt}-${item.rw}`}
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
                  key={`${item.rt}-${item.rw}`}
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

      {/* Ekspor Laporan Resmi */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-2">
          <FileText className="w-5 h-5 text-emerald-600" />
          <span>Pusat Ekspor Laporan Operasional &amp; Keuangan (PDF / Excel / CSV)</span>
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
                  onClick={() => handleExport(title, 'PDF')}
                  className="px-2.5 py-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  PDF
                </button>
                <button
                  onClick={() => handleExport(title, 'EXCEL')}
                  className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-[10px] font-bold cursor-pointer"
                >
                  Excel
                </button>
                <button
                  onClick={() => handleExport(title, 'CSV')}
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
