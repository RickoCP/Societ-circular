import React, { useState } from 'react';
import type { CarbonApiClient } from './useCarbonApi.ts';
import type { HighRiskConfirmRequest } from './HighRiskConfirmModal.tsx';

interface Props {
  mode: 'live' | 'demo';
  api: CarbonApiClient;
  auditEvents: Array<Record<string, unknown>>;
  reconciliation: Record<string, unknown> | null;
  projects: Array<Record<string, unknown>>;
  onRefresh: () => void;
  onStatus: (msg: string) => void;
  onConfirmHighRisk: (req: HighRiskConfirmRequest) => void;
}

export const CarbonAudit: React.FC<Props> = ({
  mode,
  api,
  auditEvents,
  reconciliation,
  projects,
  onRefresh,
  onStatus,
  onConfirmHighRisk,
}) => {
  const [actorId, setActorId] = useState('');
  const [capability, setCapability] = useState('MRV_ANALYST');
  const [projectId, setProjectId] = useState('');
  const [orgRef, setOrgRef] = useState('');

  function issueGrant(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'demo' || !actorId) return;
    onConfirmHighRisk({
      title: 'Terbitkan Grant Kapabilitas Carbon',
      targetSummary: `Aktor: ${actorId} | Kapabilitas: ${capability} | Proyek: ${projectId || 'Tenant-wide'}`,
      impactNote: 'Grant memberi izin akses scoped sesuai kapabilitas dan dapat dicabut kapan saja.',
      confirmLabel: 'Terbitkan Grant',
      onConfirm: async (reason) => {
        try {
          await api.post('/grants', {
            actorId,
            capability,
            ...(projectId ? { projectId } : {}),
            ...(orgRef ? { organizationRef: orgRef } : {}),
            reason,
          });
          setActorId('');
          setOrgRef('');
          onStatus(`Grant ${capability} berhasil diterbitkan.`);
          onRefresh();
        } catch (err) {
          onStatus(err instanceof Error ? err.message : 'Gagal menerbitkan grant.');
        }
      },
    });
  }

  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-3">
        <h3 className="font-bold text-sm text-slate-900">Audit Append-Only, Grant Akses & Rekonsiliasi Integritas</h3>
        {mode === 'demo' ? (
          <p className="text-xs text-slate-600">Pada mode live, seluruh aksi mutasi Carbon direkam dengan rantai digest SHA-256 dan trigger SQL append-only (UPDATE/DELETE diblokir).</p>
        ) : (
          <div className="space-y-3 text-xs">
            {reconciliation && (
              <div className={`border rounded-lg p-2 ${reconciliation.balanced ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-900'}`}>
                Status rekonsiliasi: <strong>{reconciliation.balanced ? 'SEIMBANG' : 'ADA DISKREPANSI'}</strong>
              </div>
            )}

            <form onSubmit={issueGrant} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t">
              <input className="border rounded-lg p-2 min-h-[44px]" required placeholder="Actor ID penerima" value={actorId} onChange={(e) => setActorId(e.target.value)} />
              <select className="border rounded-lg p-2 min-h-[44px]" value={capability} onChange={(e) => setCapability(e.target.value)}>
                <option value="MRV_ANALYST">MRV_ANALYST</option>
                <option value="MRV_REVIEWER">MRV_REVIEWER</option>
                <option value="VERIFIER">VERIFIER</option>
                <option value="REGISTRY_OPERATOR">REGISTRY_OPERATOR</option>
                <option value="MARKET_RECONCILER">MARKET_RECONCILER</option>
                <option value="FINANCE_APPROVER">FINANCE_APPROVER</option>
                <option value="ESG_VIEWER">ESG_VIEWER</option>
              </select>
              <select className="border rounded-lg p-2 min-h-[44px]" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">Cakupan tenant (semua proyek)</option>
                {projects.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.title)}</option>)}
              </select>
              <input className="border rounded-lg p-2 min-h-[44px]" placeholder="Org ref (wajib verifier)" value={orgRef} onChange={(e) => setOrgRef(e.target.value)} />
              <button className="bg-emerald-700 text-white rounded-lg px-3 py-2 font-semibold min-h-[44px]">Terbitkan Grant</button>
            </form>

            {auditEvents.length === 0 ? (
              <p className="text-slate-500">Belum tersedia jejak audit Carbon.</p>
            ) : (
              <div className="space-y-1 max-h-72 overflow-y-auto">
                {auditEvents.map((e, idx) => (
                  <article key={String(e.id ?? idx)} className="border rounded-lg p-2">
                    <p className="font-bold">{String(e.action)} · {String(e.entityType)}</p>
                    <p className="text-slate-600">Aktor: {String(e.actorId)} ({String(e.actorRole)}) · {String(e.createdAt)}</p>
                    <p className="font-mono text-[10px] text-slate-500 break-all">Digest: {String(e.eventDigest)}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
