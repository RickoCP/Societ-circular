import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  projects: Array<Record<string, unknown>>;
  tasks: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonTasks: React.FC<Props> = ({ mode, api, projects, tasks, onRefresh, onStatus }) => {
  const [projectId, setProjectId] = useState('');
  const [readiness, setReadiness] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);

  async function computeReadiness(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== 'live' || !projectId) return;
    setBusy(true);
    try {
      const res = await api.post(`/projects/${projectId}/readiness-runs`, {});
      setReadiness(res);
      onStatus(`Evaluasi kesiapan selesai: ${String(res.band)} (${res.score ?? 'N/A'}).`);
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal menghitung skor kesiapan.');
    } finally {
      setBusy(false);
    }
  }

  async function transitionTask(task: Record<string, unknown>, nextStatus: 'IN_PROGRESS' | 'DONE') {
    if (mode !== 'live') return;
    setBusy(true);
    try {
      await api.post(`/tasks/${String(task.id)}/transition`, {
        status: nextStatus,
        expectedVersion: Number(task.version ?? 1),
        resolutionNotes: nextStatus === 'DONE' ? 'Diselesaikan dari ruang kerja Tugas Carbon.' : 'Sedang ditangani.',
      });
      onStatus(`Tugas diperbarui menjadi ${nextStatus}.`);
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal memperbarui status tugas.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Skor Kesiapan & Antrean Tugas</h3>
          <p className="text-xs text-slate-600">
            Menilai pemetaan fasilitas, integritas sumber, cakupan pemantauan, neraca massa, kualitas bukti, tata kelola, dan keuangan.
          </p>
        </div>

        {mode === 'demo' ? (
          <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
            Mode demo tidak menghitung skor kesiapan langsung dari database operasional.
          </p>
        ) : (
          <form onSubmit={(e) => void computeReadiness(e)} className="flex flex-col sm:flex-row gap-2">
            <select className="border rounded-lg p-2 text-xs min-h-[44px] flex-1" required value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">Pilih proyek untuk evaluasi kesiapan</option>
              {projects.map((p) => (
                <option key={String(p.id)} value={String(p.id)}>
                  {String(p.title)}
                </option>
              ))}
            </select>
            <button disabled={busy || !projectId} className="bg-emerald-700 text-white rounded-lg px-4 py-2 text-xs font-semibold min-h-[44px] disabled:opacity-50">
              Hitung Kesiapan
            </button>
          </form>
        )}

        {readiness && (
          <div className="border rounded-lg p-3 bg-slate-50 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900">
                Status: {String(readiness.band)}
              </span>
              <span className="font-bold text-emerald-800">
                Skor: {readiness.score !== null && readiness.score !== undefined ? `${String(readiness.score)} / 100` : 'Belum dapat dinilai'}
              </span>
            </div>
            {Array.isArray(readiness.blockers) && readiness.blockers.length > 0 && (
              <ul className="list-disc list-inside text-red-800 space-y-1">
                {(readiness.blockers as Array<Record<string, unknown>>).map((b, i) => (
                  <li key={i}>
                    <strong>{String(b.code)}:</strong> {String(b.message)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h4 className="font-bold text-sm text-slate-900">Daftar Tugas Operasional ({tasks.length})</h4>
        {tasks.length === 0 ? (
          <p className="text-xs text-slate-600">Tidak ada tugas terbuka saat ini.</p>
        ) : (
          <ul className="space-y-2">
            {tasks.map((t) => (
              <li key={String(t.id)} className="border rounded-lg p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 break-words">{String(t.title)}</span>
                  <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${t.severity === 'CRITICAL' ? 'bg-red-50 text-red-800 border-red-200' : 'bg-amber-50 text-amber-900 border-amber-200'}`}>
                    {String(t.severity)} · {String(t.status)}
                  </span>
                </div>
                <p className="text-slate-600 break-words">{String(t.description)}</p>
                {mode === 'live' && (t.status === 'OPEN' || t.status === 'IN_PROGRESS') && (
                  <div className="flex flex-wrap gap-2">
                    {t.status === 'OPEN' && (
                      <button type="button" disabled={busy} onClick={() => void transitionTask(t, 'IN_PROGRESS')} className="border border-slate-300 rounded-lg px-3 py-1.5 font-semibold min-h-[40px]">
                        Mulai
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => void transitionTask(t, 'DONE')} className="bg-emerald-700 text-white rounded-lg px-3 py-1.5 font-semibold min-h-[40px]">
                      Tandai Selesai
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
