/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Download, Check, Smartphone, X, Info } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  const handleClick = async () => {
    if (isInstalled) return;

    if (isInstallable) {
      const success = await promptInstall();
      if (success) {
        setJustInstalled(true);
        setTimeout(() => setJustInstalled(false), 4000);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  if (isInstalled || justInstalled) {
    if (variant === 'compact') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 ${className}`}
          title="SocieT Circular sudah terpasang di perangkat Anda"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
          <span>PWA Terpasang</span>
        </span>
      );
    }
    return (
      <div className={`flex items-center gap-2 p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs ${className}`}>
        <Check className="w-4 h-4 text-emerald-400 shrink-0 stroke-[3]" />
        <span>Aplikasi SocieT Circular aktif sebagai Web App (PWA).</span>
      </div>
    );
  }

  return (
    <>
      <button
        onClick={handleClick}
        type="button"
        className={`group inline-flex items-center justify-center gap-1.5 font-bold transition cursor-pointer select-none active:scale-95 ${
          variant === 'compact'
            ? 'px-2.5 py-1 text-[11px] rounded-lg bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-950 shadow-sm shadow-emerald-500/20'
            : 'w-full py-2 px-3 text-xs rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md font-extrabold'
        } ${className}`}
        title="Pasang SocieT Circular ke HP atau Laptop Anda"
      >
        <Download className="w-3.5 h-3.5 group-hover:-translate-y-0.5 transition-transform" />
        <span>Install PWA</span>
      </button>

      {/* Guide Modal for iOS / Unsupported auto-prompt browsers */}
      {showGuideModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 text-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-2xl relative">
            <button
              onClick={() => setShowGuideModal(false)}
              className="absolute top-4 right-4 p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-sm">Pasang SocieT Circular (PWA)</h3>
                <p className="text-[11px] text-slate-400">Akses cepat offline & tanpa instalasi Play Store</p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-slate-300 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 mb-4">
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px] font-bold shrink-0">
                  1
                </span>
                <p>
                  <strong>Di Chrome / Android:</strong> Klik menu titik tiga (⋮) di pojok kanan atas, lalu pilih <em>&quot;Install App&quot;</em> atau <em>&quot;Tambahkan ke Layar Utama&quot;</em>.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px] font-bold shrink-0">
                  2
                </span>
                <p>
                  <strong>Di Safari / iPhone:</strong> Ketuk tombol <strong>Bagikan (Share ⎋)</strong> di bawah layar, lalu pilih <strong>&quot;Add to Home Screen&quot; (+)</strong>.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[10px] font-bold shrink-0">
                  3
                </span>
                <p>
                  <strong>Di Komputer / PC:</strong> Klik ikon install ⊕ di address bar browser Anda.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
