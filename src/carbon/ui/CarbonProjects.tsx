import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import { DEMO_CARBON_SITES } from '../mock/demoCarbonSandbox.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  projects: Array<Record<string, unknown>>;
  facilities: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonProjects: React.FC<Props> = ({ mode, api, projects, facilities, onRefresh, onStatus }) => {
  const [title, setTitle] = useState('');
  const [proponentRef, setProponentRef] = useState('');
  const [projectType, setProjectType] = useState('COMPOST_AEROBIC');
  const [siteCode, setSiteCode] = useState('');
  const [siteName, setSiteName] = useState('');
  const [orgRef, setOrgRef] = useState('');
  const [busy, setBusy] = useState(false);

  async function createFacility(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo') return;
    setBusy(true);
    try {
      await api.post('/facilities', {
        organizationRef: orgRef,
        siteCode,
        name: siteName,
        legalOperator: orgRef,
      });
      setSiteCode('');
      setSiteName('');
      onStatus('Fasilitas Carbon berhasil didaftarkan.');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal mendaftarkan fasilitas.');
    } finally {
      setBusy(false);
    }
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo') return;
    setBusy(true);
    try {
      await api.post('/projects', { proponentRef, title, projectType });
      setTitle('');
      setProponentRef('');
      onStatus('Proyek draf Carbon berhasil dibuat (belum layak sebelum seleksi & hak karbon).');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal membuat proyek.');
    } finally {
      setBusy(false);
    }
  }

  const displayFacilities: Array<Record<string, unknown>> = mode === 'demo' ? DEMO_CARBON_SITES : facilities;

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h3 className="font-bold text-sm text-slate-900">Registry Fasilitas & Mapping</h3>
        <p className="text-xs text-slate-600">Tidak memakai default <code>tps_001</code> lintas tenant. Setiap fasilitas wajib dipetakan & diverifikasi.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {displayFacilities.length === 0 ? (
            <p className="text-xs text-slate-500">Belum tersedia fasilitas terdaftar.</p>
          ) : (
            displayFacilities.map((f, idx) => (
              <article key={String(f.id ?? idx)} className="border rounded-lg p-3 text-xs space-y-1 bg-slate-50">
                <p className="font-bold text-slate-900">{String(f.name ?? f.siteCode)}</p>
                <p className="text-slate-600">Kode: {String(f.siteCode ?? '—')}</p>
                <p className="text-slate-600">Status: {String(f.legacyMapping ?? (f.active ? 'AKTIF' : 'NONAKTIF'))}</p>
                {Boolean(f.calibration) && (
                  <span className={`inline-block px-2 py-0.5 rounded font-semibold ${f.calibration === 'EXPIRED' ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
                    Kalibrasi: {String(f.calibration)}
                  </span>
                )}
              </article>
            ))
          )}
        </div>

        {mode === 'live' && (
          <form onSubmit={(e) => void createFacility(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t">
            <input className="border rounded-lg p-2 text-sm min-h-[44px]" required placeholder="Kode site (cth: KRW-01)" value={siteCode} onChange={(e) => setSiteCode(e.target.value)} />
            <input className="border rounded-lg p-2 text-sm min-h-[44px]" required placeholder="Nama fasilitas" value={siteName} onChange={(e) => setSiteName(e.target.value)} />
            <input className="border rounded-lg p-2 text-sm min-h-[44px]" required placeholder="Operator legal / Org Ref" value={orgRef} onChange={(e) => setOrgRef(e.target.value)} />
            <button disabled={busy} className="bg-emerald-700 text-white rounded-lg px-3 py-2 text-sm font-semibold min-h-[44px] disabled:opacity-50">Daftarkan Fasilitas</button>
          </form>
        )}
      </div>

      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h3 className="font-bold text-sm text-slate-900">Proyek Karbon & Seleksi Eligibility</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {mode === 'demo' ? (
            <article className="border rounded-lg p-3 text-xs bg-amber-50/50 space-y-1">
              <p className="font-bold text-slate-900">Proyek Pilot Kompos Aerobik (Simulasi TEST-ONLY)</p>
              <p className="text-slate-600">Tipe: COMPOST_AEROBIC · Status: SCREENING · Eligibility: HOLD</p>
              <p className="text-amber-800">Gate belum lolos: persetujuan metodologi resmi & hak karbon.</p>
            </article>
          ) : projects.length === 0 ? (
            <p className="text-xs text-slate-500">Belum tersedia proyek karbon pada tenant ini.</p>
          ) : (
            projects.map((p, idx) => (
              <article key={String(p.id ?? idx)} className="border rounded-lg p-3 text-xs space-y-1">
                <p className="font-bold text-slate-900">{String(p.title)}</p>
                <p className="text-slate-600">Tipe: {String(p.projectType)} · Status: {String(p.status)} · v{String(p.version ?? 1)}</p>
                <p className="text-slate-600">Eligibility: {String(p.eligibilityDecision ?? 'Belum dievaluasi')}</p>
              </article>
            ))
          )}
        </div>

        {mode === 'live' && (
          <form onSubmit={(e) => void createProject(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t">
            <input className="border rounded-lg p-2 text-sm min-h-[44px]" required placeholder="Judul proyek" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className="border rounded-lg p-2 text-sm min-h-[44px]" required placeholder="Proponent legal" value={proponentRef} onChange={(e) => setProponentRef(e.target.value)} />
            <select className="border rounded-lg p-2 text-sm min-h-[44px]" value={projectType} onChange={(e) => setProjectType(e.target.value)}>
              <option value="COMPOST_AEROBIC">Pengomposan Aerobik (Pilot)</option>
              <option value="MAGGOT_BSF">BSF (Gate P3)</option>
              <option value="BIOGAS">Biogas (Gate P3)</option>
              <option value="RECYCLING">Daur Ulang (Gate P2–P3)</option>
              <option value="TRANSPORT">Optimasi Transport (Gate P3)</option>
              <option value="BIOCHAR">Biochar (Gate P3)</option>
            </select>
            <button disabled={busy} className="bg-emerald-700 text-white rounded-lg px-3 py-2 text-sm font-semibold min-h-[44px] disabled:opacity-50">Buat Draf Proyek</button>
          </form>
        )}
      </div>
    </section>
  );
};
