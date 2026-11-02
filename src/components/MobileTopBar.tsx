/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useApp } from '../context/AppContext';
import { Sparkles, User, ShieldCheck } from 'lucide-react';

interface MobileTopBarProps {
  onOpenMenu?: () => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = () => {
  const { currentUser, isAuthenticated, diversionRate, setShowAuthModal } = useApp();

  // Color badge based on user role
  const getRoleBadgeStyle = () => {
    switch (currentUser.role) {
      case 'SUPER_ADMIN':
        return 'bg-purple-900/60 text-purple-300 border-purple-700/60';
      case 'VILLAGE_ADMIN':
        return 'bg-blue-900/60 text-blue-300 border-blue-700/60';
      case 'TPS_MANAGER':
        return 'bg-emerald-900/60 text-emerald-300 border-emerald-700/60';
      case 'FIELD_COORDINATOR':
        return 'bg-amber-900/60 text-amber-300 border-amber-700/60';
      case 'COLLECTOR':
        return 'bg-orange-900/60 text-orange-300 border-orange-700/60';
      case 'TPS_OPERATOR':
        return 'bg-cyan-900/60 text-cyan-300 border-cyan-700/60';
      case 'WASTE_BANK_OPERATOR':
        return 'bg-teal-900/60 text-teal-300 border-teal-700/60';
      case 'TREASURER':
        return 'bg-indigo-900/60 text-indigo-300 border-indigo-700/60';
      case 'CITIZEN':
        return 'bg-emerald-950 text-emerald-300 border-emerald-600/50';
      case 'BUSINESS_PARTNER':
        return 'bg-amber-950 text-amber-300 border-amber-600/50';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <header className="md:hidden sticky top-0 z-30 bg-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between shadow-md border-b border-slate-800">
      {/* Brand & Role Tag (No hamburger button as requested) */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-emerald-300 flex items-center justify-center text-slate-950 font-black shadow-md shadow-emerald-500/20 shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-sm text-white tracking-tight">TPS3R OS</span>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border truncate max-w-[110px] ${getRoleBadgeStyle()}`}
              title={currentUser.roleLabel}
            >
              {currentUser.roleLabel.replace('Petugas ', '').replace('Operator ', '').replace('Koordinator ', 'Koor ')}
            </span>
          </div>
          <p className="text-[10px] text-slate-400 truncate">Desa Sukamaju Mandiri</p>
        </div>
      </div>

      {/* Metrics & User Profile */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Metric badge */}
        <div className="bg-emerald-950/80 border border-emerald-700/50 px-2 py-0.5 rounded-lg text-right">
          <span className="text-[9px] text-emerald-400 block font-bold leading-tight">Diversion</span>
          <strong className="text-xs text-white leading-tight">{diversionRate}%</strong>
        </div>

        {/* Profile Avatar & Role Switcher */}
        <button
          onClick={() => setShowAuthModal(true)}
          className="p-0.5 rounded-full border-2 border-emerald-500/80 cursor-pointer overflow-hidden relative shadow-sm hover:scale-105 transition"
          title={isAuthenticated ? `${currentUser.name} (${currentUser.roleLabel})` : 'Masuk / Daftar'}
          aria-label="Profil Pengguna & Ganti Peran"
        >
          {isAuthenticated ? (
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-7 h-7 rounded-full object-cover"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-slate-800 flex items-center justify-center text-slate-300">
              <User className="w-4 h-4" />
            </div>
          )}
        </button>
      </div>
    </header>
  );
};
