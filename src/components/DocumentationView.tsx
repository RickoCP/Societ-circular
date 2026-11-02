/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  BookOpen,
  Code2,
  Database,
  FileCode,
  FileText,
  Layers,
  Network,
  Shield,
  Workflow,
} from 'lucide-react';

export const DocumentationView: React.FC = () => {
  const [activeDoc, setActiveDoc] = useState<'ARCH' | 'DB' | 'RBAC' | 'WORKFLOW' | 'API' | 'TEST'>('ARCH');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <BookOpen className="w-6 h-6 text-emerald-600" />
          <span>Dokumentasi Sistem & Arsitektur Lengkap</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Referensi teknis, skema database 35+ entitas, matriks RBAC 10 peran, diagram alur, dan kontrak API.
        </p>
      </div>

      {/* Doc Selector Pills */}
      <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-100 p-1.5 sm:p-2 rounded-2xl border border-slate-200 text-xs font-semibold overflow-x-auto custom-scroll whitespace-nowrap">
        <button
          onClick={() => setActiveDoc('ARCH')}
          className={`px-3 py-1.5 rounded-xl cursor-pointer transition shrink-0 ${
            activeDoc === 'ARCH' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Arsitektur Sistem
        </button>
        <button
          onClick={() => setActiveDoc('DB')}
          className={`px-3 py-1.5 rounded-xl cursor-pointer transition shrink-0 ${
            activeDoc === 'DB' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Skema Database & ERD
        </button>
        <button
          onClick={() => setActiveDoc('RBAC')}
          className={`px-3 py-1.5 rounded-xl cursor-pointer transition shrink-0 ${
            activeDoc === 'RBAC' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Matriks RBAC 10 Role
        </button>
        <button
          onClick={() => setActiveDoc('WORKFLOW')}
          className={`px-3 py-1.5 rounded-xl cursor-pointer transition shrink-0 ${
            activeDoc === 'WORKFLOW' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Lifecycle & Alur Proses
        </button>
        <button
          onClick={() => setActiveDoc('API')}
          className={`px-3 py-1.5 rounded-xl cursor-pointer transition shrink-0 ${
            activeDoc === 'API' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Kontrak API REST/RPC
        </button>
        <button
          onClick={() => setActiveDoc('TEST')}
          className={`px-3 py-1.5 rounded-xl cursor-pointer transition shrink-0 ${
            activeDoc === 'TEST' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Skenario Pengujian TDD
        </button>
      </div>

      {/* Content Area */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm text-xs text-slate-700 leading-relaxed space-y-4">
        {activeDoc === 'ARCH' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Arsitektur Clean Domain & Multi-Tenant Ready</h2>
            <p>
              Sistem memisahkan logika bisnis dari komponen UI ke dalam domain independen: Identity & Household, Waste Pickup & SLA Engine, VRP Dynamic Route Management, TPS 3R Operations & Weighing, Waste Bank Wallet Ledger, Green Point Loyalty, Off-taker Sales & Inventory, dan Financial Reporting.
            </p>
            <div className="bg-slate-900 text-emerald-400 p-4 rounded-2xl font-mono text-[11px] overflow-x-auto">
              [Frontend PWA / Mobile / Desktop] ➔ [RBAC & Tenant Isolation Guard] ➔ [Clean Domain Services] ➔ [Data Store with Idempotency]
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <strong className="text-slate-900 block">Kesiapan Multi-Tenant</strong>
                <p className="text-[11px] text-slate-500 mt-1">
                  Seluruh entitas utama memiliki field <code>tenant_id</code> dan <code>organization_id</code> untuk isolasi data antar desa atau antar TPS 3R.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <strong className="text-slate-900 block">Offline-First Collector</strong>
                <p className="text-[11px] text-slate-500 mt-1">
                  Petugas tetap dapat memvalidasi QR dan menyimpan hasil penjemputan di area tanpa sinyal, tersinkronisasi otomatis saat terhubung kembali.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeDoc === 'DB' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Entity Relationship Diagram & Relasi Data</h2>
            <p>
              Mencakup 35+ entitas dengan referential integrity yang ketat: dari hierarki wilayah <code>Organization ➔ Village ➔ RW ➔ RT ➔ Household</code> hingga operasional penjemputan, penimbangan truk, batch pengolahan, buku tabungan bank sampah, dan tiket keluhan.
            </p>
            <div className="bg-slate-900 text-slate-200 p-4 rounded-2xl font-mono text-[11px] overflow-x-auto whitespace-pre">
{`Household ||--o{ PickupRequest : requests
Vehicle ||--o{ Route : assigned_to
Collector ||--o{ Route : drives
Route ||--o{ TpsDelivery : delivers
TpsDelivery ||--o{ WeighingRecord : measures
WeighingRecord ||--o{ ProcessingBatch : feeds
ProcessingBatch ||--o{ InventoryItem : stores
InventoryItem ||--o{ MaterialSale : sells_to_offtaker`}
            </div>
          </div>
        )}

        {activeDoc === 'RBAC' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Matriks Role Based Access Control (10 Role)</h2>
            <p>
              Memenuhi seluruh spesifikasi Pasal 2: Super Admin, Admin Desa, Manager TPS 3R, Koordinator Lapangan, Petugas Pengangkut (Collector Mobile-first), Operator TPS, Operator Bank Sampah, Bendahara, Warga RT, dan Mitra Usaha B2B.
            </p>
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <span className="font-bold text-slate-900 block mb-2">Prinsip Hak Akses:</span>
              <ul className="list-disc pl-5 space-y-1 text-slate-600">
                <li>Petugas pengangkut hanya melihat rute harian, daftar stop rumah, navigasi, dan scanner QR.</li>
                <li>Warga hanya memiliki akses ke profil rumah tangga sendiri, tombol request, dompet, dan penukaran poin.</li>
                <li>Operator Bank Sampah dan Bendahara memiliki hak input transaksi keuangan dan harga pasar.</li>
                <li>Manager dan Koordinator Lapangan memiliki akses penuh ke Command Center dan re-assign rute.</li>
              </ul>
            </div>
          </div>
        )}

        {activeDoc === 'WORKFLOW' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Alur Siklus Hidup Penjemputan & Formula Green Point</h2>
            <div className="bg-slate-900 text-emerald-400 p-4 rounded-2xl font-mono text-[11px] overflow-x-auto">
              REPORTED ➔ SCHEDULED ➔ ASSIGNED ➔ ON_ROUTE ➔ ARRIVED ➔ COLLECTED ➔ DELIVERED_TO_TPS ➔ WEIGHED ➔ PROCESSED
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950">
              <strong className="block font-bold">Formula Green Point Organik:</strong>
              <div className="font-mono text-xs mt-1">
                Poin = Base (10) + Rutin (+5) + Kualitas (Sangat Baik +10 / Baik +5) - Penalti Kontaminasi (-5 s/d -15)
              </div>
              <p className="text-[11px] text-emerald-800 mt-2">
                Poin lingkungan terpisah dari Saldo Rupiah Bank Sampah untuk menjaga insentif edukasi keberlanjutan.
              </p>
            </div>
          </div>
        )}

        {activeDoc === 'API' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Spesifikasi Endpoint RESTful & RPC</h2>
            <div className="space-y-2 font-mono text-[11px]">
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-emerald-700 font-bold">POST</span> /api/v1/pickups/request - Lapor "Sampah Siap Diambil"
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-blue-700 font-bold">POST</span> /api/v1/pickups/:id/verify - Scan QR & Validasi Sortir
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-amber-700 font-bold">POST</span> /api/v1/waste-bank/transactions - Setor Timbangan Bank Sampah
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-purple-700 font-bold">POST</span> /api/v1/tps/weighing - Jembatan Timbang Armada (Gross/Tare)
              </div>
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-rose-700 font-bold">POST</span> /api/v1/offtakers/sales - Transaksi Penjualan Recyclables
              </div>
            </div>
          </div>
        )}

        {activeDoc === 'TEST' && (
          <div className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Skenario Pengujian TDD & Demo Scenarios</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li><strong>Skenario A</strong>: Warga A Organik ➔ Marker Biru ➔ Collector Scan QR ➔ Sangat Baik ➔ +15 Green Point ➔ Marker Hijau.</li>
              <li><strong>Skenario B</strong>: Warga B Anorganik ➔ Timbang PET & Kardus ➔ Saldo Masuk Rekening ➔ Stok Gudang Naik ➔ Jual ke Off-taker.</li>
              <li><strong>Skenario C</strong>: Warga C Overdue 48j ➔ Marker Oranye/Merah ➔ Supervisor Re-assignment ➔ Selesai ➔ SLA Terbarui.</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
