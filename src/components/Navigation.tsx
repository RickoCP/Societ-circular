/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useApp } from '../context/AppContext';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Coins,
  Factory,
  History,
  Home,
  LayoutDashboard,
  ShieldAlert,
  Smartphone,
  Truck,
  Users,
} from 'lucide-react';

export const Navigation: React.FC<{
  activeTab: string;
  setActiveTab: (tab: string) => void;
}> = ({ activeTab, setActiveTab }) => {
  const { overdueAlertCount, complaints } = useApp();

  const openTicketsCount = complaints.filter((c) => c.status === 'OPEN').length;

  const navItems = [
    {
      id: 'command-center',
      label: 'Command Center',
      icon: LayoutDashboard,
      badge: overdueAlertCount > 0 ? `${overdueAlertCount} Alert` : undefined,
      badgeColor: 'bg-rose-600 text-white',
    },
    {
      id: 'collector',
      label: 'Collector App',
      icon: Smartphone,
      subtitle: 'Mobile-First',
      badgeColor: 'bg-emerald-500 text-slate-950',
    },
    {
      id: 'citizen',
      label: 'Portal Warga & Mitra',
      icon: Home,
      subtitle: 'Sampah Siap Diambil',
    },
    {
      id: 'bank-sampah',
      label: 'Bank Sampah & Off-taker',
      icon: Coins,
    },
    {
      id: 'tps-ops',
      label: 'Operasional TPS 3R',
      icon: Factory,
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
    },
    {
      id: 'complaints',
      label: 'Pengaduan & SLA',
      icon: ShieldAlert,
      badge: openTicketsCount > 0 ? String(openTicketsCount) : undefined,
      badgeColor: 'bg-amber-500 text-slate-950',
    },
    {
      id: 'analytics',
      label: 'Analitik & Leaderboard',
      icon: Award,
    },
    {
      id: 'audit',
      label: 'Jejak Audit & Traceability',
      icon: History,
    },
    {
      id: 'docs',
      label: 'Dokumentasi & Arsitektur',
      icon: BookOpen,
    },
  ];

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-16 z-40 shadow-sm select-none">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center gap-1.5 sm:gap-2 py-2 overflow-x-auto custom-scroll no-scrollbar touch-pan-x">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 active:scale-95 ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    isActive ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                      item.badgeColor || 'bg-slate-700 text-white'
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
    </nav>
  );
};
