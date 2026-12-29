import React from 'react';

interface Props {
  exchangeMode: string;
}

export const CarbonMarket: React.FC<Props> = ({ exchangeMode }) => {
  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h3 className="font-bold text-sm text-slate-900">Operasional Pasar & Rekonsiliasi IDXCarbon</h3>
        <p className="text-xs text-slate-600">
          Mode adapter bursa: <strong>{exchangeMode}</strong> (manual-first). SOCIET bukan bursa karbon dan tidak menyediakan eksekusi Buy/Sell simulasi.
        </p>
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
          <p className="font-bold">Alur Sah (Manual-First)</p>
          <p>1. Ajukan reservasi lot internal & lakukan listing melalui peserta berizin di luar aplikasi.</p>
          <p>2. Unggah bukti trade blotter / settlement resmi untuk dicocokkan menggunakan ID transaksi eksternal.</p>
          <p>3. Pendapatan baru diakui setelah konfirmasi kas & transfer unit oleh pemeriksa berbeda (maker-checker).</p>
        </div>
      </div>
    </section>
  );
};
