import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import type { HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';
import { DEMO_CARBON_SETTLEMENT_SIM } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  projects: Array<Record<string, unknown>>;
  settledCashRp: string | null;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
  onConfirmHighRisk: (req: HighRiskConfirmRequest) => void;
}

export const CarbonFinance: React.FC<Props> = ({
  mode,
  api,
  projects,
  settledCashRp,
  onRefresh,
  onStatus,
  onConfirmHighRisk,
}) => {
  const [costCat, setCostCat] = useState('CARBON_VERIFICATION_COST');
  const [costTitle, setCostTitle] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [costRef, setCostRef] = useState('');
  const [ruleProjId, setRuleProjId] = useState('');
  const [ruleVersion, setRuleVersion] = useState('v1');
  const [bpsTps, setBpsTps] = useState(5500);
  const [bpsComm, setBpsComm] = useState(2000);
  const [bpsSoc, setBpsSoc] = useState(1500);
  const [bpsEnv, setBpsEnv] = useState(1000);
  const bpsSum = bpsTps + bpsComm + bpsSoc + bpsEnv;

  function postCost(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo') return;
    onConfirmHighRisk({
      title: 'Catat Biaya Karbon ke Bridge Kas',
      targetSummary: `${costCat}: ${costTitle} | Rp ${Number(costAmount).toLocaleString('id-ID')}`,
      impactNote: 'Akan diposting secara atomik ke carbon_finance_postings dan kas operasional.',
      confirmLabel: 'Posting Biaya',
      onConfirm: async () => {
        try {
          await api.post('/finance/costs', {
            category: costCat,
            title: costTitle,
            amountRp: Number(costAmount),
            date: new Date().toISOString().slice(0, 10),
            referenceRef: costRef,
          });
          setCostTitle('');
          setCostAmount('');
          setCostRef('');
          onStatus('Biaya karbon berhasil diposting via finance bridge.');
          onRefresh();
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Gagal memposting biaya karbon.');
        }
      },
    });
  }

  function createRule(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || bpsSum !== 10000 || !ruleProjId) return;
    void api
      .post('/benefit-rules', {
        projectId: ruleProjId,
        agreementVersion: ruleVersion,
        effectiveFrom: new Date().toISOString().slice(0, 10),
        splits: [
          { partyId: 'tps3r', partyName: 'TPS3R', basisPoints: bpsTps },
          { partyId: 'community', partyName: 'Komunitas', basisPoints: bpsComm },
          { partyId: 'societ', partyName: 'SOCIET', basisPoints: bpsSoc },
          { partyId: 'env_fund', partyName: 'Dana Lingkungan', basisPoints: bpsEnv },
        ],
      })
      .then(() => {
        onStatus('Aturan bagi hasil 10.000 bps disimpan (menunggu approval maker-checker).');
      })
      .catch((err) => onStatus(err instanceof Error ? err.message : 'Gagal menyimpan aturan bagi hasil.'));
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Subledger Keuangan & Bagi Hasil (10.000 bps)</h3>
          <p className="text-xs text-slate-600">
            Terpisah dari rekening bank sampah & Green Point. Posting kas operasional dilakukan atomik melalui bridge <code>CARBON_SALE_RECEIPT</code> / <code>CARBON_BENEFIT_PAYOUT</code>.
          </p>
        </div>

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
          <div className="space-y-3 text-xs">
            <div className="border rounded-lg p-3 bg-slate-50">
              <span className="text-slate-600 block">Total Kas Settlement Terkonfirmasi</span>
              <strong className="text-base text-emerald-800">{settledCashRp ? `Rp ${Number(settledCashRp).toLocaleString('id-ID')}` : 'Belum tersedia'}</strong>
            </div>

            <form onSubmit={postCost} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t">
              <select className="border rounded-lg p-2 min-h-[44px]" value={costCat} onChange={(e) => setCostCat(e.target.value)}>
                <option value="CARBON_PROJECT_COST">CARBON_PROJECT_COST</option>
                <option value="CARBON_VERIFICATION_COST">CARBON_VERIFICATION_COST</option>
                <option value="CARBON_EXCHANGE_FEE">CARBON_EXCHANGE_FEE</option>
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Judul biaya" value={costTitle} onChange={(e) => setCostTitle(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" type="number" min={1} required placeholder="Nominal Rp" value={costAmount} onChange={(e) => setCostAmount(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Ref invoice" value={costRef} onChange={(e) => setCostRef(e.target.value)} />
              <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Catat Biaya</button>
            </form>

            <form onSubmit={createRule} className="space-y-2 pt-2 border-t">
              <p className="font-semibold text-slate-800">Usulan Aturan Bagi Hasil (Total: <span className={bpsSum === 10000 ? 'text-emerald-700' : 'text-red-700'}>{bpsSum} / 10000 bps</span>)</p>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <select className="border rounded-lg p-2 min-h-[44px] col-span-2" required value={ruleProjId} onChange={(e) => setRuleProjId(e.target.value)}>
                  <option value="">Pilih proyek</option>
                  {projects.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.title)}</option>)}
                </select>
                <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Versi" value={ruleVersion} onChange={(e) => setRuleVersion(e.target.value)} />
                <input className="border rounded-lg p-2 min-h-[44px]" type="number" value={bpsTps} onChange={(e) => setBpsTps(Number(e.target.value))} title="TPS3R bps" />
                <input className="border rounded-lg p-2 min-h-[44px]" type="number" value={bpsComm} onChange={(e) => setBpsComm(Number(e.target.value))} title="Komunitas bps" />
                <input className="border rounded-lg p-2 min-h-[44px]" type="number" value={bpsSoc} onChange={(e) => setBpsSoc(Number(e.target.value))} title="SOCIET bps" />
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <input className="border rounded-lg p-2 min-h-[44px] w-32" type="number" value={bpsEnv} onChange={(e) => setBpsEnv(Number(e.target.value))} title="Dana Lingkungan bps" />
                <button disabled={bpsSum !== 10000 || !ruleProjId} className="border border-emerald-700 text-emerald-800 rounded-lg px-3 py-2 font-semibold min-h-[44px] disabled:opacity-50">Simpan Aturan Bagi Hasil</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
