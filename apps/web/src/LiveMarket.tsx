import { useEffect, useMemo, useState } from "react";

type Candle = [number, string, string, string, string, string, number, string, number, string, string, string];
type MarketPayload = {
  source: "Binance";
  symbol: string;
  interval: string;
  updatedAt: string;
  trends?: { spotVolume?: "up" | "down" | "flat" | "unknown" };
  price: { lastPrice?: string; priceChangePercent?: string; volume?: string; quoteVolume?: string } | null;
  candles: Candle[];
  futures: {
    premiumIndex: { lastFundingRate?: string; nextFundingTime?: number; markPrice?: string } | null;
    openInterest: { openInterest?: string; time?: number } | null;
    openInterestHistory: { sumOpenInterest?: string; sumOpenInterestValue?: string; timestamp?: number }[] | null;
    oiTrend24h?: { status: "ok" | "unavailable"; direction: "up" | "down" | "flat" | "unknown"; changePercent: number | null; startTimestamp: number | null; endTimestamp: number | null; sampleCount: number; spanHours: number | null };
    globalLongShortAccountRatio: { longShortRatio?: string; longAccount?: string; shortAccount?: string; timestamp?: number }[] | null;
  };
  dataStatus: Record<string, "ok" | "error">;
  errors: Record<string, string | null>;
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "https://bitrade-v2-market-data-production.up.railway.app").replace(/\/$/, "");
const INTERVALS = ["5m", "15m", "1h", "4h", "1d"];

const number = (value?: string | number | null, digits = 2) => {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits }) : "—";
};
const compact = (value?: string | number | null) => {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);
};
const time = (value?: number) => value ? new Date(value).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "medium" }) : "—";

function CandleChart({ candles }: { candles: Candle[] }) {
  const points = useMemo(() => {
    const width = 1000, chartHeight = 330, volumeHeight = 80, top = 12;
    const lows = candles.map(c => Number(c[3])).filter(Number.isFinite);
    const highs = candles.map(c => Number(c[2])).filter(Number.isFinite);
    const volumes = candles.map(c => Number(c[5])).filter(Number.isFinite);
    const min = Math.min(...lows), max = Math.max(...highs), maxVol = Math.max(...volumes, 1);
    const range = Math.max(max - min, 0.000001);
    const step = width / Math.max(candles.length, 1);
    return candles.map((c, i) => {
      const open=Number(c[1]), high=Number(c[2]), low=Number(c[3]), close=Number(c[4]), vol=Number(c[5]);
      const y=(v:number)=>top+(max-v)/range*chartHeight;
      const up=close>=open;
      return { x:i*step+step/2, bodyY:Math.min(y(open),y(close)), bodyH:Math.max(2,Math.abs(y(open)-y(close))), highY:y(high), lowY:y(low), color:up?"#28c58b":"#e36c70", volY:chartHeight+top+volumeHeight*(1-vol/maxVol), volH:volumeHeight*vol/maxVol, width:Math.max(2,step*.58), time:Number(c[0]) };
    });
  }, [candles]);
  if (!candles.length) return <div className="market-chart-empty">Candlestick belum tersedia dari Binance.</div>;
  return <div className="market-chart-scroll"><svg className="market-candles" viewBox="0 0 1000 440" role="img" aria-label="Grafik candlestick BTCUSDT dari Binance">
    {[0,1,2,3,4].map(i=><line key={i} x1="0" x2="1000" y1={12+i*82.5} y2={12+i*82.5} stroke="#26323c" strokeDasharray="4 7"/>)}
    {points.map((p,i)=><g key={p.time}><line x1={p.x} x2={p.x} y1={p.highY} y2={p.lowY} stroke={p.color} strokeWidth="2"/><rect x={p.x-p.width/2} y={p.bodyY} width={p.width} height={p.bodyH} rx="1" fill={p.color}/><rect x={p.x-p.width/2} y={p.volY} width={p.width} height={p.volH} fill={p.color} opacity=".55"/></g>)}
    <line x1="0" x2="1000" y1="355" y2="355" stroke="#35414b"/>
  </svg></div>;
}

function Metric({ label, value, detail, status, tone = "neutral" }: { label: string; value: string; detail: string; status: string; tone?: "positive" | "negative" | "neutral" }) {
  return <article className="market-metric"><div className="market-metric-head"><span>{label}</span><i className={status==="ok"?"metric-ok":"metric-error"}>{status==="ok"?"BINANCE":"UNAVAILABLE"}</i></div><strong className={tone}>{value}</strong><small>{detail}</small></article>;
}

export default function LiveMarket({ onBack, onNavigate }: { onBack: () => void; onNavigate: (page: "market" | "rules" | "news" | "status" | "bot") => void }) {
  const [interval, setIntervalValue] = useState("15m");
  const [data, setData] = useState<MarketPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const endpoint = `${API_BASE}/api/v1/market?symbol=BTCUSDT&interval=${interval}&limit=150`;
        const response = await fetch(endpoint, { cache: "no-store" });
        if (!response.ok) throw new Error(`API Bitrade: HTTP ${response.status}`);
        const payload = await response.json() as MarketPayload;
        if (!active) return;
        setData(payload); setError(""); setLastUpdated(Date.now());
      } catch (e) {
        if (!active) return;
        setError(e instanceof Error ? e.message : "Gagal mengambil data Binance.");
      } finally { if (active) setLoading(false); }
    };
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [interval, refreshKey]);

  const candles = data?.candles || [];
  const latestCandle = candles[candles.length-1];
  const price = data?.price?.lastPrice || latestCandle?.[4] || null;
  const change = data?.price?.priceChangePercent;
  const oi = data?.futures.openInterest;
  const oiQuantity = Number(oi?.openInterest);
  const oiMarkPrice = Number(data?.futures.premiumIndex?.markPrice);
  const oiUsdValue = Number.isFinite(oiQuantity) && oiQuantity > 0 && Number.isFinite(oiMarkPrice) && oiMarkPrice > 0
    ? oiQuantity * oiMarkPrice : null;
  const oiTrend = data?.futures.oiTrend24h;
  const oiTone = oiTrend?.status === "ok"
    ? (oiTrend.direction === "up" ? "positive" : oiTrend.direction === "down" ? "negative" : "neutral")
    : "neutral";
  const oiDetail = oiTrend?.status === "ok" && oiTrend.changePercent !== null
    ? "$" + compact(oiUsdValue) + " estimated · " + (oiTrend.changePercent > 0 ? "+" : "") + number(oiTrend.changePercent,2) + "% (24h) · " + oiTrend.sampleCount + " hourly points"
    : "USD value " + (oiUsdValue ? "$" + compact(oiUsdValue) : "unavailable") + " · 24h OI trend unavailable (insufficient hourly history)";
  const funding = data?.futures.premiumIndex?.lastFundingRate;
  const ratioHistory = data?.futures.globalLongShortAccountRatio || [];
  const ratio = ratioHistory.at(-1);
  const ratioPrevious = ratioHistory.at(-2);
  const ratioTone = ratio?.longShortRatio !== undefined
    ? (Number(ratio.longShortRatio) > 1 ? "positive" : Number(ratio.longShortRatio) < 1 ? "negative" : "neutral")
    : "neutral";
  const marketTone = Number(change) > 0 ? "positive" : Number(change) < 0 ? "negative" : "neutral";
  const fundingTone = funding !== undefined && Number(funding) > 0 ? "positive" : funding !== undefined && Number(funding) < 0 ? "negative" : "neutral";
  const candleStatus = data?.dataStatus.spotKlines || "error";

  return <main className="site live-market-page">
    <header className="header live-market-header workspace-header">
      <a href="#home" className="brand" aria-label="Bitrade home" onClick={e=>{e.preventDefault();onBack();}}><span className="live-brand-wordmark">Bitrade</span></a>
      <nav className="workspace-nav" aria-label="Navigasi trading">
        <button className="workspace-nav-link active" onClick={() => onNavigate("market")}>Live Market</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("rules")}>8 Rule Strategy</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("news")}>News</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("status")}>Status</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("bot")}>Bot</button>
      </nav>
      <button className="live-market-back workspace-home" onClick={onBack}>← Home</button>
    </header>
    <section className="live-market-content live-market-dashboard">
      {error && <div className="market-alert">{error}</div>}
      <div className="market-price-row"><div><small>BTC/USDT LAST PRICE · BINANCE SPOT</small><strong className={marketTone}>{price?"$"+number(price,2):"—"}</strong><span className={Number(change)>=0?"positive":"negative"}>{change!==undefined?number(change,2)+"% (24h)":"24h change unavailable"}</span></div><div className="market-update">Last API update<br/><b>{lastUpdated?new Date(lastUpdated).toLocaleTimeString("id-ID"):"—"}</b><button onClick={()=>{setLoading(true);setRefreshKey(v=>v+1);}}>Refresh now</button></div></div>
      <div className="market-metrics-grid">
        <Metric label="Open Interest · Binance Futures" value={Number.isFinite(oiQuantity)&&oiQuantity>0?number(oiQuantity,2)+" BTC":"—"} detail={oiDetail+(oi?.time?" · Live "+time(oi.time):"")} status={data?.dataStatus.futuresOpenInterest||"error"} tone={oiTone}/>
        <Metric label="Funding Rate" value={funding!==undefined?number(Number(funding)*100,4)+"%":"—"} detail={data?.futures.premiumIndex?.nextFundingTime?"Next funding · "+time(data.futures.premiumIndex.nextFundingTime):"Binance USDⓈ-M perpetual"} status={data?.dataStatus.futuresPremiumIndex||"error"} tone={fundingTone}/>
        <Metric label="Global Long / Short Ratio" value={ratio?.longShortRatio?number(ratio.longShortRatio,3):"—"} detail={ratio?(`Long ${number(Number(ratio.longAccount)*100,1)}% · Short ${number(Number(ratio.shortAccount)*100,1)}% · ${time(ratio.timestamp)}`):"Binance Futures accounts"} status={data?.dataStatus.futuresLongShortRatio||"error"} tone={ratioTone}/>
        <Metric label="Spot Volume · 24h" value={data?.price?.volume?compact(data.price.volume)+" BTC":"—"} detail={data?.price?.quoteVolume?"Quote volume · $"+compact(data.price.quoteVolume):"Binance Spot ticker"} status={data?.dataStatus.spot24hTicker||"error"} tone={data?.trends?.spotVolume==="up"?"positive":data?.trends?.spotVolume==="down"?"negative":"neutral"}/>
      </div>
      <section className="market-chart-panel">
        <div className="market-chart-heading"><div><h2>BTC/USDT Chart</h2><span>Binance Spot · Candlestick + Volume</span></div><div className="market-intervals">{INTERVALS.map(v=><button key={v} className={interval===v?"selected":""} onClick={()=>setIntervalValue(v)}>{v}</button>)}</div></div>
        <CandleChart candles={candles}/>
        <div className="market-chart-foot"><span>Volume · BTC</span><span>{candles.length?candles.length+" candles loaded":"No candles"}</span><span>Source: Binance</span></div>
      </section>
      <div className="market-source-note"><b>Source policy:</b> seluruh angka dan candle pada halaman ini hanya diminta dari endpoint resmi Binance. Spot chart/volume berasal dari Binance Spot; OI, funding, dan long/short ratio berasal dari Binance USDⓈ-M Futures. Setiap metrik dapat gagal secara terpisah; tidak ada fallback ke bursa lain.</div>
      <div className="market-footer-status">{loading?"Memuat data Binance…":error?"Koneksi API belum tersedia":`Diperbarui ${lastUpdated?new Date(lastUpdated).toLocaleTimeString("id-ID"):"—"} · Auto refresh 15 detik`} · {candleStatus==="ok"?"Candles OK":"Candles unavailable"}</div>
    </section>
  </main>;
}
