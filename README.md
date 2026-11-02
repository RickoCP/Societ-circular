# TPS3R Management System
**Waste Collection & TPS 3R Command Center**

Sistem Operasi TPS 3R (Tempat Pengolahan Sampah Reuse-Reduce-Recycle) & Bank Sampah terpadu untuk skala RT/RW, Desa/Kelurahan, kawasan komersial hingga platform multi-tenant nasional.

---

## 🌟 Visi & North Star Metric
- **North Star Metric**: **Waste Diversion Rate** (% Sampah yang berhasil diproses/didaur ulang/dialihkan dari TPA).
- **Core Principle**: Bukan sekadar pencatatan statis, melainkan **Live Operational Command Center** yang menghubungkan:
  `Warga / Mitra ➔ Petugas (Collector) ➔ Armada ➔ TPS 3R Sorting & Timbang ➔ Pengolahan (Kompos & Maggot) ➔ Bank Sampah & Off-taker ➔ Keuangan & Audit Log`.

---

## 👥 10 Role Pengguna (RBAC Terpadu)
1. **Super Admin**: Tata kelola multi-tenant, seluruh TPS 3R, konfigurasi sistem global.
2. **Admin Desa / Organisasi**: Pengawasan RW/RT, cakupan wilayah, evaluasi agregat desa.
3. **Ketua / Manager TPS 3R**: Akses 360° Command Center, armada, KPI diversion rate, keuangan, stok off-taker.
4. **Koordinator Lapangan**: Dispatching rute armada, SLA tracking, re-assignment pickup bermasalah.
5. **Petugas Pengangkut (Collector)**: *Mobile-First*, route harian, verifikasi QR Code, evaluasi kontaminasi, laporan pickup gagal.
6. **Operator TPS 3R**: Timbang truk (Gross-Tare-Net), sortir material, batching kompos/maggot, residu transfer ke TPA.
7. **Operator Bank Sampah**: Timbang anorganik per material, pergerakan harga pasar, pencatatan timbangan, cetak struk/slip.
8. **Bendahara**: Buku kas, pencairan saldo nasabah, iuran warga/mitra, penjualan produk daur ulang & kompos.
9. **Warga / Nasabah**: *Mobile-First*, tombol cepat *Sampah Siap Diambil*, pantau GPS petugas, klaim Green Point, penukaran bibit tanaman, buku tabungan digital.
10. **Mitra Usaha (UMKM/Resto/Kantor)**: Pengelolaan sampah volume tinggi, jadwal khusus, faktur iuran fleksibel.

---

## 🚀 Fitur Unggulan
- 🗺️ **Live Geospatial Command Center**: Peta interaktif household dengan kode warna SLA status (`Abu-abu`, `Biru`, `Hijau`, `Kuning`, `Oranye`, `Merah`, `Ungu`), heatmaps, vehicle location, dan rute stop sequence.
- ⏱️ **Automatic SLA Escalation**: Request umur >24 jam (Warning), >48 jam (Supervisor alert), >72 jam (Manager SLA breach). Auto-escalation tiket komplain.
- 🧠 **Dynamic Priority Route Management**: Algoritma VRP pembobotan (40% umur request, 25% jarak geospasial, 15% tipe sampah, 10% komplain aktif, 10% sisa kapasitas kendaraan).
- 📱 **Collector Mobile Interface**: Tap-friendly flow (`Mulai Perjalanan` ➔ `Saya Sudah Sampai` ➔ `Scan QR` ➔ `Cek Pemilahan` ➔ `Sampah Diambil / Gagal` ➔ `Next Stop`).
- 🌿 **Green Point Loyalty Engine**: Reward pemilahan organik dihitung bukan semata berat, melainkan konsistensi & kebersihan dari kontaminasi plastik. Katalog penukaran bibit cabai, tomat, sayur, kompos matang.
- 💰 **Bank Sampah Terpadu**: Buku tabungan anorganik (PET, HDPE, Kardus, Logam, Kaca), update harga historis, saldo wallet terpisah dari Green Point, modul penjualan Off-taker dengan margin kalkulasi.
- 🏭 **TPS 3R Processing & Inventory**: Input batching, alur Kompos, Maggot BSF, pencacahan plastik, monitoring stok gudang, residue rate, manifest limbah B3 terpisah.
- 📊 **Financial & Subscription Module**: Manajemen iuran fleksibel (Residensial, UMKM, Resto), OPEX ratio, Cost/Revenue per kg sampah.
- 🎮 **Gamification & Inter-RT Leaderboard**: Ranking RT/RW terbersih berbasis *Lowest Residue Rate* & *Highest Sorting Compliance* (bukan volume sampah terbanyak).
- 📶 **Offline-First & QR Code System**: Tetap dapat digunakan saat offline dengan sync queue otomatis dan validasi QR household.

---

## 📂 Struktur Dokumentasi
- [ARCHITECTURE.md](./ARCHITECTURE.md) - Arsitektur domain, data flow, dan clean architecture.
- [DATABASE.md](./DATABASE.md) - Entity Relationship Diagram (ERD) dan skema 35+ entitas.
- [API.md](./API.md) - Kontrak API RESTful/RPC dengan idempotency & payload structure.
- [RBAC.md](./RBAC.md) - Matriks izin 10 role dan keamanan data tenant.
- [WORKFLOW.md](./WORKFLOW.md) - Diagram lifecycle penanganan sampah, bank sampah, dan insentif.
- [TESTING.md](./TESTING.md) - Skenario pengujian TDD, unit test, dan validasi data quality.
- [DEPLOYMENT.md](./DEPLOYMENT.md) - Panduan deployment, PWA, konfigurasi offline-first.
