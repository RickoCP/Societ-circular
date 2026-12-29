/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ProcessingBatch, ProcessingMethod, WasteType, WeighingRecord } from '../types';
import {
  ArrowRight,
  Bug,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  Factory,
  Layers,
  Leaf,
  Pencil,
  Plus,
  Recycle,
  Scale,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Truck,
  Weight,
  X,
} from 'lucide-react';

type TpsSectionTab = 'timbang' | 'batch' | 'residu';

function getMethodDisplay(method: ProcessingMethod): {
  title: string;
  iconBg: string;
  iconText: string;
  icon: 'leaf' | 'bug' | 'recycle';
} {
  switch (method) {
    case 'COMPOST_AEROBIC':
      return {
        title: 'Kompos Aerobik',
        iconBg: 'bg-[#e6f9ef]',
        iconText: 'text-[#047857]',
        icon: 'leaf',
      };
    case 'MAGGOT_BSF':
      return {
        title: 'Maggot BSF',
        iconBg: 'bg-[#fef3d6]',
        iconText: 'text-[#a16207]',
        icon: 'bug',
      };
    case 'SHREDDING':
      return {
        title: 'Pencacahan Plastik',
        iconBg: 'bg-[#e6f2ff]',
        iconText: 'text-[#2563eb]',
        icon: 'recycle',
      };
    case 'RESIDUE_BALING':
    default:
      return {
        title: 'Pemadatan Residu',
        iconBg: 'bg-slate-100',
        iconText: 'text-slate-700',
        icon: 'recycle',
      };
  }
}

function getWasteTypeLabel(wasteType: WasteType): string {
  switch (wasteType) {
    case 'ORGANIC':
      return 'Organik';
    case 'RECYCLABLE':
      return 'Anorganik';
    case 'RESIDUE':
      return 'Residu';
    case 'B3_SPECIAL':
      return 'B3 / Khusus';
  }
}

export const TpsOperationsView: React.FC = () => {
  const {
    currentUser,
    vehicles,
    collectors,
    batches,
    weighings,
    residueTransfers,
    inventory,
    recordTruckWeighing,
    updateTruckWeighing,
    deleteTruckWeighing,
    startProcessingBatch,
    updateProcessingBatch,
    harvestProcessingBatch,
    deleteProcessingBatch,
    transferResidueToTpa,
  } = useApp();

  const isOperator = ['TPS_OPERATOR', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);

  const timbangRef = useRef<HTMLElement>(null);
  const batchRef = useRef<HTMLElement>(null);
  const residuRef = useRef<HTMLElement>(null);

  const [activeTab, setActiveTab] = useState<TpsSectionTab>('timbang');
  const [showAllBatches, setShowAllBatches] = useState(false);

  // Weighing Scale Form State
  const [selectedPlate, setSelectedPlate] = useState(vehicles[0]?.plateNumber || 'D 3341 SKM');
  const [selectedCollector, setSelectedCollector] = useState(collectors[0]?.name || 'Budi Santoso');
  const [selectedZone, setSelectedZone] = useState('Barat (RW 02)');
  const [selectedWasteType, setSelectedWasteType] = useState<WasteType>('ORGANIC');
  const [grossWeightInput, setGrossWeightInput] = useState<number>(560);
  const [tareWeightInput, setTareWeightInput] = useState<number>(210);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modals
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showSopModal, setShowSopModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [selectedBatchDetail, setSelectedBatchDetail] = useState<ProcessingBatch | null>(null);

  // Settings state
  const [defaultTareKg, setDefaultTareKg] = useState<number>(210);
  const [lprAutoFill, setLprAutoFill] = useState<boolean>(true);

  // Edit Weighing Modal
  const [editingWeighing, setEditingWeighing] = useState<WeighingRecord | null>(null);
  const [editWeighPlate, setEditWeighPlate] = useState('');
  const [editWeighCollector, setEditWeighCollector] = useState('');
  const [editWeighWaste, setEditWeighWaste] = useState<WasteType>('ORGANIC');
  const [editWeighGross, setEditWeighGross] = useState(0);
  const [editWeighTare, setEditWeighTare] = useState(0);

  // New / Edit Batch Modal State
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState<ProcessingBatch | null>(null);
  const [batchMethod, setBatchMethod] = useState<ProcessingMethod>('COMPOST_AEROBIC');
  const [batchInputKg, setBatchInputKg] = useState<number>(1000);
  const [batchNotes, setBatchNotes] = useState('');
  const [batchFinishDate, setBatchFinishDate] = useState('');

  // Harvest Batch State
  const [harvestingBatchId, setHarvestingBatchId] = useState<string | null>(null);
  const [harvestOutputKg, setHarvestOutputKg] = useState<number>(450);
  const [harvestResidueKg, setHarvestResidueKg] = useState<number>(80);

  // Residue Transfer Modal State
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferWeightKg, setTransferWeightKg] = useState<number>(500);
  const [transferVehiclePlate, setTransferVehiclePlate] = useState(
    vehicles.find((v) => v.type === 'Dump Truck')?.plateNumber || vehicles[0]?.plateNumber || 'D 9001 SKM'
  );
  const [transferDestination, setTransferDestination] = useState('TPA Sarimukti');
  const [transferNotes, setTransferNotes] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 5000);
  };

  // Dynamic Bunker Residu & Ratio Calculation from weighings (RESIDUE), batches (residueKg), and transfers
  const { bunkerResidueKg, residueRatioPercent, totalOrganicKg, totalRecyclableKg } = useMemo(() => {
    const weighingResidue = weighings
      .filter((w) => w.wasteType === 'RESIDUE')
      .reduce((sum, w) => sum + w.netKg, 0);
    const batchResidue = batches.reduce((sum, b) => sum + b.residueKg, 0);
    const transferred = residueTransfers.reduce((sum, t) => sum + t.weightKg, 0);
    const currentBunker = Math.max(0, weighingResidue + batchResidue - transferred);

    const organicWeighed = weighings
      .filter((w) => w.wasteType === 'ORGANIC')
      .reduce((sum, w) => sum + w.netKg, 0);
    const organicBatchOutput = batches
      .filter((b) => b.method === 'COMPOST_AEROBIC' || b.method === 'MAGGOT_BSF')
      .reduce((sum, b) => sum + (b.outputKg || b.inputKg * 0.4), 0);
    const orgTotal = Math.round(organicWeighed + organicBatchOutput);

    const recInventory = inventory
      .filter(
        (i) =>
          i.category === 'PLASTIC' ||
          i.category === 'PAPER' ||
          i.category === 'METAL' ||
          i.category === 'GLASS'
      )
      .reduce((sum, i) => sum + i.currentStockKg, 0);
    const recWeighed = weighings
      .filter((w) => w.wasteType === 'RECYCLABLE')
      .reduce((sum, w) => sum + w.netKg, 0);
    const recTotal = Math.round(recInventory + recWeighed);

    const grandTotal = orgTotal + recTotal + currentBunker;
    const ratio = grandTotal > 0 ? ((currentBunker / grandTotal) * 100).toFixed(1) : '0.0';

    return {
      bunkerResidueKg: currentBunker,
      residueRatioPercent: ratio,
      totalOrganicKg: orgTotal,
      totalRecyclableKg: recTotal,
    };
  }, [weighings, batches, residueTransfers, inventory]);

  const calculatedNetKg = Math.max(0, grossWeightInput - tareWeightInput);

  const visibleBatches = useMemo(() => {
    if (showAllBatches || activeTab === 'batch') return batches;
    return batches.slice(0, 3);
  }, [batches, showAllBatches, activeTab]);

  const handleTabSelect = (tab: TpsSectionTab) => {
    setActiveTab(tab);
    if (tab === 'timbang') {
      timbangRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (tab === 'batch') {
      setShowAllBatches(true);
      batchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (tab === 'residu') {
      residuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleWeighSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOperator) return;
    recordTruckWeighing({
      vehiclePlate: selectedPlate,
      collectorName: selectedCollector,
      routeZone: selectedZone,
      wasteType: selectedWasteType,
      grossKg: grossWeightInput,
      tareKg: tareWeightInput,
    });

    showToast(
      `Penimbangan armada ${selectedPlate} tersimpan! Netto ${calculatedNetKg} kg (${getWasteTypeLabel(
        selectedWasteType
      )}).`
    );
  };

  const openEditWeighingModal = (w: WeighingRecord) => {
    setEditingWeighing(w);
    setEditWeighPlate(w.vehiclePlate);
    setEditWeighCollector(w.collectorName);
    setEditWeighWaste(w.wasteType);
    setEditWeighGross(w.grossKg);
    setEditWeighTare(w.tareKg);
  };

  const handleSaveWeighingEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWeighing || !isOperator) return;
    updateTruckWeighing(editingWeighing.id, {
      vehiclePlate: editWeighPlate,
      collectorName: editWeighCollector,
      wasteType: editWeighWaste,
      grossKg: editWeighGross,
      tareKg: editWeighTare,
    });
    setEditingWeighing(null);
    showToast('Catatan timbangan truk berhasil diperbarui.');
  };

  const openNewBatchModal = () => {
    setEditingBatch(null);
    setBatchMethod('COMPOST_AEROBIC');
    setBatchInputKg(1000);
    setBatchNotes('');
    setBatchFinishDate(new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString().split('T')[0]);
    setShowBatchModal(true);
  };

  const openEditBatchModal = (b: ProcessingBatch) => {
    setSelectedBatchDetail(null);
    setEditingBatch(b);
    setBatchMethod(b.method);
    setBatchInputKg(b.inputKg);
    setBatchNotes(b.notes);
    setBatchFinishDate(b.estimatedFinishDate);
    setShowBatchModal(true);
  };

  const handleSaveBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOperator) return;
    if (editingBatch) {
      updateProcessingBatch(editingBatch.id, {
        method: batchMethod,
        inputKg: batchInputKg,
        notes: batchNotes,
        estimatedFinishDate: batchFinishDate,
      });
      setShowBatchModal(false);
      setEditingBatch(null);
      showToast(`Batch ${editingBatch.code} berhasil diperbarui.`);
    } else {
      startProcessingBatch({
        method: batchMethod,
        inputKg: batchInputKg,
        notes: batchNotes || `Batch baru ${getMethodDisplay(batchMethod).title}`,
      });
      setShowBatchModal(false);
      showToast(
        `Batch ${getMethodDisplay(batchMethod).title} berhasil dimulai dengan input ${batchInputKg} kg.`
      );
    }
  };

  const handleConfirmHarvest = (batchId: string) => {
    if (!isOperator) return;
    harvestProcessingBatch(batchId, harvestOutputKg, harvestResidueKg);
    setHarvestingBatchId(null);
    setSelectedBatchDetail(null);
    showToast(
      `Batch berhasil dipanen! Output ${harvestOutputKg} kg dan residu ${harvestResidueKg} kg.`
    );
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOperator) return;
    const weight = Math.min(transferWeightKg, bunkerResidueKg || transferWeightKg);
    transferResidueToTpa({
      weightKg: weight,
      vehiclePlate: transferVehiclePlate,
      destinationTpa: transferDestination,
      notes: transferNotes,
    });
    setShowTransferModal(false);
    setTransferNotes('');
    showToast(
      `${weight.toLocaleString('id-ID')} kg residu ditransfer ke ${transferDestination} (${transferVehiclePlate}).`
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Toast Notice */}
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
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap min-w-0">
          <h1 className="text-[20px] sm:text-[30px] font-extrabold text-slate-950 tracking-tight leading-none">
            Operasional TPS 3R
          </h1>
          {isOperator ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#d7f7e6] text-[#047857] text-[11.5px] sm:text-[12px] font-bold leading-none whitespace-nowrap">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Mode Operasional</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-200/80 text-slate-700 text-[11.5px] sm:text-[12px] font-bold leading-none whitespace-nowrap">
              <Eye className="w-3.5 h-3.5" />
              <span>Mode Pantau</span>
            </span>
          )}
          <span
            title="Jika SOCIET Carbon aktif, data penimbangan dan panen terhubung ke outbox traceability (bukan klaim kredit resmi)."
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/80 text-teal-800 text-[11px] font-semibold leading-none whitespace-nowrap"
          >
            <Leaf className="w-3 h-3" />
            <span>Outbox Traceability Carbon</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowSettingsModal(true)}
          title="Pengaturan Fasilitas TPS 3R"
          aria-label="Pengaturan Fasilitas TPS 3R"
          className="w-11 h-11 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.06)] flex items-center justify-center text-slate-800 transition cursor-pointer shrink-0"
        >
          <Settings className="w-5 h-5 stroke-[1.9]" />
        </button>
      </div>

      {/* 3-Tab Segmented Navigation Pill Bar */}
      <div
        role="tablist"
        aria-label="Bagian Operasional TPS 3R"
        className="bg-white rounded-2xl border border-slate-200/85 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-1 grid grid-cols-3 items-center"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'timbang'}
          onClick={() => handleTabSelect('timbang')}
          className={`min-h-[42px] py-2 px-3 rounded-xl text-[14px] font-extrabold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap ${
            activeTab === 'timbang'
              ? 'bg-[#029459] text-white shadow-xs'
              : 'text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Scale className="w-4 h-4 shrink-0" />
          <span>Timbang</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'batch'}
          onClick={() => handleTabSelect('batch')}
          className={`min-h-[42px] py-2 px-3 rounded-xl text-[14px] font-extrabold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap relative ${
            activeTab === 'batch'
              ? 'bg-[#029459] text-white shadow-xs'
              : 'text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>Batch</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'residu'}
          onClick={() => handleTabSelect('residu')}
          className={`min-h-[42px] py-2 px-3 rounded-xl text-[14px] font-extrabold flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap border-l ${
            activeTab === 'residu'
              ? 'bg-[#029459] text-white shadow-xs border-transparent'
              : activeTab === 'batch'
              ? 'text-slate-800 hover:bg-slate-50 border-transparent'
              : 'text-slate-800 hover:bg-slate-50 border-slate-200/80'
          }`}
        >
          <Truck className="w-4 h-4 shrink-0" />
          <span>Residu</span>
        </button>
      </div>

      {/* Main Responsive Grid: Single column on mobile matching screenshot; 12-col split on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Primary Column (Timbang + Bunker Residu on mobile, Left 7 cols on desktop) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Card 1: Jembatan Timbang */}
          <section
            ref={timbangRef}
            className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Weight className="w-5 h-5 text-[#028056] shrink-0" />
                <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight truncate">
                  Jembatan Timbang
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#d7f7e6] hover:bg-[#c0f0d8] text-[#047857] text-[12.5px] font-bold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Riwayat</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <form onSubmit={handleWeighSubmit} className="mt-4 space-y-4">
              {/* 2x2 Dropdown Grid */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-slate-500 mb-1">Armada</label>
                  <div className="relative">
                    <select
                      disabled={!isOperator}
                      value={selectedPlate}
                      onChange={(e) => {
                        const plate = e.target.value;
                        setSelectedPlate(plate);
                        if (lprAutoFill) {
                          const veh = vehicles.find((v) => v.plateNumber === plate);
                          if (veh?.driverName) setSelectedCollector(veh.driverName);
                        }
                      }}
                      className="w-full appearance-none bg-white border border-slate-200/90 rounded-xl px-3 py-2.5 pr-8 text-[13.5px] sm:text-[14px] font-extrabold text-slate-950 focus:outline-none focus:border-[#028056] disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer truncate"
                    >
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.plateNumber}>
                          {v.plateNumber}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-slate-500 mb-1">Pengemudi</label>
                  <div className="relative">
                    <select
                      disabled={!isOperator}
                      value={selectedCollector}
                      onChange={(e) => setSelectedCollector(e.target.value)}
                      className="w-full appearance-none bg-white border border-slate-200/90 rounded-xl px-3 py-2.5 pr-8 text-[13.5px] sm:text-[14px] font-extrabold text-slate-950 focus:outline-none focus:border-[#028056] disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer truncate"
                    >
                      {collectors.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-slate-500 mb-1">Zona asal</label>
                  <div className="relative">
                    <select
                      disabled={!isOperator}
                      value={selectedZone}
                      onChange={(e) => setSelectedZone(e.target.value)}
                      className="w-full appearance-none bg-white border border-slate-200/90 rounded-xl px-3 py-2.5 pr-8 text-[13.5px] sm:text-[14px] font-extrabold text-slate-950 focus:outline-none focus:border-[#028056] disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer truncate"
                    >
                      <option value="Barat (RW 02)">Barat (RW 02)</option>
                      <option value="Utara (RW 01)">Utara (RW 01)</option>
                      <option value="Timur (RW 03)">Timur (RW 03)</option>
                      <option value="Pusat Komersial">Pusat Komersial</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-slate-500 mb-1">Jenis sampah</label>
                  <div className="relative">
                    <select
                      disabled={!isOperator}
                      value={selectedWasteType}
                      onChange={(e) => setSelectedWasteType(e.target.value as WasteType)}
                      className="w-full appearance-none bg-white border border-slate-200/90 rounded-xl px-3 py-2.5 pr-8 text-[13.5px] sm:text-[14px] font-extrabold text-slate-950 focus:outline-none focus:border-[#028056] disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer truncate"
                    >
                      <option value="ORGANIC">Organik</option>
                      <option value="RECYCLABLE">Anorganik</option>
                      <option value="RESIDUE">Residu</option>
                      <option value="B3_SPECIAL">B3 / Khusus</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Weight Equation Strip: Gross - Tara = Netto */}
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                <div className="flex-1 bg-[#f8fafb] border border-slate-200/90 rounded-2xl px-2 py-2.5 text-center focus-within:border-[#028056] focus-within:bg-white transition">
                  <label
                    htmlFor="tps-gross-kg"
                    className="block text-[11.5px] font-medium text-slate-600 leading-tight"
                  >
                    Gross (kg)
                  </label>
                  <input
                    id="tps-gross-kg"
                    type="number"
                    min={1}
                    disabled={!isOperator}
                    value={grossWeightInput}
                    onChange={(e) => setGrossWeightInput(Number(e.target.value))}
                    className="w-full bg-transparent text-center text-[22px] sm:text-[26px] font-extrabold text-slate-950 tabular-nums focus:outline-none mt-0.5 disabled:text-slate-500"
                  />
                </div>

                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[#eef2f5] text-slate-600 flex items-center justify-center font-bold text-base shrink-0"
                >
                  −
                </span>

                <div className="flex-1 bg-[#f8fafb] border border-slate-200/90 rounded-2xl px-2 py-2.5 text-center focus-within:border-[#028056] focus-within:bg-white transition">
                  <label
                    htmlFor="tps-tare-kg"
                    className="block text-[11.5px] font-medium text-slate-600 leading-tight"
                  >
                    Tara (kg)
                  </label>
                  <input
                    id="tps-tare-kg"
                    type="number"
                    min={0}
                    disabled={!isOperator}
                    value={tareWeightInput}
                    onChange={(e) => setTareWeightInput(Number(e.target.value))}
                    className="w-full bg-transparent text-center text-[22px] sm:text-[26px] font-extrabold text-slate-950 tabular-nums focus:outline-none mt-0.5 disabled:text-slate-500"
                  />
                </div>

                <span
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[#eef2f5] text-slate-600 flex items-center justify-center font-bold text-base shrink-0"
                >
                  =
                </span>

                <div className="flex-1 bg-[#d7f7e6] border border-[#b3ebd0] rounded-2xl px-2 py-2.5 text-center">
                  <span className="block text-[11.5px] font-bold text-[#047857] leading-tight">
                    Netto (kg)
                  </span>
                  <div className="text-[22px] sm:text-[26px] font-extrabold text-[#023529] tabular-nums mt-0.5">
                    {calculatedNetKg}
                  </div>
                </div>
              </div>

              {/* Submit Button (Gated by isOperator) */}
              {isOperator ? (
                <button
                  type="submit"
                  className="w-full min-h-[44px] sm:min-h-[50px] py-3.5 px-4 rounded-2xl bg-[#029459] hover:bg-[#027d4b] active:scale-[0.99] text-white font-extrabold text-[15px] shadow-[0_6px_16px_rgba(2,148,89,0.22)] flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Simpan Penimbangan</span>
                </button>
              ) : (
                <div className="rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold px-3.5 py-2.5 text-center">
                  Mode pantau aktif — hanya Operator / Manajer TPS yang dapat menyimpan penimbangan.
                </div>
              )}
            </form>
          </section>

          {/* Card 2: Bunker Residu ke TPA (Shown directly below Timbang on mobile, and inside Right Column on lg desktop) */}
          <section
            ref={residuRef}
            className="lg:hidden rounded-[22px] bg-gradient-to-br from-[#520d21] via-[#4a0b1d] to-[#360715] text-white p-4 sm:p-5 shadow-[0_10px_24px_rgba(74,11,29,0.2)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Trash2 className="w-5 h-5 text-rose-100 shrink-0" />
                <h2 className="text-[16px] font-extrabold text-white tracking-tight truncate">
                  Bunker Residu ke TPA
                </h2>
              </div>

              <span className="bg-white/15 text-rose-100 text-[11.5px] font-bold px-3 py-1 rounded-full whitespace-nowrap shrink-0">
                Target residu &lt;20%
              </span>
            </div>

            <div className="mt-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[22px] sm:text-[30px] font-extrabold text-[#f9c6d0] tracking-tight leading-none tabular-nums">
                  {bunkerResidueKg.toLocaleString('id-ID')} kg
                </div>
                <div className="text-[11px] text-rose-200/80 font-medium mt-1 tabular-nums">
                  Rasio saat ini {residueRatioPercent}%
                </div>
              </div>

              <div className="w-px h-10 bg-white/20 shrink-0" />

              {isOperator ? (
                <button
                  type="button"
                  disabled={bunkerResidueKg <= 0}
                  onClick={() => {
                    setTransferWeightKg(Math.min(500, bunkerResidueKg));
                    setShowTransferModal(true);
                  }}
                  className={`px-4 py-2.5 rounded-xl text-[13.5px] font-extrabold flex items-center justify-center gap-2 border transition whitespace-nowrap shrink-0 ${
                    bunkerResidueKg > 0
                      ? 'bg-[#029459] hover:bg-[#027d4b] text-white border-emerald-300/60 shadow-md cursor-pointer'
                      : 'bg-white/10 text-white/40 border-white/15 cursor-not-allowed'
                  }`}
                >
                  <Truck className="w-4 h-4 shrink-0" />
                  <span>Transfer ke TPA</span>
                </button>
              ) : (
                <div className="text-right text-xs text-rose-100/90 font-semibold tabular-nums">
                  <div>Organik + Daur Ulang</div>
                  <div className="font-extrabold text-white">
                    {(totalOrganicKg + totalRecyclableKg).toLocaleString('id-ID')} kg
                  </div>
                </div>
              )}
            </div>

            {activeTab === 'residu' && (
              <div className="mt-3.5 pt-3 border-t border-white/15 text-xs text-rose-100/90 space-y-1.5">
                <div className="flex justify-between">
                  <span>Organik + Daur Ulang:</span>
                  <strong className="text-white tabular-nums">
                    {(totalOrganicKg + totalRecyclableKg).toLocaleString('id-ID')} kg
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Total Transfer ke TPA:</span>
                  <strong className="text-emerald-300 tabular-nums">
                    {residueTransfers.reduce((s, t) => s + t.weightKg, 0).toLocaleString('id-ID')} kg ({residueTransfers.length} rit)
                  </strong>
                </div>
              </div>
            )}
          </section>

          {/* Card 3: Batch Pengolahan */}
          <section
            ref={batchRef}
            className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-5 h-5 text-[#028056] shrink-0" />
                <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight truncate">
                  Batch Pengolahan
                </h2>
                <span className="bg-[#eef2f5] text-slate-700 text-[12px] font-extrabold px-2.5 py-0.5 rounded-full tabular-nums shrink-0">
                  {batches.length}
                </span>
              </div>

              {isOperator && (
                <button
                  type="button"
                  onClick={openNewBatchModal}
                  className="bg-[#029459] hover:bg-[#027d4b] text-white text-[13px] font-extrabold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Batch Baru</span>
                </button>
              )}
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              {visibleBatches.map((b) => {
                const display = getMethodDisplay(b.method);
                const isHarvested = b.status === 'HARVESTED';
                return (
                  <div
                    key={b.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2.5"
                  >
                    {/* Left: Icon + Title + Code/Input */}
                    <button
                      type="button"
                      onClick={() => setSelectedBatchDetail(b)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left group cursor-pointer"
                    >
                      <div
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${display.iconBg} ${display.iconText}`}
                      >
                        {display.icon === 'leaf' && <Leaf className="w-5 h-5" />}
                        {display.icon === 'bug' && <Bug className="w-5 h-5" />}
                        {display.icon === 'recycle' && <Recycle className="w-5 h-5" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-[14.5px] font-extrabold text-slate-950 group-hover:text-[#047857] transition leading-tight truncate">
                          {display.title}
                        </div>
                        <div className="text-[12px] text-slate-500 font-medium tabular-nums mt-0.5 truncate">
                          {b.code} • {b.inputKg.toLocaleString('id-ID')} kg
                        </div>
                      </div>
                    </button>

                    {/* Right: Status & Panen action or Output summary */}
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      {!isHarvested ? (
                        <>
                          <span className="bg-[#e6f0ff] text-[#1d4ed8] text-[11.5px] sm:text-[12px] font-bold px-2.5 sm:px-3 py-1 rounded-full whitespace-nowrap">
                            {b.status === 'MATURED' ? 'Matang' : 'Diproses'}
                          </span>
                          {isOperator && (
                            <button
                              type="button"
                              onClick={() => {
                                setHarvestOutputKg(Math.round(b.inputKg * 0.45));
                                setHarvestResidueKg(Math.round(b.inputKg * 0.1));
                                setHarvestingBatchId(b.id);
                              }}
                              className="bg-white hover:bg-[#e6f9ef] border border-[#029459] text-[#047857] text-[12px] font-bold px-2.5 sm:px-3 py-1 rounded-xl inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                            >
                              <Leaf className="w-3.5 h-3.5" />
                              <span>Panen</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="text-right">
                          <span className="inline-flex items-center gap-1 bg-[#d7f7e6] text-[#047857] text-[11.5px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Dipanen</span>
                          </span>
                          <div className="text-[11px] text-slate-500 font-medium tabular-nums mt-1 whitespace-nowrap">
                            Output {b.outputKg} kg • Residu {b.residueKg} kg
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedBatchDetail(b)}
                        aria-label={`Detail ${b.code}`}
                        className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {batches.length > 3 && (
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllBatches((prev) => !prev)}
                  className="text-xs font-bold text-[#047857] hover:text-[#026946] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {showAllBatches
                      ? 'Tampilkan ringkas (3 batch)'
                      : `Lihat semua batch (${batches.length})`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Right Column on Desktop (Bunker Residu + Metode Pengolahan & SOP + Quick Weighings Preview) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Desktop Bunker Residu Card */}
          <section className="hidden lg:block rounded-[22px] bg-gradient-to-br from-[#520d21] via-[#4a0b1d] to-[#360715] text-white p-5 shadow-[0_10px_24px_rgba(74,11,29,0.2)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Trash2 className="w-5 h-5 text-rose-100 shrink-0" />
                <h2 className="text-[16px] font-extrabold text-white tracking-tight truncate">
                  Bunker Residu ke TPA
                </h2>
              </div>

              <span className="bg-white/15 text-rose-100 text-[11.5px] font-bold px-3 py-1 rounded-full whitespace-nowrap shrink-0">
                Target residu &lt;20%
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[24px] sm:text-[30px] font-extrabold text-[#f9c6d0] tracking-tight leading-none tabular-nums">
                  {bunkerResidueKg.toLocaleString('id-ID')} kg
                </div>
                <div className="text-xs text-rose-200/80 font-medium mt-1.5 tabular-nums">
                  Rasio Residu Dinamis: <strong className="text-white">{residueRatioPercent}%</strong>
                </div>
              </div>

              <div className="w-px h-10 bg-white/20 shrink-0" />

              {isOperator && (
                <button
                  type="button"
                  disabled={bunkerResidueKg <= 0}
                  onClick={() => {
                    setTransferWeightKg(Math.min(500, bunkerResidueKg));
                    setShowTransferModal(true);
                  }}
                  className={`px-4 py-2.5 rounded-xl text-[13.5px] font-extrabold flex items-center justify-center gap-2 border transition whitespace-nowrap shrink-0 ${
                    bunkerResidueKg > 0
                      ? 'bg-[#029459] hover:bg-[#027d4b] text-white border-emerald-300/60 shadow-md cursor-pointer'
                      : 'bg-white/10 text-white/40 border-white/15 cursor-not-allowed'
                  }`}
                >
                  <Truck className="w-4 h-4 shrink-0" />
                  <span>Transfer ke TPA</span>
                </button>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-white/15 text-xs text-rose-100/85 space-y-1.5">
              <div className="flex justify-between">
                <span>Organik + Daur Ulang Terkelola</span>
                <strong className="text-white tabular-nums">
                  {(totalOrganicKg + totalRecyclableKg).toLocaleString('id-ID')} kg
                </strong>
              </div>
              {residueTransfers.length > 0 && (
                <div className="flex justify-between">
                  <span>Transfer terakhir ({residueTransfers[0].destinationTpa})</span>
                  <strong className="text-emerald-300 tabular-nums">
                    {residueTransfers[0].weightKg.toLocaleString('id-ID')} kg
                  </strong>
                </div>
              )}
            </div>
          </section>

          {/* Card 4: Metode Pengolahan & SOP Disclosure Row */}
          <button
            type="button"
            onClick={() => setShowSopModal(true)}
            className="w-full bg-white hover:bg-slate-50 active:scale-[0.99] rounded-2xl border border-slate-200/85 shadow-[0_2px_8px_rgba(15,23,42,0.04)] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#e6f9ef] text-[#047857] flex items-center justify-center shrink-0">
                <Leaf className="w-4.5 h-4.5" />
              </div>
              <div className="w-px h-6 bg-slate-200 shrink-0" />
              <div className="w-9 h-9 rounded-xl bg-[#fef3d6] text-[#a16207] flex items-center justify-center shrink-0">
                <Bug className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0 pl-1">
                <div className="text-[15px] font-extrabold text-slate-950 leading-tight truncate">
                  Metode Pengolahan &amp; SOP
                </div>
                <div className="text-[12.5px] text-slate-500 font-medium mt-0.5 truncate">
                  Kompos 21–30 hari • Maggot 12–14 hari
                </div>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
          </button>

          {/* Desktop Recent Weighings Summary Card */}
          <section className="hidden lg:block bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-950">
                Timbangan Terbaru ({weighings.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="text-xs font-bold text-[#047857] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Kelola semua</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {weighings.slice(0, 4).map((w) => (
                <div key={w.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-slate-900">{w.vehiclePlate}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {w.collectorName} • {getWasteTypeLabel(w.wasteType)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-[#047857] tabular-nums">{w.netKg} kg</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {new Date(w.weighedAt).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Modal Riwayat Penimbangan Truk */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-5 sm:p-6 shadow-2xl max-h-[88vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#028056]" />
                <div>
                  <h3 className="font-extrabold text-slate-950 text-base">
                    Riwayat Penimbangan Armada ({weighings.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Catatan lengkap Gross, Tara, dan Netto di jembatan timbang TPS 3R.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup riwayat penimbangan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[560px]">
                <thead className="bg-[#f4f7f9] text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                  <tr>
                    <th className="p-2.5 rounded-l-xl">Waktu</th>
                    <th className="p-2.5">Armada</th>
                    <th className="p-2.5">Pengemudi</th>
                    <th className="p-2.5">Kategori</th>
                    <th className="p-2.5 text-right">Gross</th>
                    <th className="p-2.5 text-right">Tara</th>
                    <th className="p-2.5 text-right">Netto</th>
                    {isOperator && <th className="p-2.5 text-right rounded-r-xl">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {weighings.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="p-2.5 text-slate-500 font-mono tabular-nums">
                        {new Date(w.weighedAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="p-2.5 font-mono font-bold text-slate-900">{w.vehiclePlate}</td>
                      <td className="p-2.5 text-slate-700">{w.collectorName}</td>
                      <td className="p-2.5 font-bold text-[#047857]">
                        {getWasteTypeLabel(w.wasteType)}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">{w.grossKg} kg</td>
                      <td className="p-2.5 text-right text-slate-400 tabular-nums">{w.tareKg} kg</td>
                      <td className="p-2.5 text-right font-extrabold text-[#047857] tabular-nums">
                        {w.netKg} kg
                      </td>
                      {isOperator && (
                        <td className="p-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditWeighingModal(w)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                              title="Edit Timbangan"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteTruckWeighing(w.id);
                                showToast(`Catatan timbangan ${w.vehiclePlate} dihapus.`);
                              }}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              title="Hapus Timbangan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Batch (Edit / Panen / Hapus) */}
      {selectedBatchDetail && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="text-[11px] font-mono font-bold text-slate-500">
                  {selectedBatchDetail.code}
                </div>
                <h3 className="text-base font-extrabold text-slate-950 mt-0.5">
                  {getMethodDisplay(selectedBatchDetail.method).title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBatchDetail(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup detail batch"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#f4f7f9] rounded-2xl p-3">
                  <span className="text-slate-500 block text-[11px]">Input Sampah</span>
                  <strong className="text-slate-950 text-base font-extrabold tabular-nums">
                    {selectedBatchDetail.inputKg.toLocaleString('id-ID')} kg
                  </strong>
                </div>
                <div className="bg-[#f4f7f9] rounded-2xl p-3">
                  <span className="text-slate-500 block text-[11px]">Estimasi Selesai</span>
                  <strong className="text-slate-950 font-mono text-sm">
                    {selectedBatchDetail.estimatedFinishDate}
                  </strong>
                </div>
              </div>

              {(selectedBatchDetail.status === 'HARVESTED' || selectedBatchDetail.residueKg > 0) && (
                <div className="bg-[#e6f9ef] border border-emerald-200/80 rounded-2xl p-3 flex justify-between text-[#047857]">
                  <span>
                    Output: <strong>{selectedBatchDetail.outputKg} kg</strong>
                  </span>
                  <span>
                    Residu: <strong>{selectedBatchDetail.residueKg} kg</strong>
                  </span>
                </div>
              )}

              <div className="bg-slate-50 rounded-2xl p-3 text-slate-700 border border-slate-200/70">
                <span className="text-[10.5px] font-bold uppercase text-slate-400 block mb-1">
                  Catatan Batch
                </span>
                <p>{selectedBatchDetail.notes || 'Tidak ada catatan tambahan.'}</p>
              </div>
            </div>

            {isOperator && (
              <div className="mt-5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const code = selectedBatchDetail.code;
                    deleteProcessingBatch(selectedBatchDetail.id);
                    setSelectedBatchDetail(null);
                    showToast(`Batch ${code} berhasil dihapus.`);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditBatchModal(selectedBatchDetail)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {selectedBatchDetail.status !== 'HARVESTED' && (
                    <button
                      type="button"
                      onClick={() => {
                        setHarvestOutputKg(Math.round(selectedBatchDetail.inputKg * 0.45));
                        setHarvestResidueKg(Math.round(selectedBatchDetail.inputKg * 0.1));
                        setHarvestingBatchId(selectedBatchDetail.id);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#029459] hover:bg-[#027d4b] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Leaf className="w-3.5 h-3.5" />
                      <span>Panen</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Metode Pengolahan & SOP */}
      {showSopModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-950 text-base flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#028056]" />
                <span>Metode Pengolahan &amp; SOP TPS 3R</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowSopModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup SOP"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#e6f9ef] border border-emerald-200/80">
                <div className="flex items-center justify-between font-extrabold text-[#047857]">
                  <span className="flex items-center gap-1.5">
                    <Leaf className="w-4 h-4" />
                    <span>Kompos Aerobik (Open Windrow)</span>
                  </span>
                  <span>21–30 Hari</span>
                </div>
                <p className="text-slate-700 mt-1.5 leading-relaxed">
                  Pengolahan daun, sayur pasar, dan sisa makanan warga dengan aerasi putar setiap 5 hari. Menghasilkan kompos matang berkualitas untuk pertanian warga.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#fef3d6] border border-amber-200/80">
                <div className="flex items-center justify-between font-extrabold text-[#a16207]">
                  <span className="flex items-center gap-1.5">
                    <Bug className="w-4 h-4" />
                    <span>Biokonversi Maggot BSF</span>
                  </span>
                  <span>12–14 Hari</span>
                </div>
                <p className="text-slate-700 mt-1.5 leading-relaxed">
                  Larva Black Soldier Fly mengurai sisa makanan dapur &amp; restoran menjadi larva berprotein tinggi untuk pakan ternak/ikan serta pupuk kasgot.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#e6f2ff] border border-sky-200/80">
                <div className="flex items-center justify-between font-extrabold text-[#1d4ed8]">
                  <span className="flex items-center gap-1.5">
                    <Recycle className="w-4 h-4" />
                    <span>Pencacahan &amp; Baling Plastik</span>
                  </span>
                  <span>1–2 Hari</span>
                </div>
                <p className="text-slate-700 mt-1.5 leading-relaxed">
                  Sortir label/tutup botol PET &amp; HDPE, pencacahan flakes, dan pemadatan baling sebelum pengiriman ke mitra off-taker.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSopModal(false)}
                className="px-5 py-2.5 bg-[#028056] hover:bg-[#026946] text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pengaturan Fasilitas TPS 3R */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#028056]" />
                <span>Pengaturan Operasional TPS 3R</span>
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
                <span className="text-slate-500">Peran Aktif</span>
                <span className="font-bold text-slate-900">{currentUser.roleLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Rasio Residu Dinamis</span>
                <span
                  className={`font-extrabold tabular-nums ${
                    Number(residueRatioPercent) <= 20 ? 'text-[#047857]' : 'text-rose-600'
                  }`}
                >
                  {residueRatioPercent}% (Target &lt;20%)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Transfer TPA</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {residueTransfers.reduce((s, t) => s + t.weightKg, 0).toLocaleString('id-ID')} kg
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="font-bold text-slate-900">Isi otomatis pengemudi dari plat armada</div>
                  <div className="text-[11px] text-slate-500">
                    Cocokkan nama pengemudi saat armada dipilih di jembatan timbang
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={lprAutoFill}
                  onChange={(e) => setLprAutoFill(e.target.checked)}
                  className="w-4 h-4 accent-[#028056] cursor-pointer"
                />
              </label>

              <div className="p-3 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900">Kalibrasi Tara Default (kg)</div>
                  <div className="text-[11px] text-slate-500">Berat kosong standar motor roda tiga</div>
                </div>
                <input
                  type="number"
                  min={0}
                  value={defaultTareKg}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setDefaultTareKg(val);
                    setTareWeightInput(val);
                  }}
                  className="w-20 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-right font-extrabold text-slate-900 tabular-nums"
                />
              </div>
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

      {/* Modal Mulai / Edit Batch */}
      {showBatchModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-950 text-base flex items-center gap-2">
                <Factory className="w-5 h-5 text-[#028056]" />
                <span>{editingBatch ? `Edit ${editingBatch.code}` : 'Mulai Batch Pengolahan Baru'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup modal batch"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBatchSubmit} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Metode Pengolahan:</label>
                <select
                  value={batchMethod}
                  onChange={(e) => setBatchMethod(e.target.value as ProcessingMethod)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-bold focus:outline-none focus:border-[#028056]"
                >
                  <option value="COMPOST_AEROBIC">Kompos Aerobik (Open Windrow - 25 hari)</option>
                  <option value="MAGGOT_BSF">Biokonversi Maggot BSF (Pakan Sisa Resto - 14 hari)</option>
                  <option value="SHREDDING">Pencacahan &amp; Baling Botol Plastik</option>
                  <option value="RESIDUE_BALING">Pemadatan Residu Bunker TPA</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Berat Input (kg):</label>
                  <input
                    type="number"
                    min={10}
                    value={batchInputKg}
                    onChange={(e) => setBatchInputKg(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-extrabold text-slate-900 focus:outline-none focus:border-[#028056]"
                  />
                </div>
                {editingBatch && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Estimasi Selesai:</label>
                    <input
                      type="date"
                      value={batchFinishDate}
                      onChange={(e) => setBatchFinishDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Catatan Batch &amp; Sumber Sampah:</label>
                <textarea
                  rows={2}
                  value={batchNotes}
                  onChange={(e) => setBatchNotes(e.target.value)}
                  placeholder="Contoh: Campuran sisa sayur Pasar Sukamaju & dedaunan RW 01..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs focus:outline-none focus:border-[#028056]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBatchModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#029459] hover:bg-[#027d4b] text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
                >
                  {editingBatch ? 'Simpan Perubahan' : 'Mulai Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Timbangan Truk */}
      {editingWeighing && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-950 text-base">Edit Catatan Timbangan</h3>
              <button
                type="button"
                onClick={() => setEditingWeighing(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup edit timbangan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveWeighingEdit} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Plat Kendaraan:</label>
                  <input
                    type="text"
                    value={editWeighPlate}
                    onChange={(e) => setEditWeighPlate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Pengemudi:</label>
                  <input
                    type="text"
                    value={editWeighCollector}
                    onChange={(e) => setEditWeighCollector(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori Sampah:</label>
                <select
                  value={editWeighWaste}
                  onChange={(e) => setEditWeighWaste(e.target.value as WasteType)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                >
                  <option value="ORGANIC">Organik</option>
                  <option value="RECYCLABLE">Anorganik</option>
                  <option value="RESIDUE">Residu</option>
                  <option value="B3_SPECIAL">B3 / Khusus</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Gross (kg):</label>
                  <input
                    type="number"
                    min={1}
                    value={editWeighGross}
                    onChange={(e) => setEditWeighGross(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tara (kg):</label>
                  <input
                    type="number"
                    min={0}
                    value={editWeighTare}
                    onChange={(e) => setEditWeighTare(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                  />
                </div>
              </div>
              <div className="bg-[#e6f9ef] border border-emerald-200 p-2.5 rounded-xl text-[#047857] font-extrabold tabular-nums">
                Netto Terhitung: {Math.max(0, editWeighGross - editWeighTare)} kg
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingWeighing(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#029459] hover:bg-[#027d4b] text-white font-bold rounded-xl text-xs cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Panen Batch */}
      {harvestingBatchId && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-950 text-base">Panen Batch Pengolahan</h3>
              <button
                type="button"
                onClick={() => setHarvestingBatchId(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup modal panen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Catat hasil bersih panen dan residu tersisa untuk masuk ke bunker:
            </p>

            <div className="space-y-3 mt-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Output Produk Bernilai (kg):</label>
                <input
                  type="number"
                  value={harvestOutputKg}
                  onChange={(e) => setHarvestOutputKg(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-sm font-extrabold text-[#047857] focus:outline-none focus:border-[#028056]"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Residu / Reject Terbuang (kg):</label>
                <input
                  type="number"
                  value={harvestResidueKg}
                  onChange={(e) => setHarvestResidueKg(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-sm font-extrabold text-rose-700 focus:outline-none focus:border-rose-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setHarvestingBatchId(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleConfirmHarvest(harvestingBatchId)}
                className="px-5 py-2.5 bg-[#029459] hover:bg-[#027d4b] text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
              >
                Simpan Panen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Transfer Residu ke TPA */}
      {showTransferModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-950 text-base flex items-center gap-2">
                <Truck className="w-5 h-5 text-rose-600" />
                <span>Transfer Residu Bunker ke TPA</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup transfer TPA"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="space-y-3 mt-4 text-xs">
              <div className="bg-rose-50 border border-rose-200 p-3 rounded-2xl text-rose-900">
                Stok Bunker Residu Saat Ini:{' '}
                <strong className="tabular-nums">{bunkerResidueKg.toLocaleString('id-ID')} kg</strong>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Berat Residu Diangkut (kg):</label>
                <input
                  type="number"
                  min={1}
                  max={bunkerResidueKg}
                  required
                  value={transferWeightKg}
                  onChange={(e) => setTransferWeightKg(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-extrabold focus:outline-none focus:border-[#028056]"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Armada Pengangkut:</label>
                <select
                  value={transferVehiclePlate}
                  onChange={(e) => setTransferVehiclePlate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.plateNumber}>
                      {v.plateNumber} - {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Tujuan TPA:</label>
                <input
                  type="text"
                  required
                  value={transferDestination}
                  onChange={(e) => setTransferDestination(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Catatan Surat Jalan:</label>
                <textarea
                  rows={2}
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Contoh: Pengosongan rutin akhir minggu..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#029459] hover:bg-[#027d4b] text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
                >
                  Catat Transfer ke TPA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
