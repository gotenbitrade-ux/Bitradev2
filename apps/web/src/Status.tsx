import { useCallback, useEffect, useState } from "react";

type RegimeTimeframe = {
  interval: string;
  regime: string;
  price: number | null;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi: number | null;
  volumeMultiple: number | null;
  candleCount: number;
  lastClosedCandleAt: string;
};
type RegimePayload = {
  source: string;
  symbol: string;
  updatedAt: string;
  combinedRegime: string;
  alignment: string;
  price: number | null;
  timeframes: { "15m": RegimeTimeframe; "1h": RegimeTimeframe };
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "https://bitrade-v2-market-data-production.up.railway.app").replace(/\/$/, "");
const SNAPSHOT = {
  confirmation: "LONG TERKONFIRMASI LEMAH",
  price: 44841.1,
  bot: "LONG terkonfirmasi",
  marketRegime: "Sideways / Bearish kuat",
  rule: "Rule #6",
  time: "16/12/2026, 09.53.11 WIB",
  run: "49705289203",
  rejectedCount: 0
};

const money = (value: number | null | undefined) => value === null || value === undefined || !Number.isFinite(value)
  ? "—"
  : "$" + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fixed = (value: number | null | undefined, digits = 2) => value === null || value === undefined || !Number.isFinite(value)
  ? "—"
  : value.toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const volume = (value: number | null | undefined) => value === null || value === undefined || !Number.isFinite(value)
  ? "—"
  : value.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "x";
const timeWib = (value: string | null | undefined) => value
  ? new Date(value).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " WIB"
  : "—";

function regimeTone(regime: string) {
  const value = regime.toLowerCase();
  if (value.includes("bullish")) return "positive";
  if (value.includes("bearish")) return "negative";
  if (value.includes("sideways") || value.includes("campuran")) return "neutral";
  return "unknown";
}

function TimeframeCard({ data, timeframe }: { data: RegimeTimeframe | undefined; timeframe: "15m" | "1h" }) {
  if (!data) return <article className="status-timeframe-card"><div className="status-timeframe-top"><span>Regime {timeframe === "15m" ? "15 Menit" : "1 Jam"}</span><b className="status-regime-pill unknown">MENUNGGU DATA</b></div><p>Data Binance Futures belum tersedia.</p></article>;
  return <article className="status-timeframe-card">
    <div className="status-timeframe-top">
      <span>Regime {timeframe === "15m" ? "15 Menit" : "1 Jam"}</span>
      <b className={"status-regime-pill " + regimeTone(data.regime)}>{data.regime.toUpperCase()}</b>
    </div>
    <div className="status-timeframe-price">{money(data.price)}</div>
    <div className="status-indicator-grid">
      <div><small>EMA20</small><strong>{money(data.ema20)}</strong></div>
      <div><small>EMA50</small><strong>{money(data.ema50)}</strong></div>
      {timeframe === "1h" ? <div><small>EMA200</small><strong>{money(data.ema200)}</strong></div> : null}
      <div><small>RSI 14</small><strong>{fixed(data.rsi, 1)}</strong></div>
      <div><small>VOL / AVG 20</small><strong>{volume(data.volumeMultiple)}</strong></div>
    </div>
    <div className="status-timeframe-foot">
      <span>{data.candleCount} candle tertutup</span>
      <span>Penutupan {timeWib(data.lastClosedCandleAt)}</span>
    </div>
  </article>;
}

export default function Status({ onBack, onNavigate }: {
  onBack: () => void;
  onNavigate: (page: "market" | "rules" | "news" | "status" | "bot") => void;
}) {
  const [data, setData] = useState<RegimePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(API_BASE + "/api/v1/regime", { cache: "no-store" });
      if (!response.ok) throw new Error("Market Regime API HTTP " + response.status);
      const payload = await response.json() as RegimePayload;
      if (!payload.timeframes?.["15m"] || !payload.timeframes?.["1h"]) throw new Error("Snapshot Market Regime tidak lengkap.");
      setData(payload);
      setLastUpdated(payload.updatedAt);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengambil data Binance Futures.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60000);
    return () => window.clearInterval(timer);
  }, [load]);

  return <main className="site live-market-page status-page">
    <header className="header live-market-header workspace-header">
      <a href="#home" className="brand" onClick={event => { event.preventDefault(); onBack(); }}>
        <span className="live-brand-wordmark">Bitrade</span>
      </a>
      <nav className="workspace-nav" aria-label="Navigasi trading">
        <button className="workspace-nav-link" onClick={() => onNavigate("market")}>Live Market</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("rules")}>8 Rule Strategy</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("news")}>News</button>
        <button className="workspace-nav-link active" aria-current="page">Status</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("bot")}>Bot</button>
      </nav>
      <button className="live-market-back workspace-home" onClick={onBack}>← Home</button>
    </header>

    <section className="live-market-content status-content">
      <div className="status-page-heading">
        <div>
          <div className="section-kicker">BITCOIN MARKET INTELLIGENCE</div>
          <h1>Market Regime</h1>
          <p>Konfirmasi teknikal BTC pada timeframe 15 menit dan 1 jam.</p>
          <span className="status-source-line">Mengambil data publik Binance Futures · candle tertutup</span>
        </div>
        <button className="status-refresh" onClick={() => void load()} disabled={loading}>
          <span className={loading ? "status-refresh-icon spinning" : "status-refresh-icon"}>↻</span>
          {loading ? "Memuat analisis…" : "Perbarui analisis"}
        </button>
      </div>

      <section className="status-panel status-signal-panel">
        <div className="status-section-heading">
          <div><div className="section-kicker">STATUS SIGNAL TERAKHIR</div><h2>Snapshot sinyal</h2></div>
          <span className="status-snapshot-tag">DATA DARI LAPORAN TERAKHIR</span>
        </div>
        <div className="status-signal-status">
          <small>Status konfirmasi</small>
          <strong>{SNAPSHOT.confirmation}</strong>
        </div>
        <div className="status-signal-grid">
          <div><small>BTC PRICE · SAAT SINYAL</small><strong>{money(SNAPSHOT.price)}</strong></div>
          <div><small>BOT</small><strong className="positive">{SNAPSHOT.bot}</strong></div>
          <div><small>MRD · SAAT SINYAL</small><strong>{SNAPSHOT.marketRegime}</strong></div>
          <div><small>8R · SAAT SINYAL</small><strong>{SNAPSHOT.rule}</strong></div>
        </div>
        <div className="status-signal-meta">
          <span>{SNAPSHOT.time}</span><span>Run #{SNAPSHOT.run}</span>
        </div>
        <p className="status-signal-explanation"><b>Keterangan:</b> MRD = Market Regime Detection · 8R = 8 Rules.</p>
        <p className="status-signal-note">Snapshot saat sinyal muncul: MRD Sideways / Bearish kuat; 8R Rule #6. Dukungan belum sepenuhnya selaras.</p>
        <div className="status-connection-note"><span className="status-note-dot" /> Snapshot ini berasal dari informasi yang diberikan dan belum tersambung ke feed bot otomatis di Bitrade V2.</div>
      </section>

      <section className="status-panel">
        <div className="status-section-heading">
          <div><div className="section-kicker">MARKET REGIME · KONFIRMASI TEKNIKAL</div><h2>Konfirmasi tren multi-timeframe</h2></div>
          <span className="status-market-source">BINANCE FUTURES</span>
        </div>
        {error ? <div className="status-error"><b>Data teknikal belum tersedia.</b><span>{error}</span><button onClick={() => void load()}>Coba lagi</button></div> : <>
          <div className="status-combined">
            <div><small>REGIME GABUNGAN</small><strong className={data ? regimeTone(data.combinedRegime) : "unknown"}>{data?.combinedRegime || (loading ? "Mengambil data…" : "—")}</strong><span>{data?.alignment || "Konfirmasi teknikal sedang dimuat"}</span></div>
            <div className="status-live-price"><small>BTC PRICE · FUTURES</small><strong>{money(data?.price)}</strong></div>
          </div>
          <div className="status-timeframe-grid">
            <TimeframeCard data={data?.timeframes["15m"]} timeframe="15m"/>
            <TimeframeCard data={data?.timeframes["1h"]} timeframe="1h"/>
          </div>
          <div className="status-market-meta">
            <span>Diperbarui {timeWib(lastUpdated)}</span>
            <span>{data ? data.timeframes["15m"].candleCount + " candle 15M dan " + data.timeframes["1h"].candleCount + " candle 1H tertutup" : "Menunggu candle tertutup…"}</span>
          </div>
        </>}
        <p className="status-regime-disclaimer">Regime hanya konfirmasi teknikal. Arah inti strategi tetap dihitung dari perubahan harga 24 jam, OI 24 jam, dan tanda funding.</p>
      </section>

      <section className="status-panel status-rejected-panel">
        <div className="status-section-heading">
          <div><div className="section-kicker">REJECTED SIGNAL JOURNAL</div><h2>Jurnal sinyal yang ditolak</h2></div>
          <span className="status-snapshot-tag">SNAPSHOT SUMBER</span>
        </div>
        <div className="status-rejected-total"><strong>{SNAPSHOT.rejectedCount}</strong><span>sinyal pada snapshot terakhir</span></div>
        <p>Sinyal Telegram yang berhadapan dengan Market Regime dan 8 Rules secara bersamaan. Terpisah dari jurnal paper trade.</p>
        <div className="status-connection-note"><span className="status-note-dot" /> Event log Telegram dan jurnal sinyal yang ditolak belum terhubung ke Bitrade V2. Angka 0 di atas adalah angka dari snapshot yang diberikan, bukan jumlah live.</div>
      </section>
      <div className="status-footer-note">Sumber teknikal: Binance USDⓈ-M Futures · EMA, RSI, dan volume dihitung dari candle tertutup. Analisis diperbarui otomatis setiap 60 detik.</div>
    </section>
  </main>;
}
