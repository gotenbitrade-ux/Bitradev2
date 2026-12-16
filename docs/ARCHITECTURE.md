# Bitrade V2 — Architecture

## Clean-room boundary
Bitrade V2 is an independent implementation. No source code, configuration, database schema, Worker, deployment binding, or repository history is imported from Bitrade V1 or any other repository. Product requirements may be carried forward as written specifications; implementation is authored anew.

## Components
- apps/web: React + TypeScript + Vite, intended for Cloudflare Pages.
- apps/worker: independent Cloudflare Worker API and paper-trading backend.
- migrations: V2-only Cloudflare D1 schema.

## Initial domains
1. Market data and market status.
2. Strategy evaluation and explainable signals.
3. Auto Trade Engine in paper mode.
4. Orders, fills, positions, and ledger.
5. Portfolio accounting.
6. Trade journal and performance analytics.
7. Service health and data-source status.

## Data flow
Market sources → V2 Worker adapters → normalized market snapshots → strategy evaluation → server-side risk checks → paper execution → D1 ledger → V2 API → web UI.

The backend is the source of truth for orders, fills, balances, positions, and PnL.

## Safety
- Paper trading is the only enabled execution mode in the initial release.
- Live trading is disabled and is not exposed as an ordinary UI toggle.
- Exchange credentials must never be shipped to the browser or committed to Git.
- Stale, missing, or inconsistent market data must fail closed.
- Order submission must be idempotent.
- Every automated decision must record inputs, rationale, and risk checks.

## Deployment isolation
V2 requires its own Cloudflare Pages project, Worker, D1 database, bindings, and secrets. No V1 resource identifiers or credentials may be reused.
