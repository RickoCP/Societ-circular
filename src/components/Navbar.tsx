/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { CURRENT_USER_SESSIONS } from '../mock/seedData';
import { UserRole } from '../types';
import {
  AlertTriangle,
  Award,
  CheckCircle,
  ChevronDown,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  Truck,
  User,
  Users,
} from 'lucide-react';

export const Navbar: React.FC<{ activeTab: string; setActiveTab: (tab: string) => void }> = ({
  activeTab,
  setActiveTab,
}) => {
  const {
    currentUser,
    switchRole,
    diversionRate,
    activeRequestsCount,
    overdueAlertCount,
    runDemoA,
    runDemoB,
    runDemoC,
    resetToSeed,
  } = useApp();

  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showDemoMenu, setShowDemoMenu] = useState(false);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);

  const triggerDemo = (type: 'A' | 'B' | 'C') => {
    setShowDemoMenu(false);
    if (type === 'A') {
      runDemoA();
      setDemoNotice('Demo Skenario A Dijalankan: Warga A (Organik) dijemput ➔ Scan QR ➔ Sangat Baik ➔ +15 Green Point.');
    } else if (type === 'B') {
      runDemoB();
      setDemoNotice('Demo Skenario B Dijalankan: Warga B setor Bank Sampah (2kg PET + 4kg Kardus) ➔ Saldo & Stok Naik ➔ Penjualan Offtaker.');
    } else if (type === 'C') {
      runDemoC();
      setDemoNotice('Demo Skenario C Dijalankan: Warga C Overdue 48j ➔ Re-assign ke Collector & Armada 02 ➔ Selesai.');
    }
    setTimeout(() => setDemoNotice(null), 6000);
  };

  const rolesList: UserRole[] = [
    'TPS_MANAGER',
    'COLLECTOR',
    'CITIZEN',
    'BUSINESS_PARTNER',
    'WASTE_BANK_OPERATOR',
    'TPS_OPERATOR',
    'FIELD_COORDINATOR',
    'TREASURER',
    'VILLAGE_ADMIN',
    'SUPER_ADMIN',
  ];

  return (
    <header className="bg-slate-900 text-white sticky top-0 z-50 shadow-md border-b border-slate-800">
      {/* Top Banner / Demo Notice */}
      {demoNotice && (
        <div className="bg-emerald-600 px-4 py-2 text-xs md:text-sm font-medium flex items-center justify-between animate-fadeIn text-white">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-100 shrink-0" />
            <span>{demoNotice}</span>
          </div>
          <button
            onClick={() => setDemoNotice(null)}
            className="text-xs bg-emerald-700 hover:bg-emerald-800 px-2 py-0.5 rounded cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Logo & Platform Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Sparkles className="w-5 h-5 text-slate-950 font-bold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base sm:text-lg tracking-tight text-white">
                  TPS3R OS
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 rounded-full border border-emerald-500/30">
                  Command Center
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                KSM Berkah Mandiri Sukamaju
              </p>
            </div>
          </div>

          {/* Center: Live North Star & Ops KPI badges */}
          <div className="hidden lg:flex items-center gap-3 text-xs">
            {/* North Star Metric Pill */}
            <div className="flex items-center gap-2 bg-emerald-950/80 border border-emerald-500/40 px-3 py-1.5 rounded-full text-emerald-300 font-medium shadow-inner">
              <Award className="w-4 h-4 text-emerald-400" />
              <span>North Star:</span>
              <strong className="text-white text-sm font-bold">{diversionRate}%</strong>
              <span className="text-[10px] text-emerald-400/80">Diversion Rate</span>
            </div>

            {/* Active Requests */}
            <div className="flex items-center gap-1.5 bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-300">
              <Truck className="w-3.5 h-3.5 text-blue-400" />
              <span>Request Aktif:</span>
              <span className="font-semibold text-white">{activeRequestsCount}</span>
            </div>

            {/* Overdue Alerts */}
            {overdueAlertCount > 0 && (
              <div
                onClick={() => setActiveTab('complaints')}
                className="flex items-center gap-1.5 bg-rose-950/60 border border-rose-500/40 px-2.5 py-1.5 rounded-lg text-rose-300 cursor-pointer hover:bg-rose-900/60 transition"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                <span>Overdue:</span>
                <span className="font-bold text-white bg-rose-600 px-1.5 py-0.2 rounded-full text-[10px]">
                  {overdueAlertCount}
                </span>
              </div>
            )}
          </div>

          {/* Right: Demo Scenarios + Role Switcher */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Demo Scenarios Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowDemoMenu(!showDemoMenu)}
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 transition cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span className="hidden sm:inline">Simulasi Demo</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {showDemoMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
                    onClick={() => setShowDemoMenu(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl p-2.5 z-50 text-xs animate-fadeIn">
                    <div className="px-2 py-1.5 text-slate-400 font-semibold text-[10px] uppercase tracking-wider border-b border-slate-700/60 mb-1 flex items-center justify-between">
                      <span>Pilih Skenario Interaktif (Pasal 56)</span>
                      <button
                        onClick={() => setShowDemoMenu(false)}
                        className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <button
                      onClick={() => triggerDemo('A')}
                      className="w-full text-left p-2.5 rounded-xl hover:bg-slate-700 transition flex items-start gap-2.5 cursor-pointer text-slate-200"
                    >
                      <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                        A
                      </span>
                      <div>
                        <div className="font-semibold text-white">Warga A: Organik & Green Point</div>
                        <div className="text-[11px] text-slate-400 leading-snug">
                          Scan QR ➔ Penilaian Sangat Baik ➔ +15 Poin ➔ Map Hijau
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => triggerDemo('B')}
                      className="w-full text-left p-2.5 rounded-xl hover:bg-slate-700 transition flex items-start gap-2.5 cursor-pointer text-slate-200 mt-1"
                    >
                      <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                        B
                      </span>
                      <div>
                        <div className="font-semibold text-white">Warga B: Bank Sampah & Off-taker</div>
                        <div className="text-[11px] text-slate-400 leading-snug">
                          Setor 2kg PET + 4kg Kardus ➔ Saldo Dompet ➔ Jual Recycler
                        </div>
                      </div>
                    </button>

                    <button
                      onClick={() => triggerDemo('C')}
                      className="w-full text-left p-2.5 rounded-xl hover:bg-slate-700 transition flex items-start gap-2.5 cursor-pointer text-slate-200 mt-1"
                    >
                      <span className="w-6 h-6 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                        C
                      </span>
                      <div>
                        <div className="font-semibold text-white">Warga C: SLA Breach & Reassignment</div>
                        <div className="text-[11px] text-slate-400 leading-snug">
                          Overdue 48j ➔ Supervisor Alert ➔ Re-assign armada ➔ Selesai
                        </div>
                      </div>
                    </button>

                    <div className="border-t border-slate-700/60 mt-1.5 pt-1.5">
                      <button
                        onClick={() => {
                          resetToSeed();
                          setShowDemoMenu(false);
                          setDemoNotice('Database berhasil di-reset ke kondisi awal simulasi.');
                          setTimeout(() => setDemoNotice(null), 4000);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 flex items-center gap-2 cursor-pointer font-medium"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Data ke Awal (Seed)</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Role Switcher Pill */}
            <div className="relative">
              <button
                onClick={() => setShowRoleModal(!showRoleModal)}
                className="flex items-center gap-1.5 sm:gap-2 bg-gradient-to-r from-emerald-600/30 to-teal-600/30 hover:from-emerald-600/40 hover:to-teal-600/40 border border-emerald-500/40 text-emerald-200 px-2 sm:px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer"
              >
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-5 h-5 rounded-full object-cover border border-emerald-400/50 shrink-0"
                />
                <div className="text-left hidden md:block">
                  <div className="text-white font-semibold leading-tight line-clamp-1 max-w-[120px]">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-emerald-300 leading-tight">
                    {currentUser.roleLabel}
                  </div>
                </div>
                <ChevronDown className="w-3 h-3 text-emerald-300 shrink-0" />
              </button>

              {/* Role Switcher Modal Dropdown */}
              {showRoleModal && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
                    onClick={() => setShowRoleModal(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl p-3 z-50 text-xs animate-fadeIn">
                    <div className="flex items-center justify-between border-b border-slate-700 pb-2 mb-2">
                      <div className="flex items-center gap-2 text-white font-semibold">
                        <Users className="w-4 h-4 text-emerald-400" />
                        <span>Ganti Peran (10 Role)</span>
                      </div>
                      <button
                        onClick={() => setShowRoleModal(false)}
                        className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400 mb-2">
                      Pilih salah satu peran untuk menguji alur kerja spesifik:
                    </p>

                    <div className="max-h-64 sm:max-h-72 overflow-y-auto space-y-1 pr-1 custom-scroll">
                      {rolesList.map((roleKey) => {
                        const user = CURRENT_USER_SESSIONS[roleKey];
                        const isCurrent = currentUser.role === roleKey;
                        return (
                          <button
                            key={roleKey}
                            onClick={() => {
                              switchRole(roleKey);
                              setShowRoleModal(false);
                              if (roleKey === 'COLLECTOR') setActiveTab('collector');
                              else if (roleKey === 'CITIZEN' || roleKey === 'BUSINESS_PARTNER') setActiveTab('citizen');
                              else if (roleKey === 'WASTE_BANK_OPERATOR') setActiveTab('bank-sampah');
                              else if (roleKey === 'TPS_OPERATOR') setActiveTab('tps-ops');
                              else if (roleKey === 'TREASURER') setActiveTab('finance');
                              else if (roleKey === 'FIELD_COORDINATOR') setActiveTab('command-center');
                            }}
                            className={`w-full text-left p-2 rounded-xl flex items-center justify-between transition cursor-pointer ${
                              isCurrent
                                ? 'bg-emerald-600/30 border border-emerald-500/50 text-white'
                                : 'hover:bg-slate-700/70 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={user.avatar}
                                alt={user.name}
                                className="w-7 h-7 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-white leading-tight truncate">
                                  {user.name}
                                </div>
                                <div className="text-[10px] text-slate-400 leading-tight truncate">
                                  {user.roleLabel}
                                </div>
                              </div>
                            </div>
                            {isCurrent && (
                              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 ml-2"></span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
