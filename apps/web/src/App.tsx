type FeatureIconName = "bolt" | "layers" | "chart" | "shield";

const features: { title: string; description: string; icon: FeatureIconName }[] = [
  {
    title: "Multi-Market",
    description: "ETH, SOL, HYPE, BNB, dan XAU dalam satu platform",
    icon: "bolt",
  },
  {
    title: "Auto Paper Trade",
    description: "Simulasi trading otomatis berbasis strategi",
    icon: "layers",
  },
  {
    title: "Jurnal & Statistik",
    description: "Pantau performa dan evaluasi strategi",
    icon: "chart",
  },
  {
    title: "Aman & Fleksibel",
    description: "Uji strategi tanpa risiko modal nyata",
    icon: "shield",
  },
];

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path
        d="M5 5h23.3C38.5 5 44 9.1 44 16c0 4.2-2.2 7.2-6.1 9 5.1 1.5 7.8 5 7.8 9.7C45.7 42 39.8 47 29.2 47H5V5Zm10 8v8h13.1c3.8 0 5.7-1.3 5.7-4s-1.9-4-5.7-4H15Zm0 16v9h14.3c4.2 0 6.1-1.5 6.1-4.5S33.5 29 29.3 29H15Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12h15M13 5l7 7-7 7" />
    </svg>
  );
}

function FeatureIcon({ name }: { name: FeatureIconName }) {
  const common = {
    viewBox: "0 0 32 32",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "bolt":
      return (
        <svg {...common}>
          <path d="M18.5 2.8 7 17h8l-1.5 12.2L25 14h-8l1.5-11.2Z" />
        </svg>
      );
    case "layers":
      return (
        <svg {...common}>
          <path d="m16 3 12 6.5L16 16 4 9.5 16 3Z" />
          <path d="m4 16 12 6.5L28 16M4 22.5 16 29l12-6.5" />
        </svg>
      );
    case "chart":
      return (
        <svg {...common}>
          <path d="M5 27V18h6v9M14 27V11h6v16M23 27V4h6v23" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M16 3 27 7v8.2c0 6.2-4.5 10.8-11 13.8C9.5 26 5 21.4 5 15.2V7l11-4Z" />
          <path d="m11.5 15.8 3.1 3.1 6.2-6.4" />
        </svg>
      );
  }
}

export default function App() {
  return (
    <div className="page-shell" id="home">
      <header className="site-header">
        <a className="brand" href="#home" aria-label="BITRADE.HOMES home">
          <BrandMark />
          <span className="brand-name">
            <strong>BITRADE</strong><span>.HOMES</span>
          </span>
        </a>

        <nav className="primary-nav" aria-label="Navigasi utama">
          <a className="nav-link active" href="#home">Home</a>
          <a className="nav-link" href="#markets">Markets</a>
          <a className="nav-link" href="#features">Fitur</a>
          <a className="nav-link" href="#about">Tentang</a>
        </nav>

        <a className="header-cta" href="#markets">Mulai Sekarang</a>
      </header>

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">AUTOMATED MULTI-MARKET PAPER TRADING</p>
            <h1 id="hero-title">
              One Platform.
              <br />
              Five Markets.
              <br />
              <span>Automated Paper Trading.</span>
            </h1>
            <p className="hero-description">
              Uji dan kembangkan strategi trading otomatis secara aman melalui
              paper trading di ETH, SOL, HYPE, BNB, dan XAU dalam satu platform
              yang sederhana, cepat, dan profesional.
            </p>
            <a className="primary-cta" href="#markets">
              Mulai Paper Trading
              <span className="cta-arrow"><ArrowIcon /></span>
            </a>
          </div>

          <div className="hero-art" id="markets">
            <img
              src="/market-tiles.webp"
              alt="Lima market yang tersedia di BITRADE.HOMES: ETH, SOL, HYPE, BNB, dan XAU"
              fetchPriority="high"
            />
          </div>
        </section>

        <section className="features" id="features" aria-label="Keunggulan BITRADE.HOMES">
          {features.map((feature) => (
            <article className="feature-item" key={feature.title}>
              <span className="feature-icon">
                <FeatureIcon name={feature.icon} />
              </span>
              <span className="feature-copy">
                <strong>{feature.title}</strong>
                <span>{feature.description}</span>
              </span>
            </article>
          ))}
        </section>
      </main>

      <footer className="site-footer" id="about">
        <a className="footer-brand" href="#home">
          <BrandMark />
          <span>BITRADE.HOMES</span>
        </a>
        <span>Automated Paper Trading · ETH · SOL · HYPE · BNB · XAU</span>
      </footer>
    </div>
  );
}
