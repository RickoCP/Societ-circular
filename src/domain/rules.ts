/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  ContaminationType,
  PickupRequest,
  PickupStatus,
  SlaStatus,
  SortingRating,
  WasteType,
} from '../types/index.ts';

/**
 * Menghitung umur request dalam jam dan status SLA sesuai spesifikasi:
 * - < 24 jam: Normal
 * - >= 24 jam: Warning
 * - >= 48 jam: Critical
 * - >= 72 jam: SLA Breach
 */
export function calculateSlaStatus(reportedAtIso: string, status: PickupStatus, now = Date.now()): { ageHours: number; slaStatus: SlaStatus } {
  if (status === 'COLLECTED' || status === 'DELIVERED_TO_TPS' || status === 'WEIGHED' || status === 'PROCESSED') {
    return { ageHours: 0, slaStatus: 'COLLECTED' };
  }
  if (status === 'FAILED_PICKUP') {
    return { ageHours: 0, slaStatus: 'FAILED' };
  }

  const reportedTime = new Date(reportedAtIso).getTime();
  if (status === 'CANCELLED') return { ageHours: 0, slaStatus: 'NO_REQUEST' };
  const ageMs = Math.max(0, now - reportedTime);
  const ageHours = Math.round((ageMs / (1000 * 60 * 60)) * 10) / 10;

  let slaStatus: SlaStatus = 'NORMAL';
  if (ageHours >= 72) {
    slaStatus = 'BREACH';
  } else if (ageHours >= 48) {
    slaStatus = 'CRITICAL';
  } else if (ageHours >= 24) {
    slaStatus = 'WARNING';
  }

  return { ageHours, slaStatus };
}

/**
 * Menentukan kode warna marker peta sesuai spesifikasi:
 * - Abu-abu: tidak ada request
 * - Biru: baru melaporkan sampah / <24 jam
 * - Hijau: sudah diambil
 * - Kuning: belum diambil 1 hari (>=24 jam)
 * - Oranye: belum diambil 2 hari (>=48 jam)
 * - Merah: belum diambil >=3 hari (SLA breach)
 * - Ungu: pickup gagal / membutuhkan perhatian
 */
export function getMarkerColor(status: SlaStatus, hasActiveRequest: boolean): {
  color: string;
  label: string;
  tailwindBg: string;
  tailwindText: string;
} {
  if (!hasActiveRequest) {
    return { color: '#94a3b8', label: 'Tidak Ada Request', tailwindBg: 'bg-slate-400', tailwindText: 'text-slate-700' };
  }

  switch (status) {
    case 'NORMAL':
      return { color: '#3b82f6', label: 'Baru (<24 jam)', tailwindBg: 'bg-blue-500', tailwindText: 'text-blue-700' };
    case 'COLLECTED':
      return { color: '#10b981', label: 'Sudah Diambil', tailwindBg: 'bg-emerald-500', tailwindText: 'text-emerald-700' };
    case 'WARNING':
      return { color: '#eab308', label: 'Terlambat 1 Hari (>=24j)', tailwindBg: 'bg-yellow-500', tailwindText: 'text-yellow-700' };
    case 'CRITICAL':
      return { color: '#f97316', label: 'Terlambat 2 Hari (>=48j)', tailwindBg: 'bg-orange-500', tailwindText: 'text-orange-700' };
    case 'BREACH':
      return { color: '#ef4444', label: 'SLA Breach (>=3 Hari)', tailwindBg: 'bg-red-500', tailwindText: 'text-red-700' };
    case 'FAILED':
      return { color: '#a855f7', label: 'Pickup Gagal / Butuh Perhatian', tailwindBg: 'bg-purple-500', tailwindText: 'text-purple-700' };
    default:
      return { color: '#94a3b8', label: 'Siaga', tailwindBg: 'bg-slate-400', tailwindText: 'text-slate-700' };
  }
}

/**
 * Formula Green Point Organik:
 * Base point + Consistency bonus + Sorting quality - Contamination penalty
 */
export function calculateGreenPointsEarned(
  rating: SortingRating,
  contaminations: ContaminationType[] = [],
  isConsecutiveActive = true
): { points: number; wasteScoreDelta: number; message: string } {
  let points = 10; // Base point
  let wasteScoreDelta = 0;
  let feedback = '';

  if (isConsecutiveActive) {
    points += 5; // Konsistensi rutin
  }

  switch (rating) {
    case 'EXCELLENT':
      points += 10;
      wasteScoreDelta += 2;
      feedback = 'Pemilahan sangat bersih tanpa residu!';
      break;
    case 'GOOD':
      points += 5;
      wasteScoreDelta += 1;
      feedback = 'Pemilahan baik, pertahankan kebersihan organik.';
      break;
    case 'CONTAMINATED':
      points -= 5;
      wasteScoreDelta -= 1;
      feedback = 'Ditemukan kontaminasi material non-organik.';
      break;
    case 'UNSORTED':
      points -= 10;
      wasteScoreDelta -= 3;
      feedback = 'Sampah belum terpilah, dipisahkan secara terpaksa.';
      break;
  }

  // Kontaminasi berat mengurangi poin ekstra
  if (contaminations.includes('DIAPERS') || contaminations.includes('HAZARDOUS')) {
    points -= 10;
    wasteScoreDelta -= 2;
    feedback += ' Peringatan: Jangan campur popok atau limbah B3 ke organik!';
  }

  // Jaga minimal poin 0 agar tidak minus berlebih
  const finalPoints = Math.max(0, points);
  return { points: finalPoints, wasteScoreDelta, message: feedback };
}

/**
 * Algoritma Heuristik Vehicle Routing Problem (VRP) Priority:
 * 40% request age
 * 25% distance
 * 15% waste type
 * 10% complaint
 * 10% vehicle capacity consideration
 */
export function computeStopPriorityScore(
  request: PickupRequest,
  distanceMeters: number,
  hasActiveComplaint: boolean,
  vehicleCapacityKg: number,
  vehicleCurrentLoadKg: number
): number {
  // 1. Umur request (Max 72 jam = 100 poin)
  const ageFactor = Math.min(100, (request.ageHours / 72) * 100);

  // 2. Jarak geospasial (Makin dekat makin tinggi efisiensinya, invers)
  const distFactor = Math.max(0, 100 - (distanceMeters / 1000) * 20);

  // 3. Tipe sampah (Organik cepat busuk = prioritas tinggi 90, B3 = 85, Residu = 70, Anorganik = 60)
  let wasteFactor = 60;
  if (request.wasteType === 'ORGANIC') wasteFactor = 90;
  if (request.wasteType === 'B3_SPECIAL') wasteFactor = 85;
  if (request.wasteType === 'RESIDUE') wasteFactor = 70;

  // 4. Komplain aktif
  const complaintFactor = hasActiveComplaint ? 100 : 20;

  // 5. Kapasitas kendaraan (Jika bak masih lapang, bobot tinggi)
  const remainingCapRatio = Math.max(0, (vehicleCapacityKg - vehicleCurrentLoadKg) / vehicleCapacityKg);
  const capacityFactor = remainingCapRatio * 100;

  const totalScore =
    0.4 * ageFactor +
    0.25 * distFactor +
    0.15 * wasteFactor +
    0.1 * complaintFactor +
    0.1 * capacityFactor;

  return Math.round(totalScore);
}

/**
 * North Star Metric: Waste Diversion Rate
 * (Sampah termanfaatkan / Total sampah masuk) * 100%
 */
export function calculateDiversionRate(
  organicProcessedKg: number,
  recyclableSoldOrStockKg: number,
  residueToTpaKg: number
): number {
  const total = organicProcessedKg + recyclableSoldOrStockKg + residueToTpaKg;
  if (total <= 0) return 0;
  const diverted = organicProcessedKg + recyclableSoldOrStockKg;
  return Math.round((diverted / total) * 1000) / 10;
}

/**
 * Menghitung Gross - Tare = Net kg
 */
export function computeNetWeight(grossKg: number, tareKg: number): number {
  return Math.max(0, Math.round((grossKg - tareKg) * 10) / 10);
}

/**
 * Menghitung Margin Penjualan Offtaker
 */
export function computeOfftakerSaleMargin(
  weightKg: number,
  sellingPricePerKg: number,
  purchasePricePerKg: number,
  processingCostPerKg = 300 // default biaya sortir & press per kg
): { totalSale: number; totalCogs: number; margin: number } {
  const totalSale = weightKg * sellingPricePerKg;
  const totalCogs = weightKg * (purchasePricePerKg + processingCostPerKg);
  const margin = totalSale - totalCogs;
  return { totalSale, totalCogs, margin };
}

/** Operational SLA: organic 24h, recyclable 168h; actual reported age remains visible. */
export function calculatePickupDeadlineStatus(pickup: Pick<PickupRequest,'reportedAt'|'status'|'slaDeadline'>,now=Date.now()):{ageHours:number;slaStatus:SlaStatus}{
 const terminal=calculateSlaStatus(pickup.reportedAt,pickup.status,now);
 if(['COLLECTED','FAILED','NO_REQUEST'].includes(terminal.slaStatus))return terminal;
 const start=Date.parse(pickup.reportedAt),deadline=Date.parse(pickup.slaDeadline);
 if(!Number.isFinite(start)||!Number.isFinite(deadline)||deadline<=start)return terminal;
 const ratio=Math.max(0,now-start)/(deadline-start);
 return {ageHours:terminal.ageHours,slaStatus:ratio>=1?'BREACH':ratio>=0.85?'CRITICAL':ratio>=0.65?'WARNING':'NORMAL'};
}
