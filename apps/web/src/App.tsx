import { useEffect, useMemo, useState } from "react";

type FeatureIconName = "bolt" | "layers" | "chart" | "shield";
type MarketKey = "ETH" | "SOL" | "HYPE" | "BNB" | "XAU";
type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number; closeTime?: number; isClosed?: boolean };
type MarketQuote = { lastPrice: string | number; priceChangePercent?: string | number; highPrice?: string | number; lowPrice?: string | number; quoteVolume?: string | number; volume?: string | number };
type MarketPayload = { key: MarketKey; name: string; displayPair: string; symbol: string; interval: string; updatedAt: string; status: "live" | "stale"; price: MarketQuote | null; candles: Candle[] };

const MARKET_DATA_URL = "https://bitrade-v2-market-data-production.up.railway.app";
const markets: { key: MarketKey; name: string; pair: string }[] = [
  { key: "ETH", name: "Ethereum", pair: "ETH/USDT" },
  { key: "SOL", name: "Solana", pair: "SOL/USDT" },
  { key: "HYPE", name: "Hyperliquid", pair: "HYPE/USDT" },
  { key: "BNB", name: "BNB", pair: "BNB/USDT" },
  { key: "XAU", name: "Gold", pair: "PAXG/USDT" },
];
const intervals = ["1m", "5m", "15m", "1h", "4h", "1d"];
const features: { title: string; description: string; icon: FeatureIconName }[] = [
  { title: "Multi-Market", description: "ETH, SOL, HYPE, BNB, dan XAU dalam satu platform", icon: "bolt" },
  { title: "Auto Paper Trade", description: "Simulasi trading otomatis berbasis strategi", icon: "layers" },
  { title: "Jurnal & Statistik", description: "Pantau performa dan evaluasi strategi", icon: "chart" },
  { title: "Aman & Fleksibel", description: "Uji strategi tanpa risiko modal nyata", icon: "shield" },
];

function BrandMark() {
  return <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true"><path d="M5 5h23.3C38.5 5 44 9.1 44 16c0 4.2-2.2 7.2-6.1 9 5.1 1.5 7.8 5 7.8 9.7C45.7 42 39.8 47 29.2 47H5V5Zm10 8v8h13.1c3.8 0 5.7-1.3 5.7-4s-1.9-4-5.7-4H15Zm0 16v9h14.3c4.2 0 6.1-1.5 6.1-4.5S33.5 29 29.3 29H15Z" fill="currentColor" /></svg>;
}
function ArrowIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7" /></svg>;
}
function FeatureIcon({ name }: { name: FeatureIconName }) {
  const common = { viewBox: "0 0 32 32", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  switch (name) {
    case "bolt": return <svg {...common}><path d="M18.5 2.8 7 17h8l-1.5 12.2L25 14h-8l1.5-11.2Z" /></svg>;
    case "layers": return <svg {...common}><path d="m16 3 12 6.5L16 16 4 9.5 16 3Z" /><path d="m4 16 12 6.5L28 16M4 22.5 16 29l12-6.5" /></svg>;
    case "chart": return <svg {...common}><path d="M5 27V18h6v9M14 27V11h6v16M23 27V4h6v23" /></svg>;
    case "shield": return <svg {...common}><path d="M16 3 27 7v8.2c0 6.2-4.5 10.8-11 13.8C9.5 26 5 21.4 5 15.2V7l11-4Z" /><path d="m11.5 15.8 3.1 3.1 6.2-6.4" /></svg>;
  }
}
function SiteHeader({ marketPage = false }: { marketPage?: boolean }) {
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="BITRADE.HOMES home"><BrandMark /><span className="brand-name"><strong>BITRADE</strong><span>.HOMES</span></span></a>
      <nav className="primary-nav" aria-label="Navigasi utama">
        <a className={"nav-link " + (!marketPage ? "active" : "")} href="/">Home</a>
        <a className={"nav-link " + (marketPage ? "active" : "")} href="/markets">Markets</a>
        <a className="nav-link" href="/#features">Fitur</a>
        <a className="nav-link" href="/#about">Tentang</a>
      </nav>
      <a className="header-cta" href={marketPage ? "/" : "/markets"}>{marketPage ? "Kembali ke Home" : "Mulai Sekarang"}</a>
    </header>
  );
}
function HomePage() {
  return (
    <div className="page-shell" id="home">
      <SiteHeader />
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">AUTOMATED MULTI-MARKET PAPER TRADING</p>
            <h1 id="hero-title">One Platform.<br />Five Markets.<br /><span>Automated Paper Trading.</span></h1>
            <p className="hero-description">Uji dan kembangkan strategi trading otomatis secara aman melalui paper trading di ETH, SOL, HYPE, BNB, dan XAU dalam satu platform yang sederhana, cepat, dan profesional.</p>
            <a className="primary-cta" href="/markets">Mulai Paper Trading<span className="cta-arrow"><ArrowIcon /></span></a>
          </div>
          <div className="hero-art"><img src="/market-tiles.webp" alt="Lima market yang tersedia di BITRADE.HOMES: ETH, SOL, HYPE, BNB, dan XAU" fetchPriority="high" /></div>
        </section>
        <section className="features" id="features" aria-label="Keunggulan BITRADE.HOMES">
          {features.map(feature => <article className="feature-item" key={feature.title}><span className="feature-icon"><FeatureIcon name={feature.icon} /></span><span className="feature-copy"><strong>{feature.title}</strong><span>{feature.description}</span></span></article>)}
        </section>
      </main>
      <footer className="site-footer" id="about"><a className="footer-brand" href="/"><BrandMark /><span>BITRADE.HOMES</span></a><span>Automated Paper Trading · ETH · SOL · HYPE · BNB · XAU</span></footer>
    </div>
  );
}
function formatPrice(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  const digits = number >= 100 ? 2 : number >= 1 ? 3 : 6;
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: digits }).format(number);
}
function formatCompact(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(number);
}
function formatCandleTime(seconds: number, interval: string) {
  const date = new Date(seconds * 1000);
  return interval === "1d" ? date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
function CandleChart({ candles, interval }: { candles: Candle[]; interval: string }) {
  const width = 1100, height = 450, left = 22, right = 92, top = 24, priceBottom = 322, volumeTop = 344, volumeBottom = 408;
  const chartWidth = width - left - right;
  const data = candles.slice(-180);
  if (!data.length) return <div className="chart-empty">Belum ada candle yang tersimpan untuk market ini.</div>;
  const minPrice = Math.min(...data.map(c => c.low));
  const maxPrice = Math.max(...data.map(c => c.high));
  const span = Math.max(maxPrice - minPrice, Math.max(maxPrice * 0.001, 0.000001));
  const paddedMin = minPrice - span * 0.08, paddedMax = maxPrice + span * 0.08;
  const y = (price: number) => top + ((paddedMax - price) / (paddedMax - paddedMin)) * (priceBottom - top);
  const maxVolume = Math.max(1, ...data.map(c => c.volume || 0));
  const step = chartWidth / Math.max(data.length, 1);
  const bodyWidth = Math.max(2, Math.min(7, step * 0.66));
  const gridValues = Array.from({ length: 5 }, (_, index) => paddedMax - ((paddedMax - paddedMin) * index) / 4);
  const xLabels = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
    const index = Math.min(Math.max(Math.round((data.length - 1) * ratio), 0), Math.max(data.length - 1, 0));
    return data[index] ? { x: left + step * (index + 0.5), text: formatCandleTime(data[index].time, interval) } : null;
  }).filter(Boolean) as { x: number; text: string }[];
  const last = data[data.length - 1], lastY = y(last.close);
  return (
    <svg className="candlestick-chart" viewBox={"0 0 " + width + " " + height} role="img" aria-label={"Candlestick " + interval + " " + data.length + " candle"}>
      {gridValues.map((price, index) => <g key={"grid-" + index}><line x1={left} x2={width - right + 4} y1={y(price)} y2={y(price)} className="chart-grid" /><text x={width - right + 13} y={y(price) + 4} className="chart-axis-label">{formatPrice(price)}</text></g>)}
      <line x1={left} x2={width - right + 4} y1={volumeTop - 10} y2={volumeTop - 10} className="chart-separator" />
      {data.map((candle, index) => {
        const x = left + step * (index + 0.5), rising = candle.close >= candle.open;
        const colorClass = rising ? "candle-up" : "candle-down";
        const bodyTop = y(Math.max(candle.open, candle.close));
        const bodyHeight = Math.max(1.5, Math.abs(y(candle.open) - y(candle.close)));
        const volumeHeight = ((candle.volume || 0) / maxVolume) * (volumeBottom - volumeTop);
        return <g key={candle.time + "-" + index}><line x1={x} x2={x} y1={y(candle.high)} y2={y(candle.low)} className={colorClass} strokeWidth="1.35" /><rect x={x - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} rx="0.7" className={colorClass} /><rect x={x - bodyWidth / 2} y={volumeBottom - volumeHeight} width={bodyWidth} height={Math.max(1, volumeHeight)} className={colorClass + " chart-volume"} /></g>;
      })}
      <line x1={left} x2={width - right + 3} y1={lastY} y2={lastY} className="chart-last-price" />
      <rect x={width - right + 6} y={lastY - 11} width={right - 10} height="22" rx="4" className={last.close >= last.open ? "last-price-up" : "last-price-down"} />
      <text x={width - right + 11} y={lastY + 4} className="last-price-text">{formatPrice(last.close)}</text>
      <text x={left} y={volumeBottom + 24} className="chart-volume-label">VOLUME</text>
      {xLabels.map((label, index) => <text key={label.x + "-" + index} x={label.x} y={height - 10} textAnchor="middle" className="chart-axis-label">{label.text}</text>)}
    </svg>
  );
}
function MarketsPage() {
  const [selected, setSelected] = useState<MarketKey>("ETH");
  const [interval, setIntervalValue] = useState("15m");
  const [payload, setPayload] = useState<MarketPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastChecked, setLastChecked] = useState("");

  useEffect(() => {
    let active = true, inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const endpoint = MARKET_DATA_URL + "/api/v1/markets/" + selected + "?interval=" + interval + "&limit=200";
        const response = await fetch(endpoint, { headers: { accept: "application/json" }, cache: "no-store" });
        if (!response.ok) throw new Error("Market data HTTP " + response.status);
        const data = await response.json() as MarketPayload;
        if (active) { setPayload(data); setError(""); setLastChecked(new Date().toISOString()); setLoading(false); }
      } catch (err) {
        if (active) { setError(err instanceof Error ? err.message : "Market data tidak dapat dimuat."); setLoading(false); }
      } finally { inFlight = false; }
    };
    setLoading(true); setError(""); load();
    const timer = window.setInterval(load, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [selected, interval]);

  const activeMarket = markets.find(item => item.key === selected)!;
  const change = Number(payload?.price?.priceChangePercent);
  const isPositive = Number.isFinite(change) && change >= 0;
  const latest = payload?.candles?.at(-1);
  const updatedText = payload?.updatedAt ? new Date(payload.updatedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "Menunggu data";
  const stats = useMemo(() => [
    { label: "24H HIGH", value: formatPrice(payload?.price?.highPrice) },
    { label: "24H LOW", value: formatPrice(payload?.price?.lowPrice) },
    { label: "VOLUME (USDT)", value: formatCompact(payload?.price?.quoteVolume) },
    { label: "CANDLE TERBARU", value: latest ? formatCandleTime(latest.time, interval) : "—" },
  ], [payload, latest, interval]);

  return (
    <div className="markets-page">
      <SiteHeader marketPage />
      <main className="markets-main">
        <div className="markets-heading">
          <div><p className="eyebrow">BINANCE SPOT MARKET DATA</p><h1>Markets</h1><p>Pilih satu market untuk melihat chart. Semua market tetap dipantau oleh collector di server.</p></div>
          <div className={"service-status " + (payload?.status === "live" ? "is-live" : "is-stale")}><span className="status-dot" />{payload?.status === "live" ? "Live data" : loading ? "Connecting" : "Data stale"}</div>
        </div>
        <div className="market-tabs" role="tablist" aria-label="Pilih market">
          {markets.map(market => <button key={market.key} type="button" role="tab" aria-selected={selected === market.key} className={"market-tab " + (selected === market.key ? "selected" : "")} onClick={() => setSelected(market.key)}><strong>{market.key}</strong><span>{market.pair}</span></button>)}
        </div>
        <section className="market-summary">
          <div className="market-identity"><span className="market-symbol-mark">{selected}</span><div><h2>{activeMarket.name}</h2><p>{selected === "XAU" ? "XAU · PAXG/USDT di Binance Spot" : activeMarket.pair}</p></div></div>
          <div className="market-price-block"><strong>{formatPrice(payload?.price?.lastPrice)}</strong><span className={"price-change " + (isPositive ? "positive" : "negative")}>{Number.isFinite(change) ? (isPositive ? "+" : "") + change.toFixed(2) + "%" : "—"} <small>24h</small></span></div>
          <div className="market-source"><span className="source-label">SOURCE</span><strong>Binance Spot</strong><span>Updated {updatedText}</span></div>
        </section>
        <section className="chart-panel" aria-label={selected + " price chart"}>
          <div className="chart-toolbar">
            <div className="chart-title"><strong>{activeMarket.pair}</strong><span>·</span><span>{interval} chart</span></div>
            <div className="interval-tabs" aria-label="Chart timeframe">{intervals.map(value => <button type="button" key={value} onClick={() => setIntervalValue(value)} className={interval === value ? "active" : ""} aria-pressed={interval === value}>{value}</button>)}</div>
          </div>
          {error ? <div className="chart-message chart-error"><strong>Market data belum tersedia.</strong><span>{error}. Pastikan Railway market-data service aktif.</span></div> : loading && !payload ? <div className="chart-message">Menghubungkan ke Railway market data…</div> : <CandleChart candles={payload?.candles || []} interval={interval} />}
          <div className="chart-footnote"><span><i className="legend-up" /> Bullish candle <i className="legend-down" /> Bearish candle</span><span>{payload?.candles?.length || 0} candles · Auto refresh 5s · Checked {lastChecked ? new Date(lastChecked).toLocaleTimeString("id-ID") : "—"}</span></div>
        </section>
        <section className="market-stats-grid">{stats.map(item => <article className="market-stat" key={item.label}><span>{item.label}</span><strong>{item.value}</strong></article>)}</section>
        <div className="market-note"><span className="note-icon">i</span><p>Data candle dan quote dikumpulkan terus-menerus di Railway dan disimpan di PostgreSQL. XAU menggunakan pasangan PAXG/USDT sebagai representasi token emas di Binance Spot.</p></div>
      </main>
    </div>
  );
}
export default function App() {
  const isMarketsPage = window.location.pathname.replace(/\/+$/, "") === "/markets";
  return isMarketsPage ? <MarketsPage /> : <HomePage />;
}
