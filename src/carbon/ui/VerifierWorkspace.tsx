import React from 'react';

interface Props {
  mode: 'live' | 'demo';
  projectsCount: number;
}

export const VerifierWorkspace: React.FC<Props> = ({ mode, projectsCount }) => {
  return (
    <section className="bg-white border rounded-xl p-3 space-y-2 text-xs">
      <h3 className="font-bold text-sm text-slate-900">Data Room Verifikator Independen</h3>
      <p className="text-slate-600">
        Akses terbatas hanya pada proyek yang ditugaskan melalui grant <code>VERIFIER</code> independen. Role internal tidak dapat menggantikan verifikator independen dan tidak melihat data rumah tangga.
      </p>
      <p className="text-slate-700">
        {mode === 'demo'
          ? 'Mode simulasi: 1 laporan contoh siap ditinjau (TEST-ONLY, tidak dapat ditandatangani resmi).'
          : `Jumlah proyek dalam cakupan sesi: ${projectsCount}`}
      </p>
    </section>
  );
};
