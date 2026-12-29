/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Printer,
  Trophy,
  X,
} from 'lucide-react';

const REPORT_CATALOG = [
  {
    id: 'daily',
    title: 'Laporan Operasional Harian (Daily)',
    shortLabel: 'Operasional TPS 3R',
    subtitle: 'Rekap penimbangan truk & operasional harian',
  },
  {
    id: 'weekly',
    title: 'Laporan Pengambilan Mingguan (Weekly)',
    shortLabel: 'Komposisi Sampah',
    subtitle: 'Distribusi organik, daur ulang & residu mingguan',
  },
  {
    id: 'monthly',
    title: 'Laporan Bulanan TPS 3R Sukamaju',
    shortLabel: 'Kinerja RT/RW',
    subtitle: 'Peringkat pemilahan & partisipasi seluruh wilayah',
  },
  {
    id: 'diversion',
    title: 'Laporan Pengalihan Sampah (Diversion Rate)',
    shortLabel: 'Partisipasi Warga',
    subtitle: 'Capaian pengurangan sampah ke TPA & kontaminasi',
  },
  {
    id: 'finance',
    title: 'Laporan Keuangan & Iuran Nasabah',
    shortLabel: 'Keuangan',
    subtitle: 'Buku kas masuk/keluar, OPEX & status iuran',
  },
  {
    id: 'offtaker',
    title: 'Laporan Penjualan Off-taker & Gudang',
    shortLabel: 'Kualitas Pemilahan',
    subtitle: 'Stok material daur ulang, penjualan & margin',
  },
] as const;

function formatDecimalId(val: number, digits = 1): string {
  const rounded = Number(val.toFixed(digits));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(digits).replace('.', ',');
}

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
  const [selectedRw, setSelectedRw] = useState<string>('ALL');
  const [showAllRegions, setShowAllRegions] = useState(false);
  const [reportInfoOpen, setReportInfoOpen] = useState(true);
  const [exportModalOpen, setExportModalOpen] = useState(false);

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
      .filter(
        (i) => i.category === 'PLASTIC' || i.category === 'PAPER' || i.category === 'METAL' || i.category === 'GLASS'
      )
      .reduce((sum, i) => sum + i.currentStockKg, 0);

    const residueWeighed = weighings
      .filter((w) => w.wasteType === 'RESIDUE')
      .reduce((sum, w) => sum + w.netKg, 0);
    const residueBatch = batches.reduce((sum, b) => sum + b.residueKg, 0);
    const transferred = residueTransfers.reduce((sum, t) => sum + t.weightKg, 0);
    const residueKg = Math.max(0, 1037 + residueWeighed + residueBatch - transferred);

    const total = organicKg + recyclableKg + residueKg || 1;
    const organicNum = (organicKg / total) * 100;
    const recyclableNum = (recyclableKg / total) * 100;
    const residueNum = (residueKg / total) * 100;

    return {
      organicNum,
      recyclableNum,
      residueNum,
      organicPct: formatDecimalId(organicNum, 1),
      recyclablePct: formatDecimalId(recyclableNum, 1),
      residuePct: formatDecimalId(residueNum, 1),
    };
  }, [weighings, batches, inventory, residueTransfers]);

  // Dynamic Leaderboard RT/RW computed from households & requests
  const rtPerformanceData = useMemo(() => {
    const groups = new Map<
      string,
      {
        rt: string;
        rw: string;
        householdsCount: number;
        activeCount: number;
        scoreSum: number;
        reqsCount: number;
        contaminatedCount: number;
        residueReqCount: number;
      }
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
        Math.round((100 - avgScore) * 1.15 * 10 + g.residueReqCount * 20) / 10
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

  // Available RW options for dropdown
  const availableRws = useMemo(() => {
    const set = new Set<string>();
    rtPerformanceData.forEach((r) => set.add(r.rw));
    return Array.from(set).sort();
  }, [rtPerformanceData]);

  // Filtered leaderboard by selected RW (preserving rank inside view)
  const filteredLeaderboard = useMemo(() => {
    const list =
      selectedRw === 'ALL' ? rtPerformanceData : rtPerformanceData.filter((r) => r.rw === selectedRw);
    return list.map((item, idx) => ({
      ...item,
      displayRank: idx + 1,
    }));
  }, [rtPerformanceData, selectedRw]);

  const visibleLeaderboard = showAllRegions ? filteredLeaderboard : filteredLeaderboard.slice(0, 5);
  const podiumFirst = filteredLeaderboard[0];
  const podiumSecond = filteredLeaderboard[1];
  const podiumThird = filteredLeaderboard[2];

  // Diversion donut ring math
  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedDiversion = Math.min(100, Math.max(0, diversionRate));
  const ringOffset = ringCircumference * (1 - clampedDiversion / 100);
  const targetProgressPct = Math.min(100, Math.round((clampedDiversion / 70) * 100));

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
          ? materialSales.map((s) => [
              s.id,
              s.transactionDate,
              s.offtakerName,
              s.materialName,
              s.weightKg,
              s.totalSaleRp,
              s.marginRp,
            ])
          : inventory.map((i) => [
              i.id,
              new Date().toISOString().split('T')[0],
              i.locationBin,
              i.name,
              i.currentStockKg,
              i.currentStockKg * i.estSalesPrice,
              0,
            ]);
      return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    }
    if (reportName.includes('Diversion') || reportName.includes('Bulanan')) {
      const headers = [
        'Peringkat',
        'RT',
        'RW',
        'Kategori',
        'Partisipasi (%)',
        'Kepatuhan Pilah (%)',
        'Rasio Residu (%)',
        'Kontaminasi (%)',
      ];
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
    const headers = [
      'Waktu Timbang',
      'Plat Armada',
      'Driver',
      'Zona',
      'Jenis Sampah',
      'Gross (kg)',
      'Tare (kg)',
      'Netto (kg)',
    ];
    const rows = weighings.map((w) => [
      w.weighedAt,
      w.vehiclePlate,
      w.collectorName,
      w.routeZone,
      w.wasteType,
      w.grossKg,
      w.tareKg,
      w.netKg,
    ]);
    return [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
  };

  const handleExport = (reportName: string, format: 'PDF' | 'EXCEL' | 'CSV') => {
    const slug = reportName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (format === 'CSV' || format === 'EXCEL') {
      const csv = '\uFEFF' + buildCsvContent(reportName);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadToast(`Laporan "${slug}.csv" berhasil diunduh.`);
    } else {
      window.print();
      setDownloadToast(`Siapkan pencetakan / simpan PDF untuk "${reportName}".`);
    }
    setTimeout(() => setDownloadToast(null), 4000);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Toast */}
      {downloadToast && (
        <div className="bg-[#029459] text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#A7F3D0] shrink-0" />
            <span className="truncate">{downloadToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setDownloadToast(null)}
            className="text-xs bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Compact Top Header */}
      <div className="flex items-start gap-2.5">
        <BarChart3 className="w-6 h-6 text-[#029459] shrink-0 mt-1" />
        <div className="min-w-0">
          <h1 className="text-[20px] sm:text-2xl font-extrabold text-[#0E1E19] tracking-tight leading-tight">
            Analitik &amp; Leaderboard
          </h1>
          <p className="text-xs sm:text-sm text-[#546B62] mt-0.5">Kinerja pengelolaan sampah</p>
        </div>
      </div>

      {/* Hero: Diversion Ring + Waste Composition */}
      <div className="bg-gradient-to-br from-[#064E31] via-[#043D26] to-[#022E1C] text-white rounded-3xl p-4 sm:p-6 shadow-[0_6px_20px_rgba(3,56,34,0.18)]">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
          {/* Left: Diversion Rate Donut + Target 70% */}
          <div className="sm:col-span-5 flex flex-col items-center">
            <div className="relative w-32 h-32 sm:w-36 sm:h-36">
              <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.15)"
                  strokeWidth="9"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke="#3EE88A"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3.5">
                <span className="text-xl sm:text-[26px] font-black tracking-tight leading-none tabular-nums">
                  {formatDecimalId(diversionRate, 1)}%
                </span>
                <span className="text-[9.5px] sm:text-[11px] text-[#CBEAD9] leading-tight mt-1 font-medium">
                  Sampah teralihkan dari TPA
                </span>
              </div>
            </div>

            <div className="w-full max-w-[220px] flex items-center gap-2 mt-3">
              <span className="text-[11px] font-bold bg-white/12 text-[#D5F6E3] px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0">
                Target 70%
              </span>
              <div className="flex-1 h-2.5 rounded-full bg-white/15 overflow-hidden border border-white/15">
                <div
                  className="h-full rounded-full bg-[#4ADE80] transition-all duration-300"
                  style={{ width: `${targetProgressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right: Komposisi Sampah */}
          <div className="sm:col-span-7 sm:border-l sm:border-white/15 sm:pl-6 pt-4 sm:pt-0 border-t sm:border-t-0 border-white/12">
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">Komposisi Sampah</h2>
            <p className="mt-1 inline-block rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[11px] font-semibold text-amber-100">
              Data Simulasi Demo — konstanta demo bukan sumber MRV SOCIET Carbon
            </p>

            {/* Stacked Composition Pill Bar */}
            <div className="w-full h-5 rounded-full bg-white/15 border border-white/25 overflow-hidden flex mt-3">
              <div
                className="h-full bg-[#5EE254] transition-all duration-300"
                style={{ width: `${composition.organicNum}%` }}
                title={`Organik ${composition.organicPct}%`}
              />
              <div
                className="h-full bg-[#3898FF] transition-all duration-300"
                style={{ width: `${composition.recyclableNum}%` }}
                title={`Daur ulang ${composition.recyclablePct}%`}
              />
              <div
                className="h-full bg-[#A8B4AF] transition-all duration-300"
                style={{ width: `${composition.residueNum}%` }}
                title={`Residu ${composition.residuePct}%`}
              />
            </div>

            {/* Legend Breakdown */}
            <div className="mt-4 space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2.5 text-[#E5F7EE] font-medium">
                  <span className="w-3.5 h-3.5 rounded bg-[#5EE254] shrink-0" />
                  <span>Organik</span>
                </span>
                <strong className="font-extrabold text-white tabular-nums">{composition.organicPct}%</strong>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2.5 text-[#E5F7EE] font-medium">
                  <span className="w-3.5 h-3.5 rounded bg-[#3898FF] shrink-0" />
                  <span>Daur ulang</span>
                </span>
                <strong className="font-extrabold text-white tabular-nums">{composition.recyclablePct}%</strong>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2.5 text-[#E5F7EE] font-medium">
                  <span className="w-3.5 h-3.5 rounded bg-[#A8B4AF] shrink-0" />
                  <span>Residu</span>
                </span>
                <strong className="font-extrabold text-white tabular-nums">{composition.residuePct}%</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Leaderboard RT/RW Card */}
      <div className="bg-white rounded-2xl border border-[#E2EBE7] shadow-[0_2px_10px_rgba(10,36,24,0.03)] p-4 sm:p-5 space-y-4">
        {/* Header & RW Dropdown */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-[#E09F00] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight leading-snug">
                Leaderboard RT/RW
              </h2>
              <p className="text-xs text-[#647B72] tabular-nums">{filteredLeaderboard.length} wilayah</p>
            </div>
          </div>

          <select
            value={selectedRw}
            onChange={(e) => {
              setSelectedRw(e.target.value);
              setShowAllRegions(false);
            }}
            aria-label="Filter wilayah RW"
            className="min-h-[38px] bg-[#FAFDFB] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 text-xs sm:text-sm font-bold text-[#1E352D] outline-none cursor-pointer shrink-0"
          >
            <option value="ALL">Semua RW</option>
            {availableRws.map((rw) => (
              <option key={rw} value={rw}>
                {rw}
              </option>
            ))}
          </select>
        </div>

        {/* Top 3 Podium (2 - 1 - 3 visual layout) */}
        {filteredLeaderboard.length >= 3 && (
          <div className="grid grid-cols-3 gap-2 sm:gap-3 items-end pt-2">
            {/* Rank #2 */}
            {podiumSecond && (
              <div className="rounded-2xl bg-gradient-to-b from-[#F1F5F8] to-[#FAFBFD] border border-[#DCE4EC] p-2.5 sm:p-3.5 text-center relative pt-6">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#CBD5E1] to-[#94A3B8] text-[#1E293B] font-black text-sm flex items-center justify-center shadow-sm border-2 border-white mx-auto -mt-9 mb-2">
                  2
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-[#0E1E19] truncate">
                  {podiumSecond.rt} / {podiumSecond.rw}
                </div>
                <span className="inline-block mt-1.5 text-[11px] font-extrabold bg-[#D8F8E7] text-[#046E42] px-2.5 py-0.5 rounded-full tabular-nums whitespace-nowrap">
                  {podiumSecond.sortingComplianceRate}% pilah
                </span>
              </div>
            )}

            {/* Rank #1 (Center Elevated) */}
            {podiumFirst && (
              <div className="rounded-2xl bg-gradient-to-b from-[#FFF7DB] to-[#FFFDF5] border-2 border-[#F5C542] p-2.5 sm:p-4 text-center relative pt-7 shadow-[0_4px_14px_rgba(245,197,66,0.18)]">
                <div className="flex flex-col items-center -mt-12 mb-2">
                  <Crown className="w-5 h-5 text-[#EAB308] fill-[#FACC15] mb-0.5" />
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-[#FDE047] to-[#D97706] text-[#422006] font-black text-base flex items-center justify-center shadow-md border-2 border-white">
                    1
                  </div>
                </div>
                <div className="text-xs sm:text-base font-black text-[#0E1E19] truncate">
                  {podiumFirst.rt} / {podiumFirst.rw}
                </div>
                <span className="inline-block mt-1.5 text-[11px] sm:text-xs font-extrabold bg-[#D8F8E7] text-[#046E42] px-2.5 py-0.5 rounded-full tabular-nums whitespace-nowrap">
                  {podiumFirst.sortingComplianceRate}% pilah
                </span>
              </div>
            )}

            {/* Rank #3 */}
            {podiumThird && (
              <div className="rounded-2xl bg-gradient-to-b from-[#FDF1E8] to-[#FFFBF8] border border-[#F2D5C0] p-2.5 sm:p-3.5 text-center relative pt-6">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#F59E6C] to-[#B45309] text-white font-black text-sm flex items-center justify-center shadow-sm border-2 border-white mx-auto -mt-9 mb-2">
                  3
                </div>
                <div className="text-xs sm:text-sm font-extrabold text-[#0E1E19] truncate">
                  {podiumThird.rt} / {podiumThird.rw}
                </div>
                <span className="inline-block mt-1.5 text-[11px] font-extrabold bg-[#D8F8E7] text-[#046E42] px-2.5 py-0.5 rounded-full tabular-nums whitespace-nowrap">
                  {podiumThird.sortingComplianceRate}% pilah
                </span>
              </div>
            )}
          </div>
        )}

        {/* Compact Leaderboard Table */}
        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
          <table className="w-full text-left text-xs sm:text-sm min-w-[440px]">
            <thead>
              <tr className="bg-[#F4F8F6] text-[#546B62] text-[11px] font-bold border-y border-[#E5EFEA]">
                <th className="py-2.5 px-2.5 text-center w-10">#</th>
                <th className="py-2.5 px-2">Wilayah</th>
                <th className="py-2.5 px-2 text-center">Pilah</th>
                <th className="py-2.5 px-2 text-center">Partisipasi</th>
                <th className="py-2.5 px-2 text-center">Residu</th>
                <th className="py-2.5 px-2 text-center">Kontaminasi</th>
                <th className="py-2.5 px-2 hidden lg:table-cell">Kategori</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3F0] tabular-nums">
              {visibleLeaderboard.map((item) => (
                <tr key={`${item.rt}-${item.rw}`} className="hover:bg-[#FAFDFB] transition">
                  <td className="py-2.5 px-2.5 text-center">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-extrabold ${
                        item.displayRank === 1
                          ? 'bg-[#FEF0C7] text-[#9A5B13]'
                          : item.displayRank === 2
                          ? 'bg-[#E2E8F0] text-[#334155]'
                          : item.displayRank === 3
                          ? 'bg-[#FED7AA] text-[#9A3412]'
                          : 'bg-[#F1F5F3] text-[#546B62]'
                      }`}
                    >
                      {item.displayRank}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 font-bold text-[#0E1E19] whitespace-nowrap">
                    {item.rt}/{item.rw}
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#D8F8E7] text-[#046E42] font-extrabold text-xs">
                      {item.sortingComplianceRate}%
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-center font-semibold text-[#1E352D]">
                    {item.participationRate}%
                  </td>
                  <td className="py-2.5 px-2 text-center font-semibold text-[#1E352D]">
                    {formatDecimalId(item.residueRate, 1)}%
                  </td>
                  <td className="py-2.5 px-2 text-center font-semibold text-[#334B43]">
                    {formatDecimalId(item.contaminationRate, 1)}%
                  </td>
                  <td className="py-2.5 px-2 hidden lg:table-cell">
                    <span className="text-[11px] font-semibold text-[#546B62]">{item.badge}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Toggle All Regions Footer */}
        {filteredLeaderboard.length > 5 && (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => setShowAllRegions((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#047857] hover:text-[#025C3A] py-1.5 px-3 rounded-xl hover:bg-[#ECFBF3] transition cursor-pointer"
            >
              <span>
                {showAllRegions
                  ? 'Tampilkan ringkas (Top 5)'
                  : `Lihat semua ${filteredLeaderboard.length} wilayah`}
              </span>
              <ArrowRight className={`w-4 h-4 transition-transform ${showAllRegions ? 'rotate-90' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {/* Pusat Laporan Card */}
      <div className="bg-white rounded-2xl border border-[#E2EBE7] shadow-[0_2px_10px_rgba(10,36,24,0.03)] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#029459] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight leading-snug">
                Pusat Laporan
              </h2>
              <p className="text-xs text-[#647B72] mt-0.5">6 jenis laporan operasional &amp; keuangan</p>
            </div>
          </div>

          <div className="flex flex-col items-end shrink-0">
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="min-h-[40px] px-3.5 sm:px-4 bg-[#029459] hover:bg-[#027A48] active:scale-[0.98] text-white rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_2px_8px_rgba(2,148,89,0.24)] transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Ekspor Laporan</span>
            </button>
            <span className="text-[10px] font-semibold text-[#647B72] mt-1">PDF · CSV / Excel</span>
          </div>
        </div>

        {/* Collapsible Format & Jenis Laporan Summary */}
        <div className="bg-[#F7FBFA] border border-[#E4EFEA] rounded-2xl p-3.5">
          <button
            type="button"
            onClick={() => setReportInfoOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <span className="text-xs sm:text-sm font-extrabold text-[#0E1E19]">Format &amp; Jenis Laporan</span>
            <span className="text-[#546B62]">
              {reportInfoOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          </button>

          {reportInfoOpen && (
            <div className="mt-2.5 space-y-2 text-xs text-[#395148]">
              <div className="flex items-start gap-2">
                <FileText className="w-4 h-4 text-[#5D736A] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#0E1E19]">Format:</strong> PDF, CSV (Excel-compatible)
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Layers className="w-4 h-4 text-[#5D736A] shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="text-[#0E1E19]">Jenis Laporan (6):</strong>{' '}
                  {REPORT_CATALOG.map((r) => r.shortLabel).join(', ')}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ======================== EXPORT REPORT MODAL ======================== */}
      {exportModalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
          onClick={() => setExportModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-[#DCE8E2] max-h-[88vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF3F0]">
              <div>
                <h3 className="text-base font-extrabold text-[#0E1E19]">Ekspor Laporan Resmi</h3>
                <p className="text-xs text-[#647B72] mt-0.5">
                  Pilih jenis laporan dan format unduhan (Oktober – November 2026).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {REPORT_CATALOG.map((rep) => (
                <div
                  key={rep.id}
                  className="p-3.5 rounded-2xl bg-[#F7FBFA] border border-[#E4EFEA] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-[#0E1E19]">{rep.title}</div>
                    <div className="text-[11px] text-[#647B72] mt-0.5">{rep.subtitle}</div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleExport(rep.title, 'PDF')}
                      className="min-h-[34px] px-2.5 bg-[#FFF0F1] hover:bg-[#FFE1E4] text-[#BE123C] border border-[#FECDD3] rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport(rep.title, 'EXCEL')}
                      className="min-h-[34px] px-2.5 bg-[#E6FAF0] hover:bg-[#D1F5E2] text-[#046E42] border border-[#A7F3D0] rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport(rep.title, 'CSV')}
                      className="min-h-[34px] px-2.5 bg-white hover:bg-[#EEF4F1] text-[#283E36] border border-[#D4E1DC] rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>CSV</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
