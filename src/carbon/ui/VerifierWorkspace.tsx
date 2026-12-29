import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import type { HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  projectsCount: number;
  onStatus: (msg: string) => void;
  onConfirmHighRisk: (req: HighRiskConfirmRequest) => void;
}

export const VerifierWorkspace: React.FC<Props> = ({ mode, api, projectsCount, onStatus, onConfirmHighRisk }) => {
  const [reportId, setReportId] = useState('');
  const [orgRef, setOrgRef] = useState('');
  const [decision, setDecision] = useState('CORRECTION_REQUIRED');
  const [findingDesc, setFindingDesc] = useState('');
  const [ownerId, setOwnerId] = useState('');

  function raiseFinding(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || !reportId) return;
    void api
      .post(`/reports/${reportId}/findings`, { severity: 'MAJOR', description: findingDesc, ownerId })
      .then(() => {
        setFindingDesc('');
        onStatus('Temuan verifikator berhasil dicatat.');
      })
      .catch((err) => onStatus(err instanceof Error ? err.message : 'Gagal mencatat temuan.'));
  }

  function submitVerification() {
    if (mode === 'demo' || !reportId || !orgRef) return;
    onConfirmHighRisk({
      title: 'Catat Keputusan Verifikasi Independen',
      targetSummary: `Report ID: ${reportId} | Org LVV: ${orgRef} | Keputusan: ${decision}`,
      impactNote: 'Keputusan verifikasi tidak dapat diubah diam-diam dan mensyaratkan organisasi independen.',
      confirmLabel: 'Simpan Keputusan',
      onConfirm: async (reason) => {
        try {
          await api.post(`/reports/${reportId}/verification-record`, {
            reviewType: 'VERIFICATION',
            decision,
            verifierOrgRef: orgRef,
            summary: reason,
          });
          onStatus(`Keputusan verifikasi ${decision} tersimpan.`);
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Verifikasi ditolak server.');
        }
      },
    });
  }

  return (
    <section className="bg-white border rounded-xl p-3 space-y-3 text-xs">
      <div>
        <h3 className="font-bold text-sm text-slate-900">Data Room Verifikator Independen</h3>
        <p className="text-slate-600">
          Akses terbatas hanya pada proyek yang ditugaskan melalui grant <code>VERIFIER</code> independen. Role internal tidak dapat menggantikan verifikator independen dan tidak melihat data rumah tangga.
        </p>
        <p className="text-slate-700 mt-1">
          {mode === 'demo'
            ? 'Mode simulasi: 1 laporan contoh siap ditinjau (TEST-ONLY, tidak dapat ditandatangani resmi).'
            : `Jumlah proyek dalam cakupan sesi: ${projectsCount}`}
        </p>
      </div>

      {mode === 'live' && (
        <div className="space-y-2 pt-2 border-t">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input className="border rounded-lg p-2 min-h-[44px]" placeholder="Report UUID" value={reportId} onChange={(e) => setReportId(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" placeholder="Org Ref LVV independen" value={orgRef} onChange={(e) => setOrgRef(e.target.value)} />
            <select className="border rounded-lg p-2 min-h-[44px]" value={decision} onChange={(e) => setDecision(e.target.value)}>
              <option value="CORRECTION_REQUIRED">CORRECTION_REQUIRED</option>
              <option value="VERIFIED">VERIFIED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>
          <button type="button" disabled={!reportId || !orgRef} onClick={submitVerification} className="bg-indigo-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px] disabled:opacity-50">
            Catat Keputusan Verifikasi
          </button>

          <form onSubmit={raiseFinding} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t">
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Deskripsi temuan" value={findingDesc} onChange={(e) => setFindingDesc(e.target.value)} />
            <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="ID penanggung jawab" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} />
            <button disabled={!reportId} className="border border-indigo-700 text-indigo-800 rounded-lg px-3 py-2 font-semibold min-h-[44px] disabled:opacity-50">Ajukan Temuan</button>
          </form>
        </div>
      )}
    </section>
  );
};
