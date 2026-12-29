import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import type { HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';
import { DEMO_CARBON_CALC_EXAMPLE, DEMO_CARBON_FINDINGS } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  methodologies: Array<Record<string, unknown>>;
  projects: Array<Record<string, unknown>>;
  facilities: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
  onConfirmHighRisk: (req: HighRiskConfirmRequest) => void;
}

export const CarbonMrv: React.FC<Props> = ({
  mode,
  api,
  methodologies,
  projects,
  facilities,
  onRefresh,
  onStatus,
  onConfirmHighRisk,
}) => {
  const [mCode, setMCode] = useState('');
  const [mTitle, setMTitle] = useState('');
  const [mStd, setMStd] = useState('');
  const [periodProjectId, setPeriodProjectId] = useState('');
  const [periodVersionId, setPeriodVersionId] = useState('');
  const [periodStart, setPeriodStart] = useState('2026-01-01');
  const [periodEnd, setPeriodEnd] = useState('2026-12-31');
  const [obsPeriodId, setObsPeriodId] = useState('');
  const [obsFacId, setObsFacId] = useState('');
  const [obsParam, setObsParam] = useState('ORGANIC_INPUT');
  const [obsValue, setObsValue] = useState('');
  const [obsUnit, setObsUnit] = useState('kg');
  const [reportId, setReportId] = useState('');
  const [busy, setBusy] = useState(false);

  async function addMethod(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo') return;
    setBusy(true);
    try {
      await api.post('/methodologies', { code: mCode, title: mTitle, standard: mStd, projectType: 'COMPOST_AEROBIC' });
      setMCode('');
      setMTitle('');
      setMStd('');
      onStatus('Metodologi kandidat berhasil didaftarkan (menunggu approval ahli).');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal mendaftarkan metodologi.');
    } finally {
      setBusy(false);
    }
  }

  async function openPeriod(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo') return;
    setBusy(true);
    try {
      const res = await api.post(`/projects/${periodProjectId}/periods`, {
        projectVersionId: periodVersionId,
        periodStart,
        periodEnd,
      });
      setObsPeriodId(String(res.id ?? ''));
      onStatus(`Periode monitoring dibuka (ID: ${String(res.id ?? '')}).`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal membuka periode.');
    } finally {
      setBusy(false);
    }
  }

  async function addObservation(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo') return;
    setBusy(true);
    try {
      await api.post(`/periods/${obsPeriodId}/observations`, {
        facilityId: obsFacId,
        parameterCode: obsParam,
        observedAt: new Date().toISOString(),
        value: obsValue,
        unit: obsUnit,
        measurementKind: 'SCALE',
      });
      setObsValue('');
      onStatus('Observasi lapangan tercatat dengan status PENDING_QA.');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal menyimpan observasi.');
    } finally {
      setBusy(false);
    }
  }

  async function runQa() {
    if (!obsPeriodId || mode === 'demo') return;
    setBusy(true);
    try {
      const res = await api.post(`/periods/${obsPeriodId}/qa`, {});
      onStatus(`QA selesai: kelengkapan ${String(res.completenessPct ?? 0)}%, canFreeze=${String(res.canFreeze ?? false)}.`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'QA gagal dijalankan.');
    } finally {
      setBusy(false);
    }
  }

  function submitReport() {
    if (!reportId || mode === 'demo') return;
    onConfirmHighRisk({
      title: 'Ajukan Laporan MRV ke Verifikator',
      targetSummary: `Report ID: ${reportId}`,
      impactNote: 'Laporan yang diajukan akan dikunci dan tidak dapat diedit; koreksi wajib membuat versi baru.',
      confirmLabel: 'Ajukan Laporan',
      onConfirm: async () => {
        try {
          await api.post(`/reports/${reportId}/submit`, { expectedVersion: 1 });
          onStatus('Laporan MRV berhasil diajukan.');
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Gagal mengajukan laporan.');
        }
      },
    });
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Kalkulator Emisi & dMRV Workbench</h3>
          <p className="text-xs text-slate-600">Rumus konseptual ER = BE − PE − LE. Mode MRV_CANDIDATE mewajibkan metodologi APPROVED, factor set disetujui, baseline terkunci, dan nol temuan CRITICAL.</p>
        </div>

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
          <div className="space-y-3 text-xs">
            <div>
              <p className="font-semibold text-slate-800">Metodologi Terdaftar ({methodologies.length})</p>
              {methodologies.length === 0 ? (
                <p className="text-slate-500">Belum tersedia metodologi terdaftar. Faktor emisi tidak diasumsikan otomatis.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1">
                  {methodologies.map((m, idx) => (
                    <article key={String(m.id ?? idx)} className="border rounded-lg p-2">
                      <p className="font-bold">{String(m.code)} — {String(m.title)}</p>
                      <p className="text-slate-600">Standar: {String(m.standard)} · Tipe: {String(m.projectType)} · Status: {String(m.status)}</p>
                    </article>
                  ))}
                </div>
              )}
              <form onSubmit={(e) => void addMethod(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mt-2">
                <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Kode metode" value={mCode} onChange={(e) => setMCode(e.target.value)} />
                <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Judul metode" value={mTitle} onChange={(e) => setMTitle(e.target.value)} />
                <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Standar / sumber" value={mStd} onChange={(e) => setMStd(e.target.value)} />
                <button disabled={busy} className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Tambah Metode</button>
              </form>
            </div>

            <form onSubmit={(e) => void openPeriod(e)} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t">
              <select className="border rounded-lg p-2 min-h-[44px]" required value={periodProjectId} onChange={(e) => setPeriodProjectId(e.target.value)}>
                <option value="">Pilih proyek</option>
                {projects.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.title)}</option>)}
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Project Version UUID" value={periodVersionId} onChange={(e) => setPeriodVersionId(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
              <button disabled={busy} className="border border-emerald-700 text-emerald-800 rounded-lg px-3 py-2 font-semibold min-h-[44px]">Buka Periode</button>
            </form>

            <form onSubmit={(e) => void addObservation(e)} className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-2 border-t">
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Period UUID" value={obsPeriodId} onChange={(e) => setObsPeriodId(e.target.value)} />
              <select className="border rounded-lg p-2 min-h-[44px]" required value={obsFacId} onChange={(e) => setObsFacId(e.target.value)}>
                <option value="">Pilih fasilitas</option>
                {facilities.map((f) => <option key={String(f.id)} value={String(f.id)}>{String(f.siteCode)}</option>)}
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Parameter" value={obsParam} onChange={(e) => setObsParam(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Nilai desimal" value={obsValue} onChange={(e) => setObsValue(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Unit" value={obsUnit} onChange={(e) => setObsUnit(e.target.value)} />
              <div className="flex gap-1">
                <button disabled={busy} className="flex-1 bg-emerald-700 text-white rounded-lg px-2 py-2 font-semibold min-h-[44px]">Catat</button>
                <button type="button" disabled={busy || !obsPeriodId} onClick={() => void runQa()} className="border rounded-lg px-2 py-2 font-semibold min-h-[44px]">QA</button>
              </div>
            </form>

            <div className="flex flex-wrap gap-2 pt-2 border-t items-center">
              <input className="border rounded-lg p-2 min-h-[44px] flex-1 min-w-[200px]" placeholder="Report UUID untuk diajukan / ekspor" value={reportId} onChange={(e) => setReportId(e.target.value)} />
              <button type="button" disabled={!reportId} onClick={submitReport} className="bg-amber-600 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px] disabled:opacity-50">Ajukan Laporan</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
