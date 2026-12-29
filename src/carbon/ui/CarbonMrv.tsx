import React from 'react';
import { DEMO_CARBON_CALC_EXAMPLE, DEMO_CARBON_FINDINGS } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  methodologies: Array<Record<string, unknown>>;
}

export const CarbonMrv: React.FC<Props> = ({ mode, methodologies }) => {
  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h3 className="font-bold text-sm text-slate-900">Kalkulator Emisi & dMRV Workbench</h3>
        <p className="text-xs text-slate-600">Rumus konseptual ER = BE − PE − LE. Mode MRV_CANDIDATE mewajibkan metodologi APPROVED, factor set disetujui, baseline terkunci, dan nol temuan CRITICAL.</p>

        {mode === 'demo' ? (
          <div className="space-y-2 text-xs">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1">
              <p className="font-bold text-amber-900">Fixture Numerik SIMULASI (Non-Kredit)</p>
              <p>BE {DEMO_CARBON_CALC_EXAMPLE.be} − PE {DEMO_CARBON_CALC_EXAMPLE.pe} − LE {DEMO_CARBON_CALC_EXAMPLE.le} = <strong>{DEMO_CARBON_CALC_EXAMPLE.net} tCO2e</strong></p>
              <p className="text-amber-800">Kasus negatif: BE {DEMO_CARBON_CALC_EXAMPLE.negativeCase.be} − PE {DEMO_CARBON_CALC_EXAMPLE.negativeCase.pe} − LE {DEMO_CARBON_CALC_EXAMPLE.negativeCase.le} = <strong>{DEMO_CARBON_CALC_EXAMPLE.negativeCase.net} tCO2e</strong> (kandidat kredit: {DEMO_CARBON_CALC_EXAMPLE.negativeCase.candidateCredit})</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-800">Temuan QA Simulasi</p>
              {DEMO_CARBON_FINDINGS.map((f) => (
                <div key={f.id} className="border rounded-lg p-2 flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded font-bold ${f.severity === 'CRITICAL' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>{f.severity}</span>
                  <span className="font-mono">{f.ruleCode}</span>
                  <span className="text-slate-600">{f.message}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-slate-800">Metodologi Terdaftar ({methodologies.length})</p>
            {methodologies.length === 0 ? (
              <p className="text-slate-500">Belum tersedia metodologi terdaftar. Faktor emisi tidak akan diasumsikan otomatis.</p>
            ) : (
              methodologies.map((m, idx) => (
                <article key={String(m.id ?? idx)} className="border rounded-lg p-2">
                  <p className="font-bold">{String(m.code)} — {String(m.title)}</p>
                  <p className="text-slate-600">Standar: {String(m.standard)} · Tipe: {String(m.projectType)} · Status: {String(m.status)}</p>
                </article>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
};
