/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useApp } from '../context/AppContext';
import {
  Award,
  BarChart3,
  BookOpen,
  ClipboardList,
  Coins,
  Factory,
  History,
  Home,
  LayoutGrid,
  LucideIcon,
  Menu,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { UserRole } from '../types';

interface MobileBottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenMenu: () => void;
  isMenuOpen: boolean;
}

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number | string;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenMenu,
  isMenuOpen,
}) => {
  const { currentUser, overdueAlertCount, complaints } = useApp();
  const openTicketsCount = complaints.filter((c) => c.status === 'OPEN').length;

  // Build role-tailored 4 primary tabs for the mobile bottom bar
  const getRoleBottomNavItems = (role: UserRole): NavItem[] => {
    switch (role) {
      case 'CITIZEN':
        return [
          { id: 'citizen', label: 'Portal', icon: Home },
          { id: 'bank-sampah', label: 'Bank Sampah', icon: Coins },
          { id: 'complaints', label: 'Aduan', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
          { id: 'analytics', label: 'Peringkat', icon: Award },
        ];
      case 'BUSINESS_PARTNER':
        return [
          { id: 'citizen', label: 'Portal B2B', icon: Home },
          { id: 'finance', label: 'Iuran B2B', icon: BarChart3 },
          { id: 'complaints', label: 'Aduan', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
          { id: 'docs', label: 'Regulasi', icon: BookOpen },
        ];
      case 'COLLECTOR':
        return [
          { id: 'collector', label: 'Tugas Jemput', icon: ClipboardList },
          { id: 'fleet', label: 'Armada', icon: Truck },
          { id: 'complaints', label: 'Kendala', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
          { id: 'docs', label: 'SOP', icon: BookOpen },
        ];
      case 'TPS_OPERATOR':
        return [
          { id: 'tps-ops', label: 'Fasilitas', icon: Factory },
          { id: 'fleet', label: 'Armada', icon: Truck },
          { id: 'command-center', label: 'Beranda', icon: LayoutGrid },
          { id: 'docs', label: 'SOP Mesin', icon: BookOpen },
        ];
      case 'WASTE_BANK_OPERATOR':
        return [
          { id: 'bank-sampah', label: 'Bank Sampah', icon: Coins },
          { id: 'citizen', label: 'Nasabah', icon: Home },
          { id: 'analytics', label: 'Statistik', icon: Award },
          { id: 'docs', label: 'Katalog', icon: BookOpen },
        ];
      case 'TREASURER':
        return [
          { id: 'finance', label: 'Kas & Iuran', icon: BarChart3 },
          { id: 'bank-sampah', label: 'Bank Sampah', icon: Coins },
          { id: 'audit', label: 'Jejak Kas', icon: History },
          { id: 'analytics', label: 'Laporan', icon: Award },
        ];
      case 'FIELD_COORDINATOR':
        return [
          { id: 'command-center', label: 'Beranda', icon: LayoutGrid, badge: overdueAlertCount > 0 ? overdueAlertCount : undefined },
          { id: 'collector', label: 'Petugas', icon: ClipboardList },
          { id: 'fleet', label: 'Armada', icon: Truck },
          { id: 'complaints', label: 'Tiket SLA', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
        ];
      case 'VILLAGE_ADMIN':
        return [
          { id: 'command-center', label: 'Beranda', icon: LayoutGrid, badge: overdueAlertCount > 0 ? overdueAlertCount : undefined },
          { id: 'finance', label: 'Keuangan', icon: BarChart3 },
          { id: 'citizen', label: 'Warga', icon: Home },
          { id: 'complaints', label: 'Aspirasi', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
        ];
      case 'SUPER_ADMIN':
      case 'TPS_MANAGER':
      default:
        return [
          { id: 'command-center', label: 'Beranda', icon: LayoutGrid, badge: overdueAlertCount > 0 ? overdueAlertCount : undefined },
          { id: 'collector', label: 'Petugas', icon: ClipboardList },
          { id: 'citizen', label: 'Warga', icon: Home },
          { id: 'tps-ops', label: 'TPS 3R', icon: Factory },
        ];
    }
  };

  const primaryItems = getRoleBottomNavItems(currentUser.role);
  const primaryItemIds = primaryItems.map((item) => item.id);
  const isOtherActive = !primaryItemIds.includes(activeTab);

  return (
    <nav
      aria-label="Navigasi utama"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-6px_22px_rgba(15,23,42,0.08)] mobile-nav px-2 pt-1.5 grid grid-cols-5 items-stretch gap-0.5 safe-area-pb"
    >
      {primaryItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            aria-current={isActive ? 'page' : undefined}
            aria-label={item.label}
            className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-2xl transition-colors duration-150 cursor-pointer relative min-w-0 min-h-[54px] active:scale-[0.97] ${
              isActive ? 'text-[#047857] font-bold' : 'text-slate-600 hover:text-slate-900 font-medium'
            }`}
          >
            <div
              className={`relative flex items-center justify-center px-3 py-1 rounded-full transition-colors duration-150 ${
                isActive ? 'bg-emerald-500/12' : 'bg-transparent'
              }`}
            >
              <Icon
                className={`w-6 h-6 shrink-0 ${
                  isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'
                }`}
              />
              {item.badge !== undefined && (
                <span className="absolute -top-1.5 -right-1 bg-[#DC2626] text-white text-[10px] font-extrabold min-w-[19px] h-[19px] px-1 rounded-full flex items-center justify-center ring-2 ring-white shadow-xs tabular-nums leading-none">
                  {typeof item.badge === 'number' && item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </div>
            <span className="mobile-nav-label text-[11.5px] mt-1 tracking-tight leading-tight text-center max-w-full truncate px-0.5">
              {item.label}
            </span>
          </button>
        );
      })}

      {/* 5th Button: Open Full Role Menu Drawer */}
      <button
        id="mobile-menu-trigger"
        type="button"
        onClick={onOpenMenu}
        aria-expanded={isMenuOpen}
        aria-haspopup="dialog"
        aria-controls={isMenuOpen ? 'mobile-menu-drawer' : undefined}
        className={`flex flex-col items-center justify-center py-1 px-0.5 rounded-2xl transition-colors duration-150 cursor-pointer min-w-0 min-h-[54px] active:scale-[0.97] ${
          isOtherActive ? 'text-[#047857] font-bold' : 'text-slate-600 hover:text-slate-900 font-medium'
        }`}
        title="Buka Menu Lainnya"
      >
        <div
          className={`relative flex items-center justify-center px-3 py-1 rounded-full transition-colors duration-150 ${
            isOtherActive ? 'bg-emerald-500/12' : 'bg-transparent'
          }`}
        >
          <Menu className={`w-6 h-6 shrink-0 ${isOtherActive ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
          {openTicketsCount > 0 && !primaryItemIds.includes('complaints') && (
            <span className="absolute -top-1.5 -right-1 bg-[#EAB308] text-slate-950 text-[10px] font-extrabold min-w-[19px] h-[19px] px-1 rounded-full flex items-center justify-center ring-2 ring-white shadow-xs tabular-nums leading-none">
              {openTicketsCount > 99 ? '99+' : openTicketsCount}
            </span>
          )}
        </div>
        <span className="mobile-nav-label text-[11.5px] mt-1 tracking-tight leading-tight text-center max-w-full truncate px-0.5">
          Menu Lain
        </span>
      </button>
    </nav>
  );
};
