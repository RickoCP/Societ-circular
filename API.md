# API Contracts & Endpoints Specification

## 1. Authentication & Session
- `POST /api/v1/auth/login`: Autentikasi dengan email/phone + PIN, mengembalikan JWT & Role session.
- `GET /api/v1/auth/me`: Mengambil profil pengguna, role, tenant, dan akun household.
- `POST /api/v1/auth/switch-role`: Berganti role aktif dalam demo/preview mode.

## 2. Waste Pickup & SLA
- `POST /api/v1/pickups/request`: Mengajukan request "Sampah Siap Diambil".
  ```json
  {
    "household_id": "hh_001",
    "waste_type": "ORGANIC",
    "bag_count": 2,
    "est_volume_liters": 15,
    "notes": "Di depan pagar warna putih"
  }
  ```
- `GET /api/v1/pickups/active`: Mengambil seluruh pickup aktif dengan status SLA time-elapsed.
- `POST /api/v1/pickups/:id/verify`: Validasi pickup oleh collector via scan QR & koordinat GPS.
- `POST /api/v1/pickups/:id/fail`: Pelaporan pickup gagal dengan structured reason code.
- `POST /api/v1/pickups/:id/reassign`: Re-assign rute atau collector untuk request overdue >48 jam.

## 3. Routes & Collector Dispatch
- `GET /api/v1/routes/today`: Rute hari ini untuk collector yang login (daftar stop urut VRP).
- `POST /api/v1/routes/:id/start`: Memulai perjalanan rute harian.
- `POST /api/v1/routes/:id/complete`: Menyelesaikan seluruh rangkaian rute.

## 4. TPS Operations & Weighing
- `POST /api/v1/tps/weighing`: Pencatatan timbangan kendaraan (Gross, Tare, Net).
- `POST /api/v1/tps/batches`: Pendaftaran batch pemrosesan baru (Kompos / Maggot).
- `PUT /api/v1/tps/batches/:id/finish`: Pencatatan hasil output panen vs residu.

## 5. Bank Sampah & Wallet
- `GET /api/v1/waste-bank/materials`: Daftar material anorganik beserta harga beli & jual.
- `POST /api/v1/waste-bank/transactions`: Transaksi timbang setor anorganik ke saldo nasabah.
- `POST /api/v1/waste-bank/withdraw`: Pencairan saldo kas Bank Sampah nasabah.

## 6. Green Point & Rewards
- `GET /api/v1/green-points/catalog`: Daftar reward bibit tanaman dan kompos.
- `POST /api/v1/green-points/redeem`: Penukaran Green Point warga dengan reward.

## 7. Off-taker & Sales
- `POST /api/v1/offtakers/sales`: Transaksi penjualan material TPS ke pabrik/pengepul.
- `GET /api/v1/inventory`: Daftar stok gudang material terpilah dan threshold.

## 8. Complaints & SLA Tickets
- `POST /api/v1/complaints`: Mengajukan tiket keluhan warga / otomatis saat SLA breach.
- `PATCH /api/v1/complaints/:id`: Update status tiket (Assigned / In Progress / Resolved).
