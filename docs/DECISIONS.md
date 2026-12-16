# Bitrade V2 — Decision Log

## D-001: Clean-room implementation
Build all V2 source code from scratch. No copying, importing, forking, or cherry-picking from Bitrade V1 or any other repository.

## D-002: Independent Cloudflare resources
V2 receives its own Pages project, Worker, D1 database, bindings, and secrets.

## D-003: Paper trading first
Initial automated execution is paper-only until signal logic, accounting, lifecycle, and reliability are validated.

## D-004: Backend as source of truth
Balances, positions, orders, fills, and journal records are calculated and persisted server-side.

## D-005: Fail closed on unsafe data
Missing, stale, or inconsistent market data must prevent new automated entries rather than silently using unreliable values.
