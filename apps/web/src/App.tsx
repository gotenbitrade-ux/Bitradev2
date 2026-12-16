import { useState } from "react";

const sections = ["Dashboard", "Market Status", "Signals", "Auto Trade", "Portfolio", "Journal"] as const;
type Section = (typeof sections)[number];

export default function App() {
  const [active, setActive] = useState<Section>("Dashboard");
  const title = active === "Dashboard" ? "A new foundation. Built from zero." : active + " is being built from zero.";

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">B</span><div><strong>BITRADE</strong><small>VERSION 2.0</small></div></div>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {sections.map((section) => (
            <button key={section} className={active === section ? "nav-item active" : "nav-item"} onClick={() => setActive(section)}>
              <span className="nav-dot" />{section}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom"><span className="status-dot" /> V2 FOUNDATION</div>
      </aside>
      <section className="content">
        <header className="topbar"><div><span className="eyebrow">BITRADE V2 / WORKSPACE</span><h1>{active}</h1></div><span className="mode-pill">PAPER MODE · ONLY</span></header>
        <section className="welcome">
          <span className="eyebrow">CLEAN-ROOM BUILD</span>
          <h2>{title}</h2>
          <p>Bitrade V2 berjalan sebagai proyek independen. Tidak ada kode, Worker, database, atau konfigurasi dari repository lama yang digunakan.</p>
          <div className="welcome-meta"><span><i className="status-dot" /> Repository connected</span><span>Cloudflare architecture planned</span><span>Paper trading only</span></div>
        </section>
        <section className="grid">
          <article className="panel"><span className="eyebrow">MARKET DATA</span><strong>Awaiting connection</strong><p>V2 market-data adapters belum diaktifkan.</p></article>
          <article className="panel"><span className="eyebrow">AUTO TRADE</span><strong>Disabled</strong><p>Execution belum berjalan sampai risk engine dan paper ledger selesai diuji.</p></article>
          <article className="panel"><span className="eyebrow">PORTFOLIO</span><strong>—</strong><p>Saldo dan posisi akan dihitung dari ledger V2.</p></article>
          <article className="panel"><span className="eyebrow">JOURNAL</span><strong>—</strong><p>Setiap keputusan dan transaksi akan memiliki catatan audit.</p></article>
        </section>
        <footer>BITRADE V2 · INDEPENDENT IMPLEMENTATION · NO LEGACY CODE</footer>
      </section>
    </main>
  );
}
