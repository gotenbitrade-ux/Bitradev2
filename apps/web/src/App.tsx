import { useState } from "react";

const capabilities = [
  {
    number: "01",
    title: "Market Intelligence",
    description: "Satukan data harga, open interest, funding rate, dan kondisi pasar untuk membaca pergerakan Bitcoin dengan konteks yang lebih utuh.",
    tag: "MARKET CONTEXT",
    icon: "◈"
  },
  {
    number: "02",
    title: "AI Strategy Engine",
    description: "Evaluasi peluang LONG dan SHORT dengan alasan yang transparan, pengujian strategi, dan kontrol risiko sebelum eksekusi.",
    tag: "DECISION SYSTEM",
    icon: "⌘"
  },
  {
    number: "03",
    title: "Autonomous Paper Trading",
    description: "Uji keputusan mesin secara otomatis dalam lingkungan simulasi. Setiap order, posisi, dan hasil tercatat untuk dievaluasi.",
    tag: "PAPER EXECUTION",
    icon: "↗"
  },
  {
    number: "04",
    title: "Portfolio & Trade Journal",
    description: "Pantau ekuitas, posisi terbuka, performa, dan riwayat keputusan melalui pencatatan yang konsisten dan dapat diaudit.",
    tag: "PERFORMANCE",
    icon: "▤"
  }
];

const workflow = [
  ["01", "Observe", "Mengumpulkan dan memvalidasi data pasar."],
  ["02", "Understand", "Menganalisis kondisi dan peluang pasar."],
  ["03", "Decide", "Mengevaluasi strategi serta batas risiko."],
  ["04", "Execute", "Menjalankan simulasi dan mencatat hasil."]
];

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="landing">
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label="Bitrade V2 home" onClick={closeMenu}>
          <span className="wordmark-symbol">B</span>
          <span className="wordmark-copy"><strong>BITRADE</strong><small>INTELLIGENCE PLATFORM</small></span>
        </a>

        <button className="menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          <span /><span />
        </button>

        <nav className={menuOpen ? "main-nav open" : "main-nav"} aria-label="Main navigation">
          <a href="#platform" onClick={closeMenu}>Platform</a>
          <a href="#how-it-works" onClick={closeMenu}>How it works</a>
          <a href="#architecture" onClick={closeMenu}>Architecture</a>
          <a className="nav-cta" href="#platform" onClick={closeMenu}>Explore platform <span>↗</span></a>
        </nav>
      </header>

      <section className="hero" id="home">
        <div className="hero-copy">
          <div className="eyebrow"><span className="live-dot" /> A NEW STANDARD IN TRADING INTELLIGENCE</div>
          <h1>See the market.<br />Understand the move.<br /><span>Trade with clarity.</span></h1>
          <p className="hero-description">
            Intelligence before execution. Bitrade brings market data, AI-driven strategy research, and disciplined trade management into one unified platform.
          </p>
          <div className="hero-actions">
            <a className="button-primary" href="#platform">Discover Bitrade <span>↗</span></a>
            <a className="button-secondary" href="#how-it-works"><span className="play-icon">▶</span> How it works</a>
          </div>
          <div className="hero-footnote"><span className="mini-check">✓</span> Built independently from the ground up <span className="footnote-separator">·</span> Paper trading first</div>
        </div>

        <div className="hero-visual" aria-label="Illustrative trading intelligence interface">
          <div className="visual-glow" />
          <div className="visual-topline"><span>BITRADE / MARKET INTELLIGENCE</span><span className="visual-secure"><i /> SYSTEM CONCEPT</span></div>
          <div className="visual-heading"><div><small>MARKET OVERVIEW</small><strong>Intelligence at a glance.</strong></div><span className="visual-period">BTC / USDT</span></div>
          <div className="chart-card">
            <div className="chart-labels"><span>MARKET STRUCTURE</span><span>ILLUSTRATIVE PREVIEW</span></div>
            <svg className="market-chart" viewBox="0 0 620 250" role="img" aria-label="Illustrative market price line, not live market data">
              <defs>
                <linearGradient id="chartArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#b7f36b" stopOpacity=".22"/><stop offset="100%" stopColor="#b7f36b" stopOpacity="0"/></linearGradient>
                <linearGradient id="chartLine" x1="0" x2="1" y1="0" y2="0"><stop offset="0%" stopColor="#6eaa4b"/><stop offset="100%" stopColor="#c8ff82"/></linearGradient>
              </defs>
              <g className="chart-grid">
                <path d="M0 35H620M0 85H620M0 135H620M0 185H620M0 235H620" />
                <path d="M70 0V250M190 0V250M310 0V250M430 0V250M550 0V250" />
              </g>
              <path className="chart-area" d="M0 190 L28 177 L55 187 L82 150 L110 164 L138 135 L164 149 L190 115 L218 126 L246 102 L273 119 L300 84 L328 96 L356 65 L383 83 L410 59 L438 74 L465 48 L493 62 L520 34 L548 47 L576 23 L600 33 L620 12 V250 H0Z" />
              <path className="chart-line" d="M0 190 L28 177 L55 187 L82 150 L110 164 L138 135 L164 149 L190 115 L218 126 L246 102 L273 119 L300 84 L328 96 L356 65 L383 83 L410 59 L438 74 L465 48 L493 62 L520 34 L548 47 L576 23 L600 33 L620 12" />
              <circle cx="620" cy="12" r="5" className="chart-point" />
            </svg>
            <div className="chart-axis"><span>ILLUSTRATIVE DATA</span><span>MARKET DATA CONNECTOR: NOT YET ACTIVE</span></div>
          </div>
          <div className="visual-bottom">
            <div className="signal-preview"><span className="preview-icon">◈</span><div><small>STRATEGY INTELLIGENCE</small><strong>Context before signal</strong></div><span className="preview-arrow">↗</span></div>
            <div className="signal-preview"><span className="preview-icon">⌁</span><div><small>EXECUTION ENVIRONMENT</small><strong>Paper mode first</strong></div><span className="preview-status">SAFE</span></div>
          </div>
          <div className="visual-caption">DESIGNED FOR PRECISION. BUILT FOR DISCIPLINE.</div>
        </div>
        <div className="hero-scroll"><span /> SCROLL TO EXPLORE</div>
      </section>

      <section className="trust-strip" aria-label="Platform principles">
        <div><span className="strip-icon">◈</span><strong>DATA-DRIVEN</strong><small>Market context, not noise</small></div>
        <div><span className="strip-icon">⌘</span><strong>AI-ASSISTED</strong><small>Explainable strategy research</small></div>
        <div><span className="strip-icon">◎</span><strong>RISK-AWARE</strong><small>Simulation before live execution</small></div>
        <div><span className="strip-icon">▤</span><strong>FULLY TRACEABLE</strong><small>Decisions and trade history</small></div>
      </section>

      <section className="platform-section section-wrap" id="platform">
        <div className="section-intro">
          <div><span className="eyebrow">THE BITRADE ECOSYSTEM / 01</span><h2>Everything connected.<br /><span>One intelligence layer.</span></h2></div>
          <p>From understanding market conditions to reviewing every trade, each part of Bitrade is designed to work as one coherent system.</p>
        </div>
        <div className="capability-grid">
          {capabilities.map((item) => (
            <article className="capability-card" key={item.number}>
              <div className="capability-top"><span>{item.number} / 04</span><span className="capability-icon">{item.icon}</span></div>
              <div className="capability-content"><span className="capability-tag">{item.tag}</span><h3>{item.title}</h3><p>{item.description}</p></div>
              <div className="capability-bottom"><span>CORE PLATFORM MODULE</span><span>↗</span></div>
            </article>
          ))}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="section-wrap process-inner">
          <div className="process-heading"><span className="eyebrow">THE INTELLIGENCE LOOP / 02</span><h2>From raw data<br />to <span>informed action.</span></h2><p>A disciplined workflow connects every market observation to a reasoned decision and a measurable outcome.</p></div>
          <div className="process-list">
            {workflow.map(([number, title, description]) => (
              <div className="process-step" key={number}><span className="process-number">{number}</span><div><h3>{title}</h3><p>{description}</p></div><span className="process-arrow">↗</span></div>
            ))}
          </div>
        </div>
      </section>

      <section className="architecture-section section-wrap" id="architecture">
        <div className="architecture-copy"><span className="eyebrow">BUILT ON A CLEAN FOUNDATION / 03</span><h2>Independent by design.<br /><span>Engineered for what’s next.</span></h2><p>Bitrade V2 is being developed from the ground up, with its own application, API, trading engine, and data layer. No inherited legacy code. No hidden dependency on the previous platform.</p><a className="text-link" href="https://github.com/gotenbitrade-ux/Bitradev2" target="_blank" rel="noreferrer">View development repository <span>↗</span></a></div>
        <div className="architecture-stack">
          <div className="stack-item"><span className="stack-index">01</span><div><strong>BITRADE WEB</strong><small>Interface & experience</small></div><span className="stack-status">IN DEVELOPMENT</span></div>
          <div className="stack-connector" />
          <div className="stack-item"><span className="stack-index">02</span><div><strong>INTELLIGENCE API</strong><small>Cloudflare Workers</small></div><span className="stack-status">IN DEVELOPMENT</span></div>
          <div className="stack-connector" />
          <div className="stack-item"><span className="stack-index">03</span><div><strong>TRADING & RISK ENGINE</strong><small>Paper execution first</small></div><span className="stack-status">IN DEVELOPMENT</span></div>
          <div className="stack-connector" />
          <div className="stack-item"><span className="stack-index">04</span><div><strong>DATA & LEDGER</strong><small>Dedicated V2 database</small></div><span className="stack-status">IN DEVELOPMENT</span></div>
        </div>
      </section>

      <section className="closing-section">
        <div className="closing-glow" />
        <span className="eyebrow">THE NEXT CHAPTER STARTS HERE</span>
        <h2>Think clearly.<br /><span>Trade intelligently.</span></h2>
        <p>One platform. A complete view of the market. A more disciplined way to approach every decision.</p>
        <a className="button-primary" href="#home">Back to top <span>↑</span></a>
      </section>

      <footer className="site-footer">
        <a className="wordmark footer-wordmark" href="#home"><span className="wordmark-symbol">B</span><span className="wordmark-copy"><strong>BITRADE</strong><small>INTELLIGENCE PLATFORM</small></span></a>
        <span>INDEPENDENTLY BUILT · BITRADE V2</span>
        <span>© 2026 BITRADE. ALL RIGHTS RESERVED.</span>
      </footer>
    </main>
  );
}
