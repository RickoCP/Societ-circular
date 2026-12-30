import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  summary: Record<string, unknown> | null;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonPortfolio: React.FC<Props> = ({ mode, api, summary, onRefresh, onStatus }) => {
  const [portfolioCode, setPortfolioCode] = useState('');
  const [simulatedCostRp, setSimulatedCostRp] = useState('');

  async function refreshWithSim(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== 'live') return;
    try {
      const qs = new URLSearchParams();
      if (portfolioCode) qs.set('portfolioCode', portfolioCode);
      if (simulatedCostRp) qs.set('simulatedCostRp', simulatedCostRp);
      const res = await api.get(`/portfolio-summary${qs.toString() ? `?${qs.toString()}` : ''}`);
      onStatus(
        `Ringkasan portofolio dimuat: ${String(res.publicationCount ?? 0)} publikasi aktif, biaya/ton: ${
          res.simulatedCostPerTonRp !== null && res.simulatedCostPerTonRp !== undefined
            ? `Rp ${Number(res.simulatedCostPerTonRp).toLocaleString('id-ID')}`
            : 'Belum dapat dihitung (volume 0)'
        }.`
      );
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal memuat ringkasan portofolio.');
    }
  }

  const publications = (summary?.publications as Array<Record<string, unknown>>) ?? [];

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Portofolio Agregat Lintas Unit</h3>
          <p className="text-xs text-slate-600">Hanya menampilkan publikasi aktif dengan persetujuan aktif; bebas PII rumah tangga.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-slate-600">Publikasi Aktif</p>
            <p className="text-lg font-bold text-slate-900">{String(summary?.publicationCount ?? 0)}</p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3">
            <p className="text-slate-600">Total Sampah Unik (gram)</p>
            <p className="text-lg font-bold text-slate-900 break-words">{String(summary?.totalUniqueWasteGram ?? '0')}</p>
          </div>
          <div className="bg-emerald-50 rounded-lg p-3">
            <p className="text-emerald-900">Simulasi Biaya per Ton</p>
            <p className="text-lg font-bold text-emerald-950 break-words">
              {summary?.simulatedCostPerTonRp !== null && summary?.simulatedCostPerTonRp !== undefined
                ? `Rp ${Number(summary.simulatedCostPerTonRp).toLocaleString('id-ID')}`
                : 'Belum dapat dinilai'}
            </p>
          </div>
        </div>

        {mode === 'live' && (
          <form onSubmit={(e) => void refreshWithSim(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-2 border-t">
            <input className="border rounded-lg p-2 min-h-[44px]" placeholder="Filter kode portofolio (opsional)" value={portfolioCode} onChange={(e) => setPortfolioCode(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" type="number" min={0} placeholder="Simulasi total biaya Rp" value={simulatedCostRp} onChange={(e) => setSimulatedCostRp(e.target.value)} />
            <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Perbarui Simulasi</button>
          </form>
        )}
      </div>

      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h4 className="font-bold text-sm text-slate-900">Publikasi Aktif ({publications.length})</h4>
        {publications.length === 0 ? (
          <p className="text-xs text-slate-600">Belum ada publikasi portofolio aktif.</p>
        ) : (
          <ul className="space-y-2">
            {publications.map((pub) => (
              <li key={String(pub.id)} className="border rounded-lg p-3 text-xs space-y-1">
                <p className="font-bold text-slate-900 break-words">
                  {String(pub.portfolioCode)} · v{String(pub.version)}
                </p>
                <p className="text-slate-600">
                  Periode: {String(pub.periodStart)} s.d. {String(pub.periodEnd)} · {String(pub.uniqueWasteGram)} g
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
