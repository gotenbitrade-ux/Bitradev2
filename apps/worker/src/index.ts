export interface Env {
  APP_ENV: string;
  TRADING_MODE: "paper";
  DB: D1Database;
}

const json = (data: unknown, status = 200, origin = ""): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Content-Type"
    }
  });

const allowedOrigin = (origin: string): string => {
  try {
    const host = new URL(origin).hostname;
    if (host === "bitrade.homes" || host === "www.bitrade.homes" || host.endsWith(".bitrade-v2-landing.pages.dev")) return origin;
  } catch { /* invalid origin */ }
  return "";
};

const binanceJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url, { headers: { "accept": "application/json" }, cf: { cacheTtl: 0, cacheEverything: false } });
  if (!response.ok) throw new Error(`Binance HTTP ${response.status}`);
  return await response.json() as T;
};

const periodFor = (interval: string): string => {
  if (interval === "1m") return "5m";
  if (interval === "5m" || interval === "15m" || interval === "30m" || interval === "1h" || interval === "2h" || interval === "4h" || interval === "6h" || interval === "8h" || interval === "12h" || interval === "1d") return interval;
  return "15m";
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = allowedOrigin(request.headers.get("Origin") || "");
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "Content-Type",
        "access-control-max-age": "86400",
        "vary": "Origin"
      }});
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return json({ service: "bitrade-v2-api", status: "ok", environment: env.APP_ENV, tradingMode: env.TRADING_MODE, liveTradingEnabled: false }, 200, origin);
    }

    if (request.method === "GET" && url.pathname === "/api/v1/status") {
      let database = "unavailable";
      try { await env.DB.prepare("SELECT 1 AS ok").first(); database = "connected"; }
      catch { database = "not_configured"; }
      return json({ service: "bitrade-v2-api", version: "v1", tradingMode: env.TRADING_MODE, liveTradingEnabled: false, database }, 200, origin);
    }

    if (request.method === "GET" && url.pathname === "/api/v1/market") {
      const symbol = (url.searchParams.get("symbol") || "BTCUSDT").toUpperCase();
      const interval = url.searchParams.get("interval") || "15m";
      const allowedIntervals = new Set(["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "8h", "12h", "1d"]);
      const limit = Math.min(500, Math.max(50, Number(url.searchParams.get("limit") || 150)));
      if (symbol !== "BTCUSDT" || !allowedIntervals.has(interval) || !Number.isFinite(limit)) {
        return json({ error: "invalid_parameters", message: "Only BTCUSDT and supported Binance intervals are enabled." }, 400, origin);
      }
      const period = periodFor(interval);
      const spotBase = "https://api.binance.com";
      const futuresBase = "https://fapi.binance.com";
      const tasks = await Promise.allSettled([
        binanceJson<unknown[]>(`${spotBase}/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`),
        binanceJson<Record<string, unknown>>(`${spotBase}/api/v3/ticker/24hr?symbol=BTCUSDT`),
        binanceJson<Record<string, unknown>>(`${futuresBase}/fapi/v1/premiumIndex?symbol=BTCUSDT`),
        binanceJson<Record<string, unknown>>(`${futuresBase}/fapi/v1/openInterest?symbol=BTCUSDT`),
        binanceJson<unknown[]>(`${futuresBase}/futures/data/openInterestHist?symbol=BTCUSDT&period=${period}&limit=100`),
        binanceJson<unknown[]>(`${futuresBase}/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=${period}&limit=100`)
      ]);
      const value = <T,>(index: number): T | null => tasks[index].status === "fulfilled" ? tasks[index].value as T : null;
      const error = (index: number): string | null => tasks[index].status === "rejected" ? String(tasks[index].reason instanceof Error ? tasks[index].reason.message : tasks[index].reason) : null;
      const klines = value<unknown[]>(0);
      if (!klines) return json({ error: "binance_market_unavailable", source: "Binance", message: error(0) || "Binance spot klines unavailable", updatedAt: new Date().toISOString() }, 502, origin);
      return json({
        source: "Binance",
        symbol,
        interval,
        updatedAt: new Date().toISOString(),
        price: value<Record<string, unknown>>(1),
        candles: klines,
        futures: {
          premiumIndex: value<Record<string, unknown>>(2),
          openInterest: value<Record<string, unknown>>(3),
          openInterestHistory: value<unknown[]>(4),
          globalLongShortAccountRatio: value<unknown[]>(5)
        },
        dataStatus: {
          spotKlines: "ok",
          spot24hTicker: error(1) ? "error" : "ok",
          futuresPremiumIndex: error(2) ? "error" : "ok",
          futuresOpenInterest: error(3) ? "error" : "ok",
          futuresOpenInterestHistory: error(4) ? "error" : "ok",
          futuresLongShortRatio: error(5) ? "error" : "ok"
        },
        errors: { spot24hTicker: error(1), futuresPremiumIndex: error(2), futuresOpenInterest: error(3), futuresOpenInterestHistory: error(4), futuresLongShortRatio: error(5) }
      }, 200, origin);
    }

    return json({ error: "not_found", message: "Route not found in Bitrade V2 API." }, 404, origin);
  }
};
