/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Offtaker, WasteBankTransaction, WasteMaterial } from '../types';
import {
  AlertCircle,
  ArrowRight,
  BarChart2,
  Building2,
  Calendar,
  Check,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  Edit3,
  Eye,
  FileText,
  Filter,
  FlaskConical,
  History,
  Layers,
  Leaf,
  List,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Recycle,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Truck,
  UserCog,
  Users,
  Weight,
  Wrench,
  X,
} from 'lucide-react';

type MaterialCategoryFilter = 'ALL' | 'PLASTIC' | 'PAPER' | 'METAL' | 'GLASS';

function formatShortIndonesianDate(isoDate: string): string {
  if (!isoDate || isoDate === '-') return '-';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getCategoryStyle(category: WasteMaterial['category']): {
  bg: string;
  text: string;
  label: string;
} {
  switch (category) {
    case 'PLASTIC':
      return { bg: 'bg-[#e6f2ff]', text: 'text-[#2563eb]', label: 'Plastik' };
    case 'PAPER':
      return { bg: 'bg-[#fef3d6]', text: 'text-[#a16207]', label: 'Kertas' };
    case 'METAL':
      return { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Logam' };
    case 'GLASS':
      return { bg: 'bg-[#e6f9ef]', text: 'text-[#047857]', label: 'Kaca' };
    case 'ORGANIC_PROCESSED':
      return { bg: 'bg-[#e6f9ef]', text: 'text-[#047857]', label: 'Organik' };
    default:
      return { bg: 'bg-slate-100', text: 'text-slate-600', label: 'Lainnya' };
  }
}

const CategoryIcon: React.FC<{ category: WasteMaterial['category']; name?: string; className?: string }> = ({
  category,
  name = '',
  className = 'w-5 h-5',
}) => {
  const lower = name.toLowerCase();
  if (category === 'PLASTIC') {
    if (lower.includes('pet bening')) return <Leaf className={className} />;
    return <Recycle className={className} />;
  }
  if (category === 'PAPER') {
    if (lower.includes('hvs') || lower.includes('kertas')) return <FileText className={className} />;
    return <Package className={className} />;
  }
  if (category === 'METAL') {
    if (lower.includes('besi')) return <Wrench className={className} />;
    return <Package className={className} />;
  }
  if (category === 'GLASS') return <FlaskConical className={className} />;
  if (category === 'ORGANIC_PROCESSED') return <Leaf className={className} />;
  return <Recycle className={className} />;
};

function getPartnerIconTint(idx: number): { bg: string; text: string } {
  const styles = [
    { bg: 'bg-[#e6f9ef]', text: 'text-[#047857]' },
    { bg: 'bg-[#fef3d6]', text: 'text-[#a16207]' },
    { bg: 'bg-[#e6f2ff]', text: 'text-[#2563eb]' },
  ];
  return styles[idx % styles.length];
}

function getContractBadge(status: Offtaker['contractStatus']): { label: string; className: string } {
  switch (status) {
    case 'ACTIVE':
      return { label: 'Aktif', className: 'bg-[#d7f7e6] text-[#047857]' };
    case 'TRIAL':
      return { label: 'Trial', className: 'bg-amber-100 text-amber-800' };
    case 'EXPIRED':
    default:
      return { label: 'Berakhir', className: 'bg-rose-100 text-rose-700' };
  }
}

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
  const [showMaterialPickerModal, setShowMaterialPickerModal] = useState(false);
  const [showAllInventory, setShowAllInventory] = useState(false);

  // Prices tab search & category filter
  const [priceSearch, setPriceSearch] = useState('');
  const [priceCategoryFilter, setPriceCategoryFilter] = useState<MaterialCategoryFilter>('ALL');
  const [actionMenuMatId, setActionMenuMatId] = useState<string | null>(null);

  // Offtaker Sale Form
  const [saleOfftakerId, setSaleOfftakerId] = useState(offtakers[0]?.id || '');
  const [saleMatId, setSaleMatId] = useState(materials[0]?.id || '');
  const [saleWeightKg, setSaleWeightKg] = useState<number>(50);
  const [salePriceInput, setSalePriceInput] = useState<number>(materials[0]?.sellingPricePerKg || 5400);
  const [showSalesHistoryBody, setShowSalesHistoryBody] = useState(true);

  // Settings Modal
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [sortingCostPerKg, setSortingCostPerKg] = useState<number>(300);

  // Toasts
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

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

  const selectedHh = households.find((h) => h.id === selectedHhId) || households[0];
  const selectedMat = materials.find((m) => m.id === selectedMatId) || materials[0];
  const selectedSaleOfftaker = offtakers.find((o) => o.id === saleOfftakerId) || offtakers[0];
  const selectedSaleMat = materials.find((m) => m.id === saleMatId) || materials[0];

  const netKg = Math.max(0, grossInputKg - deductionInputKg);
  const totalAmountRp = Math.round(netKg * (selectedMat?.purchasePricePerKg || 0));

  const totalSaleValueRp = Math.max(0, saleWeightKg * salePriceInput);
  const estimatedSaleMarginRp = Math.round(
    saleWeightKg * (salePriceInput - (selectedSaleMat?.purchasePricePerKg || 0) - sortingCostPerKg)
  );
  const totalRecordedOmzetRp = useMemo(
    () => materialSales.reduce((s, x) => s + x.totalSaleRp, 0),
    [materialSales]
  );

  const latestEffectiveDate = useMemo(() => {
    if (materials.length === 0) return '-';
    const dates = materials.map((m) => m.effectiveDate).filter(Boolean).sort();
    return dates[dates.length - 1] || '-';
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    const q = priceSearch.trim().toLowerCase();
    return materials.filter((mat) => {
      if (priceCategoryFilter !== 'ALL' && mat.category !== priceCategoryFilter) return false;
      if (!q) return true;
      return (
        mat.name.toLowerCase().includes(q) ||
        mat.code.toLowerCase().includes(q) ||
        mat.grade.toLowerCase().includes(q)
      );
    });
  }, [materials, priceSearch, priceCategoryFilter]);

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

  const visibleInventory = showAllInventory ? inventory : inventory.slice(0, 4);
  const hiddenInventoryCount = Math.max(0, inventory.length - visibleInventory.length);

  const showSuccess = (msg: string) => {
    setErrorToast(null);
    setSuccessToast(msg);
    window.setTimeout(() => setSuccessToast(null), 5000);
  };

  const showError = (msg: string) => {
    setSuccessToast(null);
    setErrorToast(msg);
    window.setTimeout(() => setErrorToast(null), 5000);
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
      `Setor ${netKg.toFixed(1)} kg ${selectedMat.name} berhasil! Saldo ${selectedHh.headName} bertambah Rp${totalAmountRp.toLocaleString('id-ID')}.`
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
        `Penjualan ${saleWeightKg} kg ke ${result.offtakerName} tercatat! Nilai: Rp${result.totalSaleRp.toLocaleString(
          'id-ID'
        )} (Margin: Rp${result.marginRp.toLocaleString('id-ID')}).`
      );
    } else {
      showError('Stok material di gudang tidak mencukupi untuk kuantitas penjualan ini.');
    }
  };

  // Material Modal handlers
  const openAddMaterial = () => {
    setActionMenuMatId(null);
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
    setActionMenuMatId(null);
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
      showSuccess(`Material ${matName.trim()} diperbarui & tanggal efektif diset ke hari ini.`);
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
        `Transaksi ${voidConfirmTx.id} dibatalkan (Void). Saldo ${voidConfirmTx.householdName} dan stok gudang dipulihkan.`
      );
    } else {
      showError('Gagal membatalkan transaksi.');
    }
    setVoidConfirmTx(null);
  };

  const roleBadgeLabel =
    currentUser.role === 'WASTE_BANK_OPERATOR'
      ? 'Mode Kasir'
      : isBankOperator
      ? 'Mode Admin'
      : 'Mode Nasabah';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Toast Feedback */}
      {successToast && (
        <div className="bg-[#028056] text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-200 shrink-0" />
            <span>{successToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorToast && (
        <div className="bg-rose-600 text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-200 shrink-0" />
            <span>{errorToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorToast(null)}
            className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
            aria-label="Tutup peringatan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#fef3c7] text-[#d97706] flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6 stroke-[2]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-[30px] font-extrabold text-slate-950 tracking-tight leading-none truncate">
              Bank Sampah
            </h1>
            <p className="text-[13.5px] text-slate-500 font-medium mt-1 truncate">
              Penjualan Off-taker
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[12px] font-bold leading-none whitespace-nowrap ${
              isBankOperator ? 'bg-[#d7f7e6] text-[#047857]' : 'bg-slate-200/80 text-slate-700'
            }`}
          >
            {isBankOperator ? <UserCog className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{roleBadgeLabel}</span>
          </span>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            title="Pengaturan Bank Sampah"
            aria-label="Pengaturan Bank Sampah"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.06)] flex items-center justify-center text-slate-800 transition cursor-pointer shrink-0"
          >
            <Settings className="w-5 h-5 stroke-[1.9]" />
          </button>
        </div>
      </div>

      {/* Compact 4-Tab Segmented Navigation Bar */}
      <div
        role="tablist"
        aria-label="Menu Bank Sampah"
        className={`bg-white rounded-2xl border border-slate-200/85 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-1 grid items-center ${
          isBankOperator ? 'grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {isBankOperator && (
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'WEIGH'}
            onClick={() => setActiveSubTab('WEIGH')}
            className={`min-h-[42px] py-2 px-1.5 sm:px-3 rounded-xl text-[12px] sm:text-[13.5px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              activeSubTab === 'WEIGH'
                ? 'bg-[#029459] text-white shadow-xs'
                : 'text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Scale className="w-4 h-4 shrink-0" />
            <span>Setor</span>
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'PRICES'}
          onClick={() => setActiveSubTab('PRICES')}
          className={`min-h-[42px] py-2 px-1.5 sm:px-3 rounded-xl text-[12px] sm:text-[13.5px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'PRICES'
              ? 'bg-[#029459] text-white shadow-xs'
              : 'text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>Harga</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'OFFTAKER'}
          onClick={() => setActiveSubTab('OFFTAKER')}
          className={`min-h-[42px] py-2 px-1.5 sm:px-3 rounded-xl text-[12px] sm:text-[13.5px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'OFFTAKER'
              ? 'bg-[#029459] text-white shadow-xs'
              : 'text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Truck className="w-4 h-4 shrink-0" />
          <span>Penjualan</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'HISTORY'}
          onClick={() => setActiveSubTab('HISTORY')}
          className={`min-h-[42px] py-2 px-1.5 sm:px-3 rounded-xl text-[12px] sm:text-[13.5px] font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'HISTORY'
              ? 'bg-[#029459] text-white shadow-xs'
              : 'text-slate-800 hover:bg-slate-50'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span>Riwayat</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* SUB-TAB 1: SETOR (TIMBANG & SETOR + STOK GUDANG)                      */}
      {/* ===================================================================== */}
      {activeSubTab === 'WEIGH' && isBankOperator && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Card 1: Timbang & Setor */}
          <section className="lg:col-span-7 bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-4">
              <Weight className="w-5 h-5 text-[#028056] shrink-0" />
              <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight">
                Timbang &amp; Setor
              </h2>
            </div>

            <form onSubmit={handleDepositSubmit} className="space-y-3.5">
              {/* Nasabah Selector Row */}
              <div className="flex items-center gap-3">
                <span className="text-[12.5px] font-semibold text-slate-600 w-[64px] shrink-0">
                  Nasabah
                </span>
                <div className="relative flex-1 min-w-0 bg-white border border-slate-200/90 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 focus-within:border-[#028056] transition">
                  <div className="min-w-0 pointer-events-none">
                    <div className="text-[14px] font-extrabold text-slate-950 truncate leading-snug">
                      {selectedHh?.headName || 'Pilih Nasabah'}
                    </div>
                    <div className="text-[11.5px] text-slate-500 font-medium tabular-nums truncate">
                      {selectedHh ? `${selectedHh.code} • ${selectedHh.rw}` : '-'}
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-600 shrink-0 pointer-events-none" />
                  <select
                    aria-label="Pilih Nasabah"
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
              </div>

              {/* Material Selector Row + Quick Picker Trigger */}
              <div className="flex items-center gap-3">
                <span className="text-[12.5px] font-semibold text-slate-600 w-[64px] shrink-0">
                  Material
                </span>
                <div className="flex-1 min-w-0 flex items-stretch gap-2">
                  <div className="relative flex-1 min-w-0 bg-white border border-slate-200/90 rounded-2xl px-2.5 py-2 flex items-center justify-between gap-2 focus-within:border-[#028056] transition">
                    <div className="flex items-center gap-2 min-w-0 pointer-events-none">
                      {selectedMat && (
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            selectedMat.name.toLowerCase().includes('pet bening')
                              ? 'bg-[#e6f9ef] text-[#047857]'
                              : `${getCategoryStyle(selectedMat.category).bg} ${
                                  getCategoryStyle(selectedMat.category).text
                                }`
                          }`}
                        >
                          <CategoryIcon
                            category={selectedMat.category}
                            name={selectedMat.name}
                            className="w-4 h-4"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-extrabold text-slate-950 truncate leading-tight">
                          {selectedMat?.name || 'Pilih Material'}
                        </div>
                        <div className="text-[11.5px] text-slate-500 font-semibold tabular-nums truncate">
                          Rp{(selectedMat?.purchasePricePerKg || 0).toLocaleString('id-ID')}/kg
                        </div>
                      </div>
                    </div>
                    <ChevronDown className="w-4 h-4 text-slate-600 shrink-0 pointer-events-none" />
                    <select
                      aria-label="Pilih Material"
                      value={selectedMatId}
                      onChange={(e) => setSelectedMatId(e.target.value)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} — Rp{m.purchasePricePerKg.toLocaleString('id-ID')}/kg
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMaterialPickerModal(true)}
                    className="bg-[#e6f9ef] hover:bg-[#d1f4e2] text-[#047857] rounded-2xl px-2.5 sm:px-3 py-2 text-left shrink-0 transition cursor-pointer flex flex-col justify-center"
                  >
                    <span className="text-[12px] font-extrabold inline-flex items-center gap-1 leading-tight whitespace-nowrap">
                      <List className="w-3.5 h-3.5" />
                      <span>Pilih material</span>
                    </span>
                    <span className="text-[10.5px] text-[#047857]/80 font-semibold mt-0.5 whitespace-nowrap">
                      {materials.length} item tersedia
                    </span>
                  </button>
                </div>
              </div>

              {/* Weight Equation Strip: Gross - Rafaksi = Netto */}
              <div className="flex items-center gap-1.5 sm:gap-2.5 pt-0.5">
                <div className="flex-1 bg-[#f8fafb] border border-slate-200/90 rounded-2xl px-2 py-2.5 text-center focus-within:border-[#028056] focus-within:bg-white transition">
                  <label
                    htmlFor="wb-gross-kg"
                    className="block text-[11.5px] font-medium text-slate-600 leading-tight"
                  >
                    Gross (kg)
                  </label>
                  <input
                    id="wb-gross-kg"
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={grossInputKg}
                    onChange={(e) => setGrossInputKg(parseFloat(e.target.value) || 0)}
                    className="w-full bg-transparent text-center text-[22px] sm:text-[25px] font-extrabold text-slate-950 tabular-nums focus:outline-none mt-0.5"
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
                    htmlFor="wb-rafaksi-kg"
                    className="block text-[11.5px] font-medium text-slate-600 leading-tight"
                  >
                    Rafaksi (kg)
                  </label>
                  <input
                    id="wb-rafaksi-kg"
                    type="number"
                    step="0.1"
                    min="0"
                    value={deductionInputKg}
                    onChange={(e) => setDeductionInputKg(parseFloat(e.target.value) || 0)}
                    className="w-full bg-transparent text-center text-[22px] sm:text-[25px] font-extrabold text-slate-950 tabular-nums focus:outline-none mt-0.5"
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
                  <div className="text-[22px] sm:text-[25px] font-extrabold text-[#023529] tabular-nums mt-0.5">
                    {netKg.toFixed(2).replace('.', ',')}
                  </div>
                </div>
              </div>

              {/* Catatan Row */}
              <div className="flex items-center gap-3">
                <label
                  htmlFor="wb-notes"
                  className="text-[12px] font-medium text-slate-600 whitespace-nowrap shrink-0"
                >
                  Catatan (opsional)
                </label>
                <input
                  id="wb-notes"
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="Contoh: Botol sudah dipilah"
                  className="flex-1 min-w-0 bg-[#f8fafb] border border-slate-200/90 rounded-xl px-3 py-2 text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#028056]"
                />
              </div>

              {/* Deep Forest-Green Credit Summary & Save CTA */}
              <div className="rounded-2xl bg-gradient-to-br from-[#024d2f] via-[#024329] to-[#01321e] text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_8px_20px_rgba(2,67,41,0.2)]">
                <div className="min-w-0">
                  <div className="text-[12px] text-emerald-100/85 font-semibold">
                    Saldo dikreditkan
                  </div>
                  <div className="text-[22px] sm:text-[28px] font-extrabold text-white tracking-tight leading-none tabular-nums mt-1">
                    Rp{totalAmountRp.toLocaleString('id-ID')}
                  </div>
                  <div className="text-[12px] text-emerald-100/80 font-medium mt-1 tabular-nums">
                    {netKg.toFixed(1).replace('.', ',')} kg × Rp
                    {(selectedMat?.purchasePricePerKg || 0).toLocaleString('id-ID')}
                  </div>
                </div>

                <div className="hidden sm:block w-px h-11 bg-white/20 shrink-0" />

                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[46px] px-4 py-2.5 bg-white hover:bg-emerald-50 active:scale-[0.99] text-[#024329] font-extrabold rounded-2xl text-[14px] shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span className="w-5 h-5 rounded-full bg-[#029459] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                  <span>Simpan &amp; Kredit Saldo</span>
                </button>
              </div>
            </form>
          </section>

          {/* Card 2: Stok Gudang */}
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-5 h-5 text-[#028056] shrink-0" />
                <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight truncate">
                  Stok Gudang
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowAllInventory((prev) => !prev)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#d7f7e6] hover:bg-[#c0f0d8] text-[#047857] text-[12px] font-bold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{showAllInventory ? 'Ringkas' : 'Lihat semua'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {visibleInventory.map((inv) => {
                const catStyle =
                  inv.name.toLowerCase().includes('pet bening')
                    ? { bg: 'bg-[#e6f9ef]', text: 'text-[#047857]' }
                    : getCategoryStyle(inv.category);
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => {
                      const matched = materials.find(
                        (m) =>
                          m.code === inv.materialCode ||
                          m.name.toLowerCase().includes(inv.name.toLowerCase().split(' ')[0])
                      );
                      if (matched) {
                        setSelectedMatId(matched.id);
                        showSuccess(`Material ${matched.name} dipilih untuk timbangan.`);
                      }
                    }}
                    className="w-full py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 rounded-xl px-1 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${catStyle.bg} ${catStyle.text}`}
                      >
                        <CategoryIcon category={inv.category} name={inv.name} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-extrabold text-slate-950 leading-tight truncate">
                          {inv.name}
                        </div>
                        <div className="text-[11.5px] text-slate-500 font-medium truncate mt-0.5">
                          {inv.category} • {inv.locationBin}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[15px] font-extrabold text-slate-950 tabular-nums">
                        {inv.currentStockKg} kg
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                );
              })}
            </div>

            {hiddenInventoryCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllInventory(true)}
                className="mt-3 pt-3 border-t border-slate-100 w-full flex items-center justify-between text-[13px] font-extrabold text-[#047857] hover:text-[#026946] cursor-pointer"
              >
                <span>Material stok lainnya tersedia ({hiddenInventoryCount} item)</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: HARGA (KATALOG HARGA MATERIAL)                             */}
      {/* ===================================================================== */}
      {activeSubTab === 'PRICES' && (
        <section className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5 space-y-3.5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Layers className="w-6 h-6 text-[#028056] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight leading-tight truncate">
                  Katalog Harga Material
                </h2>
                <p className="text-[12px] text-slate-500 font-medium mt-0.5">
                  Diperbarui {formatShortIndonesianDate(latestEffectiveDate)}
                </p>
              </div>
            </div>

            {isBankOperator && (
              <button
                type="button"
                onClick={openAddMaterial}
                className="bg-[#029459] hover:bg-[#027d4b] text-white text-[13px] font-extrabold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Material</span>
              </button>
            )}
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={priceSearch}
              onChange={(e) => setPriceSearch(e.target.value)}
              placeholder="Cari material atau kode"
              className="w-full h-9 sm:h-10 bg-[#f8fafb] border border-slate-200/90 rounded-xl pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#028056]"
            />
          </div>

          {/* Category Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'PLASTIC', label: 'Plastik' },
                { id: 'PAPER', label: 'Kertas' },
                { id: 'METAL', label: 'Logam' },
                { id: 'GLASS', label: 'Kaca' },
              ] as { id: MaterialCategoryFilter; label: string }[]
            ).map((cat) => {
              const isActive = priceCategoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setPriceCategoryFilter(cat.id)}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#029459] text-white shadow-xs'
                      : 'bg-white border border-slate-200/90 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Compact Material Cards List (1 col on mobile, 2 cols on lg desktop) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {filteredMaterials.map((mat) => {
              const margin = mat.sellingPricePerKg - mat.purchasePricePerKg;
              const catStyle =
                mat.name.toLowerCase().includes('pet bening')
                  ? { bg: 'bg-[#e6f9ef]', text: 'text-[#047857]' }
                  : getCategoryStyle(mat.category);
              const isMenuOpen = actionMenuMatId === mat.id;

              return (
                <div
                  key={mat.id}
                  className="relative bg-white rounded-2xl border border-slate-200/85 px-3 py-2.5 flex items-center justify-between gap-2.5 hover:border-emerald-300 transition"
                >
                  {/* Left: Icon + Name + Code/Grade */}
                  <div className="flex items-center gap-2.5 min-w-0 w-[44%] sm:w-[46%]">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${catStyle.bg} ${catStyle.text}`}
                    >
                      <CategoryIcon category={mat.category} name={mat.name} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-extrabold text-slate-950 leading-tight truncate">
                        {mat.name}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="text-[11px] font-mono text-slate-500">{mat.code}</span>
                        <span className="text-[10px] font-bold bg-[#eef2f5] text-slate-700 px-1.5 py-0.5 rounded-full leading-none">
                          {mat.grade.length <= 2 ? `Grade ${mat.grade}` : mat.grade}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Beli/kg, Jual/kg, Stok & Margin */}
                  <div className="flex-1 min-w-0 border-l border-slate-100 pl-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <span className="block text-[10px] text-slate-500 font-medium leading-none">
                          Beli/kg
                        </span>
                        <span className="block text-[13px] font-extrabold text-[#047857] tabular-nums mt-0.5 whitespace-nowrap">
                          Rp{mat.purchasePricePerKg.toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500 font-medium leading-none">
                          Jual/kg
                        </span>
                        <span className="block text-[13px] font-extrabold text-[#047857] tabular-nums mt-0.5 whitespace-nowrap">
                          Rp{mat.sellingPricePerKg.toLocaleString('id-ID')}
                        </span>
                      </div>
                    </div>
                    <div className="text-[10.5px] text-slate-500 font-medium tabular-nums mt-1 truncate">
                      Stok: {mat.stockKg.toLocaleString('id-ID')} kg • Margin: Rp
                      {margin.toLocaleString('id-ID')}/kg
                    </div>
                  </div>

                  {/* Overflow Action Menu (for Operators) */}
                  {isBankOperator && (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setActionMenuMatId(isMenuOpen ? null : mat.id)}
                        aria-label={`Opsi ${mat.name}`}
                        className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {isMenuOpen && (
                        <div className="absolute right-0 top-9 z-20 w-36 bg-white border border-slate-200 rounded-xl shadow-lg p-1 text-xs animate-fadeIn">
                          <button
                            type="button"
                            onClick={() => openEditMaterial(mat)}
                            className="w-full px-2.5 py-2 rounded-lg text-left font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                            <span>Edit Harga</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionMenuMatId(null);
                              setDeleteConfirmMat(mat);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredMaterials.length === 0 && (
              <div className="lg:col-span-2 text-center py-8 text-xs text-slate-500 bg-[#f8fafb] rounded-2xl border border-slate-200/70">
                Tidak ada material yang cocok dengan pencarian atau kategori tersebut.
              </div>
            )}
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: PENJUALAN (PENJUALAN OFF-TAKER + MITRA + RIWAYAT)          */}
      {/* ===================================================================== */}
      {activeSubTab === 'OFFTAKER' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Left Column (Penjualan Form + Riwayat Penjualan) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Card 1: Penjualan Off-taker Form */}
            <section className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
              <div className="flex items-center gap-2 mb-3.5">
                <Truck className="w-5 h-5 text-[#028056] shrink-0" />
                <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight">
                  Penjualan Off-taker
                </h2>
              </div>

              {isBankOperator ? (
                <form onSubmit={handleOfftakerSaleSubmit} className="space-y-3.5">
                  {/* Pembeli + Payment Term Tag */}
                  <div>
                    <label className="block text-[12px] font-medium text-slate-600 mb-1">
                      Pembeli
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <select
                          value={saleOfftakerId}
                          onChange={(e) => setSaleOfftakerId(e.target.value)}
                          className="w-full appearance-none bg-white border border-slate-200/90 rounded-xl px-3 py-2.5 pr-8 text-[13.5px] font-extrabold text-slate-950 focus:outline-none focus:border-[#028056] cursor-pointer truncate"
                        >
                          {offtakers.map((off) => (
                            <option key={off.id} value={off.id}>
                              {off.companyName}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      {selectedSaleOfftaker && (
                        <div className="bg-[#f4f7f9] border border-slate-200/70 rounded-xl px-2.5 py-2.5 text-[12px] font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 max-w-[130px] truncate">
                          <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="truncate">{selectedSaleOfftaker.paymentTerm}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Material + Stock Tag */}
                  <div>
                    <label className="block text-[12px] font-medium text-slate-600 mb-1">
                      Material
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <select
                          value={saleMatId}
                          onChange={(e) => {
                            setSaleMatId(e.target.value);
                            const m = materials.find((mat) => mat.id === e.target.value);
                            if (m) setSalePriceInput(m.sellingPricePerKg);
                          }}
                          className="w-full appearance-none bg-white border border-slate-200/90 rounded-xl px-3 py-2.5 pr-8 text-[13.5px] font-extrabold text-slate-950 focus:outline-none focus:border-[#028056] cursor-pointer truncate"
                        >
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      <div className="w-px h-7 bg-slate-200 shrink-0" />

                      <div className="bg-[#f4f7f9] border border-slate-200/70 rounded-xl px-3 py-2.5 text-[12.5px] font-medium text-slate-600 shrink-0 whitespace-nowrap tabular-nums">
                        Stok:{' '}
                        <strong className="font-extrabold text-slate-950">
                          {selectedSaleMat?.stockKg ?? 0} kg
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* 2-Col Numeric Inputs: Berat Jual & Harga/kg */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="sale-weight-kg"
                        className="block text-[12px] font-medium text-slate-600 mb-1"
                      >
                        Berat jual (kg)
                      </label>
                      <input
                        id="sale-weight-kg"
                        type="number"
                        min={1}
                        value={saleWeightKg}
                        onChange={(e) => setSaleWeightKg(Number(e.target.value))}
                        className="w-full bg-[#f8fafb] border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-[16px] font-extrabold text-slate-950 tabular-nums focus:outline-none focus:bg-white focus:border-[#028056]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="sale-price-rp"
                        className="block text-[12px] font-medium text-slate-600 mb-1"
                      >
                        Harga/kg (Rp)
                      </label>
                      <input
                        id="sale-price-rp"
                        type="number"
                        min={0}
                        value={salePriceInput}
                        onChange={(e) => setSalePriceInput(Number(e.target.value))}
                        className="w-full bg-[#f8fafb] border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-[16px] font-extrabold text-slate-950 tabular-nums focus:outline-none focus:bg-white focus:border-[#028056]"
                      />
                    </div>
                  </div>

                  {/* Deep Forest-Green Total & Margin Box + Proses Penjualan CTA */}
                  <div className="rounded-2xl bg-gradient-to-br from-[#024d2f] via-[#024127] to-[#01311d] text-white p-4 shadow-[0_8px_20px_rgba(2,65,39,0.2)]">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <Coins className="w-5 h-5 text-emerald-200/90 shrink-0 mt-1" />
                        <div className="min-w-0">
                          <div className="text-[11.5px] text-emerald-100/80 font-medium">
                            Total penjualan
                          </div>
                          <div className="text-[21px] sm:text-[24px] font-extrabold text-[#6ee7b7] tracking-tight leading-tight tabular-nums truncate">
                            Rp{totalSaleValueRp.toLocaleString('id-ID')}
                          </div>
                        </div>
                      </div>

                      <div className="w-px h-10 bg-white/20 shrink-0" />

                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <BarChart2 className="w-5 h-5 text-emerald-200/90 shrink-0 mt-1" />
                        <div className="min-w-0">
                          <div className="text-[11.5px] text-emerald-100/80 font-medium">
                            Estimasi margin
                          </div>
                          <div className="text-[21px] sm:text-[24px] font-extrabold text-white tracking-tight leading-tight tabular-nums truncate">
                            Rp{estimatedSaleMarginRp.toLocaleString('id-ID')}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="mt-3.5 w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#02a664] hover:bg-[#029157] active:scale-[0.99] text-white font-extrabold text-[14.5px] border border-emerald-300/50 flex items-center justify-center gap-2 transition cursor-pointer shadow-md"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Proses Penjualan</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-4 rounded-2xl bg-[#f4f7f9] border border-slate-200/80 text-xs text-slate-600 font-medium">
                  Hanya Operator Bank Sampah atau Manajer TPS yang dapat mencatat transaksi penjualan ke off-taker.
                </div>
              )}
            </section>

            {/* Card 3: Riwayat Penjualan (Collapsible) */}
            <section className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
              <button
                type="button"
                onClick={() => setShowSalesHistoryBody((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <History className="w-5 h-5 text-[#028056] shrink-0" />
                  <h2 className="text-[16.5px] font-extrabold text-slate-950 tracking-tight">
                    Riwayat Penjualan
                  </h2>
                </div>
                {showSalesHistoryBody ? (
                  <ChevronUp className="w-5 h-5 text-slate-500" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-500" />
                )}
              </button>

              <div className="mt-3 bg-[#d7f7e6]/75 text-[#023529] rounded-xl px-3.5 py-2 text-[13px] font-extrabold tabular-nums">
                Omzet tercatat Rp{totalRecordedOmzetRp.toLocaleString('id-ID')}
              </div>

              {showSalesHistoryBody && (
                <div className="mt-3">
                  {materialSales.length > 0 ? (
                    <div className="divide-y divide-slate-100">
                      {materialSales.map((sale) => (
                        <div
                          key={sale.id}
                          className="py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-950 truncate">
                              {sale.offtakerName}
                            </div>
                            <div className="text-[11.5px] text-slate-500 mt-0.5 truncate">
                              {sale.materialName} • {sale.weightKg} kg • {sale.transactionDate}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-extrabold text-[#047857] tabular-nums">
                              Rp{sale.totalSaleRp.toLocaleString('id-ID')}
                            </div>
                            <div className="text-[11px] font-bold text-blue-600 tabular-nums">
                              +Rp{sale.marginRp.toLocaleString('id-ID')}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-5 text-center text-[13px] text-slate-500 font-medium">
                      Belum ada penjualan
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Card 2 Mitra Off-taker */}
          <section className="lg:col-span-5 bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-5 h-5 text-[#028056] shrink-0" />
                <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight truncate">
                  Mitra Off-taker
                </h2>
              </div>

              {isBankOperator && (
                <button
                  type="button"
                  onClick={openAddOfftaker}
                  className="bg-[#029459] hover:bg-[#027d4b] text-white text-[13px] font-extrabold px-3.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Mitra</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {offtakers.map((off, idx) => {
                const tint = getPartnerIconTint(idx);
                const badge = getContractBadge(off.contractStatus);
                return (
                  <div
                    key={off.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tint.bg} ${tint.text}`}
                      >
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-extrabold text-slate-950 leading-tight truncate">
                          {off.companyName}
                        </div>
                        <div className="text-[12px] text-slate-500 font-medium truncate mt-0.5">
                          {off.paymentTerm}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[11.5px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${badge.className}`}
                      >
                        {badge.label}
                      </span>

                      {isBankOperator && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditOfftaker(off)}
                            title="Edit Mitra"
                            aria-label={`Edit ${off.companyName}`}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-blue-600 transition cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <div className="w-px h-4 bg-slate-200" />
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmOff(off)}
                            title="Hapus Mitra"
                            aria-label={`Hapus ${off.companyName}`}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSaleOfftakerId(off.id);
                          showSuccess(`${off.companyName} dipilih sebagai pembeli.`);
                        }}
                        aria-label={`Pilih ${off.companyName}`}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 4: RIWAYAT (BUKU MUTASI BANK SAMPAH)                          */}
      {/* ===================================================================== */}
      {activeSubTab === 'HISTORY' && (
        <section className="bg-white rounded-[22px] border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.04)] p-4 sm:p-5 space-y-3.5">
          {/* Header */}
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#028056] shrink-0" />
            <h2 className="text-[17px] font-extrabold text-slate-950 tracking-tight">
              Buku Mutasi Bank Sampah
            </h2>
          </div>

          {/* Search & Filter Dropdown Row */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Cari nasabah, kode, material"
                className="w-full h-9 sm:h-10 bg-[#f8fafb] border border-slate-200/90 rounded-xl pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#028056]"
              />
            </div>

            <div className="relative shrink-0">
              <Filter className="w-3.5 h-3.5 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Filter tipe mutasi"
                value={ledgerFilter}
                onChange={(e) => setLedgerFilter(e.target.value as typeof ledgerFilter)}
                className="appearance-none h-9 sm:h-10 bg-[#f8fafb] border border-slate-200/90 rounded-xl pl-8 pr-7 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#028056] cursor-pointer"
              >
                <option value="ALL">Semua mutasi</option>
                <option value="DEPOSIT">Setoran</option>
                <option value="WITHDRAWAL">Penarikan</option>
                <option value="VOIDED">Void</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-600 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* 4-Pill Segmented Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200/90 p-1 grid grid-cols-4 items-center text-[12.5px] font-bold">
            {(
              [
                { id: 'ALL', label: 'Semua' },
                { id: 'DEPOSIT', label: 'Setoran' },
                { id: 'WITHDRAWAL', label: 'Penarikan' },
                { id: 'VOIDED', label: 'Void' },
              ] as { id: typeof ledgerFilter; label: string }[]
            ).map((opt) => {
              const isActive = ledgerFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLedgerFilter(opt.id)}
                  className={`py-1.5 px-2 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#029459] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Transaction Count Strip */}
          <div className="bg-[#e6f9ef]/70 text-[#023529] text-[13px] font-bold px-3.5 py-2 rounded-xl tabular-nums">
            {filteredTransactions.length} transaksi
          </div>

          {/* Transactions Content OR Illustrated Empty State */}
          {filteredTransactions.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    tx.voided ? 'opacity-65' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-extrabold text-slate-950 truncate">
                        {tx.householdName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {tx.householdCode}
                      </span>
                      {tx.voided ? (
                        <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                          Void
                        </span>
                      ) : (
                        <span
                          className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                            tx.type === 'DEPOSIT'
                              ? 'bg-[#d7f7e6] text-[#047857]'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {tx.type === 'DEPOSIT' ? 'Setoran' : 'Penarikan'}
                        </span>
                      )}
                    </div>

                    <div
                      className={`text-[12px] text-slate-600 mt-0.5 ${
                        tx.voided ? 'line-through' : ''
                      }`}
                    >
                      {tx.materialName}
                      {tx.netWeightKg > 0 ? ` • ${tx.netWeightKg} kg` : ''} • {tx.operatorName}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {new Date(tx.timestamp).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {tx.voided && tx.voidedBy ? ` • Void oleh ${tx.voidedBy}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      className={`text-[15px] font-extrabold tabular-nums ${
                        tx.voided
                          ? 'text-slate-400 line-through'
                          : tx.type === 'DEPOSIT'
                          ? 'text-[#047857]'
                          : 'text-rose-600'
                      }`}
                    >
                      {tx.type === 'DEPOSIT' ? '+' : '-'}Rp
                      {Math.abs(tx.amountRp).toLocaleString('id-ID')}
                    </span>

                    {canVoidTransaction && !tx.voided && (
                      <button
                        type="button"
                        onClick={() => setVoidConfirmTx(tx)}
                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Void</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center">
              <div className="w-28 h-28 rounded-full bg-[#d7f7e6] flex items-center justify-center mx-auto text-[#028056]">
                <svg
                  viewBox="0 0 64 64"
                  className="w-16 h-16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="14" y="10" width="32" height="44" rx="4" />
                  <path d="M10 18h6M10 28h6M10 38h6" />
                  <path d="M24 22l6-4 6 4M24 27h12M24 35h8M24 41h6" />
                  <circle cx="44" cy="44" r="9" fill="#d7f7e6" />
                  <path d="M51 51l6 6" />
                </svg>
              </div>
              <h3 className="text-[20px] font-extrabold text-slate-950 mt-4">Belum ada transaksi</h3>
              <p className="text-[13px] text-slate-500 font-medium mt-1">
                Setoran dan penarikan nasabah akan tampil di sini.
              </p>

              {isBankOperator && (
                <button
                  type="button"
                  onClick={() => setActiveSubTab('WEIGH')}
                  className="mt-5 px-6 py-3 bg-[#029459] hover:bg-[#027d4b] text-white font-extrabold rounded-2xl text-[14.5px] inline-flex items-center gap-2 shadow-md transition cursor-pointer"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                  <span>Catat Setoran</span>
                </button>
              )}
            </div>
          )}

          {/* Bottom Admin Void Info Strip */}
          <div className="bg-[#e6f9ef]/75 border border-emerald-200/60 rounded-2xl px-3.5 py-2.5 flex items-center gap-3 text-[12.5px] text-slate-800 font-medium">
            <ShieldCheck className="w-5 h-5 text-[#028056] shrink-0" />
            <div className="w-px h-5 bg-emerald-200 shrink-0" />
            <span>Transaksi keliru dapat dibatalkan oleh admin.</span>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* MODALS (z-[100] clean cohesive light cards)                           */}
      {/* ===================================================================== */}

      {/* Quick Material Picker Modal */}
      {showMaterialPickerModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl animate-fadeIn max-h-[85vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-950">Pilih Material Setoran</h3>
              <button
                type="button"
                onClick={() => setShowMaterialPickerModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup pemilih material"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {materials.map((mat) => {
                const isSelected = mat.id === selectedMatId;
                return (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => {
                      setSelectedMatId(mat.id);
                      setShowMaterialPickerModal(false);
                    }}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#e6f9ef] border-[#028056]'
                        : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <div className="text-[13px] font-extrabold text-slate-950 truncate">
                      {mat.name}
                    </div>
                    <div className="text-[12px] font-bold text-[#047857] tabular-nums mt-0.5">
                      Rp{mat.purchasePricePerKg.toLocaleString('id-ID')}/kg
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5 tabular-nums">
                      {mat.code} • Stok {mat.stockKg} kg
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bank Sampah Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[#028056]" />
                <span>Pengaturan Bank Sampah</span>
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
                <span className="text-slate-500">Total Material Katalog</span>
                <span className="font-bold text-slate-900 tabular-nums">{materials.length} item</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Stok Gudang</span>
                <span className="font-bold text-[#047857] tabular-nums">
                  {inventory.reduce((s, i) => s + i.currentStockKg, 0).toLocaleString('id-ID')} kg
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Omzet Penjualan Off-taker</span>
                <span className="font-bold text-[#047857] tabular-nums">
                  Rp{totalRecordedOmzetRp.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-2xl border border-slate-200 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold text-slate-900">Biaya Sortir/Press per kg (Rp)</div>
                <div className="text-[11px] text-slate-500">Digunakan untuk estimasi margin bersih</div>
              </div>
              <input
                type="number"
                min={0}
                step={50}
                value={sortingCostPerKg}
                onChange={(e) => setSortingCostPerKg(Number(e.target.value) || 0)}
                className="w-24 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-right font-extrabold text-slate-900 tabular-nums"
              />
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="px-5 py-2.5 bg-[#029459] hover:bg-[#027d4b] text-white font-bold rounded-xl text-xs cursor-pointer"
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Material Modal */}
      {matModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-950">
                {editingMat ? `Edit Material: ${editingMat.code}` : 'Tambah Material Bank Sampah'}
              </h3>
              <button
                type="button"
                onClick={() => setMatModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup modal material"
              >
                <X className="w-4 h-4" />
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
                    placeholder="PL-PET-01"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono font-bold"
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
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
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
                  placeholder="PET Bening"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori:</label>
                <select
                  value={matCategory}
                  onChange={(e) => setMatCategory(e.target.value as WasteMaterial['category'])}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                >
                  <option value="PLASTIC">Plastik (PLASTIC)</option>
                  <option value="PAPER">Kertas (PAPER)</option>
                  <option value="METAL">Logam (METAL)</option>
                  <option value="GLASS">Kaca (GLASS)</option>
                  <option value="ORGANIC_PROCESSED">Organik Olahan</option>
                  <option value="OTHER">Lainnya</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Beli/kg (Rp):</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={matPurchasePrice}
                    onChange={(e) => setMatPurchasePrice(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-extrabold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jual/kg (Rp):</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={matSellingPrice}
                    onChange={(e) => setMatSellingPrice(Number(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-extrabold text-[#047857]"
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
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-extrabold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMatModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#029459] hover:bg-[#027d4b] text-white cursor-pointer shadow-sm"
                >
                  {editingMat ? 'Simpan Perubahan' : 'Tambah Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Material Confirmation */}
      {deleteConfirmMat && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-base font-extrabold text-slate-950">Hapus Material Katalog?</h3>
            <p className="text-xs text-slate-600 mt-1.5">
              Hapus <strong>{deleteConfirmMat.name}</strong> ({deleteConfirmMat.code}) dari daftar harga Bank Sampah?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmMat(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteMaterial(deleteConfirmMat.id);
                  showSuccess(`Material ${deleteConfirmMat.name} dihapus.`);
                  setDeleteConfirmMat(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Offtaker Modal */}
      {offModalOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl animate-fadeIn max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-950">
                {editingOff ? `Edit Mitra: ${editingOff.companyName}` : 'Tambah Mitra Off-taker Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setOffModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Tutup modal mitra"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOfftaker} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Nama Perusahaan / Recycler:</label>
                <input
                  type="text"
                  required
                  value={offCompany}
                  onChange={(e) => setOffCompany(e.target.value)}
                  placeholder="PT Daur Lestari Nusantara"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Nama PIC:</label>
                  <input
                    type="text"
                    required
                    value={offName}
                    onChange={(e) => setOffName(e.target.value)}
                    placeholder="Bpk. Hendra"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">No. Telepon:</label>
                  <input
                    type="text"
                    value={offPhone}
                    onChange={(e) => setOffPhone(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Syarat Bayar:</label>
                  <input
                    type="text"
                    required
                    value={offPaymentTerm}
                    onChange={(e) => setOffPaymentTerm(e.target.value)}
                    placeholder="Tempo 7 hari"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Status Kontrak:</label>
                  <select
                    value={offContractStatus}
                    onChange={(e) => setOffContractStatus(e.target.value as Offtaker['contractStatus'])}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold"
                  >
                    <option value="ACTIVE">Aktif</option>
                    <option value="TRIAL">Trial</option>
                    <option value="EXPIRED">Berakhir</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Material Diterima (pisah koma):</label>
                <input
                  type="text"
                  value={offMaterialsText}
                  onChange={(e) => setOffMaterialsText(e.target.value)}
                  placeholder="PLASTIC, PAPER, METAL"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOffModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[#029459] hover:bg-[#027d4b] text-white cursor-pointer shadow-sm"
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
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-base font-extrabold text-slate-950">Hapus Mitra Off-taker?</h3>
            <p className="text-xs text-slate-600 mt-1.5">
              Hapus <strong>{deleteConfirmOff.companyName}</strong> dari daftar mitra resmi off-taker?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOff(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteOfftaker(deleteConfirmOff.id);
                  showSuccess(`Mitra ${deleteConfirmOff.companyName} telah dihapus.`);
                  setDeleteConfirmOff(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void Transaction Confirmation */}
      {voidConfirmTx && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl animate-fadeIn">
            <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600" />
              <span>Void / Batalkan Transaksi?</span>
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Transaksi <strong>{voidConfirmTx.id}</strong> milik{' '}
              <strong>{voidConfirmTx.householdName}</strong> ({voidConfirmTx.materialName}, Rp
              {Math.abs(voidConfirmTx.amountRp).toLocaleString('id-ID')}) akan dibatalkan. Saldo
              nasabah dan stok gudang otomatis dipulihkan.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidConfirmTx(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmVoidTx}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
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
