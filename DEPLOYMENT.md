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
