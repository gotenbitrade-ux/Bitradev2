import { useEffect, useMemo, useState } from "react";

type RulePayload = {
  source: "Binance";
  updatedAt: string;
  price: { priceChangePercent?: string } | null;
  futures: {
    premiumIndex: { lastFundingRate?: string } | null;
    oiTrend24h?: { status: "ok" | "unavailable"; direction: "up" | "down" | "flat" | "unknown"; changePercent: number | null; startTimestamp: number | null; endTimestamp: number | null; sampleCount: number; spanHours: number | null };
  };
  dataStatus: Record<string, "ok" | "error">;
};
type Direction = "up" | "down";
type FundingSign = "positive" | "negative";
type Rule = { id: number; price: Direction; oi: Direction; funding: FundingSign; title: string; action: string; detail: string };
const RULES: Rule[] = [
  {id:1,price:"up",oi:"up",funding:"positive",title:"Bullish expansion",action:"Kandidat LONG",detail:"Harga naik bersama OI. Posisi baru bertambah dan funding positif menunjukkan long membayar short."},
  {id:2,price:"up",oi:"up",funding:"negative",title:"Healthy correction",action:"Kandidat LONG pada pullback pertama",detail:"Harga naik dan OI naik, sementara funding negatif. Cari pullback pertama; jangan mengulang entry jika pantulan gagal menembus high sebelumnya."},
  {id:3,price:"up",oi:"down",funding:"positive",title:"Kondisi 3 · Tidak untuk entry",action:"NO ENTRY",detail:"Kombinasi ini dicatat sebagai kondisi pasar. Aturan entry yang disepakati tidak membuka posisi pada Rule 3."},
  {id:4,price:"up",oi:"down",funding:"negative",title:"Kondisi 4 · Tidak untuk entry",action:"NO ENTRY",detail:"Kombinasi ini dicatat sebagai kondisi pasar. Aturan entry yang disepakati tidak membuka posisi pada Rule 4."},
  {id:5,price:"down",oi:"down",funding:"negative",title:"Kondisi 5 · Tidak untuk entry",action:"NO ENTRY",detail:"Kombinasi ini dicatat sebagai kondisi pasar. Aturan entry yang disepakati tidak membuka posisi pada Rule 5."},
  {id:6,price:"down",oi:"down",funding:"positive",title:"Kondisi 6 · Tidak untuk entry",action:"NO ENTRY",detail:"Kombinasi ini dicatat sebagai kondisi pasar. Aturan entry yang disepakati tidak membuka posisi pada Rule 6."},
  {id:7,price:"down",oi:"up",funding:"negative",title:"First rebound SHORT setup",action:"Kandidat SHORT pada rebound pertama",detail:"Setelah low terbentuk, rebound pertama yang masuk Rule 7 dapat menjadi peluang SHORT. Jika sudah diambil lalu harga gagal membuat low baru, waspada dan jangan mengulang entry."},
  {id:8,price:"down",oi:"up",funding:"positive",title:"Bearish positioning",action:"Kandidat SHORT",detail:"Harga turun sementara OI bertambah dan funding positif. Ini kombinasi utama SHORT; konfirmasi struktur harga dan berita sebelum entry."}
];
const API_BASE=(import.meta.env.VITE_API_BASE_URL||"https://bitrade-v2-market-data-production.up.railway.app").replace(/\/$/,"");
const fmt=(n:number,d=2)=>n.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const when=(v:number|null|undefined)=>v?new Date(v).toLocaleString("id-ID",{dateStyle:"short",timeStyle:"short"}):"—";
function directionLabel(v:Direction|undefined){return v==="up"?"NAIK":v==="down"?"TURUN":"BELUM TERSEDIA";}
export default function EightRule({onBack}:{onBack:()=>void}){
 const [data,setData]=useState<RulePayload|null>(null);
 const [error,setError]=useState("");
 const [lastFetch,setLastFetch]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;const load=async()=>{try{const r=await fetch(`${API_BASE}/api/v1/market?symbol=BTCUSDT&interval=15m&limit=2`,{cache:"no-store"});if(!r.ok)throw new Error(`Market API HTTP ${r.status}`);const p=await r.json() as RulePayload;if(!active)return;setData(p);setError("");setLastFetch(Date.now());}catch(e){if(active)setError(e instanceof Error?e.message:"Gagal mengambil data Binance.");}finally{if(active)setLoading(false);}};void load();const t=window.setInterval(()=>void load(),15000);return()=>{active=false;window.clearInterval(t);};},[]);
 const priceRaw=Number(data?.price?.priceChangePercent);
 const oiChange=data?.futures.oiTrend24h?.changePercent;
 const fundingRaw=Number(data?.futures.premiumIndex?.lastFundingRate);
 const priceDir:Direction|undefined=Number.isFinite(priceRaw)&&priceRaw>0?"up":Number.isFinite(priceRaw)&&priceRaw<0?"down":undefined;
 const oiDir:Direction|undefined=data?.futures.oiTrend24h?.status==="ok"&&data.futures.oiTrend24h.direction==="up"?"up":data?.futures.oiTrend24h?.status==="ok"&&data.futures.oiTrend24h.direction==="down"?"down":undefined;
 const fundingSign:FundingSign|undefined=Number.isFinite(fundingRaw)&&fundingRaw>0?"positive":Number.isFinite(fundingRaw)&&fundingRaw<0?"negative":undefined;
 const freshness=data?.updatedAt?Date.now()-new Date(data.updatedAt).getTime():Infinity;
 const valid=!!data&&freshness>=-30000&&freshness<=180000&&data.dataStatus.spot24hTicker==="ok"&&data.dataStatus.futuresPremiumIndex==="ok"&&data.futures.oiTrend24h?.status==="ok"&&!!priceDir&&!!oiDir&&!!fundingSign;
 const activeRule=useMemo(()=>valid?RULES.find(r=>r.price===priceDir&&r.oi===oiDir&&r.funding===fundingSign):undefined,[valid,priceDir,oiDir,fundingSign]);
 const values=[
  {label:"Harga BTC 24 jam",value:Number.isFinite(priceRaw)?(priceRaw>0?"+":"")+fmt(priceRaw)+"%":"—",tone:priceDir==="up"?"positive":priceDir==="down"?"negative":"",detail:"Binance Spot · priceChangePercent"},
  {label:"Open Interest 24 jam",value:oiChange!==null&&oiChange!==undefined?(oiChange>0?"+":"")+fmt(oiChange)+"%":"—",tone:oiDir==="up"?"positive":oiDir==="down"?"negative":"",detail:data?.futures.oiTrend24h?.status==="ok"?`${data.futures.oiTrend24h.sampleCount} titik · ${fmt(data.futures.oiTrend24h.spanHours||0,1)} jam · sumOpenInterest BTC`:"Riwayat 24 jam belum lengkap"},
  {label:"Funding Rate",value:Number.isFinite(fundingRaw)?(fundingRaw*100>0?"+":"")+fmt(fundingRaw*100,4)+"%":"—",tone:fundingSign==="positive"?"positive":fundingSign==="negative"?"negative":"",detail:"Binance USDⓈ-M Futures · tanda funding"}
 ];
 return <main className="site live-market-page">
  <header className="header live-market-header"><a href="#home" className="brand" onClick={e=>{e.preventDefault();onBack();}}><span className="live-brand-wordmark">Bitrade</span></a><button className="live-market-back" onClick={onBack}>← Kembali ke Home</button></header>
  <section className="live-market-content rule-page">
   <div className="section-kicker">BITRADE V2 · BINANCE ONLY · 24H FRAMEWORK</div>
   <h1>8 Rule Strategy</h1>
   <p className="rule-intro">Klasifikasi kondisi BTC/USDT berdasarkan tiga input: arah harga 24 jam, perubahan Open Interest 24 jam, dan tanda Funding Rate. Timeframe formula tetap 24 jam; chart teknikal hanya sebagai konfirmasi.</p>
   {error&&<div className="market-alert">{error}</div>}
   <div className="rule-input-grid">{values.map(v=><article className="rule-input-card" key={v.label}><span>{v.label}</span><strong className={v.tone}>{v.value}</strong><small>{v.detail}</small></article>)}</div>
   <div className={valid?"rule-current":"rule-current rule-current-warn"}>
    <div className="rule-current-head"><span>{valid?"KLASIFIKASI SAAT INI":"KLASIFIKASI DITAHAN"}</span><b>{valid?"BINANCE DATA VALID":"DATA BELUM LENGKAP"}</b></div>
    {valid&&activeRule?<><div className="rule-current-main"><strong>RULE #{activeRule.id}</strong><span>{activeRule.title}</span></div><h2>{activeRule.action}</h2><p>{activeRule.detail}</p></>:<><h2>Belum ada Rule yang boleh ditetapkan.</h2><p>Semua tiga input harus tersedia dan valid. Khusus OI, riwayat Binance harus mencakup sekitar 24 jam dengan 25 titik per jam. Data hilang atau kedaluwarsa tidak boleh dipakai untuk klasifikasi.</p></>}
    <small>API snapshot: {data?.updatedAt?new Date(data.updatedAt).toLocaleString("id-ID"):"—"} · Pemeriksaan browser: {lastFetch?new Date(lastFetch).toLocaleTimeString("id-ID"):"—"} · {loading?"Memuat…":error?"API error":"Auto refresh 15 detik"}</small>
   </div>
   <div className="rule-matrix-heading"><div><div className="section-kicker">PETA KOMBINASI</div><h2>Delapan kondisi pasar</h2></div><span>Semua input menggunakan arah 24 jam / tanda funding</span></div>
   <div className="rule-grid">{RULES.map(r=><article key={r.id} className={activeRule?.id===r.id&&valid?"rule-card rule-card-active":"rule-card"}><div className="rule-card-top"><b>RULE #{r.id}</b><span>{r.action}</span></div><h3>{r.title}</h3><div className="rule-bits"><span>Harga <b className={r.price==="up"?"positive":"negative"}>{r.price==="up"?"NAIK":"TURUN"}</b></span><span>OI <b className={r.oi==="up"?"positive":"negative"}>{r.oi==="up"?"NAIK":"TURUN"}</b></span><span>Funding <b className={r.funding==="positive"?"positive":"negative"}>{r.funding==="positive"?"POSITIF":"NEGATIF"}</b></span></div><p>{r.detail}</p></article>)}</div>
   <section className="rule-guidance"><div className="section-kicker">ATURAN EKSEKUSI</div><h2>Filter sebelum mengambil posisi</h2><div className="rule-guidance-grid"><article><h3>LONG · Rule 1 dan 2</h3><p>Rule 1 adalah kandidat LONG utama. Rule 2 hanya untuk pullback pertama dalam siklus bullish. Jika peluang Rule 2 sudah diambil, pantulan gagal menembus high sebelumnya dan Rule 2 muncul lagi, perlakukan sebagai peringatan—bukan entry kedua, kecuali high sebelumnya berhasil ditembus dan kondisi kembali ke Rule 1.</p><p><b>Filter berita:</b> Rule 1 tidak boleh diambil jika berita bearish atau netral.</p></article><article><h3>SHORT · Rule 7 dan 8</h3><p>Rule 8 adalah kandidat SHORT utama setelah low baru terbentuk. Pada rebound pertama, Rule 7 dapat menjadi peluang SHORT. Jika peluang Rule 7 sudah diambil lalu harga turun tetapi gagal menembus low sebelumnya, jangan mengulang SHORT kecuali low itu ditembus kembali.</p><p><b>Filter berita:</b> Rule 8 tidak boleh diambil jika berita bullish.</p></article><article><h3>Rule 3, 4, 5, dan 6</h3><p>Tidak membuka posisi. Tetap dicatat sebagai kondisi pasar agar perpindahan antar-rule dapat dipantau. Kondisi bearish saja tidak otomatis mengizinkan SHORT.</p></article><article><h3>Konfirmasi teknikal</h3><p>EMA, RSI, divergence, struktur candle, dan volume hanya menjadi konfirmasi tambahan. Indikator tersebut tidak mengubah klasifikasi 8 Rule dan tidak menggantikan input 24 jam.</p></article></div></section>
   <div className="rule-disclaimer">Mode informasi dan paper-trading framework. Halaman ini hanya mengklasifikasikan kombinasi data Binance; tidak mengirim order dan tidak mengaktifkan live trading. Pemeriksaan berita dan siklus entry harus dikonfirmasi terpisah sebelum paper entry.</div>
   <div className="market-footer-status">Source: Binance Spot + Binance USDⓈ-M Futures · {loading?"Memuat data…":error?"Data unavailable":"Refresh otomatis 15 detik"} · Formula: 24 jam</div>
  </section>
 </main>;
}
