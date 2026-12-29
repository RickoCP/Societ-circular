/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp, getSubscriptionFeeRp } from '../context/AppContext';
import { CashflowEntry, SubscriptionType } from '../types';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Coins,
  Eye,
  Factory,
  FileText,
  Fuel,
  HardHat,
  Home,
  Info,
  Leaf,
  MoreVertical,
  Pencil,
  Plus,
  Receipt,
  Recycle,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Tag,
  Trash2,
  User,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';

const MONTHS_ID_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const AVATAR_PALETTES = [
  'bg-[#FFE4E6] text-[#BE123C]',
  'bg-[#D8F5E5] text-[#0E6A42]',
  'bg-[#DBEAFE] text-[#1D4ED8]',
  'bg-[#EDE9FE] text-[#6D28D9]',
  'bg-[#FEF0C7] text-[#9A5B13]',
  'bg-[#E0F2FE] text-[#0369A1]',
];

function formatRp(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('id-ID');
  return amount < 0 ? `-Rp${abs}` : `Rp${abs}`;
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11 || Number.isNaN(day)) return isoDate;
  return `${day} ${MONTHS_ID_SHORT[monthIdx]}`;
}

function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(Ibu|Pak|Bapak|Hj\.|H\.)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'WG';
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0]}${cleaned[cleaned.length - 1][0]}`.toUpperCase();
}

function getCategoryDisplay(entry: CashflowEntry): {
  label: string;
  pillClass: string;
  iconBg: string;
  icon: React.ReactNode;
} {
  if (entry.type === 'INCOME') {
    switch (entry.category) {
      case 'SUBSCRIPTION_IURAN':
        return {
          label: 'Iuran',
          pillClass: 'bg-[#DDF7E9] text-[#046E42]',
          iconBg: 'bg-[#E7F9EF] text-[#029459]',
          icon: <Users className="w-4.5 h-4.5" />,
        };
      case 'RECYCLABLE_SALE':
        return {
          label: 'Penjualan',
          pillClass: 'bg-[#DDF7E9] text-[#046E42]',
          iconBg: 'bg-[#E7F9EF] text-[#029459]',
          icon: <Recycle className="w-4.5 h-4.5" />,
        };
      case 'COMPOST_SALE':
      case 'MAGGOT_SALE':
        return {
          label: 'Penjualan',
          pillClass: 'bg-[#DDF7E9] text-[#046E42]',
          iconBg: 'bg-[#E7F9EF] text-[#029459]',
          icon: <Leaf className="w-4.5 h-4.5" />,
        };
      case 'CARBON_SALE_RECEIPT':
        return {
          label: 'Carbon (Bridge)',
          pillClass: 'bg-[#CCFBF1] text-[#0F766E]',
          iconBg: 'bg-[#E6FFFA] text-[#0D9488]',
          icon: <ShieldCheck className="w-4.5 h-4.5" />,
        };
      case 'CARBON_REFUND_REVERSAL':
        return {
          label: 'Pembalik Carbon',
          pillClass: 'bg-[#FEF3C7] text-[#92400E]',
          iconBg: 'bg-[#FFFBEB] text-[#D97706]',
          icon: <ArrowLeftRight className="w-4.5 h-4.5" />,
        };
      default:
        return {
          label: 'Pemasukan',
          pillClass: 'bg-[#DDF7E9] text-[#046E42]',
          iconBg: 'bg-[#E7F9EF] text-[#029459]',
          icon: <Coins className="w-4.5 h-4.5" />,
        };
    }
  }

  switch (entry.category) {
    case 'SALARY':
      return {
        label: 'Operasional',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <HardHat className="w-4.5 h-4.5" />,
      };
    case 'FUEL_MAINTENANCE':
      return {
        label: 'Operasional',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <Fuel className="w-4.5 h-4.5" />,
      };
    case 'ELECTRICITY_UTILITY':
      return {
        label: 'Operasional',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <Zap className="w-4.5 h-4.5" />,
      };
    case 'CARBON_PROJECT_COST':
      return {
        label: 'Biaya Proyek Carbon',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <Leaf className="w-4.5 h-4.5" />,
      };
    case 'CARBON_VERIFICATION_COST':
      return {
        label: 'Biaya Verifikasi Carbon',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <ShieldCheck className="w-4.5 h-4.5" />,
      };
    case 'CARBON_EXCHANGE_FEE':
      return {
        label: 'Biaya Bursa Carbon',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <ArrowLeftRight className="w-4.5 h-4.5" />,
      };
    case 'CARBON_BENEFIT_PAYOUT':
      return {
        label: 'Bagi Hasil Carbon',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <Coins className="w-4.5 h-4.5" />,
      };
    default:
      return {
        label: 'Operasional',
        pillClass: 'bg-[#FFE4E6] text-[#BE123C]',
        iconBg: 'bg-[#FFF0F1] text-[#E11D48]',
        icon: <Receipt className="w-4.5 h-4.5" />,
      };
  }
}

function getPlanLabel(plan: SubscriptionType): string {
  switch (plan) {
    case 'RESIDENTIAL':
      return 'Rumah tangga';
    case 'BUSINESS_SMALL':
      return 'Usaha kecil';
    case 'BUSINESS_MEDIUM':
      return 'Usaha menengah';
    case 'BUSINESS_LARGE':
      return 'Usaha besar';
  }
}

export const FinanceView: React.FC = () => {
  const {
    currentUser,
    cashflow,
    households,
    subscriptionInvoices,
    weighings,
    batches,
    inventory,
    addCashflowEntry,
    updateCashflowEntry,
    deleteCashflowEntry,
    recordSubscriptionPayment,
    updateHouseholdSubscription,
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'CASHFLOW' | 'SUBSCRIPTIONS' | 'METRICS'>('CASHFLOW');

  // RBAC Checks for Finance
  const canManageCashflow = ['TREASURER', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);
  const isVillageAuditor = currentUser.role === 'VILLAGE_ADMIN';

  // Cashflow filter & pagination state
  const [cashSearch, setCashSearch] = useState('');
  const [cashTypeFilter, setCashTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  const [showAllCashflow, setShowAllCashflow] = useState(false);
  const [openCashMenuId, setOpenCashMenuId] = useState<string | null>(null);
  const [detailEntry, setDetailEntry] = useState<CashflowEntry | null>(null);

  // Cashflow Modal State (Create / Edit / Delete)
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CashflowEntry | null>(null);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryAmount, setEntryAmount] = useState<number>(100000);
  const [entryType, setEntryType] = useState<'INCOME' | 'EXPENSE'>('INCOME');
  const [entryCategory, setEntryCategory] = useState<CashflowEntry['category']>('SUBSCRIPTION_IURAN');
  const [entryDate, setEntryDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [entryRef, setEntryRef] = useState<string>('');
  const [deleteConfirmEntry, setDeleteConfirmEntry] = useState<CashflowEntry | null>(null);

  // Subscriptions filter & collapsible tariff state
  const [subSearch, setSubSearch] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [tariffOpen, setTariffOpen] = useState(true);
  const [showAllInvoices, setShowAllInvoices] = useState(false);
  const [openInvMenuId, setOpenInvMenuId] = useState<string | null>(null);
  const [editingPlanHhId, setEditingPlanHhId] = useState<string | null>(null);
  const [selectedNewPlan, setSelectedNewPlan] = useState<SubscriptionType>('RESIDENTIAL');

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const openCreateModal = () => {
    setOpenCashMenuId(null);
    setEditingEntry(null);
    setEntryType('INCOME');
    setEntryCategory('SUBSCRIPTION_IURAN');
    setEntryTitle('');
    setEntryAmount(100000);
    setEntryDate(new Date().toISOString().split('T')[0]);
    setEntryRef(`KSM-${Date.now().toString().slice(-4)}`);
    setShowEntryModal(true);
  };

  const openEditModal = (entry: CashflowEntry) => {
    setOpenCashMenuId(null);
    setDetailEntry(null);
    setEditingEntry(entry);
    setEntryType(entry.type);
    setEntryCategory(entry.category);
    setEntryTitle(entry.title);
    setEntryAmount(entry.amountRp);
    setEntryDate(entry.date);
    setEntryRef(entry.referenceNo || '');
    setShowEntryModal(true);
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCashflow) return;

    if (editingEntry) {
      updateCashflowEntry(editingEntry.id, {
        type: entryType,
        category: entryCategory,
        title: entryTitle.trim() || 'Mutasi Kas Operasional',
        amountRp: entryAmount,
        date: entryDate,
        referenceNo: entryRef.trim() || undefined,
      });
      showToast(`Mutasi kas "${entryTitle}" berhasil diperbarui.`);
    } else {
      addCashflowEntry({
        date: entryDate,
        referenceNo: entryRef.trim() || `KSM-${Date.now().toString().slice(-4)}`,
        type: entryType,
        category: entryCategory,
        title: entryTitle.trim() || 'Mutasi Kas Operasional',
        amountRp: entryAmount,
      });
      showToast(
        `Mutasi kas ${entryType === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'} ${formatRp(entryAmount)} berhasil dicatat.`
      );
    }

    setShowEntryModal(false);
    setEditingEntry(null);
    setEntryTitle('');
  };

  const handleDeleteEntry = (entry: CashflowEntry) => {
    if (!canManageCashflow) return;
    deleteCashflowEntry(entry.id);
    setDeleteConfirmEntry(null);
    showToast(`Mutasi kas "${entry.title}" dihapus dan dicatat di Jejak Audit.`);
  };

  // Filtered cashflow list
  const filteredCashflow = useMemo(() => {
    const q = cashSearch.trim().toLowerCase();
    return cashflow.filter((entry) => {
      if (cashTypeFilter !== 'ALL' && entry.type !== cashTypeFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        (entry.referenceNo || '').toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.date.toLowerCase().includes(q)
      );
    });
  }, [cashflow, cashSearch, cashTypeFilter]);

  const visibleCashflow =
    showAllCashflow || cashSearch.trim() !== '' || cashTypeFilter !== 'ALL'
      ? filteredCashflow
      : filteredCashflow.slice(0, 6);

  // Merge subscription invoices with households
  const invoiceRows = useMemo(() => {
    const invoiceByHhId = new Map(subscriptionInvoices.map((inv) => [inv.householdId, inv]));
    return households
      .filter((h) => h.active)
      .map((hh) => {
        const existing = invoiceByHhId.get(hh.id);
        if (existing) {
          return {
            ...existing,
            headName: hh.headName,
            rt: hh.rt,
            rw: hh.rw,
            plan: hh.subscriptionPlan,
            amountRp: getSubscriptionFeeRp(hh.subscriptionPlan),
          };
        }
        return {
          id: `inv_${hh.id}_202611`,
          invoiceNo: `INV-202611-${hh.code.slice(-4)}`,
          householdId: hh.id,
          householdCode: hh.code,
          headName: hh.headName,
          rt: hh.rt,
          rw: hh.rw,
          plan: hh.subscriptionPlan,
          period: 'November 2026',
          amountRp: getSubscriptionFeeRp(hh.subscriptionPlan),
          status: 'UNPAID' as const,
        };
      });
  }, [households, subscriptionInvoices]);

  const invoiceSummary = useMemo(() => {
    let paidCount = 0;
    let unpaidCount = 0;
    let collectedRp = 0;
    let remainingRp = 0;
    invoiceRows.forEach((inv) => {
      if (inv.status === 'PAID') {
        paidCount += 1;
        collectedRp += inv.amountRp;
      } else {
        unpaidCount += 1;
        remainingRp += inv.amountRp;
      }
    });
    const totalCount = invoiceRows.length;
    const paidPercent = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;
    const period = invoiceRows[0]?.period || 'November 2026';
    return { paidCount, unpaidCount, collectedRp, remainingRp, totalCount, paidPercent, period };
  }, [invoiceRows]);

  const filteredInvoices = useMemo(() => {
    return invoiceRows.filter((inv) => {
      if (subStatusFilter !== 'ALL' && inv.status !== subStatusFilter) return false;
      if (subSearch.trim()) {
        const q = subSearch.toLowerCase();
        return (
          inv.headName.toLowerCase().includes(q) ||
          inv.householdCode.toLowerCase().includes(q) ||
          inv.invoiceNo.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [invoiceRows, subStatusFilter, subSearch]);

  const visibleInvoices =
    showAllInvoices || subSearch.trim() !== '' || subStatusFilter !== 'ALL'
      ? filteredInvoices
      : filteredInvoices.slice(0, 6);

  // Totals using persisted cashflow from AppContext
  const totalIncome = useMemo(
    () => cashflow.filter((c) => c.type === 'INCOME').reduce((sum, item) => sum + item.amountRp, 0),
    [cashflow]
  );

  const totalExpense = useMemo(
    () => cashflow.filter((c) => c.type === 'EXPENSE').reduce((sum, item) => sum + item.amountRp, 0),
    [cashflow]
  );

  const netBalance = totalIncome - totalExpense;

  // Dynamic managed waste approximation from weighings, batches & inventory
  const totalKgManaged = useMemo(
    () =>
      Math.max(
        1,
        weighings.reduce((s, w) => s + w.netKg, 0) +
          batches.reduce((s, b) => s + b.inputKg, 0) +
          inventory.reduce((s, i) => s + i.currentStockKg, 0)
      ),
    [weighings, batches, inventory]
  );

  const costPerKg = Math.round(totalExpense / totalKgManaged);
  const revenuePerKg = Math.round(totalIncome / totalKgManaged);
  const opexCoverageRatio = Math.round((totalIncome / (totalExpense || 1)) * 100);
  const unitSpread = costPerKg - revenuePerKg;
  const maxUnitMetric = Math.max(1, costPerKg, revenuePerKg);
  const costBarPct = Math.round((costPerKg / maxUnitMetric) * 100);
  const revBarPct = Math.round((revenuePerKg / maxUnitMetric) * 100);

  // SVG Donut geometry for OPEX Coverage
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, opexCoverageRatio)) / 100);

  const roleBadgeLabel = canManageCashflow ? 'Mode Admin' : isVillageAuditor ? 'Mode Audit' : 'Mode Pantau';

  return (
    <div
      className="space-y-4 pb-6"
      onClick={() => {
        if (openCashMenuId) setOpenCashMenuId(null);
        if (openInvMenuId) setOpenInvMenuId(null);
      }}
    >
      {/* Toast Notice */}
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
          <Coins className="w-6 h-6 text-[#029459] shrink-0" />
          <h1 className="text-[20px] sm:text-2xl font-extrabold text-[#0E1E19] tracking-tight truncate">
            Keuangan & Iuran
          </h1>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 whitespace-nowrap ${
            canManageCashflow
              ? 'bg-[#D8F8E7] text-[#046E42]'
              : isVillageAuditor
              ? 'bg-[#DBEAFE] text-[#1D4ED8]'
              : 'bg-[#E9F0ED] text-[#455C53]'
          }`}
          title={currentUser.roleLabel}
        >
          {canManageCashflow ? (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Eye className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{roleBadgeLabel}</span>
        </span>
      </div>

      {/* 3-Tab Segmented Navigation */}
      <div className="bg-[#F2F7F5] p-1 rounded-2xl border border-[#DCE8E2] grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('CASHFLOW')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeSubTab === 'CASHFLOW'
              ? 'bg-[#029459] text-white shadow-[0_2px_8px_rgba(2,148,89,0.28)]'
              : 'text-[#283E36] hover:text-[#0E1E19]'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4 shrink-0" />
          <span>Arus Kas</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('SUBSCRIPTIONS')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeSubTab === 'SUBSCRIPTIONS'
              ? 'bg-[#029459] text-white shadow-[0_2px_8px_rgba(2,148,89,0.28)]'
              : 'text-[#283E36] hover:text-[#0E1E19]'
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>Iuran</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('METRICS')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
            activeSubTab === 'METRICS'
              ? 'bg-[#029459] text-white shadow-[0_2px_8px_rgba(2,148,89,0.28)]'
              : 'text-[#283E36] hover:text-[#0E1E19]'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" />
          <span>Analisis</span>
        </button>
      </div>

      {/* ======================== SUB-TAB 1: ARUS KAS ======================== */}
      {activeSubTab === 'CASHFLOW' && (
        <div className="space-y-4">
          {/* Deep Forest-Green Cash Balance Hero */}
          <div className="bg-gradient-to-br from-[#064E31] via-[#043D26] to-[#022E1C] text-white rounded-3xl p-4 sm:p-5 shadow-[0_6px_20px_rgba(3,56,34,0.18)]">
            <div className="flex items-center justify-between gap-4 pb-3.5 border-b border-white/12">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm text-[#CBEAD9] font-medium">
                  <Wallet className="w-4 h-4 text-[#74E3AC] shrink-0" />
                  <span>Saldo Kas Bersih</span>
                </div>
                <div
                  className={`text-[21px] sm:text-3xl font-black tracking-tight mt-1 tabular-nums leading-none ${
                    netBalance < 0 ? 'text-[#FFA7A7]' : 'text-[#7AF0B6]'
                  }`}
                >
                  {formatRp(netBalance)}
                </div>
              </div>

              <div className="border-l border-white/15 pl-4 min-w-[116px] sm:min-w-[160px] shrink-0">
                <div className="text-[11px] sm:text-xs text-[#CBEAD9] font-medium">OPEX Coverage</div>
                <div className="text-xl sm:text-2xl font-black text-white leading-tight mt-0.5 tabular-nums">
                  {opexCoverageRatio}%
                </div>
                <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden mt-1.5">
                  <div
                    className="h-full rounded-full bg-[#66F0A3] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, opexCoverageRatio))}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-white/12 pt-3.5">
              <div className="flex items-center gap-2.5 pr-3">
                <div className="w-9 h-9 rounded-xl bg-[#D8F8E7] text-[#046E42] flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-[#CBEAD9]">Pemasukan</div>
                  <div className="text-sm sm:text-base font-extrabold text-white truncate tabular-nums">
                    {formatRp(totalIncome)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pl-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFE4E6] text-[#BE123C] flex items-center justify-center shrink-0">
                  <ArrowDown className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-[#CBEAD9]">Pengeluaran</div>
                  <div className="text-sm sm:text-base font-extrabold text-white truncate tabular-nums">
                    {formatRp(totalExpense)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Buku Kas Card */}
          <div className="bg-white rounded-2xl border border-[#E2EBE7] shadow-[0_2px_10px_rgba(10,36,24,0.03)]">
            {/* Header & + Catat Mutasi */}
            <div className="p-3.5 sm:p-4 flex items-center justify-between gap-2 border-b border-[#EDF3F0]">
              <div className="flex items-center gap-2 min-w-0">
                <ClipboardList className="w-5 h-5 text-[#029459] shrink-0" />
                <h2 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight truncate">Buku Kas</h2>
                <span className="text-[11px] font-bold text-[#046E42] bg-[#DDF7E9] px-2.5 py-0.5 rounded-full whitespace-nowrap tabular-nums">
                  {filteredCashflow.length} transaksi
                </span>
              </div>

              {canManageCashflow && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="min-h-[38px] px-3.5 bg-[#029459] hover:bg-[#027A48] active:scale-[0.98] text-white rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_2px_8px_rgba(2,148,89,0.22)] transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Catat Mutasi</span>
                </button>
              )}
            </div>

            {/* Search & Type Filter Strip */}
            <div className="px-3.5 sm:px-4 py-3 border-b border-[#EDF3F0] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#6A8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={cashSearch}
                  onChange={(e) => setCashSearch(e.target.value)}
                  placeholder="Cari transaksi"
                  className="w-full h-9 sm:h-10 bg-[#FAFDFB] border border-[#D4E1DC] focus:border-[#029459] focus:bg-white rounded-xl pl-9 pr-8 text-xs sm:text-sm text-[#0E1E19] placeholder:text-[#7D9289] outline-none transition"
                />
                {cashSearch && (
                  <button
                    type="button"
                    onClick={() => setCashSearch('')}
                    aria-label="Hapus pencarian transaksi"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D9289] hover:text-[#0E1E19] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="bg-[#F2F7F5] p-1 rounded-xl border border-[#DCE8E2] grid grid-cols-3 gap-1 shrink-0 sm:w-56">
                {(
                  [
                    { key: 'ALL', label: 'Semua' },
                    { key: 'INCOME', label: 'Masuk' },
                    { key: 'EXPENSE', label: 'Keluar' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCashTypeFilter(item.key)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      cashTypeFilter === item.key
                        ? 'bg-[#029459] text-white shadow-xs'
                        : 'text-[#395148] hover:text-[#0E1E19]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transaction Rows */}
            {visibleCashflow.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-bold text-[#0E1E19]">Tidak ada transaksi ditemukan</p>
                <p className="text-xs text-[#647B72] mt-1">
                  Ubah kata kunci pencarian atau filter jenis transaksi.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EDF3F0]">
                {visibleCashflow.map((entry) => {
                  const cat = getCategoryDisplay(entry);
                  const isMenuOpen = openCashMenuId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className="px-3.5 sm:px-4 py-3 flex items-center gap-3 hover:bg-[#F9FCFB] transition"
                    >
                      {/* Category Icon Square */}
                      <button
                        type="button"
                        onClick={() => setDetailEntry(entry)}
                        aria-label={`Detail ${entry.title}`}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${cat.iconBg}`}
                      >
                        {cat.icon}
                      </button>

                      {/* Title & Date */}
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => setDetailEntry(entry)}
                          className="text-[14px] sm:text-[15px] font-bold text-[#0E1E19] hover:text-[#029459] transition truncate block max-w-full text-left cursor-pointer leading-snug"
                        >
                          {entry.title}
                        </button>
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-[#647B72] mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>{formatShortDate(entry.date)}</span>
                          </span>
                          {entry.referenceNo && (
                            <span className="hidden sm:inline font-mono text-[#7D9289]">· {entry.referenceNo}</span>
                          )}
                          <span
                            className={`sm:hidden text-[10px] font-bold px-2 py-0.5 rounded-full ${cat.pillClass}`}
                          >
                            {cat.label}
                          </span>
                        </div>
                      </div>

                      {/* Category Badge (sm+) */}
                      <span
                        className={`hidden sm:inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 whitespace-nowrap ${cat.pillClass}`}
                      >
                        {cat.label}
                      </span>

                      {/* Signed Amount & Action Menu */}
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`text-[13px] sm:text-[15px] font-extrabold tabular-nums whitespace-nowrap ${
                            entry.type === 'INCOME' ? 'text-[#047857]' : 'text-[#BE123C]'
                          }`}
                        >
                          {entry.type === 'INCOME' ? '+' : '-'}
                          {formatRp(Math.abs(entry.amountRp))}
                        </span>

                        <div className="relative">
                          <button
                            type="button"
                            aria-label={`Opsi mutasi ${entry.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenCashMenuId(isMenuOpen ? null : entry.id);
                            }}
                            className="w-8 h-8 -mr-1.5 rounded-lg flex items-center justify-center text-[#5D736A] hover:text-[#0E1E19] hover:bg-[#EFF5F2] cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {isMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-9 z-30 w-44 bg-white rounded-xl border border-[#DCE8E2] shadow-xl py-1.5 text-xs font-semibold text-[#1E352D] animate-fadeIn"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenCashMenuId(null);
                                  setDetailEntry(entry);
                                }}
                                className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#5D736A]" />
                                <span>Detail Mutasi</span>
                              </button>
                              {canManageCashflow && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(entry)}
                                    className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-[#029459]" />
                                    <span>Edit Mutasi</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenCashMenuId(null);
                                      setDeleteConfirmEntry(entry);
                                    }}
                                    className="w-full px-3.5 py-2 text-left hover:bg-[#FFF1F2] text-[#BE123C] flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hapus Mutasi</span>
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

            {/* Expand / Collapse Footer */}
            {filteredCashflow.length > 6 && cashSearch.trim() === '' && cashTypeFilter === 'ALL' && (
              <div className="p-3 border-t border-[#EDF3F0]">
                <button
                  type="button"
                  onClick={() => setShowAllCashflow((prev) => !prev)}
                  className="w-full min-h-[42px] rounded-xl bg-[#E9F9F0] hover:bg-[#D8F4E5] text-[#046E42] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>
                    {showAllCashflow
                      ? 'Tampilkan lebih ringkas'
                      : `Lihat semua ${filteredCashflow.length} transaksi`}
                  </span>
                  <ArrowRight className={`w-4 h-4 transition-transform ${showAllCashflow ? 'rotate-90' : ''}`} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================== SUB-TAB 2: IURAN ======================== */}
      {activeSubTab === 'SUBSCRIPTIONS' && (
        <div className="space-y-4">
          {/* Deep Forest-Green Billing Period Hero */}
          <div className="bg-gradient-to-br from-[#064E31] via-[#043D26] to-[#022E1C] text-white rounded-3xl p-4 sm:p-5 shadow-[0_6px_20px_rgba(3,56,34,0.18)]">
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white mb-3">
              Iuran {invoiceSummary.period}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              {/* Left: Counts & Progress Bar */}
              <div className="sm:col-span-7 space-y-3">
                <div className="grid grid-cols-2 divide-x divide-white/15">
                  <div className="flex items-center gap-2.5 pr-3">
                    <div className="w-10 h-10 rounded-xl bg-[#D8F8E7] text-[#046E42] flex items-center justify-center shrink-0">
                      <Check className="w-5 h-5 stroke-[2.6]" />
                    </div>
                    <div>
                      <div className="text-2xl font-black leading-none tabular-nums">
                        {invoiceSummary.paidCount}
                      </div>
                      <div className="text-xs text-[#CBEAD9] mt-0.5">Lunas</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 pl-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5 stroke-[2.2]" />
                    </div>
                    <div>
                      <div className="text-2xl font-black leading-none tabular-nums">
                        {invoiceSummary.unpaidCount}
                      </div>
                      <div className="text-xs text-[#CBEAD9] mt-0.5">Belum bayar</div>
                    </div>
                  </div>
                </div>

                {/* Dual-tone progress bar */}
                <div className="w-full h-5 rounded-full bg-[#FDE28A] overflow-hidden relative p-0.5">
                  <div
                    className="h-full rounded-full bg-[#14C46A] transition-all duration-300 flex items-center justify-center"
                    style={{ width: `${Math.max(14, invoiceSummary.paidPercent)}%` }}
                  >
                    <span className="text-[11px] font-black text-white tabular-nums">
                      {invoiceSummary.paidPercent}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Rupiah Totals */}
              <div className="sm:col-span-5 sm:border-l sm:border-white/15 sm:pl-4 grid grid-cols-2 sm:grid-cols-1 gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-white/12">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white/10 text-[#86EFAC] flex items-center justify-center shrink-0">
                    <Coins className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#CBEAD9]">Terkumpul</div>
                    <div className="text-sm sm:text-lg font-extrabold text-white truncate tabular-nums">
                      {formatRp(invoiceSummary.collectedRp)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white/10 text-[#FDE68A] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#CBEAD9]">Tagihan tersisa</div>
                    <div className="text-sm sm:text-lg font-extrabold text-white truncate tabular-nums">
                      {formatRp(invoiceSummary.remainingRp)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Collapsible Tarif Layanan / bulan Card */}
          <div className="bg-white rounded-2xl border border-[#E2EBE7] p-3.5 sm:p-4 shadow-[0_2px_10px_rgba(10,36,24,0.03)]">
            <button
              type="button"
              onClick={() => setTariffOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Tag className="w-4.5 h-4.5 text-[#029459]" />
                <h3 className="text-[16px] font-extrabold text-[#0E1E19] tracking-tight">Tarif Layanan / bulan</h3>
              </div>
              <span className="w-8 h-8 rounded-lg hover:bg-[#F2F7F5] flex items-center justify-center text-[#546B62]">
                {tariffOpen ? <ChevronUp className="w-4.5 h-4.5" /> : <ChevronDown className="w-4.5 h-4.5" />}
              </span>
            </button>

            {tariffOpen && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-3">
                <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAFDFB] border border-[#E5EFEA] flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
                    <Home className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#546B62] truncate">Rumah tangga</div>
                    <div className="text-sm font-extrabold text-[#0E1E19] tabular-nums">Rp25.000</div>
                  </div>
                </div>

                <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAFDFB] border border-[#E5EFEA] flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                    <Store className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#546B62] truncate">Usaha kecil</div>
                    <div className="text-sm font-extrabold text-[#0E1E19] tabular-nums">Rp75.000</div>
                  </div>
                </div>

                <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAFDFB] border border-[#E5EFEA] flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EDE9FE] text-[#7C3AED] flex items-center justify-center shrink-0">
                    <Building2 className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#546B62] truncate">Usaha menengah</div>
                    <div className="text-sm font-extrabold text-[#0E1E19] tabular-nums">Rp150.000</div>
                  </div>
                </div>

                <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAFDFB] border border-[#E5EFEA] flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                    <Factory className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#546B62] truncate">Usaha besar</div>
                    <div className="text-sm font-extrabold text-[#0E1E19] tabular-nums">Rp350.000</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Tagihan Warga & Mitra Card */}
          <div className="bg-white rounded-2xl border border-[#E2EBE7] shadow-[0_2px_10px_rgba(10,36,24,0.03)]">
            <div className="p-3.5 sm:p-4 border-b border-[#EDF3F0] space-y-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#029459]" />
                <h3 className="text-[17px] font-extrabold text-[#0E1E19] tracking-tight">Tagihan Warga & Mitra</h3>
              </div>

              {/* Search & Status Filter Pills */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#6A8077] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={subSearch}
                    onChange={(e) => setSubSearch(e.target.value)}
                    placeholder="Cari nama / kode warga"
                    className="w-full h-9 sm:h-10 bg-[#FAFDFB] border border-[#D4E1DC] focus:border-[#029459] focus:bg-white rounded-xl pl-9 pr-8 text-xs sm:text-sm text-[#0E1E19] placeholder:text-[#7D9289] outline-none transition"
                  />
                  {subSearch && (
                    <button
                      type="button"
                      onClick={() => setSubSearch('')}
                      aria-label="Hapus pencarian tagihan"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D9289] hover:text-[#0E1E19] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto custom-scroll pb-0.5 sm:pb-0 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSubStatusFilter('ALL')}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer tabular-nums ${
                      subStatusFilter === 'ALL'
                        ? 'bg-[#029459] text-white shadow-xs'
                        : 'bg-[#F2F7F5] text-[#395148] hover:bg-[#E4EFEA]'
                    }`}
                  >
                    Semua ({invoiceSummary.totalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubStatusFilter('PAID')}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer tabular-nums ${
                      subStatusFilter === 'PAID'
                        ? 'bg-[#029459] text-white shadow-xs'
                        : 'bg-[#E9F9F0] text-[#046E42] hover:bg-[#D5F3E3]'
                    }`}
                  >
                    Lunas ({invoiceSummary.paidCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubStatusFilter('UNPAID')}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer tabular-nums ${
                      subStatusFilter === 'UNPAID'
                        ? 'bg-[#D97706] text-white shadow-xs'
                        : 'bg-[#FEF3C7] text-[#9A5B13] hover:bg-[#FDE68A]'
                    }`}
                  >
                    Belum Bayar ({invoiceSummary.unpaidCount})
                  </button>
                </div>
              </div>
            </div>

            {/* Invoices List */}
            {visibleInvoices.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-bold text-[#0E1E19]">Tagihan tidak ditemukan</p>
                <p className="text-xs text-[#647B72] mt-1">
                  Coba ubah filter status atau kata kunci pencarian warga.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EDF3F0]">
                {visibleInvoices.map((inv, idx) => {
                  const isPaid = inv.status === 'PAID';
                  const isMenuOpen = openInvMenuId === inv.id;
                  const palette = AVATAR_PALETTES[idx % AVATAR_PALETTES.length];

                  return (
                    <div
                      key={inv.id}
                      className="px-3.5 sm:px-4 py-3 flex items-center gap-3 hover:bg-[#F9FCFB] transition"
                    >
                      {/* Initials Avatar */}
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-xs shrink-0 ${palette}`}
                      >
                        {getInitials(inv.headName)}
                      </div>

                      {/* Name & Code */}
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] sm:text-[15px] font-bold text-[#0E1E19] truncate leading-snug">
                          {inv.headName}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#647B72] mt-0.5 truncate">
                          <User className="w-3 h-3 shrink-0" />
                          <span className="font-mono">{inv.householdCode}</span>
                          <span className="hidden md:inline">
                            · {inv.rt}/{inv.rw} · {getPlanLabel(inv.plan)}
                          </span>
                        </div>
                      </div>

                      {/* Amount & Status */}
                      <div className="text-right shrink-0">
                        <div className="text-[13px] sm:text-[15px] font-extrabold text-[#0E1E19] tabular-nums">
                          {formatRp(inv.amountRp)}
                        </div>
                        <span
                          className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                            isPaid ? 'bg-[#D8F8E7] text-[#046E42]' : 'bg-[#FEF3C7] text-[#9A5B13]'
                          }`}
                        >
                          {isPaid ? 'Lunas' : 'Belum bayar'}
                        </span>
                      </div>

                      {/* Quick Action + Overflow Menu */}
                      <div className="flex items-center gap-1 shrink-0">
                        {canManageCashflow && !isPaid && (
                          <button
                            type="button"
                            onClick={() => {
                              const ok = recordSubscriptionPayment(inv.householdId, inv.period);
                              if (ok) {
                                showToast(
                                  `Iuran ${inv.headName} sebesar ${formatRp(inv.amountRp)} dicatat lunas & masuk Arus Kas!`
                                );
                              }
                            }}
                            className="min-h-[34px] px-2.5 sm:px-3 bg-[#029459] hover:bg-[#027A48] active:scale-[0.98] text-white rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 shadow-xs transition cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                            <span className="hidden xs:inline sm:inline">Tandai Lunas</span>
                            <span className="xs:hidden sm:hidden">Lunas</span>
                          </button>
                        )}

                        {canManageCashflow && (
                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Opsi tagihan ${inv.headName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenInvMenuId(isMenuOpen ? null : inv.id);
                              }}
                              className="w-8 h-8 -mr-1.5 rounded-lg flex items-center justify-center text-[#5D736A] hover:text-[#0E1E19] hover:bg-[#EFF5F2] cursor-pointer"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-9 z-30 w-44 bg-white rounded-xl border border-[#DCE8E2] shadow-xl py-1.5 text-xs font-semibold text-[#1E352D] animate-fadeIn"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenInvMenuId(null);
                                    setEditingPlanHhId(inv.householdId);
                                    setSelectedNewPlan(inv.plan);
                                  }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-[#F4F9F6] flex items-center gap-2 cursor-pointer"
                                >
                                  <Tag className="w-3.5 h-3.5 text-[#029459]" />
                                  <span>Ubah Paket</span>
                                </button>
                                {!isPaid && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenInvMenuId(null);
                                      const ok = recordSubscriptionPayment(inv.householdId, inv.period);
                                      if (ok) {
                                        showToast(
                                          `Iuran ${inv.headName} sebesar ${formatRp(inv.amountRp)} dicatat lunas!`
                                        );
                                      }
                                    }}
                                    className="w-full px-3.5 py-2 text-left hover:bg-[#ECFBF3] text-[#046E42] flex items-center gap-2 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Tandai Lunas</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Expand / Collapse Footer */}
            {filteredInvoices.length > 6 && subSearch.trim() === '' && subStatusFilter === 'ALL' && (
              <div className="p-3 border-t border-[#EDF3F0]">
                <button
                  type="button"
                  onClick={() => setShowAllInvoices((prev) => !prev)}
                  className="w-full min-h-[42px] rounded-xl bg-[#E9F9F0] hover:bg-[#D8F4E5] text-[#046E42] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>
                    {showAllInvoices
                      ? 'Tampilkan lebih ringkas'
                      : `Lihat semua ${filteredInvoices.length} tagihan`}
                  </span>
                  <ArrowRight className={`w-4 h-4 transition-transform ${showAllInvoices ? 'rotate-90' : ''}`} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================== SUB-TAB 3: ANALISIS ======================== */}
      {activeSubTab === 'METRICS' && (
        <div className="space-y-4">
          <p className="text-sm font-medium text-[#546B62]">Efisiensi operasional TPS 3R</p>

          {/* Hero Managed Waste Card */}
          <div className="bg-gradient-to-br from-[#064E31] via-[#043D26] to-[#022E1C] text-white rounded-3xl p-4 sm:p-5 shadow-[0_6px_20px_rgba(3,56,34,0.18)] flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#047A4B] text-[#A7F3D0] flex items-center justify-center shrink-0">
              <Recycle className="w-7 h-7" />
            </div>
            <div className="border-l border-white/15 pl-4 min-w-0">
              <div className="text-xs sm:text-sm text-[#CBEAD9] font-medium">
                Total sampah terkelola (estimasi)
              </div>
              <div className="text-[22px] sm:text-3xl font-black tracking-tight leading-tight mt-0.5 tabular-nums">
                {totalKgManaged.toLocaleString('id-ID')} kg
              </div>
              <div className="text-[11px] sm:text-xs text-[#9CD7B8] mt-0.5">
                Akumulasi timbangan, batch & stok
              </div>
            </div>
          </div>

          {/* 2-Column Unit Economics Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-2xl border border-[#E2EBE7] p-3.5 shadow-[0_2px_8px_rgba(10,36,24,0.03)] flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF0F1] text-[#E11D48] flex items-center justify-center shrink-0">
                <Tag className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-[#546B62] font-medium truncate">Biaya per kg</div>
                <div className="text-base sm:text-xl font-black text-[#BE123C] tabular-nums truncate mt-0.5">
                  {formatRp(costPerKg)}/kg
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2EBE7] p-3.5 shadow-[0_2px_8px_rgba(10,36,24,0.03)] flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E6FAF0] text-[#029459] flex items-center justify-center shrink-0">
                <Coins className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-[#546B62] font-medium truncate">Pendapatan per kg</div>
                <div className="text-base sm:text-xl font-black text-[#047857] tabular-nums truncate mt-0.5">
                  {formatRp(revenuePerKg)}/kg
                </div>
              </div>
            </div>
          </div>

          {/* Comparison + OPEX Coverage Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* Biaya vs Pendapatan */}
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-[#E2EBE7] p-4 shadow-[0_2px_8px_rgba(10,36,24,0.03)] space-y-3.5">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4.5 h-4.5 text-[#029459]" />
                  <h3 className="text-[16px] font-extrabold text-[#0E1E19] tracking-tight">Biaya vs Pendapatan</h3>
                </div>

                <div className="space-y-3 text-xs sm:text-sm">
                  <div className="grid grid-cols-[80px_1fr_auto] items-center gap-3">
                    <span className="font-semibold text-[#334B43]">Biaya</span>
                    <div className="h-3 rounded-full bg-[#EDF3F0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F45B5B] transition-all duration-300"
                        style={{ width: `${costBarPct}%` }}
                      />
                    </div>
                    <span className="font-bold text-[#0E1E19] tabular-nums whitespace-nowrap">
                      {formatRp(costPerKg)}/kg
                    </span>
                  </div>

                  <div className="grid grid-cols-[80px_1fr_auto] items-center gap-3">
                    <span className="font-semibold text-[#334B43]">Pendapatan</span>
                    <div className="h-3 rounded-full bg-[#EDF3F0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#10B968] transition-all duration-300"
                        style={{ width: `${revBarPct}%` }}
                      />
                    </div>
                    <span className="font-bold text-[#0E1E19] tabular-nums whitespace-nowrap">
                      {formatRp(revenuePerKg)}/kg
                    </span>
                  </div>
                </div>
              </div>

              {/* Unit Spread Callout */}
              <div
                className={`rounded-2xl border p-3.5 flex items-center gap-3 ${
                  unitSpread > 0
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]'
                    : 'bg-[#ECFBF3] border-[#A7F3D0] text-[#065F46]'
                }`}
              >
                <div className="shrink-0">
                  {unitSpread > 0 ? (
                    <AlertTriangle className="w-5 h-5 text-[#E11D48]" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-[#029459]" />
                  )}
                </div>
                <div className="border-l border-current/15 pl-3">
                  <div className="text-sm font-extrabold tabular-nums">
                    {unitSpread > 0
                      ? `Selisih biaya ${formatRp(unitSpread)}/kg`
                      : `Surplus operasional ${formatRp(Math.abs(unitSpread))}/kg`}
                  </div>
                  <div className="text-xs opacity-85 mt-0.5">
                    {unitSpread > 0
                      ? 'Biaya lebih tinggi dari pendapatan.'
                      : 'Pendapatan per kg telah menutup beban biaya.'}
                  </div>
                </div>
              </div>
            </div>

            {/* Rasio Cakupan OPEX */}
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-[#E2EBE7] p-4 shadow-[0_2px_8px_rgba(10,36,24,0.03)]">
                <div className="flex items-center gap-2 mb-3">
                  <Settings className="w-4.5 h-4.5 text-[#029459]" />
                  <h3 className="text-[16px] font-extrabold text-[#0E1E19] tracking-tight">Rasio Cakupan OPEX</h3>
                </div>

                <div className="flex items-center gap-4">
                  {/* Donut Gauge */}
                  <div className="relative w-24 h-24 shrink-0">
                    <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="48"
                        cy="48"
                        r={ringRadius}
                        fill="none"
                        stroke="#E3EBE7"
                        strokeWidth="8.5"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r={ringRadius}
                        fill="none"
                        stroke="#0EA85D"
                        strokeWidth="8.5"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center px-2">
                      <span className="text-base sm:text-lg font-black text-[#0E1E19] tabular-nums leading-none">
                        {opexCoverageRatio}%
                      </span>
                    </div>
                  </div>

                  {/* Breakdown */}
                  <div className="flex-1 min-w-0 border-l border-[#EDF3F0] pl-4 space-y-2 text-xs sm:text-sm">
                    <span className="inline-block bg-[#EDF3F0] text-[#395148] font-bold text-[11px] px-2.5 py-0.5 rounded-full">
                      Target 100%
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[#4B6158]">
                        <ArrowDown className="w-3.5 h-3.5 text-[#029459]" />
                        <span>Pemasukan</span>
                      </span>
                      <strong className="text-[#0E1E19] tabular-nums">{formatRp(totalIncome)}</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#F0F5F3]">
                      <span className="inline-flex items-center gap-1 text-[#4B6158]">
                        <ArrowUp className="w-3.5 h-3.5 text-[#E11D48]" />
                        <span>Pengeluaran</span>
                      </span>
                      <strong className="text-[#0E1E19] tabular-nums">{formatRp(totalExpense)}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Net Cash Status Strip */}
              <div
                className={`rounded-2xl border p-3.5 flex items-center gap-3 ${
                  netBalance < 0
                    ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#9F1239]'
                    : 'bg-[#ECFBF3] border-[#A7F3D0] text-[#065F46]'
                }`}
              >
                <div className="shrink-0">
                  {netBalance < 0 ? (
                    <AlertTriangle className="w-5 h-5 text-[#E11D48]" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-[#029459]" />
                  )}
                </div>
                <div className="border-l border-current/15 pl-3">
                  <div className="text-xs font-semibold opacity-85">Saldo Kas Bersih</div>
                  <div className="text-lg font-black tabular-nums leading-tight">{formatRp(netBalance)}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Info Note Strip */}
          <div className="bg-[#F2F7F5] border border-[#DCE8E2] rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#546B62]">
            <Info className="w-4 h-4 text-[#6A8077] shrink-0" />
            <span>Metrik estimasi dari timbangan, batch, stok dan mutasi kas.</span>
          </div>
        </div>
      )}

      {/* ======================== DETAIL MUTASI MODAL ======================== */}
      {detailEntry && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setDetailEntry(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 shadow-2xl border border-[#DCE8E2]"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EDF3F0]">
              <div>
                <h3 className="font-extrabold text-base text-[#0E1E19]">{detailEntry.title}</h3>
                <p className="text-xs text-[#647B72] mt-0.5">
                  {detailEntry.date} · Ref: {detailEntry.referenceNo || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailEntry(null)}
                className="p-1.5 text-[#7A9087] hover:text-[#0E1E19] rounded-lg hover:bg-[#F2F7F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA]">
                <span className="text-[#546B62]">Jenis & Kategori</span>
                <span className="font-bold text-[#0E1E19]">
                  {detailEntry.type === 'INCOME' ? 'Kas Masuk' : 'Kas Keluar'} · {detailEntry.category}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F7FBFA] border border-[#E6EFEA]">
                <span className="text-[#546B62]">Nominal</span>
                <span
                  className={`text-base font-black tabular-nums ${
                    detailEntry.type === 'INCOME' ? 'text-[#047857]' : 'text-[#BE123C]'
                  }`}
                >
                  {detailEntry.type === 'INCOME' ? '+' : '-'}
                  {formatRp(Math.abs(detailEntry.amountRp))}
                </span>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetailEntry(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
              >
                Tutup
              </button>
              {canManageCashflow && (
                <button
                  type="button"
                  onClick={() => openEditModal(detailEntry)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#029459] hover:bg-[#027A48] text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Mutasi</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================== ADD / EDIT MUTASI MODAL ======================== */}
      {showEntryModal && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setShowEntryModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-[#DCE8E2] max-h-[90vh] overflow-y-auto custom-scroll"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF3F0]">
              <h3 className="font-extrabold text-base text-[#0E1E19]">
                {editingEntry ? 'Edit Mutasi Kas Operasional' : 'Catat Mutasi Kas Operasional'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEntryModal(false)}
                className="text-[#7A9087] hover:text-[#0E1E19] p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-[#283E36] block mb-1">Jenis Transaksi</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryType('INCOME');
                      setEntryCategory('SUBSCRIPTION_IURAN');
                    }}
                    className={`min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition ${
                      entryType === 'INCOME'
                        ? 'bg-[#029459] text-white border-[#029459]'
                        : 'bg-[#F7FBFA] text-[#4B6158] border-[#D4E1DC]'
                    }`}
                  >
                    Kas Masuk (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryType('EXPENSE');
                      setEntryCategory('SALARY');
                    }}
                    className={`min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer transition ${
                      entryType === 'EXPENSE'
                        ? 'bg-[#E11D48] text-white border-[#E11D48]'
                        : 'bg-[#F7FBFA] text-[#4B6158] border-[#D4E1DC]'
                    }`}
                  >
                    Kas Keluar (-)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#283E36] block mb-1">No. Referensi</label>
                  <input
                    type="text"
                    value={entryRef}
                    onChange={(e) => setEntryRef(e.target.value)}
                    placeholder="KSM-0001"
                    className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 font-mono outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-[#283E36] block mb-1">Kategori</label>
                <select
                  value={entryCategory}
                  onChange={(e) => setEntryCategory(e.target.value as CashflowEntry['category'])}
                  className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 outline-none"
                >
                  {entryType === 'INCOME' ? (
                    <>
                      <option value="SUBSCRIPTION_IURAN">Iuran Warga & Mitra</option>
                      <option value="COMPOST_SALE">Penjualan Kompos & Pupuk Organik</option>
                      <option value="RECYCLABLE_SALE">Penjualan Daur Ulang ke Offtaker</option>
                      <option value="MAGGOT_SALE">Penjualan Fresh Maggot BSF</option>
                    </>
                  ) : (
                    <>
                      <option value="SALARY">Gaji Petugas & Driver TPS</option>
                      <option value="FUEL_MAINTENANCE">BBM Armada & Servis Kendaraan</option>
                      <option value="ELECTRICITY_UTILITY">Listrik, Air & Utilitas TPS</option>
                      <option value="OPERATIONAL_OTHER">Biaya Operasional Lainnya</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="font-bold text-[#283E36] block mb-1">Uraian / Keterangan</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Pembelian solar armada T-02 & T-03"
                  value={entryTitle}
                  onChange={(e) => setEntryTitle(e.target.value)}
                  className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-[#283E36] block mb-1">Nominal (Rp)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={500}
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(Number(e.target.value))}
                  className="w-full min-h-[40px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 font-bold tabular-nums outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#EDF3F0]">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-[#029459] hover:bg-[#027A48] text-white font-bold rounded-xl text-xs shadow cursor-pointer"
                >
                  {editingEntry ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================== DELETE CASHFLOW CONFIRM ======================== */}
      {deleteConfirmEntry && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setDeleteConfirmEntry(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-[#DCE8E2]"
          >
            <h3 className="text-sm font-extrabold text-[#0E1E19]">Hapus Mutasi Kas?</h3>
            <p className="text-xs text-[#546B62] mt-1.5">
              Yakin ingin menghapus transaksi <strong>{deleteConfirmEntry.title}</strong> (
              {formatRp(deleteConfirmEntry.amountRp)})?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmEntry(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDeleteEntry(deleteConfirmEntry)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#E11D48] hover:bg-[#BE123C] text-white cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================== MODAL UBAH PAKET LANGGANAN ======================== */}
      {editingPlanHhId && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn"
          onClick={() => setEditingPlanHhId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-[#DCE8E2]"
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between pb-3 border-b border-[#EDF3F0]">
              <h3 className="font-extrabold text-sm text-[#0E1E19]">Ubah Paket Langganan</h3>
              <button
                type="button"
                onClick={() => setEditingPlanHhId(null)}
                className="text-[#7A9087] hover:text-[#0E1E19] p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <label className="font-bold text-[#283E36] block">Pilih Paket Layanan</label>
              <select
                value={selectedNewPlan}
                onChange={(e) => setSelectedNewPlan(e.target.value as SubscriptionType)}
                className="w-full min-h-[42px] bg-[#F7FBFA] border border-[#D4E1DC] focus:border-[#029459] rounded-xl px-3 text-xs font-semibold outline-none"
              >
                <option value="RESIDENTIAL">Rumah Tangga — Rp25.000/bln</option>
                <option value="BUSINESS_SMALL">Usaha Kecil — Rp75.000/bln</option>
                <option value="BUSINESS_MEDIUM">Usaha Menengah — Rp150.000/bln</option>
                <option value="BUSINESS_LARGE">Usaha Besar — Rp350.000/bln</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlanHhId(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#546B62] hover:bg-[#F2F7F5] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateHouseholdSubscription(editingPlanHhId, selectedNewPlan);
                    setEditingPlanHhId(null);
                    showToast('Paket langganan pelanggan berhasil diperbarui.');
                  }}
                  className="px-4 py-2 bg-[#029459] hover:bg-[#027A48] text-white font-bold rounded-xl text-xs cursor-pointer"
                >
                  Simpan Paket
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
