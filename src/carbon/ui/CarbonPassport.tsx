import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  facilities: Array<Record<string, unknown>>;
  passports: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonPassport: React.FC<Props> = ({ mode, api, facilities, passports, onRefresh, onStatus }) => {
  const [facilityId, setFacilityId] = useState('');
  const [objectKind, setObjectKind] = useState<'WEIGHING' | 'BATCH' | 'RESIDUE'>('WEIGHING');
  const [objectRef, setObjectRef] = useState('');
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [resolveInput, setResolveInput] = useState('');
  const [resolvedResult, setResolvedResult] = useState<Record<string, unknown> | null>(null);

  async function createPassport(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== 'live' || !facilityId || !objectRef) return;
    try {
      const res = await api.post('/passports', { facilityId, objectKind, objectRef });
      setObjectRef('');
      onStatus(`Paspor ${String(res.passportCode)} berhasil dibuat.`);
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal membuat paspor.');
    }
  }

  async function issueToken(passportId: string, scope: 'CUSTOMER' | 'INTERNAL') {
    if (mode !== 'live') return;
    try {
      const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
      const res = await api.post(`/passports/${passportId}/tokens`, { scope, expiresAt });
      setIssuedToken(String(res.token ?? ''));
      onStatus('Token QR sekali tampil berhasil dibuat. Segera simpan atau bagikan secara aman.');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal menerbitkan token QR.');
    }
  }

  async function resolveToken(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== 'live' || !resolveInput.trim()) return;
    setResolvedResult(null);
    try {
      const res = await api.post('/passports/resolve', { token: resolveInput.trim() });
      setResolvedResult(res);
      onStatus('Token QR valid dan paspor ditemukan.');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Token QR tidak valid atau dicabut.');
    }
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Paspor Digital Sampah & Token QR</h3>
          <p className="text-xs text-slate-600">Bukan sertifikat kredit karbon resmi. Tampilan pelanggan bebas PII rumah tangga.</p>
        </div>

        {issuedToken && (
          <div role="status" className="bg-emerald-50 border border-emerald-300 rounded-lg p-3 text-xs space-y-1">
            <p className="font-bold text-emerald-950">Token QR Sekali Tampil:</p>
            <code className="block break-all bg-white border rounded p-2 text-emerald-900">{issuedToken}</code>
            <button type="button" onClick={() => setIssuedToken(null)} className="text-emerald-800 underline text-[11px]">
              Tutup token
            </button>
          </div>
        )}

        {mode === 'live' && (
          <>
            <form onSubmit={(e) => void createPassport(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
              <select className="border rounded-lg p-2 min-h-[44px]" required value={facilityId} onChange={(e) => setFacilityId(e.target.value)}>
                <option value="">Pilih fasilitas</option>
                {facilities.map((f) => (
                  <option key={String(f.id)} value={String(f.id)}>
                    {String(f.name)}
                  </option>
                ))}
              </select>
              <select className="border rounded-lg p-2 min-h-[44px]" value={objectKind} onChange={(e) => setObjectKind(e.target.value as 'WEIGHING' | 'BATCH' | 'RESIDUE')}>
                <option value="WEIGHING">Penimbangan</option>
                <option value="BATCH">Batch Pengolahan</option>
                <option value="RESIDUE">Transfer Residu</option>
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Kode objek (mis. WGH-001)" value={objectRef} onChange={(e) => setObjectRef(e.target.value)} />
              <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Buat Paspor</button>
            </form>

            <form onSubmit={(e) => void resolveToken(e)} className="flex flex-col sm:flex-row gap-2 pt-2 border-t text-xs">
              <input className="border rounded-lg p-2 min-h-[44px] flex-1" placeholder="Tempel token QR untuk verifikasi paspor…" value={resolveInput} onChange={(e) => setResolveInput(e.target.value)} />
              <button className="border border-emerald-700 text-emerald-800 rounded-lg px-4 py-2 font-semibold min-h-[44px]">Periksa QR</button>
            </form>
          </>
        )}

        {resolvedResult && (
          <div className="border rounded-lg p-3 bg-slate-50 text-xs space-y-1">
            <p className="font-bold">Hasil Resolusi ({String(resolvedResult.scope)})</p>
            <pre className="whitespace-pre-wrap break-all text-[11px]">{JSON.stringify(resolvedResult.passport, null, 2)}</pre>
          </div>
        )}
      </div>

      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h4 className="font-bold text-sm text-slate-900">Daftar Paspor ({passports.length})</h4>
        {passports.length === 0 ? (
          <p className="text-xs text-slate-600">Belum ada paspor digital yang tercatat.</p>
        ) : (
          <ul className="space-y-2">
            {passports.map((p) => (
              <li key={String(p.id)} className="border rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 break-words">{String(p.passportCode)}</p>
                  <p className="text-slate-600">
                    {String(p.objectKind)} · {String(p.objectRef)} · {String(p.status)}
                  </p>
                </div>
                {mode === 'live' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void issueToken(String(p.id), 'CUSTOMER')} className="border border-emerald-700 text-emerald-800 rounded-lg px-3 py-1.5 font-semibold min-h-[40px]">
                      QR Pelanggan
                    </button>
                    <button type="button" onClick={() => void issueToken(String(p.id), 'INTERNAL')} className="border border-slate-300 rounded-lg px-3 py-1.5 font-semibold min-h-[40px]">
                      QR Internal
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
