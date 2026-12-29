import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import type { HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';
import { DEMO_CARBON_UNITS } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  units: Array<Record<string, unknown>>;
  projects: Array<Record<string, unknown>>;
  registryMode: string;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
  onConfirmHighRisk: (req: HighRiskConfirmRequest) => void;
}

export const CarbonRegistry: React.FC<Props> = ({
  mode,
  api,
  units,
  projects,
  registryMode,
  onRefresh,
  onStatus,
  onConfirmHighRisk,
}) => {
  const rows = mode === 'demo' ? DEMO_CARBON_UNITS : units;
  const [projectId, setProjectId] = useState('');
  const [registrySystem, setRegistrySystem] = useState('SRUK');
  const [officialRef, setOfficialRef] = useState('');
  const [retireLotId, setRetireLotId] = useState('');
  const [retireQty, setRetireQty] = useState('');
  const [retireBeneficiary, setRetireBeneficiary] = useState('');
  const [retireRef, setRetireRef] = useState('');

  function stageRegistry(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || !projectId) return;
    onConfirmHighRisk({
      title: 'Ajukan Catatan Registry Resmi (Manual-First)',
      targetSummary: `Project: ${projectId} | Scheme: ${registrySystem} | Ref: ${officialRef}`,
      impactNote: 'Catatan masuk status AWAITING_OFFICIAL_CONFIRMATION dan memerlukan pemeriksa berbeda.',
      confirmLabel: 'Simpan Staging',
      onConfirm: async () => {
        try {
          await api.post(`/projects/${projectId}/registry-records`, {
            registrySystem,
            officialProjectRef: officialRef,
          });
          setOfficialRef('');
          onStatus('Catatan registry masuk staging AWAITING_OFFICIAL_CONFIRMATION.');
          onRefresh();
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Gagal menyimpan catatan registry.');
        }
      },
    });
  }

  function proposeRetirement(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || !retireLotId) return;
    onConfirmHighRisk({
      title: 'Ajukan Retirement Unit Resmi',
      targetSummary: `Lot: ${retireLotId} | Jumlah: ${retireQty} | Beneficiary: ${retireBeneficiary}`,
      impactNote: 'Setelah dikonfirmasi dengan bukti resmi, unit retired bersifat terminal dan tidak dapat dijual kembali.',
      confirmLabel: 'Ajukan Retirement',
      onConfirm: async (reason) => {
        try {
          await api.post(`/units/${retireLotId}/retirements`, {
            qty: retireQty,
            beneficiary: retireBeneficiary,
            purpose: reason,
            retirementRef: retireRef,
          });
          setRetireQty('');
          setRetireRef('');
          onStatus('Pengajuan retirement tercatat (menunggu konfirmasi bukti resmi).');
          onRefresh();
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Pengajuan retirement gagal.');
        }
      },
    });
  }

  function toggleFreeze(lotId: string, action: 'FREEZE' | 'UNFREEZE') {
    onConfirmHighRisk({
      title: `${action === 'FREEZE' ? 'Bekukan' : 'Buka Beku'} Lot Unit`,
      targetSummary: `Unit Lot: ${lotId} | Aksi: ${action}`,
      impactNote: 'Unit yang dibekukan tidak dapat direservasi, ditransfer, atau di-retire selama investigasi.',
      confirmLabel: action === 'FREEZE' ? 'Bekukan Lot' : 'Buka Beku',
      onConfirm: async (reason) => {
        try {
          await api.post(`/units/${lotId}/freeze`, { action, reason });
          onStatus(`Status lot berhasil diperbarui (${action}).`);
          onRefresh();
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Gagal mengubah status bekukan lot.');
        }
      },
    });
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Registry SRUK & Inventori Unit Resmi</h3>
            <p className="text-xs text-slate-600">Mode adapter: <strong>{registryMode}</strong> (manual-first). Aplikasi tidak menerbitkan kredit atau serial sendiri.</p>
          </div>
          <span className="text-[11px] font-semibold px-2 py-1 rounded bg-slate-100 text-slate-800 border">AWAITING_OFFICIAL_CONFIRMATION</span>
        </div>

        {rows.length === 0 ? (
          <p className="text-xs text-slate-500">Belum tersedia unit resmi tercatat. Saldo tidak ditambahkan ke Green Point atau wallet warga.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {rows.map((u, idx) => (
              <article key={String(u.id ?? idx)} className="border rounded-lg p-3 text-xs space-y-2 bg-slate-50">
                <div className="flex flex-wrap justify-between gap-2 items-center">
                  <p className="font-bold font-mono text-slate-900">{String(u.officialSerialKey)}</p>
                  <div className="flex flex-wrap gap-1 items-center">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold">{String(u.registrySystem)} · Vintage {String(u.vintage)} · {String(u.status)}</span>
                    {mode === 'live' && u.status !== 'REVOKED' && (
                      <button
                        type="button"
                        onClick={() => toggleFreeze(String(u.id), u.status === 'FROZEN' ? 'UNFREEZE' : 'FREEZE')}
                        className="border rounded px-2 py-1 font-semibold text-amber-900 bg-white min-h-[36px]"
                      >
                        {u.status === 'FROZEN' ? 'Unfreeze' : 'Freeze'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div><span className="text-slate-500 block">Diterbitkan</span><strong>{String(u.originalQty)}</strong></div>
                  <div><span className="text-slate-500 block">Tersedia</span><strong className="text-emerald-800">{String(u.availableQty)}</strong></div>
                  <div><span className="text-slate-500 block">Reservasi</span><strong>{String(u.reservedQty)}</strong></div>
                  <div><span className="text-slate-500 block">Terjual</span><strong>{String(u.transferredQty)}</strong></div>
                  <div><span className="text-slate-500 block">Retired</span><strong className="text-purple-800">{String(u.retiredQty)}</strong></div>
                  <div><span className="text-slate-500 block">Revoked</span><strong className="text-red-700">{String(u.revokedQty)}</strong></div>
                </div>
              </article>
            ))}
          </div>
        )}

        {mode === 'live' && (
          <div className="space-y-2 pt-2 border-t text-xs">
            <form onSubmit={stageRegistry} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select className="border rounded-lg p-2 min-h-[44px]" required value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">Pilih proyek</option>
                {projects.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.title)}</option>)}
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Skema (SRUK)" value={registrySystem} onChange={(e) => setRegistrySystem(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Referensi resmi proyek" value={officialRef} onChange={(e) => setOfficialRef(e.target.value)} />
              <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Staging Registry</button>
            </form>

            <form onSubmit={proposeRetirement} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t">
              <select className="border rounded-lg p-2 min-h-[44px]" required value={retireLotId} onChange={(e) => setRetireLotId(e.target.value)}>
                <option value="">Pilih lot unit</option>
                {rows.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.officialSerialKey)}</option>)}
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Jumlah (cth 1.000)" value={retireQty} onChange={(e) => setRetireQty(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Beneficiary" value={retireBeneficiary} onChange={(e) => setRetireBeneficiary(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Ref retirement resmi" value={retireRef} onChange={(e) => setRetireRef(e.target.value)} />
              <button className="bg-purple-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Ajukan Retirement</button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
