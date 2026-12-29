import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import { DEMO_CARBON_MASS_FLOW } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  sources: Array<Record<string, unknown>>;
  onStatus: (msg: string) => void;
}

export const CarbonOperations: React.FC<Props> = ({ mode, api, sources, onStatus }) => {
  const [dryRun, setDryRun] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);

  async function runDryRun() {
    if (mode === 'demo') return;
    setBusy(true);
    try {
      const report = await api.get('/sources/historical-dry-run');
      setDryRun(report);
      onStatus('Dry-run klasifikasi historis selesai (read-only).');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal menjalankan dry-run.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Traceability Sumber & Neraca Massa</h3>
            <p className="text-xs text-slate-600">Selisih proses tidak otomatis dianggap emisi terhindari. Duplikat truk/setoran bank disatukan via physical_lot_key.</p>
          </div>
          {mode === 'live' && (
            <button type="button" disabled={busy} onClick={() => void runDryRun()} className="border border-emerald-700 text-emerald-800 rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] disabled:opacity-50">
              Jalankan Dry-Run Historis
            </button>
          )}
        </div>

        {mode === 'demo' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="border rounded-lg p-3 bg-slate-50"><p className="text-slate-600">Beban Masuk (Site A)</p><p className="font-bold text-base">{DEMO_CARBON_MASS_FLOW.incomingLoadKg} kg</p></div>
            <div className="border rounded-lg p-3 bg-slate-50"><p className="text-slate-600">Alokasi Kompos / WIP</p><p className="font-bold text-base">{DEMO_CARBON_MASS_FLOW.compostAllocatedKg} / {DEMO_CARBON_MASS_FLOW.wipAllocatedKg} kg</p></div>
            <div className="border rounded-lg p-3 bg-slate-50"><p className="text-slate-600">Output / Residu</p><p className="font-bold text-base">{DEMO_CARBON_MASS_FLOW.compostOutputKg} / {DEMO_CARBON_MASS_FLOW.compostResidueKg} kg</p></div>
            <div className="border rounded-lg p-3 bg-amber-50 col-span-2 sm:col-span-3 border-amber-200">
              <p className="font-bold text-amber-900">UNCLASSIFIED_PROCESS_GAP: {DEMO_CARBON_MASS_FLOW.unclassifiedProcessGapKg} kg</p>
              <p className="text-amber-800">{DEMO_CARBON_MASS_FLOW.note}</p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {dryRun && (
              <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 text-xs space-y-1">
                <p className="font-bold text-sky-900">Hasil Dry-Run Historis (Read-Only)</p>
                <p>Total diperiksa: {String(dryRun.totalRecords ?? 0)} · Unmapped: {Array.isArray(dryRun.unmappedFacilityRefs) ? dryRun.unmappedFacilityRefs.length : 0}</p>
                <p>Klasifikasi: {JSON.stringify(dryRun.counts ?? {})}</p>
              </div>
            )}
            {sources.length === 0 ? (
              <p className="text-xs text-slate-500">Belum tersedia source lot tersinkronisasi.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {sources.map((s, idx) => (
                  <article key={String(s.id ?? idx)} className="border rounded-lg p-3 text-xs space-y-1">
                    <p className="font-bold">{String(s.sourceKind)} · {String(s.sourceId)}</p>
                    <p className="text-slate-600">Berat: {String(s.quantityGram)} g · Teralokasi: {String(s.allocatedGram ?? '0')} g</p>
                    <p className="text-slate-600">Status: {String(s.eligibilityStatus)} · Frozen: {s.isFrozen ? 'Ya' : 'Tidak'}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
