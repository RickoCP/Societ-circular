/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Offtaker, WasteBankTransaction, WasteMaterial } from '../types';
import {
  AlertCircle,
  Building,
  CheckCircle,
  Coins,
  Edit3,
  History,
  Layers,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';

export const WasteBankView: React.FC = () => {
  const {
    currentUser,
    households,
    materials,
    inventory,
    offtakers,
    materialSales,
    bankTransactions,
    recordWasteBankDeposit,
    voidWasteBankTransaction,
    addMaterial,
    updateMaterial,
    deleteMaterial,
    addOfftaker,
    updateOfftaker,
    deleteOfftaker,
    sellMaterialToOfftaker,
  } = useApp();

  const isBankOperator = ['WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);
  const canVoidTransaction = ['TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);
  const [activeSubTab, setActiveSubTab] = useState<'WEIGH' | 'PRICES' | 'OFFTAKER' | 'HISTORY'>(
    isBankOperator ? 'WEIGH' : 'PRICES'
  );

  // Weighing & Deposit Form
  const [selectedHhId, setSelectedHhId] = useState(
    currentUser.householdId || households[1]?.id || households[0]?.id || ''
  );
  const [selectedMatId, setSelectedMatId] = useState(materials[0]?.id || '');
  const [grossInputKg, setGrossInputKg] = useState<number>(3.5);
  const [deductionInputKg, setDeductionInputKg] = useState<number>(0.2);
  const [txNotes, setTxNotes] = useState('');
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  // Offtaker Sale Form
  const [saleOfftakerId, setSaleOfftakerId] = useState(offtakers[0]?.id || '');
  const [saleMatId, setSaleMatId] = useState(materials[0]?.id || '');
  const [saleWeightKg, setSaleWeightKg] = useState<number>(50);
  const [salePriceInput, setSalePriceInput] = useState<number>(materials[0]?.sellingPricePerKg || 5400);

  // Material CRUD modal
  const [matModalOpen, setMatModalOpen] = useState(false);
  const [editingMat, setEditingMat] = useState<WasteMaterial | null>(null);
  const [matCode, setMatCode] = useState('');
  const [matName, setMatName] = useState('');
  const [matCategory, setMatCategory] = useState<WasteMaterial['category']>('PLASTIC');
  const [matGrade, setMatGrade] = useState('A');
  const [matPurchasePrice, setMatPurchasePrice] = useState(3000);
  const [matSellingPrice, setMatSellingPrice] = useState(4500);
  const [matStockKg, setMatStockKg] = useState(0);
  const [deleteConfirmMat, setDeleteConfirmMat] = useState<WasteMaterial | null>(null);

  // Offtaker CRUD modal
  const [offModalOpen, setOffModalOpen] = useState(false);
  const [editingOff, setEditingOff] = useState<Offtaker | null>(null);
  const [offName, setOffName] = useState('');
  const [offCompany, setOffCompany] = useState('');
  const [offPhone, setOffPhone] = useState('');
  const [offPaymentTerm, setOffPaymentTerm] = useState('Cash On Delivery (COD)');
  const [offContractStatus, setOffContractStatus] = useState<Offtaker['contractStatus']>('ACTIVE');
  const [offMaterialsText, setOffMaterialsText] = useState('PLASTIC, PAPER');
  const [deleteConfirmOff, setDeleteConfirmOff] = useState<Offtaker | null>(null);

  // Ledger Search / Filter / Void
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | 'DEPOSIT' | 'WITHDRAWAL' | 'VOIDED'>('ALL');
  const [voidConfirmTx, setVoidConfirmTx] = useState<WasteBankTransaction | null>(null);

  const selectedHh = households.find((h) => h.id === selectedHhId);
  const selectedMat = materials.find((m) => m.id === selectedMatId) || materials[0];

  const netKg = Math.max(0, grossInputKg - deductionInputKg);
  const totalAmountRp = Math.round(netKg * (selectedMat?.purchasePricePerKg || 0));

  const latestEffectiveDate = useMemo(() => {
    if (materials.length === 0) return '-';
    const dates = materials.map((m) => m.effectiveDate).filter(Boolean).sort();
    return dates[dates.length - 1] || '-';
  }, [materials]);

  const filteredTransactions = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return bankTransactions.filter((tx) => {
      if (ledgerFilter === 'VOIDED' && !tx.voided) return false;
      if (ledgerFilter === 'DEPOSIT' && (tx.type !== 'DEPOSIT' || tx.voided)) return false;
      if (ledgerFilter === 'WITHDRAWAL' && (tx.type !== 'WITHDRAWAL' || tx.voided)) return false;
      if (!q) return true;
      return (
        tx.householdName.toLowerCase().includes(q) ||
        tx.householdCode.toLowerCase().includes(q) ||
        tx.materialName.toLowerCase().includes(q) ||
        tx.operatorName.toLowerCase().includes(q)
      );
    });
  }, [bankTransactions, ledgerSearch, ledgerFilter]);

  const showSuccess = (msg: string) => {
    setErrorToast(null);
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 5000);
  };

  const showError = (msg: string) => {
    setSuccessToast(null);
    setErrorToast(msg);
    setTimeout(() => setErrorToast(null), 5000);
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHh || !selectedMat) return;
    if (netKg <= 0) {
      showError('Berat bersih (netto) harus lebih besar dari 0 kg.');
      return;
    }

    recordWasteBankDeposit({
      householdId: selectedHh.id,
      materialId: selectedMat.id,
      grossWeightKg: grossInputKg,
      deductionKg: deductionInputKg,
      notes: txNotes || `Setoran ${selectedMat.name} terpilah`,
    });

    showSuccess(
      `Setor ${netKg.toFixed(1)} kg ${selectedMat.name} berhasil! Saldo ${selectedHh.headName} bertambah Rp ${totalAmountRp.toLocaleString('id-ID')}.`
    );

    setGrossInputKg(2.5);
    setDeductionInputKg(0.1);
    setTxNotes('');
  };

  const handleOfftakerSaleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = sellMaterialToOfftaker({
      offtakerId: saleOfftakerId,
      materialId: saleMatId,
      weightKg: saleWeightKg,
      salePricePerKg: salePriceInput,
    });

    if (result) {
      showSuccess(
        `Penjualan ${saleWeightKg} kg ke ${result.offtakerName} tercatat! Nilai: Rp ${result.totalSaleRp.toLocaleString(
          'id-ID'
        )} (Margin Bersih: Rp ${result.marginRp.toLocaleString('id-ID')}).`
      );
    } else {
      showError('Stok material di gudang tidak mencukupi untuk kuantitas penjualan ini.');
    }
  };

  // Material Modal handlers
  const openAddMaterial = () => {
    setEditingMat(null);
    setMatCode('');
    setMatName('');
    setMatCategory('PLASTIC');
    setMatGrade('A');
    setMatPurchasePrice(3000);
    setMatSellingPrice(4500);
    setMatStockKg(0);
    setMatModalOpen(true);
  };

  const openEditMaterial = (mat: WasteMaterial) => {
    setEditingMat(mat);
    setMatCode(mat.code);
    setMatName(mat.name);
    setMatCategory(mat.category);
    setMatGrade(mat.grade);
    setMatPurchasePrice(mat.purchasePricePerKg);
    setMatSellingPrice(mat.sellingPricePerKg);
    setMatStockKg(mat.stockKg);
    setMatModalOpen(true);
  };

  const handleSaveMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matCode.trim() || !matName.trim()) return;
    if (editingMat) {
      updateMaterial(editingMat.id, {
        code: matCode.trim().toUpperCase(),
        name: matName.trim(),
        category: matCategory,
        grade: matGrade.trim(),
        purchasePricePerKg: matPurchasePrice,
        sellingPricePerKg: matSellingPrice,
        stockKg: matStockKg,
        effectiveDate: new Date().toISOString().split('T')[0],
      });
      showSuccess(`Material ${matName.trim()} diperbarui & tanggal efektif harga diset ke hari ini.`);
    } else {
      addMaterial({
        code: matCode.trim().toUpperCase(),
        name: matName.trim(),
        category: matCategory,
        unit: 'kg',
        grade: matGrade.trim() || 'A',
        purchasePricePerKg: matPurchasePrice,
        sellingPricePerKg: matSellingPrice,
        stockKg: matStockKg,
      });
      showSuccess(`Material baru ${matName.trim()} ditambahkan ke katalog harga.`);
    }
    setMatModalOpen(false);
  };

  // Offtaker Modal handlers
  const openAddOfftaker = () => {
    setEditingOff(null);
    setOffName('');
    setOffCompany('');
    setOffPhone('');
    setOffPaymentTerm('Cash On Delivery (COD)');
    setOffContractStatus('ACTIVE');
    setOffMaterialsText('PLASTIC, PAPER');
    setOffModalOpen(true);
  };

  const openEditOfftaker = (off: Offtaker) => {
    setEditingOff(off);
    setOffName(off.name);
    setOffCompany(off.companyName);
    setOffPhone(off.phone);
    setOffPaymentTerm(off.paymentTerm);
    setOffContractStatus(off.contractStatus);
    setOffMaterialsText(off.materialsAccepted.join(', '));
    setOffModalOpen(true);
  };

  const handleSaveOfftaker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offCompany.trim() || !offName.trim()) return;
    const materialsAccepted = offMaterialsText
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    if (editingOff) {
      updateOfftaker(editingOff.id, {
        name: offName.trim(),
        companyName: offCompany.trim(),
        phone: offPhone.trim() || '-',
        paymentTerm: offPaymentTerm.trim(),
        contractStatus: offContractStatus,
        materialsAccepted: materialsAccepted.length > 0 ? materialsAccepted : ['PLASTIC'],
      });
      showSuccess(`Data mitra off-taker ${offCompany.trim()} diperbarui.`);
    } else {
      const created = addOfftaker({
        name: offName.trim(),
        companyName: offCompany.trim(),
        phone: offPhone.trim() || '-',
        paymentTerm: offPaymentTerm.trim(),
        contractStatus: offContractStatus,
        materialsAccepted: materialsAccepted.length > 0 ? materialsAccepted : ['PLASTIC'],
      });
      setSaleOfftakerId(created.id);
      showSuccess(`Mitra off-taker baru ${created.companyName} ditambahkan.`);
    }
    setOffModalOpen(false);
  };

  const handleConfirmVoidTx = () => {
    if (!voidConfirmTx) return;
    const ok = voidWasteBankTransaction(voidConfirmTx.id);
    if (ok) {
      showSuccess(
        `Transaksi ${voidConfirmTx.id} di-VOID. Saldo ${voidConfirmTx.householdName} dan stok gudang telah dikembalikan.`
      );
    } else {
      showError('Gagal melakukan VOID transaksi.');
    }
    setVoidConfirmTx(null);
  };

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {successToast && (
        <div className="bg-emerald-600 text-white p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{successToast}</span>
          </div>
          <button
            onClick={() => setSuccessToast(null)}
            className="text-xs bg-emerald-700 px-2.5 py-1 rounded-lg cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {errorToast && (
        <div className="bg-rose-600 text-white p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-200 shrink-0" />
            <span>{errorToast}</span>
          </div>
          <button
            onClick={() => setErrorToast(null)}
            className="text-xs bg-rose-700 px-2.5 py-1 rounded-lg cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Role Authorization Status Banner */}
      <div
        className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
          isBankOperator
            ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
            : 'bg-slate-900 border-slate-800 text-slate-300'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              isBankOperator ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {isBankOperator ? 'BS' : 'NSB'}
          </div>
          <div>
            <div className="font-bold flex items-center gap-2">
              <span>
                {isBankOperator
                  ? `Hak Akses Kasir Bank Sampah: ${currentUser.roleLabel}`
                  : 'Hak Akses: Nasabah Warga / Mitra (Pemeriksaan Harga & Tabungan)'}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {isBankOperator
                ? 'Anda berwenang menimbang setoran sampah kering anorganik nasabah, mengelola katalog harga & off-taker, dan mencatat penjualan grosir.'
                : 'Silakan cek daftar harga beli terkini di tab "Katalog Harga Material" atau bawa sampah terpilah Anda ke loket TPS 3R.'}
            </p>
          </div>
        </div>

        {!isBankOperator && (
          <button
            onClick={() => setActiveSubTab('PRICES')}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition shrink-0"
          >
            <span>Cek Harga Beli Daur Ulang</span>
          </button>
        )}
      </div>

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Coins className="w-6 h-6 text-amber-500" />
            <span>Bank Sampah & Penjualan Off-taker</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pengelolaan transaksi timbangan material anorganik, buku tabungan warga, dan distribusi ke pabrik daur ulang.
          </p>
        </div>

        {/* Sub-tab Navigation */}
        <div className="flex items-center gap-1 bg-slate-100 p-1.5 rounded-xl border border-slate-200 text-xs font-semibold overflow-x-auto custom-scroll max-w-full">
          {isBankOperator && (
            <button
              onClick={() => setActiveSubTab('WEIGH')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 whitespace-nowrap ${
                activeSubTab === 'WEIGH' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Timbang & Setor
            </button>
          )}
          <button
            onClick={() => setActiveSubTab('PRICES')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 whitespace-nowrap ${
              activeSubTab === 'PRICES' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Katalog Harga Material
          </button>
          <button
            onClick={() => setActiveSubTab('OFFTAKER')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 whitespace-nowrap ${
              activeSubTab === 'OFFTAKER' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Penjualan Off-taker
          </button>
          <button
            onClick={() => setActiveSubTab('HISTORY')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 whitespace-nowrap ${
              activeSubTab === 'HISTORY' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Riwayat Buku Tabungan
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: TIMBANG & SETOR NASABAH */}
      {activeSubTab === 'WEIGH' && isBankOperator && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
              <Scale className="w-5 h-5 text-emerald-600" />
              <span>Kalkulator & Form Penimbangan Anorganik</span>
            </h2>
            <p className="text-xs text-slate-500 mb-5">
              Setiap penimbangan otomatis menghitung berat bersih dan mengkreditkan saldo rupiah ke rekening nasabah.
            </p>

            <form onSubmit={handleDepositSubmit} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Pilih Warga / Nasabah:</label>
                <select
                  value={selectedHhId}
                  onChange={(e) => setSelectedHhId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500"
                >
                  {households.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.code} - {h.headName} ({h.rt}/{h.rw}) - Saldo: Rp {h.bankBalance.toLocaleString('id-ID')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Pilih Jenis Material:</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {materials.map((mat) => {
                    const isSelected = selectedMat?.id === mat.id;
                    return (
                      <button
                        type="button"
                        key={mat.id}
                        onClick={() => setSelectedMatId(mat.id)}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition ${
                          isSelected
                            ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div className="font-bold text-slate-900 truncate">{mat.name}</div>
                        <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                          Rp {mat.purchasePricePerKg.toLocaleString('id-ID')} / kg
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Berat Kotor / Gross (kg):</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={grossInputKg}
                    onChange={(e) => setGrossInputKg(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Potongan / Rafaksi (kg):</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={deductionInputKg}
                    onChange={(e) => setDeductionInputKg(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-sm font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Berat Bersih / Netto (kg):</label>
                  <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-2.5 text-sm font-extrabold text-emerald-800">
                    {netKg.toFixed(2)} kg
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Catatan (Opsional):</label>
                <input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="Contoh: Botol sudah dilepas label dan tutupnya"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                <div>
                  <div className="text-xs text-emerald-100 font-medium">Total Nilai Rupiah Diterima Nasabah:</div>
                  <div className="text-2xl font-black mt-0.5">Rp {totalAmountRp.toLocaleString('id-ID')}</div>
                  <div className="text-[11px] text-emerald-200 mt-0.5">
                    ({netKg.toFixed(1)} kg × Rp {selectedMat?.purchasePricePerKg.toLocaleString('id-ID')})
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-3 bg-white text-emerald-800 font-extrabold rounded-xl text-xs shadow-lg hover:bg-emerald-50 transition cursor-pointer self-start sm:self-auto shrink-0"
                >
                  Simpan & Kredit Saldo
                </button>
              </div>
            </form>
          </div>

          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 mb-1">
                <Layers className="w-4 h-4 text-emerald-600" />
                <span>Stok Gudang Material Terpilah</span>
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Total tonase di gudang TPS siap dipasarkan ke industri daur ulang:
              </p>

              <div className="space-y-2.5 text-xs">
                {inventory.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{inv.name}</div>
                      <div className="text-[10px] text-slate-400">{inv.locationBin}</div>
                    </div>
                    <div className="text-right">
                      <span className="font-extrabold text-slate-900 text-sm">{inv.currentStockKg} kg</span>
                      <span className="text-[10px] text-emerald-600 block">
                        ~Rp {((inv.currentStockKg * inv.estSalesPrice) / 1000).toFixed(0)}rb
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
              *Stok bertambah otomatis dari timbangan warga & collector.
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: KATALOG HARGA MATERIAL */}
      {activeSubTab === 'PRICES' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Master Data & Harga Material Bank Sampah</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Setiap pembaruan harga otomatis memperbarui tanggal efektif berlaku pada katalog material.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg font-mono">
                Terakhir Diperbarui: {latestEffectiveDate}
              </span>
              {isBankOperator && (
                <button
                  onClick={openAddMaterial}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Material</span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[760px]">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">Kode</th>
                  <th className="p-3">Nama Material</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3">Grade</th>
                  <th className="p-3 text-right">Harga Beli / kg</th>
                  <th className="p-3 text-right">Harga Jual / kg</th>
                  <th className="p-3 text-right">Margin / kg</th>
                  <th className="p-3 text-center">Stok Gudang</th>
                  <th className="p-3">Tgl Efektif</th>
                  {isBankOperator && <th className="p-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {materials.map((mat) => {
                  const grossMargin = mat.sellingPricePerKg - mat.purchasePricePerKg;
                  return (
                    <tr key={mat.id} className="hover:bg-slate-50/80 transition">
                      <td className="p-3 font-mono font-bold text-slate-800">{mat.code}</td>
                      <td className="p-3 font-bold text-slate-900">{mat.name}</td>
                      <td className="p-3 text-slate-600">{mat.category}</td>
                      <td className="p-3">
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                          Grade {mat.grade}
                        </span>
                      </td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        Rp {mat.purchasePricePerKg.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-right font-bold text-emerald-600">
                        Rp {mat.sellingPricePerKg.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-right font-extrabold text-blue-600">
                        +Rp {grossMargin.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-center font-bold text-slate-800">{mat.stockKg} kg</td>
                      <td className="p-3 font-mono text-[11px] text-slate-500">{mat.effectiveDate}</td>
                      {isBankOperator && (
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openEditMaterial(mat)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                              title="Edit Material & Harga"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteConfirmMat(mat)}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              title="Hapus Material"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PENJUALAN KE OFF-TAKER */}
      {activeSubTab === 'OFFTAKER' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
                <Building className="w-5 h-5 text-blue-600" />
                <span>Pencatatan Penjualan Partai Besar ke Off-taker / Recycler</span>
              </h2>
              <p className="text-xs text-slate-500 mb-5">
                Sistem menghitung margin bersih: <em>Harga Jual - Harga Beli Warga - Biaya Sortir/Press = Margin</em>.
              </p>

              {isBankOperator ? (
                <form onSubmit={handleOfftakerSaleSubmit} className="space-y-4 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Pilih Pembeli / Off-taker:</label>
                    <select
                      value={saleOfftakerId}
                      onChange={(e) => setSaleOfftakerId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                    >
                      {offtakers.map((off) => (
                        <option key={off.id} value={off.id}>
                          {off.companyName} ({off.paymentTerm}) - Kontak: {off.phone}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Pilih Material:</label>
                      <select
                        value={saleMatId}
                        onChange={(e) => {
                          setSaleMatId(e.target.value);
                          const m = materials.find((mat) => mat.id === e.target.value);
                          if (m) setSalePriceInput(m.sellingPricePerKg);
                        }}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                      >
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} (Stok: {m.stockKg} kg)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Berat Jual (kg):</label>
                      <input
                        type="number"
                        min={1}
                        value={saleWeightKg}
                        onChange={(e) => setSaleWeightKg(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Harga Jual per kg (Rp):</label>
                      <input
                        type="number"
                        value={salePriceInput}
                        onChange={(e) => setSalePriceInput(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-emerald-700"
                      />
                    </div>
                  </div>

                  <div className="bg-slate-900 text-white p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                    <div>
                      <div className="text-xs text-slate-400">Total Nilai Penjualan Masuk Kas TPS:</div>
                      <div className="text-xl font-black text-emerald-400 mt-0.5">
                        Rp {(saleWeightKg * salePriceInput).toLocaleString('id-ID')}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Estimasi Margin Bersih TPS: ~Rp{' '}
                        {(
                          saleWeightKg *
                          (salePriceInput - (materials.find((m) => m.id === saleMatId)?.purchasePricePerKg || 0) - 300)
                        ).toLocaleString('id-ID')}
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold rounded-xl text-xs cursor-pointer self-start sm:self-auto shrink-0 shadow-md"
                    >
                      Proses Transaksi Penjualan
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  Hanya Operator Bank Sampah atau Manager TPS yang dapat mencatat penjualan grosir ke off-taker.
                </div>
              )}
            </div>

            {/* Offtaker Partners List + CRUD */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-slate-900 text-sm">Daftar Mitra Off-taker Resmi</h3>
                {isBankOperator && (
                  <button
                    onClick={openAddOfftaker}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Mitra</span>
                  </button>
                )}
              </div>

              <div className="space-y-3 text-xs">
                {offtakers.map((off) => (
                  <div key={off.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{off.companyName}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                          off.contractStatus === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : off.contractStatus === 'TRIAL'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {off.contractStatus}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      PIC: {off.name} ({off.phone}) • Syarat Bayar: {off.paymentTerm}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Material: {off.materialsAccepted.join(', ')}
                    </div>

                    {isBankOperator && (
                      <div className="flex items-center justify-end gap-1 mt-2 pt-2 border-t border-slate-200/70">
                        <button
                          onClick={() => openEditOfftaker(off)}
                          className="px-2 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 rounded cursor-pointer flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => setDeleteConfirmOff(off)}
                          className="px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded cursor-pointer flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Persisted Material Sales History Table */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Riwayat Penjualan ke Off-taker</h3>
                <p className="text-xs text-slate-500">Setiap transaksi otomatis tercatat di arus kas masuk (INCOME) & Jejak Audit.</p>
              </div>
              <div className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                Total Omzet Tercatat: Rp{' '}
                {materialSales.reduce((s, x) => s + x.totalSaleRp, 0).toLocaleString('id-ID')}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[680px]">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                  <tr>
                    <th className="p-3">Tanggal</th>
                    <th className="p-3">Mitra Off-taker</th>
                    <th className="p-3">Material</th>
                    <th className="p-3 text-right">Berat</th>
                    <th className="p-3 text-right">Harga / kg</th>
                    <th className="p-3 text-right">Nilai Penjualan</th>
                    <th className="p-3 text-right">Margin Bersih</th>
                    <th className="p-3">Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {materialSales.length > 0 ? (
                    materialSales.map((sale) => (
                      <tr key={sale.id} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono text-slate-500">{sale.transactionDate}</td>
                        <td className="p-3 font-bold text-slate-900">{sale.offtakerName}</td>
                        <td className="p-3 text-slate-700">{sale.materialName}</td>
                        <td className="p-3 text-right font-bold">{sale.weightKg} kg</td>
                        <td className="p-3 text-right">Rp {sale.salePricePerKg.toLocaleString('id-ID')}</td>
                        <td className="p-3 text-right font-bold text-emerald-600">
                          Rp {sale.totalSaleRp.toLocaleString('id-ID')}
                        </td>
                        <td className="p-3 text-right font-bold text-blue-600">
                          +Rp {sale.marginRp.toLocaleString('id-ID')}
                        </td>
                        <td className="p-3 text-slate-500">{sale.recordedBy}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-400">
                        Belum ada penjualan ke off-taker yang tercatat pada sesi ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: RIWAYAT BUKU TABUNGAN NASABAH */}
      {activeSubTab === 'HISTORY' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <History className="w-5 h-5 text-emerald-600" />
                <span>Buku Mutasi Transaksi Bank Sampah</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {canVoidTransaction
                  ? 'Manager/Admin dapat membatalkan (Void) transaksi keliru; saldo nasabah dan stok gudang otomatis dipulihkan.'
                  : 'Menampilkan seluruh mutasi setoran dan penarikan saldo nasabah.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Cari nasabah, kode, material..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs w-48 sm:w-56"
                />
              </div>
              <select
                value={ledgerFilter}
                onChange={(e) => setLedgerFilter(e.target.value as typeof ledgerFilter)}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">Semua Mutasi</option>
                <option value="DEPOSIT">Setoran Aktif</option>
                <option value="WITHDRAWAL">Penarikan Aktif</option>
                <option value="VOIDED">Dibatalkan (Void)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[740px]">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">Waktu</th>
                  <th className="p-3">Nasabah</th>
                  <th className="p-3">Tipe</th>
                  <th className="p-3">Material</th>
                  <th className="p-3 text-right">Berat Netto</th>
                  <th className="p-3 text-right">Nominal (Rp)</th>
                  <th className="p-3">Petugas</th>
                  {canVoidTransaction && <th className="p-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredTransactions.length > 0 ? (
                  filteredTransactions.map((tx) => (
                    <tr key={tx.id} className={`hover:bg-slate-50/80 ${tx.voided ? 'bg-rose-50/30 opacity-70' : ''}`}>
                      <td className="p-3 text-slate-500 font-mono">
                        {new Date(tx.timestamp).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{tx.householdName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{tx.householdCode}</div>
                      </td>
                      <td className="p-3">
                        {tx.voided ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                            VOID ({tx.type === 'DEPOSIT' ? 'SETOR' : 'TARIK'})
                          </span>
                        ) : (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              tx.type === 'DEPOSIT' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {tx.type === 'DEPOSIT' ? 'SETOR' : 'TARIK TUNAI'}
                          </span>
                        )}
                      </td>
                      <td className={`p-3 font-semibold text-slate-800 ${tx.voided ? 'line-through' : ''}`}>
                        {tx.materialName}
                      </td>
                      <td className="p-3 text-right font-bold">
                        {tx.netWeightKg > 0 ? `${tx.netWeightKg} kg` : '-'}
                      </td>
                      <td
                        className={`p-3 text-right font-extrabold ${
                          tx.voided
                            ? 'text-slate-400 line-through'
                            : tx.type === 'DEPOSIT'
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                        }`}
                      >
                        {tx.type === 'DEPOSIT' ? '+' : '-'}Rp {Math.abs(tx.amountRp).toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-slate-500">
                        <div>{tx.operatorName}</div>
                        {tx.voided && tx.voidedBy && (
                          <div className="text-[10px] text-rose-600">Void oleh: {tx.voidedBy}</div>
                        )}
                      </td>
                      {canVoidTransaction && (
                        <td className="p-3 text-right">
                          {!tx.voided ? (
                            <button
                              onClick={() => setVoidConfirmTx(tx)}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Void</span>
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Dibatalkan</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={canVoidTransaction ? 8 : 7} className="p-6 text-center text-slate-400">
                      Belum ada transaksi yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Material Modal */}
      {matModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingMat ? `Edit Material: ${editingMat.code}` : 'Tambah Material Bank Sampah'}
              </h3>
              <button
                onClick={() => setMatModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMaterial} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kode Material:</label>
                  <input
                    type="text"
                    required
                    value={matCode}
                    onChange={(e) => setMatCode(e.target.value)}
                    placeholder="PET-CLN"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Grade:</label>
                  <input
                    type="text"
                    required
                    value={matGrade}
                    onChange={(e) => setMatGrade(e.target.value)}
                    placeholder="A"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama Material:</label>
                <input
                  type="text"
                  required
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="Botol Plastik PET Bening"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori:</label>
                <select
                  value={matCategory}
                  onChange={(e) => setMatCategory(e.target.value as WasteMaterial['category'])}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                >
                  <option value="PLASTIC">PLASTIC</option>
                  <option value="PAPER">PAPER</option>
                  <option value="METAL">METAL</option>
                  <option value="GLASS">GLASS</option>
                  <option value="ORGANIC_PROCESSED">ORGANIC_PROCESSED</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Harga Beli (Rp):</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={matPurchasePrice}
                    onChange={(e) => setMatPurchasePrice(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Harga Jual (Rp):</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={matSellingPrice}
                    onChange={(e) => setMatSellingPrice(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold text-emerald-700"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Stok (kg):</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={matStockKg}
                    onChange={(e) => setMatStockKg(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setMatModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  {editingMat ? 'Simpan Harga & Data' : 'Tambah Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Material Confirmation */}
      {deleteConfirmMat && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-900">Hapus Material Katalog?</h3>
            <p className="text-xs text-slate-600 mt-1.5">
              Hapus <strong>{deleteConfirmMat.name}</strong> ({deleteConfirmMat.code}) dari daftar harga Bank Sampah?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmMat(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  deleteMaterial(deleteConfirmMat.id);
                  showSuccess(`Material ${deleteConfirmMat.name} dihapus.`);
                  setDeleteConfirmMat(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Offtaker Modal */}
      {offModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingOff ? `Edit Mitra: ${editingOff.companyName}` : 'Tambah Mitra Off-taker Baru'}
              </h3>
              <button
                onClick={() => setOffModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOfftaker} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama Perusahaan / Pabrik Recycler:</label>
                <input
                  type="text"
                  required
                  value={offCompany}
                  onChange={(e) => setOffCompany(e.target.value)}
                  placeholder="PT Daur Ulang Nusantara"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Nama PIC / Kontak:</label>
                  <input
                    type="text"
                    required
                    value={offName}
                    onChange={(e) => setOffName(e.target.value)}
                    placeholder="Bpk. Hendra"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">No. Telepon:</label>
                  <input
                    type="text"
                    value={offPhone}
                    onChange={(e) => setOffPhone(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Syarat Pembayaran:</label>
                  <input
                    type="text"
                    required
                    value={offPaymentTerm}
                    onChange={(e) => setOffPaymentTerm(e.target.value)}
                    placeholder="Cash On Delivery (COD)"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Status Kontrak:</label>
                  <select
                    value={offContractStatus}
                    onChange={(e) => setOffContractStatus(e.target.value as Offtaker['contractStatus'])}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="TRIAL">TRIAL</option>
                    <option value="EXPIRED">EXPIRED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Material Diterima (pisahkan koma):</label>
                <input
                  type="text"
                  value={offMaterialsText}
                  onChange={(e) => setOffMaterialsText(e.target.value)}
                  placeholder="PLASTIC, PAPER, METAL"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setOffModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  {editingOff ? 'Simpan Mitra' : 'Tambah Mitra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Offtaker Confirmation */}
      {deleteConfirmOff && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-900">Hapus Mitra Off-taker?</h3>
            <p className="text-xs text-slate-600 mt-1.5">
              Hapus <strong>{deleteConfirmOff.companyName}</strong> dari daftar mitra resmi off-taker?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmOff(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  deleteOfftaker(deleteConfirmOff.id);
                  showSuccess(`Mitra ${deleteConfirmOff.companyName} telah dihapus.`);
                  setDeleteConfirmOff(null);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void Transaction Confirmation */}
      {voidConfirmTx && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600" />
              <span>Void / Batalkan Transaksi Bank Sampah?</span>
            </h3>
            <p className="text-xs text-slate-600 mt-2">
              Transaksi <strong>{voidConfirmTx.id}</strong> milik <strong>{voidConfirmTx.householdName}</strong> ({voidConfirmTx.materialName}, Rp{' '}
              {Math.abs(voidConfirmTx.amountRp).toLocaleString('id-ID')}) akan dibatalkan. Saldo nasabah dan stok gudang otomatis dikembalikan seperti semula.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setVoidConfirmTx(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmVoidTx}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Ya, Void Transaksi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
