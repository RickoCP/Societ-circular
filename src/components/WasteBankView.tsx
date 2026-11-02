/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building,
  CheckCircle,
  Coins,
  DollarSign,
  History,
  Layers,
  Package,
  Plus,
  Scale,
  Search,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';

export const WasteBankView: React.FC = () => {
  const {
    currentUser,
    households,
    materials,
    inventory,
    offtakers,
    bankTransactions,
    recordWasteBankDeposit,
    sellMaterialToOfftaker,
    materials: masterMaterials,
  } = useApp();

  const isBankOperator = ['WASTE_BANK_OPERATOR', 'TPS_MANAGER', 'SUPER_ADMIN'].includes(currentUser.role);
  const [activeSubTab, setActiveSubTab] = useState<'WEIGH' | 'PRICES' | 'OFFTAKER' | 'HISTORY'>(
    isBankOperator ? 'WEIGH' : 'PRICES'
  );

  // Weighing & Deposit Form
  const [selectedHhId, setSelectedHhId] = useState(
    currentUser.householdId || households[1]?.id || households[0].id
  );
  const [selectedMatId, setSelectedMatId] = useState(materials[0].id);
  const [grossInputKg, setGrossInputKg] = useState<number>(3.5);
  const [deductionInputKg, setDeductionInputKg] = useState<number>(0.2);
  const [txNotes, setTxNotes] = useState('');
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Offtaker Sale Form
  const [saleOfftakerId, setSaleOfftakerId] = useState(offtakers[0].id);
  const [saleMatId, setSaleMatId] = useState(materials[0].id);
  const [saleWeightKg, setSaleWeightKg] = useState<number>(50);
  const [salePriceInput, setSalePriceInput] = useState<number>(materials[0].sellingPricePerKg);

  const selectedHh = households.find((h) => h.id === selectedHhId);
  const selectedMat = materials.find((m) => m.id === selectedMatId);

  const netKg = Math.max(0, grossInputKg - deductionInputKg);
  const totalAmountRp = Math.round(netKg * (selectedMat?.purchasePricePerKg || 0));

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHh || !selectedMat) return;

    recordWasteBankDeposit({
      householdId: selectedHh.id,
      materialId: selectedMat.id,
      grossWeightKg: grossInputKg,
      deductionKg: deductionInputKg,
      notes: txNotes || `Setoran ${selectedMat.name} terpilah`,
    });

    setSuccessToast(
      `Setor ${netKg.toFixed(1)} kg ${selectedMat.name} berhasil! Saldo ${selectedHh.headName} bertambah Rp ${totalAmountRp.toLocaleString('id-ID')}.`
    );
    setTimeout(() => setSuccessToast(null), 5000);

    // Reset inputs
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
      setSuccessToast(
        `Penjualan ${saleWeightKg} kg ke ${result.offtakerName} tercatat! Nilai: Rp ${result.totalSaleRp.toLocaleString(
          'id-ID'
        )} (Margin Bersih: Rp ${result.marginRp.toLocaleString('id-ID')}).`
      );
    } else {
      alert('Stok material di gudang tidak mencukupi untuk kuantitas penjualan ini.');
    }
    setTimeout(() => setSuccessToast(null), 5000);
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

      {/* Role Authorization Status Banner */}
      <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
        isBankOperator
          ? 'bg-amber-950/40 border-amber-700/60 text-amber-200'
          : 'bg-slate-900 border-slate-800 text-slate-300'
      }`}>
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
            isBankOperator ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-300'
          }`}>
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
                ? 'Anda berwenang menimbang setoran sampah kering anorganik nasabah, cetak struk timbang, dan transaksi penjualan grosir ke off-taker.'
                : 'Silakan cek daftar harga beli terkini di tab "Katalog Harga Daur Ulang" atau bawa sampah terpilah Anda ke loket TPS 3R.'}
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
          <button
            onClick={() => setActiveSubTab('WEIGH')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer transition shrink-0 whitespace-nowrap ${
              activeSubTab === 'WEIGH' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Timbang & Setor
          </button>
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
      {activeSubTab === 'WEIGH' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form Timbang Setor */}
          <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
              <Scale className="w-5 h-5 text-emerald-600" />
              <span>Kalkulator & Form Penimbangan Anorganik</span>
            </h2>
            <p className="text-xs text-slate-500 mb-5">
              Setiap penimbangan otomatis menghitung berat bersih dan mengkreditkan saldo rupiah ke rekening nasabah.
            </p>

            <form onSubmit={handleDepositSubmit} className="space-y-4 text-xs">
              {/* Select Warga */}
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

              {/* Select Material */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Pilih Jenis Material:</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {materials.map((mat) => {
                    const isSelected = selectedMatId === mat.id;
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

              {/* Weight calculation inputs (Gross - Deduction = Net) */}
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

              {/* Total Calculation Display Box */}
              <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                <div>
                  <div className="text-xs text-emerald-100 font-medium">Total Nilai Rupiah Diterima Nasabah:</div>
                  <div className="text-2xl font-black mt-0.5">
                    Rp {totalAmountRp.toLocaleString('id-ID')}
                  </div>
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

          {/* Real-time Inventory Snapshot */}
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

      {/* SUB-TAB 2: KATALOG HARGA MATERIAL & RIWAYAT (Pasal 17) */}
      {activeSubTab === 'PRICES' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Master Data & Harga Material Bank Sampah</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Harga tidak boleh di-hardcode. Setiap material mencatat riwayat tanggal efektif perubahan harga.
              </p>
            </div>
            <span className="text-xs bg-slate-100 text-slate-700 px-3 py-1 rounded-lg font-mono">
              Terakhir Diperbarui: 01 Oktober 2026
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">Kode</th>
                  <th className="p-3">Nama Material</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3">Grade</th>
                  <th className="p-3 text-right">Harga Beli Warga / kg</th>
                  <th className="p-3 text-right">Harga Jual Off-taker / kg</th>
                  <th className="p-3 text-right">Margin Kotor / kg</th>
                  <th className="p-3 text-center">Stok Gudang</th>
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: PENJUALAN KE OFF-TAKER (Pasal 20) */}
      {activeSubTab === 'OFFTAKER' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
              <Building className="w-5 h-5 text-blue-600" />
              <span>Pencatatan Penjualan Partai Besar ke Off-taker / Recycler</span>
            </h2>
            <p className="text-xs text-slate-500 mb-5">
              Sistem menghitung margin bersih: <em>Harga Jual - Harga Beli Warga - Biaya Sortir/Press = Margin</em>.
            </p>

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

              {/* Summary Calculation */}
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
          </div>

          {/* Offtaker Partners List */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-900 text-sm mb-3">Daftar Mitra Off-taker Resmi</h3>
            <div className="space-y-3 text-xs">
              {offtakers.map((off) => (
                <div key={off.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{off.companyName}</span>
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                      {off.contractStatus}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">Syarat Bayar: {off.paymentTerm}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Material: {off.materialsAccepted.join(', ')}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: RIWAYAT BUKU TABUNGAN NASABAH */}
      {activeSubTab === 'HISTORY' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-4">
            Buku Mutasi Transaksi Bank Sampah
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="p-3">Waktu</th>
                  <th className="p-3">Nasabah</th>
                  <th className="p-3">Tipe</th>
                  <th className="p-3">Material</th>
                  <th className="p-3 text-right">Berat Netto</th>
                  <th className="p-3 text-right">Nominal (Rp)</th>
                  <th className="p-3">Petugas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {bankTransactions.length > 0 ? (
                  bankTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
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
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            tx.type === 'DEPOSIT'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {tx.type === 'DEPOSIT' ? 'SETOR' : 'TARIK TUNAI'}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">{tx.materialName}</td>
                      <td className="p-3 text-right font-bold">
                        {tx.netWeightKg > 0 ? `${tx.netWeightKg} kg` : '-'}
                      </td>
                      <td
                        className={`p-3 text-right font-extrabold ${
                          tx.type === 'DEPOSIT' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {tx.type === 'DEPOSIT' ? '+' : '-'}Rp{' '}
                        {Math.abs(tx.amountRp).toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-slate-500">{tx.operatorName}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400">
                      Belum ada transaksi di sesi ini. Lakukan penimbangan di tab "Timbang & Setor" atau jalankan Demo B.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
