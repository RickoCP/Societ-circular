# SOCIET Carbon v2.0 — Laporan Implementasi & Kepatuhan

**Baseline:** `RickoCP/Societ-circular` branch `main`, commit `8dfb4afceb6fa38b78053b68e0e7363c6b341c2b`  
**Branch Target:** `main` (dikembangkan di `feat/societ-carbon-v2`, digabung & di-push ke `origin main`)  
**Dokumen Acuan:** `Spesifikasi-Implementasi-SOCIET-Carbon-8dfb4af.md`  
**Prinsip Utama:** Data operasional ≠ estimasi MRV ≠ terverifikasi ≠ diterbitkan resmi ≠ tersedia ≠ terjual ≠ retired. Semua 6 flag fitur baru v2.0 default **OFF** (`false`). Semua konektor eksternal (SRUK, IDXCarbon, DesaDana, AdaModal, AdaDekat, SOCIET Desa) berjalan **manual-first** tanpa URL/kredensial/serial/persetujuan palsu.

---

## 1. Ringkasan Perubahan v2.0

### Migrasi SQL Aditif (`005`–`014`; `001`–`004` tidak diubah)
- `src/carbon/db/migrations/005_source_integrity.sql`: status `WAITING_MAPPING`, kolom lease/reprocess outbox, 4 kapabilitas baru (`SERVICE_VIEWER`, `PORTFOLIO_PUBLISHER`, `PACKET_APPROVER`, `SPONSOR_MANAGER`), `carbon_lot_origins`.
- `006_monitoring_snapshots.sql`: `carbon_measurement_obligations`, `carbon_qa_runs`, `carbon_period_snapshots`, `carbon_period_reopen_requests`.
- `007_verified_quantities.sql`: `verified_quantity`/`verified_unit`/`grant_id`/`period_id` pada `carbon_reviews` (CHECK melarang `VALIDATION` menetapkan `verified_quantity`), `review_id` pada `carbon_issuances`, rentang nomor seri pada `carbon_unit_lots`.
- `008_financial_controls.sql`: `carbon_trade_adjustments`, `carbon_listing_fills`, `carbon_distribution_runs` (indeks unik aktif per settlement), `filled_qty`, `distribution_run_id`, `reversal_evidence_id`.
- `009_service_passports.sql`: `carbon_passports`, `carbon_passport_events`, `carbon_passport_tokens`, perluasan `carbon_process_events` dan `carbon_outcome_receipts`.
- `010_corporate_services.sql`: `carbon_service_accounts`, `carbon_service_sites`, `carbon_service_members`, `carbon_service_contracts`, `carbon_source_shares`, `carbon_service_reports`, `carbon_service_lines`, `carbon_service_disputes`, `carbon_service_payments`.
- `011_readiness.sql`: `carbon_readiness_rules`, `carbon_readiness_runs`, `carbon_tasks` (indeks unik tugas aktif).
- `012_portfolio.sql`: `carbon_portfolio_invites`, `carbon_share_consents`, `carbon_portfolio_publications`.
- `013_sponsored_rewards.sql`: `carbon_reward_programs`, `carbon_reward_awards`, `carbon_reward_exchanges`.
- `014_partner_packets.sql`: `carbon_financing_cases`, `carbon_financing_packets`, `carbon_partner_deliveries`, `carbon_partner_receipts`.
- Registrasi migrasi di `src/carbon/db/migrate.ts` (`001`–`004` terverifikasi `git diff main` kosong).

### Backend, Domain, Service, Adapter & Operational Bridge
- **Config, Auth & Guard:** `src/carbon/config.ts` (6 flag default-off, allowlist `SOCIET_CARBON_ALLOWED_TENANTS`, `isPartnerConnectorEnabled`, `timezone: 'Asia/Jakarta'`), `.env.example`, `src/carbon/server/carbonFeatureGuard.ts`, `src/carbon/server/carbonAuth.ts` (perbaikan eskalasi scope fasilitas/proyek & `allowScopedList`), `src/carbon/db/carbonTransaction.ts`.
- **Outbox, Worker & Evidence:** `src/carbon/db/outboxHook.ts` (allowlist anti-PII), `src/carbon/workers/carbonWorker.ts` (lease token, parkir `WAITING_MAPPING`, konflik revisi lot, mirroring `sourceInputs`), `scripts/run-carbon-worker.ts` (mode `--loop`), `src/carbon/adapters/evidenceStore.ts` & `src/carbon/server/evidenceRoutes.ts` (validasi magic bytes `%PDF-`, PNG, JPEG, JSON).
- **Circular Multi-Ticket & Ledger Tunggal:** `src/types/index.ts`, `src/db/normalizedFields.ts`, `src/db/entityStore.ts` (`societ_batch_inputs`), `src/db/repository.ts` (`sourceInputs` mendukung `inputKg` maupun `quantityGram` eksak, `externalTicketRef`, `recordSponsoredGreenPoints`), `src/server/requestPolicy.ts` (tolak field liar pada item `sourceInputs`), `src/server/routes.ts`.
- **Domain & Services:** `src/carbon/domain/readiness.ts` (ambang batas `READY_FOR_INTERNAL_REVIEW` ≥ 85, `NEEDS_IMPROVEMENT` ≥ 65, `NEEDS_ASSISTANCE` < 65, blocker override `BLOCKED`), `src/carbon/services/{mrvSnapshotService,verificationIssuanceService,marketFinanceService,passportService,corporateService,readinessService,portfolioService,rewardProgramService,financingService}.ts`, `src/carbon/adapters/partnerAdapter.ts`.
- **Routes:** pembaruan `src/carbon/server/{carbonRoutes,carbonMrvRoutes,carbonMarketRoutes}.ts` + router baru `src/carbon/server/{carbonPassportRoutes,carbonCorporateRoutes,carbonReadinessRoutes,carbonPortfolioRoutes,carbonRewardRoutes,carbonFinancingRoutes}.ts` (guard per-route; `POST /reward-exchanges` memvalidasi keberadaan `ENDPOINT` dan `TOKEN` selain mode `authorized` sebelum menandai `PENDING`).

### UI React/Tailwind & CI
- `src/carbon/ui/useCarbonApi.ts` (memoized `useMemo`, `AbortSignal`, `idempotencyKey`, error `code`/`payload`).
- `src/carbon/ui/CarbonWorkspace.tsx` (lazy per-tab load dengan `AbortController`, tab ter-gate flag, navigasi mobile `Ringkasan`/`Tugas`/`Paspor`/`Lainnya`).
- `src/carbon/ui/CarbonOverview.tsx` (`timezone`, `asOfDate`, `lastSyncAt`, banner `waitingMappingEvents`, pemisahan `Arus Periode` vs `Saldo Posisi per Tanggal`).
- `src/carbon/ui/CarbonMarket.tsx` (pemisahan reservasi vs impor statement trade, pratinjau bruto, tampilan `TRADE_GROSS_MISMATCH`).
- Komponen baru: `src/carbon/ui/{CarbonTasks,CarbonPassport,CarbonCorporate,CarbonPortfolio,CarbonSponsorRewards,CarbonFinancing}.tsx` (form dropdown & tombol aksi tanpa ketik UUID untuk kontrak korporasi, persetujuan & publikasi portofolio, alur consent/paket/persetujuan/kirim pembiayaan, dan ringkasan agregat non-PII reward sponsor).
- `src/components/OperationPanel.tsx`: input opsional `externalTicketRef` pada penimbangan dan mode batch multi-tiket (`sourceInputs`).
- `.github/workflows/ci.yml`: pin `postgresql-client-16` eksplisit (memperbaiki kegagalan CI `SET transaction_timeout = 0`), cetak versi client/server, tambah langkah `test:carbon:live` dan smoke test SHA-256 backup/restore bukti.

### Pengujian Baru/Diperbarui
- `tests/carbon-domain.ts`, `tests/carbon-api.ts`, `tests/carbon-postgres.ts`, `tests/mobile/carbon-responsive.spec.ts`.
- `playwright.carbon-live.config.ts`, `tests/carbon-live/carbon-live.spec.ts` (`npm run test:carbon:live`).

---

## 2. Matriks Kepatuhan C00–C36

| ID | Cakupan | Status | Bukti / Catatan |
|---|---|---|---|
| C00 | Baseline `8dfb4af`, migrasi `001`–`004` tetap utuh | **lulus lokal** | `git diff main -- 001..004` kosong sebelum merge. |
| C01 | 6 flag v2.0 default OFF, independensi flag & tenant allowlist | **lulus lokal** | `carbon-api.ts` (guard `503`, `isTenantCarbonAllowed`) & `carbon-postgres.ts` (MRV/Market OFF saat Passport/Corporate ON). |
| C02 | Hardening auth scope fasilitas/proyek & per-route guard | **lulus lokal** | `carbonAuth.ts`, `carbonMrvRoutes.ts`, `GET /esg/reports`, `carbon-postgres.ts`. |
| C03 | Outbox anti-PII, lease token & worker `--loop` | **lulus lokal** | `outboxHook.ts`, `carbonWorker.ts`, `run-carbon-worker.ts`, `carbon-postgres.ts`. |
| C04 | Parkir `WAITING_MAPPING` & requeue otomatis saat mapping disetujui | **lulus lokal** | `carbon-postgres.ts` (`attempts = 0` saat parked -> `ACTIVE` -> auto-requeue -> 2x worker = 1 lot). |
| C05 | `link-origin`, konflik revisi lot (`conflict_gram`) & guard alokasi | **lulus lokal** | `carbon-postgres.ts` (`SECONDARY_SOURCE_LOT` `409`, revisi `100->99 kg` `conflict_gram = 1000`, `LOT_REVISION_CONFLICT` `409`). |
| C06 | Kewajiban pemantauan, cakupan `1/10 = 10%`, QA runs, freeze snapshot & return/reopen | **lulus lokal** | `carbon-postgres.ts` (`obligationsDue=10`, `fulfilled=1`, `coverageRatio=0.100000`, `canFreeze=false`, `/return` simpan histori QA, reopen -> `SUPERSEDED`). |
| C07 | Kalkulasi `MRV_CANDIDATE` wajib dari `snapshotId` (tolak `activities` klien `422`) | **lulus lokal** | `carbon-postgres.ts` (`422` saat kirim `activities`, `201` dengan `snapshotId` -> `30.000000000`). |
| C08 | Konversi eksak `100 kg` / `100000 g` -> `0.1 ton` | **lulus lokal** | `carbon-domain.ts` (`BE 0.03`, `PE 5`, `LE 1`, net `-5.97`, candidate `0`). |
| C09 | Pemisahan `VALIDATION` vs `VERIFICATION` + plafon `verified_quantity` | **lulus lokal** | `carbon-postgres.ts` (`VALIDATION`+qty `422`, over-issuance `409`, `VERIFICATION` `201`). |
| C10 | Cek tumpang tindih rentang nomor seri resmi | **lulus lokal** | `carbon-postgres.ts` (range `001–010` vs `010–012` -> `409`; `011–012` -> `200`). |
| C11 | Rekonsiliasi bruto trade (`TRADE_GROSS_MISMATCH`) & adjustments/dispute | **lulus lokal** | `carbon-domain.ts` & `carbon-postgres.ts` (`-100000` -> `422`; valid `600k/50k/550k`). |
| C12 | Partial listing fill (`carbon_listing_fills`) & rilis sisa reserve | **lulus lokal** | `carbon-postgres.ts` (list `3`, fill `1` -> `PARTIALLY_FILLED`, release bebas hanya `2`). |
| C13 | Unik `carbon_distribution_runs` & bagi hasil eksak | **lulus lokal** | `carbon-postgres.ts` (`302500/110000/82500/55000`, run kedua `409`). |
| C14 | Bukti reversal payout (`reversalEvidenceId`) & bridge kas | **lulus lokal** | `carbon-postgres.ts` (`REVERSED` dengan `evId`, `CARBON_REFUND_REVERSAL` `INCOME`). |
| C15 | Validasi magic bytes bukti, karantina & idempotensi migrasi ganda | **lulus lokal** | `carbon-api.ts` (PDF palsu -> `QUARANTINED`, EICAR -> `422`/`403`) & `carbon-postgres.ts` (2x `migrateCarbonStore` = 0 perubahan). |
| C16 | Batch multi-tiket Circular (`sourceInputs[]` via `inputKg` maupun `quantityGram`) | **lulus lokal** | `carbon-postgres.ts` (`600+400=1000 kg` & `300000+200000 g = 500 kg`), `test:p0` PG lulus. |
| C17 | Paspor Digital Sampah (`carbon_passports`, `carbon_passport_events`) | **lulus lokal** | `carbon-postgres.ts` (`POST /passports` -> `201`). |
| C18 | Token QR paspor sanitasi `CUSTOMER`/revokasi & sisa kapasitas tanda terima hasil | **lulus lokal** | `carbon-postgres.ts` (PII stripped, revoke `403`, outcome receipt `320->200` ok, `121` `409`, `120` ok + maker-checker review). |
| C19 | Layanan korporasi B2B, kontrak terpisah hak karbon & atribusi lot | **lulus lokal** | `carbon-postgres.ts` (600 kg @ Rp 250 = `Rp 150.000`, label wajib). |
| C20 | Isolasi laporan pelanggan A vs B, anti double-bill v2, dispute blokir bayar | **lulus lokal** | `carbon-postgres.ts` (akses B `403`, v2 `subtotalRp='0'`, bayar saat dispute `409`). |
| C21 | Skor kesiapan berbobot 100 (ambang 65/85), `NOT_ASSESSABLE`, blocker override 99 | **lulus lokal** | `carbon-domain.ts` (`64.99` `NEEDS_ASSISTANCE`, `65` `NEEDS_IMPROVEMENT`, `99.01`+blocker `BLOCKED`) & `carbon-postgres.ts`. |
| C22 | Anomali deterministik pada `POST /ai/assist` | **lulus lokal** | `carbon-postgres.ts` (`deterministicChecks: true`, array `anomalies`). |
| C23 | Lazy per-tab UI (`useMemo`, `AbortController`), zero runaway polling | **lulus lokal** | `carbon-live.spec.ts` (0 request tambahan selama 3 detik idle). |
| C24 | Navigasi mobile `Ringkasan`/`Tugas`/`Paspor`/`Lainnya` & zero overflow | **lulus lokal** | `test:carbon:mobile` 4/4 & `test:carbon:live` (360/390/768/1440px). |
| C25 | Perbaikan CI backup/restore PostgreSQL 16 client & manifest bukti | **menunggu CI** | Smoke test PG 16.16 lokal lulus; berjalan otomatis di GitHub Actions setelah push ke `main`. |
| C26 | Undangan & persetujuan portofolio (`carbon_portfolio_invites`) | **lulus lokal** | `carbon-postgres.ts` + `consentGuard` bersama. |
| C27 | Publikasi agregat portofolio berizin & revokasi | **lulus lokal** | `carbon-postgres.ts` (revokasi mengeluarkan dari summary). |
| C28 | Simulasi biaya/ton portofolio aman pembagi nol | **lulus lokal** | `carbon-postgres.ts` (0 ton -> `null`). |
| C29 | Program reward sponsor, maker-checker, & anggaran ter-lock | **lulus lokal** | `carbon-postgres.ts` (`maxPoints=1000`, `bonus=10`, sisa `990`). |
| C30 | Idempotensi 20x replay reward sponsor, stok tunggal & double-cancel | **lulus lokal** | `carbon-postgres.ts` (`Promise.all` 20x -> `usedPoints=10`, balapan stok 1 -> 1x `201`, double-cancel ditolak). |
| C31 | Deduplikasi tugas operasional (`carbon_tasks` active unique index) | **lulus lokal** | `carbon-postgres.ts` (run ke-2 -> `tasksCreated=0`). |
| C32 | Kasus & paket pembiayaan hijau berpersetujuan + pencabutan izin | **lulus lokal** | `carbon-postgres.ts` (consent revoke -> `409`). |
| C33 | Adapter mitra DesaDana / AdaModal jujur (`PROVIDER_NOT_CONFIGURED`) | **menunggu pihak eksternal** | Stub teruji lokal mengembalikan `202 PROVIDER_NOT_CONFIGURED`; tidak ada klaim koneksi resmi. |
| C34 | Penukaran poin lintas aplikasi (`carbon_reward_exchanges` / `AdaDekat` / `SOCIET Desa`) | **menunggu pihak eksternal** | Alur lokal & rekonsiliasi teruji (`UNCERTAIN` + `PROVIDER_NOT_CONFIGURED` bila endpoint/token kosong); menunggu kredensial mitra resmi. |
| C35 | Pilot lapangan nyata (fasilitas, kalibrasi, LVV, metodologi resmi) | **menunggu pilot** | Memerlukan data & persetujuan operasional/hukum nyata di luar repo. |
| C36 | Integrasi resmi SRUK & IDXCarbon, produksi & komersialisasi | **menunggu pihak eksternal** | Mode tetap `manual`; menunggu izin, akun resmi, dan dokumentasi API regulator/bursa. |

---

## 3. Hasil Verifikasi Lokal Aktual (VM)

| Perintah | Hasil |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** (0 error) |
| `npm run test` | **PASS** (59/59 + seluruh 9 domain/repo suite) |
| `npm run test:domain` | **PASS** (10/10 suite) |
| `npm run test:p0` (demo) | **PASS** (`authentication and ownership`) |
| `P0_TEST_POSTGRES=true DATABASE_URL=.../societ_test npm run test:p0` | **PASS** (`PostgreSQL tenant isolation and idempotency`) |
| `npm run test:carbon` | **PASS** (T01–T08, T17–T19, P3 guards, v2.0 readiness boundary 64.99/65/100kg/trade-gross) |
| `npm run test:carbon:api` | **PASS** (flag-off 503 termasuk 6 flag v2.0, allowlist, demo-block 403, magic-bytes PDF, T20, CSV) |
| `DATABASE_URL=.../societ_test npm run test:carbon:pg` | **PASS** (T02, T09–T19, T21, C01, C03–C04, C06–C07, C09–C12, C15–C34) |
| `npm run build` (`vite build`) | **PASS** (1716 modules, 1.55s, PWA precache 33 entries) |
| `SOCIET_CHROMIUM_PATH=/usr/bin/google-chrome SOCIET_E2E_DATABASE_URL=.../societ_test npm run test:e2e` | **PASS** (4/4 desktop & mobile Chrome, 20.6s) |
| `SOCIET_CHROMIUM_PATH=/usr/bin/google-chrome npm run test:carbon:mobile` | **PASS** (4/4 pada 360px, 390px, 768px, 1440px, 11.2s) |
| `SOCIET_CHROMIUM_PATH=/usr/bin/google-chrome SOCIET_E2E_DATABASE_URL=.../societ_test npm run test:carbon:live` | **PASS** (1/1 live Carbon v2.0, zero overflow, zero console errors, 0 polling idle 3s, 8.9s) |
| Backup & Restore PG 16.16 + SHA-256 bukti | **PASS** (`Migrations: 14/14`, `SourceLots: 114/114`, `UnitLots: 22/22`, `Audit: 751/751`, SHA-256 parity OK) |
| `git diff main -- src/carbon/db/migrations/00{1,2,3,4}_*.sql` | **PASS** (kosong / immutable) |

---

## 4. Batasan & Persetujuan Eksternal yang Masih Menunggu
1. **CI GitHub Actions (C25):** perbaikan `postgresql-client-16` di `.github/workflows/ci.yml` dijalankan otomatis setelah push ke `main`.
2. **Regulasi, Metodologi & Verifikasi (C35):** verifikasi regulasi (Perpres 110/2025, POJK, Permen LH/BPLH, UU PDP), persetujuan metodologi/baseline oleh otoritas/ahli, serta audit LVV independen.
3. **Konektor Eksternal (C33, C34, C36):** SRUK, IDXCarbon, DesaDana, AdaModal, AdaDekat, dan SOCIET Desa tetap berstatus manual/stub (`PROVIDER_NOT_CONFIGURED`) sampai perjanjian, kredensial, dan spesifikasi API resmi tersedia.
