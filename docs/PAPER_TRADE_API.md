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
  "leverage": 10,
  "margin_usdt": 500,
  "notional_usdt": 5000,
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


## Confirmed-1 reversal paper engine

The separate Railway service `bitrade-v2-paper-engine` reads the same Bot notification archive shown on the website. It does not change the signal-generation bot.

Each market has an isolated starting account of **500 USDT**, uses **10× leverage**, and opens at most one position per market. The full available account cash is used as isolated margin for each entry. The five markets never share balances.

Only a fresh notification containing the matching direction and the exact status text `LONG TERKONFIRMASI 1` or `SHORT TERKONFIRMASI 1` is eligible. A notification received before the engine's first initialization is not replayed. Duplicate notifications are ignored by their database ID. A notification with the opposite confirmed-1 direction closes the current position at the reversal signal price and then opens the new direction. Another signal in the same direction does not add to the position.

The trade's TP and SL reference levels are recorded using the following convention at 10×:
- TP reference: +100% of the position margin (a 10% favorable price movement before fees).
- SL reference: -50% of the position margin (a 5% adverse price movement before fees).

**Important:** TP/SL are reference levels only in this setup. They do not close a position automatically, because the explicit exit rule is to close only when the opposite confirmed-1 signal appears. The model currently uses gross PnL without trading fees, funding or slippage. This is simulation only and never sends orders to Binance or any other exchange.

### Engine endpoints

All endpoints below require the existing `Authorization: Bearer <BOT_INGEST_TOKEN>` header:
- `POST /api/v1/paper-trades/initialize` — creates the five market accounts on first run with 500 USDT and 10×; on restart it preserves stored cash and processed-notification cursors.
- `POST /api/v1/paper-trades/process-signal` — idempotently applies an eligible signal, closes/reverses an open position, and records trade history in a database transaction.
- `POST /api/v1/paper-trades/mark` — updates mark price and unrealized PnL for the given market.
