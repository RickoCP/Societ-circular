/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ProcessingBatch, ProcessingMethod, WasteType, WeighingRecord } from '../types';
import {
  Bug,
  CheckCircle,
  Factory,
  Leaf,
  Pencil,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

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

  // Weighing Scale Form State
  const [selectedPlate, setSelectedPlate] = useState(vehicles[0]?.plateNumber || 'D 3341 SKM');
  const [selectedCollector, setSelectedCollector] = useState(collectors[0]?.name || 'Budi Santoso');
  const [selectedZone, setSelectedZone] = useState('Zona Barat (RW 02)');
  const [selectedWasteType, setSelectedWasteType] = useState<WasteType>('ORGANIC');
  const [grossWeightInput, setGrossWeightInput] = useState<number>(560);
  const [tareWeightInput, setTareWeightInput] = useState<number>(210);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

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
    setTimeout(() => setToastMsg(null), 5000);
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
      .filter((i) => i.category === 'PLASTIC' || i.category === 'PAPER' || i.category === 'METAL' || i.category === 'GLASS')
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
      `Penimbangan armada ${selectedPlate} sukses! Netto ${calculatedNetKg} kg ${selectedWasteType} masuk ke area pemrosesan.`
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
        notes: batchNotes || `Batch baru ${batchMethod}`,
      });
      setShowBatchModal(false);
      showToast(`Batch pengolahan baru ${batchMethod} berhasil dimulai dengan input ${batchInputKg} kg.`);
    }
  };

  const handleConfirmHarvest = (batchId: string) => {
    if (!isOperator) return;
    harvestProcessingBatch(batchId, harvestOutputKg, harvestResidueKg);
    setHarvestingBatchId(null);
    showToast(`Batch berhasil dipanen! Menghasilkan ${harvestOutputKg} kg produk dan ${harvestResidueKg} kg residu.`);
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
    showToast(`${weight.toLocaleString('id-ID')} kg residu ditransfer ke ${transferDestination} (${transferVehiclePlate}).`);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notice */}
      {toastMsg && (
        <div className="bg-emerald-600 text-white p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg(null)} className="text-xs bg-emerald-700 px-2.5 py-1 rounded-lg cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Role Authorization Status Banner */}
      <div
        className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          isOperator ? 'bg-cyan-950/40 border-cyan-700/60 text-cyan-200' : 'bg-slate-900 border-slate-800 text-slate-300'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              isOperator ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {isOperator ? 'OPS' : 'AUD'}
          </div>
          <div>
            <div className="font-bold flex items-center gap-2">
              <span>
                {isOperator
                  ? `Hak Akses Operasional TPS 3R: ${currentUser.roleLabel}`
                  : 'Hak Akses: Mode Pemantauan Fasilitas TPS 3R (Read-Only)'}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {isOperator
                ? 'Anda berwenang menimbang truk masuk, mengedit/menghapus log, memulai batch kompos/maggot BSF, panen produk, dan transfer residu ke TPA.'
                : 'Menampilkan data riil kapasitas timbangan truk, bunker residu, dan siklus pematangan pupuk secara transparan.'}
            </p>
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Factory className="w-6 h-6 text-emerald-600" />
            <span>Operasional TPS 3R & Pengolahan Sampah</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Jembatan timbang armada, komposting aerobik, biokonversi maggot BSF, dan bunker transfer residu ke TPA.
          </p>
        </div>

        {isOperator && (
          <button
            onClick={openNewBatchModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-2 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Mulai Batch Pengolahan Baru</span>
          </button>
        )}
      </div>

      {/* 2-Column Grid: Jembatan Timbang & Gudang Stok */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Jembatan Timbang Truk (Gross - Tare = Net) */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Scale className="w-5 h-5 text-emerald-600" />
              <span>Jembatan Timbang Kedatangan Armada (Gross - Tare)</span>
            </h2>
            <span className="text-[11px] bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full font-semibold">
              Kamera LPR & Sensor Timbang
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-5">
            Setiap armada yang tiba di gerbang TPS ditimbang bersama muatan (Gross), lalu ditimbang kosong (Tare) setelah bongkar untuk mencatat berat aktual (Net).
          </p>

          {isOperator && (
            <form onSubmit={handleWeighSubmit} className="space-y-4 text-xs mb-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Armada / Plat Kendaraan:</label>
                  <select
                    value={selectedPlate}
                    onChange={(e) => setSelectedPlate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.plateNumber}>
                        {v.plateNumber} - {v.name} ({v.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Petugas Pengemudi / Collector:</label>
                  <select
                    value={selectedCollector}
                    onChange={(e) => setSelectedCollector(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                  >
                    {collectors.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} (Armada {c.vehicleId || 'Reguler'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Zona Asal Rute:</label>
                  <select
                    value={selectedZone}
                    onChange={(e) => setSelectedZone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                  >
                    <option value="Zona Barat (RW 02)">Zona Barat (RW 02)</option>
                    <option value="Zona Utara (RW 01)">Zona Utara (RW 01)</option>
                    <option value="Zona Timur (RW 03)">Zona Timur (RW 03)</option>
                    <option value="Zona Pusat Komersial">Zona Pusat Komersial & Pasar</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kategori Muatan Sampah:</label>
                  <select
                    value={selectedWasteType}
                    onChange={(e) => setSelectedWasteType(e.target.value as WasteType)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                  >
                    <option value="ORGANIC">Organik (Masuk Pengomposan & Maggot)</option>
                    <option value="RECYCLABLE">Anorganik (Masuk Sortir Bank Sampah)</option>
                    <option value="RESIDUE">Residu Padat (Masuk Bunker TPA)</option>
                    <option value="B3_SPECIAL">Limbah Khusus B3</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Berat Kotor / Gross (kg):</label>
                  <input
                    type="number"
                    min={1}
                    value={grossWeightInput}
                    onChange={(e) => setGrossWeightInput(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Berat Tara Kendaraan (kg):</label>
                  <input
                    type="number"
                    min={0}
                    value={tareWeightInput}
                    onChange={(e) => setTareWeightInput(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Berat Bersih / Netto (kg):</label>
                  <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-2.5 text-sm font-black text-emerald-800">
                    {calculatedNetKg} kg
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs shadow-md cursor-pointer"
                >
                  Simpan Penimbangan Truk
                </button>
              </div>
            </form>
          )}

          {/* Recent Weighing Log Table */}
          <div className="pt-4 border-t border-slate-200">
            <h3 className="font-bold text-slate-800 text-xs mb-2">
              Riwayat Penimbangan ({weighings.length} Catatan)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[600px]">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                  <tr>
                    <th className="p-2">Waktu</th>
                    <th className="p-2">Kendaraan</th>
                    <th className="p-2">Driver</th>
                    <th className="p-2">Kategori</th>
                    <th className="p-2 text-right">Gross</th>
                    <th className="p-2 text-right">Tare</th>
                    <th className="p-2 text-right">Netto</th>
                    {isOperator && <th className="p-2 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {weighings.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="p-2 text-slate-500 font-mono">
                        {new Date(w.weighedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="p-2 font-mono font-bold text-slate-800">{w.vehiclePlate}</td>
                      <td className="p-2 text-slate-700">{w.collectorName}</td>
                      <td className="p-2 font-semibold text-emerald-700">{w.wasteType}</td>
                      <td className="p-2 text-right">{w.grossKg} kg</td>
                      <td className="p-2 text-right text-slate-400">{w.tareKg} kg</td>
                      <td className="p-2 text-right font-extrabold text-emerald-600">{w.netKg} kg</td>
                      {isOperator && (
                        <td className="p-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditWeighingModal(w)}
                              className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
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
                              className="p-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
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

        {/* Bunker Residu TPA & Zero-Waste Tracker */}
        <div className="space-y-6">
          {/* Dynamic Bunker Residu Card */}
          <div className="bg-gradient-to-br from-slate-900 to-rose-950 text-white rounded-3xl p-6 border border-rose-900/50 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-400" />
                <h3 className="font-bold text-sm">Bunker Residu ke TPA</h3>
              </div>
              <span className="text-[10px] bg-rose-500/20 text-rose-300 px-2 py-0.5 rounded-full font-bold border border-rose-500/40">
                Residue Target &lt;20%
              </span>
            </div>

            <div className="mt-4">
              <div className="text-3xl font-black text-rose-400">
                {bunkerResidueKg.toLocaleString('id-ID')} kg
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                Akumulasi residu timbangan (RESIDUE) &amp; reject batch dikurangi transfer ke TPA
              </div>
            </div>

            <div className="mt-4 bg-slate-800/80 p-3 rounded-xl border border-slate-700 text-xs space-y-1.5">
              <div className="flex items-center justify-between text-slate-300">
                <span>Rasio Residu Dinamis:</span>
                <strong className={Number(residueRatioPercent) <= 20 ? 'text-emerald-300' : 'text-rose-300'}>
                  {residueRatioPercent}%
                </strong>
              </div>
              <div className="text-[11px] text-slate-400 flex justify-between">
                <span>Organik + Daur Ulang:</span>
                <span className="text-slate-200 font-semibold">
                  {(totalOrganicKg + totalRecyclableKg).toLocaleString('id-ID')} kg
                </span>
              </div>
              {residueTransfers.length > 0 && (
                <div className="text-[10px] text-emerald-300 pt-1 border-t border-slate-700">
                  Transfer terakhir: {residueTransfers[0].weightKg} kg ke {residueTransfers[0].destinationTpa}
                </div>
              )}
            </div>

            {isOperator && (
              <button
                type="button"
                disabled={bunkerResidueKg <= 0}
                onClick={() => {
                  setTransferWeightKg(Math.min(500, bunkerResidueKg));
                  setShowTransferModal(true);
                }}
                className={`mt-4 w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  bunkerResidueKg > 0
                    ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-md'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Truck className="w-4 h-4" />
                <span>Transfer Residu ke TPA</span>
              </button>
            )}
          </div>

          {/* SOP Pengolahan Card */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm text-xs">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>Metode Pengolahan Aktif di TPS 3R</span>
            </h3>

            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="flex items-center justify-between font-bold text-emerald-900">
                  <span className="flex items-center gap-1.5">
                    <Leaf className="w-4 h-4 text-emerald-600" />
                    <span>Kompos Aerobik (Open Windrow)</span>
                  </span>
                  <span>21-30 Hari</span>
                </div>
                <p className="text-[11px] text-emerald-700 mt-1">
                  Pengolahan daun, sayur pasar, dan sisa makanan warga dengan aerasi teratur. Menghasilkan kompos berkualitas untuk pertanian warga.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                <div className="flex items-center justify-between font-bold text-amber-900">
                  <span className="flex items-center gap-1.5">
                    <Bug className="w-4 h-4 text-amber-600" />
                    <span>Biokonversi Maggot BSF</span>
                  </span>
                  <span>12-14 Hari</span>
                </div>
                <p className="text-[11px] text-amber-700 mt-1">
                  Larva lalat Black Soldier Fly melahap sisa makanan dapur &amp; resto. Menghasilkan larva protein tinggi untuk pakan lele/ayam dan kasgot.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Batching Pengolahan Organik List */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Batch Pemrosesan Organik Berjalan ({batches.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pencatatan alur input kg ➔ waktu pematangan ➔ output panen bernilai ➔ reject/residu.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {batches.map((b) => (
            <div
              key={b.id}
              className="bg-slate-50 rounded-2xl p-5 border border-slate-200 flex flex-col justify-between hover:shadow-md transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-700">{b.code}</span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        b.status === 'HARVESTED' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {b.status}
                    </span>
                    {isOperator && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditBatchModal(b)}
                          className="p-1 text-slate-500 hover:text-blue-600 rounded cursor-pointer"
                          title="Edit Batch"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteProcessingBatch(b.id);
                            showToast(`Batch ${b.code} berhasil dihapus.`);
                          }}
                          className="p-1 text-slate-500 hover:text-rose-600 rounded cursor-pointer"
                          title="Hapus Batch"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <h3 className="font-bold text-slate-900 text-sm mt-2 flex items-center gap-1.5">
                  {b.method === 'COMPOST_AEROBIC' ? (
                    <Leaf className="w-4 h-4 text-emerald-600" />
                  ) : b.method === 'MAGGOT_BSF' ? (
                    <Bug className="w-4 h-4 text-amber-600" />
                  ) : (
                    <Factory className="w-4 h-4 text-blue-600" />
                  )}
                  <span>{b.method}</span>
                </h3>

                <p className="text-xs text-slate-600 mt-1">{b.notes}</p>

                <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Input Sampah:</span>
                    <strong className="text-slate-800 text-sm">{b.inputKg} kg</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Estimasi Selesai:</span>
                    <strong className="text-slate-800 font-mono">{b.estimatedFinishDate}</strong>
                  </div>
                </div>

                {(b.status === 'HARVESTED' || b.residueKg > 0) && (
                  <div className="mt-3 bg-emerald-50 border border-emerald-200 p-2 rounded-xl text-xs text-emerald-800">
                    <div>
                      Output Bernilai: <strong>{b.outputKg} kg</strong>
                    </div>
                    <div>
                      Residu ke Bunker: <strong>{b.residueKg} kg</strong>
                    </div>
                  </div>
                )}
              </div>

              {b.status !== 'HARVESTED' && isOperator && (
                <div className="mt-4 pt-3 border-t border-slate-200">
                  <button
                    onClick={() => setHarvestingBatchId(b.id)}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm transition"
                  >
                    Panen Batch Ini
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Modal Mulai / Edit Batch */}
      {showBatchModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Factory className="w-5 h-5 text-emerald-600" />
                <span>{editingBatch ? `Edit ${editingBatch.code}` : 'Mulai Batch Pengolahan Baru'}</span>
              </h3>
              <button onClick={() => setShowBatchModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBatchSubmit} className="space-y-4 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Metode Pengolahan:</label>
                <select
                  value={batchMethod}
                  onChange={(e) => setBatchMethod(e.target.value as ProcessingMethod)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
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
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900"
                  />
                </div>
                {editingBatch && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Estimasi Selesai:</label>
                    <input
                      type="date"
                      value={batchFinishDate}
                      onChange={(e) => setBatchFinishDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-mono"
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
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBatchModal(false)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer text-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md text-center"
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
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">Edit Catatan Timbangan</h3>
              <button onClick={() => setEditingWeighing(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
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
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Driver:</label>
                  <input
                    type="text"
                    value={editWeighCollector}
                    onChange={(e) => setEditWeighCollector(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori Sampah:</label>
                <select
                  value={editWeighWaste}
                  onChange={(e) => setEditWeighWaste(e.target.value as WasteType)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-semibold"
                >
                  <option value="ORGANIC">ORGANIC</option>
                  <option value="RECYCLABLE">RECYCLABLE</option>
                  <option value="RESIDUE">RESIDUE</option>
                  <option value="B3_SPECIAL">B3_SPECIAL</option>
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
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tare (kg):</label>
                  <input
                    type="number"
                    min={0}
                    value={editWeighTare}
                    onChange={(e) => setEditWeighTare(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-emerald-800 font-bold">
                Netto Terhitung: {Math.max(0, editWeighGross - editWeighTare)} kg
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingWeighing(null)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer"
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
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <h3 className="font-bold text-slate-900 text-base">Panen Batch Pengolahan</h3>
            <p className="text-xs text-slate-500 mt-1">Catat hasil bersih panen dan residu tersisa:</p>

            <div className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Output Produk Bernilai (kg):</label>
                <input
                  type="number"
                  value={harvestOutputKg}
                  onChange={(e) => setHarvestOutputKg(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-emerald-800"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Residu / Reject Terbuang (kg):</label>
                <input
                  type="number"
                  value={harvestResidueKg}
                  onChange={(e) => setHarvestResidueKg(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-rose-800"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 mt-5">
              <button
                onClick={() => setHarvestingBatchId(null)}
                className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer text-center"
              >
                Batal
              </button>
              <button
                onClick={() => handleConfirmHarvest(harvestingBatchId)}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md text-center"
              >
                Simpan Panen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Transfer Residu ke TPA */}
      {showTransferModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto custom-scroll animate-fadeIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <Truck className="w-5 h-5 text-rose-600" />
                <span>Transfer Residu Bunker ke TPA</span>
              </h3>
              <button onClick={() => setShowTransferModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="space-y-3 mt-4 text-xs">
              <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-rose-900">
                Stok Bunker Residu Saat Ini: <strong>{bunkerResidueKg.toLocaleString('id-ID')} kg</strong>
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
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Armada Pengangkut:</label>
                <select
                  value={transferVehiclePlate}
                  onChange={(e) => setTransferVehiclePlate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-semibold"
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
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Catatan Surat Jalan:</label>
                <textarea
                  rows={2}
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Contoh: Pengosongan rutin akhir minggu..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-md"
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
