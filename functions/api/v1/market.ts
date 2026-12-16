type BinanceKline = [number,string,string,string,string,string,number,string,number,string,string,string];
type BinanceResult = {
  source: "Binance";
  symbol: "BTCUSDT";
  interval: string;
  updatedAt: string;
  price: Record<string, unknown> | null;
  candles: BinanceKline[];
  futures: {
    premiumIndex: Record<string, unknown> | null;
    openInterest: Record<string, unknown> | null;
    openInterestHistory: Record<string, unknown>[] | null;
    globalLongShortAccountRatio: Record<string, unknown>[] | null;
  };
  dataStatus: Record<string, "ok" | "error">;
  errors: Record<string, string | null>;
};

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store, max-age=0" }
});

async function binanceJson<T>(url: string): Promise<T> {
  const result = await fetch(url, { headers: { accept: "application/json" } });
  if (!result.ok) throw new Error(`Binance HTTP ${result.status}`);
  return await result.json() as T;
}

export async function onRequest({ request }: { request: Request }): Promise<Response> {
  if (request.method !== "GET") return response({ error: "method_not_allowed" }, 405);
  const url = new URL(request.url);
  const symbol = (url.searchParams.get("symbol") || "BTCUSDT").toUpperCase();
  const interval = url.searchParams.get("interval") || "15m";
  const allowedIntervals = new Set(["1m","3m","5m","15m","30m","1h","2h","4h","6h","8h","12h","1d"]);
  const requestedLimit = Number(url.searchParams.get("limit") || 150);
  const limit = Math.min(500, Math.max(50, requestedLimit));
  if (symbol !== "BTCUSDT" || !allowedIntervals.has(interval) || !Number.isFinite(requestedLimit)) {
    return response({ error: "invalid_parameters", message: "Only BTCUSDT and supported Binance intervals are enabled." }, 400);
  }
  const period = interval === "1m" ? "5m" : interval;
  const spot = "https://api.binance.com";
  const futures = "https://fapi.binance.com";
  const tasks = await Promise.allSettled([
    binanceJson<BinanceKline[]>(`${spot}/api/v3/klines?symbol=BTCUSDT&interval=${interval}&limit=${limit}`),
    binanceJson<Record<string, unknown>>(`${spot}/api/v3/ticker/24hr?symbol=BTCUSDT`),
    binanceJson<Record<string, unknown>>(`${futures}/fapi/v1/premiumIndex?symbol=BTCUSDT`),
    binanceJson<Record<string, unknown>>(`${futures}/fapi/v1/openInterest?symbol=BTCUSDT`),
    binanceJson<Record<string, unknown>[]>(`${futures}/futures/data/openInterestHist?symbol=BTCUSDT&period=${period}&limit=100`),
    binanceJson<Record<string, unknown>[]>(`${futures}/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=${period}&limit=100`)
  ]);
  const value = <T,>(index: number): T | null => tasks[index].status === "fulfilled" ? tasks[index].value as T : null;
  const error = (index: number): string | null => tasks[index].status === "rejected"
    ? String(tasks[index].reason instanceof Error ? tasks[index].reason.message : tasks[index].reason)
    : null;
  const candles = value<BinanceKline[]>(0);
  if (!candles) return response({
    error: "binance_market_unavailable",
    source: "Binance",
    message: error(0) || "Binance Spot klines unavailable",
    updatedAt: new Date().toISOString()
  }, 502);

  const result: BinanceResult = {
    source: "Binance",
    symbol: "BTCUSDT",
    interval,
    updatedAt: new Date().toISOString(),
    price: value<Record<string, unknown>>(1),
    candles,
    futures: {
      premiumIndex: value<Record<string, unknown>>(2),
      openInterest: value<Record<string, unknown>>(3),
      openInterestHistory: value<Record<string, unknown>[]>(4),
      globalLongShortAccountRatio: value<Record<string, unknown>[]>(5)
    },
    dataStatus: {
      spotKlines: "ok",
      spot24hTicker: error(1) ? "error" : "ok",
      futuresPremiumIndex: error(2) ? "error" : "ok",
      futuresOpenInterest: error(3) ? "error" : "ok",
      futuresOpenInterestHistory: error(4) ? "error" : "ok",
      futuresLongShortRatio: error(5) ? "error" : "ok"
    },
    errors: {
      spot24hTicker: error(1),
      futuresPremiumIndex: error(2),
      futuresOpenInterest: error(3),
      futuresOpenInterestHistory: error(4),
      futuresLongShortRatio: error(5)
    }
  };
  return response(result);
}
