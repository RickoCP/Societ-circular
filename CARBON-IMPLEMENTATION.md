# SOCIET Carbon — Laporan Implementasi & Kepatuhan

**Baseline:** `RickoCP/Societ-circular` branch `main`, commit `f730704e907c98ef1aa124543c2e68279b57db41`  
**Branch Implementasi Lokal:** `feat/societ-carbon` (tidak di-push atau di-merge)  
**Dokumen Acuan:** `Spesifikasi-Integrasi-SOCIET-Carbon-f730704_(1).md`  
**Prinsip Utama:** Data operasional ≠ estimasi MRV ≠ terverifikasi ≠ diterbitkan resmi ≠ tersedia ≠ terjual ≠ retired. Fitur Carbon default **OFF** (`SOCIET_CARBON_ENABLED=false`). Semua adapter eksternal (SRUK / IDXCarbon) berjalan **manual-first** tanpa URL/kredensial/serial palsu.

---

## 1. Ringkasan File Baru & Perubahan

### File Baru (`src/carbon/`, `scripts/`, `tests/`)
- Konfigurasi: `src/carbon/config.ts`, `src/carbon/types.ts`
- Migrasi PostgreSQL aditif: `src/carbon/db/migrations/001_foundation.sql`, `002_mrv.sql`, `003_registry_ledger.sql`, `004_market_finance.sql`, `src/carbon/db/migrate.ts`
- Transaksi, outbox & repository: `src/carbon/db/outboxHook.ts`, `src/carbon/db/carbonTransaction.ts`, `src/carbon/db/carbonRepository.ts`
- Pure domain logic: `src/carbon/domain/{decimal,massTrace,eligibility,methodology,monitoring,calculation,projectState,creditLedger,claims,revenueSharing,settlement,aiGuard}.ts`
- Adapters: `src/carbon/adapters/{evidenceStore,circularSourceAdapter,registryAdapter,exchangeAdapter}.ts`
- Worker: `src/carbon/workers/carbonWorker.ts`, `scripts/run-carbon-worker.ts`
- Server/API (`/api/carbon`): `src/carbon/server/{carbonAuth,carbonPolicy,carbonExport,carbonHandler,evidenceRoutes,carbonMrvRoutes,carbonMarketRoutes,carbonRoutes}.ts`
- Demo sandbox terpisah (`TEST-ONLY`): `src/carbon/mock/demoCarbonSandbox.ts`
- UI React/Tailwind responsif: `src/carbon/ui/{useCarbonApi,CarbonWorkspace,CarbonOverview,CarbonProjects,CarbonOperations,CarbonMrv,CarbonRegistry,CarbonMarket,CarbonFinance,CarbonEsg,CarbonAudit,VerifierWorkspace}.tsx`
- Pengujian: `tests/carbon-domain.ts`, `tests/carbon-api.ts`, `tests/carbon-postgres.ts`, `tests/browser/carbon.spec.ts`, `tests/mobile/carbon-responsive.spec.ts`

### Perubahan Minimal pada File Existing (Tanpa Regresi)
- `server.ts`: ekspos konfigurasi non-rahasia `carbon` pada `GET /api/config`; batas JSON global `64kb` tetap tidak diubah.
- `.env.example`: dokumentasi variabel lingkungan Carbon (tanpa secret).
- `src/types/index.ts`: tambah `facilityId?: string` pada `WeighingRecord`, `actualHarvestedAt?: string` pada `ProcessingBatch`, dan 6 kategori `CARBON_*` pada `CashflowEntry`. Union 10 `UserRole` tidak diubah.
- `src/db/normalizedFields.ts`: sinkronisasi `facilityId` (weighings) dan `actualHarvestedAt` (batches) agar mirror V7 tetap konsisten.
- `src/db/repository.ts`: dukungan `facilityId` opsional pada `recordTruckWeighing`/`updateTruckWeighing` (tanpa mengasumsikan `tps_001` sebagai identitas fasilitas Carbon), `actualHarvestedAt` pada `harvestProcessingBatch`, serta metode idempoten `recordCarbonBridgeCashflow`.
- `src/server/persistence.ts`: menjalankan `migrateCarbonStore` dalam advisory lock yang sama, memanggil `emitCarbonOutbox` secara atomik dengan `saveEntities`, dan memblokir edit penimbangan berstatus `FROZEN` (`409`).
- `src/server/requestPolicy.ts`: izinkan `facilityId` opsional pada `POST/PATCH /tps/weighing`; kategori kas karbon tetap diblokir dari input manual kas umum.
- `src/server/routes.ts`: meneruskan `facilityId` pada `POST /tps/weighing` dan me-mount `/api/carbon` setelah `authenticateToken` dan sebelum `tenantRepository`.
- `src/App.tsx`, `src/components/LivePortal.tsx`, `src/components/Sidebar.tsx`, `src/utils/rolePermissions.ts`, `src/components/AnalyticsView.tsx`: integrasi `CarbonWorkspace` mode **live** (LivePortal) dan mode **demo** (ber-watermark `TEST-ONLY`), serta disclaimer eksplisit pada konstanta komposisi demo di `AnalyticsView.tsx`.
- `package.json`, `.github/workflows/ci.yml`: tambah skrip `test:carbon`, `test:carbon:api`, `test:carbon:pg`, `test:carbon:e2e`, `test:carbon:mobile`, `carbon:worker`, dan langkah CI verifikasi backup/restore tabel Carbon.

---

## 2. Status Backlog (58 Item: CAR-P0-01 s.d. CAR-P3-12)

> **Catatan status:** `IMPLEMENTED` berarti kode dan pengujian teknis yang dapat dijalankan di lingkungan lokal telah tersedia. `BLOCKED_EXTERNAL` berarti integrasi/klaim resmi menunggu dokumen/izin/persetujuan pihak eksternal.

### P0 — Fondasi & Integritas
| ID | Status | Bukti / Catatan |
|---|---|---|
| CAR-P0-01 | IMPLEMENTED | Baseline SHA `f730704e907c98ef1aa124543c2e68279b57db41` diverifikasi; branch lokal `feat/societ-carbon`. |
| CAR-P0-02 | IMPLEMENTED | `src/carbon/config.ts`, default `SOCIET_CARBON_ENABLED=false`, API mengembalikan `503` tanpa mock fallback. |
| CAR-P0-03 | IMPLEMENTED | `carbon_facilities` + `carbon_source_mappings`; tidak memakai `tps_001` lintas tenant. |
| CAR-P0-04 | IMPLEMENTED | 4 file migrasi SQL aditif + checksum runner `src/carbon/db/migrate.ts`; lulus PG 16.16 & backup/restore. |
| CAR-P0-05 | IMPLEMENTED | `carbon_project_grants` + `src/carbon/server/carbonAuth.ts`; isolasi tenant, expiry/revocation, anti self-grant. |
| CAR-P0-06 | IMPLEMENTED | `carbonTransaction.ts` dengan advisory lock `(tenant, actor, key)`; diuji 20 request konkuren (`test:carbon:pg`). |
| CAR-P0-07 | IMPLEMENTED | `outboxHook.ts` atomik dengan `saveEntities` + worker `SKIP LOCKED`/backoff/DLQ (`carbonWorker.ts`). |
| CAR-P0-08 | IMPLEMENTED | `circularSourceAdapter.ts` mengekstrak weigh/batch/residue/bank dengan hash revisi dan tanpa PII. |
| CAR-P0-09 | IMPLEMENTED | `physical_lot_key` dedupe + trigger SQL `trg_carbon_guard_lot_overallocation` (`FOR UPDATE`, `23514`). |
| CAR-P0-10 | IMPLEMENTED | `evaluateMassBalanceQa` menandai unlinked batch, WIP, process gap, dan missing receipt. |
| CAR-P0-11 | IMPLEMENTED | `GET /api/carbon/sources/historical-dry-run` (read-only) mengklasifikasikan `CANDIDATE`/`NEEDS_EVIDENCE`/`EXCLUDED`/`FROZEN`. |
| CAR-P0-12 | IMPLEMENTED | `evidenceStore.ts` + `evidenceRoutes.ts`: partisi tenant, anti-traversal, MIME/size allowlist, karantina EICAR, signed token singkat. |
| CAR-P0-13 | IMPLEMENTED | `carbon_audit_events` digest-chained + trigger SQL append-only menolak `UPDATE`/`DELETE`. |
| CAR-P0-14 | IMPLEMENTED | `eligibility.ts` + `carbon_rights` maker-checker & deteksi overlap >10.000 bps. |
| CAR-P0-15 | IMPLEMENTED | Tab `Carbon` di `LivePortal` (live API) & `SOCIET Carbon (Demo)` terpisah dengan watermark jelas + disclaimer `AnalyticsView.tsx`. |
| CAR-P0-16 | IMPLEMENTED | Suite regresi legacy, domain, API, PG 16, build, dan backup/restore lulus. |

### P1 — Proyek, Metodologi, Kalkulasi, dMRV
| ID | Status | Bukti / Catatan |
|---|---|---|
| CAR-P1-01 | IMPLEMENTED | CRUD proyek, versi DRAM ber-hash, optimistic locking (`expectedVersion`), maker-checker. |
| CAR-P1-02 | IMPLEMENTED | `carbon_methods` + `carbon_method_versions` maker-checker (status `ACCEPTED` menunggu approval ahli). |
| CAR-P1-03 | IMPLEMENTED | `carbon_factor_sets` + `carbon_factors` (`NUMERIC(24,9)`) + validasi dimensi satuan ketat. |
| CAR-P1-04 | IMPLEMENTED | `carbon_baselines` ber-hash & terkunci via maker-checker. |
| CAR-P1-05 | IMPLEMENTED | `carbon_monitoring_plans` (parameter, satuan, frekuensi, kewajiban kalibrasi). |
| CAR-P1-06 | IMPLEMENTED | Observasi lapangan desimal eksak; tolak timestamp masa depan, luar periode, dan perangkat tidak valid. |
| CAR-P1-07 | IMPLEMENTED | `carbon_outcome_receipts` untuk bukti penggunaan akhir kompos, recycler, dan pembuangan TPA. |
| CAR-P1-08 | IMPLEMENTED | `evaluatePeriodQa` + `POST /periods/:id/qa`; temuan `CRITICAL` memblokir freeze. |
| CAR-P1-09 | IMPLEMENTED | `calculateEmissions` deterministik BigInt 9 desimal; mode `SANDBOX` vs `MRV_CANDIDATE`, nilai negatif dipertahankan. |
| CAR-P1-10 | IMPLEMENTED | `POST /periods/:id/freeze` membekukan `carbon_source_lots`; edit weighing lama ditolak `409`; koreksi append-only. |
| CAR-P1-11 | IMPLEMENTED | Laporan MRV ber-hash + ekspor JSON manifest & CSV aman (anti formula injection). |
| CAR-P1-12 | IMPLEMENTED | Portal/endpoint `VERIFIER` independen (blokir maker/same-org & role internal). |
| CAR-P1-13 | IMPLEMENTED | `carbon_corrective_actions`; temuan `CRITICAL` belum ditutup memblokir `VERIFIED`. |
| CAR-P1-14 | IMPLEMENTED | UI `CarbonWorkspace` + sub-panel responsif memisahkan 7 status siklus hidup (`Belum tersedia` bila kosong). |
| CAR-P1-15 | BLOCKED_EXTERNAL | Memerlukan fasilitas pilot nyata, persetujuan metodologi oleh ahli/otoritas, dan review verifikator eksternal. |

### P2 — Aggregator, Registry Manual-First, Pasar, Keuangan & ESG
| ID | Status | Bukti / Catatan |
|---|---|---|
| CAR-P2-01 | IMPLEMENTED | `carbon_aggregation_groups` & `carbon_aggregation_members` dengan kewajiban bukti consent. |
| CAR-P2-02 | IMPLEMENTED | `registryAdapter.ts` manual-first (`AWAITING_OFFICIAL_CONFIRMATION`); tanpa URL/kredensial palsu. |
| CAR-P2-03 | IMPLEMENTED | `carbon_issuances` wajib dari laporan `VERIFIED` + bukti resmi + maker-checker + unik global. |
| CAR-P2-04 | IMPLEMENTED | `carbon_unit_lots` + trigger append-only `carbon_unit_events` + invariant CHECK + serial unik global. |
| CAR-P2-05 | IMPLEMENTED | Listing reservation atomik `FOR UPDATE` (diuji race condition T15) + release reserve. |
| CAR-P2-06 | IMPLEMENTED | `exchangeAdapter.ts` manual-first + `POST /trades/import` staging & unik global `(provider, external_trade_id)`. |
| CAR-P2-07 | IMPLEMENTED | Validasi matematika `net = gross - fee - tax` + transfer unit dari reservasi tanpa double-subtract. |
| CAR-P2-08 | IMPLEMENTED | `carbon_retirements` terminal + `carbon_claims` memblokir double-claim `RETIRED_OFFSET`. |
| CAR-P2-09 | IMPLEMENTED | `revenueSharing.ts` memvalidasi tepat `10000` bps + alokasi largest-remainder eksak integer Rupiah. |
| CAR-P2-10 | IMPLEMENTED | `postCarbonFinanceBridge` memposting `CARBON_SALE_RECEIPT` & `CARBON_BENEFIT_PAYOUT` atomik ke `societ_v2_cashflow`. |
| CAR-P2-11 | IMPLEMENTED | Payout ber-state machine & maker-checker; hanya bisa dibayar setelah settlement `CONFIRMED`. |
| CAR-P2-12 | IMPLEMENTED | `GET /api/carbon/esg/reports` & `CarbonEsg.tsx` privacy-safe (tanpa PII/GPS/foto warga) bagi `ESG_VIEWER`. |
| CAR-P2-13 | IMPLEMENTED | `GET /api/carbon/reconciliation` memeriksa drift saldo unit, over-allocation lot, dan health adapter. |
| CAR-P2-14 | BLOCKED_EXTERNAL | Onboarding legal pengguna jasa IDXCarbon, uji tuntas, pelatihan, dan rekening resmi berada di luar repo. |
| CAR-P2-15 | BLOCKED_EXTERNAL | Gate rilis komersial memerlukan persetujuan hukum, metodologi, verifikasi independen, dan penerbitan resmi. |

### P3 — Scale, IoT, Ekspansi Metode & AI
| ID | Status | Bukti / Catatan |
|---|---|---|
| CAR-P3-01 | IMPLEMENTED (STUB_SAFE) | Kontrak adapter `authorized` mengembalikan `503 PROVIDER_NOT_CONFIGURED` sampai API resmi tersedia. |
| CAR-P3-02 | IMPLEMENTED | Tabel `carbon_devices` & `carbon_calibration_records` + endpoint pendaftaran/kalibrasi. |
| CAR-P3-03 | IMPLEMENTED | Validasi status kalibrasi, rentang tanggal sertifikat, dan counter monotonik (karantina replay). |
| CAR-P3-04..07 | GATED | `eligibility.ts` memblokir `MAGGOT_BSF`, `BIOGAS`, `RECYCLING`, `TRANSPORT`, dan `BIOCHAR` dari `MRV_CANDIDATE` tanpa metodologi yang disetujui. |
| CAR-P3-08 | IMPLEMENTED | `aiGuard.ts` & `POST /api/carbon/ai/assist`: redaksi PII, filter prompt injection, output `suggestionOnly: true` & `autoApprovalBlocked: true`. |
| CAR-P3-09..12 | IMPLEMENTED / OPS | Pagination `<=100`, indexed queries, backup/restore terverifikasi; load test skala penuh, DR produksi, dan paket langganan dilakukan saat rollout staging. |

---

## 3. Hasil Pengujian Aktual di VM

| Perintah | Hasil |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** (0 error) |
| `npm run test` (legacy unit/integration/E2E repo) | **PASS** (59/59 + semua domain suite) |
| `npm run test:domain` (`node scripts/verify-domain.mjs`) | **PASS** (10/10 suite) |
| `npm run test:p0` (demo mode) | **PASS** |
| `P0_TEST_POSTGRES=true DATABASE_URL=.../societ_test npm run test:p0` | **PASS** |
| `npm run test:carbon` (`tests/carbon-domain.ts`) | **PASS** (T01–T08, T17–T19, P3 device/AI/CSV guards) |
| `npm run test:carbon:api` (`tests/carbon-api.ts`) | **PASS** (flag-off 503, demo-block 403, T13, T20, CSV) |
| `DATABASE_URL=.../societ_test npm run test:carbon:pg` | **PASS** (T02 race, T09 frozen guard & correction, T10 isolation, T11 grants/revocation, T12 20x concurrency, T14–T19, T21 full lifecycle, outbox worker, atomic cashflow bridge, append-only triggers) |
| `npm run build` (`vite build`) | **PASS** (1.40s, PWA precache generated) |
| Backup & Restore smoke test (T24, `scripts/backup-db.sh` + `restore-db.sh`) | **PASS** (SHA-256 OK; `societ_tenant_state=10`, `carbon_audit_events=40`, `carbon_unit_lots=2`, `carbon_finance_postings=2`) |
| `test:carbon:e2e` & `test:carbon:mobile` (Playwright) | **NOT RUN** — binary browser Chromium tidak terinstal di cache VM ini (`NO_CHROMIUM_CACHE`). Spesifikasi tes sudah tersedia di `tests/browser/carbon.spec.ts` dan `tests/mobile/carbon-responsive.spec.ts` untuk dijalankan di CI. |

---

## 4. Blocking External Approvals (Wajib Sebelum Operasional Resmi)
1. **Regulasi & Hukum:** verifikasi naskah teknis Perpres 110/2025, POJK 14/2023 jo. POJK 10/2026, Permen LH/BPLH 10/2026 (SRUK) dan 11/2026 (sektor limbah), serta kepatuhan UU PDP dan perjanjian kepemilikan hak karbon.
2. **Metodologi & Faktor Emisi:** persetujuan resmi metodologi pengomposan, baseline (termasuk FOD bila diwajibkan), dan factor set oleh ahli teknis / otoritas berwenang (referensi AMS-III.F v12 tidak otomatis berlaku).
3. **Verifikasi Independen:** penunjukan Lembaga Validasi/Verifikasi (LVV) independen terakreditasi.
4. **Akses Resmi SRUK & IDXCarbon:** registrasi akun peserta, onboarding bursa, perjanjian perdagangan/pembayaran, dan dokumentasi API resmi (sampai tersedia, mode tetap `manual`).
