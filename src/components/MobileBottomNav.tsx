/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useApp } from '../context/AppContext';
import {
  Coins,
  Home,
  LayoutDashboard,
  Menu,
  Smartphone,
} from 'lucide-react';

interface MobileBottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenMenu,
}) => {
  const { overdueAlertCount, complaints } = useApp();
  const openTicketsCount = complaints.filter((c) => c.status === 'OPEN').length;

  const items = [
    {
      id: 'command-center',
      label: 'Beranda',
      icon: LayoutDashboard,
      badge: overdueAlertCount > 0 ? overdueAlertCount : undefined,
    },
    {
      id: 'collector',
      label: 'Petugas',
      icon: Smartphone,
    },
    {
      id: 'citizen',
      label: 'Warga',
      icon: Home,
    },
    {
      id: 'bank-sampah',
      label: 'Bank Sampah',
      icon: Coins,
    },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-xl px-2 py-1.5 flex items-center justify-around">
      {items.map((item) => {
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
              {item.badge && (
                <span className="absolute -top-1 -right-2 bg-rose-500 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-white">
                  {item.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
          </button>
        );
      })}

      {/* 5th Button: Open Full Menu / Sidebar Drawer */}
      <button
        onClick={onOpenMenu}
        className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition cursor-pointer min-w-[58px] ${
          !['command-center', 'collector', 'citizen', 'bank-sampah'].includes(activeTab)
            ? 'text-emerald-600 font-bold'
            : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
      >
        <div className="relative">
          <Menu className="w-5 h-5 stroke-2" />
          {openTicketsCount > 0 && (
            <span className="absolute -top-1 -right-2 bg-amber-500 text-slate-950 text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-white">
              {openTicketsCount}
            </span>
          )}
        </div>
        <span className="text-[10px] mt-0.5 tracking-tight">Menu Lain</span>
      </button>
    </nav>
  );
};
