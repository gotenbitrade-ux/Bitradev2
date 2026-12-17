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
type AppPage = "home" | "markets" | "bot" | "portfolio";
function SiteHeader({ page = "home" }: { page?: AppPage }) {
  const ctaHref = page === "home" ? "/markets" : page === "markets" ? "/" : "/markets";
  const ctaLabel = page === "home" ? "Mulai Sekarang" : page === "markets" ? "Kembali ke Home" : "Buka Markets";
  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="BITRADE.HOMES home"><BrandMark /><span className="brand-name"><strong>BITRADE</strong><span>.HOMES</span></span></a>
      <nav className="primary-nav" aria-label="Navigasi utama">
        <a className={"nav-link " + (page === "home" ? "active" : "")} href="/">Home</a>
        <a className={"nav-link " + (page === "markets" ? "active" : "")} href="/markets">Markets</a>
        <a className={"nav-link " + (page === "bot" ? "active" : "")} href="/bot">Bot</a>
        <a className={"nav-link " + (page === "portfolio" ? "active" : "")} href="/portfolio">Portfolio</a>
        <a className="nav-link" href="/#features">Fitur</a>
        <a className="nav-link" href="/#about">Tentang</a>
      </nav>
      <a className="header-cta" href={ctaHref}>{ctaLabel}</a>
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
      <SiteHeader page="markets" />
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

type BotNotification = {
  id: number;
  source_event_id: string | null;
  source: string;
  event_type: string;
  side: string | null;
  symbol: string;
  price: string | number | null;
  rule_number: number | null;
  market_regime: string | null;
  signal_status: string | null;
  message: string;
  occurred_at: string;
  received_at: string;
  payload?: {
    payload?: {
      market_key?: string;
      display_pair?: string;
      score?: { long?: number; short?: number };
      indicators?: Record<string, number | string | null>;
      snapshot_8r?: {
        rule_8r?: string;
        price24h_pct?: number;
        oi24h_pct?: number;
        market_regime?: string;
      } | null;
      crowding_warning?: string | null;
      funding_warning?: string | null;
      delivery?: { channel?: string; telegram?: boolean };
      execution?: { paper_trade_opened?: boolean; live_trade_opened?: boolean };
    };
  };
};
type BotFeed = {
  source: string;
  ingestEnabled: boolean;
  notifications: BotNotification[];
  stats: { total: number; today: number; long: number; short: number; rejected: number; lastReceivedAt: string | null };
};
const MARKET_LABELS: Record<string, string> = {
  ETHUSDT: "ETH",
  SOLUSDT: "SOL",
  HYPEUSDT: "HYPE",
  BNBUSDT: "BNB",
  PAXGUSDT: "XAU",
};
const BOT_MARKET_FILTERS = ["ALL", "ETH", "SOL", "HYPE", "BNB", "XAU"] as const;

function formatBotPrice(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: number >= 100 ? 2 : number >= 1 ? 4 : 6,
  }).format(number);
}
function formatBotTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
function getSignalSide(item: BotNotification) {
  const value = (item.side || item.event_type || "").toUpperCase();
  if (value.includes("LONG")) return "LONG";
  if (value.includes("SHORT")) return "SHORT";
  return "INFO";
}
function signalMarket(item: BotNotification) {
  const nested = item.payload?.payload;
  return nested?.market_key || MARKET_LABELS[item.symbol] || item.symbol.replace("USDT", "");
}
function indicatorRows(item: BotNotification) {
  const indicators = item.payload?.payload?.indicators || {};
  const snapshot = item.payload?.payload?.snapshot_8r;
  const rows: { label: string; value: string }[] = [];
  const add = (label: string, value: unknown, suffix = "") => {
    if (value === null || value === undefined || value === "") return;
    const number = Number(value);
    rows.push({ label, value: (Number.isFinite(number) ? number.toLocaleString("en-US", { maximumFractionDigits: 4 }) : String(value)) + suffix });
  };
  add("RSI 15m", indicators.rsi_15m);
  add("EMA 20 / 50 · 15m", indicators.ema20_15m && indicators.ema50_15m ? formatBotPrice(indicators.ema20_15m) + " / " + formatBotPrice(indicators.ema50_15m) : null);
  add("Volume / avg", indicators.volume_ratio_15m, "x");
  add("Open Interest", indicators.oi_usd, " USD");
  add("Perubahan OI", indicators.oi_change_since_previous_scan_pct, "%");
  add("Funding Rate", indicators.funding_rate, "");
  add("Long / Short", indicators.long_short_ratio);
  add("Perubahan harga 24h", snapshot?.price24h_pct, "%");
  add("Perubahan OI 24h", snapshot?.oi24h_pct, "%");
  return rows;
}

function BotNotificationsPage() {
  const [feed, setFeed] = useState<BotFeed | null>(null);
  const [selectedMarket, setSelectedMarket] = useState<(typeof BOT_MARKET_FILTERS)[number]>("ALL");
  const [selectedSide, setSelectedSide] = useState<"ALL" | "LONG" | "SHORT">("ALL");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const load = async (initial = false) => {
      if (inFlight) return;
      inFlight = true;
      if (active && !initial) setRefreshing(true);
      try {
        const response = await fetch(MARKET_DATA_URL + "/api/v1/bot/notifications?limit=100", {
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Bot notification API returned HTTP " + response.status);
        const result = await response.json() as BotFeed;
        if (!Array.isArray(result.notifications)) throw new Error("Format data notifikasi tidak dikenali.");
        if (active) {
          setFeed(result);
          setError("");
          setLastUpdated(new Date().toISOString());
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Tidak dapat mengambil notifikasi bot.");
          setLoading(false);
        }
      } finally {
        inFlight = false;
        if (active) setRefreshing(false);
      }
    };
    setLoading(true);
    load(true);
    const timer = window.setInterval(() => load(false), 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const notifications = feed?.notifications || [];
  const filtered = notifications.filter(item => {
    const marketMatch = selectedMarket === "ALL" || signalMarket(item) === selectedMarket;
    const side = getSignalSide(item);
    const sideMatch = selectedSide === "ALL" || side === selectedSide;
    return marketMatch && sideMatch;
  });
  const stats = feed?.stats || { total: 0, today: 0, long: 0, short: 0, rejected: 0, lastReceivedAt: null };

  return (
    <div className="bot-page">
      <SiteHeader page="bot" />
      <main className="bot-main">
        <section className="bot-page-heading">
          <div>
            <p className="eyebrow">BOT ACTIVITY CENTER</p>
            <h1>Bot Notifications</h1>
            <p>Riwayat sinyal dari mesin BITRADE untuk lima market. Semua notifikasi disimpan di website, tanpa pengiriman ke Telegram.</p>
          </div>
          <div className={"bot-connection-pill " + (feed ? "connected" : "disconnected")}>
            <span className="bot-connection-dot" />
            {feed ? "Notification log connected" : loading ? "Connecting" : "Connection unavailable"}
          </div>
        </section>

        <section className="bot-overview">
          <article className="bot-overview-card bot-overview-primary">
            <span className="bot-overview-label">TOTAL NOTIFICATIONS</span>
            <strong>{stats.total.toLocaleString("id-ID")}</strong>
            <span className="bot-overview-caption">Tercatat di PostgreSQL</span>
          </article>
          <article className="bot-overview-card">
            <span className="bot-overview-label">TODAY</span>
            <strong>{stats.today.toLocaleString("id-ID")}</strong>
            <span className="bot-overview-caption">Notifikasi hari ini · WIB</span>
          </article>
          <article className="bot-overview-card">
            <span className="bot-overview-label">LONG SIGNALS</span>
            <strong className="bot-number-long">{stats.long.toLocaleString("id-ID")}</strong>
            <span className="bot-overview-caption">Sinyal LONG tersimpan</span>
          </article>
          <article className="bot-overview-card">
            <span className="bot-overview-label">SHORT SIGNALS</span>
            <strong className="bot-number-short">{stats.short.toLocaleString("id-ID")}</strong>
            <span className="bot-overview-caption">Sinyal SHORT tersimpan</span>
          </article>
        </section>

        <section className="bot-log-panel">
          <div className="bot-log-header">
            <div>
              <h2>Signal History</h2>
              <p>Menampilkan hingga 100 notifikasi terbaru.</p>
            </div>
            <div className="bot-log-meta">
              <span className="bot-log-source"><span className="bot-source-dot" /> PostgreSQL</span>
              <span>{refreshing ? "Refreshing…" : "Updated " + (lastUpdated ? new Date(lastUpdated).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" }) : "—")}</span>
            </div>
          </div>

          <div className="bot-filters">
            <div className="bot-filter-group" aria-label="Filter market">
              {BOT_MARKET_FILTERS.map(market => (
                <button key={market} type="button" className={"bot-filter-button " + (selectedMarket === market ? "selected" : "")} onClick={() => setSelectedMarket(market)}>
                  {market === "ALL" ? "All markets" : market}
                </button>
              ))}
            </div>
            <div className="bot-filter-group bot-side-filters" aria-label="Filter arah sinyal">
              {(["ALL", "LONG", "SHORT"] as const).map(side => (
                <button key={side} type="button" className={"bot-filter-button " + (selectedSide === side ? "selected" : "")} onClick={() => setSelectedSide(side)}>
                  {side === "ALL" ? "All signals" : side}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <div className="bot-state-message bot-state-error">
              <strong>Notifikasi belum dapat dimuat.</strong>
              <span>{error}</span>
              <a href="/markets">Kembali ke Markets</a>
            </div>
          ) : loading ? (
            <div className="bot-state-message">Mengambil riwayat notifikasi dari database…</div>
          ) : filtered.length === 0 ? (
            <div className="bot-empty-state">
              <span className="bot-empty-icon">↗</span>
              <strong>{notifications.length === 0 ? "Belum ada notifikasi bot" : "Tidak ada notifikasi untuk filter ini"}</strong>
              <span>{notifications.length === 0 ? "Saat bot menghasilkan sinyal yang terkonfirmasi, catatannya akan muncul otomatis di sini." : "Pilih market atau arah sinyal yang lain untuk melihat catatan."}</span>
            </div>
          ) : (
            <div className="bot-notification-list">
              {filtered.map(item => {
                const side = getSignalSide(item);
                const market = signalMarket(item);
                const detail = item.payload?.payload;
                const scores = detail?.score;
                const indicatorData = indicatorRows(item);
                return (
                  <article className="bot-notification-item" key={item.id}>
                    <div className="bot-notification-main">
                      <div className="bot-notification-market">
                        <span className="bot-market-badge">{market}</span>
                        <div>
                          <strong>{item.symbol}</strong>
                          <span>{item.source || "BITRADE BOT"}</span>
                        </div>
                      </div>
                      <div className="bot-signal-kind">
                        <span className={"bot-side-badge " + (side === "LONG" ? "long" : side === "SHORT" ? "short" : "info")}>{side === "INFO" ? item.event_type : side}</span>
                        <span className="bot-confirmed-label">{item.signal_status || "RECORDED"}</span>
                      </div>
                      <div className="bot-notification-price">
                        <span>Signal price</span>
                        <strong>{item.price ? formatBotPrice(item.price) : "—"} <small>USDT</small></strong>
                      </div>
                      <div className="bot-notification-time">
                        <span>Signal time · WIB</span>
                        <strong>{formatBotTime(item.occurred_at)}</strong>
                        <small>Received {formatBotTime(item.received_at)}</small>
                      </div>
                      <details className="bot-notification-details">
                        <summary>Lihat detail sinyal <span>+</span></summary>
                        <div className="bot-detail-content">
                          <div className="bot-detail-topline">
                            <div><span>LONG SCORE</span><strong className="bot-number-long">{scores?.long ?? "—"}</strong></div>
                            <div><span>SHORT SCORE</span><strong className="bot-number-short">{scores?.short ?? "—"}</strong></div>
                            <div><span>8 RULE</span><strong>{detail?.snapshot_8r?.rule_8r || (item.rule_number ? "Rule #" + item.rule_number : "—")}</strong></div>
                            <div><span>MARKET REGIME</span><strong>{item.market_regime || detail?.snapshot_8r?.market_regime || "—"}</strong></div>
                          </div>
                          {indicatorData.length > 0 && (
                            <div className="bot-indicator-grid">
                              {indicatorData.map(row => <div key={row.label}><span>{row.label}</span><strong>{row.value}</strong></div>)}
                            </div>
                          )}
                          <p className="bot-signal-message">{item.message}</p>
                          {detail?.crowding_warning && <p className="bot-warning-note">{detail.crowding_warning}</p>}
                          {detail?.funding_warning && <p className="bot-warning-note">{detail.funding_warning}</p>}
                          <div className="bot-delivery-note"><span>Delivery: Website only</span><span>Telegram: Disabled</span><span>Paper position: Not opened by scanner</span></div>
                        </div>
                      </details>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <div className="bot-log-footer">
            <span>{filtered.length} of {notifications.length} notifications shown</span>
            <span>Auto refresh every 10 seconds · Limit 100</span>
          </div>
        </section>
        <p className="bot-page-footnote">Halaman ini adalah arsip sinyal dari scanner. Membuka notifikasi tidak membuka posisi; eksekusi paper trade akan dikelola oleh mesin terpisah.</p>
      </main>
    </div>
  );
}


type PaperTrade = {
  id: number;
  tradeId: string;
  engineId: string;
  marketKey: string;
  symbol: string;
  side: "LONG" | "SHORT";
  status: "OPEN" | "PARTIALLY_CLOSED" | "CLOSED" | "CANCELLED";
  entryPrice: string | number;
  exitPrice: string | number | null;
  quantity: string | number | null;
  leverage: string | number | null;
  marginUsdt: string | number | null;
  notionalUsdt: string | number | null;
  takeProfitPrice: string | number | null;
  stopLossPrice: string | number | null;
  lastMarkPrice: string | number | null;
  realizedPnlUsdt: string | number | null;
  realizedPnlPercent: string | number | null;
  unrealizedPnlUsdt: string | number | null;
  feesUsdt: string | number | null;
  strategy: string | null;
  ruleNumber: number | null;
  entryReason: string | null;
  exitReason: string | null;
  openedAt: string;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
type PaperEngine = {
  engineId: string;
  marketKey: string;
  symbol: string;
  status: "ACTIVE" | "INACTIVE" | "ERROR";
  lastHeartbeatAt: string | null;
  lastScanAt: string | null;
  message: string | null;
  startingBalanceUsdt?: string | number;
  cashBalanceUsdt?: string | number;
  leverage?: string | number;
  lastProcessedNotificationId?: string | number;
  updatedAt: string;
};
type PaperPortfolioResponse = {
  source: string;
  market: string;
  trades: PaperTrade[];
  engines: PaperEngine[];
  stats: {
    totalTrades: number;
    openTrades: number;
    closedTrades: number;
    wins: number;
    losses: number;
    winRate: number;
    realizedPnlUsdt: string;
    unrealizedPnlUsdt: string;
    lastTradeAt: string | null;
  };
  updatedAt: string;
};
const PORTFOLIO_MARKETS = [
  { key: "ETH", name: "Ethereum", symbol: "ETHUSDT", pair: "ETH/USDT" },
  { key: "SOL", name: "Solana", symbol: "SOLUSDT", pair: "SOL/USDT" },
  { key: "HYPE", name: "Hyperliquid", symbol: "HYPEUSDT", pair: "HYPE/USDT" },
  { key: "BNB", name: "BNB", symbol: "BNBUSDT", pair: "BNB/USDT" },
  { key: "XAU", name: "Gold", symbol: "PAXGUSDT", pair: "PAXG/USDT" },
] as const;
type PortfolioMarketKey = (typeof PORTFOLIO_MARKETS)[number]["key"];

function formatUsdt(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number);
}
function formatTradeQty(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 }).format(number);
}
function formatTradeDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit"
  });
}
function pnlClass(value: unknown) {
  const number = Number(value);
  return number > 0 ? "portfolio-positive" : number < 0 ? "portfolio-negative" : "portfolio-neutral";
}
function engineState(engine: PaperEngine | undefined) {
  if (!engine) return { label: "Belum terhubung", status: "waiting" };
  if (engine.status === "ERROR") return { label: "Engine error", status: "error" };
  if (engine.status === "INACTIVE") return { label: "Inactive", status: "inactive" };
  const heartbeat = engine.lastHeartbeatAt ? new Date(engine.lastHeartbeatAt).getTime() : 0;
  if (heartbeat && Date.now() - heartbeat < 90000) return { label: "Active", status: "active" };
  return { label: "Heartbeat terlewat", status: "stale" };
}

function PortfolioPage() {
  const [selected, setSelected] = useState<PortfolioMarketKey>("ETH");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "CLOSED" | "CANCELLED">("ALL");
  const [data, setData] = useState<PaperPortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  useEffect(() => {
    let active = true;
    let inFlight = false;
    const load = async (initial = false) => {
      if (inFlight) return;
      inFlight = true;
      if (active && !initial) setRefreshing(true);
      try {
        const response = await fetch(
          MARKET_DATA_URL + "/api/v1/paper-trades?market=" + selected + "&status=ALL&limit=500",
          { headers: { accept: "application/json" }, cache: "no-store" }
        );
        if (!response.ok) throw new Error("Portfolio API returned HTTP " + response.status);
        const result = await response.json() as PaperPortfolioResponse;
        if (!Array.isArray(result.trades) || !result.stats) throw new Error("Format data portfolio tidak dikenali.");
        if (active) {
          setData(result);
          setError("");
          setLastUpdated(new Date().toISOString());
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Tidak dapat membaca history paper trade.");
          setLoading(false);
        }
      } finally {
        inFlight = false;
        if (active) setRefreshing(false);
      }
    };
    setLoading(true);
    load(true);
    const timer = window.setInterval(() => load(false), 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [selected]);

  const market = PORTFOLIO_MARKETS.find(item => item.key === selected)!;
  const stats = data?.stats || {
    totalTrades: 0, openTrades: 0, closedTrades: 0, wins: 0, losses: 0,
    winRate: 0, realizedPnlUsdt: "0", unrealizedPnlUsdt: "0", lastTradeAt: null
  };
  const engine = data?.engines?.find(item => item.marketKey === selected);
  const engineStatus = engineState(engine);
  const openTrades = (data?.trades || []).filter(item => item.status === "OPEN" || item.status === "PARTIALLY_CLOSED");
  const historyTrades = (data?.trades || []).filter(item => {
    if (item.status === "OPEN" || item.status === "PARTIALLY_CLOSED") return false;
    return statusFilter === "ALL" || item.status === statusFilter;
  });
  const startingCapital = Number(engine?.startingBalanceUsdt ?? 500);
  const cashBalance = Number(engine?.cashBalanceUsdt ?? (startingCapital + Number(stats.realizedPnlUsdt || 0)));
  const equityBalance = cashBalance + Number(stats.unrealizedPnlUsdt || 0);
  const marginUsed = openTrades.reduce((total, trade) => total + Number(trade.marginUsdt || 0), 0);
  const availableBalance = Math.max(0, cashBalance - marginUsed);
  const engineLeverage = Number(engine?.leverage ?? 10);

  return (
    <div className="portfolio-page">
      <SiteHeader page="portfolio" />
      <main className="portfolio-main">
        <section className="portfolio-heading">
          <div>
            <p className="eyebrow">AUTOMATED PAPER TRADING RECORDS</p>
            <h1>Portfolio</h1>
            <p>Catatan posisi dan hasil paper trade. Setiap market memiliki mesin serta riwayat transaksi yang terpisah.</p>
          </div>
          <div className={"portfolio-engine-state " + engineStatus.status}>
            <span className="portfolio-state-dot" />
            <span>{selected} engine · {engineStatus.label}</span>
          </div>
        </section>

        <section className="portfolio-market-tabs" role="tablist" aria-label="Pilih portfolio market">
          {PORTFOLIO_MARKETS.map(item => {
            const selectedEngine = data?.engines?.find(value => value.marketKey === item.key);
            const selectedState = engineState(selectedEngine);
            return (
              <button
                type="button"
                key={item.key}
                role="tab"
                aria-selected={selected === item.key}
                className={"portfolio-market-tab " + (selected === item.key ? "selected" : "")}
                onClick={() => setSelected(item.key)}
              >
                <strong>{item.key}</strong>
                <span>{item.pair}</span>
                <i className={"portfolio-tab-dot " + selectedState.status} />
              </button>
            );
          })}
        </section>

        <section className="portfolio-market-summary">
          <div className="portfolio-market-name">
            <span className="portfolio-market-mark">{selected}</span>
            <div><h2>{market.name}</h2><p>{market.symbol} · {market.pair}</p></div>
          </div>
          <div className="portfolio-engine-detail">
            <span>TRADING ENGINE</span>
            <strong>{engine?.engineId || ("bitrade-auto-paper-" + selected.toLowerCase())}</strong>
            <small>{engine?.lastHeartbeatAt ? "Heartbeat " + formatTradeDate(engine.lastHeartbeatAt) : "Menunggu mesin auto paper trade terhubung"}</small>
          </div>
          <div className="portfolio-refresh-detail">
            <span>DATABASE</span>
            <strong>Railway PostgreSQL</strong>
            <small>{refreshing ? "Memperbarui data…" : "Updated " + (lastUpdated ? new Date(lastUpdated).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : "—")}</small>
          </div>
        </section>

        <section className="portfolio-account-grid" aria-label="Saldo akun paper trading">
          <article className="portfolio-metric-card">
            <span>STARTING CAPITAL</span><strong>{formatUsdt(startingCapital)} <small>USDT</small></strong><small>Modal awal khusus {selected}</small>
          </article>
          <article className="portfolio-metric-card">
            <span>CASH BALANCE</span><strong>{formatUsdt(cashBalance)} <small>USDT</small></strong><small>Setelah PnL yang sudah ditutup</small>
          </article>
          <article className="portfolio-metric-card">
            <span>ACCOUNT EQUITY</span><strong className={pnlClass(equityBalance - startingCapital)}>{formatUsdt(equityBalance)} <small>USDT</small></strong><small>Cash balance + unrealized PnL</small>
          </article>
          <article className="portfolio-metric-card">
            <span>AVAILABLE / MARGIN USED</span><strong>{formatUsdt(availableBalance)} <small>USDT</small></strong><small>{formatUsdt(marginUsed)} USDT used · {engineLeverage}× full margin</small>
          </article>
        </section>

        <section className="portfolio-metrics">
          <article className="portfolio-metric-card">
            <span>Total Trades</span><strong>{stats.totalTrades.toLocaleString("id-ID")}</strong><small>Seluruh transaksi {selected}</small>
          </article>
          <article className="portfolio-metric-card">
            <span>Open Positions</span><strong>{stats.openTrades.toLocaleString("id-ID")}</strong><small>Posisi yang masih berjalan</small>
          </article>
          <article className="portfolio-metric-card">
            <span>Win Rate</span><strong>{stats.winRate.toFixed(1)}%</strong><small>{stats.wins} menang · {stats.losses} kalah</small>
          </article>
          <article className="portfolio-metric-card">
            <span>Realized PnL</span><strong className={pnlClass(stats.realizedPnlUsdt)}>{formatUsdt(stats.realizedPnlUsdt)} <small>USDT</small></strong><small>Hasil yang sudah direalisasikan</small>
          </article>
          <article className="portfolio-metric-card">
            <span>Unrealized PnL</span><strong className={pnlClass(stats.unrealizedPnlUsdt)}>{formatUsdt(stats.unrealizedPnlUsdt)} <small>USDT</small></strong><small>Posisi yang masih terbuka</small>
          </article>
        </section>

        {error ? (
          <section className="portfolio-state-panel portfolio-error">
            <strong>Data portfolio belum dapat dimuat.</strong>
            <span>{error}</span>
          </section>
        ) : (
          <>
            <section className="portfolio-panel">
              <div className="portfolio-panel-heading">
                <div><h2>Open Positions</h2><p>Posisi aktif untuk mesin {selected}.</p></div>
                <span className="portfolio-panel-count">{openTrades.length} open</span>
              </div>
              {loading && !data ? <div className="portfolio-state-panel">Mengambil posisi terbuka…</div> : openTrades.length === 0 ? (
                <div className="portfolio-empty">
                  <span className="portfolio-empty-mark">↗</span>
                  <strong>Belum ada posisi terbuka</strong>
                  <span>Posisi dari mesin auto paper trade {selected} akan muncul di sini setelah engine mengirim entry.</span>
                </div>
              ) : (
                <div className="portfolio-table-wrap">
                  <table className="portfolio-table">
                    <thead><tr><th>Opened · WIB</th><th>Side</th><th>Entry Price</th><th>Mark Price</th><th>TP / SL</th><th>Margin</th><th>Unrealized PnL</th></tr></thead>
                    <tbody>
                      {openTrades.map(trade => (
                        <tr key={trade.tradeId}>
                          <td>{formatTradeDate(trade.openedAt)}</td>
                          <td><span className={"portfolio-side " + trade.side.toLowerCase()}>{trade.side}</span></td>
                          <td>{formatUsdt(trade.entryPrice)}</td>
                          <td>{formatUsdt(trade.lastMarkPrice)}</td>
                          <td><span className="portfolio-tp">{formatUsdt(trade.takeProfitPrice)}</span><span className="portfolio-sl">{formatUsdt(trade.stopLossPrice)}</span></td>
                          <td>{formatUsdt(trade.marginUsdt)} USDT</td>
                          <td className={pnlClass(trade.unrealizedPnlUsdt)}>{formatUsdt(trade.unrealizedPnlUsdt)} USDT</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="portfolio-panel portfolio-history-panel">
              <div className="portfolio-panel-heading">
                <div><h2>Trade History</h2><p>Riwayat entry dan exit tersimpan untuk {market.name}.</p></div>
                <div className="portfolio-history-filters">
                  {(["ALL","CLOSED","CANCELLED"] as const).map(value => (
                    <button type="button" key={value} className={statusFilter === value ? "selected" : ""} onClick={() => setStatusFilter(value)}>
                      {value === "ALL" ? "All history" : value === "CLOSED" ? "Closed" : "Cancelled"}
                    </button>
                  ))}
                </div>
              </div>
              {historyTrades.length === 0 ? (
                <div className="portfolio-empty portfolio-history-empty">
                  <span className="portfolio-empty-mark">⌁</span>
                  <strong>Belum ada history transaksi</strong>
                  <span>Setiap trade yang ditutup oleh mesin {selected} akan tercatat otomatis dan tetap tersimpan di database.</span>
                </div>
              ) : (
                <div className="portfolio-table-wrap">
                  <table className="portfolio-table">
                    <thead><tr><th>Opened · WIB</th><th>Side</th><th>Entry</th><th>Exit</th><th>Size / Margin</th><th>Result</th><th>Strategy</th></tr></thead>
                    <tbody>
                      {historyTrades.map(trade => (
                        <tr key={trade.tradeId}>
                          <td><strong>{formatTradeDate(trade.openedAt)}</strong><small>{trade.closedAt ? "Closed " + formatTradeDate(trade.closedAt) : trade.status}</small></td>
                          <td><span className={"portfolio-side " + trade.side.toLowerCase()}>{trade.side}</span></td>
                          <td>{formatUsdt(trade.entryPrice)}</td>
                          <td>{formatUsdt(trade.exitPrice)}</td>
                          <td><strong>{formatUsdt(trade.notionalUsdt)}</strong><small>Margin {formatUsdt(trade.marginUsdt)} USDT</small></td>
                          <td><strong className={pnlClass(trade.realizedPnlUsdt)}>{formatUsdt(trade.realizedPnlUsdt)} USDT</strong><small>{trade.realizedPnlPercent === null ? "—" : Number(trade.realizedPnlPercent).toFixed(2) + "%"}</small></td>
                          <td><strong>{trade.strategy || "—"}</strong><small>{trade.ruleNumber ? "Rule #" + trade.ruleNumber : trade.status}</small></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {historyTrades.some(item => item.entryReason || item.exitReason) && (
                    <div className="portfolio-reasons">
                      {historyTrades.filter(item => item.entryReason || item.exitReason).slice(0, 15).map(item => (
                        <details key={item.tradeId}>
                          <summary>{item.tradeId} · Detail eksekusi</summary>
                          {item.entryReason && <p><b>Entry:</b> {item.entryReason}</p>}
                          {item.exitReason && <p><b>Exit:</b> {item.exitReason}</p>}
                        </details>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}

        <p className="portfolio-footnote">Setiap pair memiliki akun $500 dan mesin terpisah. Entry hanya berasal dari LONG/SHORT TERKONFIRMASI 1; sinyal terkonfirmasi 1 berlawanan menutup posisi lama lalu membuka posisi baru. TP +100% margin dan SL -50% margin ditampilkan sebagai level acuan; posisi hanya ditutup oleh sinyal pembalikan. Ini simulasi paper trade, bukan order exchange.</p>
      </main>
    </div>
  );
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/portfolio") return <PortfolioPage />;
  if (path === "/bot") return <BotNotificationsPage />;
  if (path === "/markets") return <MarketsPage />;
  return <HomePage />;
}
