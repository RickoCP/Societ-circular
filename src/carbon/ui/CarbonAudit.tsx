import React from 'react';

interface Props {
  mode: 'live' | 'demo';
  auditEvents: Array<Record<string, unknown>>;
  reconciliation: Record<string, unknown> | null;
}

export const CarbonAudit: React.FC<Props> = ({ mode, auditEvents, reconciliation }) => {
  return (
    <section className="space-y-3">
      <div className="bg-white border rounded-xl p-3 space-y-2">
        <h3 className="font-bold text-sm text-slate-900">Audit Append-Only & Rekonsiliasi Integritas</h3>
        {mode === 'demo' ? (
          <p className="text-xs text-slate-600">Pada mode live, seluruh aksi mutasi Carbon direkam dengan rantai digest SHA-256 dan trigger SQL append-only (UPDATE/DELETE diblokir).</p>
        ) : (
          <div className="space-y-2 text-xs">
            {reconciliation && (
              <div className={`border rounded-lg p-2 ${reconciliation.balanced ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-900'}`}>
                Status rekonsiliasi: <strong>{reconciliation.balanced ? 'SEIMBANG' : 'ADA DISKREPANSI'}</strong>
              </div>
            )}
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
