/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ContaminationType, FailedReason, RouteStop, SortingRating } from '../types';
import { CollectorRouteMap } from './CollectorRouteMap';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle,
  ChevronRight,
  Compass,
  CornerDownRight,
  MapPin,
  Navigation,
  QrCode,
  Smartphone,
  Sparkles,
  Truck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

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

  const [isPhoneFrame, setIsPhoneFrame] = useState(true);
  const [activeStopIndex, setActiveStopIndex] = useState(1); // Default pointing to Stop 2 (Ibu Dewi Sartika / req_001)

  // Modals
  const [showQrModal, setShowQrModal] = useState(false);
  const [showQualityModal, setShowQualityModal] = useState(false);
  const [showFailedModal, setShowFailedModal] = useState(false);

  // Form states inside modals
  const [selectedRating, setSelectedRating] = useState<SortingRating>('EXCELLENT');
  const [selectedContaminations, setSelectedContaminations] = useState<ContaminationType[]>([]);
  const [qualityNotes, setQualityNotes] = useState('');

  const [failedReason, setFailedReason] = useState<FailedReason>('NOT_PUT_OUT');
  const [failedNotes, setFailedNotes] = useState('');
  const [qrScannedSuccess, setQrScannedSuccess] = useState(false);
  const [showRouteMap, setShowRouteMap] = useState(true);

  const currentStop = route.stops[activeStopIndex] || route.stops[0];
  const activeReq = requests.find((r) => r.id === currentStop?.pickupRequestId);

  const vehicle = vehicles.find((v) => v.id === route.vehicleId) || vehicles[0];

  const handleStartTrip = () => {
    startRoute(route.id);
  };

  const handleArrive = () => {
    if (currentStop) {
      arriveAtStop(currentStop.id);
    }
  };

  const handleSimulateScanQr = () => {
    setQrScannedSuccess(true);
    setTimeout(() => {
      setShowQrModal(false);
      setShowQualityModal(true);
      setQrScannedSuccess(false);
    }, 1200);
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
    // Auto advance to next stop if available
    if (activeStopIndex < route.stops.length - 1) {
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
    if (activeStopIndex < route.stops.length - 1) {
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

  const content = (
    <div className="bg-slate-900 text-white min-h-[700px] flex flex-col font-sans select-none">
      {/* Phone Header / Status Bar */}
      <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
          <span className="text-xs font-semibold tracking-wide">COLLECTOR APP v2.4</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          <span>Online (Sync: OK)</span>
        </div>
      </div>

      {/* Driver Identity & Role Info */}
      <div className={`px-4 py-2 border-b flex items-center justify-between text-xs ${
        currentUser.role === 'COLLECTOR'
          ? 'bg-orange-950/40 border-orange-900/50 text-orange-200'
          : 'bg-slate-900 border-slate-800 text-slate-300'
      }`}>
        <div className="flex items-center gap-2">
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-5 h-5 rounded-full object-cover border border-emerald-400"
          />
          <span className="font-semibold text-white">
            {currentUser.role === 'COLLECTOR' ? currentUser.name : `${currentUser.name} (${currentUser.roleLabel})`}
          </span>
        </div>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
          currentUser.role === 'COLLECTOR'
            ? 'bg-orange-500 text-slate-950'
            : 'bg-slate-800 text-slate-400 border border-slate-700'
        }`}>
          {currentUser.role === 'COLLECTOR' ? 'Petugas Bertugas' : 'Mode Supervisi'}
        </span>
      </div>

      {/* Route & Progress Card */}
      <div className="p-4 bg-gradient-to-b from-slate-950 to-slate-900 border-b border-slate-800">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/30">
              Tugas Hari Ini
            </span>
            <h2 className="text-base font-bold text-white mt-1 leading-snug">{route.name}</h2>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
              <span>{route.zone}</span>
              <span>•</span>
              <span>Armada: {route.vehiclePlate}</span>
              <span>•</span>
              <span>{route.estDistanceKm} km</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-400">Progress Stop</div>
            <div className="text-lg font-extrabold text-emerald-400">
              {route.completedStops} / {route.stops.length}
            </div>
          </div>
        </div>

        {/* Capacity Bar */}
        <div className="mt-3 bg-slate-800 rounded-lg p-2.5 border border-slate-700/60">
          <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
            <span className="flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-amber-400" />
              <span>Muatan Bak Kendaraan:</span>
            </span>
            <strong>
              {vehicle.currentLoadKg} / {vehicle.capacityKg} kg ({Math.round((vehicle.currentLoadKg / vehicle.capacityKg) * 100)}%)
            </strong>
          </div>
          <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-500 to-amber-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, (vehicle.currentLoadKg / vehicle.capacityKg) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Focus: Current Active Stop Details */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">
              Stop #{currentStop?.sequence} dari {route.stops.length}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                currentStop?.status === 'COMPLETED'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : currentStop?.status === 'ARRIVED'
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                  : currentStop?.status === 'FAILED'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              }`}
            >
              {currentStop?.status}
            </span>
          </div>

          {/* Current House Big Card */}
          <div className="bg-slate-800/90 rounded-2xl p-4 border border-slate-700 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="bg-slate-700 px-2 py-0.5 rounded text-xs font-mono font-bold text-slate-200">
                {currentStop?.householdCode}
              </span>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950">
                {currentStop?.wasteType}
              </span>
            </div>

            <h3 className="text-lg font-bold text-white mt-2">{currentStop?.headName}</h3>
            <p className="text-xs text-slate-300 flex items-start gap-1.5 mt-1">
              <MapPin className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{currentStop?.address}</span>
            </p>

            <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-700/80 text-xs">
              <div className="bg-slate-900/60 p-2 rounded-lg">
                <span className="text-[10px] text-slate-400 block">Jumlah Sampah:</span>
                <span className="font-bold text-white text-sm">
                  {currentStop?.bagCount} Kantong (~15L)
                </span>
              </div>
              <div className="bg-slate-900/60 p-2 rounded-lg">
                <span className="text-[10px] text-slate-400 block">Geofence GPS:</span>
                <span className="font-bold text-emerald-400 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Berjarak 18m
                </span>
              </div>
            </div>

            {currentStop?.notes && (
              <div className="mt-3 bg-amber-500/10 border border-amber-500/30 p-2 rounded-lg text-xs text-amber-200">
                <strong>Catatan Warga:</strong> {currentStop.notes}
              </div>
            )}

            {/* Real Interactive Leaflet Mini Map for Collector with Toggle */}
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1.5 text-xs text-slate-300">
                <span className="font-semibold flex items-center gap-1.5 text-[11px]">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Peta Rute GPS Lapangan:</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowRouteMap(!showRouteMap)}
                  className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 transition cursor-pointer"
                >
                  {showRouteMap ? 'Sembunyikan' : 'Buka Peta'}
                </button>
              </div>
              {showRouteMap && (
                <CollectorRouteMap currentStop={currentStop} className="h-40 w-full" />
              )}
            </div>
          </div>

          {/* Sequence Carousel / Stop Mini Selector */}
          <div className="mt-4">
            <span className="text-[11px] font-semibold text-slate-400 block mb-1.5">
              Daftar Titik Penjemputan Rute:
            </span>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scroll">
              {route.stops.map((stop, idx) => (
                <button
                  key={stop.id}
                  onClick={() => setActiveStopIndex(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 flex items-center gap-1.5 cursor-pointer transition ${
                    activeStopIndex === idx
                      ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                      : stop.status === 'COMPLETED'
                      ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  <span>#{stop.sequence}</span>
                  <span className="max-w-[70px] truncate">{stop.headName.split(' ')[0]}</span>
                  {stop.status === 'COMPLETED' && <Check className="w-3 h-3 text-emerald-400" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action Button Bar (Clean UX flow: Mulai -> Tiba -> Scan QR -> Selesai / Gagal) */}
        <div className="space-y-2 mt-4 pt-3 border-t border-slate-800">
          {route.status === 'PLANNED' && (
            <button
              onClick={handleStartTrip}
              className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-slate-950 font-bold rounded-xl text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Navigation className="w-4 h-4 fill-slate-950" />
              <span>Mulai Perjalanan Rute</span>
            </button>
          )}

          {route.status === 'IN_PROGRESS' && currentStop?.status !== 'COMPLETED' && (
            <>
              {currentStop?.status !== 'ARRIVED' ? (
                <button
                  onClick={handleArrive}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Navigation className="w-4 h-4" />
                  <span>Saya Sudah Sampai di Lokasi</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setShowQrModal(true)}
                    className="py-3 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold rounded-xl text-xs sm:text-sm shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Scan QR & Ambil</span>
                  </button>

                  <button
                    onClick={() => setShowFailedModal(true)}
                    className="py-3 bg-rose-600/80 hover:bg-rose-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4" />
                    <span>Pickup Gagal</span>
                  </button>
                </div>
              )}
            </>
          )}

          {currentStop?.status === 'COMPLETED' && (
            <div className="bg-emerald-950/70 border border-emerald-500/40 p-3 rounded-xl flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
                <CheckCircle className="w-4 h-4 text-emerald-400" />
                <span>Titik ini sudah berhasil diambil!</span>
              </div>
              {activeStopIndex < route.stops.length - 1 && (
                <button
                  onClick={() => setActiveStopIndex((prev) => prev + 1)}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span>Titik Berikut</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* QR Scanner Modal Simulator */}
      {showQrModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-sm w-full p-5 shadow-2xl text-center animate-fadeIn text-white max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-emerald-400" />
                <span>Validasi QR Household</span>
              </span>
              <button
                onClick={() => setShowQrModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-6 relative flex flex-col items-center justify-center">
              {/* Camera Scanner Viewfinder Graphic */}
              <div className="w-44 h-44 sm:w-48 sm:h-48 border-2 border-dashed border-emerald-400 rounded-2xl flex flex-col items-center justify-center bg-slate-950/70 relative overflow-hidden">
                <QrCode className="w-20 h-20 text-slate-600 animate-pulse" />
                <div className="absolute inset-x-0 h-0.5 bg-emerald-400 animate-bounce shadow-lg shadow-emerald-400/50"></div>
              </div>
              <span className="text-xs text-slate-400 mt-3 font-mono">
                Arahkan kamera ke QR {currentStop?.householdCode}
              </span>
            </div>

            {qrScannedSuccess ? (
              <div className="bg-emerald-500 text-slate-950 p-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2">
                <Check className="w-4 h-4" />
                <span>QR Terverifikasi! ({currentStop?.householdCode} Cocok)</span>
              </div>
            ) : (
              <button
                onClick={handleSimulateScanQr}
                className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold rounded-xl text-xs cursor-pointer"
              >
                Simulasi Scan Berhasil (Di Lokasi)
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sorting Quality Assessment Modal (Pasal 13) */}
      {showQualityModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 shadow-2xl animate-fadeIn text-white max-h-[90vh] overflow-y-auto custom-scroll">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <span>Penilaian Kualitas Pemilahan Sampah</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Evaluasi kondisi sampah {currentStop?.headName}. Nilai ini menentukan Green Point warga:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
              <button
                onClick={() => setSelectedRating('EXCELLENT')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  selectedRating === 'EXCELLENT'
                    ? 'bg-emerald-500/20 border-emerald-500 text-white font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-emerald-400">Sangat Baik</div>
                <div className="text-[10px] text-slate-400 mt-0.5">100% Organik Murni (+15 Poin)</div>
              </button>

              <button
                onClick={() => setSelectedRating('GOOD')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  selectedRating === 'GOOD'
                    ? 'bg-blue-500/20 border-blue-500 text-white font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-blue-400">Baik</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Minim kontaminasi (+10 Poin)</div>
              </button>

              <button
                onClick={() => setSelectedRating('CONTAMINATED')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  selectedRating === 'CONTAMINATED'
                    ? 'bg-amber-500/20 border-amber-500 text-white font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-amber-400">Ada Kontaminasi</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Tercampur plastik/residu (-5 Poin)</div>
              </button>

              <button
                onClick={() => setSelectedRating('UNSORTED')}
                className={`p-3 rounded-xl border text-left cursor-pointer transition ${
                  selectedRating === 'UNSORTED'
                    ? 'bg-rose-500/20 border-rose-500 text-white font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                <div className="text-xs font-bold text-rose-400">Tidak Terpilah</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Tercampur total (-10 Poin)</div>
              </button>
            </div>

            {/* Contamination checkboxes if contaminated */}
            {(selectedRating === 'CONTAMINATED' || selectedRating === 'UNSORTED') && (
              <div className="mt-3 bg-slate-800/80 p-3 rounded-xl border border-slate-700">
                <span className="text-[11px] font-semibold text-amber-300 block mb-2">
                  Pilih Jenis Kontaminasi Ditemukan:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(['PLASTIC', 'DIAPERS', 'GLASS', 'METAL', 'HAZARDOUS'] as ContaminationType[]).map((type) => (
                    <button
                      key={type}
                      onClick={() => toggleContamination(type)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                        selectedContaminations.includes(type)
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowQualityModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleFinishPickup}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold rounded-xl text-xs cursor-pointer"
              >
                Konfirmasi Sampah Diambil
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pickup Failed Modal (Pasal 12) */}
      {showFailedModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 shadow-2xl animate-fadeIn text-white max-h-[90vh] overflow-y-auto custom-scroll">
            <h3 className="text-base font-bold text-rose-400 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
              <span>Laporkan Pickup Gagal</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Wajib memilih alasan penjemputan tidak dapat diselesaikan:
            </p>

            <div className="space-y-2 mt-4 text-xs">
              <label className="font-semibold text-slate-300 block">Alasan Kegagalan:</label>
              <select
                value={failedReason}
                onChange={(e) => setFailedReason(e.target.value as FailedReason)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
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

              <div className="mt-3">
                <label className="font-semibold text-slate-300 block mb-1">Catatan Tambahan untuk Supervisor:</label>
                <textarea
                  rows={2}
                  value={failedNotes}
                  onChange={(e) => setFailedNotes(e.target.value)}
                  placeholder="Contoh: Pagar terkunci rapat, sudah panggil tidak ada orang..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowFailedModal(false)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Kembali
              </button>
              <button
                onClick={handleConfirmFailed}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Kirim Laporan Gagal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Viewport Frame Toggle */}
      <div className="flex items-center justify-between bg-slate-100 p-2.5 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2 text-xs text-slate-700 font-medium">
          <Smartphone className="w-4 h-4 text-emerald-600" />
          <span>Antarmuka Petugas Pengangkut (Collector Mobile-First)</span>
        </div>
        <button
          onClick={() => setIsPhoneFrame(!isPhoneFrame)}
          className="text-xs bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1 rounded-lg font-semibold text-slate-700 cursor-pointer shadow-sm transition"
        >
          {isPhoneFrame ? 'Ubah ke Layar Penuh (Desktop)' : 'Ubah ke Simulasi Smartphone'}
        </button>
      </div>

      {isPhoneFrame ? (
        <div className="flex justify-center py-4">
          {/* Smartphone Bezel Mockup */}
          <div className="w-full max-w-[410px] rounded-[36px] bg-slate-950 p-3 shadow-2xl border-4 border-slate-800 relative">
            {/* Notch */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 w-28 h-4 bg-slate-900 rounded-full z-40"></div>
            <div className="rounded-[28px] overflow-hidden border border-slate-800">
              {content}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl overflow-hidden border border-slate-800 shadow-xl">
          {content}
        </div>
      )}
    </div>
  );
};
