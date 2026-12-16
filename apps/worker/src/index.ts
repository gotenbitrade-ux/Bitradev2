export interface Env {
  APP_ENV: string;
  TRADING_MODE: "paper";
  DB: D1Database;
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        service: "bitrade-v2-api",
        status: "ok",
        environment: env.APP_ENV,
        tradingMode: env.TRADING_MODE,
        liveTradingEnabled: false
      });
    }

    if (request.method === "GET" && url.pathname === "/api/v1/status") {
      let database = "unavailable";
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        database = "connected";
      } catch {
        database = "not_configured";
      }
      return json({
        service: "bitrade-v2-api",
        version: "v1",
        tradingMode: env.TRADING_MODE,
        liveTradingEnabled: false,
        database
      });
    }

    return json({ error: "not_found", message: "Route not found in Bitrade V2 API." }, 404);
  }
};
