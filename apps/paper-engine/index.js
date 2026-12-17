"use strict";

const http = require("node:http");

const BASE_URL = (process.env.MARKET_DATA_URL || "https://bitrade-v2-market-data-production.up.railway.app").replace(/\/+$/, "");
const TOKEN = process.env.BOT_INGEST_TOKEN || "";
const PORT = Number(process.env.PORT || 8080);
const POLL_MS = Math.max(1000, Number(process.env.POLL_INTERVAL_MS || 2500));
const MARK_MS = Math.max(3000, Number(process.env.MARK_INTERVAL_MS || 5000));
const STALE_SIGNAL_MS = Math.max(30000, Number(process.env.STALE_SIGNAL_MS || 120000));
const MARKETS = [
  { key: "ETH", symbol: "ETHUSDT" },
  { key: "SOL", symbol: "SOLUSDT" },
  { key: "HYPE", symbol: "HYPEUSDT" },
  { key: "BNB", symbol: "BNBUSDT" },
  { key: "XAU", symbol: "PAXGUSDT" }
];

const cursors = new Map(MARKETS.map(market => [market.key, 0]));
const workerState = {
  startedAt: new Date().toISOString(),
  initialized: false,
  lastPollAt: null,
  lastMarkAt: null,
  lastError: null,
  lastNotificationId: null,
  processedNotifications: 0,
  openedTrades: 0,
  reversedTrades: 0
};

if (!TOKEN) {
  console.error("[paper-engine] BOT_INGEST_TOKEN is missing; refusing to start.");
  process.exit(1);
}

async function requestJson(path, options = {}) {
  const response = await fetch(BASE_URL + path, {
    ...options,
    headers: {
      accept: "application/json",
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.auth ? { authorization: "Bearer " + TOKEN } : {}),
      ...(options.headers || {})
    },
    signal: AbortSignal.timeout(12000),
    cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = data.error || data.message || ("HTTP " + response.status);
    throw new Error(path + ": " + reason);
  }
  return data;
}

async function postJson(path, body) {
  return requestJson(path, {
    method: "POST",
    auth: true,
    body: JSON.stringify(body)
  });
}

function nestedPayload(notification) {
  const root = notification?.payload && typeof notification.payload === "object" ? notification.payload : {};
  const inner = root.payload && typeof root.payload === "object" ? root.payload : {};
  const deep = inner.payload && typeof inner.payload === "object" ? inner.payload : {};
  return [notification || {}, root, inner, deep];
}

function marketForNotification(notification) {
  const candidates = nestedPayload(notification);
  for (const value of candidates) {
    const key = String(value.market_key ?? value.marketKey ?? "").trim().toUpperCase();
    if (MARKETS.some(market => market.key === key)) return MARKETS.find(market => market.key === key);
  }
  for (const value of candidates) {
    const symbol = String(value.symbol ?? value.pair ?? value.display_pair ?? value.displayPair ?? "")
      .toUpperCase().replace(/[^A-Z0-9]/g, "");
    const match = MARKETS.find(market =>
      symbol === market.symbol ||
      (market.key === "XAU" && (symbol === "XAUUSDT" || symbol === "PAXGUSDT")) ||
      symbol === market.key
    );
    if (match) return match;
  }
  return null;
}

function signalSide(notification) {
  const candidates = nestedPayload(notification);

  // Prefer the normalized direction saved on the notification record.
  // This prevents LONG/SHORT mentions in the score explanation from
  // making a valid one-sided signal ambiguous.
  for (const value of candidates) {
    const explicit = String(value.side ?? value.direction ?? value.action ?? value.position ?? "").trim().toUpperCase();
    if (/^(LONG|BUY)$/.test(explicit)) return "LONG";
    if (/^(SHORT|SELL)$/.test(explicit)) return "SHORT";
  }

  // The scanner's raw notification code is LONG_CONFIRMED / SHORT_CONFIRMED.
  for (const value of candidates) {
    const raw = String(value.signal ?? value.signal_type ?? value.signalType ?? value.event_type ?? value.eventType ?? "").trim().toUpperCase();
    const match = raw.match(/^(LONG|SHORT)(?:_|\\s|-)(?:CONFIRMED|TERKONFIRMASI(?:[_\\s-]*1)?)$/);
    if (match) return match[1];
  }

  // Fallback to a clear leading signal phrase, not every indicator mention
  // inside a long notification body.
  for (const value of candidates) {
    const message = String(value.message ?? value.text ?? value.content ?? "").toUpperCase();
    const match = message.match(/(?:^|[\\r\\n])\\s*(LONG|SHORT)(?:\\s+(?:TERKONFIRMASI\\s*1|CONFIRMED))?\\b/);
    if (match) return match[1];
  }
  return null;
}

function confirmedOne(notification, side) {
  const candidates = nestedPayload(notification);
  const statusText = candidates.flatMap(value => [
    value.signal_status, value.signalStatus, value.status, value.decision
  ]).filter(value => value !== null && value !== undefined).join(" ").toUpperCase();
  const allText = candidates.flatMap(value => [
    value.message, value.text, value.content
  ]).filter(value => value !== null && value !== undefined).join("\\n").toUpperCase();

  if (/\\b(TIDAK|BELUM|NOT|UNCONFIRMED|REJECT(?:ED)?|NONE)\\b/.test(statusText + "\\n" + allText)) return false;

  // Canonical code emitted by the current scanner and stored in raw payload.
  const canonicalCode = candidates.some(value => {
    const raw = String(value.signal ?? value.signal_type ?? value.signalType ?? value.event_type ?? value.eventType ?? "").trim().toUpperCase();
    return raw === side + "_CONFIRMED" || raw === side + "-CONFIRMED";
  });

  // Also accept the exact user-facing notification copy.
  const explicitLevelOne = new RegExp("\\\\b" + side + "\\\\s+TERKONFIRMASI\\\\s*1\\\\b").test(allText) ||
    new RegExp("\\\\b" + side + "\\\\s+CONFIRMED\\\\s*1\\\\b").test(allText);

  // CONFIRMED is the display label; the raw scanner signal carries direction
  // and confirmation state. A plain status of CONFIRMED alone is not enough.
  return canonicalCode || explicitLevelOne;
}

function signalPrice(notification) {
  for (const value of nestedPayload(notification)) {
    const candidates = [value.price, value.entry_price, value.entryPrice, value.mark_price, value.markPrice];
    for (const candidate of candidates) {
      const number = Number(candidate);
      if (Number.isFinite(number) && number > 0) return number;
    }
  }
  return null;
}

function signalRule(notification) {
  for (const value of nestedPayload(notification)) {
    const raw = Number(value.rule_number ?? value.ruleNumber ?? value.rule);
    if (Number.isInteger(raw) && raw >= 1 && raw <= 8) return raw;
  }
  return null;
}

function notificationTime(notification) {
  const raw = notification.received_at || notification.receivedAt || notification.occurred_at || notification.occurredAt;
  const value = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(value) ? new Date(value).toISOString() : new Date().toISOString();
}

function signalText(notification) {
  return String(notification.message || notification.text || notification.content || "");
}

async function readNotificationFeed(limit = 100) {
  return requestJson("/api/v1/bot/notifications?limit=" + limit);
}

async function readPortfolioState() {
  return requestJson("/api/v1/paper-trades?market=ALL&status=ALL&limit=1");
}

async function readMarketPrice(market) {
  const data = await requestJson("/api/v1/markets/" + market.key + "?interval=1m&limit=50");
  const price = Number(data?.price?.lastPrice);
  if (!Number.isFinite(price) || price <= 0) throw new Error("No live price for " + market.key);
  return price;
}

async function initializeEngines() {
  const latestFeed = await readNotificationFeed(1);
  const latestId = Number(latestFeed?.notifications?.[0]?.id || 0);
  if (!Number.isSafeInteger(latestId) || latestId < 0) throw new Error("Cannot read latest bot notification ID");

  for (const market of MARKETS) {
    const result = await postJson("/api/v1/paper-trades/initialize", {
      market_key: market.key,
      last_processed_notification_id: latestId
    });
    cursors.set(market.key, Number(result.engine.lastProcessedNotificationId || 0));
  }

  const portfolio = await readPortfolioState();
  for (const engine of portfolio.engines || []) {
    if (cursors.has(engine.marketKey)) {
      cursors.set(engine.marketKey, Number(engine.lastProcessedNotificationId || cursors.get(engine.marketKey) || 0));
    }
  }
  workerState.initialized = true;
  workerState.lastError = null;
  console.log("[paper-engine] Five isolated engines initialized; new-signal cursor:", latestId);
}

async function processNotification(notification) {
  const market = marketForNotification(notification);
  if (!market) return true;
  const id = Number(notification.id);
  if (!Number.isSafeInteger(id) || id <= (cursors.get(market.key) || 0)) return true;

  const side = signalSide(notification);
  const confirmed = side ? confirmedOne(notification, side) : false;
  const receivedAt = notificationTime(notification);
  const ageMs = Date.now() - new Date(receivedAt).getTime();
  const fresh = ageMs >= -30000 && ageMs <= STALE_SIGNAL_MS;
  const eligible = Boolean(confirmed && fresh);
  let price = eligible ? signalPrice(notification) : null;
  if (eligible && !price) {
    try {
      price = await readMarketPrice(market);
    } catch (error) {
      console.warn("[paper-engine] Cannot price signal", id, market.key, error.message);
    }
    // Keep the notification unprocessed while it is fresh. The next poll retries
    // the market-price lookup rather than consuming a valid confirmed-1 signal.
    if (!price) return false;
  }

  const response = await postJson("/api/v1/paper-trades/process-signal", {
    notification_id: id,
    market_key: market.key,
    eligible: Boolean(eligible && price),
    side: eligible ? side : null,
    price: eligible ? price : null,
    signal_status: notification.signal_status || notification.signalStatus || "",
    message: signalText(notification),
    rule_number: signalRule(notification),
    occurred_at: notification.occurred_at || notification.occurredAt || receivedAt,
    skip_reason: !fresh
      ? "Stale confirmed-1 notification ignored"
      : !confirmed
        ? "Not LONG/SHORT TERKONFIRMASI 1"
        : !price
          ? "Confirmed-1 signal skipped: price unavailable"
          : ""
  });

  cursors.set(market.key, id);
  workerState.lastNotificationId = id;
  workerState.processedNotifications += 1;
  if (response.status === "opened") workerState.openedTrades += 1;
  if (response.closedTrade && response.openedTrade) workerState.reversedTrades += 1;
  if (response.status !== "duplicate" && response.status !== "ignored") {
    console.log("[paper-engine] notification", id, market.key, response.status, response.side || side || "INFO");
  }
  return true;
}

async function pollSignals() {
  const feed = await readNotificationFeed(100);
  const notifications = Array.isArray(feed.notifications) ? feed.notifications.slice() : [];
  notifications.sort((a, b) => Number(a.id) - Number(b.id));
  const deferredMarkets = new Set();
  for (const notification of notifications) {
    const market = marketForNotification(notification);
    if (market && deferredMarkets.has(market.key)) continue;
    const completed = await processNotification(notification);
    if (completed === false && market) deferredMarkets.add(market.key);
  }
  workerState.lastPollAt = new Date().toISOString();
}

async function updateMarketMarks() {
  const outcomes = await Promise.allSettled(MARKETS.map(async market => {
    const markPrice = await readMarketPrice(market);
    return postJson("/api/v1/paper-trades/mark", {
      market_key: market.key,
      mark_price: markPrice
    });
  }));
  const errors = outcomes.filter(item => item.status === "rejected");
  if (errors.length) {
    for (const item of errors) console.warn("[paper-engine] Mark update failed:", item.reason?.message || item.reason);
  }
  workerState.lastMarkAt = new Date().toISOString();
}

let busy = false;
let lastMarkRun = 0;
async function runCycle() {
  if (busy) return;
  busy = true;
  try {
    if (!workerState.initialized) await initializeEngines();
    await pollSignals();
    if (Date.now() - lastMarkRun >= MARK_MS) {
      await updateMarketMarks();
      lastMarkRun = Date.now();
    }
    workerState.lastError = null;
  } catch (error) {
    workerState.lastError = String(error?.message || error);
    console.error("[paper-engine] Cycle failed:", workerState.lastError);
  } finally {
    busy = false;
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    const healthy = workerState.initialized && !workerState.lastError;
    res.writeHead(healthy ? 200 : 503, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify({
      service: "bitrade-v2-paper-engine",
      status: healthy ? "ok" : workerState.initialized ? "degraded" : "initializing",
      markets: MARKETS.map(market => ({
        market: market.key,
        engineId: "bitrade-auto-paper-" + market.key.toLowerCase(),
        startingBalanceUsdt: 500,
        leverage: 10,
        lastProcessedNotificationId: cursors.get(market.key) || 0
      })),
      worker: workerState
    }));
    return;
  }
  res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ error: "not_found" }));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("[paper-engine] listening on", PORT, "for", MARKETS.map(market => market.key).join(", "));
  runCycle();
  setInterval(runCycle, POLL_MS);
});

process.on("SIGTERM", () => {
  console.log("[paper-engine] SIGTERM received; closing HTTP server.");
  server.close(() => process.exit(0));
});
process.on("SIGINT", () => {
  console.log("[paper-engine] SIGINT received; closing HTTP server.");
  server.close(() => process.exit(0));
});
