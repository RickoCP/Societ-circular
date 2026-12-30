import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  accounts: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonCorporate: React.FC<Props> = ({ mode, api, accounts, onRefresh, onStatus }) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== 'live' || !code || !name) return;
    try {
      await api.post('/service-accounts', { code, name, ...(industry ? { industry } : {}) });
      setCode('');
      setName('');
      setIndustry('');
      onStatus('Akun pelanggan korporasi berhasil ditambahkan.');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal membuat akun pelanggan.');
    }
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Layanan Perusahaan (B2B)</h3>
          <p className="text-xs text-slate-600">
            Seluruh laporan berlabel <strong>"Laporan layanan pengolahan sampah"</strong>, terisolasi per pelanggan, dan bebas PII warga.
          </p>
        </div>

        {mode === 'live' && (
          <form onSubmit={(e) => void createAccount(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Kode akun (mis. CORP-A)" value={code} onChange={(e) => setCode(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Nama perusahaan" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" placeholder="Industri (opsional)" value={industry} onChange={(e) => setIndustry(e.target.value)} />
            <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Tambah Pelanggan</button>
          </form>
        )}
      </div>

      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h4 className="font-bold text-sm text-slate-900">Akun Pelanggan ({accounts.length})</h4>
        {accounts.length === 0 ? (
          <p className="text-xs text-slate-600">Belum ada akun pelanggan layanan sampah korporasi.</p>
        ) : (
          <ul className="space-y-2">
            {accounts.map((a) => (
              <li key={String(a.id)} className="border rounded-lg p-3 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{String(a.name)}</p>
                  <p className="text-slate-600">
                    {String(a.code)}
                    {a.industry ? ` · ${String(a.industry)}` : ''}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold self-start">
                  {a.active ? 'Aktif' : 'Nonaktif'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
