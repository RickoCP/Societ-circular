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
import { isRoleAllowedMenu, getDefaultTabForRole } from './utils/rolePermissions';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { LivePortal } from './components/LivePortal';
import { CarbonWorkspace } from './carbon/ui/CarbonWorkspace';
import type { CarbonPublicConfig } from './carbon/config';
import { WifiOff } from 'lucide-react';

function MainLayout() {
  const { currentUser, isMobileSidebarOpen, setIsMobileSidebarOpen } = useApp();
  const [activeTab, setActiveTab] = useState<string>(() => getDefaultTabForRole(currentUser.role));
  const prevRoleRef = useRef(currentUser.role);
  const isOnline = useOnlineStatus();

  // Auto-switch to recommended primary workspace when user role changes or if current tab is unauthorized
  useEffect(() => {
    if (prevRoleRef.current !== currentUser.role) {
      prevRoleRef.current = currentUser.role;
      setActiveTab(getDefaultTabForRole(currentUser.role));
    } else if (!isRoleAllowedMenu(currentUser.role, activeTab)) {
      setActiveTab(getDefaultTabForRole(currentUser.role));
    }
  }, [currentUser.role, activeTab]);

  const safeTab=isRoleAllowedMenu(currentUser.role,activeTab)?activeTab:getDefaultTabForRole(currentUser.role);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [safeTab]);

  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const drawer = document.getElementById('mobile-menu-drawer');
    drawer?.querySelector<HTMLElement>('button')?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileSidebarOpen(false);
      if (event.key === 'Tab' && drawer) {
        const controls = Array.from(drawer.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]')).filter(el => el.getClientRects().length > 0);
        const first = controls[0], last = controls[controls.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    const desktop = window.matchMedia('(min-width: 768px)');
    const handleResize = () => { if (desktop.matches) setIsMobileSidebarOpen(false); };
    document.addEventListener('keydown', close);
    desktop.addEventListener('change', handleResize);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', close);
      desktop.removeEventListener('change', handleResize);
      if (!document.querySelector('[role="dialog"][aria-modal="true"]')) {
        const target = previous && previous !== document.body ? previous : document.getElementById('mobile-menu-trigger');
        target?.focus({ preventScroll: true });
      }
    };
  }, [isMobileSidebarOpen, setIsMobileSidebarOpen]);
  return (
    <div className="compact-workspace min-h-screen bg-[#f3f6f8] flex flex-col md:flex-row font-sans antialiased text-slate-900">
      {/* Offline Status Alert Banner */}
      {!isOnline && (
        <div className="relative w-full md:fixed md:top-0 md:left-0 md:right-0 z-50 bg-amber-600 text-white text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2 shadow-lg">
          <WifiOff className="w-4 h-4 animate-bounce" />
          <span>Mode demo offline: perubahan tersimpan hanya pada browser ini, tidak disinkronkan.</span>
        </div>
      )}

      {/* Desktop & Tablet Sidebar */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Mobile Slide-Over Drawer with Backdrop Overlay (Opened via 'Menu Lain' on bottom nav) */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-[100] md:hidden flex animate-fadeIn">
          {/* Backdrop Overlay */}
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm transition-opacity"
            onClick={() => setIsMobileSidebarOpen(false)}
          />
          {/* Drawer Sidebar */}
          <div id="mobile-menu-drawer" role="dialog" aria-modal="true" aria-label="Menu aplikasi" className="relative z-10 h-full animate-slideRight">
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
      <div className="flex-1 flex flex-col min-w-0" inert={isMobileSidebarOpen || undefined}>
        {/* Mobile Sticky Top Bar (No hamburger menu button as requested) */}
        <MobileTopBar />

        {/* Active Module Content View */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 pb-4 md:pb-8 min-w-0">
          {safeTab === 'command-center' && (
            <CommandCenterView onNavigateToCollector={() => setActiveTab('collector')} />
          )}
          {safeTab === 'collector' && <CollectorMobileView />}
          {safeTab === 'citizen' && <CitizenPortalView />}
          {safeTab === 'bank-sampah' && <WasteBankView />}
          {safeTab === 'tps-ops' && <TpsOperationsView />}
          {safeTab === 'fleet' && <FleetAndStaffView />}
          {safeTab === 'finance' && <FinanceView />}
          {safeTab === 'complaints' && <ComplaintsView />}
          {safeTab === 'carbon' && <CarbonWorkspace mode="demo" />}
          {safeTab === 'analytics' && <AnalyticsView />}
          {safeTab === 'audit' && <AuditLogView />}
          {safeTab === 'docs' && <DocumentationView />}
        </main>

        {/* System Footer */}
        <footer className="bg-white border-t border-slate-200 py-3 md:py-4 mt-auto mobile-footer">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 text-center sm:text-left">
            <div className="flex items-center gap-2 justify-center sm:justify-start">
              <span className="font-semibold text-slate-700">SocieT Circular</span>
              <span>•</span>
              <span>Waste Collection & Circular Processing System</span>
            </div>
            <div>
              <span>KSM TPS 3R Berkah Mandiri • Desa Sukamaju</span>
            </div>
          </div>
        </footer>

        {/* Mobile Fixed Bottom Nav Bar (md:hidden) */}
        <MobileBottomNav
          activeTab={safeTab}
          setActiveTab={setActiveTab}
          onOpenMenu={() => setIsMobileSidebarOpen(true)}
          isMenuOpen={isMobileSidebarOpen}
        />
      </div>

      {/* Interactive Registration, Login, and Profile Switcher Modal */}
      <AuthModal />
    </div>
  );
}

export default function App() {
  const [mode,setMode]=useState<'loading'|'demo'|'live'|'error'>('loading');
  const [carbonConfig,setCarbonConfig]=useState<CarbonPublicConfig|undefined>(undefined);
  useEffect(()=>{
    const abort=new AbortController();
    fetch('/api/config',{cache:'no-store',signal:abort.signal}).then(async r=>{
      if(!r.ok)throw new Error('config');
      const data=await r.json();
      if(typeof data.demoMode!=='boolean')throw new Error('config');
      if(data.carbon&&typeof data.carbon==='object')setCarbonConfig(data.carbon as CarbonPublicConfig);
      setMode(data.demoMode?'demo':'live');
    }).catch(()=>{if(!abort.signal.aborted)setMode('error');});
    return ()=>abort.abort();
  },[]);
  if(mode==='demo')return <AppProvider><MainLayout /></AppProvider>;
  if(mode==='live')return <LivePortal carbonConfig={carbonConfig} />;
  return <main className="min-h-screen bg-slate-100 text-slate-800 grid place-items-center p-6"><div role="status">{mode==='loading'?'Memuat konfigurasi SocieT Circular…':'Server tidak tersedia. Muat ulang saat tersambung.'}</div></main>;
}
