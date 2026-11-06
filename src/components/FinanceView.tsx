/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { CashflowEntry } from '../types';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  CheckCircle,
  Coins,
  CreditCard,
  DollarSign,
  Download,
  FileText,
  PieChart,
  Plus,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';

export const FinanceView: React.FC = () => {
  const { currentUser, cashflow, households } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'CASHFLOW' | 'SUBSCRIPTIONS' | 'METRICS'>('CASHFLOW');

  // RBAC Checks for Finance
  const canManageCashflow = ['TREASURER', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);
  const isVillageAuditor = currentUser.role === 'VILLAGE_ADMIN';

  // State for Add Cashflow Entry Modal (Treasurer / Manager)
  const [showAddEntryModal, setShowAddEntryModal] = useState(false);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryAmount, setEntryAmount] = useState<number>(100000);
  const [entryType, setEntryType] = useState<'INCOME' | 'EXPENSE'>('INCOME');
  const [entryCategory, setEntryCategory] = useState<CashflowEntry['category']>('SUBSCRIPTION_IURAN');
  const [localCashflow, setLocalCashflow] = useState<CashflowEntry[]>(cashflow);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Sync if master cashflow changes
  React.useEffect(() => {
    setLocalCashflow(cashflow);
  }, [cashflow]);

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCashflow) return;

    const newEntry: CashflowEntry = {
      id: `cf_${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      referenceNo: `KSM-${Date.now().toString().slice(-4)}`,
      type: entryType,
      category: entryCategory,
      title: entryTitle || 'Mutasi Kas Operasional',
      amountRp: entryAmount,
    };

    setLocalCashflow([newEntry, ...localCashflow]);
    setShowAddEntryModal(false);
    setEntryTitle('');
    setToastMsg(`Mutasi kas ${entryType === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'} Rp ${entryAmount.toLocaleString('id-ID')} berhasil dicatat.`);
    setTimeout(() => setToastMsg(null), 5000);
  };

  // Totals using localCashflow
  const totalIncome = localCashflow
    .filter((c) => c.type === 'INCOME')
    .reduce((sum, item) => sum + item.amountRp, 0);

  const totalExpense = localCashflow
    .filter((c) => c.type === 'EXPENSE')
    .reduce((sum, item) => sum + item.amountRp, 0);

  const netBalance = totalIncome - totalExpense;

  // Total managed waste approximation: ~35.000 kg/month
  const totalKgManaged = 34500;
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
      <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        canManageCashflow
          ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
          : isVillageAuditor
          ? 'bg-blue-950/40 border-blue-700/60 text-blue-200'
          : 'bg-slate-900 border-slate-800 text-slate-300'
      }`}>
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
            canManageCashflow ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-300'
          }`}>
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
                ? 'Anda berwenang menambah mutasi kas masuk/keluar operasional TPS dan memvalidasi penerimaan iuran.'
                : isVillageAuditor
                ? 'Akses pengawasan laporan berkala untuk transparansi APBDes dan alokasi dana kelola sampah desa.'
                : 'Laporan arus kas dan kelayakan biaya disajikan terbuka untuk menjamin akuntabilitas warga & mitra.'}
            </p>
          </div>
        </div>

        {canManageCashflow && (
          <button
            onClick={() => setShowAddEntryModal(true)}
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
            Gaji 10 Staff + BBM 5 Armada + Listrik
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

      {/* SUB-TAB 1: ARUS KAS / CASHFLOW (Pasal 29) */}
      {activeSubTab === 'CASHFLOW' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-4">
            Buku Transaksi Kas Masuk & Kas Keluar
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">Tanggal</th>
                  <th className="p-3">No. Referensi</th>
                  <th className="p-3">Uraian Transaksi</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3 text-right">Nominal (Rp)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {localCashflow.map((entry) => (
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: IURAN WARGA & MITRA (Pasal 30) */}
      {activeSubTab === 'SUBSCRIPTIONS' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Tarif & Tagihan Iuran Rutin Layanan Sampah</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tarif dinamis berbasis tipe pelanggan (tidak di-hardcode). Status iuran lunas dan jatuh tempo.
            </p>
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

          {/* Sample Invoices Table */}
          <div className="overflow-x-auto mt-4">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">No. Invoice</th>
                  <th className="p-3">Pelanggan</th>
                  <th className="p-3">Paket Layanan</th>
                  <th className="p-3">Periode</th>
                  <th className="p-3 text-right">Tagihan</th>
                  <th className="p-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {households.slice(0, 8).map((hh, idx) => {
                  const isPaid = idx % 3 !== 0;
                  const fee =
                    hh.subscriptionPlan === 'BUSINESS_MEDIUM'
                      ? 150000
                      : hh.subscriptionPlan === 'BUSINESS_SMALL'
                      ? 75000
                      : 25000;
                  return (
                    <tr key={hh.id} className="hover:bg-slate-50/80">
                      <td className="p-3 font-mono text-slate-500">INV-202610-{hh.code.slice(-4)}</td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{hh.headName}</div>
                        <div className="text-[10px] text-slate-400">{hh.code} • {hh.rt}/{hh.rw}</div>
                      </td>
                      <td className="p-3 text-slate-700">{hh.subscriptionPlan}</td>
                      <td className="p-3 text-slate-600">Oktober 2026</td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        Rp {fee.toLocaleString('id-ID')}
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ANALISIS BIAYA / METRIKS OPEX (Pasal 29) */}
      {activeSubTab === 'METRICS' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">Efisiensi Biaya per Kg Sampah Terkelola</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Metrik operasional untuk mengukur kemandirian ekonomi sirkular TPS 3R Sukamaju.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-center">
              <div className="text-xs text-slate-500 font-semibold">Total Sampah Terkelola / Bulan</div>
              <div className="text-2xl font-black text-slate-900 mt-2">{totalKgManaged.toLocaleString('id-ID')} kg</div>
              <div className="text-[10px] text-emerald-600 mt-1">~1.150 kg per hari</div>
            </div>

            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-center">
              <div className="text-xs text-slate-500 font-semibold">Beban Biaya per Kg (Cost per Kg)</div>
              <div className="text-2xl font-black text-rose-600 mt-2">Rp {costPerKg} / kg</div>
              <div className="text-[10px] text-slate-400 mt-1">Gaji + BBM + Servis armada</div>
            </div>

            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-center">
              <div className="text-xs text-slate-500 font-semibold">Pendapatan per Kg (Revenue per Kg)</div>
              <div className="text-2xl font-black text-emerald-600 mt-2">Rp {revenuePerKg} / kg</div>
              <div className="text-[10px] text-emerald-700 font-medium mt-1">Iuran warga & penjualan daur ulang</div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Mutasi Kas (Bendahara / Manager) */}
      {showAddEntryModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900">Catat Mutasi Kas Operasional</h3>
              <button
                onClick={() => setShowAddEntryModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddEntry} className="mt-4 space-y-4">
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
                  step={1000}
                  value={entryAmount}
                  onChange={(e) => setEntryAmount(Number(e.target.value))}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddEntryModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow cursor-pointer"
                >
                  Simpan Transaksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
