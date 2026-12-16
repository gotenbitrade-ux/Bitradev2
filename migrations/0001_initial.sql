-- Bitrade V2 schema. Authored specifically for this clean-room project.
-- Decimal financial values are represented as strings to avoid JS float rounding.

CREATE TABLE IF NOT EXISTS market_snapshots (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  source TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  price TEXT,
  open_interest TEXT,
  funding_rate TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_market_snapshots_symbol_time ON market_snapshots(symbol, observed_at);

CREATE TABLE IF NOT EXISTS strategy_decisions (
  id TEXT PRIMARY KEY,
  strategy_key TEXT NOT NULL,
  symbol TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('LONG','SHORT','HOLD','NO_TRADE')),
  rationale TEXT NOT NULL,
  inputs_json TEXT NOT NULL,
  risk_check_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_strategy_decisions_time ON strategy_decisions(created_at);

CREATE TABLE IF NOT EXISTS paper_orders (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('LONG','SHORT')),
  order_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING','OPEN','PARTIALLY_FILLED','FILLED','CANCELLED','REJECTED')),
  quantity TEXT NOT NULL,
  requested_price TEXT,
  average_fill_price TEXT,
  strategy_decision_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (strategy_decision_id) REFERENCES strategy_decisions(id)
);

CREATE TABLE IF NOT EXISTS paper_fills (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  quantity TEXT NOT NULL,
  price TEXT NOT NULL,
  fee TEXT NOT NULL DEFAULT '0',
  filled_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (order_id) REFERENCES paper_orders(id)
);
CREATE INDEX IF NOT EXISTS idx_paper_fills_order ON paper_fills(order_id);

CREATE TABLE IF NOT EXISTS paper_positions (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('LONG','SHORT')),
  quantity TEXT NOT NULL,
  average_entry_price TEXT NOT NULL,
  realized_pnl TEXT NOT NULL DEFAULT '0',
  status TEXT NOT NULL CHECK (status IN ('OPEN','CLOSED')),
  opened_at TEXT NOT NULL DEFAULT (datetime('now')),
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_paper_positions_status ON paper_positions(status);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  entry_type TEXT NOT NULL,
  asset TEXT NOT NULL,
  amount TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ledger_reference ON ledger_entries(reference_type, reference_id);

CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  trade_id TEXT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_journal_time ON journal_entries(created_at);
