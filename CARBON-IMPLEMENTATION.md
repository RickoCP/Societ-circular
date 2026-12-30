# SOCIET Carbon — Laporan Implementasi & Kepatuhan

**Baseline:** `RickoCP/Societ-circular` branch `main`, commit `f730704e907c98ef1aa124543c2e68279b57db41`  
**Target Branch:** `main` (digabungkan dari `feat/societ-carbon` sesuai instruksi user)  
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
- UI React/Tailwind responsif interaktif: `src/carbon/ui/{useCarbonApi,HighRiskConfirmModal,CarbonWorkspace,CarbonOverview,CarbonProjects,CarbonOperations,CarbonMrv,CarbonRegistry,CarbonMarket,CarbonFinance,CarbonEsg,CarbonAudit,VerifierWorkspace}.tsx`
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
- `src/App.tsx`, `src/components/LivePortal.tsx`, `src/components/Sidebar.tsx`, `src/components/FinanceView.tsx`, `src/components/WorkspaceRecords.tsx`, `src/components/TpsOperationsView.tsx`, `src/utils/rolePermissions.ts`, `src/components/AnalyticsView.tsx`: integrasi `CarbonWorkspace` mode **live** (LivePortal dengan cek `GET /api/carbon/access`, tetap menampilkan notice flag-off untuk manajer saat `SOCIET_CARBON_ENABLED=false`) dan mode **demo** (ber-watermark `TEST-ONLY`), label tampilan 6 kategori `CARBON_*` di `FinanceView` (tanpa menambahkannya ke dropdown kas manual), label field Indonesia di `WorkspaceRecords`, badge halus `Outbox Traceability Carbon` di `TpsOperationsView`, serta disclaimer eksplisit pada konstanta komposisi demo di `AnalyticsView.tsx`.
- `package.json`, `.github/workflows/ci.yml`: tambah skrip `test:carbon`, `test:carbon:api`, `test:carbon:pg`, `test:carbon:e2e`, `test:carbon:mobile`, `carbon:worker`, serta langkah CI `test:carbon:mobile` dan verifikasi backup/restore tabel Carbon.

### Penyempurnaan Penutupan Celah (Gap Closure)
- **Project-Scoped Access & `GET /api/carbon/access`:** `resolveScopedProjectIds` membatasi `GET /dashboard`, `/facilities`, `/projects`, `/sources`, `/units`, dan `/audit` sesuai grant proyek; verifikator Proyek A mendapat `403` saat mengakses Proyek B atau dashboard Proyek B.
- **Parameterisasi SQL Penuh:** filter tanggal `from`/`to` pada `GET /api/carbon/dashboard` seluruhnya memakai placeholder berparameter (tanpa interpolasi string SQL).
- **Maker-Checker Ketat:** `carbon_source_mappings` (`POST /facilities/mappings/:id/approve`), `carbon_aggregation_groups` (`POST /groups/:id/approve` + cek non-overlap `daterange`), dan `carbon_claims` (`POST /claims/:id/approve`, klaim `PENDING` disembunyikan dari `ESG_VIEWER`).
- **Persistensi Karantina Bukti (`forceCommit`):** `carbonTransaction.ts` mendukung `{ forceCommit: true }` pada `carbonCommitJson`; `PUT /evidence/:id/upload` menyimpan status `QUARANTINED` dan audit `EVIDENCE_QUARANTINED` saat mengembalikan HTTP `422` sehingga `GET /evidence/:id/access` pasti memblokir dengan `403`.
- **State Machine Laporan, Export Manifest & HTML Watermark:** `POST /reports/:id/verification-record` menegakkan `assertReportTransition` (menolak `DRAFT` dengan `409`); `GET /reports/:id/export` mengisi `evidenceManifest` nyata dari `carbon_evidence_links` dan mendukung `?format=html` ber-CSP ketat dengan watermark `"DOKUMEN REVIEW INTERNAL — BUKAN SERTIFIKAT RESMI PEMERINTAH / SRUK"`.
- **Telemetri IoT & Karantina Replay:** `POST /devices/:id/telemetry` memvalidasi status kalibrasi, satuan, dan counter monotonik (`201` valid, `202 QUARANTINED` untuk replay/outlier).
- **Pencabutan Regulasi, Freeze Unit & Ledger Terminal:** `POST /issuances/:id/revoke`, `POST /units/:id/freeze` (`FREEZE`/`UNFREEZE`), serta `creditLedger.ts` menjadikan `REVOKED` benar-benar terminal (`409` untuk semua pergerakan termasuk `UNFREEZE`).
- **Pemulihan Payout & Biaya Karbon:** `POST /payouts/:id/fail`, `/retry`, `/reverse` (memposting `CARBON_REFUND_REVERSAL` arah `INCOME` atomik), serta `POST /finance/costs` (`CARBON_PROJECT_COST`, `CARBON_VERIFICATION_COST`, `CARBON_EXCHANGE_FEE`).
- **Worker Process Events & Integration Jobs:** `runCarbonOutboxCycle` mencatat `carbon_process_events` idempoten untuk `batch.harvested`/`residue.transferred`; `runCarbonIntegrationJobsCycle` memproses `carbon_integration_jobs` dengan `SKIP LOCKED`, backoff, dan `DLQ` `PROVIDER_NOT_CONFIGURED` tanpa memalsukan sinkronisasi eksternal.
- **UI Interaktif & Modal Konfirmasi Berisiko Tinggi:** seluruh sub-panel Carbon interaktif dilengkapi `HighRiskConfirmModal` (`role="dialog"`, `aria-modal="true"`, Escape, wajib alasan).

---

## 2. Status Backlog (58 Item: CAR-P0-01 s.d. CAR-P3-12)

> **Catatan status:** `IMPLEMENTED` berarti kode dan pengujian teknis yang dapat dijalankan di lingkungan lokal telah tersedia. `BLOCKED_EXTERNAL` berarti integrasi/klaim resmi menunggu dokumen/izin/persetujuan pihak eksternal.

### P0 — Fondasi & Integritas
| ID | Status | Bukti / Catatan |
|---|---|---|
| CAR-P0-01 | IMPLEMENTED | Baseline SHA `f730704e907c98ef1aa124543c2e68279b57db41` diverifikasi; branch lokal `feat/societ-carbon`. |
| CAR-P0-02 | IMPLEMENTED | `src/carbon/config.ts`, default `SOCIET_CARBON_ENABLED=false`, API mengembalikan `503` tanpa mock fallback. |
| CAR-P0-03 | IMPLEMENTED | `carbon_facilities` + `carbon_source_mappings` (maker-checker `PENDING` → `ACTIVE`); tidak memakai `tps_001` lintas tenant. |
| CAR-P0-04 | IMPLEMENTED | 4 file migrasi SQL aditif + checksum runner `src/carbon/db/migrate.ts`; lulus PG 16.16 & backup/restore. |
| CAR-P0-05 | IMPLEMENTED | `carbon_project_grants` + `src/carbon/server/carbonAuth.ts` (`resolveScopedProjectIds`, `GET /api/carbon/access`); isolasi tenant & proyek, expiry/revocation, anti self-grant. |
| CAR-P0-06 | IMPLEMENTED | `carbonTransaction.ts` dengan advisory lock `(tenant, actor, key)`; diuji 20 request konkuren (`test:carbon:pg`). |
| CAR-P0-07 | IMPLEMENTED | `outboxHook.ts` atomik dengan `saveEntities` + worker `SKIP LOCKED`/backoff/DLQ (`carbonWorker.ts`, termasuk `carbon_process_events` & `runCarbonIntegrationJobsCycle`). |
| CAR-P0-08 | IMPLEMENTED | `circularSourceAdapter.ts` mengekstrak weigh/batch/residue/bank dengan hash revisi dan tanpa PII. |
| CAR-P0-09 | IMPLEMENTED | `physical_lot_key` dedupe + trigger SQL `trg_carbon_guard_lot_overallocation` (`FOR UPDATE`, `23514`). |
| CAR-P0-10 | IMPLEMENTED | `evaluateMassBalanceQa` menandai unlinked batch, WIP, process gap, dan missing receipt. |
| CAR-P0-11 | IMPLEMENTED | `GET /api/carbon/sources/historical-dry-run` (read-only) mengklasifikasikan `CANDIDATE`/`NEEDS_EVIDENCE`/`EXCLUDED`/`FROZEN`. |
| CAR-P0-12 | IMPLEMENTED | `evidenceStore.ts` + `evidenceRoutes.ts`: partisi tenant, anti-traversal, MIME/size allowlist, karantina EICAR ter-commit (`forceCommit` `422` → akses `403`), signed token singkat. |
| CAR-P0-13 | IMPLEMENTED | `carbon_audit_events` digest-chained + trigger SQL append-only menolak `UPDATE`/`DELETE`. |
| CAR-P0-14 | IMPLEMENTED | `eligibility.ts` + `carbon_rights` maker-checker & deteksi overlap >10.000 bps. |
| CAR-P0-15 | IMPLEMENTED | Tab `Carbon` di `LivePortal` (live API + `/api/carbon/access` gating) & `SOCIET Carbon (Demo)` terpisah dengan watermark jelas + disclaimer `AnalyticsView.tsx`. |
| CAR-P0-16 | IMPLEMENTED | Suite regresi legacy, domain, API, PG 16, build, Playwright E2E/mobile, dan backup/restore lulus. |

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
| CAR-P1-11 | IMPLEMENTED | Laporan MRV ber-hash + ekspor JSON (`evidenceManifest` nyata), CSV aman (anti formula injection), dan HTML review ber-watermark. |
| CAR-P1-12 | IMPLEMENTED | Portal/endpoint `VERIFIER` independen (blokir maker/same-org, role internal, dan `DRAFT` report `409`). |
| CAR-P1-13 | IMPLEMENTED | `carbon_corrective_actions` (termasuk idempotensi & project scope); temuan `CRITICAL` belum ditutup memblokir `VERIFIED`. |
| CAR-P1-14 | IMPLEMENTED | UI `CarbonWorkspace` interaktif + sub-panel responsif + `HighRiskConfirmModal` memisahkan 7 status siklus hidup (`Belum tersedia` bila kosong). |
| CAR-P1-15 | BLOCKED_EXTERNAL | Memerlukan fasilitas pilot nyata, persetujuan metodologi oleh ahli/otoritas, dan review verifikator eksternal. |

### P2 — Aggregator, Registry Manual-First, Pasar, Keuangan & ESG
| ID | Status | Bukti / Catatan |
|---|---|---|
| CAR-P2-01 | IMPLEMENTED | `carbon_aggregation_groups` (maker-checker + metodologi `APPROVED`) & `carbon_aggregation_members` (wajib bukti consent + tolak overlap `daterange` `409`). |
| CAR-P2-02 | IMPLEMENTED | `registryAdapter.ts` manual-first (`AWAITING_OFFICIAL_CONFIRMATION`); tanpa URL/kredensial palsu. |
| CAR-P2-03 | IMPLEMENTED | `carbon_issuances` wajib dari laporan `VERIFIED` + bukti resmi + maker-checker + unik global + `POST /issuances/:id/revoke`. |
| CAR-P2-04 | IMPLEMENTED | `carbon_unit_lots` + trigger append-only `carbon_unit_events` + invariant CHECK + serial unik global + `POST /units/:id/freeze` + `REVOKED` terminal (`409`). |
| CAR-P2-05 | IMPLEMENTED | Listing reservation atomik `FOR UPDATE` (diuji race condition T15) + release reserve. |
| CAR-P2-06 | IMPLEMENTED | `exchangeAdapter.ts` manual-first + `POST /trades/import` staging & unik global `(provider, external_trade_id)`. |
| CAR-P2-07 | IMPLEMENTED | Validasi matematika `net = gross - fee - tax` + transfer unit dari reservasi tanpa double-subtract. |
| CAR-P2-08 | IMPLEMENTED | `carbon_retirements` terminal + `carbon_claims` maker-checker (`PENDING` → `APPROVED`) + memblokir double-claim `RETIRED_OFFSET`. |
| CAR-P2-09 | IMPLEMENTED | `revenueSharing.ts` memvalidasi tepat `10000` bps + alokasi largest-remainder eksak integer Rupiah. |
| CAR-P2-10 | IMPLEMENTED | `postCarbonFinanceBridge` memposting `CARBON_SALE_RECEIPT`, `CARBON_BENEFIT_PAYOUT`, `CARBON_REFUND_REVERSAL`, dan biaya `POST /finance/costs` secara atomik ke `societ_v2_cashflow`. |
| CAR-P2-11 | IMPLEMENTED | Payout ber-state machine & maker-checker (termasuk `/fail`, `/retry`, `/reverse`); hanya bisa dibayar setelah settlement `CONFIRMED`. |
| CAR-P2-12 | IMPLEMENTED | `GET /api/carbon/esg/reports` & `CarbonEsg.tsx` privacy-safe (tanpa PII/GPS/foto warga) bagi `ESG_VIEWER` dan hanya menampilkan klaim `APPROVED`. |
| CAR-P2-13 | IMPLEMENTED | `GET /api/carbon/reconciliation` memeriksa drift saldo unit, over-allocation lot, dan health adapter; terhubung ke `unreconciledCount` dashboard. |
| CAR-P2-14 | BLOCKED_EXTERNAL | Onboarding legal pengguna jasa IDXCarbon, uji tuntas, pelatihan, dan rekening resmi berada di luar repo. |
| CAR-P2-15 | BLOCKED_EXTERNAL | Gate rilis komersial memerlukan persetujuan hukum, metodologi, verifikasi independen, dan penerbitan resmi. |

### P3 — Scale, IoT, Ekspansi Metode & AI
| ID | Status | Bukti / Catatan |
|---|---|---|
| CAR-P3-01 | IMPLEMENTED (STUB_SAFE) | Kontrak adapter `authorized` mengembalikan `503 PROVIDER_NOT_CONFIGURED`; job eksternal masuk `DLQ` lewat `runCarbonIntegrationJobsCycle`. |
| CAR-P3-02 | IMPLEMENTED | Tabel `carbon_devices` & `carbon_calibration_records` + endpoint pendaftaran/kalibrasi. |
| CAR-P3-03 | IMPLEMENTED | `POST /devices/:id/telemetry`: validasi status kalibrasi, rentang tanggal sertifikat, satuan, dan counter monotonik (`202 QUARANTINED` pada replay/outlier). |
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
| `DATABASE_URL=.../societ_test npm run test:carbon:pg` | **PASS** (T02 race, T09–T19 incl. HTTP EICAR quarantine `422`→`403`, T21 full lifecycle, project-scoped `VERIFIER`, mapping/group/claim maker-checker, IoT telemetry & replay quarantine, `DRAFT` report `409`, export manifest & HTML watermark, unit freeze/unfreeze, payout fail/retry/reverse, `finance/costs`, issuance revoke, worker `carbon_process_events` & integration `DLQ`, atomic cashflow bridge, append-only triggers) |
| `npm run build` (`vite build`) | **PASS** (1.74s, PWA precache generated) |
| `SOCIET_CHROMIUM_PATH=/usr/bin/google-chrome SOCIET_E2E_DATABASE_URL=.../societ_test npm run test:e2e` | **PASS** (4/4 desktop & mobile Chrome — live `LivePortal` Carbon disabled notice tanpa kebocoran watermark demo + operational E2E) |
| `SOCIET_CHROMIUM_PATH=/usr/bin/google-chrome npm run test:carbon:mobile` | **PASS** (4/4 pada 360px, 390px, 768px, 1440px termasuk sub-tab `Traceability` & `Keuangan`, overflow ≤ 2px) |
| `SOCIET_CHROMIUM_PATH=/usr/bin/google-chrome npx playwright test --config=playwright.mobile.config.ts tests/mobile/responsive.spec.ts` | **PASS** (6/6 modul demo 320–1280px + compact collector touch viewport) |
| Backup & Restore smoke test (T24, `scripts/backup-db.sh` + `restore-db.sh`) | **PASS** (SHA-256 OK; `societ_tenant_state=23`, `carbon_audit_events=123`, `carbon_unit_lots=3`, `carbon_finance_postings=7`, `carbon_process_events=1`, `carbon_integration_jobs=1`) |

---

## 4. Blocking External Approvals (Wajib Sebelum Operasional Resmi)
1. **Regulasi & Hukum:** verifikasi naskah teknis Perpres 110/2025, POJK 14/2023 jo. POJK 10/2026, Permen LH/BPLH 10/2026 (SRUK) dan 11/2026 (sektor limbah), serta kepatuhan UU PDP dan perjanjian kepemilikan hak karbon.
2. **Metodologi & Faktor Emisi:** persetujuan resmi metodologi pengomposan, baseline (termasuk FOD bila diwajibkan), dan factor set oleh ahli teknis / otoritas berwenang (referensi AMS-III.F v12 tidak otomatis berlaku).
3. **Verifikasi Independen:** penunjukan Lembaga Validasi/Verifikasi (LVV) independen terakreditasi.
4. **Akses Resmi SRUK & IDXCarbon:** registrasi akun peserta, onboarding bursa, perjanjian perdagangan/pembayaran, dan dokumentasi API resmi (sampai tersedia, mode tetap `manual`).
