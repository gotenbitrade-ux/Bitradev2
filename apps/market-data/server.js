import http from "node:http";
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import pg from "pg";
import WebSocket from "ws";

const { Pool } = pg;
const PORT = Number(process.env.PORT || 8080);
const DATABASE_URL = process.env.DATABASE_URL;
const pool = DATABASE_URL ? new Pool({ connectionString: DATABASE_URL, ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false }, max: 8 }) : null;
const state = { startedAt: new Date().toISOString(), lastSpotMessageAt: null, lastSnapshotAt: null, lastErrors: {}, spotPrice: null, candles: new Map(), futures: {}, marketStreamStatus: "connecting" };
const allowedIntervals = new Set(["1m","3m","5m","15m","30m","1h","2h","4h","6h","8h","12h","1d"]);
const marketIntervals = ["1m", "5m", "15m", "1h", "4h", "1d"];
const marketAssets = [
  { key: "ETH", symbol: "ETHUSDT", name: "Ethereum", displayPair: "ETH/USDT" },
  { key: "SOL", symbol: "SOLUSDT", name: "Solana", displayPair: "SOL/USDT" },
  { key: "HYPE", symbol: "HYPEUSDT", name: "Hyperliquid", displayPair: "HYPE/USDT" },
  { key: "BNB", symbol: "BNBUSDT", name: "BNB", displayPair: "BNB/USDT" },
  { key: "XAU", symbol: "PAXGUSDT", name: "Gold (PAX Gold)", displayPair: "XAU · PAXG/USDT" }
];
const marketBySymbol = new Map(marketAssets.flatMap(asset => [[asset.symbol, asset], [asset.key, asset]]));
const marketLive = new Map(marketAssets.map(asset => [asset.symbol, {
  quote: null, lastMessageAt: null, lastSavedAt: 0, candles: new Map()
}]));
const binance = async (url) => { const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`Binance HTTP ${r.status}`); return r.json(); };

async function initDb() {
  if (!pool) throw new Error("DATABASE_URL is not configured");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS market_candles (
      symbol TEXT NOT NULL, interval TEXT NOT NULL, open_time BIGINT NOT NULL,
      open NUMERIC NOT NULL, high NUMERIC NOT NULL, low NUMERIC NOT NULL, close NUMERIC NOT NULL,
      volume NUMERIC NOT NULL, close_time BIGINT NOT NULL, quote_volume NUMERIC,
      trades BIGINT, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(symbol, interval, open_time)
    );
    CREATE TABLE IF NOT EXISTS market_quotes (
      symbol TEXT PRIMARY KEY,
      last_price NUMERIC NOT NULL,
      price_change_percent NUMERIC,
      high_price NUMERIC,
      low_price NUMERIC,
      volume NUMERIC,
      quote_volume NUMERIC,
      trade_count BIGINT,
      observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      source TEXT NOT NULL DEFAULT 'Binance'
    );
    CREATE INDEX IF NOT EXISTS market_quotes_observed_at_idx ON market_quotes(observed_at DESC);
    CREATE TABLE IF NOT EXISTS market_quotes (
      symbol TEXT PRIMARY KEY,
      last_price NUMERIC NOT NULL,
      price_change_percent NUMERIC,
      high_price NUMERIC,
      low_price NUMERIC,
      volume NUMERIC,
      quote_volume NUMERIC,
      trade_count BIGINT,
      observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      source TEXT NOT NULL DEFAULT 'Binance'
    );
    CREATE INDEX IF NOT EXISTS market_quotes_observed_at_idx ON market_quotes(observed_at DESC);
    CREATE TABLE IF NOT EXISTS market_snapshots (
      id BIGSERIAL PRIMARY KEY, symbol TEXT NOT NULL DEFAULT 'BTCUSDT',
      captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), spot_price NUMERIC,
      price_change_percent NUMERIC, spot_volume NUMERIC, quote_volume NUMERIC,
      open_interest NUMERIC, open_interest_value NUMERIC, funding_rate NUMERIC,
      mark_price NUMERIC, long_short_ratio NUMERIC, long_account NUMERIC, short_account NUMERIC,
      source TEXT NOT NULL DEFAULT 'Binance'
    );
    CREATE INDEX IF NOT EXISTS market_snapshots_captured_at_idx ON market_snapshots(captured_at DESC);
    CREATE TABLE IF NOT EXISTS market_oi_history (
      timestamp BIGINT PRIMARY KEY,
      open_interest NUMERIC NOT NULL,
      open_interest_value NUMERIC,
      source TEXT NOT NULL DEFAULT 'Binance',
      recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS market_oi_history_timestamp_idx ON market_oi_history(timestamp DESC);
    CREATE TABLE IF NOT EXISTS bot_notifications (
      id BIGSERIAL PRIMARY KEY,
      source_event_id TEXT UNIQUE,
      source TEXT NOT NULL DEFAULT 'V1',
      event_type TEXT NOT NULL DEFAULT 'INFO',
      side TEXT,
      symbol TEXT NOT NULL DEFAULT 'BTCUSDT',
      price NUMERIC,
      rule_number SMALLINT,
      market_regime TEXT,
      signal_status TEXT,
      message TEXT NOT NULL,
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS bot_notifications_received_at_idx ON bot_notifications(received_at DESC);
    CREATE INDEX IF NOT EXISTS bot_notifications_event_type_idx ON bot_notifications(event_type, received_at DESC);
    CREATE TABLE IF NOT EXISTS paper_trades (
      id BIGSERIAL PRIMARY KEY,
      trade_id TEXT NOT NULL UNIQUE,
      engine_id TEXT NOT NULL,
      market_key TEXT NOT NULL CHECK (market_key IN ('ETH','SOL','HYPE','BNB','XAU')),
      symbol TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('LONG','SHORT')),
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PARTIALLY_CLOSED','CLOSED','CANCELLED')),
      entry_price NUMERIC NOT NULL, exit_price NUMERIC, quantity NUMERIC, leverage NUMERIC,
      margin_usdt NUMERIC, notional_usdt NUMERIC, take_profit_price NUMERIC, stop_loss_price NUMERIC,
      last_mark_price NUMERIC, realized_pnl_usdt NUMERIC, realized_pnl_percent NUMERIC,
      unrealized_pnl_usdt NUMERIC, fees_usdt NUMERIC, strategy TEXT, rule_number SMALLINT,
      entry_reason TEXT, exit_reason TEXT, opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      closed_at TIMESTAMPTZ, payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS paper_trades_market_opened_idx ON paper_trades(market_key, opened_at DESC);
    CREATE INDEX IF NOT EXISTS paper_trades_market_status_idx ON paper_trades(market_key, status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS paper_trades_engine_idx ON paper_trades(engine_id, updated_at DESC);
    CREATE TABLE IF NOT EXISTS paper_trade_engines (
      engine_id TEXT PRIMARY KEY,
      market_key TEXT NOT NULL UNIQUE CHECK (market_key IN ('ETH','SOL','HYPE','BNB','XAU')),
      symbol TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'INACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','ERROR')),
      last_heartbeat_at TIMESTAMPTZ, last_scan_at TIMESTAMPTZ, message TEXT,
      starting_balance_usdt NUMERIC NOT NULL DEFAULT 500,
      cash_balance_usdt NUMERIC NOT NULL DEFAULT 500,
      leverage NUMERIC NOT NULL DEFAULT 10,
      last_processed_notification_id BIGINT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE paper_trade_engines ADD COLUMN IF NOT EXISTS starting_balance_usdt NUMERIC NOT NULL DEFAULT 500;
    ALTER TABLE paper_trade_engines ADD COLUMN IF NOT EXISTS cash_balance_usdt NUMERIC NOT NULL DEFAULT 500;
    ALTER TABLE paper_trade_engines ADD COLUMN IF NOT EXISTS leverage NUMERIC NOT NULL DEFAULT 10;
    ALTER TABLE paper_trade_engines ADD COLUMN IF NOT EXISTS last_processed_notification_id BIGINT NOT NULL DEFAULT 0;
    CREATE TABLE IF NOT EXISTS telegram_config (
      id SMALLINT PRIMARY KEY CHECK (id = 1),
      bot_token_ciphertext TEXT NOT NULL,
      bot_token_iv TEXT NOT NULL,
      bot_token_auth_tag TEXT NOT NULL,
      chat_id TEXT NOT NULL,
      bot_username TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
async function saveCandle(symbol, interval, k) {
  const values = [symbol, interval, String(k.t), k.o, k.h, k.l, k.c, k.v, String(k.T), k.q ?? null, k.n ?? null];
  await pool.query(`INSERT INTO market_candles(symbol,interval,open_time,open,high,low,close,volume,close_time,quote_volume,trades)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT(symbol,interval,open_time) DO UPDATE SET
      open=EXCLUDED.open,high=EXCLUDED.high,low=EXCLUDED.low,close=EXCLUDED.close,
      volume=EXCLUDED.volume,close_time=EXCLUDED.close_time,quote_volume=EXCLUDED.quote_volume,
      trades=EXCLUDED.trades,updated_at=NOW()`, values);
}
async function saveKlineBatch(symbol, interval, rows) {
  if (!pool || !rows.length) return;
  const values = [];
  const placeholders = rows.map((k, index) => {
    const n = index * 11;
    values.push(symbol, interval, String(k[0]), k[1], k[2], k[3], k[4], k[5], String(k[6]), k[7] ?? null, k[8] ?? null);
    return `($${n+1},$${n+2},$${n+3},$${n+4},$${n+5},$${n+6},$${n+7},$${n+8},$${n+9},$${n+10},$${n+11})`;
  });
  await pool.query(`INSERT INTO market_candles(symbol,interval,open_time,open,high,low,close,volume,close_time,quote_volume,trades)
    VALUES ${placeholders.join(",")}
    ON CONFLICT(symbol,interval,open_time) DO UPDATE SET
      open=EXCLUDED.open,high=EXCLUDED.high,low=EXCLUDED.low,close=EXCLUDED.close,
      volume=EXCLUDED.volume,close_time=EXCLUDED.close_time,quote_volume=EXCLUDED.quote_volume,
      trades=EXCLUDED.trades,updated_at=NOW()`, values);
}
function connectSpotStream() {
  const ws = new WebSocket("wss://stream.binance.com:9443/ws/btcusdt@kline_1m/btcusdt@ticker");
  ws.on("message", async raw => {
    state.lastSpotMessageAt = new Date().toISOString();
    try {
      const msg=JSON.parse(raw.toString());
      if (msg.e === "24hrTicker") state.spotPrice={lastPrice:msg.c,priceChangePercent:msg.P,volume:msg.v,quoteVolume:msg.q};
      if (msg.e === "kline" && msg.k) { state.candles.set("1m",msg.k); if (msg.k.x && pool) await saveCandle("BTCUSDT", "1m", msg.k); }
    } catch(e) { state.lastErrors.websocket=String(e); }
  });
  ws.on("error", e => { state.lastErrors.websocket=String(e); });
  ws.on("close", () => setTimeout(connectSpotStream, 3000));
}

async function seedMarketHistory() {
  if (!pool) throw new Error("DATABASE_URL is not configured");
  const jobs = marketAssets.flatMap(asset => marketIntervals.map(interval => ({ asset, interval })));
  let cursor = 0;
  const workers = Array.from({ length: 4 }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      try {
        const rows = await binance(`https://api.binance.com/api/v3/klines?symbol=${job.asset.symbol}&interval=${job.interval}&limit=500`);
        if (!Array.isArray(rows)) throw new Error("Unexpected Binance kline response");
        await saveKlineBatch(job.asset.symbol, job.interval, rows);
        delete state.lastErrors[`seed_${job.asset.symbol}_${job.interval}`];
      } catch (error) {
        state.lastErrors[`seed_${job.asset.symbol}_${job.interval}`] = String(error?.message || error);
      }
    }
  });
  await Promise.all(workers);
  await pool.query(`DELETE FROM market_candles WHERE
    (interval='1m' AND open_time < (EXTRACT(EPOCH FROM NOW() - INTERVAL '30 days') * 1000)::bigint) OR
    (interval IN ('5m','15m') AND open_time < (EXTRACT(EPOCH FROM NOW() - INTERVAL '180 days') * 1000)::bigint) OR
    (interval IN ('1h','4h','1d') AND open_time < (EXTRACT(EPOCH FROM NOW() - INTERVAL '400 days') * 1000)::bigint)`);
  console.log("Market history seed completed for", marketAssets.length, "assets");
}

function connectMarketStreams() {
  const streams = marketAssets.flatMap(asset => [
    `${asset.symbol.toLowerCase()}@ticker`,
    ...marketIntervals.map(interval => `${asset.symbol.toLowerCase()}@kline_${interval}`)
  ]);
  const endpoint = "wss://stream.binance.com:9443/stream?streams=" + streams.join("/");
  state.marketStreamStatus = "connecting";
  const ws = new WebSocket(endpoint);
  ws.on("open", () => {
    state.marketStreamStatus = "connected";
    console.log("Binance multi-market stream connected:", streams.length, "streams");
  });
  ws.on("message", raw => {
    try {
      const envelope = JSON.parse(raw.toString());
      const msg = envelope.data || envelope;
      const symbol = String(msg.s || msg.k?.s || "").toUpperCase();
      const live = marketLive.get(symbol);
      if (!live) return;
      live.lastMessageAt = new Date().toISOString();
      state.lastSpotMessageAt = live.lastMessageAt;
      if (msg.e === "24hrTicker") {
        live.quote = {
          lastPrice: msg.c, priceChangePercent: msg.P, highPrice: msg.h,
          lowPrice: msg.l, volume: msg.v, quoteVolume: msg.q,
          tradeCount: msg.n, eventTime: msg.E
        };
      } else if (msg.e === "kline" && msg.k) {
        live.candles.set(msg.k.i, msg.k);
        if (msg.k.x && pool) {
          saveCandle(symbol, msg.k.i, msg.k).catch(error => {
            state.lastErrors[`save_${symbol}_${msg.k.i}`] = String(error?.message || error);
          });
        }
      }
      state.marketStreamStatus = "connected";
    } catch (error) {
      state.lastErrors.market_stream = String(error?.message || error);
    }
  });
  ws.on("error", error => {
    state.marketStreamStatus = "error";
    state.lastErrors.market_stream = String(error?.message || error);
  });
  ws.on("close", () => {
    state.marketStreamStatus = "reconnecting";
    setTimeout(connectMarketStreams, 4000);
  });
}

async function persistMarketQuotes() {
  if (!pool) return;
  const now = Date.now();
  for (const asset of marketAssets) {
    const live = marketLive.get(asset.symbol);
    if (!live?.quote || now - live.lastSavedAt < 8000) continue;
    const q = live.quote;
    await pool.query(`INSERT INTO market_quotes(symbol,last_price,price_change_percent,high_price,low_price,volume,quote_volume,trade_count,observed_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,NOW())
      ON CONFLICT(symbol) DO UPDATE SET last_price=EXCLUDED.last_price,
      price_change_percent=EXCLUDED.price_change_percent,high_price=EXCLUDED.high_price,
      low_price=EXCLUDED.low_price,volume=EXCLUDED.volume,quote_volume=EXCLUDED.quote_volume,
      trade_count=EXCLUDED.trade_count,observed_at=NOW()`,
      [asset.symbol,q.lastPrice,q.priceChangePercent,q.highPrice,q.lowPrice,q.volume,q.quoteVolume,q.tradeCount]);
    live.lastSavedAt = now;
  }
}
function normalizeMarketSymbol(raw) {
  const key = String(raw || "").trim().toUpperCase().replace("/", "");
  return marketBySymbol.get(key) || null;
}
function klineRecord(row) {
  return {
    time: Math.floor(Number(row.open_time) / 1000),
    open: Number(row.open), high: Number(row.high), low: Number(row.low),
    close: Number(row.close), volume: Number(row.volume),
    closeTime: Number(row.close_time), isClosed: true
  };
}
function liveKlineRecord(k) {
  return {
    time: Math.floor(Number(k.t) / 1000),
    open: Number(k.o), high: Number(k.h), low: Number(k.l),
    close: Number(k.c), volume: Number(k.v),
    closeTime: Number(k.T), isClosed: Boolean(k.x)
  };
}
async function marketsIndexPayload() {
  const result = pool ? await pool.query("SELECT * FROM market_quotes") : { rows: [] };
  const stored = new Map(result.rows.map(row => [row.symbol, row]));
  const markets = marketAssets.map(asset => {
    const live = marketLive.get(asset.symbol);
    const row = stored.get(asset.symbol);
    const quote = live?.quote || (row ? {
      lastPrice: row.last_price, priceChangePercent: row.price_change_percent,
      highPrice: row.high_price, lowPrice: row.low_price, volume: row.volume,
      quoteVolume: row.quote_volume, tradeCount: row.trade_count
    } : null);
    const updatedAt = live?.lastMessageAt || (row?.observed_at ? new Date(row.observed_at).toISOString() : null);
    return {
      key: asset.key, name: asset.name, displayPair: asset.displayPair,
      symbol: asset.symbol, price: quote?.lastPrice ?? null,
      priceChangePercent: quote?.priceChangePercent ?? null,
      highPrice: quote?.highPrice ?? null, lowPrice: quote?.lowPrice ?? null,
      quoteVolume: quote?.quoteVolume ?? null, updatedAt,
      status: updatedAt && Date.now() - new Date(updatedAt).getTime() < 30000 ? "live" : "stale"
    };
  });
  return { source: "Binance Spot", streamStatus: state.marketStreamStatus, updatedAt: new Date().toISOString(), markets };
}
async function marketAssetPayload(asset, interval, limit) {
  if (!pool) throw new Error("DATABASE_URL is not configured");
  let result = await pool.query(`SELECT symbol,interval,open_time,open,high,low,close,volume,close_time
    FROM market_candles WHERE symbol=$1 AND interval=$2 ORDER BY open_time DESC LIMIT $3`,
    [asset.symbol, interval, limit]);
  if (result.rows.length === 0) {
    const seed = await binance(`https://api.binance.com/api/v3/klines?symbol=${asset.symbol}&interval=${interval}&limit=${limit}`);
    await saveKlineBatch(asset.symbol, interval, seed);
    result = await pool.query(`SELECT symbol,interval,open_time,open,high,low,close,volume,close_time
      FROM market_candles WHERE symbol=$1 AND interval=$2 ORDER BY open_time DESC LIMIT $3`,
      [asset.symbol, interval, limit]);
  }
  const candles = result.rows.reverse().map(klineRecord);
  const live = marketLive.get(asset.symbol);
  const active = live?.candles.get(interval);
  if (active) {
    const current = liveKlineRecord(active);
    const index = candles.findIndex(item => item.time === current.time);
    if (index >= 0) candles[index] = current;
    else candles.push(current);
  }
  const storedQuote = await pool.query("SELECT * FROM market_quotes WHERE symbol=$1", [asset.symbol]);
  const row = storedQuote.rows[0];
  const quote = live?.quote || (row ? {
    lastPrice: row.last_price, priceChangePercent: row.price_change_percent,
    highPrice: row.high_price, lowPrice: row.low_price, volume: row.volume,
    quoteVolume: row.quote_volume, tradeCount: row.trade_count
  } : null);
  const updatedAt = live?.lastMessageAt || (row?.observed_at ? new Date(row.observed_at).toISOString() : null);
  const status = updatedAt && Date.now() - new Date(updatedAt).getTime() < 30000 ? "live" : "stale";
  return {
    source: "Binance Spot", key: asset.key, name: asset.name,
    displayPair: asset.displayPair, symbol: asset.symbol, interval,
    updatedAt: updatedAt || new Date().toISOString(), status,
    price: quote, candles, candleCount: candles.length,
    currentCandleUpdatedAt: active ? new Date(Number(active.T) - 1).toISOString() : null
  };
}

async function collectSnapshot() {
  const endpoints = [
    ["ticker", "https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT"],
    ["futuresTicker", "https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=BTCUSDT"],
    ["premium", "https://fapi.binance.com/fapi/v1/premiumIndex?symbol=BTCUSDT"],
    ["oi", "https://fapi.binance.com/fapi/v1/openInterest?symbol=BTCUSDT"],
    ["oiHist", "https://fapi.binance.com/futures/data/openInterestHist?symbol=BTCUSDT&period=1h&limit=25"],
    ["ratio", "https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=5m&limit=2"]
  ];
  const results = await Promise.allSettled(endpoints.map(([,url])=>binance(url)));
  const data={};
  results.forEach((r,i)=>{ const key=endpoints[i][0]; if(r.status==="fulfilled"){data[key]=r.value; delete state.lastErrors[key];} else {state.lastErrors[key]=String(r.reason);} });
  if(data.ticker) state.spotPrice={lastPrice:data.ticker.lastPrice,priceChangePercent:data.ticker.priceChangePercent,volume:data.ticker.volume,quoteVolume:data.ticker.quoteVolume};
  const oiHistory=(Array.isArray(data.oiHist)?data.oiHist:[])
    .filter(x=>Number.isFinite(Number(x.timestamp)) && Number.isFinite(Number(x.sumOpenInterest)))
    .sort((a,b)=>Number(a.timestamp)-Number(b.timestamp));
  let oiTrend24h={status:"unavailable",direction:"unknown",changePercent:null,startTimestamp:null,endTimestamp:null,sampleCount:oiHistory.length,spanHours:null};
  if(oiHistory.length>=24) {
    const first=oiHistory[0], last=oiHistory[oiHistory.length-1];
    const spanHours=(Number(last.timestamp)-Number(first.timestamp))/3600000;
    const start=Number(first.sumOpenInterest), end=Number(last.sumOpenInterest);
    if(spanHours>=23.5 && spanHours<=24.5 && start>0) {
      const changePercent=((end-start)/start)*100;
      oiTrend24h={status:"ok",direction:changePercent>0?"up":changePercent<0?"down":"flat",changePercent,startTimestamp:Number(first.timestamp),endTimestamp:Number(last.timestamp),sampleCount:oiHistory.length,spanHours};
    }
  }
  state.futures={
    ticker24h:data.futuresTicker||null,
    premiumIndex:data.premium||null, openInterest:data.oi||null,
    openInterestHistory:oiHistory, oiTrend24h,
    globalLongShortAccountRatio:data.ratio||null
  };
  state.lastSnapshotAt=new Date().toISOString();
  if(pool && oiHistory.length) {
    for (const point of oiHistory) {
      const quantity=Number(point.sumOpenInterest);
      const estimatedValue=Number(point.sumOpenInterestValue);
      await pool.query(`INSERT INTO market_oi_history(timestamp,open_interest,open_interest_value)
        VALUES($1,$2,$3) ON CONFLICT(timestamp) DO UPDATE SET
        open_interest=EXCLUDED.open_interest,open_interest_value=EXCLUDED.open_interest_value,recorded_at=NOW()`,
        [Number(point.timestamp),quantity,Number.isFinite(estimatedValue)?estimatedValue:null]);
    }
  }
  if(pool && data.ticker) {
    const ratio=data.ratio?.[0], prem=data.premium, oi=data.oi;
    const markPrice=Number(prem?.markPrice);
    const estimatedCurrentValue=Number(oi?.openInterest)>0 && markPrice>0 ? Number(oi.openInterest)*markPrice : null;
    await pool.query(`INSERT INTO market_snapshots(spot_price,price_change_percent,spot_volume,quote_volume,open_interest,open_interest_value,funding_rate,mark_price,long_short_ratio,long_account,short_account)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [data.ticker.lastPrice,data.ticker.priceChangePercent,data.ticker.volume,data.ticker.quoteVolume,oi?.openInterest,estimatedCurrentValue,prem?.lastFundingRate,prem?.markPrice,ratio?.longShortRatio,ratio?.longAccount,ratio?.shortAccount]);
  }
}
async function marketPayload(interval, limit) {
  const candles=await binance(`https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`);
  let spotVolumeTrend = "unknown";
  if (pool) {
    const previous = await pool.query(`SELECT spot_volume FROM market_snapshots WHERE spot_volume IS NOT NULL ORDER BY captured_at DESC LIMIT 2`);
    if (previous.rows.length >= 2) {
      const currentVolume = Number(previous.rows[0].spot_volume);
      const priorVolume = Number(previous.rows[1].spot_volume);
      spotVolumeTrend = currentVolume > priorVolume ? "up" : currentVolume < priorVolume ? "down" : "flat";
    }
  }
  return { source:"Binance", symbol:"BTCUSDT", interval, updatedAt:new Date().toISOString(), price:state.spotPrice,
    trends:{ spotVolume:spotVolumeTrend },
    candles, futures:state.futures, dataStatus:{
      spotKlines:"ok", spot24hTicker:state.spotPrice?"ok":"error",
      futures24hTicker:state.futures.ticker24h?"ok":"error",
      futuresPremiumIndex:state.futures.premiumIndex?"ok":"error",
      futuresOpenInterest:state.futures.openInterest?"ok":"error",
      futuresOpenInterestHistory:state.futures.oiTrend24h?.status==="ok"?"ok":"error",
      futuresLongShortRatio:state.futures.globalLongShortAccountRatio?"ok":"error"
    }, errors:state.lastErrors };
}

function ema(values, period) {
  if (values.length < period) return null;
  const multiplier = 2 / (period + 1);
  let value = values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
  for (let i = period; i < values.length; i++) value = values[i] * multiplier + value * (1 - multiplier);
  return value;
}
function rsi(values, period = 14) {
  if (values.length <= period) return null;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gain += change; else loss -= change;
  }
  let averageGain = gain / period, averageLoss = loss / period;
  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
  }
  if (averageLoss === 0) return averageGain === 0 ? 50 : 100;
  const relativeStrength = averageGain / averageLoss;
  return 100 - 100 / (1 + relativeStrength);
}
function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
function classifyRegime({ close, ema20, ema50, ema200, rsiValue, interval }) {
  if ([close, ema20, ema50, rsiValue].some(value => !Number.isFinite(value))) return "Data belum cukup";
  const gap = Math.abs(ema20 - ema50) / close;
  const emaStackDown = close < ema20 && ema20 < ema50 && (!ema200 || ema50 < ema200);
  const emaStackUp = close > ema20 && ema20 > ema50 && (!ema200 || ema50 > ema200);
  if (gap <= 0.0025 && rsiValue >= 42 && rsiValue <= 62) return "Sideways";
  if (emaStackDown && rsiValue < 48) return interval === "1h" ? "Bearish kuat" : "Bearish";
  if (emaStackUp && rsiValue > 52) return interval === "1h" ? "Bullish kuat" : "Bullish";
  if (close < ema50 && rsiValue < 50) return "Bearish";
  if (close > ema50 && rsiValue > 50) return "Bullish";
  return "Campuran";
}
async function regimeTimeframe(interval, requestedLimit) {
  const raw = await binance(`https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=${interval}&limit=${requestedLimit}`);
  const now = Date.now();
  const closed = raw.filter(candle => Number(candle[6]) < now);
  const closes = closed.map(candle => Number(candle[4]));
  const volumes = closed.map(candle => Number(candle[5]));
  if (closes.length < 50) throw new Error(`Data candle tertutup ${interval} belum cukup.`);
  const ema20 = ema(closes, 20);
  const ema50 = ema(closes, 50);
  const ema200 = interval === "1h" ? ema(closes, 200) : null;
  const rsiValue = rsi(closes, 14);
  const latestVolume = volumes.at(-1);
  const previousVolumes = volumes.slice(Math.max(0, volumes.length - 21), -1);
  const averageVolume = previousVolumes.length
    ? previousVolumes.reduce((sum, value) => sum + value, 0) / previousVolumes.length : null;
  const volumeMultiple = averageVolume > 0 ? latestVolume / averageVolume : null;
  const latest = closed.at(-1);
  const closeTime = Number(latest[6]);
  return {
    interval,
    regime: classifyRegime({ close: closes.at(-1), ema20, ema50, ema200, rsiValue, interval }),
    price: round(closes.at(-1), 2),
    ema20: round(ema20, 2),
    ema50: round(ema50, 2),
    ema200: ema200 === null ? null : round(ema200, 2),
    rsi: round(rsiValue, 1),
    volumeMultiple: round(volumeMultiple, 2),
    candleCount: closed.length,
    lastClosedCandleAt: new Date(closeTime).toISOString()
  };
}
async function marketRegimePayload() {
  const [fifteenMinute, oneHour] = await Promise.all([
    regimeTimeframe("15m", 100),
    regimeTimeframe("1h", 260)
  ]);
  const mixed = (fifteenMinute.regime === "Sideways" && oneHour.regime.startsWith("Bearish"))
    || (oneHour.regime === "Sideways" && fifteenMinute.regime.startsWith("Bearish"))
    || (fifteenMinute.regime === "Bullish" && oneHour.regime.startsWith("Bearish"))
    || (fifteenMinute.regime.startsWith("Bearish") && oneHour.regime.startsWith("Bullish"));
  const alignedBullish = fifteenMinute.regime.startsWith("Bullish") && oneHour.regime.startsWith("Bullish");
  const alignedBearish = fifteenMinute.regime.startsWith("Bearish") && oneHour.regime.startsWith("Bearish");
  const combined = alignedBullish ? "Bullish" : alignedBearish ? "Bearish" : mixed ? "Campuran / belum selaras" : "Campuran";
  return {
    source: "Binance USDⓈ-M Futures",
    symbol: "BTCUSDT",
    updatedAt: new Date().toISOString(),
    combinedRegime: combined,
    alignment: alignedBullish || alignedBearish ? "Konfirmasi tren selaras" : "Konfirmasi tren belum selaras",
    price: fifteenMinute.price,
    timeframes: { "15m": fifteenMinute, "1h": oneHour }
  };
}

function cleanText(value, maxLength = 5000) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim().slice(0, maxLength);
  return text || null;
}
function normalizeSide(value) {
  const side = String(value || "").trim().toUpperCase();
  if (side.includes("LONG")) return "LONG";
  if (side.includes("SHORT")) return "SHORT";
  return null;
}
async function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    let tooLarge = false;
    req.on("data", chunk => {
      size += chunk.length;
      if (size > maxBytes) { tooLarge = true; return; }
      body += chunk.toString("utf8");
    });
    req.on("end", () => {
      if (tooLarge) return reject(new Error("payload_too_large"));
      try { resolve(JSON.parse(body || "{}")); }
      catch { reject(new Error("invalid_json")); }
    });
    req.on("error", reject);
  });
}
const paperTradeMarkets = new Map([
  ["ETH",{key:"ETH",symbol:"ETHUSDT"}],["SOL",{key:"SOL",symbol:"SOLUSDT"}],
  ["HYPE",{key:"HYPE",symbol:"HYPEUSDT"}],["BNB",{key:"BNB",symbol:"BNBUSDT"}],
  ["XAU",{key:"XAU",symbol:"PAXGUSDT"}]
]);
function paperNumber(value, field, allowNegative = false, positiveOnly = false) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || (positiveOnly ? n <= 0 : (!allowNegative && n < 0))) throw new Error("invalid_" + field);
  return String(n);
}
function paperDate(value, field) {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) throw new Error("invalid_" + field);
  return d.toISOString();
}
function normalizePaperTrade(body) {
  const input = body?.trade && typeof body.trade === "object" ? body.trade : body?.data && typeof body.data === "object" ? body.data : body;
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("invalid_payload");
  const symbolInput = cleanText(input.symbol ?? input.pair, 30)?.toUpperCase().replace("/", "") || "";
  const marketInput = cleanText(input.market_key ?? input.marketKey ?? input.market, 12)?.toUpperCase() || "";
  const market = paperTradeMarkets.get(marketInput) || [...paperTradeMarkets.values()].find(x => x.symbol === symbolInput);
  if (!market) throw new Error("unsupported_market");
  if (symbolInput && symbolInput !== market.symbol) throw new Error("market_symbol_mismatch");
  const tradeId = cleanText(input.trade_id ?? input.tradeId ?? input.id, 180);
  if (!tradeId) throw new Error("trade_id_required");
  const side = cleanText(input.side ?? input.position_side ?? input.direction, 12)?.toUpperCase();
  if (side !== "LONG" && side !== "SHORT") throw new Error("invalid_side");
  const status = (cleanText(input.status ?? input.trade_status, 24) || "OPEN").toUpperCase();
  if (!["OPEN","PARTIALLY_CLOSED","CLOSED","CANCELLED"].includes(status)) throw new Error("invalid_status");
  const entryPrice = paperNumber(input.entry_price ?? input.entryPrice, "entry_price", false, true);
  if (!entryPrice) throw new Error("entry_price_required");
  const ruleRaw = input.rule_number ?? input.ruleNumber ?? input.rule;
  const ruleNumber = ruleRaw === null || ruleRaw === undefined || ruleRaw === "" ? null : Number(ruleRaw);
  if (ruleNumber !== null && (!Number.isInteger(ruleNumber) || ruleNumber < 1 || ruleNumber > 8)) throw new Error("invalid_rule_number");
  return {
    tradeId,
    engineId: cleanText(input.engine_id ?? input.engineId, 120) || ("bitrade-auto-paper-" + market.key.toLowerCase()),
    marketKey: market.key, symbol: market.symbol, side, status, entryPrice,
    exitPrice: paperNumber(input.exit_price ?? input.exitPrice, "exit_price", false, true),
    quantity: paperNumber(input.quantity ?? input.qty, "quantity", false, true),
    leverage: paperNumber(input.leverage, "leverage", false, true),
    marginUsdt: paperNumber(input.margin_usdt ?? input.marginUsdt ?? input.margin, "margin_usdt"),
    notionalUsdt: paperNumber(input.notional_usdt ?? input.notionalUsdt ?? input.position_value, "notional_usdt"),
    takeProfitPrice: paperNumber(input.take_profit_price ?? input.takeProfitPrice ?? input.tp_price, "take_profit_price", false, true),
    stopLossPrice: paperNumber(input.stop_loss_price ?? input.stopLossPrice ?? input.sl_price, "stop_loss_price", false, true),
    lastMarkPrice: paperNumber(input.last_mark_price ?? input.lastMarkPrice ?? input.mark_price, "last_mark_price", false, true),
    realizedPnlUsdt: paperNumber(input.realized_pnl_usdt ?? input.realizedPnlUsdt ?? input.realized_pnl, "realized_pnl_usdt", true),
    realizedPnlPercent: paperNumber(input.realized_pnl_percent ?? input.realizedPnlPercent ?? input.pnl_percent, "realized_pnl_percent", true),
    unrealizedPnlUsdt: paperNumber(input.unrealized_pnl_usdt ?? input.unrealizedPnlUsdt ?? input.unrealized_pnl, "unrealized_pnl_usdt", true),
    feesUsdt: paperNumber(input.fees_usdt ?? input.feesUsdt ?? input.fees, "fees_usdt"),
    strategy: cleanText(input.strategy ?? input.strategy_name, 160),
    ruleNumber,
    entryReason: cleanText(input.entry_reason ?? input.entryReason, 4000),
    exitReason: cleanText(input.exit_reason ?? input.exitReason, 4000),
    openedAt: paperDate(input.opened_at ?? input.openedAt ?? input.entry_time ?? input.entryTime, "opened_at") || new Date().toISOString(),
    closedAt: paperDate(input.closed_at ?? input.closedAt ?? input.exit_time ?? input.exitTime, "closed_at"),
    payload: body
  };
}
function paperTradeRow(row) {
  return {
    id:Number(row.id),tradeId:row.trade_id,engineId:row.engine_id,marketKey:row.market_key,
    symbol:row.symbol,side:row.side,status:row.status,entryPrice:row.entry_price,exitPrice:row.exit_price,
    quantity:row.quantity,leverage:row.leverage,marginUsdt:row.margin_usdt,notionalUsdt:row.notional_usdt,
    takeProfitPrice:row.take_profit_price,stopLossPrice:row.stop_loss_price,lastMarkPrice:row.last_mark_price,
    realizedPnlUsdt:row.realized_pnl_usdt,realizedPnlPercent:row.realized_pnl_percent,
    unrealizedPnlUsdt:row.unrealized_pnl_usdt,feesUsdt:row.fees_usdt,strategy:row.strategy,
    ruleNumber:row.rule_number,entryReason:row.entry_reason,exitReason:row.exit_reason,
    openedAt:row.opened_at,closedAt:row.closed_at,createdAt:row.created_at,updatedAt:row.updated_at
  };
}
async function paperTradesPayload(marketKey, status, limit) {
  if (!pool) throw new Error("DATABASE_URL is not configured");
  const conditions=[], values=[];
  if (marketKey !== "ALL") { values.push(marketKey); conditions.push("market_key = $" + values.length); }
  if (status !== "ALL") { values.push(status); conditions.push("status = $" + values.length); }
  const where=conditions.length ? " WHERE " + conditions.join(" AND ") : "";
  const tradeValues=[...values,limit];
  const trades=await pool.query("SELECT * FROM paper_trades" + where + " ORDER BY opened_at DESC,id DESC LIMIT $" + tradeValues.length,tradeValues);
  const aggregateSql="SELECT COUNT(*)::int AS total_trades,"+
    "COUNT(*) FILTER (WHERE status IN ('OPEN','PARTIALLY_CLOSED'))::int AS open_trades,"+
    "COUNT(*) FILTER (WHERE status='CLOSED')::int AS closed_trades,"+
    "COUNT(*) FILTER (WHERE status='CLOSED' AND COALESCE(realized_pnl_usdt,0)>0)::int AS wins,"+
    "COUNT(*) FILTER (WHERE status='CLOSED' AND COALESCE(realized_pnl_usdt,0)<0)::int AS losses,"+
    "COALESCE(SUM(realized_pnl_usdt),0)::numeric AS realized_pnl_usdt,"+
    "COALESCE(SUM(unrealized_pnl_usdt) FILTER (WHERE status IN ('OPEN','PARTIALLY_CLOSED')),0)::numeric AS unrealized_pnl_usdt,"+
    "MAX(updated_at) AS last_trade_at FROM paper_trades" + where;
  const statsResult=await pool.query(aggregateSql,values);
  const engineResult=await pool.query(marketKey==="ALL"
    ? "SELECT * FROM paper_trade_engines ORDER BY CASE market_key WHEN 'ETH' THEN 1 WHEN 'SOL' THEN 2 WHEN 'HYPE' THEN 3 WHEN 'BNB' THEN 4 ELSE 5 END"
    : "SELECT * FROM paper_trade_engines WHERE market_key=$1",marketKey==="ALL"?[]:[marketKey]);
  const x=statsResult.rows[0]||{},closed=Number(x.closed_trades||0),wins=Number(x.wins||0),losses=Number(x.losses||0);
  return {
    source:"BITRADE PostgreSQL",market:marketKey,statusFilter:status,
    trades:trades.rows.map(paperTradeRow),
    engines:engineResult.rows.map(row=>({
      engineId:row.engine_id,marketKey:row.market_key,symbol:row.symbol,status:row.status,
      lastHeartbeatAt:row.last_heartbeat_at,lastScanAt:row.last_scan_at,message:row.message,
      startingBalanceUsdt:row.starting_balance_usdt,cashBalanceUsdt:row.cash_balance_usdt,
      leverage:row.leverage,lastProcessedNotificationId:String(row.last_processed_notification_id||0),
      updatedAt:row.updated_at
    })),
    stats:{
      totalTrades:Number(x.total_trades||0),openTrades:Number(x.open_trades||0),closedTrades:closed,wins,losses,
      winRate:wins+losses?(wins/(wins+losses))*100:0,
      realizedPnlUsdt:String(x.realized_pnl_usdt||"0"),unrealizedPnlUsdt:String(x.unrealized_pnl_usdt||"0"),
      lastTradeAt:x.last_trade_at||null
    },
    updatedAt:new Date().toISOString()
  };
}
function paperRound(value) {
  return Number(Number(value).toFixed(10));
}
function paperOpenPnl(side, entryPrice, markPrice, quantity, margin) {
  const raw = (side === "LONG" ? markPrice - entryPrice : entryPrice - markPrice) * quantity;
  return paperRound(Math.max(raw, -Math.max(0, margin)));
}
async function initializePaperTradeEngine(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid_payload");
  const key=cleanText(body.market_key??body.marketKey??body.market,12)?.toUpperCase()||"";
  const market=paperTradeMarkets.get(key);
  if (!market) throw new Error("unsupported_market");
  const engineId="bitrade-auto-paper-"+market.key.toLowerCase();
  const rawCursor=Number(body.last_processed_notification_id??body.lastProcessedNotificationId??0);
  if (!Number.isSafeInteger(rawCursor)||rawCursor<0) throw new Error("invalid_last_processed_notification_id");
  const result=await pool.query(
    "INSERT INTO paper_trade_engines(engine_id,market_key,symbol,status,last_heartbeat_at,last_scan_at,message,starting_balance_usdt,cash_balance_usdt,leverage,last_processed_notification_id,updated_at) "+
    "VALUES($1,$2,$3,'ACTIVE',NOW(),NOW(),'Paper engine initialized',500,500,10,$4,NOW()) "+
    "ON CONFLICT(engine_id) DO UPDATE SET status='ACTIVE',last_heartbeat_at=NOW(),last_scan_at=NOW(),message='Paper engine online',updated_at=NOW() RETURNING *",
    [engineId,market.key,market.symbol,rawCursor]
  );
  const row=result.rows[0];
  if (row.market_key!==market.key || row.symbol!==market.symbol) throw new Error("engine_market_mismatch");
  return row;
}
async function processPaperTradeSignal(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid_payload");
  const key=cleanText(body.market_key??body.marketKey??body.market,12)?.toUpperCase()||"";
  const market=paperTradeMarkets.get(key);
  if (!market) throw new Error("unsupported_market");
  const notificationId=Number(body.notification_id??body.notificationId);
  if (!Number.isSafeInteger(notificationId)||notificationId<1) throw new Error("invalid_notification_id");
  const eligible=body.eligible===true;
  const side=cleanText(body.side,12)?.toUpperCase()||"";
  if (eligible && side!=="LONG" && side!=="SHORT") throw new Error("invalid_side");
  const price=Number(body.price);
  const signalMessage=cleanText(body.message,4000)||"Confirmed-1 signal";
  const signalStatus=cleanText(body.signal_status??body.signalStatus,160);
  const occurredAt=paperDate(body.occurred_at??body.occurredAt,"occurred_at")||new Date().toISOString();
  const ruleValue=Number(body.rule_number??body.ruleNumber);
  const ruleNumber=Number.isInteger(ruleValue)&&ruleValue>=1&&ruleValue<=8?ruleValue:null;
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const engineResult=await client.query("SELECT * FROM paper_trade_engines WHERE market_key=$1 FOR UPDATE",[market.key]);
    const engine=engineResult.rows[0];
    if (!engine || engine.engine_id!=="bitrade-auto-paper-"+market.key.toLowerCase()) throw new Error("engine_not_initialized");
    const cursor=Number(engine.last_processed_notification_id||0);
    if (notificationId<=cursor) {
      await client.query("COMMIT");
      return {status:"duplicate",marketKey:market.key,lastProcessedNotificationId:String(cursor)};
    }
    const advanceCursor=async message=>{
      await client.query(
        "UPDATE paper_trade_engines SET last_processed_notification_id=$2,last_heartbeat_at=NOW(),last_scan_at=NOW(),status='ACTIVE',message=$3,updated_at=NOW() WHERE engine_id=$1",
        [engine.engine_id,notificationId,message]
      );
    };
    if (!eligible) {
      await advanceCursor(cleanText(body.skip_reason,300)||"Signal ignored: not a confirmed-1 entry");
      await client.query("COMMIT");
      return {status:"ignored",marketKey:market.key,lastProcessedNotificationId:String(notificationId)};
    }
    if (!Number.isFinite(price)||price<=0) {
      await advanceCursor("Confirmed-1 signal skipped: valid price unavailable");
      await client.query("COMMIT");
      return {status:"skipped_no_price",marketKey:market.key,lastProcessedNotificationId:String(notificationId)};
    }
    const openResult=await client.query(
      "SELECT * FROM paper_trades WHERE engine_id=$1 AND status IN ('OPEN','PARTIALLY_CLOSED') ORDER BY opened_at DESC,id DESC LIMIT 1 FOR UPDATE",
      [engine.engine_id]
    );
    const open=openResult.rows[0]||null;
    let cashBalance=Number(engine.cash_balance_usdt??500);
    let closedTrade=null;
    if (open && open.side===side) {
      const margin=Number(open.margin_usdt||cashBalance);
      const unrealized=paperOpenPnl(open.side,Number(open.entry_price),price,Number(open.quantity||0),margin);
      await client.query(
        "UPDATE paper_trades SET last_mark_price=$2,unrealized_pnl_usdt=$3,updated_at=NOW(),payload=COALESCE(payload,'{}'::jsonb)||$4::jsonb WHERE trade_id=$1",
        [open.trade_id,String(price),String(unrealized),JSON.stringify({last_confirmed_signal_id:notificationId,last_signal_status:signalStatus})]
      );
      await advanceCursor("Confirmed-1 "+side+" received; existing "+side+" position retained");
      await client.query("COMMIT");
      return {status:"same_side_retained",marketKey:market.key,side,tradeId:open.trade_id,lastProcessedNotificationId:String(notificationId)};
    }
    if (open) {
      const entry=Number(open.entry_price);
      const quantity=Number(open.quantity||0);
      const margin=Math.max(0,Number(open.margin_usdt||0));
      const rawPnl=(open.side==="LONG"?price-entry:entry-price)*quantity;
      const realized=paperRound(Math.max(rawPnl,-margin));
      const realizedPercent=margin>0?paperRound(realized/margin*100):0;
      const capped=rawPnl< -margin;
      const exitReason="Signal pembalikan "+side+" TERKONFIRMASI 1 · notification #"+notificationId+(capped?" · isolated margin loss capped":"");
      const closed=await client.query(
        "UPDATE paper_trades SET status='CLOSED',exit_price=$2,last_mark_price=$2,realized_pnl_usdt=$3,realized_pnl_percent=$4,unrealized_pnl_usdt=0,closed_at=$5,exit_reason=$6,payload=COALESCE(payload,'{}'::jsonb)||$7::jsonb,updated_at=NOW() WHERE trade_id=$1 RETURNING *",
        [open.trade_id,String(price),String(realized),String(realizedPercent),occurredAt,exitReason,JSON.stringify({reversal_notification_id:notificationId,reversal_signal:signalMessage,isolated_margin_loss_capped:capped})]
      );
      closedTrade=paperTradeRow(closed.rows[0]);
      cashBalance=paperRound(Math.max(0,cashBalance+realized));
    }
    if (cashBalance<=0) {
      await client.query(
        "UPDATE paper_trade_engines SET cash_balance_usdt=0,last_processed_notification_id=$2,last_heartbeat_at=NOW(),last_scan_at=NOW(),status='INACTIVE',message='Equity exhausted; no new paper entry',updated_at=NOW() WHERE engine_id=$1",
        [engine.engine_id,notificationId]
      );
      await client.query("COMMIT");
      return {status:"closed_equity_exhausted",marketKey:market.key,closedTrade,lastProcessedNotificationId:String(notificationId),cashBalanceUsdt:"0"};
    }
    const leverage=10;
    const margin=cashBalance;
    const notional=paperRound(margin*leverage);
    const quantity=paperRound(notional/price);
    const tpMove=1/leverage;
    const slMove=0.5/leverage;
    const tpPrice=paperRound(side==="LONG"?price*(1+tpMove):price*(1-tpMove));
    const slPrice=paperRound(side==="LONG"?price*(1-slMove):price*(1+slMove));
    const tradeId="paper-"+market.key.toLowerCase()+"-signal-"+notificationId;
    const insert=await client.query(
      "INSERT INTO paper_trades(trade_id,engine_id,market_key,symbol,side,status,entry_price,quantity,leverage,margin_usdt,notional_usdt,take_profit_price,stop_loss_price,last_mark_price,realized_pnl_usdt,realized_pnl_percent,unrealized_pnl_usdt,fees_usdt,strategy,rule_number,entry_reason,opened_at,payload,updated_at) "+
      "VALUES($1,$2,$3,$4,$5,'OPEN',$6,$7,$8,$9,$10,$11,$12,$6,0,0,0,0,'Confirmed-1 Reversal Auto Paper', $13,$14,$15,$16::jsonb,NOW()) RETURNING *",
      [tradeId,engine.engine_id,market.key,market.symbol,side,String(price),String(quantity),String(leverage),String(margin),String(notional),String(tpPrice),String(slPrice),ruleNumber,signalMessage,occurredAt,JSON.stringify({notification_id:notificationId,signal_status:signalStatus,leverage:10,margin_mode:"FULL_MARGIN",tp_reference_margin_percent:100,sl_reference_margin_percent:50,tp_sl_are_reference_only:true})]
    );
    const openedTrade=paperTradeRow(insert.rows[0]);
    await client.query(
      "UPDATE paper_trade_engines SET cash_balance_usdt=$2,last_processed_notification_id=$3,last_heartbeat_at=NOW(),last_scan_at=NOW(),status='ACTIVE',message=$4,updated_at=NOW() WHERE engine_id=$1",
      [engine.engine_id,String(cashBalance),notificationId,"Position "+side+" opened from confirmed-1 signal"]
    );
    await client.query("COMMIT");
    return {status:"opened",marketKey:market.key,side,closedTrade,openedTrade,lastProcessedNotificationId:String(notificationId),cashBalanceUsdt:String(cashBalance)};
  } catch (error) {
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  } finally {
    client.release();
  }
}
async function updatePaperTradeMark(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid_payload");
  const key=cleanText(body.market_key??body.marketKey??body.market,12)?.toUpperCase()||"";
  const market=paperTradeMarkets.get(key);
  if (!market) throw new Error("unsupported_market");
  const mark=Number(body.mark_price??body.markPrice??body.price);
  if (!Number.isFinite(mark)||mark<=0) throw new Error("invalid_mark_price");
  const engineId="bitrade-auto-paper-"+market.key.toLowerCase();
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const engineResult=await client.query("SELECT * FROM paper_trade_engines WHERE engine_id=$1 FOR UPDATE",[engineId]);
    const engine=engineResult.rows[0];
    if (!engine) throw new Error("engine_not_initialized");
    const openResult=await client.query(
      "SELECT * FROM paper_trades WHERE engine_id=$1 AND status IN ('OPEN','PARTIALLY_CLOSED') ORDER BY opened_at DESC,id DESC LIMIT 1 FOR UPDATE",
      [engineId]
    );
    const open=openResult.rows[0]||null;
    let unrealized=0;
    if (open) {
      unrealized=paperOpenPnl(open.side,Number(open.entry_price),mark,Number(open.quantity||0),Number(open.margin_usdt||0));
      await client.query("UPDATE paper_trades SET last_mark_price=$2,unrealized_pnl_usdt=$3,updated_at=NOW() WHERE trade_id=$1",[open.trade_id,String(mark),String(unrealized)]);
    }
    await client.query(
      "UPDATE paper_trade_engines SET last_heartbeat_at=NOW(),last_scan_at=NOW(),status='ACTIVE',message=$2,updated_at=NOW() WHERE engine_id=$1",
      [engineId,open?"Live mark updated":"Monitoring "+market.symbol]
    );
    await client.query("COMMIT");
    return {status:"marked",marketKey:market.key,markPrice:String(mark),unrealizedPnlUsdt:String(unrealized)};
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  } finally {
    client.release();
  }
}

async function savePaperTradeHeartbeat(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid_payload");
  const key=cleanText(body.market_key??body.marketKey??body.market,12)?.toUpperCase()||"";
  const market=paperTradeMarkets.get(key);
  if (!market) throw new Error("unsupported_market");
  const engineId=cleanText(body.engine_id??body.engineId,120)||("bitrade-auto-paper-"+market.key.toLowerCase());
  const status=(cleanText(body.status,16)||"ACTIVE").toUpperCase();
  if (!["ACTIVE","INACTIVE","ERROR"].includes(status)) throw new Error("invalid_engine_status");
  const lastScanAt=paperDate(body.last_scan_at??body.lastScanAt,"last_scan_at");
  const message=cleanText(body.message,500);
  const sql="INSERT INTO paper_trade_engines(engine_id,market_key,symbol,status,last_heartbeat_at,last_scan_at,message,updated_at) "+
    "VALUES($1,$2,$3,$4,NOW(),$5,$6,NOW()) ON CONFLICT(engine_id) DO UPDATE SET "+
    "market_key=EXCLUDED.market_key,symbol=EXCLUDED.symbol,status=EXCLUDED.status,last_heartbeat_at=NOW(),"+
    "last_scan_at=COALESCE(EXCLUDED.last_scan_at,paper_trade_engines.last_scan_at),message=EXCLUDED.message,updated_at=NOW() RETURNING *";
  const result=await pool.query(sql,[engineId,market.key,market.symbol,status,lastScanAt,message]);
  return result.rows[0];
}

function validIngestToken(req) {
  const expected = process.env.BOT_INGEST_TOKEN || "";
  const header = req.headers.authorization || "";
  const supplied = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!expected || !supplied) return false;
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}
function normalizeBotNotification(body) {
  const input = body?.notification && typeof body.notification === "object" ? body.notification
    : body?.data && typeof body.data === "object" ? body.data : body;
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("invalid_payload");
  const eventTypeRaw = cleanText(input.event_type ?? input.eventType ?? input.type, 40);
  const side = normalizeSide(input.side ?? input.direction ?? input.action ?? input.position ?? input.signal ?? eventTypeRaw);
  const eventType = (eventTypeRaw || (side ? "SIGNAL" : "INFO")).toUpperCase();
  const message = cleanText(input.message ?? input.text ?? input.content ?? input.description ?? input.rawMessage, 6000);
  if (!message) throw new Error("message_required");
  const rawPrice = input.price ?? input.btcPrice ?? input.entryPrice;
  const parsedPrice = rawPrice === null || rawPrice === undefined || rawPrice === "" ? null : Number(rawPrice);
  const rawRule = input.rule_number ?? input.ruleNumber ?? input.rule;
  const parsedRule = rawRule === null || rawRule === undefined || rawRule === "" ? null : Number(rawRule);
  const rawTime = input.occurred_at ?? input.occurredAt ?? input.timestamp ?? input.createdAt ?? input.time;
  const parsedTime = rawTime === null || rawTime === undefined ? NaN : new Date(rawTime).getTime();
  return {
    sourceEventId: cleanText(input.source_event_id ?? input.sourceEventId ?? input.eventId ?? input.id, 180),
    source: cleanText(input.source ?? input.sourceName, 60) || "Bitrade V2",
    eventType: eventType.slice(0, 40),
    side,
    symbol: (cleanText(input.symbol ?? input.pair, 30) || "BTCUSDT").toUpperCase(),
    price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? String(parsedPrice) : null,
    ruleNumber: Number.isInteger(parsedRule) && parsedRule >= 1 && parsedRule <= 8 ? parsedRule : null,
    marketRegime: cleanText(input.market_regime ?? input.marketRegime ?? input.regime, 100),
    signalStatus: cleanText(input.signal_status ?? input.signalStatus ?? input.status ?? input.decision, 80),
    message,
    occurredAt: Number.isFinite(parsedTime) ? new Date(parsedTime).toISOString() : new Date().toISOString(),
    payload: body
  };
}
async function botNotificationsPayload(limit) {
  if (!pool) throw new Error("DATABASE_URL is not configured");
  const [items, summary] = await Promise.all([
    pool.query(`SELECT id, source_event_id, source, event_type, side, symbol, price,
      rule_number, market_regime, signal_status, message, payload, occurred_at, received_at
      FROM bot_notifications ORDER BY received_at DESC, id DESC LIMIT $1`, [limit]),
    pool.query(`SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE received_at >= ((NOW() AT TIME ZONE 'Asia/Jakarta')::date::timestamp AT TIME ZONE 'Asia/Jakarta'))::int AS today,
      COUNT(*) FILTER (WHERE UPPER(COALESCE(side, '')) = 'LONG' OR UPPER(event_type) = 'LONG')::int AS long,
      COUNT(*) FILTER (WHERE UPPER(COALESCE(side, '')) = 'SHORT' OR UPPER(event_type) = 'SHORT')::int AS short,
      COUNT(*) FILTER (WHERE event_type ILIKE '%REJECT%' OR COALESCE(signal_status, '') ILIKE '%REJECT%')::int AS rejected,
      MAX(received_at) AS last_received_at
      FROM bot_notifications`)
  ]);
  const stats = summary.rows[0] || {};
  return {
    source: "Bitrade V2 PostgreSQL",
    ingestEnabled: Boolean(process.env.BOT_INGEST_TOKEN),
    notifications: items.rows,
    stats: {
      total: Number(stats.total || 0),
      today: Number(stats.today || 0),
      long: Number(stats.long || 0),
      short: Number(stats.short || 0),
      rejected: Number(stats.rejected || 0),
      lastReceivedAt: stats.last_received_at || null
    }
  };
}
function telegramEncryptionKey() {
  const key = Buffer.from(process.env.TELEGRAM_ENCRYPTION_KEY || "", "hex");
  if (key.length !== 32) throw new Error("telegram_encryption_not_configured");
  return key;
}
function encryptTelegramToken(token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", telegramEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("hex"), authTag: cipher.getAuthTag().toString("hex") };
}
function decryptTelegramToken(row) {
  const decipher = createDecipheriv("aes-256-gcm", telegramEncryptionKey(), Buffer.from(row.bot_token_iv, "hex"));
  decipher.setAuthTag(Buffer.from(row.bot_token_auth_tag, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(row.bot_token_ciphertext, "base64")), decipher.final()]).toString("utf8");
}
function validTelegramSettingsKey(req) {
  const expected = process.env.TELEGRAM_SETTINGS_KEY || "";
  const supplied = req.headers["x-telegram-settings-key"] || "";
  if (!expected || typeof supplied !== "string" || !supplied) return false;
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function telegramApi(token, method, body) {
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}), signal: AbortSignal.timeout(10000)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    const description = cleanText(result?.description, 160) || ("HTTP " + response.status);
    throw new Error("telegram_api_error: " + description);
  }
  return result.result;
}
async function readTelegramConfig() {
  const result = await pool.query("SELECT * FROM telegram_config WHERE id = 1");
  const row = result.rows[0];
  if (!row) return null;
  return { ...row, botToken: decryptTelegramToken(row) };
}
function maskChatId(value) {
  const text = String(value || "");
  return text.length <= 4 ? "••••" : "••••" + text.slice(-4);
}
async function telegramStatusPayload() {
  const result = await pool.query("SELECT chat_id, bot_username, updated_at FROM telegram_config WHERE id = 1");
  const row = result.rows[0] || null;
  const key = process.env.TELEGRAM_ENCRYPTION_KEY || "";
  return {
    configured: Boolean(row),
    settingsReady: Boolean(process.env.TELEGRAM_SETTINGS_KEY && /^[a-f0-9]{64}$/i.test(key)),
    botUsername: row?.bot_username || null,
    maskedChatId: row ? maskChatId(row.chat_id) : null,
    updatedAt: row?.updated_at || null
  };
}
function formatTelegramNotification(item) {
  const side = item.side || item.eventType || "INFO";
  const lines = [
    "BITRADE V2 · " + side,
    "Pair: " + (item.symbol || "BTCUSDT"),
    item.price ? "Price: $" + Number(item.price).toLocaleString("en-US") : null,
    item.ruleNumber ? "Rule: #" + item.ruleNumber : null,
    item.marketRegime ? "Market Regime: " + item.marketRegime : null,
    item.signalStatus ? "Status: " + item.signalStatus : null,
    "", item.message
  ].filter(value => value !== null);
  return lines.join("\n").slice(0, 4096);
}
async function forwardBotNotificationToTelegram(item) {
  const config = await readTelegramConfig();
  if (!config) return { configured: false, sent: false };
  await telegramApi(config.botToken, "sendMessage", {
    chat_id: config.chat_id, text: formatTelegramNotification(item), disable_web_page_preview: true
  });
  return { configured: true, sent: true };
}

const server=http.createServer(async(req,res)=>{
  res.setHeader("content-type","application/json; charset=utf-8");
  res.setHeader("cache-control","no-store");
  res.setHeader("access-control-allow-origin","*");
  res.setHeader("access-control-allow-methods","GET, POST, OPTIONS");
  res.setHeader("access-control-allow-headers","content-type, authorization, x-telegram-settings-key");
  if(req.method==="OPTIONS"){res.writeHead(204);return res.end();}
  const url=new URL(req.url,"http://localhost");
  try {
    if(url.pathname==="/health"){const markets=[...marketLive.entries()].map(([symbol,live])=>({symbol,lastMessageAt:live.lastMessageAt,status:live.lastMessageAt&&Date.now()-new Date(live.lastMessageAt).getTime()<30000?"live":"stale"}));res.writeHead(pool?200:503);return res.end(JSON.stringify({service:"bitrade-v2-market-data",status:pool?"ok":"database_not_configured",source:"Binance Spot",startedAt:state.startedAt,lastSpotMessageAt:state.lastSpotMessageAt,lastSnapshotAt:state.lastSnapshotAt,marketStreamStatus:state.marketStreamStatus,markets,allMarketsLive:markets.every(item=>item.status==="live"),errors:state.lastErrors}));}
    if(url.pathname==="/api/v1/markets" && req.method==="GET"){
      const payload=await marketsIndexPayload();res.writeHead(200);return res.end(JSON.stringify(payload));
    }
    const marketMatch=url.pathname.match(/^\/api\/v1\/markets\/([^/]+)$/);
    if(marketMatch && req.method==="GET"){
      const asset=normalizeMarketSymbol(decodeURIComponent(marketMatch[1]));
      const interval=url.searchParams.get("interval")||"15m";
      const limit=Math.min(1000,Math.max(50,Number(url.searchParams.get("limit")||200)));
      if(!asset||!marketIntervals.includes(interval)||!Number.isInteger(limit)){res.writeHead(400);return res.end(JSON.stringify({error:"invalid_market_parameters",supportedMarkets:marketAssets.map(x=>x.key),supportedIntervals:marketIntervals}));}
      const payload=await marketAssetPayload(asset,interval,limit);res.writeHead(200);return res.end(JSON.stringify(payload));
    }
    if(url.pathname==="/api/v1/market"){
      const interval=url.searchParams.get("interval")||"15m",limit=Math.min(500,Math.max(50,Number(url.searchParams.get("limit")||150)));
      if(!allowedIntervals.has(interval)||!Number.isFinite(limit)){res.writeHead(400);return res.end(JSON.stringify({error:"invalid_parameters"}));}
      const payload=await marketPayload(interval,limit);res.writeHead(200);return res.end(JSON.stringify(payload));
    }
    if(url.pathname==="/api/v1/telegram/status" && req.method==="GET"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      const payload=await telegramStatusPayload();
      res.writeHead(200);return res.end(JSON.stringify(payload));
    }
    if(url.pathname==="/api/v1/telegram/config" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!process.env.TELEGRAM_SETTINGS_KEY || !process.env.TELEGRAM_ENCRYPTION_KEY){res.writeHead(503);return res.end(JSON.stringify({error:"telegram_settings_not_configured"}));}
      if(!validTelegramSettingsKey(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      let body;
      try { body=await readJsonBody(req, 8192); }
      catch(e) { res.writeHead(400);return res.end(JSON.stringify({error:e.message})); }
      const botToken=cleanText(body?.botToken, 300);
      const chatId=cleanText(body?.chatId, 100);
      if(!botToken || !chatId){res.writeHead(400);return res.end(JSON.stringify({error:"bot_token_and_chat_id_required"}));}
      if(!/^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(botToken)){res.writeHead(400);return res.end(JSON.stringify({error:"invalid_bot_token_format"}));}
      try {
        const bot=await telegramApi(botToken,"getMe",{});
        const encrypted=encryptTelegramToken(botToken);
        await pool.query(`INSERT INTO telegram_config(id,bot_token_ciphertext,bot_token_iv,bot_token_auth_tag,chat_id,bot_username,updated_at)
          VALUES(1,$1,$2,$3,$4,$5,NOW())
          ON CONFLICT(id) DO UPDATE SET bot_token_ciphertext=EXCLUDED.bot_token_ciphertext,
          bot_token_iv=EXCLUDED.bot_token_iv,bot_token_auth_tag=EXCLUDED.bot_token_auth_tag,
          chat_id=EXCLUDED.chat_id,bot_username=EXCLUDED.bot_username,updated_at=NOW()`,
          [encrypted.ciphertext,encrypted.iv,encrypted.authTag,chatId,bot.username || null]);
        const status=await telegramStatusPayload();
        res.writeHead(200);return res.end(JSON.stringify({status,verifiedBot:bot.username || null}));
      } catch(e) {
        const message=String(e.message || "");
        const safeError=message.startsWith("telegram_api_error:") ? message : "telegram_configuration_failed";
        res.writeHead(400);return res.end(JSON.stringify({error:safeError}));
      }
    }
    if(url.pathname==="/api/v1/telegram/test" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!validTelegramSettingsKey(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      try {
        const config=await readTelegramConfig();
        if(!config){res.writeHead(409);return res.end(JSON.stringify({error:"telegram_not_configured"}));}
        const sent=await telegramApi(config.botToken,"sendMessage",{
          chat_id:config.chat_id,
          text:"✅ Bitrade V2 berhasil terhubung ke Telegram. Notifikasi berikutnya dapat dikirim langsung dari backend V2.",
          disable_web_page_preview:true
        });
        res.writeHead(200);return res.end(JSON.stringify({status:"sent",messageId:sent.message_id}));
      } catch(e) {
        const message=String(e.message || "");
        const safeError=message.startsWith("telegram_api_error:") ? message : "telegram_test_failed";
        res.writeHead(400);return res.end(JSON.stringify({error:safeError}));
      }
    }
    if(url.pathname==="/api/v1/paper-trades/initialize" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!validIngestToken(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      let body;
      try {body=await readJsonBody(req,8192);}
      catch(e){res.writeHead(e.message==="payload_too_large"?413:400);return res.end(JSON.stringify({error:e.message}));}
      try {
        const row=await initializePaperTradeEngine(body);
        res.writeHead(200);return res.end(JSON.stringify({status:"initialized",engine:{
          engineId:row.engine_id,marketKey:row.market_key,symbol:row.symbol,status:row.status,
          startingBalanceUsdt:row.starting_balance_usdt,cashBalanceUsdt:row.cash_balance_usdt,
          leverage:row.leverage,lastProcessedNotificationId:String(row.last_processed_notification_id||0)
        }}));
      } catch(e){res.writeHead(e.message==="unsupported_market"?400:409);return res.end(JSON.stringify({error:e.message}));}
    }
    if(url.pathname==="/api/v1/paper-trades/process-signal" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!validIngestToken(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      let body;
      try {body=await readJsonBody(req,16384);}
      catch(e){res.writeHead(e.message==="payload_too_large"?413:400);return res.end(JSON.stringify({error:e.message}));}
      try {
        const result=await processPaperTradeSignal(body);
        res.writeHead(200);return res.end(JSON.stringify(result));
      } catch(e){res.writeHead(e.message==="engine_not_initialized"?409:400);return res.end(JSON.stringify({error:e.message}));}
    }
    if(url.pathname==="/api/v1/paper-trades/mark" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!validIngestToken(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      let body;
      try {body=await readJsonBody(req,8192);}
      catch(e){res.writeHead(e.message==="payload_too_large"?413:400);return res.end(JSON.stringify({error:e.message}));}
      try {
        const result=await updatePaperTradeMark(body);
        res.writeHead(200);return res.end(JSON.stringify(result));
      } catch(e){res.writeHead(e.message==="engine_not_initialized"?409:400);return res.end(JSON.stringify({error:e.message}));}
    }
    if(url.pathname==="/api/v1/paper-trades" && req.method==="GET"){
      const marketInput=(url.searchParams.get("market")||"ALL").toUpperCase();
      const market=marketInput==="ALL"?"ALL":paperTradeMarkets.get(marketInput)?.key;
      const status=(url.searchParams.get("status")||"ALL").toUpperCase();
      const limit=Math.min(500,Math.max(1,Number(url.searchParams.get("limit")||200)));
      if(!market||!["ALL","OPEN","PARTIALLY_CLOSED","CLOSED","CANCELLED"].includes(status)||!Number.isInteger(limit)){
        res.writeHead(400);return res.end(JSON.stringify({error:"invalid_paper_trade_query"}));
      }
      const payload=await paperTradesPayload(market,status,limit);
      res.writeHead(200);return res.end(JSON.stringify(payload));
    }
    if(url.pathname==="/api/v1/paper-trades" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!validIngestToken(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      let body;
      try {body=await readJsonBody(req,65536);}
      catch(e){res.writeHead(e.message==="payload_too_large"?413:400);return res.end(JSON.stringify({error:e.message}));}
      let trade;
      try {trade=normalizePaperTrade(body);}
      catch(e){res.writeHead(400);return res.end(JSON.stringify({error:e.message}));}
      const sql="INSERT INTO paper_trades(trade_id,engine_id,market_key,symbol,side,status,entry_price,exit_price,quantity,leverage,margin_usdt,notional_usdt,take_profit_price,stop_loss_price,last_mark_price,realized_pnl_usdt,realized_pnl_percent,unrealized_pnl_usdt,fees_usdt,strategy,rule_number,entry_reason,exit_reason,opened_at,closed_at,payload,updated_at) "+
        "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26::jsonb,NOW()) "+
        "ON CONFLICT(trade_id) DO UPDATE SET engine_id=EXCLUDED.engine_id,market_key=EXCLUDED.market_key,symbol=EXCLUDED.symbol,side=EXCLUDED.side,status=EXCLUDED.status,"+
        "entry_price=COALESCE(EXCLUDED.entry_price,paper_trades.entry_price),exit_price=COALESCE(EXCLUDED.exit_price,paper_trades.exit_price),"+
        "quantity=COALESCE(EXCLUDED.quantity,paper_trades.quantity),leverage=COALESCE(EXCLUDED.leverage,paper_trades.leverage),"+
        "margin_usdt=COALESCE(EXCLUDED.margin_usdt,paper_trades.margin_usdt),notional_usdt=COALESCE(EXCLUDED.notional_usdt,paper_trades.notional_usdt),"+
        "take_profit_price=COALESCE(EXCLUDED.take_profit_price,paper_trades.take_profit_price),stop_loss_price=COALESCE(EXCLUDED.stop_loss_price,paper_trades.stop_loss_price),"+
        "last_mark_price=COALESCE(EXCLUDED.last_mark_price,paper_trades.last_mark_price),realized_pnl_usdt=COALESCE(EXCLUDED.realized_pnl_usdt,paper_trades.realized_pnl_usdt),"+
        "realized_pnl_percent=COALESCE(EXCLUDED.realized_pnl_percent,paper_trades.realized_pnl_percent),unrealized_pnl_usdt=COALESCE(EXCLUDED.unrealized_pnl_usdt,paper_trades.unrealized_pnl_usdt),"+
        "fees_usdt=COALESCE(EXCLUDED.fees_usdt,paper_trades.fees_usdt),strategy=COALESCE(EXCLUDED.strategy,paper_trades.strategy),"+
        "rule_number=COALESCE(EXCLUDED.rule_number,paper_trades.rule_number),entry_reason=COALESCE(EXCLUDED.entry_reason,paper_trades.entry_reason),"+
        "exit_reason=COALESCE(EXCLUDED.exit_reason,paper_trades.exit_reason),opened_at=LEAST(paper_trades.opened_at,EXCLUDED.opened_at),"+
        "closed_at=COALESCE(EXCLUDED.closed_at,paper_trades.closed_at),payload=EXCLUDED.payload,updated_at=NOW() RETURNING *";
      const saved=await pool.query(sql,[trade.tradeId,trade.engineId,trade.marketKey,trade.symbol,trade.side,trade.status,trade.entryPrice,trade.exitPrice,trade.quantity,trade.leverage,trade.marginUsdt,trade.notionalUsdt,trade.takeProfitPrice,trade.stopLossPrice,trade.lastMarkPrice,trade.realizedPnlUsdt,trade.realizedPnlPercent,trade.unrealizedPnlUsdt,trade.feesUsdt,trade.strategy,trade.ruleNumber,trade.entryReason,trade.exitReason,trade.openedAt,trade.closedAt,JSON.stringify(trade.payload)]);
      await pool.query("INSERT INTO paper_trade_engines(engine_id,market_key,symbol,status,last_heartbeat_at,last_scan_at,updated_at) "+
        "VALUES($1,$2,$3,'ACTIVE',NOW(),NOW(),NOW()) ON CONFLICT(engine_id) DO UPDATE SET status='ACTIVE',last_heartbeat_at=NOW(),last_scan_at=NOW(),updated_at=NOW()",
        [trade.engineId,trade.marketKey,trade.symbol]);
      res.writeHead(201);return res.end(JSON.stringify({status:"stored",trade:paperTradeRow(saved.rows[0])}));
    }
    if(url.pathname==="/api/v1/paper-trades/heartbeat" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!validIngestToken(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      let body;
      try {body=await readJsonBody(req,8192);}
      catch(e){res.writeHead(e.message==="payload_too_large"?413:400);return res.end(JSON.stringify({error:e.message}));}
      try {
        const row=await savePaperTradeHeartbeat(body);
        res.writeHead(200);return res.end(JSON.stringify({status:"stored",engine:{engineId:row.engine_id,marketKey:row.market_key,status:row.status,lastHeartbeatAt:row.last_heartbeat_at}}));
      } catch(e){res.writeHead(400);return res.end(JSON.stringify({error:e.message}));}
    }
    if(url.pathname==="/api/v1/bot/notifications" && req.method==="GET"){
      const limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit")||100)));
      if(!Number.isInteger(limit)){res.writeHead(400);return res.end(JSON.stringify({error:"invalid_limit"}));}
      const payload=await botNotificationsPayload(limit);
      res.writeHead(200);return res.end(JSON.stringify(payload));
    }
    if(url.pathname==="/api/v1/bot/notifications" && req.method==="POST"){
      if(!pool){res.writeHead(503);return res.end(JSON.stringify({error:"database_not_configured"}));}
      if(!process.env.BOT_INGEST_TOKEN){res.writeHead(503);return res.end(JSON.stringify({error:"ingest_not_configured"}));}
      if(!validIngestToken(req)){res.writeHead(401);return res.end(JSON.stringify({error:"unauthorized"}));}
      let rawBody;
      try { rawBody=await readJsonBody(req); }
      catch(e) {
        const status=e.message==="payload_too_large"?413:400;
        res.writeHead(status);return res.end(JSON.stringify({error:e.message}));
      }
      let item;
      try { item=normalizeBotNotification(rawBody); }
      catch(e) { res.writeHead(400);return res.end(JSON.stringify({error:e.message})); }
      const saved=await pool.query(`INSERT INTO bot_notifications
        (source_event_id,source,event_type,side,symbol,price,rule_number,market_regime,signal_status,message,payload,occurred_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
        ON CONFLICT(source_event_id) DO UPDATE SET
          source=EXCLUDED.source,event_type=EXCLUDED.event_type,side=EXCLUDED.side,
          symbol=EXCLUDED.symbol,price=EXCLUDED.price,rule_number=EXCLUDED.rule_number,
          market_regime=EXCLUDED.market_regime,signal_status=EXCLUDED.signal_status,
          message=EXCLUDED.message,payload=EXCLUDED.payload,occurred_at=EXCLUDED.occurred_at
        RETURNING id,source_event_id,received_at,(xmax = 0) AS inserted`,
        [item.sourceEventId,item.source,item.eventType,item.side,item.symbol,item.price,item.ruleNumber,item.marketRegime,item.signalStatus,item.message,JSON.stringify(item.payload),item.occurredAt]);
      const delivery={channel:"website",stored:true,telegram:false};
      res.writeHead(201);return res.end(JSON.stringify({status:"stored",notification:saved.rows[0],delivery}));
    }
    if(url.pathname==="/api/v1/regime"){
      const payload=await marketRegimePayload();res.writeHead(200);return res.end(JSON.stringify(payload));
    }
    if(url.pathname==="/api/v1/history"){
      const r=await pool.query("SELECT * FROM market_snapshots ORDER BY captured_at DESC LIMIT 500");
      res.writeHead(200);return res.end(JSON.stringify({source:"Binance",snapshots:r.rows}));
    }
    res.writeHead(404);res.end(JSON.stringify({error:"not_found"}));
  } catch(e){res.writeHead(502);res.end(JSON.stringify({error:"market_data_unavailable",source:"Binance",message:String(e)}));}
});
await initDb();
await collectSnapshot().catch(e=>state.lastErrors.initial=String(e));
setInterval(()=>collectSnapshot().catch(e=>state.lastErrors.collector=String(e)),60000);
connectSpotStream();
connectMarketStreams();
setInterval(()=>persistMarketQuotes().catch(error=>state.lastErrors.quote_persist=String(error?.message||error)),5000);
seedMarketHistory().catch(error=>{state.lastErrors.market_seed=String(error?.message||error);setTimeout(()=>seedMarketHistory().catch(e=>state.lastErrors.market_seed=String(e?.message||e)),30000);});
server.listen(PORT,"0.0.0.0",()=>console.log(`Bitrade V2 Binance multi-market collector listening on ${PORT}`));
