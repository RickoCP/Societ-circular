# Workflows & Lifecycles

## 1. Siklus Hidup Penjemputan Sampah (Pickup Lifecycle)

```mermaid
stateDiagram-v2
    [*] --> REPORTED: Warga klik "Sampah Siap Diambil"
    REPORTED --> SCHEDULED: Masuk Antrian Jadwal Wilayah
    SCHEDULED --> ASSIGNED: Dialokasikan ke Collector & Rute
    ASSIGNED --> ON_ROUTE: Petugas Mulai Perjalanan
    ON_ROUTE --> ARRIVED: Petugas Tiba (Geofence Check)
    ARRIVED --> COLLECTED: Scan QR + Validasi Sortir
    ARRIVED --> FAILED_PICKUP: Sampah Belum Keluar / Akses Tutup
    FAILED_PICKUP --> RESCHEDULED: Evaluasi Supervisor
    RESCHEDULED --> SCHEDULED
    COLLECTED --> DELIVERED_TO_TPS: Truk tiba di Gerbang TPS
    DELIVERED_TO_TPS --> WEIGHED: Timbang Jembatan (Gross - Tare)
    WEIGHED --> PROCESSED: Masuk Batching Kompos/Maggot/Baling
    PROCESSED --> [*]
```

## 2. Tingkat Kualitas Pemilahan & Penghitungan Green Point

### Formula Green Point
$$Point = Base + ConsistencyBonus + QualityBonus - ContaminationPenalty$$

- **Base Point**: 10 Poin per pengambilan sampah organik.
- **Consistency Bonus**: +5 Poin jika rutin mengeluarkan tiap jadwal selama 3 hari berturut-turut.
- **Sorting Quality**:
  - `SANGAT BAIK` (100% Organik Murni): +10 Poin, Waste Score +2.
  - `BAIK` (Minim kontaminasi mudah dipisah): +5 Poin, Waste Score +1.
  - `ADA KONTAMINASI` (Ditemukan plastik kresek/popok): -5 Poin, Alert edukasi dikirim.
  - `TIDAK TERPILAH` (Tercampur residu): -10 Poin, Petugas dapat menolak atau mencatat pelanggaran.

## 3. Alur Bank Sampah & Off-taker

```mermaid
flowchart LR
    A[Warga Setor Anorganik] --> B[Operator Timbang per Material\n(PET, HDPE, Kardus, Besi)]
    B --> C[Hitung: Berat x Harga Beli Terkini]
    C --> D[Kredit Saldo Rupiah Masuk Wallet Warga]
    D --> E[Stok Gudang TPS Bertambah]
    E --> F[Off-taker / Recycler Beli Partai Besar]
    F --> G[TPS Terima Pembayaran Penjualan]
    G --> H[Kalkulasi Margin Bersih TPS]
```

## 4. Alur Pemrosesan TPS 3R (Zero-Waste Target)
1. **Fraksi Organik**:
   - Diarahkan ke Rumah Pengomposan Aerobik (pematangan 21-30 hari) atau Biokonversi Maggot BSF (siklus 12-14 hari).
   - Menghasilkan: Pupuk Organik Kompos Halus, Kasgot (Bekas Maggot), dan Fresh Larvae untuk pakan ternak.
2. **Fraksi Anorganik Bernilai**:
   - Pemilahan manual & mesin press/baling (PET Bening, PET Warna, Tutup Botol, Kardus, Duplex, Kaleng Logam).
   - Disimpan di gudang hingga mencapai volume threshold penjualan ke pabrik daur ulang.
3. **Fraksi Residu**:
   - Tisu, sachet multilayer non-recyclable, bahan terkontaminasi berat.
   - Dipadatkan dan diangkut secara teratur ke TPA Resmi dengan manifest pencatatan berat berkala untuk mengukur Residue Rate.
4. **Limbah B3 & Khusus**:
   - Penampungan sementara berlisensi (Lampu neon, baterai bekas, wadah pestisida rumah tangga).
   - Diserahkan ke pihak ketiga berizin pengolah limbah B3.
