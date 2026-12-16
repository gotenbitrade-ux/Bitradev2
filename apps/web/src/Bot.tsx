import { useCallback, useEffect, useMemo, useState } from "react";

type BotNotification = {
  id: number;
  source_event_id: string | null;
  source: string;
  event_type: string;
  side: string | null;
  symbol: string;
  price: string | null;
  rule_number: number | null;
  market_regime: string | null;
  signal_status: string | null;
  message: string;
  occurred_at: string;
  received_at: string;
};
type BotPayload = {
  notifications: BotNotification[];
  ingestEnabled: boolean;
  stats: {
    total: number;
    today: number;
    long: number;
    short: number;
    rejected: number;
    lastReceivedAt: string | null;
  };
};
type Filter = "ALL" | "LONG" | "SHORT" | "REJECTED" | "INFO";

type TelegramStatus = {
  configured: boolean;
  settingsReady: boolean;
  botUsername: string | null;
  maskedChatId: string | null;
  updatedAt: string | null;
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "https://bitrade-v2-market-data-production.up.railway.app").replace(/\/$/, "");
const ENDPOINT = API_BASE + "/api/v1/bot/notifications";
const initialStats = { total: 0, today: 0, long: 0, short: 0, rejected: 0, lastReceivedAt: null as string | null };
const formatTime = (value?: string | null) => value
  ? new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "medium" }) + " WIB"
  : "—";
const formatPrice = (value?: string | null) => {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number) ? "$" + number.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";
};
const category = (item: BotNotification): Filter => {
  const event = (item.event_type || "").toUpperCase();
  const side = (item.side || "").toUpperCase();
  const status = (item.signal_status || "").toUpperCase();
  if (event.includes("REJECT") || status.includes("REJECT")) return "REJECTED";
  if (side === "LONG" || event === "LONG" || event.startsWith("LONG_") || event.endsWith("_LONG")) return "LONG";
  if (side === "SHORT" || event === "SHORT" || event.startsWith("SHORT_") || event.endsWith("_SHORT")) return "SHORT";
  return "INFO";
};
const tone = (item: BotNotification) => {
  const group = category(item);
  return group === "LONG" ? "positive" : group === "SHORT" || group === "REJECTED" ? "negative" : "neutral";
};

export default function Bot({ onBack, onNavigate }: {
  onBack: () => void;
  onNavigate: (page: "market" | "rules" | "news" | "status" | "bot") => void;
}) {
  const [payload, setPayload] = useState<BotPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatus | null>(null);
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramSettingsKey, setTelegramSettingsKey] = useState("");
  const [telegramBusy, setTelegramBusy] = useState(false);
  const [telegramFeedback, setTelegramFeedback] = useState("");
  const [telegramError, setTelegramError] = useState("");

  const loadTelegramStatus = useCallback(async () => {
    try {
      const response = await fetch(API_BASE + "/api/v1/telegram/status", { cache: "no-store" });
      if (!response.ok) throw new Error("Telegram status HTTP " + response.status);
      setTelegramStatus(await response.json() as TelegramStatus);
    } catch (e) {
      setTelegramError(e instanceof Error ? e.message : "Gagal memeriksa status Telegram.");
    }
  }, []);

  const saveTelegram = useCallback(async () => {
    setTelegramBusy(true);
    setTelegramFeedback("");
    setTelegramError("");
    try {
      const response = await fetch(API_BASE + "/api/v1/telegram/config", {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-settings-key": telegramSettingsKey },
        body: JSON.stringify({ botToken: telegramBotToken.trim(), chatId: telegramChatId.trim() })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan koneksi Telegram.");
      setTelegramStatus(result.status as TelegramStatus);
      setTelegramBotToken("");
      setTelegramFeedback("Token bot tersimpan dengan enkripsi. Klik “Kirim Test Message” untuk menguji chat.");
    } catch (e) {
      setTelegramError(e instanceof Error ? e.message : "Gagal menyimpan koneksi Telegram.");
    } finally {
      setTelegramBusy(false);
    }
  }, [telegramBotToken, telegramChatId, telegramSettingsKey]);

  const testTelegram = useCallback(async () => {
    setTelegramBusy(true);
    setTelegramFeedback("");
    setTelegramError("");
    try {
      const response = await fetch(API_BASE + "/api/v1/telegram/test", {
        method: "POST",
        headers: { "content-type": "application/json", "x-telegram-settings-key": telegramSettingsKey },
        body: "{}"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pesan pengujian gagal dikirim.");
      setTelegramFeedback("Pesan percobaan berhasil dikirim ke Telegram.");
    } catch (e) {
      setTelegramError(e instanceof Error ? e.message : "Pesan pengujian gagal dikirim.");
    } finally {
      setTelegramBusy(false);
    }
  }, [telegramSettingsKey]);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const response = await fetch(ENDPOINT + "?limit=100", { cache: "no-store" });
      if (!response.ok) throw new Error("Bot notification API HTTP " + response.status);
      const result = await response.json() as BotPayload;
      setPayload(result);
      setError("");
      setLastChecked(new Date().toISOString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengambil arsip notifikasi bot.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadTelegramStatus();
    const timer = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(timer);
  }, [load, loadTelegramStatus]);

  const notifications = payload?.notifications || [];
  const visibleNotifications = useMemo(
    () => filter === "ALL" ? notifications : notifications.filter(item => category(item) === filter),
    [filter, notifications]
  );
  const stats = payload?.stats || initialStats;

  return <main className="site live-market-page bot-page">
    <header className="header live-market-header workspace-header">
      <a href="#home" className="brand" aria-label="Bitrade home" onClick={event => { event.preventDefault(); onBack(); }}>
        <span className="live-brand-wordmark">Bitrade</span>
      </a>
      <nav className="workspace-nav" aria-label="Navigasi trading">
        <button className="workspace-nav-link" onClick={() => onNavigate("market")}>Live Market</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("rules")}>8 Rule Strategy</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("news")}>News</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("status")}>Status</button>
        <button className="workspace-nav-link active" aria-current="page">Bot</button>
      </nav>
      <button className="live-market-back workspace-home" onClick={onBack}>← Home</button>
    </header>

    <section className="live-market-content bot-content">
      <div className="bot-heading">
        <div>
          <div className="section-kicker">BITRADE V2 · NOTIFICATION CENTER</div>
          <h1>Bot Notifications</h1>
          <p>Arsip notifikasi bot, sinyal, dan keputusan strategi yang diterima Bitrade V2.</p>
        </div>
        <button className="status-refresh" onClick={() => void load(true)} disabled={loading || refreshing}>
          <span className={refreshing ? "status-refresh-icon spinning" : "status-refresh-icon"}>↻</span>
          {refreshing ? "Memperbarui…" : "Refresh"}
        </button>
      </div>

      <section className="bot-connection-panel">
        <div className="bot-connection-indicator">
          <span className={payload?.ingestEnabled ? "bot-connection-dot ready" : "bot-connection-dot waiting"} />
          <div><strong>{payload?.ingestEnabled ? "API penerimaan aktif" : "Menunggu konfigurasi API"}</strong><small>{payload?.ingestEnabled ? "Endpoint siap menerima event dari mesin Bitrade V2 dan meneruskannya ke Telegram jika sudah terhubung." : "Halaman dan arsip sudah dibuat. Token API internal perlu diaktifkan sebelum mesin Bitrade V2 mengirim event."}</small></div>
        </div>
        <div className="bot-endpoint"><small>ENDPOINT PENERIMAAN</small><code>{ENDPOINT}</code></div>
      </section>

      <section className="bot-telegram-panel">
        <div className="bot-telegram-heading">
          <div>
            <div className="section-kicker">TELEGRAM DIRECT CONNECTION</div>
            <h2>Pengaturan Telegram</h2>
            <p>Hubungkan Telegram langsung ke Bitrade V2. Token dienkripsi di backend dan tidak ditampilkan kembali.</p>
          </div>
          <span className={telegramStatus?.configured ? "bot-telegram-status connected" : "bot-telegram-status"}>
            <i />{telegramStatus?.configured ? "TERHUBUNG" : "BELUM TERHUBUNG"}
          </span>
        </div>
        {telegramStatus?.configured ? <div className="bot-telegram-connected">
          <span>Bot <b>{telegramStatus.botUsername ? "@" + telegramStatus.botUsername : "sudah diverifikasi"}</b></span>
          <span>Chat ID <b>{telegramStatus.maskedChatId || "tersimpan"}</b></span>
          <span>Diperbarui <b>{formatTime(telegramStatus.updatedAt)}</b></span>
        </div> : null}
        {!telegramStatus?.settingsReady ? <div className="bot-telegram-notice">Backend belum siap menyimpan kredensial. Secret enkripsi dan kunci pengaturan perlu diaktifkan di Railway terlebih dahulu.</div> : null}
        <div className="bot-telegram-fields">
          <label>
            <span>TELEGRAM BOT TOKEN</span>
            <input type="password" autoComplete="off" value={telegramBotToken} onChange={event => setTelegramBotToken(event.target.value)} placeholder="Masukkan token dari BotFather" />
          </label>
          <label>
            <span>TELEGRAM CHAT ID</span>
            <input type="text" autoComplete="off" value={telegramChatId} onChange={event => setTelegramChatId(event.target.value)} placeholder="Contoh: 123456789 atau -100..." />
          </label>
          <label className="bot-telegram-admin-key">
            <span>KUNCI ADMIN PENGATURAN</span>
            <input type="password" autoComplete="off" value={telegramSettingsKey} onChange={event => setTelegramSettingsKey(event.target.value)} placeholder="Masukkan kunci pengaturan Bitrade V2" />
          </label>
        </div>
        <div className="bot-telegram-actions">
          <button onClick={() => void saveTelegram()} disabled={!telegramStatus?.settingsReady || telegramBusy || !telegramBotToken.trim() || !telegramChatId.trim() || !telegramSettingsKey.trim()}>
            {telegramBusy ? "Memproses…" : "Simpan Koneksi"}
          </button>
          <button className="secondary" onClick={() => void testTelegram()} disabled={!telegramStatus?.configured || telegramBusy || !telegramSettingsKey.trim()}>
            Kirim Test Message
          </button>
        </div>
        {telegramFeedback ? <div className="bot-telegram-feedback">{telegramFeedback}</div> : null}
        {telegramError ? <div className="bot-telegram-error">{telegramError}</div> : null}
        <small className="bot-telegram-footnote">Setelah terhubung, notifikasi yang dikirim ke API Bitrade V2 akan disimpan di arsip dan diteruskan ke chat Telegram ini. Kunci admin hanya digunakan selama sesi halaman ini.</small>
      </section>

      {error ? <div className="bot-error"><b>Arsip notifikasi belum dapat dimuat.</b><span>{error}</span><button onClick={() => void load(true)}>Coba lagi</button></div> : null}

      <div className="bot-stats-grid">
        <article className="bot-stat-card"><small>TOTAL NOTIFIKASI</small><strong>{stats.total.toLocaleString("id-ID")}</strong><span>Semua arsip tersimpan</span></article>
        <article className="bot-stat-card"><small>DITERIMA HARI INI</small><strong>{stats.today.toLocaleString("id-ID")}</strong><span>Zona waktu WIB</span></article>
        <article className="bot-stat-card"><small>LONG</small><strong className="positive">{stats.long.toLocaleString("id-ID")}</strong><span>Notifikasi sisi LONG</span></article>
        <article className="bot-stat-card"><small>SHORT</small><strong className="negative">{stats.short.toLocaleString("id-ID")}</strong><span>Notifikasi sisi SHORT</span></article>
        <article className="bot-stat-card"><small>REJECTED</small><strong>{stats.rejected.toLocaleString("id-ID")}</strong><span>Sinyal yang ditolak</span></article>
      </div>

      <section className="bot-archive-panel">
        <div className="bot-archive-heading">
          <div><div className="section-kicker">BOT EVENT LOG</div><h2>Riwayat notifikasi</h2><p>Notifikasi disimpan di PostgreSQL milik Bitrade V2.</p></div>
          <div className="bot-filter-group" role="group" aria-label="Filter notifikasi">
            {(["ALL", "LONG", "SHORT", "REJECTED", "INFO"] as Filter[]).map(value =>
              <button key={value} className={filter === value ? "selected" : ""} onClick={() => setFilter(value)}>{value === "ALL" ? "Semua" : value}</button>
            )}
          </div>
        </div>

        {loading && !payload ? <div className="bot-empty"><span className="bot-empty-icon">↻</span><b>Memuat arsip notifikasi…</b></div>
          : visibleNotifications.length === 0 ? <div className="bot-empty"><span className="bot-empty-icon">⌁</span><b>{notifications.length === 0 ? "Belum ada notifikasi bot" : "Tidak ada notifikasi pada filter ini"}</b><p>{notifications.length === 0 ? "Saat mesin Bitrade V2 mengirim event, notifikasi baru akan masuk dan tersimpan di halaman ini." : "Pilih filter lain untuk melihat kategori notifikasi lainnya."}</p></div>
          : <div className="bot-notification-list">
            {visibleNotifications.map(item => <article className="bot-notification-card" key={item.id}>
              <div className="bot-notification-top">
                <div className="bot-notification-tags">
                  <span className={"bot-event-tag " + tone(item)}>{category(item)}</span>
                  {item.rule_number ? <span className="bot-muted-tag">RULE #{item.rule_number}</span> : null}
                  {item.market_regime ? <span className="bot-muted-tag">{item.market_regime}</span> : null}
                </div>
                <time>{formatTime(item.occurred_at)}</time>
              </div>
              <p>{item.message}</p>
              <div className="bot-notification-meta">
                <span>{item.symbol || "BTCUSDT"}{item.price ? " · " + formatPrice(item.price) : ""}</span>
                <span>{item.signal_status || item.event_type || "INFO"}</span>
                <span>Diterima {formatTime(item.received_at)}</span>
              </div>
            </article>)}
          </div>}
      </section>
      <div className="bot-footer-meta">
        <span>Last checked: {formatTime(lastChecked)}</span>
        <span>Auto refresh 15 detik · Menampilkan maksimal 100 notifikasi terbaru</span>
      </div>
    </section>
  </main>;
}
