# Testing Strategy & Scenarios

## 1. Test Architecture
- **Unit Tests**: Domain logic, SLA calculation, Green Point formula, VRP priority ranking, double-entry ledger balance, Gross-Tare weighing integrity.
- **Integration Tests**: Alur Pickup ➔ Validasi Sortir ➔ Point Crediting ➔ Delivery ➔ Sorting Inventory.
- **E2E Demo Scenarios**:
  1. **Skenario A (Warga A - Organik & Green Point)**:
     - Warga mengajukan penjemputan sampah organik.
     - Marker peta berubah menjadi Biru (<24h).
     - Collector memulai rute, tiba di titik, scan QR household.
     - Collector memberi rating "Sangat Baik" tanpa kontaminasi.
     - Status berubah menjadi "Collected" (marker Hijau).
     - Green Point bertambah +15 poin, Waste Score bertambah +2.
  2. **Skenario B (Warga B - Bank Sampah & Penjualan Offtaker)**:
     - Warga menyetor anorganik (2 kg PET Bening + 4 kg Kardus).
     - Operator input penimbangan berdasarkan harga master material.
     - Saldo rupiah wallet bertambah secara realtime.
     - Stok gudang TPS bertambah.
     - TPS melakukan penjualan ke Off-taker (PT Daur Lestari Nusantara), stok berkurang, pendapatan & margin kas tercatat.
  3. **Skenario C (Warga C - Penanganan SLA Breach & Reassignment)**:
     - Request terabaikan >48 jam (Critical/Overdue).
     - Marker peta berubah menjadi Oranye/Merah.
     - Sistem memunculkan alert peringatan supervisor.
     - Koordinator Lapangan melakukan re-assign ke armada cadangan.
     - Pickup selesai dan SLA tracking terperbarui.
