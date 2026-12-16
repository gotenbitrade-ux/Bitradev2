import { useState, type SVGProps } from "react";
import LiveMarket from "./LiveMarket";
import EightRule from "./EightRule";
import News from "./News";
import Status from "./Status";
import Bot from "./Bot";

const logo = "data:image/png;base64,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";

function MiniIcon({ type }: { type: "chip" | "layers" | "game" | "chart" }) {
  const common: SVGProps<SVGSVGElement> = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
  if (type === "chip") return <svg viewBox="0 0 48 48" {...common}><rect x="11" y="11" width="26" height="26" rx="4"/><path d="M18 4v7m12-7v7M18 37v7m12-7v7M4 18h7m-7 12h7m26-12h7m-7 12h7"/><path d="M19 19h10v10H19z"/></svg>;
  if (type === "layers") return <svg viewBox="0 0 48 48" {...common}><path d="m24 5 19 10-19 10L5 15 24 5Z"/><path d="m5 24 19 10 19-10M5 33l19 10 19-10"/></svg>;
  if (type === "game") return <svg viewBox="0 0 48 48" {...common}><path d="M13 15h22a8 8 0 0 1 7.5 5.2l3 9.2a5 5 0 0 1-7.7 5.6L30 29H18l-7.8 6a5 5 0 0 1-7.7-5.6l3-9.2A8 8 0 0 1 13 15Z"/><path d="M15 20v9m-4.5-4.5h9M33 22h.1M38 27h.1"/></svg>;
  return <svg viewBox="0 0 48 48" {...common}><path d="M7 40V26h8v14H7Zm13 0V16h8v24h-8Zm13 0V7h8v33h-8Z"/></svg>;
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [workspacePage, setWorkspacePage] = useState<"home" | "market" | "rules" | "news" | "status" | "bot">("home");
  const closeMenu = () => setMenuOpen(false);
  return workspacePage === "market" ? <LiveMarket onBack={() => setWorkspacePage("home")} onNavigate={setWorkspacePage} /> : workspacePage === "rules" ? <EightRule onBack={() => setWorkspacePage("home")} onNavigate={setWorkspacePage} /> : workspacePage === "news" ? <News onBack={() => setWorkspacePage("home")} onNavigate={setWorkspacePage} /> : workspacePage === "status" ? <Status onBack={() => setWorkspacePage("home")} onNavigate={setWorkspacePage} /> : workspacePage === "bot" ? <Bot onBack={() => setWorkspacePage("home")} onNavigate={setWorkspacePage} /> : (
    <main className="site" id="home">
      <header className="header">
        <a href="#home" className="brand" aria-label="Bitrade home"><img src={logo} alt="Bitrade" /></a>
        <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Buka navigasi"><span/><span/></button>
        <nav className={menuOpen ? "nav nav-open" : "nav"}>
          <a className="active" href="#home" onClick={closeMenu}>Home</a>
          <a href="#fitur" onClick={closeMenu}>Fitur</a>
          <a href="#strategi" onClick={closeMenu}>Strategi</a>
          <a href="#dokumentasi" onClick={closeMenu}>Dokumentasi</a>
          <a href="#harga" onClick={closeMenu}>Harga</a>
        </nav>
        <div className="nav-actions"><a className="login" href="#masuk">Masuk</a><a className="register" href="#daftar">Daftar Gratis</a></div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span/>AI CRYPTO TRADING PLATFORM</div>
          <h1>Trading Crypto<br/>Lebih Cerdas dengan<br/><strong>Bitrade</strong></h1>
          <p>Platform analisis pasar berbasis AI, strategi 8 Rule,<br className="desktop-break"/> dan simulasi trading profesional (Paper Trading).</p>
          <div className="hero-buttons"><a href="#fitur" className="primary">Mulai Gratis <span>→</span></a><a href="#demo" className="secondary">Lihat Demo</a></div>
          <button className="live-market-button" onClick={() => setWorkspacePage("market")}>LIVE MARKET</button>
        </div>

        <div className="hero-art" aria-label="Ilustrasi laptop dengan dashboard trading Bitrade">
          <div className="light-wave wave-one"/><div className="light-wave wave-two"/>
          <div className="laptop">
            <div className="screen-shell">
              <div className="screen">
                <div className="screen-brand"><img src={logo} alt="Bitrade"/></div>
                <div className="screen-layout">
                  <aside className="screen-sidebar">
                    <div className="side-active">▦ <span>Dashboard</span></div><div>⌁ <span>Signal</span></div><div>◫ <span>8 Rule</span></div><div>▤ <span>Jurnal</span></div><div>▣ <span>Portofolio</span></div><div>⚙ <span>Pengaturan</span></div>
                  </aside>
                  <div className="screen-main">
                    <div className="screen-top"><div><small>BTC/USDT</small><strong>48,900.00 <em>+1.72%</em></strong></div><div className="bullish">Market Status <b>Bullish</b></div></div>
                    <div className="screen-chart-row">
                      <div className="screen-chart">
                        <svg viewBox="0 0 420 175" preserveAspectRatio="none"><defs><linearGradient id="tradeLine" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#25d58a" stopOpacity=".25"/><stop offset="1" stopColor="#25d58a" stopOpacity="0"/></linearGradient></defs><path d="M0 144 L18 132 35 138 52 112 69 121 86 93 103 106 120 80 137 92 154 62 171 76 188 51 205 68 222 39 239 53 256 30 273 45 290 23 307 40 324 19 341 32 358 11 375 23 392 5 410 13" fill="none" stroke="#25d58a" strokeWidth="3" strokeLinejoin="round"/><path d="M0 144 L18 132 35 138 52 112 69 121 86 93 103 106 120 80 137 92 154 62 171 76 188 51 205 68 222 39 239 53 256 30 273 45 290 23 307 40 324 19 341 32 358 11 375 23 392 5 410 13 V175 H0Z" fill="url(#tradeLine)"/></svg>
                        <div className="chart-vol">{Array.from({length:27},(_,i)=><i key={i} style={{height:(12+(i*17)%34)+"px"}} className={i%4===0?"red":""}/>)}</div>
                        <div className="timeframes"><span>15m</span><span>1h</span><span>4h</span><span>1D</span><span>1W</span></div>
                      </div>
                      <div className="screen-metrics"><div><small>Open Interest</small><b>$28.45B <i>+3.21%</i></b></div><div><small>Funding Rate</small><b>+0.010%</b></div><div><small>L/S Ratio</small><b>1.32</b></div></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="laptop-base"><div className="trackpad"/></div>
          </div>
        </div>
      </section>

      <section className="feature-strip" id="fitur">
        <article><div className="feature-icon"><MiniIcon type="chip"/></div><div><h3>AI Signal</h3><p>Sinyal berbasis analisis<br/>multi-indikator.</p></div></article>
        <article><div className="feature-icon"><MiniIcon type="layers"/></div><div><h3>8 Rule Strategy</h3><p>Strategi utama berbasis<br/>Price, OI, dan Funding Rate.</p></div></article>
        <article><div className="feature-icon"><MiniIcon type="game"/></div><div><h3>Paper Trading</h3><p>Simulasi trading untuk<br/>uji strategi tanpa risiko.</p></div></article>
        <article><div className="feature-icon"><MiniIcon type="chart"/></div><div><h3>Analisis Pasar</h3><p>Data real-time, on-chain,<br/>dan berita terkurasi.</p></div></article>
      </section>

      <section className="below" id="strategi"><div className="section-kicker">STRATEGI BITRADE</div><h2>Analisis yang terstruktur.<br/><span>Keputusan yang lebih disiplin.</span></h2><p>Bitrade menggabungkan pembacaan kondisi pasar, strategi 8 Rule, dan simulasi paper trading. Semua keputusan dapat dievaluasi sebelum sistem live trading dipertimbangkan.</p></section>
      <section className="below secondary-section" id="dokumentasi"><div className="section-kicker">DOKUMENTASI</div><h2>Dibangun dari fondasi baru.</h2><p>Bitrade V2 dikembangkan secara independen dengan aplikasi, API, mesin trading, dan database khusus. Tahap awal difokuskan pada paper trading.</p><a href="https://github.com/gotenbitrade-ux/Bitradev2" target="_blank" rel="noreferrer">Lihat repository pengembangan ↗</a></section>
      <section className="pricing" id="harga"><div><div className="section-kicker">AKSES PLATFORM</div><h2>Mulai dari paper trading.</h2><p>Fitur dan paket layanan akan diumumkan setelah platform siap digunakan.</p></div><span className="coming-soon">COMING SOON</span></section>
      <footer><a href="#home" className="footer-brand"><img src={logo} alt="Bitrade"/></a><span>BITRADE V2 · AI CRYPTO TRADING PLATFORM</span><span>© 2026 BITRADE</span></footer>
    </main>
  );
}
