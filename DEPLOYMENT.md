# Deployment & Operational Readiness

## 1. PWA & Mobile Optimization
- Service Worker registration for offline asset caching.
- Offline sync queue for Collector pickups during zero-cellular coverage in gang/perkampungan.
- Local storage state hydration with idempotency token verification.

## 2. Environment & Hosting
- Standard Vite React on Node 22+ with zero external server bottleneck.
- Standalone execution or Cloud Run container deployment with port 3000.
- Database ready for PostgreSQL / Firestore with tenant isolation (`tenant_id`).
