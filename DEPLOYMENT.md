# Deployment & Operational Readiness

## 1. PWA & Mobile Optimization
- Service Worker registration for offline asset caching.
- Offline sync queue for Collector pickups during zero-cellular coverage in gang/perkampungan.
- Local storage state hydration with idempotency token verification.

## 2. Environment & Hosting
- Standard Vite React on Node 22+ with zero external server bottleneck.
- Standalone execution or Cloud Run container deployment with port 3000.
- Database ready for PostgreSQL / Firestore with tenant isolation (`tenant_id`).

### External routine scheduler (operational only)
Run `bun run routine:run` from a dedicated daily scheduler using a tenant manager account and HTTPS endpoint. Set SOCIET_BASE_URL, SOCIET_ROUTINE_EMAIL, SOCIET_ROUTINE_PASSWORD from secret storage, and SOCIET_RECYCLABLE_WEEKDAY (1 Monday through 7 Sunday). Run daily in Asia/Jakarta. The endpoint issues current-month invoices idempotently and schedules existing reported/failed pickups for organic daily, recyclable on the chosen weekday, and overdue recyclable/residue; no synthetic reports are created and B3 is excluded. It does not assign a driver or dispatch vehicles. This repository does not activate a scheduler in a deployed environment. Same-day script retry reuses the same idempotency key; use the authorized UI for additional same-day runs after new reports arrive.

### Verification without package installation
With Node.js 22.16.0 or newer (22.x), run `node scripts/verify-domain.mjs` from the repository root. This executes TypeScript domain and in-memory repository suites without Bun, npm install, PostgreSQL, or browsers. It does not replace full typechecking, database/API integration, or Playwright. CI now separates the domain job from the integration job so a database service startup problem does not block the former. If all jobs fail without steps/logs, inspect the GitHub repository Actions checks and account/billing/runner configuration; no specific cause has been verified.
