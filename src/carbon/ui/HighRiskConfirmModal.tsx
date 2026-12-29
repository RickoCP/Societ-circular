import React, { useEffect, useRef, useState } from 'react';

export interface HighRiskConfirmRequest {
  title: string;
  targetSummary: string;
  impactNote: string;
  confirmLabel?: string;
  requireReason?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
}

interface Props {
  request: HighRiskConfirmRequest | null;
  onClose: () => void;
}

export const HighRiskConfirmModal: React.FC<Props> = ({ request, onClose }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!request) return;
    setReason('');
    setBusy(false);
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTimeout(() => inputRef.current?.focus(), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [request, onClose, busy]);

  if (!request) return null;

  const needsReason = request.requireReason !== false;
  const disabled = busy || (needsReason && reason.trim().length < 3);

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!request || disabled) return;
    setBusy(true);
    try {
      await request.onConfirm(reason.trim());
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="high-risk-title"
        className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-4 space-y-3"
      >
        <div className="space-y-1">
          <p className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
            KONFIRMASI RISIKO TINGGI
          </p>
          <h3 id="high-risk-title" className="text-base font-bold text-slate-900">
            {request.title}
          </h3>
        </div>

        <div className="rounded-lg bg-slate-50 border p-3 text-xs space-y-1">
          <p className="font-semibold text-slate-800">{request.targetSummary}</p>
          <p className="text-slate-600">{request.impactNote}</p>
          <p className="text-red-800 font-semibold">Tindakan ini dicatat permanen pada jejak audit append-only.</p>
        </div>

        <form onSubmit={(e) => void handleConfirm(e)} className="space-y-3">
          {needsReason && (
            <label className="block text-xs font-semibold text-slate-800">
              Alasan / Referensi Bukti (wajib)
              <textarea
                ref={inputRef}
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Cantumkan alasan atau nomor dokumen resmi"
                className="mt-1 w-full rounded-lg border p-2 text-sm min-h-[72px] font-normal"
              />
            </label>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700 min-h-[44px]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={disabled}
              className="rounded-lg bg-emerald-700 text-white px-4 py-2 text-sm font-semibold min-h-[44px] disabled:opacity-50"
            >
              {busy ? 'Memproses…' : request.confirmLabel ?? 'Konfirmasi Tindakan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
