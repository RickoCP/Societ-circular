import React from 'react';
import { DEMO_CARBON_ESG_REPORTS } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  esgReports: Array<Record<string, unknown>>;
}

export const CarbonEsg: React.FC<Props> = ({ mode, esgReports }) => {
  const rows = mode === 'demo' ? DEMO_CARBON_ESG_REPORTS : esgReports;

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h3 className="font-bold text-sm text-slate-900">Portal Corporate ESG (Privacy-Safe)</h3>
        <p className="text-xs text-slate-600">Tidak menampilkan alamat, nomor telepon, GPS, atau foto rumah tangga. Memisahkan tegas klaim <strong>Retired Offset</strong> vs <strong>Pelaporan Internal</strong>.</p>
        {rows.length === 0 ? (
          <p className="text-xs text-slate-500">Belum tersedia pengungkapan ESG yang disetujui.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {rows.map((r, idx) => (
              <article key={String(r.id ?? idx)} className="border rounded-lg p-3 text-xs space-y-1">
                <span className={`inline-block px-2 py-0.5 rounded font-semibold ${r.claimType === 'RETIRED_OFFSET' ? 'bg-purple-100 text-purple-900' : 'bg-sky-100 text-sky-900'}`}>
                  {String(r.claimType)}
                </span>
                <p className="font-bold text-slate-900">{String(r.beneficiary)}</p>
                <p className="text-slate-600">{String(r.scopeDescription)}</p>
                <p className="text-slate-500">Periode: {String(r.periodStart)} s.d. {String(r.periodEnd)}</p>
                <p className="italic text-slate-700">{String(r.claimCopy)}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
