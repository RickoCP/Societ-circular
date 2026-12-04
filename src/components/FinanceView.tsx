/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { useApp, getSubscriptionFeeRp } from '../context/AppContext';
import { CashflowEntry, SubscriptionType } from '../types';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle,
  Coins,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';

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

  // Cashflow Modal State (Create / Edit)
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CashflowEntry | null>(null);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryAmount, setEntryAmount] = useState<number>(100000);
  const [entryType, setEntryType] = useState<'INCOME' | 'EXPENSE'>('INCOME');
  const [entryCategory, setEntryCategory] = useState<CashflowEntry['category']>('SUBSCRIPTION_IURAN');
  const [entryDate, setEntryDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [entryRef, setEntryRef] = useState<string>('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Subscriptions filter state
  const [subSearch, setSubSearch] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState<'ALL' | 'PAID' | 'UNPAID'>('ALL');
  const [editingPlanHhId, setEditingPlanHhId] = useState<string | null>(null);
  const [selectedNewPlan, setSelectedNewPlan] = useState<SubscriptionType>('RESIDENTIAL');

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4500);
  };

  const openCreateModal = () => {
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
        `Mutasi kas ${entryType === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'} Rp ${entryAmount.toLocaleString('id-ID')} berhasil dicatat.`
      );
    }

    setShowEntryModal(false);
    setEditingEntry(null);
    setEntryTitle('');
  };

  const handleDeleteEntry = (id: string) => {
    if (!canManageCashflow) return;
    deleteCashflowEntry(id);
    setDeleteConfirmId(null);
    showToast('Mutasi kas berhasil dihapus dan dicatat di Jejak Audit.');
  };

  // Merge subscription invoices with households so newly added households are also shown
  const invoiceRows = useMemo(() => {
    const invoiceByHhId = new Map(subscriptionInvoices.map((inv) => [inv.householdId, inv]));
    return households.filter(h => h.active).map((hh) => {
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

  // Totals using persisted cashflow from AppContext
  const totalIncome = cashflow
    .filter((c) => c.type === 'INCOME')
    .reduce((sum, item) => sum + item.amountRp, 0);

  const totalExpense = cashflow
    .filter((c) => c.type === 'EXPENSE')
    .reduce((sum, item) => sum + item.amountRp, 0);

  const netBalance = totalIncome - totalExpense;

  // Dynamic managed waste approximation from weighings, batches & inventory
  const totalKgManaged = Math.max(
    1,
    weighings.reduce((s, w) => s + w.netKg, 0) +
      batches.reduce((s, b) => s + b.inputKg, 0) +
      inventory.reduce((s, i) => s + i.currentStockKg, 0)
  );
  const costPerKg = Math.round(totalExpense / totalKgManaged);
  const revenuePerKg = Math.round(totalIncome / totalKgManaged);
  const opexCoverageRatio = Math.round((totalIncome / (totalExpense || 1)) * 100);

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
          canManageCashflow
            ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
            : isVillageAuditor
            ? 'bg-blue-950/40 border-blue-700/60 text-blue-200'
            : 'bg-slate-900 border-slate-800 text-slate-300'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
              canManageCashflow ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-300'
            }`}
          >
            {canManageCashflow ? 'KAS' : isVillageAuditor ? 'BPD' : 'PUB'}
          </div>
          <div>
            <div className="font-bold flex items-center gap-2">
              <span>
                {canManageCashflow
                  ? `Hak Akses Otoritas Keuangan: ${currentUser.roleLabel}`
                  : isVillageAuditor
                  ? 'Hak Akses: Pengawasan & Audit Transparansi Desa'
                  : 'Hak Akses: Transparansi Publik & Nasabah (Read-Only)'}
              </span>
            </div>
            <p className="text-[11px] opacity-80 mt-0.5">
              {canManageCashflow
                ? 'Anda berwenang menambah, mengubah, dan menghapus mutasi kas serta memvalidasi penerimaan iuran.'
                : isVillageAuditor
                ? 'Akses pengawasan laporan berkala untuk transparansi APBDes dan alokasi dana kelola sampah desa.'
                : 'Laporan arus kas dan kelayakan biaya disajikan terbuka untuk menjamin akuntabilitas warga & mitra.'}
            </p>
          </div>
        </div>

        {canManageCashflow && (
          <button
            onClick={openCreateModal}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Mutasi Kas</span>
          </button>
        )}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Coins className="w-6 h-6 text-emerald-600" />
            <span>Manajemen Keuangan & Iuran TPS 3R</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Buku kas operasional, tagihan iuran langganan warga & UMKM, serta analisis kelayakan biaya per kg sampah.
          </p>
        </div>

        {/* Sub-tab navigation */}
        <div className="flex items-center gap-1 bg-slate-100 p-1.5 rounded-xl border border-slate-200 text-xs font-semibold overflow-x-auto custom-scroll max-w-full shrink-0 whitespace-nowrap">
          <button
            onClick={() => setActiveSubTab('CASHFLOW')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 ${
              activeSubTab === 'CASHFLOW' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Arus Kas (Cashflow)
          </button>
          <button
            onClick={() => setActiveSubTab('SUBSCRIPTIONS')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 ${
              activeSubTab === 'SUBSCRIPTIONS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Iuran Warga & Mitra
          </button>
          <button
            onClick={() => setActiveSubTab('METRICS')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 ${
              activeSubTab === 'METRICS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Analisis Biaya (Cost/Kg)
          </button>
        </div>
      </div>

      {/* Top 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Total Pemasukan Operasional</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">
            Rp {totalIncome.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            Iuran Warga + Penjualan Recyclables
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Total Beban Biaya (OPEX)</span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-600 mt-2">
            Rp {totalExpense.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Gaji Staff + BBM Armada + Utilitas
          </div>
        </div>

        <div className="bg-gradient-to-br from-slate-900 to-emerald-950 text-white p-5 rounded-2xl shadow-sm border border-slate-800">
          <div className="flex items-center justify-between text-emerald-200 text-xs">
            <span>Surplus / Saldo Kas Bersih</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-2">
            Rp {netBalance.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-slate-300 mt-1">
            Rasio OPEX Coverage: <strong>{opexCoverageRatio}%</strong>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: ARUS KAS / CASHFLOW */}
      {activeSubTab === 'CASHFLOW' && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Buku Transaksi Kas Masuk & Kas Keluar ({cashflow.length} Transaksi)
            </h2>
            {canManageCashflow && (
              <button
                onClick={openCreateModal}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Catat Mutasi</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">Tanggal</th>
                  <th className="p-3">No. Referensi</th>
                  <th className="p-3">Uraian Transaksi</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3 text-right">Nominal (Rp)</th>
                  {canManageCashflow && <th className="p-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {cashflow.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/80">
                    <td className="p-3 font-mono text-slate-600">{entry.date}</td>
                    <td className="p-3 font-mono text-slate-500">{entry.referenceNo || '-'}</td>
                    <td className="p-3 font-bold text-slate-900">{entry.title}</td>
                    <td className="p-3">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {entry.category}
                      </span>
                    </td>
                    <td
                      className={`p-3 text-right font-extrabold ${
                        entry.type === 'INCOME' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {entry.type === 'INCOME' ? '+' : '-'}Rp {entry.amountRp.toLocaleString('id-ID')}
                    </td>
                    {canManageCashflow && (
                      <td className="p-3 text-right">
                        {deleteConfirmId === entry.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold cursor-pointer"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openEditModal(entry)}
                              title="Edit Mutasi Kas"
                              className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(entry.id)}
                              title="Hapus Mutasi Kas"
                              className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: IURAN WARGA & MITRA */}
      {activeSubTab === 'SUBSCRIPTIONS' && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Tarif & Tagihan Iuran Rutin Layanan Sampah</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Status tagihan dinamis tersinkronisasi ke Buku Kas & Jejak Audit saat pelunasan dicatat.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Cari nama / kode..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs w-44"
                />
              </div>
              <select
                value={subStatusFilter}
                onChange={(e) => setSubStatusFilter(e.target.value as 'ALL' | 'PAID' | 'UNPAID')}
                className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">Semua Status</option>
                <option value="PAID">Lunas ({invoiceRows.filter((i) => i.status === 'PAID').length})</option>
                <option value="UNPAID">Belum Bayar ({invoiceRows.filter((i) => i.status === 'UNPAID').length})</option>
              </select>
            </div>
          </div>

          {/* Pricing Tier Plans Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-800 block">Residential (Rumah Tangga)</span>
              <div className="text-lg font-black text-emerald-600 mt-1">Rp 25.000 / bln</div>
              <p className="text-[10px] text-slate-400 mt-0.5">Pengambilan organik tiap hari + residu 2x seminggu</p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-800 block">Business Small (Warung / Toko)</span>
              <div className="text-lg font-black text-blue-600 mt-1">Rp 75.000 / bln</div>
              <p className="text-[10px] text-slate-400 mt-0.5">Volume &le;50 Liter / hari, anorganik terpilah</p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-800 block">Business Medium (Resto / Cafe)</span>
              <div className="text-lg font-black text-purple-600 mt-1">Rp 150.000 / bln</div>
              <p className="text-[10px] text-slate-400 mt-0.5">Volume &le;150 Liter / hari, limbah dapur bersih</p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-800 block">Business Large (Pabrik / Hotel)</span>
              <div className="text-lg font-black text-amber-600 mt-1">Rp 350.000 / bln</div>
              <p className="text-[10px] text-slate-400 mt-0.5">Penjemputan bak kontainer dedicated</p>
            </div>
          </div>

          {/* Dynamic Invoices Table */}
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">No. Invoice</th>
                  <th className="p-3">Pelanggan</th>
                  <th className="p-3">Paket Layanan</th>
                  <th className="p-3">Periode</th>
                  <th className="p-3 text-right">Tagihan</th>
                  <th className="p-3 text-center">Status</th>
                  {canManageCashflow && <th className="p-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredInvoices.map((inv) => {
                  const isPaid = inv.status === 'PAID';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80">
                      <td className="p-3 font-mono text-slate-500">{inv.invoiceNo}</td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{inv.headName}</div>
                        <div className="text-[10px] text-slate-400">
                          {inv.householdCode} • {inv.rt}/{inv.rw}
                        </div>
                      </td>
                      <td className="p-3 text-slate-700">
                        <span className="font-semibold">{inv.plan}</span>
                      </td>
                      <td className="p-3 text-slate-600">{inv.period}</td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        Rp {inv.amountRp.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {isPaid ? 'LUNAS' : 'BELUM BAYAR'}
                        </span>
                      </td>
                      {canManageCashflow && (
                        <td className="p-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setEditingPlanHhId(inv.householdId);
                                setSelectedNewPlan(inv.plan);
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold cursor-pointer"
                            >
                              Ubah Paket
                            </button>
                            {!isPaid && (
                              <button
                                onClick={() => {
                                  const ok = recordSubscriptionPayment(inv.householdId, inv.period);
                                  if (ok) {
                                    showToast(
                                      `Pembayaran iuran ${inv.headName} sebesar Rp ${inv.amountRp.toLocaleString('id-ID')} dicatat lunas & masuk Arus Kas!`
                                    );
                                  }
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold cursor-pointer shadow-sm"
                              >
                                Tandai Lunas
                              </button>
                            )}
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

      {/* SUB-TAB 3: ANALISIS BIAYA / METRIKS OPEX */}
      {activeSubTab === 'METRICS' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">Efisiensi Biaya per Kg Sampah Terkelola</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Metrik operasional dinamis berdasarkan total sampah ditimbang, batching, stok gudang, dan mutasi kas TPS 3R Sukamaju.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-center">
              <div className="text-xs text-slate-500 font-semibold">Total Sampah Terkelola</div>
              <div className="text-2xl font-black text-slate-900 mt-2">{totalKgManaged.toLocaleString('id-ID')} kg</div>
              <div className="text-[10px] text-emerald-600 mt-1">Akumulasi timbangan, batch & stok</div>
            </div>

            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-center">
              <div className="text-xs text-slate-500 font-semibold">Beban Biaya per Kg (Cost per Kg)</div>
              <div className="text-2xl font-black text-rose-600 mt-2">Rp {costPerKg.toLocaleString('id-ID')} / kg</div>
              <div className="text-[10px] text-slate-400 mt-1">Gaji + BBM + Utilitas TPS</div>
            </div>

            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-center">
              <div className="text-xs text-slate-500 font-semibold">Pendapatan per Kg (Revenue per Kg)</div>
              <div className="text-2xl font-black text-emerald-600 mt-2">Rp {revenuePerKg.toLocaleString('id-ID')} / kg</div>
              <div className="text-[10px] text-emerald-700 font-medium mt-1">Iuran warga & penjualan daur ulang</div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Mutasi Kas */}
      {showEntryModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto custom-scroll">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">
                {editingEntry ? 'Edit Mutasi Kas Operasional' : 'Catat Mutasi Kas Operasional'}
              </h3>
              <button
                onClick={() => setShowEntryModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Jenis Transaksi</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryType('INCOME');
                      setEntryCategory('SUBSCRIPTION_IURAN');
                    }}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      entryType === 'INCOME'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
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
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      entryType === 'EXPENSE'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Kas Keluar (-)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">No. Referensi</label>
                  <input
                    type="text"
                    value={entryRef}
                    onChange={(e) => setEntryRef(e.target.value)}
                    placeholder="KSM-0001"
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Kategori</label>
                <select
                  value={entryCategory}
                  onChange={(e) => setEntryCategory(e.target.value as CashflowEntry['category'])}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                <label className="text-xs font-bold text-slate-700 block mb-1">Uraian / Keterangan</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Pembelian solar armada T-02 & T-03"
                  value={entryTitle}
                  onChange={(e) => setEntryTitle(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Nominal (Rp)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  step={500}
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(Number(e.target.value))}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow cursor-pointer"
                >
                  {editingEntry ? 'Simpan Perubahan' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ubah Paket Langganan */}
      {editingPlanHhId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-900">Ubah Paket Langganan</h3>
              <button onClick={() => setEditingPlanHhId(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <label className="font-bold text-slate-700 block">Pilih Paket Layanan:</label>
              <select
                value={selectedNewPlan}
                onChange={(e) => setSelectedNewPlan(e.target.value as SubscriptionType)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
              >
                <option value="RESIDENTIAL">RESIDENTIAL (Rp 25.000/bln)</option>
                <option value="BUSINESS_SMALL">BUSINESS_SMALL (Rp 75.000/bln)</option>
                <option value="BUSINESS_MEDIUM">BUSINESS_MEDIUM (Rp 150.000/bln)</option>
                <option value="BUSINESS_LARGE">BUSINESS_LARGE (Rp 350.000/bln)</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlanHhId(null)}
                  className="px-3 py-1.5 rounded-xl text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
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
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer"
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
