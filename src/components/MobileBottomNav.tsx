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
  Coins,
  Factory,
  History,
  Home,
  LayoutDashboard,
  LucideIcon,
  Menu,
  ShieldAlert,
  Smartphone,
  Truck,
} from 'lucide-react';
import { UserRole } from '../types';

interface MobileBottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenMenu: () => void;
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
          { id: 'collector', label: 'Tugas Jemput', icon: Smartphone },
          { id: 'fleet', label: 'Armada', icon: Truck },
          { id: 'complaints', label: 'Kendala', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
          { id: 'docs', label: 'SOP', icon: BookOpen },
        ];
      case 'TPS_OPERATOR':
        return [
          { id: 'tps-ops', label: 'Fasilitas', icon: Factory },
          { id: 'fleet', label: 'Armada Masuk', icon: Truck },
          { id: 'command-center', label: 'Ringkasan', icon: LayoutDashboard },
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
          { id: 'command-center', label: 'Peta Live', icon: LayoutDashboard, badge: overdueAlertCount > 0 ? overdueAlertCount : undefined },
          { id: 'collector', label: 'Petugas', icon: Smartphone },
          { id: 'fleet', label: 'Kendaraan', icon: Truck },
          { id: 'complaints', label: 'Tiket SLA', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
        ];
      case 'VILLAGE_ADMIN':
        return [
          { id: 'command-center', label: 'Dashboard', icon: LayoutDashboard, badge: overdueAlertCount > 0 ? overdueAlertCount : undefined },
          { id: 'finance', label: 'Transparansi', icon: BarChart3 },
          { id: 'citizen', label: 'Warga', icon: Home },
          { id: 'complaints', label: 'Aspirasi', icon: ShieldAlert, badge: openTicketsCount > 0 ? openTicketsCount : undefined },
        ];
      case 'SUPER_ADMIN':
      case 'TPS_MANAGER':
      default:
        return [
          { id: 'command-center', label: 'Beranda', icon: LayoutDashboard, badge: overdueAlertCount > 0 ? overdueAlertCount : undefined },
          { id: 'collector', label: 'Petugas', icon: Smartphone },
          { id: 'citizen', label: 'Warga', icon: Home },
          { id: 'tps-ops', label: 'TPS 3R', icon: Factory },
        ];
    }
  };

  const primaryItems = getRoleBottomNavItems(currentUser.role);
  const primaryItemIds = primaryItems.map((item) => item.id);
  const isOtherActive = !primaryItemIds.includes(activeTab);

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-xl px-2 py-1.5 flex items-center justify-around safe-area-pb">
      {primaryItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition cursor-pointer relative min-w-[58px] ${
              isActive ? 'text-emerald-600 font-bold' : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <div className="relative">
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
              {item.badge !== undefined && (
                <span className="absolute -top-1 -right-2 bg-rose-500 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-white shadow-sm">
                  {item.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight truncate max-w-[62px]">{item.label}</span>
          </button>
        );
      })}

      {/* 5th Button: Open Full Role Menu Drawer */}
      <button
        onClick={onOpenMenu}
        className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition cursor-pointer min-w-[58px] ${
          isOtherActive ? 'text-emerald-600 font-bold' : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
        title="Buka Menu Lainnya"
      >
        <div className="relative">
          <Menu className={`w-5 h-5 ${isOtherActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
          {openTicketsCount > 0 && !primaryItemIds.includes('complaints') && (
            <span className="absolute -top-1 -right-2 bg-amber-500 text-slate-950 text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-white shadow-sm">
              {openTicketsCount}
            </span>
          )}
        </div>
        <span className="text-[10px] mt-0.5 tracking-tight">Menu Lain</span>
      </button>
    </nav>
  );
};
