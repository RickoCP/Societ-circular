/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { MobileTopBar } from './components/MobileTopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AuthModal } from './components/AuthModal';
import { CommandCenterView } from './components/CommandCenterView';
import { CollectorMobileView } from './components/CollectorMobileView';
import { CitizenPortalView } from './components/CitizenPortalView';
import { WasteBankView } from './components/WasteBankView';
import { TpsOperationsView } from './components/TpsOperationsView';
import { FleetAndStaffView } from './components/FleetAndStaffView';
import { FinanceView } from './components/FinanceView';
import { ComplaintsView } from './components/ComplaintsView';
import { AnalyticsView } from './components/AnalyticsView';
import { AuditLogView } from './components/AuditLogView';
import { DocumentationView } from './components/DocumentationView';

function MainLayout() {
  const { currentUser, isMobileSidebarOpen, setIsMobileSidebarOpen } = useApp();
  const [activeTab, setActiveTab] = useState<string>('command-center');
  const prevRoleRef = useRef(currentUser.role);

  // Auto-switch to recommended primary workspace when user role changes
  useEffect(() => {
    if (prevRoleRef.current !== currentUser.role) {
      prevRoleRef.current = currentUser.role;
      switch (currentUser.role) {
        case 'COLLECTOR':
          setActiveTab('collector');
          break;
        case 'CITIZEN':
        case 'BUSINESS_PARTNER':
          setActiveTab('citizen');
          break;
        case 'TPS_OPERATOR':
          setActiveTab('tps-ops');
          break;
        case 'WASTE_BANK_OPERATOR':
          setActiveTab('bank-sampah');
          break;
        case 'TREASURER':
          setActiveTab('finance');
          break;
        case 'FIELD_COORDINATOR':
        case 'TPS_MANAGER':
        case 'VILLAGE_ADMIN':
        case 'SUPER_ADMIN':
        default:
          setActiveTab('command-center');
          break;
      }
    }
  }, [currentUser.role]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row font-sans antialiased text-slate-800">
      {/* Desktop & Tablet Sidebar */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Mobile Slide-Over Drawer with Backdrop Overlay (Opened via 'Menu Lain' on bottom nav) */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex animate-fadeIn">
          {/* Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          {/* Drawer Sidebar */}
          <div className="relative z-10 animate-slideRight">
            <Sidebar
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              isMobileDrawer={true}
              onCloseMobileDrawer={() => setIsMobileSidebarOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Sticky Top Bar (No hamburger menu button as requested) */}
        <MobileTopBar />

        {/* Active Module Content View */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-8">
          {activeTab === 'command-center' && (
            <CommandCenterView onNavigateToCollector={() => setActiveTab('collector')} />
          )}
          {activeTab === 'collector' && <CollectorMobileView />}
          {activeTab === 'citizen' && <CitizenPortalView />}
          {activeTab === 'bank-sampah' && <WasteBankView />}
          {activeTab === 'tps-ops' && <TpsOperationsView />}
          {activeTab === 'fleet' && <FleetAndStaffView />}
          {activeTab === 'finance' && <FinanceView />}
          {activeTab === 'complaints' && <ComplaintsView />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'audit' && <AuditLogView />}
          {activeTab === 'docs' && <DocumentationView />}
        </main>

        {/* System Footer */}
        <footer className="bg-white border-t border-slate-200 py-4 mt-auto mb-16 md:mb-0">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 text-center sm:text-left">
            <div className="flex items-center gap-2 justify-center sm:justify-start">
              <span className="font-semibold text-slate-700">TPS3R Management System</span>
              <span>•</span>
              <span>Waste Collection & TPS 3R Operating System</span>
            </div>
            <div>
              <span>KSM TPS 3R Berkah Mandiri • Desa Sukamaju</span>
            </div>
          </div>
        </footer>

        {/* Mobile Fixed Bottom Nav Bar (md:hidden) */}
        <MobileBottomNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenMenu={() => setIsMobileSidebarOpen(true)}
        />
      </div>

      {/* Interactive Registration, Login, and Profile Switcher Modal */}
      <AuthModal />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
