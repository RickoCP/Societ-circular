import React from 'react';
import { DEMO_CARBON_UNITS } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  units: Array<Record<string, unknown>>;
  registryMode: string;
}

export const CarbonRegistry: React.FC<Props> = ({ mode, units, registryMode }) => {
  const rows = mode === 'demo' ? DEMO_CARBON_UNITS : units;

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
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
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-bold font-mono text-slate-900">{String(u.officialSerialKey)}</p>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold">{String(u.registrySystem)} · Vintage {String(u.vintage)}</span>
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
      </div>
    </section>
  );
};
