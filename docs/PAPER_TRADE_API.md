# BITRADE Paper Trade API

Base URL: `https://bitrade-v2-market-data-production.up.railway.app`

All timestamps use ISO-8601. The five isolated market keys are:

| Market key | Binance symbol | Engine ID |
| --- | --- | --- |
| ETH | ETHUSDT | bitrade-auto-paper-eth |
| SOL | SOLUSDT | bitrade-auto-paper-sol |
| HYPE | HYPEUSDT | bitrade-auto-paper-hype |
| BNB | BNBUSDT | bitrade-auto-paper-bnb |
| XAU | PAXGUSDT | bitrade-auto-paper-xau |

## Read history (website)

`GET /api/v1/paper-trades?market=ETH&status=ALL&limit=500`

Supported market filters: `ALL`, `ETH`, `SOL`, `HYPE`, `BNB`, `XAU`.

Supported status filters: `ALL`, `OPEN`, `PARTIALLY_CLOSED`, `CLOSED`, `CANCELLED`.

The response returns trades for that market, its engine heartbeat, and separate summary statistics.

## Upsert a trade (paper engine)

`POST /api/v1/paper-trades`

Headers:
- `Content-Type: application/json`
- `Authorization: Bearer <BOT_INGEST_TOKEN>`

The same `trade_id` must be reused for every update to the same position (open, mark/PnL updates, partial close, and final close). This makes the record idempotent and prevents duplicated trade history.

Example opening event:

```json
{
  "trade_id": "eth-paper-20261217-0001",
  "engine_id": "bitrade-auto-paper-eth",
  "market_key": "ETH",
  "symbol": "ETHUSDT",
  "side": "LONG",
  "status": "OPEN",
  "entry_price": 3200.5,
  "quantity": 0.125,
  "leverage": 3,
  "margin_usdt": 133.35,
  "notional_usdt": 400.06,
  "take_profit_price": 3264.5,
  "stop_loss_price": 3175.0,
  "strategy": "Auto Paper ETH",
  "rule_number": 1,
  "opened_at": "2026-12-17T01:00:00.000Z"
}
```

To close it, send the same trade ID with `status: "CLOSED"`, plus `exit_price`, `realized_pnl_usdt`, `realized_pnl_percent`, `closed_at`, and `exit_reason`. Negative PnL values are valid. Trade upserts return HTTP 201.

## Engine heartbeat

`POST /api/v1/paper-trades/heartbeat`

Use the same authorization header. Body example:

```json
{
  "engine_id": "bitrade-auto-paper-eth",
  "market_key": "ETH",
  "status": "ACTIVE",
  "last_scan_at": "2026-12-17T01:05:00.000Z",
  "message": "Scanning ETHUSDT"
}
```

Allowed engine states: `ACTIVE`, `INACTIVE`, `ERROR`. The Portfolio page treats heartbeat data as current for 90 seconds.

## Separation and safety

- Each market key has its own engine identity and history filter.
- The API stores paper records only; it does not submit orders to an exchange.
- No Telegram integration is used.
- The Portfolio page is read-only and refreshes from PostgreSQL every 10 seconds.
- Do not use a new trade ID when updating or closing an existing position.
