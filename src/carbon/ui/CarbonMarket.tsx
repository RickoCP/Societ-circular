import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import type { HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  units: Array<Record<string, unknown>>;
  exchangeMode: string;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
  onConfirmHighRisk: (req: HighRiskConfirmRequest) => void;
}

export const CarbonMarket: React.FC<Props> = ({
  mode,
  api,
  units,
  exchangeMode,
  onRefresh,
  onStatus,
  onConfirmHighRisk,
}) => {
  const [lotId, setLotId] = useState('');
  const [qty, setQty] = useState('');
  const [channel, setChannel] = useState('IDXCARBON_MANUAL');
  const [extTradeId, setExtTradeId] = useState('');
  const [buyer, setBuyer] = useState('');
  const [seller, setSeller] = useState('');
  const [priceRp, setPriceRp] = useState('');
  const [grossRp, setGrossRp] = useState('');

  function reserveListing(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || !lotId) return;
    onConfirmHighRisk({
      title: 'Ajukan Reservasi Lot untuk Listing',
      targetSummary: `Lot: ${lotId} | Jumlah: ${qty} | Channel: ${channel}`,
      impactNote: 'Saldo tersedia lot akan dikurangi sementara ke saldo reservasi. Ini bukan eksekusi penjualan langsung.',
      confirmLabel: 'Reservasi Lot',
      onConfirm: async () => {
        try {
          await api.post('/listings', { unitLotId: lotId, qty, channel });
          setQty('');
          onStatus('Permintaan reservasi listing tercatat (status REQUESTED).');
          onRefresh();
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Gagal membuat reservasi.');
        }
      },
    });
  }

  function importTrade(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo') return;
    onConfirmHighRisk({
      title: 'Impor Pernyataan Trade (Manual Staging)',
      targetSummary: `Trade ID: ${extTradeId} | Pembeli: ${buyer} | Bruto: Rp ${Number(grossRp || 0).toLocaleString('id-ID')}`,
      impactNote: 'Data trade masuk status REPORTED untuk rekonsiliasi bukti resmi — bukan eksekusi order bursa.',
      confirmLabel: 'Impor Statement',
      onConfirm: async () => {
        try {
          await api.post('/trades/import', {
            provider: channel,
            externalTradeId: extTradeId,
            buyerParty: buyer,
            sellerParty: seller,
            qty: qty || '1.000',
            agreedPriceRp: Number(priceRp),
            grossRp: Number(grossRp),
            tradeDate: new Date().toISOString().slice(0, 10),
          });
          setExtTradeId('');
          onStatus('Statement trade berhasil diimpor ke staging rekonsiliasi.');
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Impor statement trade gagal.');
        }
      },
    });
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">Operasional Pasar & Rekonsiliasi IDXCarbon</h3>
          <p className="text-xs text-slate-600">
            Mode adapter bursa: <strong>{exchangeMode}</strong> (manual-first). SOCIET bukan bursa karbon dan tidak menyediakan eksekusi Buy/Sell simulasi.
          </p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
          <p className="font-bold">Alur Sah (Manual-First)</p>
          <p>1. Ajukan reservasi lot internal & lakukan listing melalui peserta berizin di luar aplikasi.</p>
          <p>2. Unggah bukti trade blotter / settlement resmi untuk dicocokkan menggunakan ID transaksi eksternal.</p>
          <p>3. Pendapatan baru diakui setelah konfirmasi kas & transfer unit oleh pemeriksa berbeda (maker-checker).</p>
        </div>

        {mode === 'live' && (
          <div className="space-y-2 pt-2 border-t text-xs">
            <form onSubmit={reserveListing} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select className="border rounded-lg p-2 min-h-[44px]" required value={lotId} onChange={(e) => setLotId(e.target.value)}>
                <option value="">Pilih unit lot</option>
                {units.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.officialSerialKey)}</option>)}
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Qty reservasi" value={qty} onChange={(e) => setQty(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Channel" value={channel} onChange={(e) => setChannel(e.target.value)} />
              <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Ajukan Reservasi</button>
            </form>

            <form onSubmit={importTrade} className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-2 border-t">
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="External Trade ID" value={extTradeId} onChange={(e) => setExtTradeId(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Pihak pembeli" value={buyer} onChange={(e) => setBuyer(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Pihak penjual" value={seller} onChange={(e) => setSeller(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" type="number" min={0} required placeholder="Harga/unit Rp" value={priceRp} onChange={(e) => setPriceRp(e.target.value)} />
              <input className="border rounded-lg p-2 min-h-[44px]" type="number" min={0} required placeholder="Gross Rp" value={grossRp} onChange={(e) => setGrossRp(e.target.value)} />
              <button className="border border-emerald-700 text-emerald-800 rounded-lg px-3 py-2 font-semibold min-h-[44px]">Impor Statement</button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};
