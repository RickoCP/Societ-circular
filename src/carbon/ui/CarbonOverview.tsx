import React from 'react';
import type { CarbonDashboardSummary } from '../types.ts';

interface Props {
  mode: 'live' | 'demo';
  summary: CarbonDashboardSummary | null;
  loading: boolean;
  error: string | null;
  projects?: Array<Record<string, unknown>>;
  filterProjectId?: string;
  filterFrom?: string;
  filterTo?: string;
  onFilterChange?: (next: { projectId: string; from: string; to: string }) => void;
  onRetry?: () => void;
}

const BADGE_STYLE: Record<string, string> = {
  Simulasi: 'bg-amber-100 text-amber-900 border-amber-200',
  'Estimasi MRV': 'bg-sky-100 text-sky-900 border-sky-200',
  Terverifikasi: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  Diterbitkan: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  Tersedia: 'bg-teal-100 text-teal-900 border-teal-200',
  Terjual: 'bg-slate-200 text-slate-900 border-slate-300',
  Retired: 'bg-purple-100 text-purple-900 border-purple-200',
};

export const CarbonOverview: React.FC<Props> = ({
  mode,
  summary,
  loading,
  error,
  projects = [],
  filterProjectId = '',
  filterFrom = '',
  filterTo = '',
  onFilterChange,
  onRetry,
}) => {
  if (loading) return <div role="status" className="bg-white border rounded-xl p-4 text-sm">Memuat ringkasan SOCIET Carbon…</div>;
  if (error) {
    return (
      <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-900 space-y-2">
        <p>{error}</p>
        {onRetry && <button type="button" onClick={onRetry} className="border border-red-300 bg-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Coba lagi</button>}
      </div>
    );
  }
  if (!summary) return <div className="bg-white border rounded-xl p-4 text-sm text-slate-600">Belum tersedia</div>;

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Status Siklus Karbon (Terpisah, Tidak Dijumlahkan)</h3>
            <p className="text-xs text-slate-600">Data operasional ≠ Estimasi MRV ≠ Terverifikasi ≠ Diterbitkan ≠ Tersedia ≠ Terjual ≠ Retired.</p>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            <p>Pembaruan: {new Date(summary.generatedAt).toLocaleString('id-ID')}</p>
            <p>
              Zona waktu: <strong>{summary.timezone ?? 'Asia/Jakarta'}</strong>
              {summary.asOfDate ? ` · Posisi: ${summary.asOfDate}` : ''}
              {summary.lastSyncAt ? ` · Sinkronisasi: ${new Date(summary.lastSyncAt).toLocaleString('id-ID')}` : ''}
            </p>
          </div>
        </div>

        {(summary.waitingMappingEvents ?? 0) > 0 && (
          <div role="alert" className="bg-amber-50 border border-amber-300 text-amber-950 rounded-lg p-3 text-xs">
            <strong>{summary.waitingMappingEvents} tiket menunggu pemetaan fasilitas.</strong> Setujui pemetaan fasilitas di tab Proyek agar tiket otomatis diproses ulang tanpa hilang.
          </div>
        )}

        {mode === 'live' && onFilterChange && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t">
            <label className="text-xs text-slate-700">
              Proyek
              <select
                className="mt-1 w-full border rounded-lg p-2 text-sm min-h-[44px]"
                value={filterProjectId}
                onChange={(e) => onFilterChange({ projectId: e.target.value, from: filterFrom, to: filterTo })}
              >
                <option value="">Semua proyek dalam cakupan</option>
                {projects.map((p) => (
                  <option key={String(p.id)} value={String(p.id)}>
                    {String(p.title)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-700">
              Dari tanggal
              <input
                type="date"
                className="mt-1 w-full border rounded-lg p-2 text-sm min-h-[44px]"
                value={filterFrom}
                onChange={(e) => onFilterChange({ projectId: filterProjectId, from: e.target.value, to: filterTo })}
              />
            </label>
            <label className="text-xs text-slate-700">
              Sampai tanggal
              <input
                type="date"
                className="mt-1 w-full border rounded-lg p-2 text-sm min-h-[44px]"
                value={filterTo}
                onChange={(e) => onFilterChange({ projectId: filterProjectId, from: filterFrom, to: e.target.value })}
              />
            </label>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <article className="bg-white border rounded-xl p-3 min-w-0">
          <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded border bg-emerald-50 text-emerald-900 border-emerald-200">
            Sampah Layak Awal
          </span>
          <p className="mt-2 text-lg sm:text-xl font-bold text-slate-900 break-words">
            {summary.eligibleWasteKg ? `${summary.eligibleWasteKg} kg` : 'Belum tersedia'}
          </p>
          <p className="text-[11px] text-slate-600">Bukan bukti kredit otomatis</p>
        </article>

        {summary.kpis.map((kpi) => (
          <article key={kpi.label} className="bg-white border rounded-xl p-3 min-w-0">
            <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded border ${BADGE_STYLE[kpi.label] ?? 'bg-slate-100 text-slate-800'}`}>
              {kpi.label}
            </span>
            <p className="mt-2 text-lg sm:text-xl font-bold text-slate-900 break-words">
              {kpi.value !== null ? `${kpi.value} ${kpi.unit}` : 'Belum tersedia'}
            </p>
            <p className="text-[11px] text-slate-600">{kpi.note}</p>
          </article>
        ))}
      </div>

      {(summary.periodFlows || summary.balancesAsOf) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {summary.periodFlows && (
            <div className="bg-white border rounded-xl p-3 space-y-1 text-xs">
              <h4 className="font-bold text-slate-900">Arus Periode ({filterFrom || 'Awal'} s.d. {filterTo || 'Hari ini'})</h4>
              <p className="text-[11px] text-slate-500">Mutasi yang terjadi selama rentang filter terpilih.</p>
              <dl className="grid grid-cols-2 gap-2 pt-1">
                {Object.entries(summary.periodFlows).map(([k, v]) => (
                  <div key={k} className="bg-slate-50 rounded-lg p-2">
                    <dt className="text-[11px] text-slate-600 break-words">{k}</dt>
                    <dd className="font-bold text-slate-900 break-words">{v !== null && v !== undefined ? String(v) : 'Belum tersedia'}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {summary.balancesAsOf && (
            <div className="bg-white border rounded-xl p-3 space-y-1 text-xs">
              <h4 className="font-bold text-slate-900">Saldo Posisi per Tanggal ({summary.asOfDate ?? 'Hari ini'})</h4>
              <p className="text-[11px] text-slate-500">Posisi kumulatif unit/stok, tidak dijumlahkan dengan arus periode.</p>
              <dl className="grid grid-cols-2 gap-2 pt-1">
                {Object.entries(summary.balancesAsOf).map(([k, v]) => (
                  <div key={k} className="bg-emerald-50 rounded-lg p-2">
                    <dt className="text-[11px] text-emerald-900 break-words">{k}</dt>
                    <dd className="font-bold text-emerald-950 break-words">{v !== null && v !== undefined ? String(v) : 'Belum tersedia'}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
        <div className="bg-white border rounded-xl p-3">
          <p className="text-xs text-slate-600">Kas Settlement Bersih</p>
          <p className="text-base font-bold text-emerald-800 break-words">
            {summary.settledCashRp ? `Rp ${Number(summary.settledCashRp).toLocaleString('id-ID')}` : 'Belum tersedia'}
          </p>
        </div>
        <div className="bg-white border rounded-xl p-3">
          <p className="text-xs text-slate-600">Temuan Critical Terbuka</p>
          <p className={`text-base font-bold ${summary.openCriticalFindings > 0 ? 'text-red-700' : 'text-emerald-800'}`}>
            {summary.openCriticalFindings}
          </p>
        </div>
        <div className="bg-white border rounded-xl p-3">
          <p className="text-xs text-slate-600">Antrean Outbox</p>
          <p className="text-base font-bold text-slate-900">
            {summary.pendingOutboxEvents}
            {(summary.waitingMappingEvents ?? 0) > 0 ? ` (+${summary.waitingMappingEvents} tunggu mapping)` : ''}
          </p>
        </div>
        <div className="bg-white border rounded-xl p-3">
          <p className="text-xs text-slate-600">Perlu Rekonsiliasi</p>
          <p className={`text-base font-bold ${summary.unreconciledCount > 0 ? 'text-red-700' : 'text-emerald-800'}`}>{summary.unreconciledCount}</p>
        </div>
      </div>
    </section>
  );
};
