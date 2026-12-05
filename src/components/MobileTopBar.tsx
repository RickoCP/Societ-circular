/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useApp } from '../context/AppContext';
import { Recycle, User } from 'lucide-react';

interface MobileTopBarProps {
  onOpenMenu?: () => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = () => {
  const { currentUser, isAuthenticated, setShowAuthModal } = useApp();

  return (
    <header className="md:hidden sticky top-0 z-30 bg-gradient-to-r from-[#023529] to-[#044737] text-white mobile-topbar px-3 py-1.5 flex items-center justify-between gap-2 shadow-sm">
      {/* Left: Brand Mark & Title */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[#00DF82] flex items-center justify-center text-[#023529] shadow-sm shrink-0">
          <Recycle className="w-6 h-6 stroke-[2.2]" />
        </div>
        <div className="min-w-0">
          <div className="font-extrabold text-[15px] text-white tracking-tight leading-tight truncate">
            SocieT Circular
          </div>
          <p className="text-[11px] text-emerald-100/80 font-medium leading-tight mt-0.5 truncate">
            TPS 3R • Sukamaju Mandiri
          </p>
        </div>
      </div>

      {/* Right: DEMO Indicator & Profile Avatar */}
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="bg-[#FDF2CE] text-[#6B4E00] text-[11px] font-extrabold tracking-wider px-2 py-1 rounded-lg uppercase shadow-xs">
          DEMO
        </span>

        <button
          onClick={() => setShowAuthModal(true)}
          className="mobile-profile p-0.5 rounded-full border-2 border-emerald-400/75 cursor-pointer overflow-hidden relative shadow-sm hover:scale-105 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          title={isAuthenticated ? `${currentUser.name} (${currentUser.roleLabel})` : 'Masuk / Daftar'}
          aria-label="Profil Pengguna & Ganti Peran"
        >
          {isAuthenticated ? (
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#065744] flex items-center justify-center text-emerald-100">
              <User className="w-5 h-5" />
            </div>
          )}
        </button>
      </div>
    </header>
  );
};
