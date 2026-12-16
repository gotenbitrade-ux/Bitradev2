import http from "node:http";
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import pg from "pg";
import WebSocket from "ws";

const { Pool } = pg;
const PORT = Number(process.env.PORT || 8080);
const DATABASE_URL = process.env.DATABASE_URL;
const pool = DATABASE_URL ? new Pool({ connectionString: DATABASE_URL, ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false }, max: 5 }) : null;
const state = { startedAt: new Date().toISOString(), lastSpotMessageAt: null, lastSnapshotAt: null, lastErrors: {}, spotPrice: null, candles: new Map(), futures: {} };
const allowedIntervals = new Set(["1m","3m","5m","15m","30m","1h","2h","4h","6h","8h","12h","1d"]);
const binance = async (url) => { const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(`Binance HTTP ${r.status}`); return r.json(); };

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
async function saveCandle(k) {
  const values=[ "BTCUSDT", k.i, String(k.t), k.o, k.h, k.l, k.c, k.v, String(k.T), k.q, k.n ];
  await pool.query(`INSERT INTO market_candles(symbol,interval,open_time,open,high,low,close,volume,close_time,quote_volume,trades)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT(symbol,interval,open_time) DO UPDATE SET open=EXCLUDED.open,high=EXCLUDED.high,low=EXCLUDED.low,close=EXCLUDED.close,volume=EXCLUDED.volume,close_time=EXCLUDED.close_time,quote_volume=EXCLUDED.quote_volume,trades=EXCLUDED.trades,updated_at=NOW()`, values);
}
function connectSpotStream() {
  const ws = new WebSocket("wss://stream.binance.com:9443/ws/btcusdt@kline_1m/btcusdt@ticker");
  ws.on("message", async raw => {
    state.lastSpotMessageAt = new Date().toISOString();
    try {
      const msg=JSON.parse(raw.toString());
      if (msg.e === "24hrTicker") state.spotPrice={lastPrice:msg.c,priceChangePercent:msg.P,volume:msg.v,quoteVolume:msg.q};
      if (msg.e === "kline" && msg.k) { state.candles.set("1m",msg.k); if (msg.k.x && pool) await saveCandle(msg.k); }
    } catch(e) { state.lastErrors.websocket=String(e); }
  });
  ws.on("error", e => { state.lastErrors.websocket=String(e); });
  ws.on("close", () => setTimeout(connectSpotStream, 3000));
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
      rule_number, market_regime, signal_status, message, occurred_at, received_at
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
    if(url.pathname==="/health"){res.writeHead(pool?200:503);return res.end(JSON.stringify({service:"bitrade-v2-market-data",status:pool?"ok":"database_not_configured",source:"Binance",startedAt:state.startedAt,lastSpotMessageAt:state.lastSpotMessageAt,lastSnapshotAt:state.lastSnapshotAt,errors:state.lastErrors}));}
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
      let telegram={configured:false,sent:false};
      if(saved.rows[0]?.inserted) {
        try { telegram=await forwardBotNotificationToTelegram(item); }
        catch(e) { state.lastErrors.telegram=String(e.message || "telegram_delivery_failed"); telegram={configured:true,sent:false,error:"telegram_delivery_failed"}; }
      }
      res.writeHead(201);return res.end(JSON.stringify({status:"stored",notification:saved.rows[0],telegram}));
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
server.listen(PORT,"0.0.0.0",()=>console.log(`Bitrade V2 Binance collector listening on ${PORT}`));
