import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  facilities: Array<Record<string, unknown>>;
  cases: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
}

export const CarbonFinancing: React.FC<Props> = ({ mode, api, facilities, cases, onRefresh, onStatus }) => {
  const [facilityId, setFacilityId] = useState('');
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [assetKind, setAssetKind] = useState('COMPOST_EQUIPMENT');
  const [amountRp, setAmountRp] = useState('');
  const [partnerCode, setPartnerCode] = useState<'DESADANA' | 'ADAMODAL' | 'OTHER_MANUAL'>('DESADANA');

  async function createCase(e: React.FormEvent) {
    e.preventDefault();
    if (mode !== 'live' || !facilityId || !title || !amountRp) return;
    try {
      const today = new Date().toISOString().slice(0, 10);
      await api.post('/financing-cases', {
        facilityId,
        title,
        purpose: purpose || 'Pengadaan alat pengolahan sampah',
        assetKind,
        requestedAmountRp: Number(amountRp),
        partnerCode,
        periodStart: today,
        periodEnd: today,
      });
      setTitle('');
      setPurpose('');
      setAmountRp('');
      onStatus('Kasus pembiayaan hijau tercatat (mode manual-first; tidak dikirim otomatis ke mitra).');
      onRefresh();
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Gagal membuat kasus pembiayaan.');
    }
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Pembiayaan Hijau & Paket Mitra</h3>
          <p className="text-xs text-slate-600">
            Integrasi otomatis ke DesaDana/AdaModal berstatus <strong>manual-first / belum terkonfigurasi</strong> (mengembalikan <code>PROVIDER_NOT_CONFIGURED</code> bila konektor otomatis dipanggil tanpa kredensial resmi).
          </p>
        </div>

        {mode === 'live' && (
          <form onSubmit={(e) => void createCase(e)} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
            <select className="border rounded-lg p-2 min-h-[44px]" required value={facilityId} onChange={(e) => setFacilityId(e.target.value)}>
              <option value="">Pilih fasilitas</option>
              {facilities.map((f) => (
                <option key={String(f.id)} value={String(f.id)}>
                  {String(f.name)}
                </option>
              ))}
            </select>
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Judul pengajuan" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Tujuan" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Jenis aset" value={assetKind} onChange={(e) => setAssetKind(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" type="number" min={1} required placeholder="Nominal Rp" value={amountRp} onChange={(e) => setAmountRp(e.target.value)} />
            <select className="border rounded-lg p-2 min-h-[44px]" value={partnerCode} onChange={(e) => setPartnerCode(e.target.value as 'DESADANA' | 'ADAMODAL' | 'OTHER_MANUAL')}>
              <option value="DESADANA">DesaDana (manual)</option>
              <option value="ADAMODAL">AdaModal (manual)</option>
              <option value="OTHER_MANUAL">Mitra Manual Lain</option>
            </select>
            <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px] sm:col-span-3 lg:col-span-6">
              Catat Kasus Pembiayaan
            </button>
          </form>
        )}
      </div>

      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h4 className="font-bold text-sm text-slate-900">Kasus Pembiayaan ({cases.length})</h4>
        {cases.length === 0 ? (
          <p className="text-xs text-slate-600">Belum ada kasus pembiayaan hijau yang tercatat.</p>
        ) : (
          <ul className="space-y-2">
            {cases.map((c) => (
              <li key={String(c.id)} className="border rounded-lg p-3 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{String(c.title)}</p>
                  <p className="text-slate-600">
                    Mitra: {String(c.partnerCode)} · Aset: {String(c.assetKind)} · Nominal: Rp {Number(c.requestedAmountRp ?? 0).toLocaleString('id-ID')}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 border text-slate-800 font-semibold self-start">
                  {String(c.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
