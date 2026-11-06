/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ComplaintTicket, WasteType } from '../types';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  Calendar,
  Check,
  CheckCircle,
  ChevronRight,
  Clock,
  CreditCard,
  Gift,
  HelpCircle,
  Leaf,
  MapPin,
  Package,
  Plus,
  QrCode,
  Send,
  Sparkles,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from 'lucide-react';

export const CitizenPortalView: React.FC = () => {
  const {
    currentUser,
    households,
    requests,
    catalog,
    requestPickup,
    withdrawBankBalance,
    redeemReward,
    fileComplaint,
    bankTransactions,
    pointTransactions,
  } = useApp();

  // State for selected household (can be switched by supervisor roles)
  const isSupervisor = ['SUPER_ADMIN', 'TPS_MANAGER', 'FIELD_COORDINATOR', 'VILLAGE_ADMIN', 'TREASURER', 'COLLECTOR', 'TPS_OPERATOR', 'WASTE_BANK_OPERATOR'].includes(currentUser.role);
  const isBusiness = currentUser.role === 'BUSINESS_PARTNER';

  const defaultHhId = currentUser.householdId || (isBusiness ? (households.find(h => h.type === 'BUSINESS')?.id || households[0].id) : households[0].id);
  const [selectedHhId, setSelectedHhId] = useState<string>(defaultHhId);

  // Sync selected household if currentUser changes
  React.useEffect(() => {
    if (currentUser.householdId) {
      setSelectedHhId(currentUser.householdId);
    } else if (currentUser.role === 'BUSINESS_PARTNER') {
      const comm = households.find(h => h.type === 'BUSINESS');
      if (comm) setSelectedHhId(comm.id);
    }
  }, [currentUser]);

  const currentHousehold = households.find((h) => h.id === selectedHhId) || households[0];

  const activeRequest = requests.find(
    (r) =>
      r.householdId === currentHousehold.id &&
      (r.status === 'REPORTED' ||
        r.status === 'SCHEDULED' ||
        r.status === 'ASSIGNED' ||
        r.status === 'ON_ROUTE' ||
        r.status === 'ARRIVED')
  );

  // Modal states
  const [showPickupModal, setShowPickupModal] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showComplaintModal, setShowComplaintModal] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // Form states
  const [selectedWasteType, setSelectedWasteType] = useState<WasteType>('ORGANIC');
  const [bagCount, setBagCount] = useState<number>(2);
  const [estVolume, setEstVolume] = useState<number>(15);
  const [pickupNotes, setPickupNotes] = useState('');

  const [withdrawAmount, setWithdrawAmount] = useState<number>(50000);
  const [complaintDesc, setComplaintDesc] = useState('');
  const [complaintCat, setComplaintCat] = useState<ComplaintTicket['category']>('MISSED_PICKUP');

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    requestPickup({
      householdId: currentHousehold.id,
      wasteType: selectedWasteType,
      bagCount,
      estVolumeLiters: estVolume,
      notes: pickupNotes,
    });
    setShowPickupModal(false);
    setFeedbackNotice('Penjemputan berhasil dilaporkan! Petugas sedang dijadwalkan.');
    setTimeout(() => setFeedbackNotice(null), 5000);
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const success = withdrawBankBalance(currentHousehold.id, withdrawAmount);
    if (success) {
      setFeedbackNotice(`Pencairan dana Rp ${withdrawAmount.toLocaleString('id-ID')} berhasil diproses.`);
      setShowWithdrawModal(false);
    } else {
      alert('Saldo tidak mencukupi.');
    }
    setTimeout(() => setFeedbackNotice(null), 5000);
  };

  const handleRedeemItem = (rewardId: string, itemName: string) => {
    const success = redeemReward(currentHousehold.id, rewardId);
    if (success) {
      setFeedbackNotice(`Berhasil menukarkan reward ${itemName}! Silakan ambil di TPS 3R.`);
    } else {
      alert('Poin Anda belum mencukupi untuk reward ini.');
    }
    setTimeout(() => setFeedbackNotice(null), 5000);
  };

  const handleComplaintSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fileComplaint({
      householdId: currentHousehold.id,
      category: complaintCat,
      description: complaintDesc,
    });
    setShowComplaintModal(false);
    setFeedbackNotice('Laporan keluhan Anda sudah masuk ke sistem dan mendapatkan nomor tiket.');
    setTimeout(() => setFeedbackNotice(null), 5000);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Toast Feedback */}
      {feedbackNotice && (
        <div className="bg-emerald-600 text-white p-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-md animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-200" />
            <span>{feedbackNotice}</span>
          </div>
          <button onClick={() => setFeedbackNotice(null)} className="text-xs bg-emerald-700 px-2 py-0.5 rounded cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Role Identity & Supervisor Switcher */}
      {isSupervisor ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-bold text-xs shrink-0">
              SPV
            </div>
            <div>
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <span>Mode Pengurus / Pelayanan di Loket TPS ({currentUser.roleLabel})</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Anda dapat memilih rumah tangga warga untuk memeriksa saldo, iuran, atau mendaftarkan request jemput atas nama warga.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label className="text-xs text-slate-300 font-medium whitespace-nowrap">Pilih Warga:</label>
            <select
              value={selectedHhId}
              onChange={(e) => setSelectedHhId(e.target.value)}
              className="bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer max-w-[200px] truncate"
            >
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.headName} ({h.code} - {h.rt}/{h.rw})
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div className={`rounded-2xl p-3 sm:p-3.5 flex items-center justify-between border text-xs ${
          isBusiness
            ? 'bg-amber-950/40 border-amber-700/50 text-amber-200'
            : 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
        }`}>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-semibold">
              {isBusiness
                ? `Akun Mitra Komersial / Bisnis: ${currentHousehold.headName}`
                : `Akun Warga Terverifikasi: ${currentUser.name} (${currentHousehold.code})`}
            </span>
          </div>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white/10">
            {isBusiness ? 'Tarif Komersial B2B' : 'Warga Berlangganan'}
          </span>
        </div>
      )}

      {/* Household Profile Card */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white rounded-3xl p-5 sm:p-7 shadow-xl border border-slate-700 relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-emerald-500/20 text-emerald-300 font-mono text-xs font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                {currentHousehold.code}
              </span>
              <span className="text-xs text-slate-300">
                {currentHousehold.rt} / {currentHousehold.rw}, {currentHousehold.village}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
              {currentHousehold.headName}
            </h1>
            <p className="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              {currentHousehold.address}
            </p>
          </div>

          {/* Waste Score Badge */}
          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3 border border-white/15 flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center justify-center font-black text-lg">
              {currentHousehold.wasteScore}
            </div>
            <div>
              <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">
                Household Waste Score
              </div>
              <div className="text-sm font-bold text-amber-300">
                Tingkat: {currentHousehold.tier}
              </div>
              <div className="text-[10px] text-slate-300">Kepatuhan Pemilahan 94%</div>
            </div>
          </div>
        </div>

        {/* QR Code Chip & Info */}
        <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-emerald-400" />
            <span>QR Household terpasang di pagar rumah untuk validasi collector.</span>
          </div>
          <span className="text-emerald-300 font-medium">Layanan Aktif: Berlangganan Warga</span>
        </div>
      </div>

      {/* PRIMARY CTA: "SAMPAH SIAP DIAMBIL" (Pasal 5) */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border-2 border-emerald-500 shadow-xl shadow-emerald-500/10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            <span>Permintaan Penjemputan Cepat</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Sudah Memilah Sampah Hari Ini?
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-xl">
            Klik tombol penjemputan saat sampah organik atau anorganik Anda telah terpilah rapi di wadah depan rumah. Petugas akan diarahkan ke rute rumah Anda.
          </p>
        </div>

        <button
          onClick={() => setShowPickupModal(true)}
          className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold rounded-2xl text-base shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-3 transition-all transform hover:-translate-y-0.5 cursor-pointer shrink-0"
        >
          <Package className="w-5 h-5 text-emerald-200" />
          <span>Sampah Siap Diambil</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      {/* Real-time Pickup Tracker (If active request exists) */}
      {activeRequest && (
        <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-slate-800">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Status Penjemputan Real-Time
              </span>
            </div>
            <span className="text-xs bg-emerald-500/20 text-emerald-300 px-2.5 py-0.5 rounded-full font-bold border border-emerald-500/30">
              {activeRequest.wasteType} • {activeRequest.bagCount} Kantong
            </span>
          </div>

          {/* Stepper */}
          <div className="grid grid-cols-4 gap-2 mt-5 text-center">
            {/* Step 1: Dilaporkan */}
            <div className="flex flex-col items-center">
              <div className="w-8 h-8 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center font-bold text-xs shadow-lg shadow-emerald-500/30">
                <Check className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-white mt-1.5">Dilaporkan</span>
              <span className="text-[10px] text-slate-400">
                {new Date(activeRequest.reportedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            {/* Step 2: Dijadwalkan / Assigned */}
            <div className="flex flex-col items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
                  activeRequest.status === 'ASSIGNED' || activeRequest.status === 'ON_ROUTE' || activeRequest.status === 'ARRIVED'
                    ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                2
              </div>
              <span className="text-xs font-bold text-white mt-1.5">Petugas Ditugaskan</span>
              <span className="text-[10px] text-slate-400">Budi Santoso (Viar 01)</span>
            </div>

            {/* Step 3: Dalam Perjalanan */}
            <div className="flex flex-col items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${
                  activeRequest.status === 'ON_ROUTE' || activeRequest.status === 'ARRIVED'
                    ? 'bg-emerald-500 text-slate-950 animate-pulse'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                3
              </div>
              <span className="text-xs font-bold text-white mt-1.5">Dalam Perjalanan</span>
              <span className="text-[10px] text-slate-400">Sedang menuju RT 05</span>
            </div>

            {/* Step 4: Selesai */}
            <div className="flex flex-col items-center">
              <div className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center font-bold text-xs">
                4
              </div>
              <span className="text-xs font-bold text-slate-400 mt-1.5">Selesai Diambil</span>
              <span className="text-[10px] text-slate-500">Kredit Green Point</span>
            </div>
          </div>
        </div>
      )}

      {/* Two Financial & Incentive Cards: Green Point vs Saldo Bank Sampah */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: Green Point Loyalty */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Leaf className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Green Points Organik</h3>
                <span className="text-[11px] text-slate-500">Reward pemilahan ramah lingkungan</span>
              </div>
            </div>
            <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
              Level {currentHousehold.tier}
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-emerald-600">
              {currentHousehold.greenPoints}
            </span>
            <span className="text-xs font-medium text-slate-500">Poin Aktif</span>
          </div>

          <p className="text-xs text-slate-600 mt-2">
            Dapatkan poin dari setiap pemilahan sampah organik murni. Poin dapat ditukar dengan bibit tanaman dan pupuk kompos gratis.
          </p>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Konsistensi Pemilahan: <strong>Tinggi</strong></span>
            <span className="text-emerald-700 font-semibold cursor-pointer hover:underline">
              Lihat Riwayat Poin
            </span>
          </div>
        </div>

        {/* Card 2: Saldo Bank Sampah Rupiah */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Buku Tabungan Bank Sampah</h3>
                <span className="text-[11px] text-slate-500">Nilai rupiah anorganik terpilah</span>
              </div>
            </div>
            <button
              onClick={() => setShowWithdrawModal(true)}
              className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-lg cursor-pointer transition shadow-sm"
            >
              Tarik Tunai
            </button>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              Rp {currentHousehold.bankBalance.toLocaleString('id-ID')}
            </span>
            <span className="text-xs font-medium text-slate-500">Saldo Tersedia</span>
          </div>

          <p className="text-xs text-slate-600 mt-2">
            Hasil penimbangan anorganik (botol plastik PET, kardus, kaleng, botol kaca) otomatis langsung dikreditkan ke saldo rekening Anda.
          </p>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">Rekening: <strong>{currentHousehold.code}</strong></span>
            <span className="text-blue-700 font-semibold cursor-pointer hover:underline">
              Riwayat Setoran
            </span>
          </div>
        </div>
      </div>

      {/* Reward Catalog Section (Pasal 16) */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Gift className="w-4 h-4 text-emerald-600" />
              <span>Katalog Penukaran Reward Hijau</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tukarkan Green Point Anda dengan tanaman bibit sayuran atau pupuk kompos hasil olahan TPS 3R.
            </p>
          </div>
          <span className="text-xs text-emerald-700 font-semibold">
            Poin Anda: {currentHousehold.greenPoints} Poin
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {catalog.map((item) => {
            const canAfford = currentHousehold.greenPoints >= item.pointsRequired;
            return (
              <div
                key={item.id}
                className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-col justify-between hover:shadow-md transition"
              >
                <div>
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-32 object-cover rounded-xl mb-3"
                  />
                  <h4 className="font-bold text-sm text-slate-900 line-clamp-1">{item.name}</h4>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{item.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-extrabold text-emerald-600 block">
                      {item.pointsRequired} Poin
                    </span>
                    <span className="text-[10px] text-slate-400">Stok: {item.stock}</span>
                  </div>
                  <button
                    disabled={!canAfford}
                    onClick={() => handleRedeemItem(item.id, item.name)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                      canAfford
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    Tukarkan
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Jadwal Wilayah & Tombol Pengaduan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Jadwal Pengambilan */}
        <div className="md:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-3">
            <Calendar className="w-4 h-4 text-emerald-600" />
            <span>Jadwal Pengambilan Rutin Wilayah RT 05 / RW 02</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
              <span className="text-emerald-800 font-bold block">1. Organik</span>
              <span className="text-[11px] text-emerald-600 mt-1 block">Setiap Hari</span>
              <strong className="text-slate-800 block mt-1 font-mono">06:00 - 10:00 WIB</strong>
            </div>

            <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl">
              <span className="text-blue-800 font-bold block">2. Anorganik (Bank Sampah)</span>
              <span className="text-[11px] text-blue-600 mt-1 block">1x Seminggu (Sabtu)</span>
              <strong className="text-slate-800 block mt-1 font-mono">08:00 - 12:00 WIB</strong>
            </div>

            <div className="bg-slate-100 border border-slate-200 p-3 rounded-xl">
              <span className="text-slate-800 font-bold block">3. Residu Padat</span>
              <span className="text-[11px] text-slate-600 mt-1 block">Selasa & Jumat</span>
              <strong className="text-slate-800 block mt-1 font-mono">13:00 - 16:00 WIB</strong>
            </div>
          </div>
        </div>

        {/* Complaint Button */}
        <div className="bg-slate-50 rounded-3xl p-6 border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center mb-2">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h4 className="font-bold text-slate-900 text-sm">Ada Kendala Layanan?</h4>
            <p className="text-xs text-slate-500 mt-1">
              Sampah belum diambil atau ada ceceran di lingkungan? Laporkan langsung tanpa perlu chat WhatsApp ketua.
            </p>
          </div>
          <button
            onClick={() => setShowComplaintModal(true)}
            className="mt-4 w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm transition cursor-pointer"
          >
            Laporkan Belum Diambil / Keluhan
          </button>
        </div>
      </div>

      {/* Modal Request "Sampah Siap Diambil" */}
      {showPickupModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-emerald-600" />
                <h3 className="font-extrabold text-slate-900 text-base">Ajukan Sampah Siap Diambil</h3>
              </div>
              <button
                onClick={() => setShowPickupModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRequestSubmit} className="space-y-4 mt-4 text-xs">
              {/* Auto Address (No manual typing needed - Pasal 5) */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                  Lokasi Pengambilan (Otomatis dari Akun):
                </span>
                <span className="font-bold text-slate-900 block mt-0.5">
                  {currentHousehold.headName} • {currentHousehold.code}
                </span>
                <span className="text-slate-600 block mt-0.5">{currentHousehold.address}</span>
              </div>

              {/* Waste Type Options */}
              <div>
                <label className="font-bold text-slate-700 block mb-1.5">Pilih Kategori Sampah:</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('ORGANIC')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                      selectedWasteType === 'ORGANIC'
                        ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="font-bold text-emerald-800">Organik</div>
                    <div className="text-[10px] text-slate-500">Sisa makanan, sayur, kulit buah (+Green Point)</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('RECYCLABLE')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                      selectedWasteType === 'RECYCLABLE'
                        ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-500'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="font-bold text-blue-800">Anorganik Bernilai</div>
                    <div className="text-[10px] text-slate-500">Botol PET, kardus, kaleng (Masuk Bank Sampah)</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('RESIDUE')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                      selectedWasteType === 'RESIDUE'
                        ? 'bg-slate-100 border-slate-500 ring-2 ring-slate-500'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="font-bold text-slate-800">Residu Padat</div>
                    <div className="text-[10px] text-slate-500">Popok, sachet multilayer, tisu kotor</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedWasteType('B3_SPECIAL')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                      selectedWasteType === 'B3_SPECIAL'
                        ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="font-bold text-rose-800">Limbah Khusus / B3</div>
                    <div className="text-[10px] text-slate-500">Baterai, lampu neon, elektronik</div>
                  </button>
                </div>
              </div>

              {/* Volume & Bags */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jumlah Kantong / Wadah:</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={bagCount}
                    onChange={(e) => setBagCount(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Catatan Tambahan untuk Petugas:</label>
                <textarea
                  rows={2}
                  value={pickupNotes}
                  onChange={(e) => setPickupNotes(e.target.value)}
                  placeholder="Contoh: Diletakkan di depan pagar warna putih..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPickupModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md cursor-pointer"
                >
                  Kirim Permintaan Penjemputan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tarik Saldo Tunai */}
      {showWithdrawModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Wallet className="w-5 h-5 text-blue-600" />
              <span>Tarik Tunai Saldo Bank Sampah</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Saldo saat ini: <strong>Rp {currentHousehold.bankBalance.toLocaleString('id-ID')}</strong>
            </p>

            <form onSubmit={handleWithdrawSubmit} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Jumlah Penarikan (Rp):</label>
                <input
                  type="number"
                  step={5000}
                  min={10000}
                  max={currentHousehold.bankBalance}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWithdrawModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md"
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
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <span>Laporkan Pengaduan Layanan</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Tiket keluhan akan diteruskan langsung ke Koordinator Lapangan TPS 3R.
            </p>

            <form onSubmit={handleComplaintSubmit} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori Masalah:</label>
                <select
                  value={complaintCat}
                  onChange={(e) => setComplaintCat(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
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
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowComplaintModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md"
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
