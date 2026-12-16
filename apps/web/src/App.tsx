import { useState } from "react";\n\nconst bitradeLogo = "data:image/webp;base64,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";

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
        <a className="wordmark" href="#home" aria-label="Bitrade home" onClick={closeMenu}><img className="brand-logo" src={bitradeLogo} alt="Bitrade" /></a>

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
        <a className="wordmark footer-wordmark" href="#home"><img className="brand-logo" src={bitradeLogo} alt="Bitrade" /></a>
        <span>INDEPENDENTLY BUILT · BITRADE V2</span>
        <span>© 2026 BITRADE. ALL RIGHTS RESERVED.</span>
      </footer>
    </main>
  );
}
