/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Collector, Vehicle, VehicleStatus } from '../types';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  Eye,
  Fuel,
  Gauge,
  Home,
  MoreHorizontal,
  MoreVertical,
  Phone,
  Plus,
  Scale,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';

type VehicleFilterKey = 'ALL' | 'OPERATING' | 'AVAILABLE' | 'SERVICE';
type StaffFilterKey = 'ALL' | 'ON_DUTY' | 'PRESENT' | 'LEAVE';

const AVATAR_PALETTES = [
  'bg-[#D8F5E5] text-[#0E6A42]',
  'bg-[#DBEAFE] text-[#1D4ED8]',
  'bg-[#FEF0C7] text-[#9A5B13]',
  'bg-[#EDE9FE] text-[#6D28D9]',
  'bg-[#D8F5E5] text-[#0F766E]',
  'bg-[#E0F2FE] text-[#0369A1]',
  'bg-[#EDE9FE] text-[#5B21B6]',
  'bg-[#FFE4E6] text-[#BE123C]',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getVehicleDisplayName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*/g, '').trim() || name;
}

function getVehicleStatusMeta(status: VehicleStatus): {
  label: string;
  badgeClass: string;
  group: Exclude<VehicleFilterKey, 'ALL'>;
} {
  switch (status) {
    case 'ON_ROUTE':
    case 'ASSIGNED':
      return {
        label: 'Beroperasi',
        badgeClass: 'bg-[#FEF3C7] text-[#9A5B13]',
        group: 'OPERATING',
      };
    case 'FULL':
      return {
        label: 'Muatan Penuh',
        badgeClass: 'bg-[#FFEDD5] text-[#C2410C]',
        group: 'OPERATING',
      };
    case 'AVAILABLE':
      return {
        label: 'Tersedia',
        badgeClass: 'bg-[#D8F8E7] text-[#046E42]',
        group: 'AVAILABLE',
      };
    case 'MAINTENANCE':
      return {
        label: 'Servis',
        badgeClass: 'bg-[#FFE4E6] text-[#BE123C]',
        group: 'SERVICE',
      };
    case 'BROKEN':
      return {
        label: 'Rusak',
        badgeClass: 'bg-[#FEE2E2] text-[#B91C1C]',
        group: 'SERVICE',
      };
  }
}

function getAttendanceMeta(status: Collector['attendanceStatus']): {
  label: string;
  badgeClass: string;
  group: Exclude<StaffFilterKey, 'ALL'>;
} {
  switch (status) {
    case 'ON_DUTY':
      return {
        label: 'Bertugas',
        badgeClass: 'bg-[#FEF3C7] text-[#9A5B13]',
        group: 'ON_DUTY',
      };
    case 'PRESENT':
      return {
        label: 'Hadir',
        badgeClass: 'bg-[#D8F8E7] text-[#046E42]',
        group: 'PRESENT',
      };
    case 'LEAVE':
      return {
        label: 'Cuti',
        badgeClass: 'bg-[#EDF2F0] text-[#4B6158]',
        group: 'LEAVE',
      };
    case 'OFF':
      return {
        label: 'Libur',
        badgeClass: 'bg-[#EEF2F6] text-[#64748B]',
        group: 'LEAVE',
      };
  }
}

/**
 * Crisp vector vehicle illustration tailored to each fleet unit type & model
 * so every card has an instant, daylight-legible visual silhouette without broken external images.
 */
const VehicleIllustration: React.FC<{ vehicle: Vehicle }> = ({ vehicle }) => {
  const lower = vehicle.name.toLowerCase();

  // Dump Truck (Hino Dutro lime-yellow)
  if (vehicle.type === 'Dump Truck' || lower.includes('dump') || lower.includes('hino')) {
    return (
      <svg viewBox="0 0 112 80" className="w-full h-full" aria-hidden="true">
        <ellipse cx="56" cy="68" rx="42" ry="5" fill="#DCE6E1" />
        {/* Dump bed */}
        <path
          d="M44 21 L98 21 L95 49 L44 49 Z"
          fill="#C4DF1D"
          stroke="#657D0B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <line x1="57" y1="21" x2="57" y2="49" stroke="#89A610" strokeWidth="1.5" />
        <line x1="71" y1="21" x2="71" y2="49" stroke="#89A610" strokeWidth="1.5" />
        <line x1="85" y1="21" x2="85" y2="49" stroke="#89A610" strokeWidth="1.5" />
        <rect x="42" y="49" width="54" height="5" rx="1.5" fill="#2A3632" />
        {/* Cab */}
        <path
          d="M15 41 L20 26 C21 24 23 23 26 23 L41 23 L41 53 L14 53 L14 44 C14 42.5 14.4 41.5 15 41 Z"
          fill="#D4ED2A"
          stroke="#657D0B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Windshield */}
        <path d="M21 27 L36 27 L36 39 L18 39 Z" fill="#1E2F3A" />
        <path d="M22 28 L29 28 L25 38 L19 38 Z" fill="#64748B" opacity="0.45" />
        {/* Grille & headlight */}
        <rect x="14" y="43" width="9" height="4" rx="1" fill="#1F2937" />
        <rect x="14" y="48.5" width="6" height="2.5" rx="1" fill="#FEF08A" />
        {/* Wheels */}
        <circle cx="28" cy="57" r="9.5" fill="#1F2937" />
        <circle cx="28" cy="57" r="4.5" fill="#CBD5E1" />
        <circle cx="28" cy="57" r="1.8" fill="#475569" />
        <circle cx="79" cy="57" r="9.5" fill="#1F2937" />
        <circle cx="79" cy="57" r="4.5" fill="#CBD5E1" />
        <circle cx="79" cy="57" r="1.8" fill="#475569" />
      </svg>
    );
  }

  // Box Truck (Isuzu Traga Box white)
  if (lower.includes('box') || lower.includes('traga')) {
    return (
      <svg viewBox="0 0 112 80" className="w-full h-full" aria-hidden="true">
        <ellipse cx="56" cy="68" rx="42" ry="5" fill="#DCE6E1" />
        {/* White cargo box */}
        <rect
          x="43"
          y="16"
          width="54"
          height="35"
          rx="3"
          fill="#FFFFFF"
          stroke="#94A3B8"
          strokeWidth="1.6"
        />
        <line x1="43" y1="33" x2="97" y2="33" stroke="#E2E8F0" strokeWidth="1.2" />
        <rect x="45" y="18" width="50" height="4" fill="#F1F5F9" />
        {/* Chassis */}
        <rect x="16" y="51" width="79" height="4.5" rx="1.5" fill="#334155" />
        {/* Cab */}
        <path
          d="M15 41 L21 26 C22 24 24 23 27 23 L42 23 L42 53 L15 53 Z"
          fill="#F8FAFC"
          stroke="#94A3B8"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Windshield */}
        <path d="M22 27 L38 27 L38 39 L18 39 Z" fill="#1E293B" />
        <path d="M23 28 L31 28 L27 38 L20 38 Z" fill="#94A3B8" opacity="0.45" />
        {/* Grille & headlight */}
        <rect x="15" y="43" width="10" height="3.5" rx="1" fill="#334155" />
        <rect x="15" y="48" width="5.5" height="2.5" rx="1" fill="#FDE68A" />
        {/* Wheels */}
        <circle cx="29" cy="57" r="9" fill="#1E293B" />
        <circle cx="29" cy="57" r="4.2" fill="#CBD5E1" />
        <circle cx="80" cy="57" r="9" fill="#1E293B" />
        <circle cx="80" cy="57" r="4.2" fill="#CBD5E1" />
      </svg>
    );
  }

  // Pick-up (Mitsubishi L300 charcoal/black)
  if (vehicle.type === 'Pick-up' || lower.includes('l300') || lower.includes('pick')) {
    return (
      <svg viewBox="0 0 112 80" className="w-full h-full" aria-hidden="true">
        <ellipse cx="56" cy="68" rx="42" ry="5" fill="#DCE6E1" />
        {/* Open cargo bed */}
        <rect
          x="45"
          y="36"
          width="52"
          height="16"
          rx="2"
          fill="#273038"
          stroke="#111827"
          strokeWidth="1.6"
        />
        <line x1="46" y1="42" x2="96" y2="42" stroke="#475569" strokeWidth="1.2" />
        {/* Cab */}
        <path
          d="M15 41 L20 25 C21 23.5 23 22.5 26 22.5 L44 22.5 L44 52 L15 52 Z"
          fill="#1F2937"
          stroke="#0F172A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Windshield */}
        <path d="M21 26 L39 26 L39 38 L18 38 Z" fill="#64748B" />
        <path d="M21 26 L31 26 L26 38 L18 38 Z" fill="#CBD5E1" opacity="0.45" />
        {/* Grille & Bumper */}
        <rect x="13" y="48" width="14" height="4.5" rx="1.5" fill="#111827" />
        <rect x="15" y="43" width="6" height="3" rx="0.8" fill="#FEF08A" />
        {/* Wheels */}
        <circle cx="29" cy="56" r="9" fill="#0F172A" />
        <circle cx="29" cy="56" r="4.2" fill="#94A3B8" />
        <circle cx="79" cy="56" r="9" fill="#0F172A" />
        <circle cx="79" cy="56" r="4.2" fill="#94A3B8" />
      </svg>
    );
  }

  // Motor Roda Tiga (Green Tossa vs Red Viar)
  const isGreen = lower.includes('tossa') || lower.includes('hijau');
  const bodyFill = isGreen ? '#15803D' : '#DC2626';
  const bodyStroke = isGreen ? '#14532D' : '#991B1B';
  const railStroke = isGreen ? '#16A34A' : '#EF4444';

  return (
    <svg viewBox="0 0 112 80" className="w-full h-full" aria-hidden="true">
      <ellipse cx="56" cy="68" rx="40" ry="5" fill="#DCE6E1" />
      {/* Cargo tray with rails */}
      <rect
        x="48"
        y="34"
        width="48"
        height="17"
        rx="2"
        fill={bodyFill}
        stroke={bodyStroke}
        strokeWidth="1.5"
      />
      {/* Top cage bars */}
      <path
        d="M48 34 L48 26 L96 26 L96 34 M64 26 L64 34 M80 26 L80 34"
        fill="none"
        stroke={railStroke}
        strokeWidth="1.8"
      />
      {/* Optional canopy for Tossa */}
      {isGreen && (
        <path
          d="M27 21 L47 21 L47 45 M29 21 L23 36"
          fill="none"
          stroke="#14532D"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
      {/* Motor frame & seat */}
      <path
        d="M25 53 L32 35 L48 45 L48 53 Z"
        fill="#1F2937"
      />
      <rect x="33" y="37" width="14" height="5" rx="2.5" fill="#111827" />
      {/* Front fork & handlebar */}
      <line x1="28" y1="29" x2="21" y2="55" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
      <line x1="25" y1="29" x2="33" y2="28" stroke="#1F2937" strokeWidth="2.4" strokeLinecap="round" />
      {/* Headlight & front fender */}
      <circle cx="24" cy="34" r="3" fill="#FEF08A" stroke="#64748B" strokeWidth="1" />
      <path d="M15 47 Q21 43 27 48" fill="none" stroke={bodyFill} strokeWidth="2.6" strokeLinecap="round" />
      {/* Wheels */}
      <circle cx="22" cy="56" r="8.5" fill="#111827" />
      <circle cx="22" cy="56" r="4" fill="#CBD5E1" />
      <circle cx="77" cy="56" r="8.5" fill="#111827" />
      <circle cx="77" cy="56" r="4" fill="#CBD5E1" />
    </svg>
  );
};

export const FleetAndStaffView: React.FC = () => {
  const {
    currentUser,
    vehicles,
    collectors,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    addCollector,
    updateCollector,
    deleteCollector,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'VEHICLES' | 'STAFF'>('VEHICLES');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Search & quick summary filters
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleFilterKey>('ALL');
  const [staffSearch, setStaffSearch] = useState('');
  const [staffFilter, setStaffFilter] = useState<StaffFilterKey>('ALL');

  // Popover menus & detail sheets
  const [openVehMenuId, setOpenVehMenuId] = useState<string | null>(null);
  const [openStaffMenuId, setOpenStaffMenuId] = useState<string | null>(null);
  const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
  const [detailCollector, setDetailCollector] = useState<Collector | null>(null);

  const isFleetManager = ['FIELD_COORDINATOR', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);

  // Vehicle Modal State
  const [vehModalOpen, setVehModalOpen] = useState(false);
  const [editingVeh, setEditingVeh] = useState<Vehicle | null>(null);
  const [vehPlate, setVehPlate] = useState('');
  const [vehName, setVehName] = useState('');
  const [vehType, setVehType] = useState<Vehicle['type']>('Motor Roda Tiga');
  const [vehStatus, setVehStatus] = useState<VehicleStatus>('AVAILABLE');
  const [vehCapacity, setVehCapacity] = useState(500);
  const [vehLoad, setVehLoad] = useState(0);
  const [vehFuel, setVehFuel] = useState(90);
  const [vehOdo, setVehOdo] = useState(1200);
  const [vehDriver, setVehDriver] = useState('');
  const [deleteConfirmVeh, setDeleteConfirmVeh] = useState<Vehicle | null>(null);

  // Collector Modal State
  const [colModalOpen, setColModalOpen] = useState(false);
  const [editingCol, setEditingCol] = useState<Collector | null>(null);
  const [colName, setColName] = useState('');
  const [colPhone, setColPhone] = useState('');
  const [colAttendance, setColAttendance] = useState<Collector['attendanceStatus']>('PRESENT');
  const [colVehicleId, setColVehicleId] = useState('');
  const [colActive, setColActive] = useState(true);
  const [deleteConfirmCol, setDeleteConfirmCol] = useState<Collector | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Fleet KPI counts
  const vehicleCounts = useMemo(() => {
    let operating = 0;
    let available = 0;
    let service = 0;
    vehicles.forEach((v) => {
      const group = getVehicleStatusMeta(v.status).group;
      if (group === 'OPERATING') operating += 1;
      else if (group === 'AVAILABLE') available += 1;
      else service += 1;
    });
    return { operating, available, service };
  }, [vehicles]);

  // Staff KPI counts
  const staffCounts = useMemo(() => {
    let onDuty = 0;
    let present = 0;
    let leave = 0;
    collectors.forEach((c) => {
      const group = getAttendanceMeta(c.attendanceStatus).group;
      if (group === 'ON_DUTY') onDuty += 1;
      else if (group === 'PRESENT') present += 1;
      else leave += 1;
    });
    return { onDuty, present, leave };
  }, [collectors]);

  // Filtered lists
  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (vehicleFilter !== 'ALL' && getVehicleStatusMeta(v.status).group !== vehicleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.plateNumber.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        v.type.toLowerCase().includes(q) ||
        (v.driverName || '').toLowerCase().includes(q)
      );
    });
  }, [vehicles, vehicleSearch, vehicleFilter]);

  const filteredCollectors = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return collectors.filter((c) => {
      if (staffFilter !== 'ALL' && getAttendanceMeta(c.attendanceStatus).group !== staffFilter) {
        return false;
      }
      if (!q) return true;
      const assignedVeh = vehicles.find((v) => v.id === c.vehicleId);
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (assignedVeh?.plateNumber || '').toLowerCase().includes(q)
      );
    });
  }, [collectors, vehicles, staffSearch, staffFilter]);

  // Vehicle handlers
  const openAddVehicle = () => {
    setOpenVehMenuId(null);
    setEditingVeh(null);
    setVehPlate('');
    setVehName('');
    setVehType('Motor Roda Tiga');
    setVehStatus('AVAILABLE');
    setVehCapacity(500);
    setVehLoad(0);
    setVehFuel(95);
    setVehOdo(1000);
    setVehDriver('');
    setVehModalOpen(true);
  };

  const openEditVehicle = (v: Vehicle) => {
    setOpenVehMenuId(null);
    setDetailVehicle(null);
    setEditingVeh(v);
    setVehPlate(v.plateNumber);
    setVehName(v.name);
    setVehType(v.type);
    setVehStatus(v.status);
    setVehCapacity(v.capacityKg);
    setVehLoad(v.currentLoadKg);
    setVehFuel(v.fuelPercent);
    setVehOdo(v.odometerKm);
    setVehDriver(v.driverName || '');
    setVehModalOpen(true);
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehPlate.trim() || !vehName.trim()) return;
    if (editingVeh) {
      updateVehicle(editingVeh.id, {
        plateNumber: vehPlate.trim().toUpperCase(),
        name: vehName.trim(),
        type: vehType,
        status: vehStatus,
        capacityKg: vehCapacity,
        currentLoadKg: vehLoad,
        fuelPercent: vehFuel,
        odometerKm: vehOdo,
        driverName: vehDriver.trim() || undefined,
      });
      triggerToast(`Armada ${vehPlate.trim().toUpperCase()} berhasil diperbarui.`);
    } else {
      addVehicle({
        plateNumber: vehPlate.trim().toUpperCase(),
        name: vehName.trim(),
        type: vehType,
        status: vehStatus,
        capacityKg: vehCapacity,
        currentLoadKg: vehLoad,
        fuelPercent: vehFuel,
        odometerKm: vehOdo,
        driverName: vehDriver.trim() || undefined,
      });
      triggerToast(`Armada baru ${vehPlate.trim().toUpperCase()} berhasil ditambahkan.`);
    }
    setVehModalOpen(false);
  };

  const handleQuickVehicleStatus = (v: Vehicle, nextStatus: VehicleStatus) => {
    updateVehicle(v.id, { status: nextStatus });
    setOpenVehMenuId(null);
    triggerToast(`Status ${v.plateNumber} diubah ke ${getVehicleStatusMeta(nextStatus).label}.`);
  };

  // Collector handlers
  const openAddCollector = () => {
    setOpenStaffMenuId(null);
    setEditingCol(null);
    setColName('');
    setColPhone('');
    setColAttendance('PRESENT');
    setColVehicleId('');
    setColActive(true);
    setColModalOpen(true);
  };

  const openEditCollector = (c: Collector) => {
    setOpenStaffMenuId(null);
    setDetailCollector(null);
    setEditingCol(c);
    setColName(c.name);
    setColPhone(c.phone);
    setColAttendance(c.attendanceStatus);
    setColVehicleId(c.vehicleId || '');
    setColActive(c.active);
    setColModalOpen(true);
  };

  const handleSaveCollector = (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim() || !colPhone.trim()) return;
    if (editingCol) {
      updateCollector(editingCol.id, {
        name: colName.trim(),
        phone: colPhone.trim(),
        attendanceStatus: colAttendance,
        vehicleId: colVehicleId || undefined,
        active: colActive,
      });
      triggerToast(`Data petugas ${colName.trim()} berhasil diperbarui.`);
    } else {
      addCollector({
        name: colName.trim(),
        phone: colPhone.trim(),
        attendanceStatus: colAttendance,
        vehicleId: colVehicleId || undefined,
        active: colActive,
      });
      triggerToast(`Petugas baru ${colName.trim()} berhasil ditambahkan.`);
    }
    setColModalOpen(false);
  };

  const handleQuickAttendance = (c: Collector, nextStatus: Collector['attendanceStatus']) => {
    updateCollector(c.id, { attendanceStatus: nextStatus });
    setOpenStaffMenuId(null);
    triggerToast(`Kehadiran ${c.name} diubah ke ${getAttendanceMeta(nextStatus).label}.`);
  };

  const roleBadgeLabel = isFleetManager ? 'Mode Admin' : 'Mode Pantau';

  return (
    <div
      className="space-y-4 pb-6"
      onClick={() => {
        if (openVehMenuId) setOpenVehMenuId(null);
        if (openStaffMenuId) setOpenStaffMenuId(null);
      }}
    >
      {/* Toast Feedback */}
      {toastMsg && (
        <div className="bg-[#029459] text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#A7F3D0] shrink-0" />
            <span className="truncate">{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Compact Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Truck className="w-6 h-6 text-[#029459] shrink-0" />
          <h1 className="text-[20px] sm:text-2xl font-extrabold text-[#0E1E19] tracking-tight truncate">
            Armada & Petugas
          </h1>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 whitespace-nowrap ${
            isFleetManager
              ? 'bg-[#D8F8E7] text-[#046E42]'
              : 'bg-[#E9F0ED] text-[#455C53]'
          }`}
          title={currentUser.roleLabel}
        >
          {isFleetManager ? (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Eye className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{roleBadgeLabel}</span>
        </span>
      </div>

      {/* 2-Tab Segmented Switcher */}
      <div className="bg-[#F2F7F5] p-1 rounded-2xl border border-[#DCE8E2] grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => {
            setActiveTab('VEHICLES');
            setOpenStaffMenuId(null);
          }}
          className={`min-h-[42px] rounded-xl text-sm font-bold transition-all cursor-pointer whitespace-nowrap tabular-nums ${
            activeTab === 'VEHICLES'
              ? 'bg-[#029459] text-white shadow-[0_2px_8px_rgba(2,148,89,0.28)]'
              : 'text-[#283E36] hover:text-[#0E1E19]'
          }`}
        >
          Armada ({vehicles.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('STAFF');
            setOpenVehMenuId(null);
          }}
          className={`min-h-[42px] rounded-xl text-sm font-bold transition-all cursor-pointer whitespace-nowrap tabular-nums ${
            activeTab === 'STAFF'
              ? 'bg-[#029459] text-white shadow-[0_2px_8px_rgba(2,148,89,0.28)]'
              : 'text-[#283E36] hover:text-[#0E1E19]'
          }`}
        >
          Petugas ({collectors.length})
        </button>
      </div>

      {/* ======================== TAB 1: ARMADA ======================== */}
      {activeTab === 'VEHICLES' && (
        <div className="space-y-4">
          {/* 3-Column Interactive Summary Strip */}
          <div className="bg-white rounded-2xl border border-[#E2EBE7] p-2.5 sm:p-3 shadow-[0_2px_10px_rgba(10,36,24,0.03)] grid grid-cols-3 divide-x divide-[#E8F0EC]">
            <button
              type="button"
              onClick={() => setVehicleFilter((prev) => (prev === 'OPERATING' ? 'ALL' : 'OPERATING'))}
              className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
                vehicleFilter === 'OPERATING' ? 'bg-[#FFF8E8] ring-1 ring-[#F59E0B]/40' : 'hover:bg-[#FAFDFB]'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-[#FFF6E0] text-[#D97706] flex items-center justify-center shrink-0">
                <Truck className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">
                  {vehicleCounts.operating}
                </div>
                <div className="text-[11px] font-medium text-[#546B62] truncate">Beroperasi</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setVehicleFilter((prev) => (prev === 'AVAILABLE' ? 'ALL' : 'AVAILABLE'))}
              className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
                vehicleFilter === 'AVAILABLE' ? 'bg-[#ECFBF3] ring-1 ring-[#029459]/40' : 'hover:bg-[#FAFDFB]'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">
                  {vehicleCounts.available}
                </div>
                <div className="text-[11px] font-medium text-[#546B62] truncate">Tersedia</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setVehicleFilter((prev) => (prev === 'SERVICE' ? 'ALL' : 'SERVICE'))}
              className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
                vehicleFilter === 'SERVICE' ? 'bg-[#FFF1F2] ring-1 ring-[#E11D48]/35' : 'hover:bg-[#FAFDFB]'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-[#FFE9EC] text-[#E11D48] flex items-center justify-center shrink-0">
                <Wrench className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">
                  {vehicleCounts.service}
                </div>
                <div className="text-[11px] font-medium text-[#546B62] truncate">Servis</div>
              </div>
            </button>
          </div>

          {/* Search & + Armada Action Row */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6A8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={vehicleSearch}
                onChange={(e) => setVehicleSearch(e.target.value)}
                placeholder="Cari plat / kendaraan"
                className="w-full h-9 sm:h-10 bg-white border border-[#D4E1DC] focus:border-[#029459] focus:ring-2 focus:ring-[#029459]/15 rounded-xl pl-9 pr-8 text-xs sm:text-sm text-[#0E1E19] placeholder:text-[#7D9289] outline-none transition"
              />
              {vehicleSearch && (
                <button
                  type="button"
                  onClick={() => setVehicleSearch('')}
                  aria-label="Hapus pencarian armada"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7D9289] hover:text-[#0E1E19] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {isFleetManager && (
              <button
                type="button"
                onClick={openAddVehicle}
                className="h-9 sm:h-10 px-3.5 sm:px-4 bg-[#029459] hover:bg-[#027A48] active:scale-[0.98] text-white rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_2px_8px_rgba(2,148,89,0.24)] transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Armada</span>
              </button>
            )}
          </div>

          {/* Section Heading */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight">Daftar Armada</h2>
              <span className="text-xs font-bold text-[#046E42] bg-[#DDF7E9] px-2 py-0.5 rounded-full tabular-nums">
                {filteredVehicles.length}
              </span>
            </div>
            {vehicleFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setVehicleFilter('ALL')}
                className="text-xs font-semibold text-[#029459] hover:underline cursor-pointer"
              >
                Tampilkan semua
              </button>
            )}
          </div>

          {/* Vehicle Cards Grid (1-col mobile, 2-col desktop) */}
          {filteredVehicles.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2EBE7] p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#ECFBF3] text-[#029459] flex items-center justify-center mx-auto mb-3">
                <Truck className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-[#0E1E19]">Armada tidak ditemukan</p>
              <p className="text-xs text-[#647B72] mt-1">
                Coba ubah kata kunci pencarian atau reset filter status kendaraan.
              </p>
              {(vehicleSearch || vehicleFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setVehicleSearch('');
                    setVehicleFilter('ALL');
                  }}
                  className="mt-3 px-4 py-2 rounded-xl bg-[#ECFBF3] text-[#046E42] text-xs font-bold cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filteredVehicles.map((v) => {
                const loadPercent =
                  v.capacityKg > 0 ? Math.min(100, Math.round((v.currentLoadKg / v.capacityKg) * 100)) : 0;
                const statusMeta = getVehicleStatusMeta(v.status);
                const isMenuOpen = openVehMenuId === v.id;

                return (
                  <div
                    key={v.id}
                    className="bg-white rounded-2xl border border-[#E2EBE7] p-3.5 shadow-[0_2px_8px_rgba(10,36,24,0.03)] hover:border-[#C7DDD3] transition flex items-center gap-3.5 relative"
                  >
                    {/* Left Vehicle Silhouette */}
                    <button
                      type="button"
                      onClick={() => setDetailVehicle(v)}
                      aria-label={`Lihat detail ${v.name}`}
                      className="w-[52px] h-[48px] sm:w-[92px] sm:h-[82px] rounded-xl bg-[#F7FBFA] border border-[#EAF1EE] p-1.5 flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#EFF7F4] transition"
                    >
                      <VehicleIllustration vehicle={v} />
                    </button>

                    {/* Right Vehicle Info */}
                    <div className="flex-1 min-w-0">
                      {/* Top Row: Model + Status + Overflow */}
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailVehicle(v)}
                          className="text-[15px] font-extrabold text-[#0E1E19] hover:text-[#029459] transition truncate text-left cursor-pointer leading-snug"
                          title={v.name}
                        >
                          {getVehicleDisplayName(v.name)}
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>

                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Opsi armada ${v.plateNumber}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenStaffMenuId(null);
                                setOpenVehMenuId(isMenuOpen ? null : v.id);
                              }}
                              className="w-8 h-8 -mr-1.5 rounded-lg flex items-center justify-center text-[#5D736A] hover:text-[#0E1E19] hover:bg-[#EFF5F2] transition cursor-pointer"
                            >
                              <MoreHorizontal className="w-4.5 h-4.5" />
                            </button>

                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-9 z-30 w-48 bg-white rounded-xl border border-[#DCE8E2] shadow-xl py-1.5 text-xs font-semibold text-[#1E352D] animate-fadeIn"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenVehMenuId(null);
                                    setDetailVehicle(v);
                                  }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#5D736A]" />
                                  <span>Lihat Detail</span>
                                </button>

                                {isFleetManager && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditVehicle(v)}
                                      className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5 text-[#029459]" />
                                      <span>Edit Armada</span>
                                    </button>
                                    <div className="my-1 border-t border-[#EDF3F0]" />
                                    <div className="px-3.5 py-1 text-[10px] font-bold text-[#7A9087]">
                                      Ubah Status Cepat
                                    </div>
                                    {v.status !== 'ON_ROUTE' && (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickVehicleStatus(v, 'ON_ROUTE')}
                                        className="w-full px-3.5 py-1.5 text-left hover:bg-[#FFF8E8] text-[#9A5B13] cursor-pointer"
                                      >
                                        • Tandai Beroperasi
                                      </button>
                                    )}
                                    {v.status !== 'AVAILABLE' && (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickVehicleStatus(v, 'AVAILABLE')}
                                        className="w-full px-3.5 py-1.5 text-left hover:bg-[#ECFBF3] text-[#046E42] cursor-pointer"
                                      >
                                        • Tandai Tersedia
                                      </button>
                                    )}
                                    {v.status !== 'MAINTENANCE' && (
                                      <button
                                        type="button"
                                        onClick={() => handleQuickVehicleStatus(v, 'MAINTENANCE')}
                                        className="w-full px-3.5 py-1.5 text-left hover:bg-[#FFF1F2] text-[#BE123C] cursor-pointer"
                                      >
                                        • Jadwalkan Servis
                                      </button>
                                    )}
                                    <div className="my-1 border-t border-[#EDF3F0]" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenVehMenuId(null);
                                        setDeleteConfirmVeh(v);
                                      }}
                                      className="w-full px-3.5 py-2 text-left hover:bg-[#FFF1F2] text-[#BE123C] flex items-center gap-2 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Hapus Armada</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Row 2: Plate + Driver */}
                      <div className="flex items-center gap-2 mt-1 text-xs text-[#4C635A] min-w-0">
                        <span className="font-mono font-bold text-[11px] bg-[#F2F6F4] text-[#172B24] px-2 py-0.5 rounded-md border border-[#E3ECE8] shrink-0">
                          {v.plateNumber}
                        </span>
                        <span className="text-[#CBD8D2]" aria-hidden="true">
                          |
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <User className="w-3.5 h-3.5 text-[#6D837A] shrink-0" />
                          <span className="truncate font-medium text-[#2A3F37]">
                            {v.driverName || 'Belum ditugaskan'}
                          </span>
                        </span>
                      </div>

                      {/* Row 3: Load Weight & Bar */}
                      <div className="mt-2">
                        <div className="flex items-center gap-1.5 text-xs text-[#1E352D] font-semibold tabular-nums">
                          <Scale className="w-3.5 h-3.5 text-[#647B72] shrink-0" />
                          <span>
                            {v.currentLoadKg.toLocaleString('id-ID')} / {v.capacityKg.toLocaleString('id-ID')} kg (
                            {loadPercent}%)
                          </span>
                        </div>
                        <div className="w-full bg-[#E5ECE9] h-[7px] rounded-full overflow-hidden mt-1">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              loadPercent > 80
                                ? 'bg-[#EF4444]'
                                : loadPercent > 50
                                ? 'bg-[#F59E0B]'
                                : 'bg-[#0FA968]'
                            }`}
                            style={{ width: `${loadPercent}%` }}
                          />
                        </div>
                      </div>

                      {/* Row 4: Fuel & Odometer */}
                      <div className="flex items-center gap-3 mt-2 text-xs text-[#4C635A] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Fuel className="w-3.5 h-3.5 text-[#029459] shrink-0" />
                          <span>BBM</span>
                          <strong className="text-[#0E1E19]">{v.fuelPercent}%</strong>
                        </span>
                        <span className="text-[#CBD8D2]" aria-hidden="true">
                          |
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                          <strong className="text-[#0E1E19]">{v.odometerKm.toLocaleString('id-ID')} km</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ======================== TAB 2: PETUGAS ======================== */}
      {activeTab === 'STAFF' && (
        <div className="space-y-4">
          {/* 3-Column Interactive Attendance Summary Strip */}
          <div className="bg-white rounded-2xl border border-[#E2EBE7] p-2.5 sm:p-3 shadow-[0_2px_10px_rgba(10,36,24,0.03)] grid grid-cols-3 divide-x divide-[#E8F0EC]">
            <button
              type="button"
              onClick={() => setStaffFilter((prev) => (prev === 'ON_DUTY' ? 'ALL' : 'ON_DUTY'))}
              className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
                staffFilter === 'ON_DUTY' ? 'bg-[#FFF8E8] ring-1 ring-[#F59E0B]/40' : 'hover:bg-[#FAFDFB]'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-[#FFF6E0] text-[#D97706] flex items-center justify-center shrink-0">
                <Truck className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">
                  {staffCounts.onDuty}
                </div>
                <div className="text-[11px] font-medium text-[#546B62] truncate">Bertugas</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStaffFilter((prev) => (prev === 'PRESENT' ? 'ALL' : 'PRESENT'))}
              className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
                staffFilter === 'PRESENT' ? 'bg-[#ECFBF3] ring-1 ring-[#029459]/40' : 'hover:bg-[#FAFDFB]'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">
                  {staffCounts.present}
                </div>
                <div className="text-[11px] font-medium text-[#546B62] truncate">Hadir</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStaffFilter((prev) => (prev === 'LEAVE' ? 'ALL' : 'LEAVE'))}
              className={`flex items-center justify-center sm:justify-start gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer text-left ${
                staffFilter === 'LEAVE' ? 'bg-[#F1F5F3] ring-1 ring-[#64748B]/35' : 'hover:bg-[#FAFDFB]'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-[#F1F5F3] text-[#475569] flex items-center justify-center shrink-0">
                <Calendar className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-extrabold text-[#0E1E19] leading-tight tabular-nums">
                  {staffCounts.leave}
                </div>
                <div className="text-[11px] font-medium text-[#546B62] truncate">Cuti</div>
              </div>
            </button>
          </div>

          {/* Search & + Petugas Action Row */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#6A8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Cari nama petugas"
                className="w-full h-9 sm:h-10 bg-white border border-[#D4E1DC] focus:border-[#029459] focus:ring-2 focus:ring-[#029459]/15 rounded-xl pl-9 pr-8 text-xs sm:text-sm text-[#0E1E19] placeholder:text-[#7D9289] outline-none transition"
              />
              {staffSearch && (
                <button
                  type="button"
                  onClick={() => setStaffSearch('')}
                  aria-label="Hapus pencarian petugas"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7D9289] hover:text-[#0E1E19] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {isFleetManager && (
              <button
                type="button"
                onClick={openAddCollector}
                className="h-9 sm:h-10 px-3.5 sm:px-4 bg-[#029459] hover:bg-[#027A48] active:scale-[0.98] text-white rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_2px_8px_rgba(2,148,89,0.24)] transition cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Petugas</span>
              </button>
            )}
          </div>

          {/* Compact Field Staff List Card */}
          <div className="bg-white rounded-2xl border border-[#E2EBE7] shadow-[0_2px_10px_rgba(10,36,24,0.03)] overflow-visible">
            <div className="px-4 py-3.5 border-b border-[#EDF3F0] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#224638]" />
                <h2 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight">Petugas Lapangan</h2>
                <span className="text-xs font-bold text-[#046E42] bg-[#DDF7E9] px-2.5 py-0.5 rounded-full tabular-nums">
                  {filteredCollectors.length}
                </span>
              </div>

              {staffFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setStaffFilter('ALL')}
                  className="text-xs font-semibold text-[#029459] hover:underline cursor-pointer"
                >
                  Tampilkan semua
                </button>
              )}
            </div>

            {filteredCollectors.length === 0 ? (
              <div className="p-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-[#ECFBF3] text-[#029459] flex items-center justify-center mx-auto mb-3">
                  <Users className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-[#0E1E19]">Petugas tidak ditemukan</p>
                <p className="text-xs text-[#647B72] mt-1">
                  Ubah kata kunci pencarian atau reset filter kehadiran.
                </p>
                {(staffSearch || staffFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setStaffSearch('');
                      setStaffFilter('ALL');
                    }}
                    className="mt-3 px-4 py-2 rounded-xl bg-[#ECFBF3] text-[#046E42] text-xs font-bold cursor-pointer"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 divide-y divide-[#EDF3F0] xl:divide-y-0">
                {filteredCollectors.map((c, idx) => {
                  const assignedVeh = vehicles.find((v) => v.id === c.vehicleId);
                  const attMeta = getAttendanceMeta(c.attendanceStatus);
                  const avatarPalette = AVATAR_PALETTES[idx % AVATAR_PALETTES.length];
                  const isMenuOpen = openStaffMenuId === c.id;

                  return (
                    <div
                      key={c.id}
                      className={`px-3.5 sm:px-4 py-3 flex items-center gap-3 hover:bg-[#F9FCFB] transition xl:border-b xl:border-[#EDF3F0] ${
                        idx % 2 === 0 ? 'xl:border-r xl:border-[#EDF3F0]' : ''
                      } ${!c.active ? 'opacity-65' : ''}`}
                    >
                      {/* Initials Avatar */}
                      <button
                        type="button"
                        onClick={() => setDetailCollector(c)}
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-sm shrink-0 cursor-pointer transition hover:scale-[1.03] ${avatarPalette}`}
                        aria-label={`Detail ${c.name}`}
                      >
                        {getInitials(c.name)}
                      </button>

                      {/* Middle Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => setDetailCollector(c)}
                            className="text-[15px] font-bold text-[#0E1E19] hover:text-[#029459] transition truncate text-left cursor-pointer leading-snug"
                          >
                            {c.name}
                          </button>
                          {!c.active && (
                            <span className="text-[10px] font-bold text-[#BE123C] bg-[#FFE4E6] px-1.5 py-0.5 rounded shrink-0">
                              Nonaktif
                            </span>
                          )}
                          <span className="hidden md:inline-flex items-center gap-1 text-[11px] text-[#7A9087] shrink-0">
                            <Phone className="w-3 h-3" />
                            {c.phone}
                          </span>
                        </div>

                        {/* Metadata inline strip: Plate | Completed | Rating */}
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[12px] text-[#546B62] mt-0.5 tabular-nums">
                          <span className="inline-flex items-center gap-1 font-medium text-[#374E46]">
                            <Truck className="w-3.5 h-3.5 text-[#70867D] shrink-0" />
                            <span>{assignedVeh ? assignedVeh.plateNumber : 'Cadangan'}</span>
                          </span>
                          <span className="text-[#CBD8D2]" aria-hidden="true">
                            |
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Home className="w-3.5 h-3.5 text-[#70867D] shrink-0" />
                            <span>{c.completedTodayCount} rumah</span>
                          </span>
                          <span className="text-[#CBD8D2]" aria-hidden="true">
                            |
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#1E352D]">
                            <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B] shrink-0" />
                            <span>{c.rating.toFixed(1).replace('.', ',')}</span>
                          </span>
                        </div>
                      </div>

                      {/* Right Status Pill & Overflow Menu */}
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`min-w-[68px] text-center text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${attMeta.badgeClass}`}
                        >
                          {attMeta.label}
                        </span>

                        <div className="relative">
                          <button
                            type="button"
                            aria-label={`Opsi petugas ${c.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenVehMenuId(null);
                              setOpenStaffMenuId(isMenuOpen ? null : c.id);
                            }}
                            className="w-8 h-8 -mr-1.5 rounded-lg flex items-center justify-center text-[#5D736A] hover:text-[#0E1E19] hover:bg-[#EFF5F2] transition cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {isMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-9 z-30 w-48 bg-white rounded-xl border border-[#DCE8E2] shadow-xl py-1.5 text-xs font-semibold text-[#1E352D] animate-fadeIn"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenStaffMenuId(null);
                                  setDetailCollector(c);
                                }}
                                className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#5D736A]" />
                                <span>Detail & Kontak</span>
                              </button>

                              <a
                                href={`tel:${c.phone.replace(/[^0-9+]/g, '')}`}
                                className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 text-[#1E352D]"
                              >
                                <Phone className="w-3.5 h-3.5 text-[#029459]" />
                                <span>Telepon Petugas</span>
                              </a>

                              {isFleetManager && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditCollector(c)}
                                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5 text-[#029459]" />
                                    <span>Edit Petugas</span>
                                  </button>
                                  <div className="my-1 border-t border-[#EDF3F0]" />
                                  <div className="px-3.5 py-1 text-[10px] font-bold text-[#7A9087]">
                                    Ubah Kehadiran
                                  </div>
                                  {c.attendanceStatus !== 'ON_DUTY' && (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickAttendance(c, 'ON_DUTY')}
                                      className="w-full px-3.5 py-1.5 text-left hover:bg-[#FFF8E8] text-[#9A5B13] cursor-pointer"
                                    >
                                      • Set Bertugas
                                    </button>
                                  )}
                                  {c.attendanceStatus !== 'PRESENT' && (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickAttendance(c, 'PRESENT')}
                                      className="w-full px-3.5 py-1.5 text-left hover:bg-[#ECFBF3] text-[#046E42] cursor-pointer"
                                    >
                                      • Set Hadir
                                    </button>
                                  )}
                                  {c.attendanceStatus !== 'LEAVE' && (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickAttendance(c, 'LEAVE')}
                                      className="w-full px-3.5 py-1.5 text-left hover:bg-[#F1F5F3] text-[#475569] cursor-pointer"
                                    >
                                      • Set Cuti
                                    </button>
                                  )}
                                  <div className="my-1 border-t border-[#EDF3F0]" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenStaffMenuId(null);
                                      setDeleteConfirmCol(c);
                                    }}
                                    className="w-full px-3.5 py-2 text-left hover:bg-[#FFF1F2] text-[#BE123C] flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hapus Petugas</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================== DETAIL MODALS ======================== */}
      {detailVehicle && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setDetailVehicle(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 shadow-2xl animate-fadeIn max-h-[88vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF3F0]">
              <div>
                <h3 className="text-base font-extrabold text-[#0E1E19]">{detailVehicle.name}</h3>
                <p className="text-xs text-[#5D736A] mt-0.5">
                  {detailVehicle.plateNumber} · {detailVehicle.type}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailVehicle(null)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-4 bg-[#F7FBFA] border border-[#E6EFEA] rounded-2xl p-3">
              <div className="w-24 h-20 shrink-0">
                <VehicleIllustration vehicle={detailVehicle} />
              </div>
              <div className="space-y-1 text-xs">
                <span
                  className={`inline-block font-bold px-2.5 py-0.5 rounded-full ${
                    getVehicleStatusMeta(detailVehicle.status).badgeClass
                  }`}
                >
                  {getVehicleStatusMeta(detailVehicle.status).label}
                </span>
                <div className="text-[#283E36] font-semibold">
                  Pengemudi: {detailVehicle.driverName || 'Belum ditugaskan'}
                </div>
                <div className="text-[#029459] font-semibold">GPS Terkoneksi</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 mt-4 text-center tabular-nums">
              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA]">
                <div className="text-[11px] text-[#647B72]">Muatan</div>
                <div className="text-sm font-extrabold text-[#0E1E19] mt-0.5">
                  {detailVehicle.currentLoadKg} / {detailVehicle.capacityKg} kg
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA]">
                <div className="text-[11px] text-[#647B72]">BBM</div>
                <div className="text-sm font-extrabold text-[#0E1E19] mt-0.5">{detailVehicle.fuelPercent}%</div>
              </div>
              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA]">
                <div className="text-[11px] text-[#647B72]">Odometer</div>
                <div className="text-sm font-extrabold text-[#0E1E19] mt-0.5">
                  {detailVehicle.odometerKm.toLocaleString('id-ID')} km
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailVehicle(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
              >
                Tutup
              </button>
              {isFleetManager && (
                <button
                  type="button"
                  onClick={() => openEditVehicle(detailVehicle)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#029459] hover:bg-[#027A48] text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Armada</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {detailCollector && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setDetailCollector(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 shadow-2xl animate-fadeIn max-h-[88vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EDF3F0]">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#D8F5E5] text-[#0E6A42] font-extrabold text-sm flex items-center justify-center shrink-0">
                  {getInitials(detailCollector.name)}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#0E1E19]">{detailCollector.name}</h3>
                  <p className="text-xs text-[#5D736A] flex items-center gap-1 mt-0.5">
                    <Phone className="w-3 h-3" />
                    <span>{detailCollector.phone}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailCollector(null)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 mt-4 text-xs">
              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA]">
                <span className="text-[11px] text-[#647B72] block">Kehadiran</span>
                <span
                  className={`inline-block mt-1 font-bold px-2.5 py-0.5 rounded-full ${
                    getAttendanceMeta(detailCollector.attendanceStatus).badgeClass
                  }`}
                >
                  {getAttendanceMeta(detailCollector.attendanceStatus).label}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA]">
                <span className="text-[11px] text-[#647B72] block">Armada Ditugaskan</span>
                <strong className="text-[#0E1E19] mt-1 block">
                  {vehicles.find((v) => v.id === detailCollector.vehicleId)?.plateNumber || 'Cadangan'}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA] tabular-nums">
                <span className="text-[11px] text-[#647B72] block">Pickup Hari Ini</span>
                <strong className="text-[#029459] mt-1 block">{detailCollector.completedTodayCount} rumah</strong>
              </div>
              <div className="p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA] tabular-nums">
                <span className="text-[11px] text-[#647B72] block">Rating & Status</span>
                <strong className="text-[#0E1E19] mt-1 inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  <span>{detailCollector.rating.toFixed(1).replace('.', ',')}</span>
                  <span className="text-[#647B72] font-medium">
                    · {detailCollector.active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </strong>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <a
                href={`tel:${detailCollector.phone.replace(/[^0-9+]/g, '')}`}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#ECFBF3] text-[#046E42] inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Hubungi</span>
              </a>
              {isFleetManager && (
                <button
                  type="button"
                  onClick={() => openEditCollector(detailCollector)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#029459] hover:bg-[#027A48] text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Petugas</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================== ADD / EDIT VEHICLE MODAL ======================== */}
      {vehModalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setVehModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF3F0]">
              <h3 className="text-base font-extrabold text-[#0E1E19]">
                {editingVeh ? `Edit Armada: ${editingVeh.plateNumber}` : 'Tambah Armada Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setVehModalOpen(false)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVehicle} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Nomor Polisi / Plat</label>
                  <input
                    type="text"
                    required
                    value={vehPlate}
                    onChange={(e) => setVehPlate(e.target.value)}
                    placeholder="D 4451 SKM"
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Status Operasional</label>
                  <select
                    value={vehStatus}
                    onChange={(e) => setVehStatus(e.target.value as VehicleStatus)}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-2.5 font-semibold outline-none"
                  >
                    <option value="AVAILABLE">Tersedia (AVAILABLE)</option>
                    <option value="ON_ROUTE">Beroperasi (ON_ROUTE)</option>
                    <option value="ASSIGNED">Ditugaskan (ASSIGNED)</option>
                    <option value="FULL">Muatan Penuh (FULL)</option>
                    <option value="MAINTENANCE">Servis (MAINTENANCE)</option>
                    <option value="BROKEN">Rusak (BROKEN)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#283E36] block mb-1">Nama / Unit Armada</label>
                <input
                  type="text"
                  required
                  value={vehName}
                  onChange={(e) => setVehName(e.target.value)}
                  placeholder="Viar Karya 200 - Unit 04"
                  className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Tipe Kendaraan</label>
                  <select
                    value={vehType}
                    onChange={(e) => setVehType(e.target.value as Vehicle['type'])}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-2.5 outline-none"
                  >
                    <option value="Motor Roda Tiga">Motor Roda Tiga</option>
                    <option value="Pick-up">Pick-up</option>
                    <option value="Dump Truck">Dump Truck</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Driver / Sopir</label>
                  <input
                    type="text"
                    value={vehDriver}
                    onChange={(e) => setVehDriver(e.target.value)}
                    placeholder="Nama Petugas"
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Kapasitas Bak (kg)</label>
                  <input
                    type="number"
                    min={50}
                    required
                    value={vehCapacity}
                    onChange={(e) => setVehCapacity(Number(e.target.value) || 0)}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 font-bold tabular-nums outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Muatan Saat Ini (kg)</label>
                  <input
                    type="number"
                    min={0}
                    value={vehLoad}
                    onChange={(e) => setVehLoad(Number(e.target.value) || 0)}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 font-bold tabular-nums outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">BBM / Baterai (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={vehFuel}
                    onChange={(e) => setVehFuel(Number(e.target.value) || 0)}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 font-bold tabular-nums outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Odometer (km)</label>
                  <input
                    type="number"
                    min={0}
                    value={vehOdo}
                    onChange={(e) => setVehOdo(Number(e.target.value) || 0)}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 font-bold tabular-nums outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EDF3F0]">
                <button
                  type="button"
                  onClick={() => setVehModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#029459] hover:bg-[#027A48] text-white cursor-pointer"
                >
                  {editingVeh ? 'Simpan Perubahan' : 'Tambahkan Armada'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================== DELETE VEHICLE CONFIRM ======================== */}
      {deleteConfirmVeh && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDeleteConfirmVeh(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn"
          >
            <h3 className="text-sm font-extrabold text-[#0E1E19]">Hapus Armada Kendaraan?</h3>
            <p className="text-xs text-[#546B62] mt-1.5">
              Yakin ingin menghapus armada <strong>{deleteConfirmVeh.plateNumber}</strong> ({deleteConfirmVeh.name})?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmVeh(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteVehicle(deleteConfirmVeh.id);
                  triggerToast(`Armada ${deleteConfirmVeh.plateNumber} berhasil dihapus.`);
                  setDeleteConfirmVeh(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#E11D48] hover:bg-[#BE123C] text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================== ADD / EDIT COLLECTOR MODAL ======================== */}
      {colModalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setColModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF3F0]">
              <h3 className="text-base font-extrabold text-[#0E1E19]">
                {editingCol ? `Edit Petugas: ${editingCol.name}` : 'Tambah Petugas Pengangkut'}
              </h3>
              <button
                type="button"
                onClick={() => setColModalOpen(false)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCollector} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-bold text-[#283E36] block mb-1">Nama Petugas</label>
                <input
                  type="text"
                  required
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="Asep Supriatna"
                  className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-[#283E36] block mb-1">Nomor HP / WhatsApp</label>
                <input
                  type="text"
                  required
                  value={colPhone}
                  onChange={(e) => setColPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Kehadiran</label>
                  <select
                    value={colAttendance}
                    onChange={(e) => setColAttendance(e.target.value as Collector['attendanceStatus'])}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-2.5 font-semibold outline-none"
                  >
                    <option value="PRESENT">Hadir (PRESENT)</option>
                    <option value="ON_DUTY">Bertugas (ON_DUTY)</option>
                    <option value="LEAVE">Cuti (LEAVE)</option>
                    <option value="OFF">Libur (OFF)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Penugasan Armada</label>
                  <select
                    value={colVehicleId}
                    onChange={(e) => setColVehicleId(e.target.value)}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-2.5 outline-none"
                  >
                    <option value="">Cadangan (Tanpa Unit)</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plateNumber} - {getVehicleDisplayName(v.name)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={colActive}
                  onChange={(e) => setColActive(e.target.checked)}
                  className="rounded text-[#029459] focus:ring-[#029459]"
                />
                <span className="font-semibold text-[#283E36]">Petugas Aktif Bertugas</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EDF3F0]">
                <button
                  type="button"
                  onClick={() => setColModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#029459] hover:bg-[#027A48] text-white cursor-pointer"
                >
                  {editingCol ? 'Simpan Perubahan' : 'Tambahkan Petugas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================== DELETE COLLECTOR CONFIRM ======================== */}
      {deleteConfirmCol && (
        <div
          className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDeleteConfirmCol(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn"
          >
            <h3 className="text-sm font-extrabold text-[#0E1E19]">Hapus Data Petugas?</h3>
            <p className="text-xs text-[#546B62] mt-1.5">
              Hapus petugas <strong>{deleteConfirmCol.name}</strong> dari daftar petugas lapangan TPS 3R?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmCol(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteCollector(deleteConfirmCol.id);
                  triggerToast(`Petugas ${deleteConfirmCol.name} berhasil dihapus.`);
                  setDeleteConfirmCol(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#E11D48] hover:bg-[#BE123C] text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
