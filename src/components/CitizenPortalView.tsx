/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp, getSubscriptionFeeRp } from '../context/AppContext';
import { ComplaintTicket, Household, PickupRequest, WasteType } from '../types';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  Building2,
  Calendar,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Gift,
  Home,
  Leaf,
  MapPin,
  Package,
  Pencil,
  QrCode,
  Recycle,
  Settings,
  ShoppingBag,
  Sprout,
  Trash2,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';

function getShortStreetAddress(address: string): string {
  return address.replace(/,?\s*RT\s*\d+\s*\/\s*RW\s*\d+.*$/i, '').trim() || address;
}

function getWasteLabel(wasteType: WasteType): {
  label: string;
  icon: 'leaf' | 'recycle' | 'trash' | 'alert';
} {
  switch (wasteType) {
    case 'ORGANIC':
      return { label: 'Organik', icon: 'leaf' };
    case 'RECYCLABLE':
      return { label: 'Anorganik', icon: 'recycle' };
    case 'B3_SPECIAL':
      return { label: 'B3 / Khusus', icon: 'alert' };
    case 'RESIDUE':
    default:
      return { label: 'Residu', icon: 'trash' };
  }
}

function getPickupStatusMeta(status: PickupRequest['status']): {
  label: string;
  completedStep: number;
} {
  switch (status) {
    case 'COLLECTED':
    case 'DELIVERED_TO_TPS':
    case 'PROCESSED':
      return { label: 'Selesai diambil', completedStep: 4 };
    case 'ON_ROUTE':
    case 'ARRIVED':
      return {
        label: status === 'ARRIVED' ? 'Petugas tiba' : 'Dalam perjalanan',
        completedStep: 3,
      };
    case 'ASSIGNED':
      return { label: 'Petugas ditugaskan', completedStep: 2 };
    case 'SCHEDULED':
      return { label: 'Dijadwalkan', completedStep: 1 };
    case 'REPORTED':
    default:
      return { label: 'Dilaporkan', completedStep: 1 };
  }
}

function getTierPalette(tier: Household['tier']): {
  ring: string;
  text: string;
  ribbonBg: string;
  ribbonText: string;
} {
  switch (tier) {
    case 'CHAMPION':
      return {
        ring: '#00DF82',
        text: '#6EE7B7',
        ribbonBg: '#00DF82',
        ribbonText: '#022C22',
      };
    case 'SILVER':
      return {
        ring: '#CBD5E1',
        text: '#E2E8F0',
        ribbonBg: '#CBD5E1',
        ribbonText: '#0F172A',
      };
    case 'BRONZE':
      return {
        ring: '#F59E0B',
        text: '#FDE68A',
        ribbonBg: '#D97706',
        ribbonText: '#FFFFFF',
      };
    case 'GOLD':
    default:
      return {
        ring: '#FACC15',
        text: '#FDE047',
        ribbonBg: '#FACC15',
        ribbonText: '#1C1917',
      };
  }
}

const RewardThumbnail: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="w-[52px] h-[52px] sm:w-[84px] sm:h-[84px] rounded-xl bg-gradient-to-br from-[#d7f7e6] to-[#ecfdf5] border border-emerald-200/70 flex flex-col items-center justify-center text-[#047857] shrink-0">
        <Sprout className="w-7 h-7 stroke-[1.8]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-[52px] h-[52px] sm:w-[84px] sm:h-[84px] rounded-xl object-cover shrink-0 bg-emerald-50 border border-slate-100"
    />
  );
};

export const CitizenPortalView: React.FC = () => {
  const {
    currentUser,
    households,
    requests,
    catalog,
    requestPickup,
    updatePickupRequest,
    cancelPickupRequest,
    withdrawBankBalance,
    redeemReward,
    fileComplaint,
    bankTransactions,
    pointTransactions,
  } = useApp();

  const isSupervisor = [
    'SUPER_ADMIN',
    'TPS_MANAGER',
    'FIELD_COORDINATOR',
    'VILLAGE_ADMIN',
    'TREASURER',
    'COLLECTOR',
    'TPS_OPERATOR',
    'WASTE_BANK_OPERATOR',
  ].includes(currentUser.role);
  const isBusiness = currentUser.role === 'BUSINESS_PARTNER';

  const defaultHhId =
    currentUser.householdId ||
    (isBusiness ? households.find((h) => h.type === 'BUSINESS')?.id || households[0].id : households[0].id);
  const [selectedHhId, setSelectedHhId] = useState<string>(defaultHhId);

  React.useEffect(() => {
    if (currentUser.householdId) {
      setSelectedHhId(currentUser.householdId);
    } else if (currentUser.role === 'BUSINESS_PARTNER') {
      const comm = households.find((h) => h.type === 'BUSINESS');
      if (comm) setSelectedHhId(comm.id);
    }
  }, [currentUser, households]);

  const currentHousehold = households.find((h) => h.id === selectedHhId) || households[0];

  const activeRequest = useMemo(
    () =>
      requests.find(
        (r) =>
          r.householdId === currentHousehold.id &&
          (r.status === 'REPORTED' ||
            r.status === 'SCHEDULED' ||
            r.status === 'ASSIGNED' ||
            r.status === 'ON_ROUTE' ||
            r.status === 'ARRIVED')
      ),
    [requests, currentHousehold.id]
  );

  const hhPointTxs = useMemo(
    () => pointTransactions.filter((p) => p.householdId === currentHousehold.id),
    [pointTransactions, currentHousehold.id]
  );
  const hhBankTxs = useMemo(
    () => bankTransactions.filter((b) => b.householdId === currentHousehold.id),
    [bankTransactions, currentHousehold.id]
  );

  // Modals & UI states
  const [showPickupModal, setShowPickupModal] = useState(false);
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [confirmCancelReq, setConfirmCancelReq] = useState(false);

  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [showPointHistoryModal, setShowPointHistoryModal] = useState(false);
  const [showBankHistoryModal, setShowBankHistoryModal] = useState(false);
  const [showQrHouseModal, setShowQrHouseModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAllRewards, setShowAllRewards] = useState(false);

  // Settings preferences
  const [waReminderEnabled, setWaReminderEnabled] = useState(true);
  const [autoRedeemAlert, setAutoRedeemAlert] = useState(true);

  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Form states
  const [selectedWasteType, setSelectedWasteType] = useState<WasteType>('ORGANIC');
  const [bagCount, setBagCount] = useState<number>(2);
  const [estVolume, setEstVolume] = useState<number>(15);
  const [pickupNotes, setPickupNotes] = useState('');

  const [withdrawAmount, setWithdrawAmount] = useState<number>(50000);
  const [complaintDesc, setComplaintDesc] = useState('');
  const [complaintCat, setComplaintCat] = useState<ComplaintTicket['category']>('MISSED_PICKUP');

  const notifySuccess = (msg: string) => {
    setErrorNotice(null);
    setFeedbackNotice(msg);
    window.setTimeout(() => setFeedbackNotice(null), 5000);
  };

  const notifyError = (msg: string) => {
    setFeedbackNotice(null);
    setErrorNotice(msg);
    window.setTimeout(() => setErrorNotice(null), 5000);
  };

  const openNewPickupModal = () => {
    setEditingRequestId(null);
    setSelectedWasteType('ORGANIC');
    setBagCount(2);
    setEstVolume(15);
    setPickupNotes('');
    setShowPickupModal(true);
  };

  const openEditPickupModal = () => {
    if (!activeRequest) return;
    setEditingRequestId(activeRequest.id);
    setSelectedWasteType(activeRequest.wasteType);
    setBagCount(activeRequest.bagCount);
    setEstVolume(activeRequest.estVolumeLiters);
    setPickupNotes(activeRequest.notes || '');
    setShowPickupModal(true);
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRequestId) {
      const ok = updatePickupRequest(editingRequestId, {
        wasteType: selectedWasteType,
        bagCount,
        estVolumeLiters: estVolume,
        notes: pickupNotes,
      });
      setShowPickupModal(false);
      setEditingRequestId(null);
      if (ok) {
        notifySuccess('Permintaan penjemputan berhasil diperbarui.');
      } else {
        notifyError('Permintaan sudah dalam proses pengangkutan dan tidak dapat diubah.');
      }
      return;
    }

    requestPickup({
      householdId: currentHousehold.id,
      wasteType: selectedWasteType,
      bagCount,
      estVolumeLiters: estVolume,
      notes: pickupNotes,
    });
    setShowPickupModal(false);
    notifySuccess('Penjemputan berhasil dilaporkan! Petugas sedang dijadwalkan.');
  };

  const handleCancelActiveRequest = () => {
    if (!activeRequest) return;
    const ok = cancelPickupRequest(activeRequest.id);
    setConfirmCancelReq(false);
    if (ok) {
      notifySuccess('Permintaan penjemputan berhasil dibatalkan.');
    } else {
      notifyError('Permintaan tidak dapat dibatalkan karena sudah ditugaskan ke armada.');
    }
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const success = withdrawBankBalance(currentHousehold.id, withdrawAmount);
    if (success) {
      setShowWithdrawModal(false);
      notifySuccess(`Pencairan dana Rp ${withdrawAmount.toLocaleString('id-ID')} berhasil diproses.`);
    } else {
      notifyError('Saldo Bank Sampah tidak mencukupi untuk nominal penarikan tersebut.');
    }
  };

  const handleRedeemItem = (rewardId: string, itemName: string) => {
    const success = redeemReward(currentHousehold.id, rewardId);
    if (success) {
      notifySuccess(`Berhasil menukarkan reward ${itemName}! Silakan ambil di TPS 3R.`);
    } else {
      notifyError('Poin Anda belum mencukupi untuk reward ini.');
    }
  };

  const handleComplaintSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fileComplaint({
      householdId: currentHousehold.id,
      category: complaintCat,
      description: complaintDesc,
    });
    setShowComplaintModal(false);
    setComplaintDesc('');
    notifySuccess('Laporan keluhan Anda sudah masuk ke sistem dan mendapatkan nomor tiket.');
  };

  const canEditOrCancelActive =
    activeRequest && (activeRequest.status === 'REPORTED' || activeRequest.status === 'SCHEDULED');

  const tierPalette = getTierPalette(currentHousehold.tier);
  const shortAddress = getShortStreetAddress(currentHousehold.address);
  const pickupStatusMeta = activeRequest ? getPickupStatusMeta(activeRequest.status) : null;
  const activeWasteMeta = activeRequest ? getWasteLabel(activeRequest.wasteType) : null;
  const monthlyFee = getSubscriptionFeeRp(currentHousehold.subscriptionPlan);

  const steps = [
    { key: 1, label: 'Dilaporkan' },
    { key: 2, label: 'Ditugaskan' },
    { key: 3, label: 'Perjalanan' },
    { key: 4, label: 'Diambil' },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Feedback Toasts */}
      {feedbackNotice && (
        <div className="bg-[#028056] text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-200 shrink-0" />
            <span>{feedbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorNotice && (
        <div className="bg-rose-600 text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-200 shrink-0" />
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice(null)}
            className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="Tutup peringatan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Page Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <h1 className="text-[22px] sm:text-[32px] font-extrabold text-slate-950 tracking-tight leading-none">
            Warga
          </h1>
          {isSupervisor ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#d7f7e6] text-[#047857] text-[12px] font-bold leading-none whitespace-nowrap">
              <Users className="w-3.5 h-3.5" />
              <span>Mode Pengurus</span>
            </span>
          ) : isBusiness ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-100 text-amber-800 text-[12px] font-bold leading-none whitespace-nowrap">
              <Building2 className="w-3.5 h-3.5" />
              <span>Mitra Komersial</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#d7f7e6] text-[#047857] text-[12px] font-bold leading-none whitespace-nowrap">
              <UserCheck className="w-3.5 h-3.5" />
              <span>Warga Aktif</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowSettingsModal(true)}
          title="Pengaturan Portal Warga"
          aria-label="Pengaturan Portal Warga"
          className="w-11 h-11 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.06)] flex items-center justify-center text-slate-800 transition cursor-pointer shrink-0"
        >
          <Settings className="w-5 h-5 stroke-[1.9]" />
        </button>
      </div>

      {/* Household Switcher Dropdown (Mode Pengurus) */}
      {isSupervisor && (
        <div className="relative bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] px-3.5 py-2.5 flex items-center justify-between gap-2 focus-within:border-[#028056] focus-within:ring-2 focus-within:ring-[#028056]/15 transition">
          <div className="flex items-center gap-2 min-w-0 pointer-events-none">
            <span className="text-xs sm:text-sm text-slate-500 font-medium shrink-0">Pilih warga:</span>
            <span className="text-xs sm:text-sm font-extrabold text-slate-950 truncate">
              {currentHousehold.headName}
            </span>
          </div>
          <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600 shrink-0 pointer-events-none" />
          <select
            aria-label="Pilih warga"
            value={selectedHhId}
            onChange={(e) => setSelectedHhId(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          >
            {households.map((h) => (
              <option key={h.id} value={h.id}>
                {h.headName} ({h.code} • {h.rt}/{h.rw})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Main Responsive Grid: Single column on mobile matching screenshot; balanced 12-col split on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Left Column on Desktop (Profile Hero Card + Primary CTA) */}
        <div className="lg:col-span-6 space-y-4">
          {/* Dark Forest-Green Household Profile Hero Card */}
          <section className="rounded-[22px] bg-gradient-to-br from-[#02382b] via-[#033e30] to-[#022a20] text-white p-4 sm:p-5 shadow-[0_10px_24px_rgba(2,44,34,0.16)]">
            <div className="flex items-stretch justify-between gap-3">
              {/* Left: Resident Identity */}
              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <h2 className="text-[19px] sm:text-[25px] font-extrabold text-white tracking-tight leading-tight truncate">
                    {currentHousehold.headName}
                  </h2>
                  <div className="flex items-center flex-wrap gap-1.5 text-[13px] text-emerald-100/80 font-medium mt-1 tabular-nums">
                    <span>{currentHousehold.code}</span>
                    <span aria-hidden="true">•</span>
                    <span>
                      {currentHousehold.rt} / {currentHousehold.rw}
                    </span>
                  </div>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-emerald-100/90 font-medium">
                    <MapPin className="w-4 h-4 text-emerald-200/90 shrink-0" />
                    <span className="truncate">{shortAddress}</span>
                  </p>
                </div>

                <div className="mt-4 flex items-center flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#d7f7e6] text-[#023529] text-[12px] font-bold leading-none whitespace-nowrap">
                    <Home className="w-3.5 h-3.5 text-[#047857]" />
                    <span>{currentHousehold.active ? 'Aktif Tinggal' : 'Nonaktif'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] border border-[#00DF82]/35 text-emerald-100 text-[12px] font-semibold leading-none whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#00DF82]" />
                    <span>Layanan aktif</span>
                  </span>
                </div>
              </div>

              {/* Vertical Hairline Divider */}
              <div className="w-px bg-white/15 self-stretch shrink-0 my-0.5" />

              {/* Right: Gold Score Emblem & QR Rumah Button */}
              <div className="w-[96px] sm:w-[126px] shrink-0 flex flex-col items-center justify-between gap-2.5">
                {/* Circular Tier Score Wreath SVG */}
                <div
                  className="relative w-[86px] h-[84px] flex items-center justify-center"
                  title={`Household Waste Score ${currentHousehold.wasteScore} (${currentHousehold.tier})`}
                >
                  <svg viewBox="0 0 96 92" className="w-full h-full" aria-hidden="true">
                    {/* Outer metallic ring */}
                    <circle
                      cx="48"
                      cy="43"
                      r="36"
                      fill="rgba(255,255,255,0.03)"
                      stroke={tierPalette.ring}
                      strokeWidth="2.8"
                    />
                    {/* Subtle inner laurel wreath accents */}
                    <path
                      d="M23 56 C17 47 17 34 25 25 M73 56 C79 47 79 34 71 25"
                      fill="none"
                      stroke={tierPalette.ring}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeDasharray="4 4"
                      opacity="0.85"
                    />
                    {/* Ribbon badge at bottom */}
                    <rect
                      x="20"
                      y="64"
                      width="56"
                      height="20"
                      rx="10"
                      fill={tierPalette.ribbonBg}
                    />
                  </svg>
                  <span
                    className="absolute top-[22px] text-[22px] font-black leading-none tracking-tight tabular-nums"
                    style={{ color: tierPalette.text }}
                  >
                    {currentHousehold.wasteScore}
                  </span>
                  <span
                    className="absolute bottom-[9px] text-[10.5px] font-extrabold tracking-wider uppercase leading-none"
                    style={{ color: tierPalette.ribbonText }}
                  >
                    {currentHousehold.tier}
                  </span>
                </div>

                {/* QR Rumah Button */}
                <button
                  type="button"
                  onClick={() => setShowQrHouseModal(true)}
                  className="w-full py-1.5 px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/25 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span>QR Rumah</span>
                </button>
              </div>
            </div>
          </section>

          {/* Primary Full-Width Emerald CTA: Sampah Siap Diambil */}
          <button
            type="button"
            onClick={openNewPickupModal}
            className="w-full rounded-[20px] bg-gradient-to-r from-[#029461] via-[#028a5b] to-[#027d52] hover:from-[#028056] hover:to-[#026c47] active:scale-[0.99] text-white px-5 py-4 shadow-[0_8px_20px_rgba(2,128,86,0.24)] flex items-center justify-between gap-4 transition cursor-pointer text-left"
          >
            <div className="flex items-center gap-4 min-w-0">
              <ShoppingBag className="w-7 h-7 text-white shrink-0 stroke-[1.9]" />
              <div className="w-px h-9 bg-white/25 shrink-0" />
              <div className="min-w-0">
                <div className="text-[18px] sm:text-[19px] font-extrabold text-white tracking-tight leading-tight">
                  Sampah Siap Diambil
                </div>
                <div className="text-[12.5px] sm:text-[13px] text-emerald-50/90 font-medium mt-0.5 truncate">
                  Laporkan sampah yang sudah terpilah
                </div>
              </div>
            </div>
            <ArrowRight className="w-6 h-6 text-white shrink-0" />
          </button>
        </div>

        {/* Right Column on Desktop (Status Penjemputan + Green Points & Saldo Bank Sampah) */}
        <div className="lg:col-span-6 space-y-4">
          {/* Status Penjemputan Card */}
          <section className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Truck className="w-5 h-5 text-[#028056] shrink-0" />
                <h2 className="text-[15.5px] font-extrabold text-slate-950 tracking-tight truncate">
                  Status Penjemputan
                </h2>
              </div>

              {pickupStatusMeta ? (
                <span className="bg-[#d7f7e6] text-[#047857] text-[12px] font-bold px-3 py-1 rounded-full shrink-0 whitespace-nowrap">
                  {pickupStatusMeta.label}
                </span>
              ) : (
                <span className="bg-slate-100 text-slate-600 text-[12px] font-bold px-3 py-1 rounded-full shrink-0 whitespace-nowrap">
                  Tidak ada antrean
                </span>
              )}
            </div>

            {activeRequest && activeWasteMeta && pickupStatusMeta ? (
              <>
                {/* Waste Summary & Notes Row */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#e6f9ef] text-[#047857] text-[12.5px] font-bold shrink-0 tabular-nums">
                    {activeWasteMeta.icon === 'leaf' && <Leaf className="w-3.5 h-3.5" />}
                    {activeWasteMeta.icon === 'recycle' && <Recycle className="w-3.5 h-3.5" />}
                    {activeWasteMeta.icon === 'trash' && <Trash2 className="w-3.5 h-3.5" />}
                    {activeWasteMeta.icon === 'alert' && <AlertTriangle className="w-3.5 h-3.5" />}
                    <span>
                      {activeWasteMeta.label} • {activeRequest.bagCount} kantong (~{activeRequest.estVolumeLiters} L)
                    </span>
                  </span>

                  {activeRequest.notes && (
                    <div className="flex items-center gap-1.5 text-[12px] text-slate-600 min-w-0 flex-1">
                      <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                      <span className="truncate">Catatan: {activeRequest.notes}</span>
                    </div>
                  )}
                </div>

                {/* Inline Edit / Cancel actions when request is still REPORTED or SCHEDULED */}
                {canEditOrCancelActive && (
                  <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={openEditPickupModal}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit Laporan</span>
                    </button>
                    {confirmCancelReq ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleCancelActiveRequest}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Ya, Batalkan
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelReq(false)}
                          className="px-2 py-1 bg-slate-100 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          Tidak
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelReq(true)}
                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Batalkan</span>
                      </button>
                    )}
                  </div>
                )}

                {/* 4-Step Horizontal Connected Stepper */}
                <div className="mt-5">
                  <div className="grid grid-cols-4 relative">
                    {steps.map((step, idx) => {
                      const isDone = step.key <= pickupStatusMeta.completedStep;
                      const isNextLineDone = step.key < pickupStatusMeta.completedStep;
                      return (
                        <div key={step.key} className="flex flex-col items-center relative">
                          {/* Connector line to the right */}
                          {idx < steps.length - 1 && (
                            <div
                              className={`absolute top-3 left-1/2 w-full h-[2.5px] z-0 ${
                                isNextLineDone ? 'bg-[#00B86B]' : 'bg-slate-200'
                              }`}
                            />
                          )}

                          {/* Step Circle */}
                          <div
                            className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center transition ${
                              isDone
                                ? 'bg-[#029461] text-white shadow-[0_2px_8px_rgba(2,148,97,0.3)]'
                                : 'bg-white border-2 border-slate-300'
                            }`}
                          >
                            {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>

                          {/* Step Label */}
                          <span
                            className={`mt-2 text-[11.5px] sm:text-[12px] text-center leading-tight ${
                              isDone ? 'font-bold text-slate-900' : 'font-medium text-slate-500'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="mt-3 bg-[#f4f7f9] rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-600 font-medium">
                  Belum ada laporan penjemputan aktif untuk {currentHousehold.headName}.
                </p>
                <button
                  type="button"
                  onClick={openNewPickupModal}
                  className="px-3 py-1.5 bg-[#028056] hover:bg-[#026946] text-white text-xs font-bold rounded-xl shrink-0 cursor-pointer"
                >
                  Laporkan
                </button>
              </div>
            )}
          </section>

          {/* Unified White Card: Green Points & Saldo Bank Sampah */}
          <section className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
            <div className="grid grid-cols-12 items-stretch">
              {/* Left: Green Points */}
              <div className="col-span-5 pr-3 border-r border-slate-200/80 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-[12.5px] sm:text-[13px] font-semibold text-slate-700">
                    <Leaf className="w-4 h-4 text-[#047857] shrink-0" />
                    <span className="truncate">Green Points</span>
                  </div>
                  <div className="mt-1.5 text-[19px] sm:text-[25px] font-extrabold text-slate-950 tracking-tight leading-tight tabular-nums">
                    {currentHousehold.greenPoints} poin
                  </div>
                </div>

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setShowPointHistoryModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#e6f9ef] hover:bg-[#d1f4e2] text-[#047857] text-[12px] font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    <span>Riwayat poin</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Right: Saldo Bank Sampah */}
              <div className="col-span-7 pl-3.5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-[12.5px] sm:text-[13px] font-semibold text-slate-700">
                    <Wallet className="w-4 h-4 text-[#047857] shrink-0" />
                    <span className="truncate">Saldo Bank Sampah</span>
                  </div>
                  <div className="mt-1.5 text-[19px] sm:text-[25px] font-extrabold text-slate-950 tracking-tight leading-tight tabular-nums">
                    Rp{currentHousehold.bankBalance.toLocaleString('id-ID')}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowWithdrawModal(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#d7f7e6] hover:bg-[#c0f0d8] text-[#047857] text-[12px] font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>Tarik tunai</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowBankHistoryModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-[#028056]/40 text-[#047857] text-[12px] font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Riwayat</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Reward Hijau Card */}
      <section className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <Gift className="w-5 h-5 text-[#028056] shrink-0" />
            <h2 className="text-[16px] font-extrabold text-slate-950 tracking-tight truncate">
              Reward Hijau
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="bg-[#eef2f5] text-slate-600 text-[11.5px] font-bold px-2.5 py-1 rounded-full tabular-nums">
              {catalog.length} produk
            </span>
            <button
              type="button"
              onClick={() => setShowAllRewards((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[13px] font-bold text-[#047857] hover:text-[#026946] transition cursor-pointer whitespace-nowrap"
            >
              <span>{showAllRewards ? 'Ringkas' : 'Lihat semua'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          className={
            showAllRewards
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'
              : 'flex lg:grid lg:grid-cols-3 gap-3 overflow-x-auto pb-1 snap-x'
          }
        >
          {(showAllRewards ? catalog : catalog).map((item) => {
            const canAfford = currentHousehold.greenPoints >= item.pointsRequired && item.stock > 0;
            const cleanName = showAllRewards
              ? item.name
              : item.name.replace(/\s*\([^)]*\)/g, '').replace(/\s+(Merah Unggul|Organik)$/i, '').trim();

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border border-slate-200/85 p-2.5 flex items-center gap-3 hover:border-emerald-300 transition ${
                  showAllRewards ? '' : 'min-w-[210px] sm:min-w-[260px] lg:min-w-0 snap-start'
                }`}
              >
                <RewardThumbnail src={item.imageUrl} alt={item.name} />

                <div className="flex-1 min-w-0 flex flex-col justify-between self-stretch py-0.5">
                  <div>
                    <h3 className="text-[13.5px] font-extrabold text-slate-950 leading-snug line-clamp-1">
                      {cleanName}
                    </h3>
                    <div className="text-[13px] font-extrabold text-[#047857] tabular-nums mt-0.5">
                      {item.pointsRequired} poin
                    </div>
                    {showAllRewards && (
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-1 leading-snug">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => handleRedeemItem(item.id, item.name)}
                    className={`mt-2 w-full py-1.5 px-3 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 transition ${
                      canAfford
                        ? 'bg-[#028056] hover:bg-[#026946] text-white cursor-pointer shadow-xs'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>{canAfford ? 'Tukar' : item.stock <= 0 ? 'Habis' : 'Poin kurang'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom 2-Column Quick Action Row: Jadwal Jemput & Laporkan Kendala */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setShowScheduleModal(true)}
          className="bg-white hover:bg-slate-50 active:scale-[0.99] rounded-2xl border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] px-3.5 sm:px-4 py-3.5 flex items-center justify-between gap-2 text-left transition cursor-pointer min-h-[56px] sm:min-h-[68px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Calendar className="w-6 h-6 text-[#028056] shrink-0 stroke-[1.9]" />
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-extrabold text-slate-950 leading-tight truncate">
                Jadwal Jemput
              </div>
              <div className="text-[12px] text-slate-500 font-medium mt-0.5 truncate">
                {currentHousehold.rt} / {currentHousehold.rw}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setShowComplaintModal(true)}
          className="bg-white hover:bg-rose-50/60 active:scale-[0.99] rounded-2xl border-2 border-[#ef4444]/85 shadow-[0_1px_4px_rgba(220,38,38,0.06)] px-3.5 sm:px-4 py-3.5 flex items-center justify-between gap-2 text-left transition cursor-pointer min-h-[56px] sm:min-h-[68px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertTriangle className="w-6 h-6 text-[#dc2626] shrink-0 stroke-[2]" />
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-extrabold text-[#dc2626] leading-tight truncate">
                Laporkan Kendala
              </div>
              <div className="text-[12px] text-slate-600 font-medium mt-0.5 truncate">
                Buat pengaduan
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#dc2626] shrink-0" />
        </button>
      </div>

      {/* Modal QR Rumah */}
      {showQrHouseModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl animate-fadeIn text-center">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-950">
                <QrCode className="w-4 h-4 text-[#028056]" />
                <span>QR Identitas Rumah</span>
              </div>
              <button
                type="button"
                onClick={() => setShowQrHouseModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup QR Rumah"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-5 flex flex-col items-center">
              <div className="p-4 rounded-2xl bg-[#f4f7f9] border border-slate-200 inline-flex items-center justify-center">
                <QrCode className="w-36 h-36 text-[#023529] stroke-[1.6]" />
              </div>
              <div className="mt-3 text-base font-extrabold text-slate-950">
                {currentHousehold.headName}
              </div>
              <div className="text-xs font-mono font-bold text-[#047857] mt-0.5">
                {currentHousehold.code}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {currentHousehold.address}
              </div>
              <p className="mt-3 text-[11px] text-slate-500 bg-[#e6f9ef] text-[#047857] px-3 py-2 rounded-xl font-medium">
                Tunjukkan atau tempel QR ini di pagar rumah untuk validasi penjemputan oleh petugas.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowQrHouseModal(false)}
              className="w-full py-2.5 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-xl text-xs cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      )}

      {/* Modal Jadwal Jemput Rutin */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#028056]" />
                <div>
                  <h3 className="font-extrabold text-slate-950 text-base">Jadwal Pengambilan Rutin</h3>
                  <p className="text-[11px] text-slate-500">
                    Wilayah {currentHousehold.rt} / {currentHousehold.rw} • {currentHousehold.village}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup jadwal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="bg-[#e6f9ef] border border-emerald-200/80 p-3.5 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[#047857] font-extrabold block text-sm">1. Sampah Organik</span>
                  <span className="text-slate-600 mt-0.5 block">Setiap Hari (Senin – Minggu)</span>
                </div>
                <strong className="text-[#023529] font-mono text-xs bg-white px-2.5 py-1 rounded-lg border border-emerald-200">
                  06:00 – 10:00
                </strong>
              </div>

              <div className="bg-sky-50 border border-sky-200/80 p-3.5 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-sky-800 font-extrabold block text-sm">
                    2. Anorganik (Bank Sampah)
                  </span>
                  <span className="text-slate-600 mt-0.5 block">1x Seminggu (Setiap Sabtu)</span>
                </div>
                <strong className="text-sky-900 font-mono text-xs bg-white px-2.5 py-1 rounded-lg border border-sky-200">
                  08:00 – 12:00
                </strong>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-slate-800 font-extrabold block text-sm">3. Residu Padat</span>
                  <span className="text-slate-600 mt-0.5 block">Selasa &amp; Jumat</span>
                </div>
                <strong className="text-slate-800 font-mono text-xs bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                  13:00 – 16:00
                </strong>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="px-5 py-2.5 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Portal Warga */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#028056]" />
                <span>Pengaturan Layanan Warga</span>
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

            <div className="mt-4 bg-[#f4f7f9] rounded-2xl p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Kode Rumah</span>
                <span className="font-bold font-mono text-slate-900">{currentHousehold.code}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Paket Langganan</span>
                <span className="font-bold text-[#047857]">{currentHousehold.subscriptionPlan}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Iuran Bulanan</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  Rp {monthlyFee.toLocaleString('id-ID')} / bln
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-bold text-slate-900">Pengingat Jadwal Jemput</div>
                  <div className="text-[11px] text-slate-500">
                    Notifikasi 30 menit sebelum jadwal organik pagi
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={waReminderEnabled}
                  onChange={(e) => setWaReminderEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#028056] cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-bold text-slate-900">Info Reward Hijau Terbaru</div>
                  <div className="text-[11px] text-slate-500">
                    Tampilkan info saat Green Points cukup untuk ditukar
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoRedeemAlert}
                  onChange={(e) => setAutoRedeemAlert(e.target.checked)}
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

      {/* Modal Request / Edit "Sampah Siap Diambil" */}
      {showPickupModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-[#028056]" />
                <h3 className="font-extrabold text-slate-950 text-base">
                  {editingRequestId ? 'Edit Permintaan Penjemputan' : 'Ajukan Sampah Siap Diambil'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPickupModal(false);
                  setEditingRequestId(null);
                }}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup modal penjemputan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRequestSubmit} className="space-y-4 mt-4 text-xs">
              <div className="bg-[#f4f7f9] p-3 rounded-2xl border border-slate-200/70">
                <span className="text-[10px] text-slate-500 block font-bold uppercase tracking-wider">
                  Lokasi Pengambilan
                </span>
                <span className="font-extrabold text-slate-900 block mt-0.5">
                  {currentHousehold.headName} • {currentHousehold.code}
                </span>
                <span className="text-slate-600 block mt-0.5">{currentHousehold.address}</span>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1.5">Pilih Kategori Sampah:</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('ORGANIC')}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                      selectedWasteType === 'ORGANIC'
                        ? 'bg-[#e6f9ef] border-[#028056]'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-extrabold text-[#047857]">Organik</div>
                    <div className="text-[10.5px] text-slate-500">Sisa makanan, sayur, kulit buah (+Green Point)</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('RECYCLABLE')}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                      selectedWasteType === 'RECYCLABLE'
                        ? 'bg-sky-50 border-sky-600'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-extrabold text-sky-800">Anorganik Bernilai</div>
                    <div className="text-[10.5px] text-slate-500">Botol PET, kardus, kaleng (Bank Sampah)</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('RESIDUE')}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                      selectedWasteType === 'RESIDUE'
                        ? 'bg-slate-100 border-slate-600'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-extrabold text-slate-800">Residu Padat</div>
                    <div className="text-[10.5px] text-slate-500">Popok, sachet multilayer, tisu kotor</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('B3_SPECIAL')}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition ${
                      selectedWasteType === 'B3_SPECIAL'
                        ? 'bg-rose-50 border-rose-500'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-extrabold text-rose-700">Limbah Khusus / B3</div>
                    <div className="text-[10.5px] text-slate-500">Baterai, lampu neon, elektronik</div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jumlah Kantong / Wadah:</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={bagCount}
                    onChange={(e) => setBagCount(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-bold focus:outline-none focus:border-[#028056]"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Estimasi Volume (Liter):</label>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={estVolume}
                    onChange={(e) => setEstVolume(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-bold focus:outline-none focus:border-[#028056]"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Catatan Tambahan untuk Petugas:</label>
                <textarea
                  rows={2}
                  value={pickupNotes}
                  onChange={(e) => setPickupNotes(e.target.value)}
                  placeholder="Contoh: Diletakkan di depan pagar warna putih..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs focus:outline-none focus:border-[#028056]"
                />
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowPickupModal(false);
                    setEditingRequestId(null);
                  }}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                >
                  {editingRequestId ? 'Simpan Perubahan' : 'Kirim Permintaan Penjemputan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Riwayat Green Points */}
      {showPointHistoryModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[85vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Leaf className="w-5 h-5 text-[#028056]" />
                <div>
                  <h3 className="font-extrabold text-slate-950 text-base">Riwayat Green Points</h3>
                  <p className="text-[11px] text-slate-500">
                    {currentHousehold.headName} • Saldo: {currentHousehold.greenPoints} Poin
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPointHistoryModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup riwayat poin"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              {hhPointTxs.length > 0 ? (
                hhPointTxs.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-3 rounded-2xl bg-[#f4f7f9] border border-slate-200/70 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{tx.reason}</div>
                      <div className="text-[10.5px] text-slate-400 font-mono mt-0.5">
                        {new Date(tx.timestamp).toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-black text-sm tabular-nums ${
                          tx.pointsChange >= 0 ? 'text-[#047857]' : 'text-rose-600'
                        }`}
                      >
                        {tx.pointsChange >= 0 ? `+${tx.pointsChange}` : tx.pointsChange} Poin
                      </span>
                      <div className="text-[10px] text-slate-500 tabular-nums">Saldo: {tx.balanceAfter}</div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-400">
                  Belum ada mutasi poin di sesi ini. Poin akan otomatis tercatat saat penjemputan organik diselesaikan atau reward ditukar.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Riwayat Setoran & Mutasi Bank Sampah */}
      {showBankHistoryModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[85vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#028056]" />
                <div>
                  <h3 className="font-extrabold text-slate-950 text-base">Riwayat Buku Tabungan Bank Sampah</h3>
                  <p className="text-[11px] text-slate-500">
                    {currentHousehold.headName} ({currentHousehold.code}) • Rp{' '}
                    {currentHousehold.bankBalance.toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBankHistoryModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup riwayat bank sampah"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              {hhBankTxs.length > 0 ? (
                hhBankTxs.map((tx) => (
                  <div
                    key={tx.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                      tx.voided
                        ? 'bg-slate-100 border-slate-200 opacity-60 line-through'
                        : 'bg-[#f4f7f9] border-slate-200/70'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>{tx.materialName}</span>
                        {tx.voided && (
                          <span className="text-[9px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-bold no-underline">
                            VOID
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">
                        {tx.type === 'DEPOSIT'
                          ? `Netto ${tx.netWeightKg} kg • Petugas: ${tx.operatorName}`
                          : `Petugas: ${tx.operatorName}`}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {new Date(tx.timestamp).toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-black text-sm tabular-nums ${
                          tx.type === 'DEPOSIT' ? 'text-[#047857]' : 'text-rose-600'
                        }`}
                      >
                        {tx.type === 'DEPOSIT' ? '+' : '-'}Rp {Math.abs(tx.amountRp).toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-400">
                  Belum ada riwayat setoran atau penarikan di sesi ini. Lakukan setoran di loket Bank Sampah atau penarikan tunai.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tarik Saldo Tunai */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-950 text-base flex items-center gap-2">
                <Banknote className="w-5 h-5 text-[#028056]" />
                <span>Tarik Tunai Saldo</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup tarik tunai"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Saldo saat ini:{' '}
              <strong className="text-slate-900 tabular-nums">
                Rp {currentHousehold.bankBalance.toLocaleString('id-ID')}
              </strong>
            </p>

            <form onSubmit={handleWithdrawSubmit} className="space-y-4 mt-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Jumlah Penarikan (Rp):</label>
                <input
                  type="number"
                  step={5000}
                  min={10000}
                  max={currentHousehold.bankBalance}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-sm font-extrabold text-slate-900 focus:outline-none focus:border-[#028056] tabular-nums"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWithdrawModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
                >
                  Konfirmasi Tarik
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Keluhan / Pengaduan */}
      {showComplaintModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-rose-700 text-base flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                  <span>Laporkan Pengaduan Layanan</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tiket keluhan diteruskan langsung ke Koordinator Lapangan TPS 3R.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowComplaintModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
                aria-label="Tutup pengaduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleComplaintSubmit} className="space-y-3.5 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori Masalah:</label>
                <select
                  value={complaintCat}
                  onChange={(e) => setComplaintCat(e.target.value as ComplaintTicket['category'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-medium text-slate-900 focus:outline-none focus:border-rose-500"
                >
                  <option value="MISSED_PICKUP">Sampah Terlewat / Belum Diambil</option>
                  <option value="LATE_PICKUP">Penjemputan Terlambat Dari Jadwal</option>
                  <option value="SPILLAGE">Sampah Tercecer / Lindi Tumpah</option>
                  <option value="STAFF_CONDUCT">Pelayanan Petugas</option>
                  <option value="ODOR">Bau dari TPS / Kendaraan</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Uraian Masalah:</label>
                <textarea
                  required
                  rows={3}
                  value={complaintDesc}
                  onChange={(e) => setComplaintDesc(e.target.value)}
                  placeholder="Jelaskan detail kondisi sampah yang belum diambil..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowComplaintModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
                >
                  Kirim Pengaduan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
