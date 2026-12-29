import React from 'react';
import { DEMO_CARBON_SETTLEMENT_SIM } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  settledCashRp: string | null;
}

export const CarbonFinance: React.FC<Props> = ({ mode, settledCashRp }) => {
  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h3 className="font-bold text-sm text-slate-900">Subledger Keuangan & Bagi Hasil (10.000 bps)</h3>
        <p className="text-xs text-slate-600">
          Terpisah dari rekening bank sampah & Green Point. Posting kas operasional dilakukan atomik melalui bridge <code>CARBON_SALE_RECEIPT</code> / <code>CARBON_BENEFIT_PAYOUT</code>.
        </p>

        {mode === 'demo' ? (
          <div className="space-y-2 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="border rounded-lg p-2 bg-slate-50"><span className="text-slate-500 block">Bruto (Simulasi)</span><strong>Rp {Number(DEMO_CARBON_SETTLEMENT_SIM.grossRp).toLocaleString('id-ID')}</strong></div>
              <div className="border rounded-lg p-2 bg-slate-50"><span className="text-slate-500 block">Biaya / Fee</span><strong>Rp {Number(DEMO_CARBON_SETTLEMENT_SIM.feeRp).toLocaleString('id-ID')}</strong></div>
              <div className="border rounded-lg p-2 bg-emerald-50 border-emerald-200"><span className="text-emerald-700 block">Bersih Dibagikan</span><strong className="text-emerald-900">Rp {Number(DEMO_CARBON_SETTLEMENT_SIM.distributableRp).toLocaleString('id-ID')}</strong></div>
            </div>
            <div className="space-y-1">
              {DEMO_CARBON_SETTLEMENT_SIM.shares.map((s) => (
                <div key={s.partyName} className="border rounded-lg p-2 flex justify-between gap-2">
                  <span>{s.partyName} ({(s.basisPoints / 100).toFixed(0)}%)</span>
                  <strong>Rp {Number(s.amountRp).toLocaleString('id-ID')}</strong>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="border rounded-lg p-3 text-xs bg-slate-50">
            <span className="text-slate-600 block">Total Kas Settlement Terkonfirmasi</span>
            <strong className="text-base text-emerald-800">{settledCashRp ? `Rp ${Number(settledCashRp).toLocaleString('id-ID')}` : 'Belum tersedia'}</strong>
          </div>
        )}
      </div>
    </section>
  );
};
