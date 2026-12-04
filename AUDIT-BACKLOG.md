# Static source audit — 2026-12-04
Base main 1e3df47aa05432eaff2f2d9411d6ef6b12c6a8ac. This is not a live browser/production audit.
## P0
- authMiddleware.ts trusts X-Role, defaults to TPS_MANAGER, ignores Authorization; verify sessions server-side, fail closed, constrain role assignment. AppContext stores plaintext demo passwords, accepts omitted passwords and defaults authenticated; isolate demo from production.
- routes.ts GET households/pickups/finance/audit endpoints lack object-level authorization; repo tenant arguments are unused; require tenant and ownership for every read/write, reject cross-tenant IDs and enforce on DB.
- repository.ts uses Map, schema.sql unused, frontend has zero fetch calls in AppContext; use durable Postgres with migrations, API source of truth, transactional ledgers, backup/restore. Add actual tables for users, routes/stops, reward catalogue/redemptions, inventory, off-takers, cashflow, invoices, residue transfers. Add FK and tenant composite integrity; disallow invalid net/negative balances, unique idempotency per tenant.
- Idempotency Set is volatile, financial void clamps to zero, raw body patches allow invalid fields; use typed server validation, immutable reversals, atomic transactions and authorized fields only.
- AppContext offline banner promises sync but no queue/API; implement IndexedDB outbox, retries, conflict handling and offline status; don't claim sync until done.
## P1
- Pickup schedule: organic daily, recyclable weekly (business requirements); SLA thresholds must depend on pickup type, scheduled deadline, timezone. SLA map needs status + text, multiple requests per household, actual GPS evidence, failed/retry flow and B3 separate safe handling.
- App.tsx string state routing, no URL/deep link/browser history and authorization effect after render; add router + guards and lazy modules. MainLayout logout doesn't gate content.
- AppContext 1967 lines, single provider and 18+ state slices with entire state persisted on change; split domains, selectors, query cache and mutation hooks; remove duplicate business logic from client.
- FinanceView, WasteBankView, CommandCenterView, TpsOperationsView wide tables (600–760px), horizontal filter tabs; mobile cards/filters, keyboard and screen-reader labels, modal focus trapping, 44px targets, safe-area.
- Route seed and API need multi-route dispatch, route/stop persistence, shift handoff, capacity and real evidence. Random coordinates for new users must be replaced by confirmed pin.
- Invoice periods and IDs hard-coded November 2026; unique household+period, preserve paid invoice amounts, collection reconciliation. Actual paid ledger vs cashflow and bank liabilities require reconciliation.
- Metrics use constants 1240/1037/2100, heuristic percentages and stock vs inflows; use time-bounded mass-balance and consistent formulas. Avoid double count of stock and throughput.
- Tests use custom assertions, no browser/API contract/accessibility/E2E suite, no CI workflows in main tree. Add CI for locked install/typecheck/build/unit/API/integration/Playwright mobile+desktop and auth negative tests.
## P2
- PWA tile caching only; review OSM tile policy and replace with permitted tile provider, offline map fallback.
- Add price history and approval, stock movements, batch traceability, scale/QR evidence, notifications, reward stock atomic decrement, maintenance schedule, PPE checklists, complaint SLAs, role-specific dashboard, exports with correct period and privacy.
- Replace demo-only images/phone/identity fixtures with clearly synthetic data before public demos; separate demo dataset and environment; accessibility, loading/empty/error states and CSV export testing.
## Acceptance
No production readiness claim until durable data, secure authorization, financial/mass reconciliation, real browser and API tests pass. New fixture enrichment is for demo only, not a migration or synchronization implementation.

## P0 progress — 2026-12-04
Implementation history and limitations: P0-IMPLEMENTATION.md. FIFO/source-allocation pure tests passed locally against matching Git blob hashes. Operational database now has V4 source relations, but is still hybrid JSONB and relational. Cash vs credit sales and full settlement added. Still open: actual PostgreSQL migration/HTTP integration/browser tests, dependency lockfile, CI runner allocation, complete legacy UI migration, backup/restore and historical opening balance reconciliation. Do not treat source changes as verified production readiness.

## Consolidated acceptance register
| Gate | Status |
|---|---|
| Secure session and object scope | Implemented, integration test pending |
| Relational constraints and source traceability | Hybrid implemented, fully typed normalization pending |
| UI/API workspace | Implemented operational summary and record browser; full legacy view parity pending |
| Offline pickup dependency queue | Implemented; closed-app operation and browser E2E pending |
| Database backup/restore | Scripts and CI checks added, actual restore unverified |
| Historical balance/mass reconciliation | Findings only; reviewed opening entries still required |
| Browser smoke | Playwright config and scenarios added, unexecuted |
| Dependency lock and CI | Blocked by registry/runner; frozen install not verified |
| Advanced P1/P2 features | Remaining: evidence collection, route optimization/shift capacity, notifications, maintenance/PPE, price approval, scheduler, complete accessibility audit and module split |
Production gate: all applicable tests, migration restore rehearsal, and user acceptance must pass before merge/deploy. Do not mark the backlog complete on source changes alone.

## Further consolidated implementation
Implemented route ordering/schedule, price approval, vehicle maintenance, safety/PPE and their UI/API/DB wiring. Remaining gaps include actual runner validation, frozen lockfile, full relational migration and legacy UI parity, verified GPS/photo evidence, exact road routing/weight-based capacity planning, automated recurring schedule and notification delivery, opening balance reconciliation, full end-to-end/a11y test matrix. This is a single combined delivery branch, not a production-ready claim.

GPS/photo evidence implemented with size caps, permission checks and explicit opt-in; not independently verified GPS. Evidence retention and browser permission testing remain open.

In-app attention center and bank withdrawal cash linkage added. Push notifications, actual scheduled job execution and historical ledger review still outstanding. Evidence retry uses stable timestamp; independent location verification and retention policy remain open.

Routine endpoint, external scheduler script and per-weighing mass balance implemented. Deployed scheduler and provider-backed push delivery, independently verified GPS and evidence retention, full database normalization, legacy UI parity, production backup/restore and full CI/browser validation remain open.

V5 canonicalizes allocation relations, strengthens current-scope replay/session checks and fleet integrity, and adds a keyboard-accessible map list. Remaining entities still use hybrid payload storage. Full migrations, rollback rehearsal, CI, dependency resolution, and UI parity remain open.

Split CI into independent dependency-free domain/repository suite and full integration workflow; added public material field projection, derived collector statistics and pickup edit UI. This reduces verification dependencies but does not resolve unavailable GitHub runner logs or replace full runtime validation.

Reward replenishment/refund ledger, manual cash reversal and dual-actor reviewed household opening balance workflow implemented. Existing historic reward stock without opening records, negative differences, historical material FIFO and missing cash entries still require investigation. Full API and database validation remain outstanding. Per operator instruction, no GitHub Actions status lookup is performed while billing is limited.

Optional weight-based route capacity check, measured-overload audit, explicit intake source and more operational master-data edit forms implemented. Full road routing and real on-road weight tracking remain separate work. External push delivery and historic material/cash/reward opening reconciliation remain open.

## 2026-12-05 — historical reward stock and ledger findings
V6 adds a separate dual-actor review for unrecorded opening reward stock, including zero opening stock. The review reconciles the exact nonnegative difference without changing the catalogue or fabricating a historical movement. Manager/treasurer workspace now displays recorded ledger summary and actionable findings; bank operators see reward-only candidates. Wrong-direction or duplicate generated cash and missing sale allocations are explicitly flagged. Historical material lots and missing cash references still require evidence and investigation. Local Node domain/repository suites passed 9/9; full PostgreSQL, typecheck/build, browser and production validation remain pending. No GitHub Actions lookup.

## 2026-12-05 — V7 consolidated implementation
Historical FIFO and missing generated cash rows now have two-actor evidence review and revalidation. FIFO only reconstructs original documented lots at the original COGS and matching stock; inconsistent or undocumented opening lots need investigation. Typed canonical entity columns and ordered child relations cover operational collections, with legacy JSON retained solely as checked compatibility mirror. All operational modules use grouped/searchable forms and compact records; foreground GPS and configured OSRM road optimization are available. Web Push opt-in, VAPID, durable retry/deduplication and scheduled worker implemented (provider credentials/schedule not deployed). No actual historical approvals or real GPS/provider delivery are claimed. Production backup and restore, full removal of compatibility mirror, independent field/device validation and broader accessibility/role walkthroughs remain release gates.
