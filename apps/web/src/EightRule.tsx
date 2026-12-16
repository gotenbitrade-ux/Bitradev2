import { useEffect, useState } from "react";

type MarketSnapshot = {
  updatedAt?: string;
  price?: { priceChangePercent?: string } | null;
  futures?: {
    premiumIndex?: { lastFundingRate?: string } | null;
    oiTrend24h?: { status?: string; direction?: string; changePercent?: number | null; sampleCount?: number; spanHours?: number | null } | null;
  };
  dataStatus?: Record<string, string>;
};
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "https://bitrade-v2-market-data-production.up.railway.app").replace(/\/$/, "");
const RULES = [
  { id: 1, price: "Naik", oi: "Naik", funding: "Positif", label: "BULLISH", name: "BULLISH", summary: "Harga naik · OI naik · Funding positif", body: "Harga menguat bersamaan dengan bertambahnya kontrak terbuka. Funding positif menunjukkan LONG membayar SHORT. Kombinasi ini menjadi kondisi utama untuk mencari peluang LONG dalam strategi.", focus: "Cari entry LONG, tetapi tetap periksa apakah harga sudah terlalu jauh naik, resistance terdekat, volume, dan invalidasi struktur." },
  { id: 2, price: "Naik", oi: "Naik", funding: "Negatif", label: "SIAGA", name: "SIAGA", summary: "Harga naik · OI naik · Funding negatif", body: "Harga masih naik dan OI bertambah, tetapi funding negatif berarti SHORT membayar LONG. Dalam siklus LONG kita, kondisi ini dapat muncul sebagai koreksi sehat atau pullback pertama saat tren naik melemah sementara.", focus: "Cari peluang LONG pada pullback pertama jika struktur naik masih bertahan. Jangan otomatis menganggap setiap kemunculan Rule 2 sebagai entry baru." },
  { id: 3, price: "Naik", oi: "Turun", funding: "Positif", label: "NETRAL", name: "NETRAL", summary: "Harga naik · OI turun · Funding positif", body: "Harga naik sementara OI berkurang. Kenaikan bisa terjadi ketika posisi ditutup, termasuk short covering, bukan selalu karena pembukaan posisi baru yang mendukung tren.", focus: "Hindari mengejar LONG hanya karena harga sedang naik. Tunggu struktur dan OI memberi kejelasan." },
  { id: 4, price: "Naik", oi: "Turun", funding: "Negatif", label: "NETRAL", name: "NETRAL", summary: "Harga naik · OI turun · Funding negatif", body: "Harga naik, tetapi jumlah kontrak terbuka berkurang dan funding negatif. Ketiga data belum memberikan konfirmasi arah yang kuat untuk entry berdasarkan strategi inti.", focus: "Observasi. Perhatikan apakah harga mampu mempertahankan kenaikan dan apakah OI kembali bertambah." },
  { id: 5, price: "Turun", oi: "Turun", funding: "Negatif", label: "NETRAL", name: "NETRAL", summary: "Harga turun · OI turun · Funding negatif", body: "Harga turun bersamaan dengan OI turun. Ini dapat mencerminkan pengurangan atau penutupan kontrak selama penurunan. Funding negatif menunjukkan SHORT membayar LONG, tetapi tidak sendirinya membuktikan pembalikan.", focus: "Jangan langsung membuka SHORT hanya karena harga turun. Amati apakah tekanan jual berlanjut atau penutupan posisi mulai meredakan tren." },
  { id: 6, price: "Turun", oi: "Turun", funding: "Positif", label: "KONFIRMASI", name: "KONFIRMASI", summary: "Harga turun · OI turun · Funding positif", body: "Harga dan OI sama-sama turun, sementara funding positif berarti LONG membayar SHORT. Kombinasi ini menjadi konteks konfirmasi bahwa posisi LONG sedang menanggung biaya funding ketika harga melemah dan kontrak berkurang.", focus: "Konfirmasi kondisi tekanan pada sisi LONG; bukan sinyal SHORT mandiri. Periksa level low, support, volume, dan perubahan struktur." },
  { id: 7, price: "Turun", oi: "Naik", funding: "Negatif", label: "SIAGA", name: "SIAGA", summary: "Harga turun · OI naik · Funding negatif", body: "Harga turun saat OI bertambah. Eksposur futures sedang meningkat di tengah penurunan, sedangkan funding negatif menunjukkan SHORT membayar LONG. Ini adalah kondisi siaga yang perlu dibaca bersama siklus SHORT.", focus: "Setelah Rule 8 membentuk low baru, perhatikan rebound pertama. Jika kondisi berubah menjadi Rule 7, strategi kita mencari peluang SHORT pada retest/rebound tersebut." },
  { id: 8, price: "Turun", oi: "Naik", funding: "Positif", label: "BEARISH", name: "BEARISH", summary: "Harga turun · OI naik · Funding positif", body: "Harga turun ketika OI bertambah, dan funding positif berarti LONG membayar SHORT. Posisi terbuka bertambah selama harga melemah. Ini merupakan kondisi utama untuk mencari peluang SHORT dalam strategi.", focus: "Sinyal SHORT kuat ketika penurunan membentuk low baru. Tetap tentukan invalidasi dan hindari mengejar harga setelah penurunan terlalu jauh." }
] as const;
function RuleCard({ rule }: { rule: typeof RULES[number] }) {
  return <article className="playbook-rule-card">
    <div className="playbook-rule-top"><b>RULE {String(rule.id).padStart(2,"0")}</b><span className={"playbook-label label-"+rule.label.toLowerCase()}>{rule.label}</span></div>
    <h3>{rule.name}</h3><strong className="playbook-rule-summary">{rule.summary}</strong>
    <p>{rule.body}</p><div className="playbook-focus"><b>Fokus:</b> {rule.focus}</div>
  </article>;
}
export default function EightRule({ onBack, onNavigate }: { onBack: () => void; onNavigate: (page: "market" | "rules" | "news" | "status" | "bot") => void }) {
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null);
  const [apiStatus, setApiStatus] = useState("Memuat snapshot Binance…");
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/v1/market?symbol=BTCUSDT&interval=15m&limit=2`, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json() as MarketSnapshot;
        if (!active) return;
        setSnapshot(payload); setApiStatus("Snapshot API diterima");
      } catch (error) {
        if (active) setApiStatus(error instanceof Error ? `Snapshot unavailable: ${error.message}` : "Snapshot unavailable");
      }
    };
    void load();
    const timer = window.setInterval(load, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  const priceChange = Number(snapshot?.price?.priceChangePercent);
  const oiChange = snapshot?.futures?.oiTrend24h?.changePercent;
  const funding = Number(snapshot?.futures?.premiumIndex?.lastFundingRate);
  const oiReady = snapshot?.futures?.oiTrend24h?.status === "ok";
  const fundingReady = snapshot?.dataStatus?.futuresPremiumIndex === "ok" && Number.isFinite(funding) && funding !== 0;
  const spotReady = snapshot?.dataStatus?.spot24hTicker === "ok" && Number.isFinite(priceChange) && priceChange !== 0;
  const futuresPriceReady = snapshot?.dataStatus?.futures24hTicker === "ok";
  const allReady = futuresPriceReady && oiReady && fundingReady;
  return <main className="site live-market-page">
    <header className="header live-market-header workspace-header">
      <a href="#home" className="brand" onClick={e => { e.preventDefault(); onBack(); }}><span className="live-brand-wordmark">Bitrade</span></a>
      <nav className="workspace-nav" aria-label="Navigasi trading">
        <button className="workspace-nav-link" onClick={() => onNavigate("market")}>Live Market</button>
        <button className="workspace-nav-link active" onClick={() => onNavigate("rules")}>8 Rule Strategy</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("news")}>News</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("status")}>Status</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("bot")}>Bot</button>
      </nav>
      <button className="live-market-back workspace-home" onClick={onBack}>← Home</button>
    </header>
    <section className="live-market-content rule-page playbook-page">
      <div className="section-kicker">STRATEGY PLAYBOOK · BINANCE USDⓈ-M FUTURES</div>
      <h1>Delapan Rule Harga · Open Interest · Funding</h1>
      <p className="rule-intro">Panduan membaca kondisi pasar BTC Futures berdasarkan tiga komponen utama dalam jendela waktu 24 jam.</p>

      <section className="playbook-live">
        <div className="playbook-section-head"><div><div className="section-kicker">LIVE DATA CHECK</div><h2>Snapshot Binance</h2></div><span>{apiStatus}</span></div>
        <div className="rule-input-grid">
          <article className="rule-input-card"><span>Perubahan harga 24 jam</span><strong className={spotReady ? (priceChange > 0 ? "positive" : "negative") : ""}>{spotReady ? (priceChange > 0 ? "+" : "") + priceChange.toFixed(2) + "%" : "—"}</strong><small>API saat ini mengembalikan ticker Spot. Belum dipakai untuk klasifikasi Futures.</small></article>
          <article className="rule-input-card"><span>Perubahan Open Interest 24 jam</span><strong className={oiReady && oiChange !== null && oiChange !== undefined ? (oiChange > 0 ? "positive" : oiChange < 0 ? "negative" : "") : ""}>{oiReady && oiChange !== null && oiChange !== undefined ? (oiChange > 0 ? "+" : "") + oiChange.toFixed(2) + "%" : "—"}</strong><small>{oiReady ? `${snapshot?.futures?.oiTrend24h?.sampleCount ?? 0} titik historis · ${(snapshot?.futures?.oiTrend24h?.spanHours ?? 0).toFixed(1)} jam` : "Riwayat OI 24 jam belum lengkap"}</small></article>
          <article className="rule-input-card"><span>Tanda Funding Rate</span><strong className={fundingReady ? (funding > 0 ? "positive" : "negative") : ""}>{fundingReady ? (funding > 0 ? "POSITIF" : "NEGATIF") : "—"}</strong><small>{fundingReady ? (funding * 100).toFixed(4) + "% · Binance USDⓈ-M Futures" : "Funding belum tersedia"}</small></article>
        </div>
        <p className="playbook-data-note">{allReady ? "Ketiga input tersedia, termasuk harga Futures 24 jam." : "Klasifikasi live ditahan: API V2 saat ini belum menyediakan field ticker harga USDⓈ-M Futures 24 jam yang tervalidasi. Angka harga Spot di atas hanya ditampilkan sebagai referensi dan tidak menggantikan input strategi."} Formula strategi hanya memakai tiga input 24 jam. Data 6 jam dan 12 jam tidak digunakan.</p>
      </section>

      <section className="playbook-section">
        <div className="section-kicker">01 · DASAR STRATEGI</div><h2>Tiga data inti Binance USDⓈ-M Futures</h2>
        <div className="playbook-basics">
          <article><h3>Perubahan harga 24 jam</h3><p>Menentukan apakah harga sedang naik atau turun dibanding periode 24 jam sebelumnya.</p></article>
          <article><h3>Perubahan Open Interest (OI) sekitar 24 jam</h3><p>Menunjukkan apakah total kontrak futures terbuka bertambah atau berkurang. OI naik berarti eksposur kontrak bertambah; OI turun berarti posisi ditutup atau berkurang. OI sendiri tidak menunjukkan apakah penambahan posisi itu LONG atau SHORT.</p></article>
          <article><h3>Tanda Funding Rate</h3><p>Positif berarti LONG membayar SHORT; negatif berarti SHORT membayar LONG. Funding adalah konteks posisi/perpetual, bukan penentu arah harga sendirian.</p></article>
        </div>
        <div className="playbook-callout"><b>Aturan timeframe:</b> keputusan klasifikasi memakai data 24 jam. Jangan mencampur data 6 jam atau 12 jam ke dalam delapan kombinasi. Chart, candle, volume, RSI, EMA, support/resistance hanya menjadi lapisan konfirmasi, bukan pengganti rumus.</div>
      </section>

      <section className="playbook-section">
        <div className="section-kicker">MEKANISME PASAR</div><h2>Short Squeeze &amp; Long Squeeze</h2>
        <div className="playbook-basics squeeze-grid">
          <article><span className="squeeze-tag">SHORT SQUEEZE</span><h3>Apa itu Short Squeeze?</h3><p>Short squeeze terjadi ketika harga naik dengan cepat sehingga trader yang membuka posisi SHORT mulai mengalami kerugian dan sebagian menutup posisi dengan membeli kembali kontrak.</p><p>Penutupan SHORT secara beramai-ramai dapat menambah tekanan beli dan mendorong harga naik lebih jauh. Jika banyak posisi SHORT menggunakan leverage, likuidasi dapat memperkuat gerakan tersebut.</p><p><b>Yang perlu diamati:</b> kenaikan harga yang cepat, penurunan OI saat posisi ditutup, serta lonjakan volume atau likuidasi SHORT jika datanya tersedia.</p></article>
          <article><span className="squeeze-tag">LONG SQUEEZE</span><h3>Apa itu Long Squeeze?</h3><p>Long squeeze terjadi ketika harga turun dengan cepat sehingga trader yang membuka posisi LONG mulai mengalami kerugian dan sebagian menutup posisi dengan menjual kontrak.</p><p>Penutupan LONG secara beramai-ramai dapat menambah tekanan jual dan mendorong harga turun lebih jauh. Jika banyak posisi LONG menggunakan leverage, likuidasi dapat memperkuat penurunan.</p><p><b>Yang perlu diamati:</b> penurunan harga yang cepat, penurunan OI saat posisi ditutup, serta lonjakan volume atau likuidasi LONG jika datanya tersedia.</p></article>
        </div>
        <div className="playbook-callout"> <b>Hubungannya dengan 8 Rule:</b> Funding positif berarti LONG membayar SHORT dan dapat menjadi konteks risiko kepadatan LONG; funding negatif berarti SHORT membayar LONG dan dapat menjadi konteks risiko kepadatan SHORT. Namun, tanda atau nilai funding saja tidak membuktikan squeeze akan terjadi. Baca bersama arah harga, perubahan OI, volume, dan struktur pasar. Squeeze adalah mekanisme yang mungkin terjadi, bukan sinyal entry otomatis.</div>
      </section>

      <section className="playbook-section">
        <div className="section-kicker">02 · MATRIKS DELAPAN KOMBINASI</div><h2>Peta delapan kondisi pasar</h2>
        <div className="playbook-table-wrap"><table className="playbook-table"><thead><tr><th>Rule</th><th>Harga 24J</th><th>OI 24J</th><th>Funding</th><th>Label</th></tr></thead><tbody>{RULES.map(rule=><tr key={rule.id}><td><b>{rule.id}</b></td><td>{rule.price}</td><td>{rule.oi}</td><td>{rule.funding}</td><td><span className={"playbook-label label-"+rule.label.toLowerCase()}>{rule.label}</span></td></tr>)}</tbody></table></div>
      </section>

      <section className="playbook-section">
        <div className="section-kicker">03 · PENJELASAN SETIAP RULE</div><h2>Delapan kombinasi, delapan konteks</h2>
        <div className="playbook-rule-grid">{RULES.map(rule=><RuleCard key={rule.id} rule={rule}/>)}</div>
      </section>

      <section className="playbook-section">
        <div className="section-kicker">04 · ATURAN SIKLUS LONG</div><h2>Mulai dari Rule 1</h2>
        <div className="playbook-steps">
          <article><b>01</b><div><h3>Mulai dari Rule 1</h3><p>Rule 1 adalah kondisi bullish utama. Cari peluang LONG dengan konfirmasi struktur harga, candle, volume, serta level risiko.</p></div></article>
          <article><b>02</b><div><h3>Pullback pertama: Rule 2</h3><p>Jika tren naik mengalami koreksi pertama dan Rule 2 muncul, cari kesempatan LONG selama struktur naik belum rusak. Ini diperlakukan sebagai pullback pertama, bukan perubahan strategi.</p></div></article>
          <article><b>03</b><div><h3>Rule 2 muncul lagi setelah LONG pertama</h3><p>Jika LONG pertama sudah diambil, harga rebound tetapi gagal menembus high sebelumnya, lalu Rule 2 muncul kembali, jangan mengambil LONG kedua secara otomatis. Perlakukan sebagai peringatan bahwa momentum naik mungkin melemah.</p></div></article>
          <article><b>04</b><div><h3>Kapan kewaspadaan berkurang?</h3><p>Jika harga berhasil menembus high sebelumnya, struktur dapat kembali mendukung kelanjutan tren dan Rule 1 dapat menjadi acuan bullish lagi.</p></div></article>
        </div>
      </section>

      <section className="playbook-section">
        <div className="section-kicker">05 · ATURAN SIKLUS SHORT</div><h2>Mulai dari Rule 8 dan low baru</h2>
        <div className="playbook-steps">
          <article><b>01</b><div><h3>Mulai dari Rule 8 dan low baru</h3><p>Rule 8 menjadi kondisi SHORT utama. Sinyalnya lebih kuat ketika harga membentuk low baru. Periksa apakah penembusan low valid dan bukan sekadar wick sesaat.</p></div></article>
          <article><b>02</b><div><h3>Rebound pertama: Rule 7</h3><p>Setelah low terbentuk, jika harga rebound pertama dan kondisi berubah menjadi Rule 7, cari peluang SHORT pada rebound/retest. Tujuannya bukan mengejar candle turun, tetapi menunggu reaksi harga pada area yang relevan.</p></div></article>
          <article><b>03</b><div><h3>Rule 7 muncul lagi setelah SHORT pertama</h3><p>Jika peluang SHORT Rule 7 sudah diambil, harga turun lagi tetapi gagal menembus low sebelumnya, berhati-hatilah. Jangan membuka SHORT baru hanya karena Rule 7 muncul kembali.</p></div></article>
          <article><b>04</b><div><h3>Kapan peluang SHORT dapat dipertimbangkan lagi?</h3><p>Tunggu harga menembus low sebelumnya lagi. Penembusan low baru menghidupkan kembali konteks kelanjutan bearish yang menjadi dasar strategi.</p></div></article>
        </div>
      </section>

      <section className="playbook-section">
        <div className="section-kicker">06 · KONFIRMASI CHART &amp; MANAJEMEN RISIKO</div><h2>Konfirmasi, bukan pengganti rumus</h2>
        <div className="playbook-basics confirm-grid">
          <article><h3>Struktur pasar</h3><p>Identifikasi higher high/higher low pada tren naik atau lower high/lower low pada tren turun.</p></article>
          <article><h3>Candle dan volume</h3><p>Gunakan untuk menilai kualitas penembusan, penolakan level, dan kekuatan gerak.</p></article>
          <article><h3>Support/resistance</h3><p>Tandai area reaksi dan tentukan level yang membatalkan skenario.</p></article>
          <article><h3>RSI, EMA, dan divergence</h3><p>Hanya alat bantu konfirmasi momentum. Tidak menggantikan kombinasi Harga–OI–Funding.</p></article>
          <article><h3>Invalidasi</h3><p>Sebelum entry, tentukan kondisi harga/struktur yang membuktikan ide LONG atau SHORT tidak lagi valid.</p></article>
        </div>
        <div className="playbook-callout">Rumus delapan Rule adalah kerangka klasifikasi kondisi, bukan jaminan hasil. OI agregat Binance tidak mengungkap identitas atau arah setiap posisi baru. Selalu evaluasi data sumber, likuiditas, biaya, dan risiko leverage.</div>
      </section>
      <footer className="playbook-footer">Panduan strategi internal BTC Trading Intelligence · Timeframe klasifikasi 24 jam · Sumber utama: Binance USDⓈ-M Futures. Chart teknikal berfungsi sebagai konfirmasi saja.</footer>
    </section>
  </main>;
}
