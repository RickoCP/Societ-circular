import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import { DEMO_CARBON_MASS_FLOW } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  token?: string;
  api: CarbonApiClient;
  sources: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonOperations: React.FC<Props> = ({ mode, token, api, sources, onRefresh, onStatus }) => {
  const [dryRun, setDryRun] = useState<Record<string, unknown> | null>(null);
  const [lotId, setLotId] = useState('');
  const [destId, setDestId] = useState('');
  const [destKind, setDestKind] = useState('COMPOST_BATCH');
  const [qtyGram, setQtyGram] = useState('');
  const [evFile, setEvFile] = useState<File | null>(null);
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

  async function submitAllocation(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || !lotId) return;
    setBusy(true);
    try {
      await api.post(`/sources/${lotId}/allocations`, {
        destinationActivityId: destId,
        destinationKind: destKind,
        quantityGram: Number(qtyGram),
      });
      setDestId('');
      setQtyGram('');
      onStatus('Alokasi lot berhasil dicatat.');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Alokasi lot gagal.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadEvidence(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || !evFile || !token) return;
    setBusy(true);
    try {
      const intent = await api.post('/evidence/uploads', {
        filename: evFile.name,
        mimeType: evFile.type || 'application/pdf',
        byteCount: evFile.size,
      });
      const uploadUrl = String(intent.uploadUrl ?? '');
      const evidenceId = String(intent.evidenceId ?? '');
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': evFile.type || 'application/pdf',
        },
        body: await evFile.arrayBuffer(),
      });
      const putJson = (await putRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (!putRes.ok) throw new Error(String(putJson.error ?? `Upload bukti gagal (${putRes.status})`));
      await api.post(`/evidence/${evidenceId}/complete`, {});
      setEvFile(null);
      onStatus(`Bukti ${evFile.name} lolos pemindaian & diterima (ID: ${evidenceId}).`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Upload bukti gagal.');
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
          <div className="space-y-3">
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

            <form onSubmit={(e) => void submitAllocation(e)} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t">
              <select className="border rounded-lg p-2 text-xs min-h-[44px]" required value={lotId} onChange={(e) => setLotId(e.target.value)}>
                <option value="">Pilih source lot</option>
                {sources.map((s) => (
                  <option key={String(s.id)} value={String(s.id)}>{String(s.sourceKind)}:{String(s.sourceId)}</option>
                ))}
              </select>
              <input className="border rounded-lg p-2 text-xs min-h-[44px]" required placeholder="ID aktivitas tujuan" value={destId} onChange={(e) => setDestId(e.target.value)} />
              <select className="border rounded-lg p-2 text-xs min-h-[44px]" value={destKind} onChange={(e) => setDestKind(e.target.value)}>
                <option value="COMPOST_BATCH">COMPOST_BATCH</option>
                <option value="MAGGOT_BATCH">MAGGOT_BATCH</option>
                <option value="RESIDUE_TRANSFER">RESIDUE_TRANSFER</option>
                <option value="MATERIAL_SALE">MATERIAL_SALE</option>
                <option value="PROJECT_PERIOD">PROJECT_PERIOD</option>
              </select>
              <input className="border rounded-lg p-2 text-xs min-h-[44px]" type="number" min={1} required placeholder="Berat (gram)" value={qtyGram} onChange={(e) => setQtyGram(e.target.value)} />
              <button disabled={busy} className="bg-emerald-700 text-white rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] disabled:opacity-50">Alokasikan Lot</button>
            </form>

            <form onSubmit={(e) => void uploadEvidence(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t items-center">
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.csv,.json,.xlsx"
                className="border rounded-lg p-2 text-xs min-h-[44px] sm:col-span-2"
                onChange={(e) => setEvFile(e.target.files?.[0] ?? null)}
              />
              <button disabled={busy || !evFile} className="border border-emerald-700 text-emerald-800 rounded-lg px-3 py-2 text-xs font-semibold min-h-[44px] disabled:opacity-50">
                Unggah Bukti Privat
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
