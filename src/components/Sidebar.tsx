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
import { isRoleAllowedMenu } from '../utils/rolePermissions';
import { PWAInstallButton } from './PWAInstallButton';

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

  const rawNavGroups = [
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
          badgeColor:
            currentUser.role === 'COLLECTOR'
              ? 'bg-orange-500 text-slate-950 font-bold'
              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
        },
        {
          id: 'citizen',
          label: 'Portal Warga & Mitra',
          icon: Home,
          badge:
            currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER'
              ? 'Akun Anda'
              : 'Jemput',
          badgeColor:
            currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER'
              ? 'bg-teal-400 text-slate-950 font-bold'
              : 'bg-teal-500/20 text-teal-300 border border-teal-500/30',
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
          badge: currentUser.role === 'TPS_OPERATOR' ? 'Tugas Anda' : undefined,
          badgeColor:
            currentUser.role === 'TPS_OPERATOR'
              ? 'bg-cyan-400 text-slate-950 font-bold'
              : 'bg-slate-800 text-slate-400',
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
          badge: currentUser.role === 'TREASURER' ? 'Tugas Anda' : undefined,
          badgeColor:
            currentUser.role === 'TREASURER'
              ? 'bg-indigo-400 text-slate-950 font-bold'
              : 'bg-slate-800 text-slate-400',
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

  // Filter groups and items strictly by active user role
  const filteredNavGroups = rawNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => isRoleAllowedMenu(currentUser.role, item.id)),
    }))
    .filter((group) => group.items.length > 0);

  const totalVisibleItems = filteredNavGroups.reduce((acc, g) => acc + g.items.length, 0);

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
              <h2 className="font-black text-white text-base tracking-tight">SocieT Circular</h2>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-extrabold px-1.5 py-0.5 rounded border border-emerald-500/30">
                PRO
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">TPS 3R Sukamaju Mandiri</p>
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

      {/* Role-Specific Filter Info Bar */}
      <div className="px-4 py-2 bg-slate-950/60 border-b border-slate-800/70 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-1.5 text-slate-400">
          <Shield className="w-3.5 h-3.5 text-emerald-400" />
          <span>Menu Peran:</span>
          <strong className="text-white truncate max-w-[120px]">{currentUser.roleLabel}</strong>
        </div>
        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-800 text-emerald-400 border border-slate-700">
          {totalVisibleItems} Menu
        </span>
      </div>

      {/* Navigation Groups (Filtered strictly by active user role) */}
      <nav className="flex-1 p-3 space-y-4">
        {filteredNavGroups.map((group, gIdx) => (
          <div key={gIdx} className="space-y-1">
            <h3 className="px-3 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              {group.groupTitle}
            </h3>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const isPrimary = isPrimaryRoleModule(item.id);

                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer group text-left ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20 font-bold'
                        : isPrimary
                        ? 'bg-emerald-950/40 text-emerald-300 hover:bg-slate-800/90 border border-emerald-500/30'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                          isActive
                            ? 'text-slate-950'
                            : isPrimary
                            ? 'text-emerald-400'
                            : 'text-slate-400 group-hover:text-emerald-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
                      {isPrimary && !isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      )}
                      {item.badge && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold leading-none ${
                            isActive ? 'bg-slate-950 text-white' : item.badgeColor || 'bg-slate-800 text-slate-300'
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
          </div>
        ))}

        {/* Live Diversion Rate Metric Tile */}
        <div className="p-3 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/60 rounded-2xl border border-emerald-500/30 shadow-inner">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold text-slate-300">Target Diversi TPA</span>
            <span className="text-xs font-black text-emerald-400">{diversionRate}%</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-teal-400 h-2 rounded-full transition-all duration-700"
              style={{ width: `${diversionRate}%` }}
            />
          </div>
          <p className="text-[10px] text-slate-400 mt-2 leading-relaxed">
            Target Desa: min 70% sampah terolah lokal di TPS 3R & teralihkan dari TPA.
          </p>
        </div>

        {/* One-Click Scenario Simulation Demos (For Admin, Coordinator, Manager) */}
        {(currentUser.role === 'SUPER_ADMIN' ||
          currentUser.role === 'TPS_MANAGER' ||
          currentUser.role === 'FIELD_COORDINATOR' ||
          currentUser.role === 'VILLAGE_ADMIN') && (
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Simulasi Alur TPS3R
              </span>
              <button
                onClick={resetToSeed}
                title="Reset data ke awal"
                className="text-[10px] text-slate-400 hover:text-rose-400 flex items-center gap-1 cursor-pointer transition"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                Reset
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <button
                onClick={() => triggerDemo('A')}
                className="p-2 text-left rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 text-[11px] cursor-pointer transition hover:border-emerald-500/50 group"
              >
                <div className="font-bold text-white group-hover:text-emerald-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  Demo A: Jemput ➔ Nilai ➔ +15 Poin
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 pl-3">
                  Rumah Bu Dewi terpilah istimewa
                </div>
              </button>

              <button
                onClick={() => triggerDemo('B')}
                className="p-2 text-left rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 text-[11px] cursor-pointer transition hover:border-teal-500/50 group"
              >
                <div className="font-bold text-white group-hover:text-teal-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-400"></span>
                  Demo B: Bank Sampah ➔ Saldo Warga
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 pl-3">
                  Setor 10kg Kardus & Plastik PET
                </div>
              </button>

              <button
                onClick={() => triggerDemo('C')}
                className="p-2 text-left rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 text-[11px] cursor-pointer transition hover:border-rose-500/50 group"
              >
                <div className="font-bold text-white group-hover:text-rose-300 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                  Demo C: Overdue 48j ➔ Re-Assign
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 pl-3">
                  Tanggap SLA Breach Pak Budi
                </div>
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* User Session, PWA Install & Role Switcher */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/80 space-y-2 mt-auto">
        {/* PWA Install Button */}
        <PWAInstallButton className="w-full" variant="compact" />

        {isAuthenticated ? (
          <div className="space-y-2">
            <div className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800 space-y-2">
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
                  {currentUser.role === 'SUPER_ADMIN'
                    ? 'Akses Penuh'
                    : currentUser.role === 'VILLAGE_ADMIN'
                    ? 'Supervisi Desa'
                    : currentUser.role === 'TPS_MANAGER'
                    ? 'Manager Operasional'
                    : currentUser.role === 'COLLECTOR'
                    ? 'Petugas Lapangan'
                    : currentUser.role === 'TPS_OPERATOR'
                    ? 'Operator TPS 3R'
                    : currentUser.role === 'WASTE_BANK_OPERATOR'
                    ? 'Kasir Bank Sampah'
                    : currentUser.role === 'TREASURER'
                    ? 'Otorisasi Kas'
                    : currentUser.role === 'FIELD_COORDINATOR'
                    ? 'Koor. Armada'
                    : currentUser.role === 'BUSINESS_PARTNER'
                    ? 'Mitra Komersial'
                    : 'Warga / Nasabah'}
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
