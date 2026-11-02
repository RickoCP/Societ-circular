# System & Domain Architecture

## 1. System Architecture Overview

```mermaid
flowchart TB
    subgraph Clients["Frontend Clients (PWA / Responsive)"]
        CA["Collector Mobile App\n(Offline-ready, Geofence, QR)"]
        WA["Citizen / Warga PWA\n(Pickup Request, Wallet, Green Point)"]
        MA["Manager Command Center\n(Live Map, Fleet, Inventory, Finance)"]
        OA["TPS & Bank Sampah Operator\n(Gross-Tare Scales, Sorting, Offtaker)"]
    end

    subgraph Gateway["Application Layer & Security"]
        Auth["RBAC & Tenant Isolation Guard"]
        Auditor["Audit Logger & Traceability Engine"]
        SyncMgr["Offline Sync Queue & Conflict Resolver"]
    end

    subgraph CoreDomains["Domain Services (Clean Architecture)"]
        D_Identity["Identity & Household Domain"]
        D_Pickup["Pickup & SLA Engine"]
        D_Route["VRP Priority Routing Engine"]
        D_Ops["TPS Weighing & Batch Processing"]
        D_Bank["Waste Bank & Wallet Ledger"]
        D_Green["Green Point & Loyalty Engine"]
        D_Inv["Inventory & Material Traceability"]
        D_Finance["Finance & Subscription Billing"]
        D_Fleet["Fleet & Personnel Management"]
        D_AI["AI Assist & Anomaly Forecasting"]
    end

    subgraph DataStore["Storage Layer"]
        DB[(State Database & LocalStorage / SQLite)]
        Blob[Photo & Proof Storage]
    end

    Clients --> Gateway
    Gateway --> CoreDomains
    CoreDomains --> DataStore
```

## 2. Domain Separation (Clean Architecture)
Sistem memisahkan logika bisnis dari UI React ke dalam module domain terisolasi:

1. **Domain Identity & Household**:
   - Hierarki: `Tenant ➔ Organization ➔ Village ➔ RW ➔ RT ➔ Household / Business`.
   - Menghasilkan kode unik (`BS-RT05-0183`), koordinat GPS, QR signature, dan profil kepala keluarga.
2. **Domain Pickup & SLA**:
   - Mengelola state request: `REPORTED ➔ SCHEDULED ➔ ASSIGNED ➔ ON_ROUTE ➔ ARRIVED ➔ COLLECTED ➔ DELIVERED_TO_TPS`.
   - Exception handling: `FAILED_PICKUP` (dengan alasan terstruktur), `CANCELLED`, `RESCHEDULED`.
   - Timer SLA otomatis: <24h normal, >=24h warning, >=48h critical, >=72h breach.
3. **Domain Routing & VRP**:
   - Pembobotan skor stop: $S = 0.40(Age) + 0.25(Distance) + 0.15(WasteType) + 0.10(Complaint) + 0.10(Capacity)$.
   - Perhitungan estimasi volume sampah vs kapasitas bak armada.
4. **Domain TPS Operations & Processing**:
   - Timbangan penerimaan truk: $Net = Gross - Tare$.
   - Batch pengolahan: Kompos aerob/anaerob, Maggot BSF, pencacahan plastik botol, dan fraksi residu ke TPA.
5. **Domain Waste Bank (Bank Sampah)**:
   - Double-entry ledger transaksi uang rupiah.
   - Master harga dinamis dengan riwayat harga beli & harga jual off-taker.
6. **Domain Green Point & Gamification**:
   - Poin lingkungan dipisahkan dari uang rupiah.
   - Perhitungan berbasis formula kualitas pemilahan dan penalti kontaminasi.
   - Katalog reward bibit tanaman dan pupuk kompos.
7. **Domain Finance & Iuran**:
   - Tagihan langganan berkala (Residential, UMKM, Komersial).
   - Laporan cash flow, neraca laba rugi, dan metrik biaya per kg sampah terkelola.

## 3. End-to-End Waste Traceability Flow
```mermaid
sequenceDiagram
    autonumber
    actor W as Warga (Household)
    actor C as Collector
    actor T as Operator TPS
    actor B as Bank Sampah / Off-taker
    participant Sys as TPS3R Operating System

    W->>Sys: Klik "Sampah Siap Diambil" (Organik/Anorganik)
    Sys-->>Sys: Register Request, Start SLA Timer (<24h)
    Sys->>C: Auto-assign Route berdasarkan VRP Priority
    C->>W: Tiba di lokasi, Scan QR Household
    C->>Sys: Submit Validasi Pickup + Kualitas Pemilahan
    Sys->>W: Notifikasi Pickup Selesai + Tambah Green Point
    C->>T: Antar sampah ke TPS 3R
    T->>Sys: Timbang Truk (Gross - Tare = Net Kg)
    T->>Sys: Catat Batching (Kompos / Maggot / Sortir Anorganik)
    Sys->>Sys: Update Real-time Inventory Material
    B->>Sys: Pembelian Material Daur Ulang oleh Off-taker
    Sys-->>Sys: Catat Margin & Penjualan pada Laporan Keuangan TPS
```
