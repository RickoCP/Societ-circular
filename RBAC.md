# Role-Based Access Control (RBAC) Matrix

## 1. Daftar 10 Role Pengguna

| Role Code | Nama Role | Cakupan Kerja | Mobile First? |
|---|---|---|---|
| `SUPER_ADMIN` | Super Admin Platform | Semua tenant, pengaturan sistem global, migrasi | Desktop |
| `VILLAGE_ADMIN` | Admin Desa / Kelurahan | Agregat desa, data RW/RT, pemantauan pencapaian TPA | Desktop / Tablet |
| `TPS_MANAGER` | Ketua / Manager TPS 3R | Operasional total, keuangan, gudang, komplain, KPI | Desktop / Tablet |
| `FIELD_COORDINATOR` | Koordinator Lapangan | Penugasan rute, armada, monitoring peta, eskalasi SLA | Tablet / Mobile |
| `COLLECTOR` | Petugas Pengangkut | Rute hari ini, verifikasi QR, penilaian sortir, gagal | **Mobile-First** |
| `TPS_OPERATOR` | Operator TPS 3R | Timbang truk, pencatatan sortir, batching kompos & maggot | Tablet / Desktop |
| `WASTE_BANK_OPERATOR` | Operator Bank Sampah | Penimbangan anorganik, harga material, setor/tarik saldo | Desktop / Tablet |
| `TREASURER` | Bendahara TPS 3R | Kas masuk/keluar, iuran warga, margin penjualan offtaker | Desktop / Tablet |
| `CITIZEN` | Warga / Nasabah RT | Request pickup, riwayat, saldo Bank Sampah, Green Point | **Mobile-First** |
| `BUSINESS_PARTNER` | Mitra Usaha (Resto/UMKM) | Request pickup komersial, volume besar, tagihan B2B | Responsive |

## 2. Matriks Izin (Permission Matrix)

| Modul Fitur | Super Admin | Admin Desa | Manager TPS | Koor Lapangan | Collector | Operator TPS | Op Bank Sampah | Bendahara | Warga | Mitra Usaha |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Kelola Tenant & Global Settings** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Peta Command Center** | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Request "Sampah Siap Diambil"** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| **Dispatch & Re-assign Rute** | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Eksekusi Rute & Scan QR** | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Penilaian Kualitas & Kontaminasi** | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Timbang Truk Gross/Tare/Net** | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Pengolahan Kompos & Maggot** | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Transaksi Bank Sampah** | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Katalog & Update Harga Material** | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| **Klaim / Tukar Green Point** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| **Pencairan Saldo Rupiah** | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Penjualan ke Off-taker** | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Laporan Kas & Iuran Warga** | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Manajemen Armada & Petugas** | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Keluhan (Complaint Ticket)** | ✅ | ✅ | ✅ | ✅ | 👀 | ❌ | ❌ | ❌ | 📝 | 📝 |
| **Ekspor Laporan (PDF/Excel)** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Audit Log Trail** | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

*(Keterangan: ✅ Akses Penuh, ❌ Tidak Diizinkan, 👀 Hanya Lihat, 📝 Mengajukan/Membuat)*
