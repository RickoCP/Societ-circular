/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ContaminationType, FailedReason, RouteStop, SortingRating, WasteType } from '../types';
import { CollectorRouteMap } from './CollectorRouteMap';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  Leaf,
  Map as MapIcon,
  MapPin,
  Navigation,
  QrCode,
  Recycle,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

function parseRouteDisplay(name: string, fallbackZone: string): { title: string; zoneLabel: string } {
  const match = name.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    return {
      title: match[1].trim(),
      zoneLabel: match[2].trim(),
    };
  }
  return {
    title: name,
    zoneLabel: fallbackZone,
  };
}

function getWasteTypeMeta(wasteType?: WasteType): {
  label: string;
  bgClass: string;
  textClass: string;
  icon: 'leaf' | 'recycle' | 'trash' | 'alert';
} {
  switch (wasteType) {
    case 'ORGANIC':
      return {
        label: 'Organik',
        bgClass: 'bg-[#d7f7e6]',
        textClass: 'text-[#047857]',
        icon: 'leaf',
      };
    case 'RECYCLABLE':
      return {
        label: 'Anorganik',
        bgClass: 'bg-sky-100',
        textClass: 'text-sky-800',
        icon: 'recycle',
      };
    case 'B3_SPECIAL':
      return {
        label: 'B3 / Khusus',
        bgClass: 'bg-rose-100',
        textClass: 'text-rose-700',
        icon: 'alert',
      };
    case 'RESIDUE':
    default:
      return {
        label: 'Residu',
        bgClass: 'bg-slate-100',
        textClass: 'text-slate-700',
        icon: 'trash',
      };
  }
}

function getStopStatusBadge(status?: RouteStop['status']): {
  label: string;
  className: string;
  icon: 'pin' | 'check' | 'alert' | 'nav';
} {
  switch (status) {
    case 'ARRIVED':
      return {
        label: 'Sudah tiba',
        className: 'bg-[#dceeff] text-[#1d4ed8]',
        icon: 'pin',
      };
    case 'COMPLETED':
      return {
        label: 'Selesai',
        className: 'bg-[#d7f7e6] text-[#047857]',
        icon: 'check',
      };
    case 'FAILED':
      return {
        label: 'Gagal',
        className: 'bg-rose-100 text-rose-700',
        icon: 'alert',
      };
    case 'PENDING':
    default:
      return {
        label: 'Menunggu',
        className: 'bg-slate-100 text-slate-700',
        icon: 'nav',
      };
  }
}

function estimateSimulatedDistanceMeters(stop?: RouteStop, simulateNearGps: boolean = true): number {
  if (!stop) return 0;
  if (stop.status === 'ARRIVED' || stop.status === 'COMPLETED') {
    return simulateNearGps ? 18 : 42;
  }
  // Deterministic realistic street distance per stop sequence
  const offsets: Record<number, number> = { 1: 12, 2: 18, 3: 240, 4: 410, 5: 680 };
  return offsets[stop.sequence] ?? 180 + stop.sequence * 95;
}

export const CollectorMobileView: React.FC = () => {
  const {
    currentUser,
    route,
    startRoute,
    arriveAtStop,
    completePickup,
    failPickup,
    vehicles,
    requests,
  } = useApp();

  const isOnline = useOnlineStatus();

  // Default pointing to Stop #2 (Ibu Dewi Sartika / ARRIVED) to match active route state
  const [activeStopIndex, setActiveStopIndex] = useState(() => {
    const arrivedIdx = route.stops.findIndex((s) => s.status === 'ARRIVED');
    if (arrivedIdx >= 0) return arrivedIdx;
    const pendingIdx = route.stops.findIndex((s) => s.status === 'PENDING');
    return pendingIdx >= 0 ? pendingIdx : 0;
  });

  // Modals & settings
  const [showQrModal, setShowQrModal] = useState(false);
  const [showQualityModal, setShowQualityModal] = useState(false);
  const [showFailedModal, setShowFailedModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Settings toggles
  const [showRouteMap, setShowRouteMap] = useState(true);
  const [autoAdvanceStop, setAutoAdvanceStop] = useState(true);
  const [simulateNearGps, setSimulateNearGps] = useState(true);

  // Form states inside modals
  const [selectedRating, setSelectedRating] = useState<SortingRating>('EXCELLENT');
  const [selectedContaminations, setSelectedContaminations] = useState<ContaminationType[]>([]);
  const [qualityNotes, setQualityNotes] = useState('');
  const [failedReason, setFailedReason] = useState<FailedReason>('NOT_PUT_OUT');
  const [failedNotes, setFailedNotes] = useState('');
  const [qrScannedSuccess, setQrScannedSuccess] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 4000);
  };

  const currentStop = route.stops[activeStopIndex] || route.stops[0];
  const activeReq = useMemo(
    () => requests.find((r) => r.id === currentStop?.pickupRequestId),
    [requests, currentStop]
  );
  const vehicle = vehicles.find((v) => v.id === route.vehicleId) || vehicles[0];

  const { title: routeTitle, zoneLabel } = useMemo(
    () => parseRouteDisplay(route.name, route.zone),
    [route.name, route.zone]
  );

  const totalStopsCount = Math.max(1, route.stops.length);
  const completedStopsCount = route.completedStops;
  const stopProgressPct = Math.min(100, Math.round((completedStopsCount / totalStopsCount) * 100));

  const loadPercent = vehicle.capacityKg > 0
    ? Math.min(100, Math.round((vehicle.currentLoadKg / vehicle.capacityKg) * 100))
    : 0;

  const estimatedLiters = activeReq?.estVolumeLiters
    ? Math.round(activeReq.estVolumeLiters)
    : Math.round((currentStop?.bagCount || 2) * 7.5);

  const distanceMeters = estimateSimulatedDistanceMeters(currentStop, simulateNearGps);
  const wasteMeta = getWasteTypeMeta(currentStop?.wasteType);
  const statusBadge = getStopStatusBadge(currentStop?.status);

  const handleStartTrip = () => {
    startRoute(route.id);
    triggerToast(`Perjalanan ${routeTitle} dimulai.`);
  };

  const handleArrive = () => {
    if (!currentStop) return;
    arriveAtStop(currentStop.id);
    triggerToast(`Status tiba dicatat untuk Stop #${currentStop.sequence} (${currentStop.headName}).`);
  };

  const handleSimulateScanQr = () => {
    setQrScannedSuccess(true);
    window.setTimeout(() => {
      setShowQrModal(false);
      setShowQualityModal(true);
      setQrScannedSuccess(false);
    }, 900);
  };

  const handleFinishPickup = () => {
    if (!currentStop) return;
    completePickup({
      requestId: currentStop.pickupRequestId,
      stopId: currentStop.id,
      rating: selectedRating,
      contaminations: selectedContaminations,
      notes: qualityNotes,
    });
    setShowQualityModal(false);
    setQualityNotes('');
    setSelectedContaminations([]);
    triggerToast(`Pickup Stop #${currentStop.sequence} (${currentStop.headName}) berhasil diverifikasi.`);
    if (autoAdvanceStop && activeStopIndex < route.stops.length - 1) {
      setActiveStopIndex((prev) => prev + 1);
    }
  };

  const handleConfirmFailed = () => {
    if (!currentStop) return;
    failPickup({
      requestId: currentStop.pickupRequestId,
      stopId: currentStop.id,
      reason: failedReason,
      notes: failedNotes,
    });
    setShowFailedModal(false);
    setFailedNotes('');
    triggerToast(`Laporan pickup gagal dicatat untuk Stop #${currentStop.sequence}.`);
    if (autoAdvanceStop && activeStopIndex < route.stops.length - 1) {
      setActiveStopIndex((prev) => prev + 1);
    }
  };

  const toggleContamination = (type: ContaminationType) => {
    if (selectedContaminations.includes(type)) {
      setSelectedContaminations(selectedContaminations.filter((c) => c !== type));
    } else {
      setSelectedContaminations([...selectedContaminations, type]);
    }
  };

  const renderActionButtons = () => {
    if (route.status === 'PLANNED') {
      return (
        <button
          type="button"
          onClick={handleStartTrip}
          className="w-full min-h-[44px] sm:min-h-[52px] py-3.5 px-4 rounded-2xl bg-[#028056] hover:bg-[#026946] active:scale-[0.99] text-white font-bold text-[15px] shadow-[0_6px_16px_rgba(2,128,86,0.22)] flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Navigation className="w-5 h-5" />
          <span>Mulai Perjalanan Rute</span>
        </button>
      );
    }

    if (currentStop?.status === 'COMPLETED') {
      return (
        <div className="bg-[#e6f9ef] border border-[#b7ebd0] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#047857] font-bold">
            <CheckCircle className="w-5 h-5 text-[#028056] shrink-0" />
            <span>Titik ini sudah berhasil diambil</span>
          </div>
          {activeStopIndex < route.stops.length - 1 && (
            <button
              type="button"
              onClick={() => setActiveStopIndex((prev) => prev + 1)}
              className="px-3.5 py-2 bg-[#028056] hover:bg-[#026946] text-white rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
            >
              <span>Stop Berikut</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      );
    }

    if (currentStop?.status === 'FAILED') {
      return (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-rose-700 font-bold">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>Pickup dilaporkan gagal</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleArrive}
              className="px-3 py-2 bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Ulangi
            </button>
            {activeStopIndex < route.stops.length - 1 && (
              <button
                type="button"
                onClick={() => setActiveStopIndex((prev) => prev + 1)}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <span>Berikut</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      );
    }

    if (currentStop?.status === 'ARRIVED') {
      return (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="min-h-[44px] sm:min-h-[52px] py-3.5 px-3 sm:px-4 rounded-2xl bg-[#028056] hover:bg-[#026946] active:scale-[0.99] text-white font-bold text-[14px] sm:text-[15px] shadow-[0_6px_16px_rgba(2,128,86,0.22)] flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-5 h-5 shrink-0" />
            <span>Scan QR &amp; Ambil</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFailedModal(true)}
            className="min-h-[44px] sm:min-h-[52px] py-3.5 px-3 sm:px-4 rounded-2xl bg-white hover:bg-rose-50 active:scale-[0.99] text-[#dc2626] border-2 border-[#ef4444]/85 font-bold text-[14px] sm:text-[15px] shadow-xs flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
          >
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>Pickup Gagal</span>
          </button>
        </div>
      );
    }

    // PENDING or EN_ROUTE
    return (
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handleArrive}
          className="min-h-[44px] sm:min-h-[52px] py-3.5 px-3 sm:px-4 rounded-2xl bg-[#028056] hover:bg-[#026946] active:scale-[0.99] text-white font-bold text-[14px] sm:text-[15px] shadow-[0_6px_16px_rgba(2,128,86,0.22)] flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
        >
          <MapPin className="w-5 h-5 shrink-0" />
          <span>Sudah Tiba</span>
        </button>

        <button
          type="button"
          onClick={() => setShowFailedModal(true)}
          className="min-h-[44px] sm:min-h-[52px] py-3.5 px-3 sm:px-4 rounded-2xl bg-white hover:bg-rose-50 active:scale-[0.99] text-[#dc2626] border-2 border-[#ef4444]/85 font-bold text-[14px] sm:text-[15px] shadow-xs flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>Pickup Gagal</span>
        </button>
      </div>
    );
  };

  return (
    <div className="collector-workspace space-y-3 md:space-y-5">
      {/* Feedback Toast */}
      {toastMsg && (
        <div className="bg-[#028056] text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Page Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[22px] sm:text-[32px] font-extrabold text-slate-950 tracking-tight leading-none">
              Petugas
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-bold leading-none ${
                isOnline ? 'bg-[#d7f7e6] text-[#047857]' : 'bg-amber-100 text-amber-800'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isOnline ? 'bg-[#047857]' : 'bg-amber-600'
                }`}
              />
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </span>
          </div>
          <p className="text-[14px] text-slate-500 font-medium mt-1">
            {currentUser.role === 'COLLECTOR'
              ? `Petugas Bertugas • ${currentUser.name}`
              : 'Mode Supervisi'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSettingsModal(true)}
          title="Pengaturan Rute & Tampilan"
          aria-label="Pengaturan Rute & Tampilan"
          className="w-11 h-11 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.06)] flex items-center justify-center text-slate-800 transition cursor-pointer shrink-0"
        >
          <Settings className="w-5 h-5 stroke-[1.9]" />
        </button>
      </div>

      {/* Main Responsive Grid: Single column on mobile matching mockup; 12-col split on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        {/* Left Column on Desktop (Hero Route Card + Stop Queue + Desktop CTAs) */}
        <div className="lg:col-span-5 flex flex-col gap-3 lg:gap-4">
          {/* Dark Forest-Green Hero Route Card */}
          <section className="collector-route-summary rounded-[22px] bg-gradient-to-br from-[#02382b] via-[#033e30] to-[#022a20] text-white p-4 sm:p-5 shadow-[0_10px_24px_rgba(2,44,34,0.16)]">
            <div className="flex items-stretch justify-between gap-3">
              {/* Left: Route Identity */}
              <div className="min-w-0 flex-1">
                <span className="inline-block text-[10px] font-bold tracking-wider uppercase text-[#00DF82] border border-[#00DF82]/40 bg-[#00DF82]/10 px-2.5 py-0.5 rounded-md">
                  Rute Hari Ini
                </span>
                <h2 className="text-[18px] sm:text-[20px] font-extrabold text-white tracking-tight leading-snug mt-2">
                  {routeTitle}
                </h2>
                <div className="flex items-center flex-wrap gap-1.5 text-[12.5px] text-emerald-100/75 font-medium mt-1 tabular-nums">
                  <span>{zoneLabel}</span>
                  <span aria-hidden="true">•</span>
                  <span>{route.vehiclePlate}</span>
                  <span aria-hidden="true">•</span>
                  <span>{route.estDistanceKm} km</span>
                </div>
              </div>

              {/* Vertical Hairline Divider */}
              <div className="w-px bg-white/15 self-stretch shrink-0 my-0.5" />

              {/* Right: Stop Progress */}
              <div className="w-[72px] sm:w-[126px] shrink-0 flex flex-col justify-between">
                <span className="text-[12px] text-emerald-100/80 font-medium">Progress stop</span>
                <div className="text-[28px] sm:text-[30px] font-extrabold text-[#00DF82] leading-none tracking-tight tabular-nums mt-1">
                  {completedStopsCount}/{route.stops.length}
                </div>
                <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden mt-2.5">
                  <div
                    className="h-full rounded-full bg-[#00DF82] transition-all duration-500"
                    style={{ width: `${stopProgressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Vehicle Load Bar Sub-Panel */}
            <div className="mt-3 md:mt-4 rounded-2xl bg-white/[0.06] border border-white/10 px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13.5px] font-bold text-white tabular-nums">
                  <Truck className="w-4 h-4 text-[#FACC15] shrink-0" />
                  <span>
                    Muatan {vehicle.currentLoadKg} / {vehicle.capacityKg} kg
                  </span>
                </div>
                <span
                  className={`text-[12px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums ${
                    loadPercent >= 85
                      ? 'bg-rose-400 text-slate-950'
                      : 'bg-[#FACC15] text-slate-950'
                  }`}
                >
                  {loadPercent}%
                </span>
              </div>
              <div className="mt-2.5 w-full h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#00DF82] via-[#84cc16] to-[#FACC15] transition-all duration-500"
                  style={{ width: `${loadPercent}%` }}
                />
              </div>
            </div>
          </section>

          {/* Titik Penjemputan Card */}
          <section className="collector-stop-queue bg-white rounded-[20px] border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-3 md:p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-[18px] h-[18px] text-[#047857] shrink-0" />
                <h2 className="text-[15px] font-extrabold text-slate-950 tracking-tight">
                  Titik penjemputan
                </h2>
              </div>
              <span className="hidden sm:inline text-xs font-semibold text-slate-500 tabular-nums">
                {route.stops.length} titik
              </span>
            </div>

            <div className="mt-2 md:mt-3.5 flex items-center justify-between gap-1 overflow-x-auto pb-1">
              {route.stops.map((stop, idx) => {
                const isActive = activeStopIndex === idx;
                const isCompleted = stop.status === 'COMPLETED';
                const isFailed = stop.status === 'FAILED';

                let circleClass = 'bg-[#eef2f5] text-slate-700 hover:bg-slate-200/80';
                if (isActive) {
                  circleClass =
                    'bg-[#028056] text-white shadow-[0_4px_12px_rgba(2,128,86,0.28)]';
                } else if (isCompleted) {
                  circleClass = 'bg-[#d7f7e6] text-[#047857] hover:bg-[#c2f2d9]';
                } else if (isFailed) {
                  circleClass = 'bg-rose-50 text-rose-700 border border-rose-200';
                }

                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => setActiveStopIndex(idx)}
                    title={`Stop #${stop.sequence} • ${stop.headName}`}
                    aria-label={`Pilih Stop #${stop.sequence} ${stop.headName}`}
                    aria-pressed={isActive}
                    className="collector-stop-button relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center font-extrabold text-[15px] tabular-nums transition-all cursor-pointer shrink-0"
                  >
                    <span className={`collector-stop-dot relative w-full h-full rounded-full flex items-center justify-center ${circleClass}`}>
                      <span>#{stop.sequence}</span>

                    {isCompleted && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#047857] text-white border-2 border-white flex items-center justify-center shadow-xs">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}

                    {isFailed && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-rose-600 text-white border-2 border-white flex items-center justify-center shadow-xs">
                        <X className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Desktop Stop Queue Summary List (hidden on mobile to preserve clean screenshot rhythm) */}
            <div className="hidden lg:block mt-4 pt-3 border-t border-slate-100 space-y-1.5">
              {route.stops.map((stop, idx) => {
                const isActive = activeStopIndex === idx;
                const badge = getStopStatusBadge(stop.status);
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => setActiveStopIndex(idx)}
                    className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                      isActive
                        ? 'bg-[#e6f9ef] text-[#023529] font-bold'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-extrabold tabular-nums text-slate-500 w-5 shrink-0">
                        #{stop.sequence}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {stop.headName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{stop.address}</div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Desktop Action Bar (keeps primary actions above the fold on wide screens) */}
          <div className="hidden lg:block">{renderActionButtons()}</div>
        </div>

        {/* Right Column on Desktop / Primary Card on Mobile: Active Stop Detail + Peta Rute */}
        <div className="lg:col-span-7 flex flex-col gap-3 lg:gap-4">
          {currentStop && (
            <section className="collector-stop-detail bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
              {/* Stop Meta & Status Row */}
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px] font-bold tracking-wide uppercase text-slate-500 tabular-nums truncate">
                  STOP #{currentStop.sequence} • {currentStop.householdCode}
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-bold shrink-0 ${statusBadge.className}`}
                >
                  {statusBadge.icon === 'pin' && <MapPin className="w-3.5 h-3.5" />}
                  {statusBadge.icon === 'check' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {statusBadge.icon === 'alert' && <AlertTriangle className="w-3.5 h-3.5" />}
                  {statusBadge.icon === 'nav' && <Navigation className="w-3.5 h-3.5" />}
                  <span>{statusBadge.label}</span>
                </span>
              </div>

              {/* Household Name, Address & Waste Type Tag */}
              <div className="mt-2 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[19px] sm:text-[24px] font-extrabold text-slate-950 tracking-tight leading-snug">
                    {currentStop.headName}
                  </h2>
                  <p className="mt-1 flex items-start gap-1.5 text-[13.5px] text-slate-600 font-medium leading-snug">
                    <MapPin className="w-4 h-4 text-[#e11d48] shrink-0 mt-0.5" />
                    <span>{currentStop.address}</span>
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold shrink-0 mt-0.5 ${wasteMeta.bgClass} ${wasteMeta.textClass}`}
                >
                  {wasteMeta.icon === 'leaf' && <Leaf className="w-4 h-4" />}
                  {wasteMeta.icon === 'recycle' && <Recycle className="w-4 h-4" />}
                  {wasteMeta.icon === 'trash' && <Trash2 className="w-4 h-4" />}
                  {wasteMeta.icon === 'alert' && <AlertTriangle className="w-4 h-4" />}
                  <span>{wasteMeta.label}</span>
                </span>
              </div>

              {/* 2-Column Info Tiles */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 mt-4">
                <div className="bg-[#f4f7f9] rounded-2xl px-3.5 py-3 flex items-center gap-2.5 sm:gap-3">
                  <ShoppingBag className="w-5 h-5 text-[#047857] shrink-0 stroke-[1.9]" />
                  <div className="min-w-0">
                    <span className="block text-[11.5px] text-slate-500 font-medium leading-tight">
                      Jumlah Sampah
                    </span>
                    <span className="collector-info-value block text-[13.5px] sm:text-[15px] font-extrabold text-slate-950 tabular-nums leading-snug mt-0.5 truncate">
                      {currentStop.bagCount} kantong (~{estimatedLiters} L)
                    </span>
                  </div>
                </div>

                <div className="bg-[#f4f7f9] rounded-2xl px-3.5 py-3 flex items-center gap-2.5 sm:gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#047857] shrink-0 stroke-[1.9]" />
                  <div className="min-w-0">
                    <span className="block text-[11.5px] text-slate-500 font-medium leading-tight">
                      GPS simulasi
                    </span>
                    <span className="collector-info-value block text-[13.5px] sm:text-[15px] font-extrabold text-slate-950 tabular-nums leading-snug mt-0.5 truncate">
                      Berjarak {distanceMeters} m
                    </span>
                  </div>
                </div>
              </div>

              {/* Citizen Notes Banner */}
              {currentStop.notes && (
                <div className="mt-3 rounded-xl bg-[#fef6e4] border border-[#f5e3b8] px-3.5 py-2.5 flex items-start gap-2.5 text-[12.5px] text-[#78350f] leading-snug">
                  <FileText className="w-4 h-4 text-[#92400e] shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">Catatan warga:</strong> {currentStop.notes}
                  </div>
                </div>
              )}

              {/* Keep the collection actions within easy reach on mobile, before the map. */}
              <div className="collector-primary-actions lg:hidden mt-3">{renderActionButtons()}</div>

              {/* Embedded Peta Rute Section */}
              <div className="mt-4 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapIcon className="w-[18px] h-[18px] text-[#047857] shrink-0" />
                    <h3 className="text-[14.5px] font-extrabold text-slate-950 tracking-tight">
                      Peta Rute
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="bg-[#d7f7e6] text-[#047857] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                      Simulasi GPS
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRouteMap((prev) => !prev)}
                      aria-label={showRouteMap ? 'Sembunyikan peta rute' : 'Tampilkan peta rute'}
                      aria-expanded={showRouteMap}
                      className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 transition cursor-pointer"
                    >
                      {showRouteMap ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {showRouteMap && (
                  <div className="mt-3">
                    <CollectorRouteMap
                      currentStop={currentStop}
                      simulateNearGps={simulateNearGps}
                      className="h-[150px] sm:h-56 lg:h-72 w-full"
                    />
                  </div>
                )}
              </div>
            </section>
          )}

          {!currentStop && <div className="lg:hidden">{renderActionButtons()}</div>}
        </div>
      </div>

      {/* QR Scanner Modal Simulator */}
      {showQrModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-sm w-full p-5 shadow-2xl text-center animate-fadeIn text-slate-900 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#028056]" />
                <span>Validasi QR Household</span>
              </span>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup scanner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-6 flex flex-col items-center justify-center">
              <div className="w-44 h-44 sm:w-48 sm:h-48 border-2 border-dashed border-[#028056] rounded-2xl flex flex-col items-center justify-center bg-[#022c22] relative overflow-hidden">
                <QrCode className="w-20 h-20 text-emerald-200/40" />
                <div className="absolute inset-x-3 h-0.5 bg-[#00DF82] animate-bounce shadow-[0_0_12px_#00DF82]" />
              </div>
              <span className="text-xs text-slate-600 font-semibold mt-3 font-mono">
                Arahkan kamera ke QR {currentStop?.householdCode}
              </span>
              <span className="text-[11px] text-slate-400 mt-0.5">{currentStop?.headName}</span>
            </div>

            {qrScannedSuccess ? (
              <div className="bg-[#d7f7e6] text-[#047857] p-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2">
                <Check className="w-4 h-4" />
                <span>QR Terverifikasi ({currentStop?.householdCode} cocok)</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSimulateScanQr}
                className="w-full min-h-[46px] py-3 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-2xl text-sm shadow-md transition cursor-pointer"
              >
                Simulasi Scan Berhasil
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sorting Quality Assessment Modal */}
      {showQualityModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 shadow-2xl animate-fadeIn text-slate-900 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-500" />
                  <span>Penilaian Kualitas Pemilahan</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Evaluasi kondisi sampah {currentStop?.headName}. Nilai ini menentukan Green Point warga.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQualityModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
                aria-label="Tutup penilaian"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setSelectedRating('EXCELLENT')}
                className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                  selectedRating === 'EXCELLENT'
                    ? 'bg-[#e6f9ef] border-[#028056]'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-extrabold text-[#047857]">Sangat Baik</div>
                <div className="text-[11px] text-slate-600 mt-0.5">100% terpilah murni (+15 Poin)</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRating('GOOD')}
                className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                  selectedRating === 'GOOD'
                    ? 'bg-sky-50 border-sky-600'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-extrabold text-sky-700">Baik</div>
                <div className="text-[11px] text-slate-600 mt-0.5">Minim kontaminasi (+10 Poin)</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRating('CONTAMINATED')}
                className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                  selectedRating === 'CONTAMINATED'
                    ? 'bg-amber-50 border-amber-500'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-extrabold text-amber-700">Ada Kontaminasi</div>
                <div className="text-[11px] text-slate-600 mt-0.5">Tercampur plastik/residu (-5 Poin)</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRating('UNSORTED')}
                className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                  selectedRating === 'UNSORTED'
                    ? 'bg-rose-50 border-rose-500'
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-extrabold text-rose-700">Tidak Terpilah</div>
                <div className="text-[11px] text-slate-600 mt-0.5">Tercampur total (-10 Poin)</div>
              </button>
            </div>

            {(selectedRating === 'CONTAMINATED' || selectedRating === 'UNSORTED') && (
              <div className="mt-3 bg-amber-50/70 p-3 rounded-2xl border border-amber-200">
                <span className="text-xs font-bold text-amber-900 block mb-2">
                  Pilih Jenis Kontaminasi Ditemukan:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(['PLASTIC', 'DIAPERS', 'GLASS', 'METAL', 'HAZARDOUS'] as ContaminationType[]).map(
                    (type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleContamination(type)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          selectedContaminations.includes(type)
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'
                        }`}
                      >
                        {type}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="mt-3">
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Catatan Petugas (Opsional)
              </label>
              <input
                type="text"
                value={qualityNotes}
                onChange={(e) => setQualityNotes(e.target.value)}
                placeholder="Contoh: Sampah organik bersih, wadah tertutup rapi"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#028056]"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowQualityModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleFinishPickup}
                className="px-4 py-2.5 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
              >
                Konfirmasi Sampah Diambil
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pickup Failed Modal */}
      {showFailedModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 shadow-2xl animate-fadeIn text-slate-900 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                  <span>Laporkan Pickup Gagal</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Pilih alasan penjemputan tidak dapat diselesaikan untuk {currentStop?.headName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFailedModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
                aria-label="Tutup modal gagal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Alasan Kegagalan</label>
                <select
                  value={failedReason}
                  onChange={(e) => setFailedReason(e.target.value as FailedReason)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
                >
                  <option value="NOT_PUT_OUT">Sampah Belum Dikeluarkan Warga</option>
                  <option value="NOT_FOUND">Sampah Tidak Ditemukan di Titik</option>
                  <option value="UNSORTED">Sampah Tidak Terpilah Parah</option>
                  <option value="ACCESS_BLOCKED">Akses Tertutup / Gerbang Digembok</option>
                  <option value="VEHICLE_FULL">Kapasitas Bak Kendaraan Sudah Penuh</option>
                  <option value="VEHICLE_BROKEN">Kendaraan Mengalami Kerusakan</option>
                  <option value="ROAD_IMPASSABLE">Jalan Gang Tidak Dapat Dilewati</option>
                  <option value="HAZARDOUS_CONDITION">Kondisi Bahaya / Hewan Galak</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Catatan Tambahan untuk Supervisor
                </label>
                <textarea
                  rows={3}
                  value={failedNotes}
                  onChange={(e) => setFailedNotes(e.target.value)}
                  placeholder="Contoh: Pagar terkunci rapat, sudah panggil tidak ada orang..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFailedModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={handleConfirmFailed}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
              >
                Kirim Laporan Gagal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Route & Collector Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-md w-full p-5 shadow-2xl animate-fadeIn text-slate-900">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#028056]" />
                <span>Pengaturan Rute Petugas</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup pengaturan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Active Route Summary */}
            <div className="mt-4 bg-[#f4f7f9] rounded-2xl p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Petugas Utama</span>
                <span className="font-bold text-slate-900">{route.collectorName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Armada</span>
                <span className="font-bold text-slate-900">
                  {vehicle.name} ({route.vehiclePlate})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Mode Akses</span>
                <span className="font-bold text-[#047857]">
                  {currentUser.role === 'COLLECTOR' ? 'Petugas Lapangan' : `Supervisi (${currentUser.roleLabel})`}
                </span>
              </div>
            </div>

            {/* Interactive Preferences */}
            <div className="mt-4 space-y-3">
              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-bold text-slate-900">Lanjut otomatis ke titik berikutnya</div>
                  <div className="text-[11px] text-slate-500">
                    Pindah ke stop selanjutnya setelah verifikasi pickup selesai
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoAdvanceStop}
                  onChange={(e) => setAutoAdvanceStop(e.target.checked)}
                  className="w-4 h-4 accent-[#028056] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-bold text-slate-900">Tampilkan peta rute</div>
                  <div className="text-[11px] text-slate-500">
                    Tampilkan navigasi peta GPS di dalam kartu titik penjemputan
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={showRouteMap}
                  onChange={(e) => setShowRouteMap(e.target.checked)}
                  className="w-4 h-4 accent-[#028056] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-bold text-slate-900">Simulasi GPS jarak dekat</div>
                  <div className="text-[11px] text-slate-500">
                    Posisikan armada di dekat titik warga saat status Sudah tiba
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={simulateNearGps}
                  onChange={(e) => setSimulateNearGps(e.target.checked)}
                  className="w-4 h-4 accent-[#028056] cursor-pointer"
                />
              </label>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-5 py-2.5 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
