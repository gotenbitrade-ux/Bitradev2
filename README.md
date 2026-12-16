# Bitrade V2

A clean-room rebuild of Bitrade, implemented from scratch in this repository.

## Absolute project boundary

- Do not copy, import, fork, cherry-pick, or reuse source code from Bitrade V1 or any other repository.
- Do not connect V2 to V1 Workers, databases, API credentials, or deployment resources.
- All application code, schemas, API contracts, and trading logic are authored specifically for V2.
- Keep secrets out of Git. Use Cloudflare secrets and environment bindings.
- Paper trading is the initial execution mode. Live execution remains disabled unless separately designed and explicitly approved.

## Architecture

- apps/web: React + TypeScript + Vite web application, intended for Cloudflare Pages.
- apps/worker: independent Cloudflare Worker API and paper-trading backend.
- packages/shared: V2-only shared types and contracts.
- migrations: V2-only Cloudflare D1 schema.
- docs: architecture, decisions, and implementation plan.

## Local development

Requirements: Node.js 20+ and npm.

Run npm install, then npm run dev to start the web application.
Run npm run dev:worker separately to start the Worker with Wrangler.

## Safety

The browser is never the source of truth for balances, orders, positions, or PnL. The Worker validates and persists trading state. Stale or incomplete market data must fail closed. Live trading is not part of the initial release.
