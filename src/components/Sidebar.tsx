/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle,
  Coins,
  Factory,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  Shield,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isMobileDrawer?: boolean;
  onCloseMobileDrawer?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isMobileDrawer = false,
  onCloseMobileDrawer,
}) => {
  const {
    currentUser,
    isAuthenticated,
    setShowAuthModal,
    setAuthMode,
    logout,
    diversionRate,
    overdueAlertCount,
    complaints,
    runDemoA,
    runDemoB,
    runDemoC,
    resetToSeed,
  } = useApp();

  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const openTicketsCount = complaints.filter((c) => c.status === 'OPEN').length;

  const triggerDemo = (type: 'A' | 'B' | 'C') => {
    if (type === 'A') {
      runDemoA();
      setDemoNotice('Demo A Dijalankan: Jemput Organik ➔ Nilai ➔ +15 Point.');
    } else if (type === 'B') {
      runDemoB();
      setDemoNotice('Demo B Dijalankan: Setor Bank Sampah ➔ Saldo ➔ Penjualan.');
    } else if (type === 'C') {
      runDemoC();
      setDemoNotice('Demo C Dijalankan: Overdue 48j ➔ Re-assign Armada.');
    }
    setTimeout(() => setDemoNotice(null), 5000);
  };

  // Check if a tab is the primary designated workspace for the active user role
  const isPrimaryRoleModule = (id: string): boolean => {
    switch (currentUser.role) {
      case 'CITIZEN':
      case 'BUSINESS_PARTNER':
        return id === 'citizen';
      case 'COLLECTOR':
        return id === 'collector';
      case 'TPS_OPERATOR':
        return id === 'tps-ops';
      case 'WASTE_BANK_OPERATOR':
        return id === 'bank-sampah';
      case 'TREASURER':
        return id === 'finance';
      case 'FIELD_COORDINATOR':
        return id === 'command-center' || id === 'fleet';
      case 'TPS_MANAGER':
      case 'VILLAGE_ADMIN':
      case 'SUPER_ADMIN':
        return id === 'command-center';
      default:
        return false;
    }
  };

  const navGroups = [
    {
      groupTitle: 'OPERASIONAL UTAMA',
      items: [
        {
          id: 'command-center',
          label: 'Command Center',
          icon: LayoutDashboard,
          badge: overdueAlertCount > 0 ? `${overdueAlertCount} Alert` : undefined,
          badgeColor: 'bg-rose-500 text-white',
        },
        {
          id: 'collector',
          label: 'Collector App',
          icon: Smartphone,
          badge: currentUser.role === 'COLLECTOR' ? 'Tugas Anda' : 'Lapangan',
          badgeColor: currentUser.role === 'COLLECTOR' ? 'bg-orange-500 text-slate-950 font-bold' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
        },
        {
          id: 'citizen',
          label: 'Portal Warga & Mitra',
          icon: Home,
          badge: (currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER') ? 'Akun Anda' : 'Jemput',
          badgeColor: (currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER') ? 'bg-teal-400 text-slate-950 font-bold' : 'bg-teal-500/20 text-teal-300 border border-teal-500/30',
        },
        {
          id: 'bank-sampah',
          label: 'Bank Sampah & Point',
          icon: Coins,
          badge: currentUser.role === 'WASTE_BANK_OPERATOR' ? 'Tugas Anda' : undefined,
          badgeColor: 'bg-teal-400 text-slate-950 font-bold',
        },
      ],
    },
    {
      groupTitle: 'FASILITAS & MANAJEMEN',
      items: [
        {
          id: 'tps-ops',
          label: 'Operasional TPS 3R',
          icon: Factory,
          badge: currentUser.role === 'TPS_OPERATOR' ? 'Tugas Anda' : (currentUser.role === 'CITIZEN' ? 'Publik' : undefined),
          badgeColor: currentUser.role === 'TPS_OPERATOR' ? 'bg-cyan-400 text-slate-950 font-bold' : 'bg-slate-800 text-slate-400',
        },
        {
          id: 'fleet',
          label: 'Armada & Petugas',
          icon: Truck,
        },
        {
          id: 'finance',
          label: 'Keuangan & Iuran',
          icon: BarChart3,
          badge: currentUser.role === 'TREASURER' ? 'Tugas Anda' : (currentUser.role === 'CITIZEN' ? 'Transparansi' : undefined),
          badgeColor: currentUser.role === 'TREASURER' ? 'bg-indigo-400 text-slate-950 font-bold' : 'bg-slate-800 text-slate-400',
        },
        {
          id: 'complaints',
          label: 'Pengaduan & SLA',
          icon: ShieldAlert,
          badge: openTicketsCount > 0 ? String(openTicketsCount) : undefined,
          badgeColor: 'bg-amber-500 text-slate-950',
        },
      ],
    },
    {
      groupTitle: 'EVALUASI & DOKUMEN',
      items: [
        {
          id: 'analytics',
          label: 'Analitik & Leaderboard',
          icon: Award,
        },
        {
          id: 'audit',
          label: 'Jejak Audit Sistem',
          icon: History,
        },
        {
          id: 'docs',
          label: 'Dokumentasi Sistem',
          icon: BookOpen,
        },
      ],
    },
  ];

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    if (isMobileDrawer && onCloseMobileDrawer) {
      onCloseMobileDrawer();
    }
  };

  return (
    <aside
      className={`bg-slate-900 text-slate-200 flex flex-col shrink-0 border-r border-slate-800 ${
        isMobileDrawer
          ? 'w-72 sm:w-80 h-full overflow-y-auto custom-scroll shadow-2xl'
          : 'hidden md:flex md:w-64 lg:w-72 h-screen sticky top-0 overflow-y-auto custom-scroll z-30'
      }`}
    >
      {/* Brand & App Title Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-emerald-300 flex items-center justify-center shadow-lg shadow-emerald-500/20 text-slate-950 font-black">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="font-black text-white text-base tracking-tight">TPS3R OS</h2>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-extrabold px-1.5 py-0.5 rounded border border-emerald-500/30">
                PRO
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">Desa Sukamaju Mandiri</p>
          </div>
        </div>

        {isMobileDrawer && onCloseMobileDrawer && (
          <button
            onClick={onCloseMobileDrawer}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer transition"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Demo Notification Banner if active */}
      {demoNotice && (
        <div className="bg-emerald-600 px-3.5 py-2 text-[11px] font-medium text-white flex items-center justify-between animate-fadeIn">
          <span className="truncate pr-1">{demoNotice}</span>
          <button onClick={() => setDemoNotice(null)} className="underline cursor-pointer shrink-0 font-bold">
            OK
          </button>
        </div>
      )}

      {/* North Star Metric Widget */}
      <div className="p-3.5 sm:p-4 mx-3 my-3 rounded-2xl bg-gradient-to-br from-emerald-950/80 to-slate-950 border border-emerald-800/40 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">
            North Star Metric
          </span>
          <span className="text-[10px] text-slate-400 font-medium">Target 70%</span>
        </div>
        <div className="flex items-baseline justify-between mt-1">
          <span className="text-2xl font-black text-white">{diversionRate}%</span>
          <span className="text-[11px] text-emerald-300 font-semibold">Teralihkan TPA</span>
        </div>
        <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
          <div
            className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, diversionRate)}%` }}
          />
        </div>
      </div>

      {/* Navigation Group Items */}
      <div className="flex-1 px-3 py-2 space-y-4">
        {navGroups.map((group, idx) => (
          <div key={idx} className="space-y-1">
            <span className="px-3 text-[10px] font-extrabold text-slate-500 tracking-wider block mb-1">
              {group.groupTitle}
            </span>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const isPrimary = isPrimaryRoleModule(item.id);

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition relative ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                      : isPrimary
                      ? 'bg-emerald-950/40 text-emerald-300 border border-emerald-800/50 hover:bg-emerald-900/50'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : isPrimary ? 'text-emerald-400' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isPrimary && !isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    )}
                    {item.badge && (
                      <span
                        className={`text-[10px] font-black px-1.5 py-0.5 rounded-md shrink-0 ${
                          isActive ? 'bg-white/20 text-white' : item.badgeColor || 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ))}

        {/* Demo Launcher Section */}
        <div className="pt-2 border-t border-slate-800/80">
          <span className="px-3 text-[10px] font-extrabold text-slate-500 tracking-wider block mb-2">
            SIMULASI & SKENARIO DEMO
          </span>
          <div className="grid grid-cols-3 gap-1.5 px-1">
            <button
              onClick={() => triggerDemo('A')}
              className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[10px] font-bold text-center cursor-pointer transition border border-slate-700/60"
            >
              Demo A
            </button>
            <button
              onClick={() => triggerDemo('B')}
              className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[10px] font-bold text-center cursor-pointer transition border border-slate-700/60"
            >
              Demo B
            </button>
            <button
              onClick={() => triggerDemo('C')}
              className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-[10px] font-bold text-center cursor-pointer transition border border-slate-700/60"
            >
              Demo C
            </button>
          </div>
          <button
            onClick={resetToSeed}
            className="w-full mt-2 py-1.5 px-2 bg-slate-800/50 hover:bg-rose-950/40 text-slate-400 hover:text-rose-300 rounded-lg text-[10px] font-semibold text-center cursor-pointer transition flex items-center justify-center gap-1.5 border border-slate-800"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Data Contoh</span>
          </button>
        </div>
      </div>

      {/* User Session & Authentication Card Footer with Role Indicators */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/60">
        {isAuthenticated ? (
          <div className="space-y-2">
            <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <div className="flex items-center gap-2.5">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-9 h-9 rounded-full object-cover border border-emerald-500 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <span className="font-bold text-white text-xs truncate block">{currentUser.name}</span>
                  <span className="text-[10px] text-emerald-400 font-semibold block truncate">
                    {currentUser.roleLabel}
                  </span>
                </div>
              </div>
              <div className="pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
                <span className="flex items-center gap-1 text-slate-400">
                  <Shield className="w-3 h-3 text-emerald-400" />
                  Hak Akses:
                </span>
                <span className="font-medium text-slate-200">
                  {currentUser.role === 'SUPER_ADMIN' ? 'Akses Penuh' :
                   currentUser.role === 'VILLAGE_ADMIN' ? 'Supervisi Desa' :
                   currentUser.role === 'TPS_MANAGER' ? 'Manager Operasional' :
                   currentUser.role === 'COLLECTOR' ? 'Petugas Lapangan' :
                   currentUser.role === 'TPS_OPERATOR' ? 'Operator TPS 3R' :
                   currentUser.role === 'WASTE_BANK_OPERATOR' ? 'Kasir Bank Sampah' :
                   currentUser.role === 'TREASURER' ? 'Otorisasi Kas' :
                   currentUser.role === 'FIELD_COORDINATOR' ? 'Koor. Armada' :
                   currentUser.role === 'BUSINESS_PARTNER' ? 'Mitra Komersial' : 'Warga / Nasabah'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                onClick={() => {
                  setShowAuthModal(true);
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-bold text-center cursor-pointer transition border border-slate-700/60"
              >
                Ganti Peran
              </button>
              <button
                onClick={() => {
                  logout();
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="py-1.5 px-2 bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 rounded-lg font-bold text-center cursor-pointer transition border border-rose-900/50 flex items-center justify-center gap-1"
              >
                <LogOut className="w-3 h-3" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 p-1">
            <div className="text-xs text-slate-400">
              <strong className="text-white block">Belum Masuk</strong>
              <span>Masuk untuk mengelola data & fitur</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              <button
                onClick={() => {
                  setAuthMode('LOGIN');
                  setShowAuthModal(true);
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="py-2 px-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-center cursor-pointer transition shadow-md"
              >
                Masuk
              </button>
              <button
                onClick={() => {
                  setAuthMode('REGISTER');
                  setShowAuthModal(true);
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="py-2 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-center cursor-pointer transition border border-slate-700"
              >
                Daftar
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
