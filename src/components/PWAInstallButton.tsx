/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Download, Check, Smartphone, X } from 'lucide-react';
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
        <div
          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-[#093227] text-[#2CF29B] border border-[#1B604A] ${className}`}
          title="SocieT Circular sudah terpasang di perangkat Anda"
        >
          <Check className="w-4 h-4 text-[#2CF29B] stroke-[2.6] shrink-0" />
          <span>PWA Terpasang</span>
        </div>
      );
    }
    return (
      <div
        className={`flex items-center gap-2 p-2.5 rounded-xl bg-[#093227] border border-[#1B604A] text-[#2CF29B] text-xs font-semibold ${className}`}
      >
        <Check className="w-4 h-4 text-[#2CF29B] shrink-0 stroke-[2.6]" />
        <span>Aplikasi SocieT Circular aktif sebagai Web App (PWA).</span>
      </div>
    );
  }

  return (
    <>
      <button
        onClick={handleClick}
        type="button"
        className={`group inline-flex items-center gap-2 font-bold transition cursor-pointer select-none active:scale-[0.98] ${
          variant === 'compact'
            ? 'px-3 py-2 text-xs rounded-xl bg-[#093227] hover:bg-[#0D4334] text-[#2CF29B] border border-[#1B604A]'
            : 'w-full justify-center py-2.5 px-3 text-xs rounded-xl bg-[#10EB84] hover:bg-[#2CF29B] text-[#03261C] shadow-md font-extrabold'
        } ${className}`}
        title="Pasang SocieT Circular ke HP atau Laptop Anda"
      >
        <Download className="w-4 h-4 text-[#2CF29B] group-hover:-translate-y-0.5 transition-transform shrink-0" />
        <span>Install PWA</span>
      </button>

      {/* Guide Modal for iOS / Unsupported auto-prompt browsers */}
      {showGuideModal && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#06271F] border border-[#1B5C48] text-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-2xl relative"
          >
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="absolute top-4 right-4 p-1 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-[#10EB84]/15 border border-[#10EB84]/35 text-[#2CF29B] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-white text-sm">Pasang SocieT Circular (PWA)</h3>
                <p className="text-[11px] text-[#A2CEBD]">Akses cepat offline &amp; tanpa instalasi Play Store</p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-[#D6EEE5] bg-[#041B16] p-3.5 rounded-xl border border-[#144738] mb-4">
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#10EB84]/20 text-[#2CF29B] flex items-center justify-center text-[10px] font-bold shrink-0">
                  1
                </span>
                <p>
                  <strong>Di Chrome / Android:</strong> Klik menu titik tiga (⋮) di pojok kanan atas, lalu pilih{' '}
                  <em>&quot;Install App&quot;</em> atau <em>&quot;Tambahkan ke Layar Utama&quot;</em>.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#10EB84]/20 text-[#2CF29B] flex items-center justify-center text-[10px] font-bold shrink-0">
                  2
                </span>
                <p>
                  <strong>Di Safari / iPhone:</strong> Ketuk tombol <strong>Bagikan (Share ⎋)</strong> di bawah layar,
                  lalu pilih <strong>&quot;Add to Home Screen&quot; (+)</strong>.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-[#10EB84]/20 text-[#2CF29B] flex items-center justify-center text-[10px] font-bold shrink-0">
                  3
                </span>
                <p>
                  <strong>Di Komputer / PC:</strong> Klik ikon install ⊕ di address bar browser Anda.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#10EB84] hover:bg-[#2CF29B] text-[#03261C] font-extrabold text-xs transition cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
