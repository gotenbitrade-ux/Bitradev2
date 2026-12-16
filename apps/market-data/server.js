import http from "node:http";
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
    ["premium", "https://fapi.binance.com/fapi/v1/premiumIndex?symbol=BTCUSDT"],
    ["oi", "https://fapi.binance.com/fapi/v1/openInterest?symbol=BTCUSDT"],
    ["oiHist", "https://fapi.binance.com/futures/data/openInterestHist?symbol=BTCUSDT&period=5m&limit=2"],
    ["ratio", "https://fapi.binance.com/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=5m&limit=2"]
  ];
  const results = await Promise.allSettled(endpoints.map(([,url])=>binance(url)));
  const data={};
  results.forEach((r,i)=>{ const key=endpoints[i][0]; if(r.status==="fulfilled"){data[key]=r.value; delete state.lastErrors[key];} else {state.lastErrors[key]=String(r.reason);} });
  if(data.ticker) state.spotPrice={lastPrice:data.ticker.lastPrice,priceChangePercent:data.ticker.priceChangePercent,volume:data.ticker.volume,quoteVolume:data.ticker.quoteVolume};
  state.futures={
    premiumIndex:data.premium||null, openInterest:data.oi||null,
    openInterestHistory:data.oiHist||null, globalLongShortAccountRatio:data.ratio||null
  };
  state.lastSnapshotAt=new Date().toISOString();
  if(pool && data.ticker) {
    const oiHist=data.oiHist?.[0], ratio=data.ratio?.[0], prem=data.premium, oi=data.oi;
    await pool.query(`INSERT INTO market_snapshots(spot_price,price_change_percent,spot_volume,quote_volume,open_interest,open_interest_value,funding_rate,mark_price,long_short_ratio,long_account,short_account)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [data.ticker.lastPrice,data.ticker.priceChangePercent,data.ticker.volume,data.ticker.quoteVolume,oi?.openInterest,oiHist?.sumOpenInterestValue,prem?.lastFundingRate,prem?.markPrice,ratio?.longShortRatio,ratio?.longAccount,ratio?.shortAccount]);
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
      futuresPremiumIndex:state.futures.premiumIndex?"ok":"error",
      futuresOpenInterest:state.futures.openInterest?"ok":"error",
      futuresOpenInterestHistory:state.futures.openInterestHistory?"ok":"error",
      futuresLongShortRatio:state.futures.globalLongShortAccountRatio?"ok":"error"
    }, errors:state.lastErrors };
}
const server=http.createServer(async(req,res)=>{
  res.setHeader("content-type","application/json; charset=utf-8");
  res.setHeader("cache-control","no-store");
  res.setHeader("access-control-allow-origin","*");
  if(req.method==="OPTIONS"){res.writeHead(204,{"access-control-allow-methods":"GET, OPTIONS"});return res.end();}
  const url=new URL(req.url,"http://localhost");
  try {
    if(url.pathname==="/health"){res.writeHead(pool?200:503);return res.end(JSON.stringify({service:"bitrade-v2-market-data",status:pool?"ok":"database_not_configured",source:"Binance",startedAt:state.startedAt,lastSpotMessageAt:state.lastSpotMessageAt,lastSnapshotAt:state.lastSnapshotAt,errors:state.lastErrors}));}
    if(url.pathname==="/api/v1/market"){
      const interval=url.searchParams.get("interval")||"15m",limit=Math.min(500,Math.max(50,Number(url.searchParams.get("limit")||150)));
      if(!allowedIntervals.has(interval)||!Number.isFinite(limit)){res.writeHead(400);return res.end(JSON.stringify({error:"invalid_parameters"}));}
      const payload=await marketPayload(interval,limit);res.writeHead(200);return res.end(JSON.stringify(payload));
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
