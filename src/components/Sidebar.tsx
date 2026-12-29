/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Award,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Coins,
  Factory,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Recycle,
  RotateCcw,
  Shield,
  ShieldAlert,
  Smartphone,
  Truck,
  Workflow,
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
  const [demoExpanded, setDemoExpanded] = useState(false);

  const openTicketsCount = complaints.filter((c) => c.status === 'OPEN').length;

  const triggerDemo = (type: 'A' | 'B' | 'C') => {
    if (type === 'A') {
      runDemoA();
      setDemoNotice('Demo A Dijalankan: Jemput Organik → Nilai → +15 Poin.');
    } else if (type === 'B') {
      runDemoB();
      setDemoNotice('Demo B Dijalankan: Setor Bank Sampah → Saldo → Penjualan.');
    } else if (type === 'C') {
      runDemoC();
      setDemoNotice('Demo C Dijalankan: Overdue 48j → Re-assign Armada.');
    }
    setTimeout(() => setDemoNotice(null), 5000);
  };

  const canRunDemo =
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'TPS_MANAGER' ||
    currentUser.role === 'FIELD_COORDINATOR' ||
    currentUser.role === 'VILLAGE_ADMIN';

  const rawNavGroups = [
    {
      groupTitle: 'OPERASIONAL UTAMA',
      items: [
        {
          id: 'command-center',
          label: 'Command Center',
          icon: LayoutDashboard,
          badge: overdueAlertCount > 0 ? `${overdueAlertCount} Alert` : undefined,
          badgeStyle: 'bg-[#F43F5E] text-white',
        },
        {
          id: 'collector',
          label: 'Collector App',
          icon: Smartphone,
          badge: currentUser.role === 'COLLECTOR' ? 'Tugas Anda' : 'Lapangan',
          badgeStyle:
            currentUser.role === 'COLLECTOR'
              ? 'bg-[#F5B014] text-[#1A1302]'
              : 'bg-[#0A3B2D] text-[#5EEAA0] border border-[#1E6E53]',
        },
        {
          id: 'citizen',
          label: 'Portal Warga & Mitra',
          icon: Home,
          badge:
            currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER'
              ? 'Akun Anda'
              : 'Jemput',
          badgeStyle:
            currentUser.role === 'CITIZEN' || currentUser.role === 'BUSINESS_PARTNER'
              ? 'bg-[#10EB84] text-[#03261C]'
              : 'bg-[#0A3B2D] text-[#5EEAA0] border border-[#1E6E53]',
        },
        {
          id: 'bank-sampah',
          label: 'Bank Sampah & Point',
          icon: Coins,
          badge: currentUser.role === 'WASTE_BANK_OPERATOR' ? 'Tugas Anda' : undefined,
          badgeStyle: 'bg-[#10EB84] text-[#03261C]',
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
          badgeStyle: 'bg-[#38BDF8] text-[#03261C]',
        },
        {
          id: 'fleet',
          label: 'Armada & Petugas',
          icon: Truck,
          badge: undefined,
          badgeStyle: '',
        },
        {
          id: 'finance',
          label: 'Keuangan & Iuran',
          icon: BarChart3,
          badge: currentUser.role === 'TREASURER' ? 'Tugas Anda' : undefined,
          badgeStyle: 'bg-[#818CF8] text-[#0F172A]',
        },
        {
          id: 'complaints',
          label: 'Pengaduan & SLA',
          icon: ShieldAlert,
          badge: openTicketsCount > 0 ? String(openTicketsCount) : undefined,
          badgeStyle: 'bg-[#F5B014] text-[#1A1302] min-w-[26px] text-center',
        },
      ],
    },
    {
      groupTitle: 'EVALUASI & DOKUMEN',
      items: [
        {
          id: 'carbon',
          label: 'SOCIET Carbon (Demo)',
          icon: Recycle,
          badge: 'Simulasi',
          badgeStyle: 'bg-[#F5B014] text-[#1A1302]',
        },
        {
          id: 'analytics',
          label: 'Analitik & Leaderboard',
          icon: Award,
          badge: undefined,
          badgeStyle: '',
        },
        {
          id: 'audit',
          label: 'Jejak Audit Sistem',
          icon: History,
          badge: undefined,
          badgeStyle: '',
        },
        {
          id: 'docs',
          label: 'Dokumentasi Sistem',
          icon: BookOpen,
          badge: undefined,
          badgeStyle: '',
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

  const accessScopeLabel =
    currentUser.role === 'SUPER_ADMIN'
      ? 'Akses penuh'
      : currentUser.role === 'VILLAGE_ADMIN'
      ? 'Supervisi'
      : currentUser.role === 'TPS_MANAGER'
      ? 'Manajer'
      : currentUser.role === 'COLLECTOR'
      ? 'Lapangan'
      : currentUser.role === 'TPS_OPERATOR'
      ? 'Operator TPS'
      : currentUser.role === 'WASTE_BANK_OPERATOR'
      ? 'Kasir Bank'
      : currentUser.role === 'TREASURER'
      ? 'Bendahara'
      : currentUser.role === 'FIELD_COORDINATOR'
      ? 'Koor Armada'
      : currentUser.role === 'BUSINESS_PARTNER'
      ? 'Mitra B2B'
      : 'Nasabah';

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    if (isMobileDrawer && onCloseMobileDrawer) {
      onCloseMobileDrawer();
    }
  };

  const formattedDiversion = diversionRate.toFixed(1).replace('.', ',');

  return (
    <aside
      className={`bg-gradient-to-b from-[#043627] via-[#03261E] to-[#041918] text-white flex flex-col shrink-0 border-r border-[#0E4334] ${
        isMobileDrawer
          ? 'mobile-drawer w-[82vw] max-w-[288px] h-full overflow-y-auto custom-scroll shadow-2xl'
          : 'hidden md:flex md:w-[272px] lg:w-[288px] h-screen sticky top-0 overflow-y-auto custom-scroll z-30'
      }`}
    >
      {/* Brand Header */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#00DF82] flex items-center justify-center shadow-[0_4px_14px_rgba(0,223,130,0.3)] text-[#022C22] shrink-0">
            <Recycle className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h2 className="font-extrabold text-white text-[18px] tracking-tight leading-tight truncate">
              SocieT Circular
            </h2>
            <p className="text-xs text-[#A3D2C1] font-medium mt-0.5 truncate">TPS 3R • Sukamaju Mandiri</p>
          </div>
        </div>

        {isMobileDrawer && onCloseMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobileDrawer}
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-white/10 text-[#B4D8CA] hover:text-white cursor-pointer transition shrink-0"
            aria-label="Tutup Menu"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Demo Notification Banner if active */}
      {demoNotice && (
        <div className="mx-3.5 mb-2 bg-[#029459] px-3 py-2 rounded-xl text-[11px] font-semibold text-white flex items-center justify-between gap-2 shadow animate-fadeIn">
          <span className="truncate">{demoNotice}</span>
          <button
            type="button"
            onClick={() => setDemoNotice(null)}
            className="underline cursor-pointer shrink-0 font-bold"
          >
            OK
          </button>
        </div>
      )}

      {/* Active Role & Menu Count Pill Box */}
      <div className="mx-3.5 mb-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-[#185240] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-4 h-4 text-[#10EB84] shrink-0" />
          <strong className="text-[13px] font-bold text-white truncate">{currentUser.roleLabel}</strong>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-[#0A4130] text-[#4EE89B] border border-[#1E7558] whitespace-nowrap shrink-0 tabular-nums">
          {totalVisibleItems} Menu
        </span>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 px-3 py-1.5 space-y-3.5">
        {filteredNavGroups.map((group, gIdx) => (
          <div key={gIdx} className="space-y-1">
            <div className="flex items-center gap-2.5 px-2 pt-1 pb-0.5">
              <h3 className="text-[10.5px] font-bold tracking-[0.08em] text-[#7DB19E] uppercase whitespace-nowrap">
                {group.groupTitle}
              </h3>
              <span className="flex-1 h-px bg-[#144335]" aria-hidden="true" />
            </div>

            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-2xl text-[13.5px] transition cursor-pointer group text-left ${
                      isActive
                        ? 'bg-[#10EB84] text-[#03261C] font-extrabold shadow-[0_4px_14px_rgba(16,235,132,0.26)]'
                        : 'text-[#E6F4EE] hover:bg-white/[0.06] font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-transform group-hover:scale-105 ${
                          isActive ? 'text-[#03261C] stroke-[2.2]' : 'text-[#B5DCD0] group-hover:text-[#2CF29B]'
                        }`}
                      />
                      <span className="leading-snug">{item.label}</span>
                    </div>

                    {item.badge && (
                      <span
                        className={`ml-2 text-[10.5px] px-2.5 py-0.5 rounded-full font-extrabold leading-tight whitespace-nowrap shrink-0 tabular-nums ${
                          isActive ? 'bg-[#061D17] text-white' : item.badgeStyle
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Compact Diversi TPA Metric Card */}
        <div className="mx-0.5 p-3.5 rounded-2xl bg-[#072F24]/90 border border-[#195946] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold text-white">Diversi TPA</span>
            <span className="text-[15px] font-black text-[#1EF28F] tabular-nums">{formattedDiversion}%</span>
          </div>
          <div className="w-full bg-[#124134] rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-[#10EB84] to-[#34F59E] h-full rounded-full transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(0, diversionRate))}%` }}
            />
          </div>
          <div className="text-[11px] font-medium text-[#9CC7B7]">Target 70%</div>
        </div>

        {/* Collapsible Simulasi Alur TPS 3R Card */}
        {canRunDemo && (
          <div className="mx-0.5 rounded-2xl bg-[#072F24]/90 border border-[#195946] overflow-hidden">
            <div className="px-3 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDemoExpanded((prev) => !prev)}
                aria-expanded={demoExpanded}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                <Workflow className="w-4.5 h-4.5 text-[#C3E8DA] shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12.5px] font-bold text-white truncate">Simulasi Alur TPS 3R</span>
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full border border-[#237B5E] text-[#4EE89B] leading-none shrink-0">
                      DEMO
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9CC7B7] leading-tight mt-0.5">3 skenario tersedia</div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    resetToSeed();
                    setDemoNotice('Data demo dikembalikan ke kondisi awal.');
                    setTimeout(() => setDemoNotice(null), 3500);
                  }}
                  title="Reset data ke awal"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9CC7B7] hover:text-white px-1.5 py-1 rounded-lg hover:bg-white/10 cursor-pointer transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <span className="h-4 w-px bg-[#1B5745]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setDemoExpanded((prev) => !prev)}
                aria-expanded={demoExpanded}
                  aria-label="Buka daftar skenario simulasi"
                  className="p-1 text-[#9CC7B7] hover:text-white rounded-lg hover:bg-white/10 cursor-pointer transition"
                >
                  {demoExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {demoExpanded && (
              <div className="px-2.5 pb-2.5 pt-1 border-t border-[#154A3A] space-y-1.5 animate-fadeIn">
                <button
                  type="button"
                  onClick={() => triggerDemo('A')}
                  className="w-full p-2 text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-[#195744] text-[11px] cursor-pointer transition"
                >
                  <div className="font-bold text-white">Demo A: Jemput → Nilai → +15 Poin</div>
                  <div className="text-[10px] text-[#9CC7B7] mt-0.5">Rumah Bu Dewi terpilah istimewa</div>
                </button>

                <button
                  type="button"
                  onClick={() => triggerDemo('B')}
                  className="w-full p-2 text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-[#195744] text-[11px] cursor-pointer transition"
                >
                  <div className="font-bold text-white">Demo B: Bank Sampah → Saldo Warga</div>
                  <div className="text-[10px] text-[#9CC7B7] mt-0.5">Setor 10kg Kardus &amp; Plastik PET</div>
                </button>

                <button
                  type="button"
                  onClick={() => triggerDemo('C')}
                  className="w-full p-2 text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-[#195744] text-[11px] cursor-pointer transition"
                >
                  <div className="font-bold text-white">Demo C: Overdue 48j → Re-Assign</div>
                  <div className="text-[10px] text-[#9CC7B7] mt-0.5">Tanggap SLA Breach Pak Budi</div>
                </button>
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Bottom Footer: PWA, User Card & Role Actions */}
      <div className="px-3.5 py-3 border-t border-[#124032] bg-[#041B18]/90 space-y-2.5 mt-auto">
        <PWAInstallButton className="w-full" variant="compact" />

        {isAuthenticated ? (
          <div className="space-y-2.5">
            <div className="bg-white/[0.05] px-3 py-2.5 rounded-2xl border border-[#1B4E42] flex items-center gap-2.5">
              <img
                src={currentUser.avatar}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border-2 border-[#1F6F54] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <span className="font-bold text-white text-[13px] truncate block leading-snug">
                  {currentUser.name}
                </span>
                <span className="text-[11px] text-[#2CF29B] font-semibold block truncate">
                  {currentUser.roleLabel}
                </span>
              </div>
              <div className="border-l border-white/15 pl-2.5 shrink-0">
                <span className="text-[11px] font-medium text-[#C0DED3] whitespace-nowrap">{accessScopeLabel}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowAuthModal(true);
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="min-h-[40px] px-3 bg-[#152B31] hover:bg-[#1E3B42] text-white rounded-xl font-bold text-center cursor-pointer transition border border-[#2C4A52]"
              >
                Ganti Peran
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="min-h-[40px] px-3 bg-[#5A192A] hover:bg-[#722036] text-[#FFE1E8] rounded-xl font-bold text-center cursor-pointer transition border border-[#8E2A42] inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 p-1">
            <div className="text-xs text-[#9CC7B7]">
              <strong className="text-white block">Belum Masuk</strong>
              <span>Masuk untuk mengelola data &amp; fitur</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('LOGIN');
                  setShowAuthModal(true);
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="min-h-[40px] px-3 bg-[#10EB84] hover:bg-[#2CF29B] text-[#03261C] font-extrabold rounded-xl text-center cursor-pointer transition shadow-sm"
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('REGISTER');
                  setShowAuthModal(true);
                  if (isMobileDrawer && onCloseMobileDrawer) onCloseMobileDrawer();
                }}
                className="min-h-[40px] px-3 bg-[#152B31] hover:bg-[#1E3B42] text-white font-bold rounded-xl text-center cursor-pointer transition border border-[#2C4A52]"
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
