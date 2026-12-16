import { useMemo, useState } from "react";

type Sentiment = "positive" | "negative" | "neutral";
type Filter = "all" | Sentiment;
type NewsItem = {
  id: number;
  title: string;
  source: string;
  category?: string;
  time: string;
  url: string;
  summary: string;
  sentiment: Sentiment;
  impact: string;
};

const NEWS: NewsItem[] = [
  {
    id: 1,
    title: "Aksi jual akibat kekhawatiran kuantum: apa langkah berikutnya bagi dana kripto likuid?",
    source: "The Block",
    time: "16 Des · 01.25 WIB",
    url: "https://www.theblock.co/newsletters/the-funding/2026-12-15-quantum-sell-off-whats-next-for-crypto-liquid-funds-455072",
    summary: "Kekhawatiran terhadap komputasi kuantum memicu aksi jual dan membuat Bitcoin turun hampir 30% dalam tiga hari. The Block menanyakan kepada pengelola dana kripto likuid tentang posisi mereka, cara mereka melihat risiko, dan hal yang mereka pantau selanjutnya.",
    sentiment: "negative",
    impact: "Tekanan harga dan meningkatnya penghindaran risiko menjadi sentimen negatif jangka pendek."
  },
  {
    id: 2,
    title: "Kriptografer Yale mengungkap metode baru untuk membuat Bitcoin lebih tahan terhadap ancaman kuantum",
    source: "Bitcoin Magazine",
    time: "15 Des · 23.00 WIB",
    url: "https://bitcoinmagazine.com/videos/yale-cryptographer-reveals-new-method-to-make-your-bitcoin-quantum-safe",
    summary: "Ben Fisch, kriptografer Yale sekaligus CEO Espresso Systems, memaparkan metode yang diusulkan untuk menambahkan kunci kedua agar Bitcoin lebih siap menghadapi ancaman kuantum, tanpa perubahan pada aturan konsensus jaringan.",
    sentiment: "positive",
    impact: "Perkembangan mitigasi risiko keamanan dapat memperkuat keyakinan jangka panjang, tetapi metode ini tetap perlu ditinjau dan diadopsi."
  },
  {
    id: 3,
    title: "Bitcoin yang tidak aktif selama 15 tahun bergerak dalam jumlah rekor, menurut Galaxy",
    source: "Cointelegraph",
    category: "Bitcoin",
    time: "15 Des · 22.02 WIB",
    url: "https://cointelegraph.com/news/record-23100-btc-dormant-15-years-moves-galaxy?utm_source=rss_feed&utm_medium=rss_tag_bitcoin&utm_campaign=rss_partner_inbound",
    summary: "Sekitar 23.100 BTC yang tidak aktif selama 15 tahun dilaporkan kembali bergerak. Perpindahan ini terjadi bersamaan dengan migrasi koin lama ke alamat yang dinilai memiliki paparan lebih rendah terhadap potensi serangan kriptografi.",
    sentiment: "neutral",
    impact: "Perpindahan koin lama belum membuktikan aksi jual atau akumulasi; arah dampaknya belum jelas."
  },
  {
    id: 4,
    title: "Mark Palmer dari StoneX mempertahankan rekomendasi beli MSTR dengan target US$435 dan melihat potensi pemulihan pada 2027",
    source: "Bitcoin Magazine",
    time: "15 Des · 21.00 WIB",
    url: "https://bitcoinmagazine.com/videos/stonexs-mark-palmer-mstr-435-buy-rating-intact-sees-significant-rebound-in-2027",
    summary: "Analis senior StoneX Mark Palmer mempertahankan rekomendasi beli untuk Strategy (MSTR) dengan target US$435 dan memperkirakan pemulihan signifikan pada 2027, meskipun pasar menghadapi kekhawatiran terkait AI dan komputasi kuantum.",
    sentiment: "positive",
    impact: "Prospek positif pada saham perusahaan yang memiliki eksposur besar terhadap Bitcoin dapat mendukung sentimen, tetapi bukan sinyal langsung untuk harga BTC."
  },
  {
    id: 5,
    title: "John Williams dari Fed New York memperkirakan pengetatan lanjutan tahun depan; inflasi 2% baru tercapai pada 2029",
    source: "Bitcoin Magazine",
    time: "15 Des · 20.58 WIB",
    url: "https://bitcoinmagazine.com/news/new-york-feds-williams-sees-tightening",
    summary: "Presiden Fed New York John Williams mengatakan proyeksinya mengasumsikan pengetatan kebijakan lebih lanjut pada tahun depan. Ia memperkirakan inflasi baru kembali ke target 2% pada 2029.",
    sentiment: "negative",
    impact: "Prospek kebijakan moneter yang lebih ketat dapat menekan aset berisiko, termasuk Bitcoin."
  },
  {
    id: 6,
    title: "Lyn Alden membahas ancaman peretasan AI terhadap Bitcoin dan pasar",
    source: "Bitcoin Magazine",
    time: "15 Des · 20.00 WIB",
    url: "https://bitcoinmagazine.com/videos/lyn-alden-on-bitcoin-ai-hackings-threat-to-markets",
    summary: "Lyn Alden membahas kekhawatiran tentang peretasan berbantuan AI. Ringkasan artikel menyebut dugaan peretasan terhadap Bitcoin belum terkonfirmasi, sedangkan masalah keamanan pada sejumlah perusahaan teknologi dinilai nyata.",
    sentiment: "neutral",
    impact: "Risiko keamanan perlu dipantau, tetapi materi berita ini tidak menunjukkan adanya serangan terkonfirmasi terhadap jaringan Bitcoin."
  },
  {
    id: 7,
    title: "Harga produsen AS turun lebih sedikit dari perkiraan saat Bitcoin merosot ke US$44.000",
    source: "Cointelegraph",
    category: "Bitcoin",
    time: "15 Des · 18.03 WIB",
    url: "https://cointelegraph.com/markets/us-producer-prices-fall-inflation-pressures-persist-bitcoin",
    summary: "Harga produsen AS turun lebih sedikit dari perkiraan, menandakan tekanan inflasi masih bertahan. Bitcoin turun hampir 4% dan pasar tetap mencermati kemungkinan kenaikan suku bunga Fed pada Januari.",
    sentiment: "negative",
    impact: "Data inflasi yang lebih kuat dari perkiraan dan pelemahan harga BTC memberi tekanan pada sentimen pasar."
  },
  {
    id: 8,
    title: "Laporan Nakamoto dan UTXO menguraikan usulan peningkatan ketahanan kuantum Bitcoin berbasis SHRINCS",
    source: "Bitcoin Magazine",
    time: "15 Des · 17.36 WIB",
    url: "https://bitcoinmagazine.com/news/nakamoto-and-utxo-report-explains-bitcoins",
    summary: "Seri riset Nakamoto dan UTXO memperkirakan sekitar 7,16 juta BTC, atau 35,6% dari pasokan yang belum dibelanjakan, berada pada alamat dengan kunci publik yang terlihat. Laporan ini membahas usulan peningkatan ketahanan kuantum berbasis SHRINCS.",
    sentiment: "neutral",
    impact: "Ini merupakan pembahasan risiko dan proposal peningkatan keamanan, bukan laporan bahwa serangan kuantum telah terjadi."
  },
  {
    id: 9,
    title: "Gemini menyatakan mungkin menjual Bitcoin untuk memenuhi penebusan produk imbal hasil ritel senilai US$50 juta",
    source: "CoinDesk",
    time: "15 Des · 17.03 WIB",
    url: "https://www.coindesk.com/business/2026/12/15/gemini-says-it-may-sell-bitcoin-to-meet-redemptions-on-proposed-usd50-million-retail-yield-product",
    summary: "Gemini mengungkapkan kemungkinan menjual sebagian kepemilikan Bitcoin untuk memenuhi penebusan pada produk imbal hasil ritel senilai US$50 juta yang masih diusulkan. Artikel juga menyebut saham Gemini menyentuh rekor terendah.",
    sentiment: "negative",
    impact: "Kemungkinan penjualan BTC untuk memenuhi penebusan menambah potensi tekanan pasokan, meskipun belum berarti penjualan pasti terjadi."
  },
  {
    id: 10,
    title: "Strategy mengakui penerbitan saham preferen STRC berlebihan saat pembelian kembali mencapai US$2,6 miliar",
    source: "Bitcoin Magazine",
    time: "15 Des · 16.30 WIB",
    url: "https://bitcoinmagazine.com/news/strategy-mstr-admits-it-over-issued-strc",
    summary: "Strategy mengakui pernah menerbitkan STRC melebihi jumlah yang semestinya pada periode Februari hingga Mei. Pada periode tersebut, perusahaan disebut menerbitkan saham preferen sekitar US$5–6 miliar; pembelian kembali STRC yang disebut dalam laporan mencapai US$2,6 miliar.",
    sentiment: "negative",
    impact: "Masalah pendanaan perusahaan dapat mengurangi fleksibilitas pembelian BTC dan menambah ketidakpastian pada salah satu pembeli korporasi besar."
  },
  {
    id: 11,
    title: "Porsi pasokan Bitcoin yang berada dalam posisi rugi mencapai level tertinggi dalam 11 tahun saat BTC menghapus kenaikan mingguan pertamanya sejak Oktober",
    source: "The Block",
    time: "15 Des · 16.05 WIB",
    url: "https://www.theblock.co/news/markets/2026-12-15-share-bitcoin-supply-held-at-loss-11-year-high-btc-erases-first-weekly-gain-since-october-455632",
    summary: "K33 memperkirakan sekitar 60,7% pasokan Bitcoin yang beredar sedang berada dalam posisi rugi—proporsi tertinggi sejak 2015. BTC juga menghapus kenaikan mingguan pertamanya sejak Oktober.",
    sentiment: "negative",
    impact: "Porsi pasokan dalam posisi rugi yang tinggi menunjukkan tekanan pada pemegang BTC dan sentimen pasar yang lemah."
  },
  {
    id: 12,
    title: "Mike McGlone dari Bloomberg menyebut Bitcoin sangat mengikuti pergerakan saham dan memperingatkan target US$10.000",
    source: "Bitcoin Magazine",
    time: "15 Des · 15.46 WIB",
    url: "https://bitcoinmagazine.com/news/bloombergs-mike-mcglone-calls-stock-slide",
    summary: "Ahli strategi komoditas senior Bloomberg Intelligence Mike McGlone mengatakan Bitcoin sangat mengikuti pergerakan saham dan mempertahankan target harga US$10.000. Ia juga memperkirakan total imbal hasil S&P 500 dapat berakhir negatif pada akhir tahun.",
    sentiment: "negative",
    impact: "Prospek harga yang sangat bearish dan korelasi dengan pasar saham menjadi sentimen negatif; ini merupakan pandangan analis, bukan kepastian harga."
  },
  {
    id: 13,
    title: "Strategy mengakui kesalahan: “Kami menerbitkan STRC secara berlebihan”",
    source: "CoinDesk",
    time: "15 Des · 14.55 WIB",
    url: "https://www.coindesk.com/markets/2026/12/15/saylor-s-strategy-acknowledges-mistakes-we-did-over-issue-strc",
    summary: "Strategy mengakui penerbitan saham preferen STRC sebelumnya berlebihan. Perusahaan disebut terpaksa menjual saham biasa untuk menopang STRC, sementara laju pembelian Bitcoin melambat.",
    sentiment: "negative",
    impact: "Perlambatan pembelian BTC dan tekanan pendanaan Strategy berpotensi melemahkan salah satu sumber permintaan korporasi."
  },
  {
    id: 14,
    title: "Ledger melacak kelemahan Taproot Bitcoin ke bug pada sistem pembangkit angka acak",
    source: "Bitcoin Magazine",
    time: "15 Des · 14.05 WIB",
    url: "https://bitcoinmagazine.com/news/ledger-traces-bitcoin-taproot-flaw",
    summary: "Ledger menerbitkan laporan teknis yang mengaitkan kelemahan Taproot dengan fungsi pembangkit angka acak pada sistem operasinya. Perusahaan mengatakan bekerja sama dengan penyelidik untuk melacak dan membekukan dana yang terdampak.",
    sentiment: "negative",
    impact: "Temuan kelemahan keamanan dapat mengganggu kepercayaan pengguna, walaupun laporan ini mengaitkan masalah dengan implementasi dompet dan bukan kerusakan konsensus Bitcoin."
  },
  {
    id: 15,
    title: "Strive menaikkan dividen SATA menjadi 13,50% saat saham preferennya diperdagangkan di bawah nilai pari",
    source: "Bitcoin Magazine",
    time: "15 Des · 13.18 WIB",
    url: "https://bitcoinmagazine.com/news/strive-asst-raises-sata-dividend-to-13-50",
    summary: "Strive menaikkan tingkat dividen tahunan saham preferen SATA menjadi 13,50% dari 13,25%, berlaku mulai 1 Januari. Saham preferen tersebut sebelumnya ditutup sekitar 32% di bawah nilai nominal US$100.",
    sentiment: "neutral",
    impact: "Berita ini terkait pembiayaan perusahaan, tetapi materi yang tersedia belum menunjukkan dampak langsung terhadap harga atau permintaan Bitcoin."
  }
];

// Latest manually curated news item available to the market detector.
// This is a static News-page snapshot, not a live RSS feed.
export const MARKET_NEWS_SENTIMENT = NEWS[0] ? {
  sentiment: NEWS[0].sentiment,
  source: NEWS[0].source,
  time: NEWS[0].time,
  title: NEWS[0].title
} : null;

const SENTIMENT_LABEL: Record<Sentiment, string> = {
  positive: "POSITIF",
  negative: "NEGATIF",
  neutral: "NETRAL"
};

export default function News({ onBack, onNavigate }: {
  onBack: () => void;
  onNavigate: (page: "market" | "rules" | "news" | "status" | "bot") => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const counts = useMemo(() => ({
    all: NEWS.length,
    positive: NEWS.filter(item => item.sentiment === "positive").length,
    negative: NEWS.filter(item => item.sentiment === "negative").length,
    neutral: NEWS.filter(item => item.sentiment === "neutral").length
  }), []);
  const filteredNews = useMemo(
    () => filter === "all" ? NEWS : NEWS.filter(item => item.sentiment === filter),
    [filter]
  );

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Semua" },
    { id: "positive", label: "Positif" },
    { id: "negative", label: "Negatif" },
    { id: "neutral", label: "Netral" }
  ];

  return <main className="site live-market-page news-page">
    <header className="header live-market-header workspace-header">
      <a href="#home" className="brand" onClick={event => { event.preventDefault(); onBack(); }}>
        <span className="live-brand-wordmark">Bitrade</span>
      </a>
      <nav className="workspace-nav" aria-label="Navigasi trading">
        <button className="workspace-nav-link" onClick={() => onNavigate("market")}>Live Market</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("rules")}>8 Rule Strategy</button>
        <button className="workspace-nav-link active" aria-current="page">News</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("status")}>Status</button>
        <button className="workspace-nav-link" onClick={() => onNavigate("bot")}>Bot</button>
      </nav>
      <button className="live-market-back workspace-home" onClick={onBack}>← Home</button>
    </header>

    <section className="live-market-content news-content">
      <div className="news-heading">
        <div>
          <div className="section-kicker">BITCOIN MARKET INTELLIGENCE</div>
          <h1>Berita BTC</h1>
          <p>Berita Bitcoin dari sumber pilihan, diterjemahkan ke Bahasa Indonesia.</p>
        </div>
        <div className="news-updated">
          <span className="news-live-dot" />
          <div><small>PEMBARUAN SUMBER</small><strong>16 Des · 11.30 WIB</strong></div>
        </div>
      </div>

      <div className="news-summary-row">
        <div className="news-summary-main"><strong>{NEWS.length}</strong><span>berita diterjemahkan</span></div>
        <div className="news-summary-sub">
          <span><b className="positive">{counts.positive}</b> Positif</span>
          <span><b className="negative">{counts.negative}</b> Negatif</span>
          <span><b className="neutral">{counts.neutral}</b> Netral</span>
        </div>
      </div>

      <div className="news-toolbar">
        <div className="news-filters" role="group" aria-label="Filter sentimen berita">
          {filters.map(option => (
            <button
              key={option.id}
              type="button"
              className={filter === option.id ? "news-filter active" : "news-filter"}
              aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}
            >
              {option.label}<span>{counts[option.id]}</span>
            </button>
          ))}
        </div>
        <span className="news-showing">Menampilkan {filteredNews.length} dari {NEWS.length} berita</span>
      </div>

      <div className="news-legend" aria-label="Keterangan warna sentimen">
        <span><i className="positive" />Positif</span>
        <span><i className="negative" />Negatif</span>
        <span><i className="neutral" />Netral / belum jelas</span>
        <small>Warna judul mengikuti sentimen berita terhadap pasar BTC.</small>
      </div>

      {filteredNews.length > 0 ? <div className="news-list">
        {filteredNews.map(item => (
          <article className="news-card" key={item.id}>
            <div className="news-card-top">
              <div className="news-source">{item.source}{item.category ? <span>· {item.category}</span> : null}</div>
              <time>{item.time}</time>
            </div>
            <h2 className={item.sentiment}>
              <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
            </h2>
            <p className="news-description">{item.summary}</p>
            <div className="news-card-bottom">
              <span className={"news-sentiment " + item.sentiment}>{SENTIMENT_LABEL[item.sentiment]}</span>
              <p>{item.impact}</p>
              <a href={item.url} target="_blank" rel="noreferrer" className="news-source-link">Baca sumber ↗</a>
            </div>
          </article>
        ))}
      </div> : <div className="news-empty">Tidak ada berita untuk filter ini.</div>}

      <div className="news-data-note">
        <b>Catatan cakupan:</b> materi yang dikirim menyebut 26 berita, tetapi hanya 15 berita dengan tautan dan informasi lengkap yang tersedia dalam pesan. Halaman ini memuat 15 berita tersebut; 11 berita lainnya belum ditambahkan agar tidak membuat judul atau ringkasan yang tidak bersumber.
      </div>
      <div className="news-method-note">
        <b>Metode klasifikasi:</b> sentimen pada daftar ini merupakan penilaian editorial berdasarkan isi berita dan potensi dampaknya terhadap pasar BTC, bukan sinyal trading atau hasil model AI yang berjalan otomatis pada setiap pembaruan. Berita netral digunakan saat arah dampaknya belum jelas atau hanya berupa laporan/riset tanpa katalis harga yang tegas.
      </div>
    </section>
  </main>;
}
