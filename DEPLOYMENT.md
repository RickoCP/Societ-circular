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

## V7 operational rollout
Use npm ci with committed package-lock.json, npm run lint, npm run test, npm run build, npm start. Node 22.16+ (local validation used Node 24). The former bun lock is not the canonical dependency manifest for this branch.
Back up the database before migration. V7 uses canonical typed columns and ordered child relations; legacy JSON payload is retained as a compatibility mirror checked on reads against typed fields. A pre-V7 backup is required for downgrade. No real data is changed automatically by historical reviews.
Set SOCIET_OSRM_URL only to an approved, trusted OSRM-compatible provider (route coordinates are transmitted on explicit optimize action). Configure/confirm vehicle origin coordinates. GPS is foreground, consent-based, client reported, not independently verified.
For Web Push use HTTPS, generate VAPID keys locally with npx web-push generate-vapid-keys and store private key in secrets. Set SOCIET_VAPID_SUBJECT to the responsible operator contact. Schedule npm run push:run at a controlled interval (e.g. 5–15 minutes) with the same database and operational flags. Provider acceptance is not proof of device receipt; a worker crash after acceptance may cause a bounded duplicate. Do not send sensitive details in notifications.
