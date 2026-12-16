# Bitrade V2 — Build Plan

## Phase 0 — Foundation
- [x] Verify GitHub identity and target repository.
- [x] Establish clean-room boundary and architecture.
- [x] Create independent web and Worker workspaces.
- [x] Add initial V2 D1 schema.
- [ ] Install dependencies and run build/type checks.

## Phase 1 — Market data
- [ ] Define provider interfaces and normalized market contracts.
- [ ] Implement free/public data adapters where practical.
- [ ] Normalize price, open interest, funding, symbols, and timestamps.
- [ ] Add stale-data checks, retries, rate-limit handling, and source health.

## Phase 2 — Trading domain
- [ ] Define strategy decision contracts.
- [ ] Implement server-side risk checks.
- [ ] Implement paper orders, fills, positions, and idempotency.
- [ ] Persist decisions and an auditable trade journal.

## Phase 3 — Portfolio and journal
- [ ] Derive balances and equity from ledger entries.
- [ ] Build open positions and closed-trade history.
- [ ] Add PnL, drawdown, win-rate, and performance analytics.
- [ ] Reconcile every displayed portfolio figure to persisted records.

## Phase 4 — Website
- [ ] Build Dashboard and Market Status.
- [ ] Build Signals and strategy analysis.
- [ ] Build Auto Trade activity and controls.
- [ ] Build Portfolio and Journal pages.
- [ ] Add clear API and Worker connectivity states.

## Phase 5 — Verification and deployment
- [ ] Unit-test calculations and strategy rules.
- [ ] Integration-test API, D1, and paper execution.
- [ ] Test refreshes, network changes, retries, and duplicate requests.
- [ ] Provision independent V2 Cloudflare resources.
- [ ] Deploy and verify Pages ↔ Worker ↔ D1.

## Live-trading gate
Live execution is out of scope for the initial build. It requires separate design, explicit approval, independent credentials, server-side limits, and a deliberate activation process.
