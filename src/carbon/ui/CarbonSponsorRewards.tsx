import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  programs: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonSponsorRewards: React.FC<Props> = ({ mode, api, programs, onRefresh, onStatus }) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [sponsorName, setSponsorName] = useState('');
  const [maxPoints, setMaxPoints] = useState('1000');
  const [bonusPoints, setBonusPoints] = useState('10');
  const [summaryById, setSummaryById] = useState<Record<string, { awardsCount: number; uniqueHouseholdsReached: number }>>({});

  async function createProgram(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== 'live' || !code || !name || !sponsorName) return;
    try {
      await api.post('/reward-programs', {
        code,
        name,
        sponsorName,
        maxPoints: Number(maxPoints),
        bonusPointsPerActivity: Number(bonusPoints),
        validFrom: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }),
      });
      setCode('');
      setName('');
      setSponsorName('');
      onStatus('Program reward sponsor berhasil dibuat (DRAFT, menunggu persetujuan pemeriksa berbeda).');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal membuat program reward sponsor.');
    }
  }

  async function approveProgram(id: string) {
    if (mode !== 'live') return;
    try {
      await api.post(`/reward-programs/${id}/approve`, {});
      onStatus('Program reward sponsor disetujui (ACTIVE).');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal menyetujui program (wajib maker-checker berbeda).');
    }
  }

  async function loadSummary(id: string) {
    if (mode !== 'live') return;
    try {
      const res = await api.get(`/reward-programs/${id}/summary`);
      setSummaryById((prev) => ({
        ...prev,
        [id]: {
          awardsCount: Number(res.awardsCount ?? 0),
          uniqueHouseholdsReached: Number(res.uniqueHouseholdsReached ?? 0),
        },
      }));
      onStatus('Ringkasan agregat non-PII berhasil dimuat.');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal memuat ringkasan program.');
    }
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Reward Sponsor & Penukaran Mitra</h3>
          <p className="text-xs text-slate-600">
            Menggunakan satu ledger Green Point Circular yang sama. Ringkasan sponsor bebas identitas/PII rumah tangga.
          </p>
        </div>

        {mode === 'live' && (
          <form onSubmit={(e) => void createProgram(e)} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Kode (mis. SP-2026)" value={code} onChange={(e) => setCode(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Nama program" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Sponsor" value={sponsorName} onChange={(e) => setSponsorName(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" type="number" min={1} required placeholder="Plafon poin" value={maxPoints} onChange={(e) => setMaxPoints(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" type="number" min={1} required placeholder="Bonus/aksi" value={bonusPoints} onChange={(e) => setBonusPoints(e.target.value)} />
            <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Buat Program</button>
          </form>
        )}
      </div>

      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h4 className="font-bold text-sm text-slate-900">Daftar Program ({programs.length})</h4>
        {programs.length === 0 ? (
          <p className="text-xs text-slate-600">Belum ada program reward sponsor.</p>
        ) : (
          <ul className="space-y-2">
            {programs.map((p) => {
              const id = String(p.id);
              const max = Number(p.maxPoints ?? 0);
              const used = Number(p.usedPoints ?? 0);
              const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
              const sum = summaryById[id];
              return (
                <li key={id} className="border rounded-lg p-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {String(p.name)} ({String(p.code)})
                      </p>
                      <p className="text-slate-600">
                        Sponsor: {String(p.sponsorName)} · Bonus: {String(p.bonusPointsPerActivity)} poin · Status: <strong>{String(p.status)}</strong>
                      </p>
                    </div>
                    {mode === 'live' && (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void loadSummary(id)} className="border border-slate-300 text-slate-800 rounded-lg px-3 py-1.5 font-semibold min-h-[40px]">
                          Lihat Ringkasan
                        </button>
                        {p.status === 'DRAFT' && (
                          <button type="button" onClick={() => void approveProgram(id)} className="border border-emerald-700 text-emerald-800 rounded-lg px-3 py-1.5 font-semibold min-h-[40px]">
                            Setujui
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-600">
                      <span>Terpakai: {used} poin</span>
                      <span>Sisa: {Math.max(0, max - used)} / {max} poin ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  {sum && (
                    <p className="text-[11px] text-emerald-900 bg-emerald-50 rounded-md px-2 py-1">
                      Penyaluran tercatat: <strong>{sum.awardsCount}</strong> · Rumah tangga unik (agregat non-PII): <strong>{sum.uniqueHouseholdsReached}</strong>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
