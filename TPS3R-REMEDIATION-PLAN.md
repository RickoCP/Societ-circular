# TPS 3R Management System — Remediation Plan

Berdasarkan temuan Full System Audit, berikut rencana aksi perbaikan bertahap (P0 ➔ P1 ➔ P2 ➔ P3) untuk membawa sistem ke status **Production-Ready & Fully Compliant**.

---

## 🏃 Sprint 1: Critical Fix (P0) — Backend, Database Repository & Tenant Isolation

### Task 1.1: Express Server API Gateway with Vite Middleware
- **Module**: Backend Infrastructure & Routing
- **Problem**: Aplikasi masih berjalan hanya di client-side SPA tanpa backend REST API nyata.
- **Expected Result**: Express.js server (`server.ts`) aktif di port 3000, melayani API endpoints `/api/*` sekaligus menyajikan frontend React melalui Vite middlewares.
- **Dependency**: `express`, `tsx`, `vite`
- **Files Likely Affected**: `/server.ts`, `/package.json`
- **Acceptance Criteria**:
  - GIVEN server dijalankan via `npm run dev` atau `node server.ts`
  - WHEN client memanggil `GET /api/health`
  - THEN server mengembalikan `status: "ok"`, `timestamp`, dan `version: "2.4.0"`
  - AND request frontend ke `/` menyajikan antarmuka Vite React tanpa CORS issue.
- **Required Tests**: `tests/api-health.test.ts`

### Task 1.2: Relational Database Schema & Data Repository
- **Module**: Storage & Multi-Tenancy
- **Problem**: Tidak ada skema SQL migrasi dan repository data server-side dengan isolasi tenant.
- **Expected Result**: File migrasi SQL (`src/db/schema.sql`) dan Data Repository module (`src/db/repository.ts`) dengan query tenant-scoped (`tenant_id`).
- **Dependency**: None
- **Files Likely Affected**: `/src/db/schema.sql`, `/src/db/repository.ts`
- **Acceptance Criteria**:
  - GIVEN database diinisialisasi
  - WHEN repository menjalankan operasi CRUD untuk household atau pickup
  - THEN semua query mewajibkan `tenant_id`
  - AND tidak terjadi kebocoran data antar-tenant.
- **Required Tests**: `tests/tenant-isolation.test.ts`

### Task 1.3: Server-side RBAC & Session Security
- **Module**: Authentication & Authorization
- **Problem**: Validasi hak akses hanya berada di frontend React.
- **Expected Result**: Middleware `authenticateToken` dan `authorizeRoles(allowedRoles)` memblokir akses endpoint tanpa izin di level API.
- **Dependency**: Express Router
- **Files Likely Affected**: `/server.ts`, `/src/server/authMiddleware.ts`
- **Acceptance Criteria**:
  - GIVEN user dengan role `CITIZEN`
  - WHEN memanggil endpoint operator `POST /api/tps/weighing`
  - THEN server mengembalikan `403 Forbidden` dengan pesan error terstruktur.
- **Required Tests**: `tests/rbac-security.test.ts`

---

## 🏃 Sprint 2: Core Completion (P1) — REST API Endpoints & State Integration

### Task 2.1: Pickup & SLA API Endpoints
- **Module**: Pickup Engine
- **Endpoints**: `POST /api/pickups`, `POST /api/pickups/:id/verify`, `POST /api/pickups/:id/fail`, `POST /api/pickups/:id/reassign`
- **Acceptance Criteria**:
  - GIVEN household yang terdaftar
  - WHEN submit `POST /api/pickups` dengan jenis `ORGANIC`
  - THEN record tersimpan di database dengan status `REPORTED` dan SLA deadline 24 jam.
- **Required Tests**: `tests/pickup-lifecycle.test.ts`

### Task 2.2: Bank Sampah & Wallet Ledger API Endpoints
- **Module**: Waste Bank & Finance
- **Endpoints**: `POST /api/waste-bank/transactions`, `POST /api/waste-bank/withdraw`, `POST /api/offtakers/sales`
- **Acceptance Criteria**:
  - GIVEN nasabah dengan saldo Rp 100.000
  - WHEN melakukan transaksi setor 5kg PET Bening
  - THEN saldo bertambah secara matematis dan stok gudang ter-update tanpa duplikasi.
- **Required Tests**: `tests/waste-bank.test.ts`

---

## 🏃 Sprint 3: Operational Completion (P2) — Automated SLA Daemon & Complaints

### Task 3.1: Automated SLA Escalation Cron Daemon
- **Module**: SLA & Escalation
- **Problem**: Eskalasi tiket baru berjalan ketika pengguna membuka browser.
- **Expected Result**: Background tick function yang secara berkala memeriksa request berumur >24h, >48h, dan >72h serta membuat tiket eskalasi `WASTE-YYYYMMDD-XXXX`.
- **Files Likely Affected**: `/src/server/slaDaemon.ts`, `/server.ts`
- **Required Tests**: `tests/sla-escalation.test.ts`

---

## 🏃 Sprint 4: Quality, Testing Suite & Verification (P3)

### Task 4.1: Automated Test Runner Suite
- **Module**: Quality Assurance & Regression Testing
- **Problem**: Belum ada skrip runner otomatis untuk menjalankan unit test dan E2E logic test.
- **Expected Result**: File test runner terpadu `tests/runTests.ts` yang dapat dijalankan melalui `npm run test` atau `tsx tests/runTests.ts` dengan laporan PASS/FAIL detail.
- **Required Tests**: Full suite execution (Unit, Integration, Negative Tests, E2E Scenarios A-D).
