// Mergen OS - Video Studio 2.0 koordinatoru.
// 3 kanal: ai (Yapay zeka & otomasyon), crypto (Piyasa ozeti), mergen (Mergen OS tanitim).
// Akis: canli veri (RSS + Binance) -> LLM storyboard -> studio/studio.py render (sirali kuyruk) -> content tablosu (ready) -> onayla yayin.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { db, audit } = require('./core/db');
// Is seridi iptali (core/jobs.js sinyali): iptal edildiyse kodlu hata atar; sinyal yoksa hicbir sey yapmaz.
const cancelled = signal => { if (signal && signal.aborted) throw Object.assign(new Error('Is iptal edildi.'), { code: 'JOB_CANCELLED' }); };

try { db.exec('ALTER TABLE content ADD COLUMN storyboard TEXT'); } catch (e) { /* sema */ }
try { db.exec('ALTER TABLE content ADD COLUMN channel TEXT'); } catch (e) { /* sema */ }
try { db.exec('ALTER TABLE content ADD COLUMN qc TEXT'); } catch (e) { /* sema */ }

const ROOT = path.join(__dirname, '..');
const STUDIO_DIR = path.join(ROOT, 'studio');
const OUT_ROOT = process.env.STUDIO_OUT || path.join(ROOT, 'data', 'videos');
const PY = process.env.STUDIO_PYTHON || require('./core/paths').venvPy('studio');

// Kaynaklar 2026-11-04'te genisletildi (kullanici: "cok az kaynak tariyor"): her biri canli denendi; Reddit/HN istek sinirina takildigi icin yok
const FEEDS = {
  ai: ['https://techcrunch.com/category/artificial-intelligence/feed/', 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml', 'https://venturebeat.com/category/ai/feed/', 'https://huggingface.co/blog/feed.xml',
    'https://arstechnica.com/ai/feed/', 'https://www.technologyreview.com/topic/artificial-intelligence/feed', 'https://www.wired.com/feed/tag/ai/latest/rss', 'https://openai.com/news/rss.xml',
    'https://blog.google/technology/ai/rss/', 'https://www.marktechpost.com/feed/', 'https://news.mit.edu/rss/topic/artificial-intelligence2'],
  crypto: ['https://www.coindesk.com/arc/outboundfeeds/rss/', 'https://cointelegraph.com/rss', 'https://decrypt.co/feed', 'https://www.theblock.co/rss.xml', 'https://bitcoinmagazine.com/.rss/full/',
    'https://cryptoslate.com/feed/', 'https://cryptonews.com/news/feed/', 'https://beincrypto.com/feed/', 'https://cryptopotato.com/feed/', 'https://u.today/rss', 'https://www.newsbtc.com/feed/'],
  // Turkiye gundemi (2026-10-11): genel haber kaynaklari; yalniz baslik okunur, icerik dis icerik sayilir
  tr: ['https://www.trthaber.com/sondakika.rss', 'https://www.ntv.com.tr/gundem.rss', 'https://feeds.bbci.co.uk/turkce/rss.xml'],
};

const CHANNELS = {
  ai: { name: 'Mergen AI', brief: 'Yapay zeka araclari, otomasyon ve yeni modeller. Izleyiciye bugun uygulayabilecegi somut fayda ver: arac adi, ne ise yarar, nasil kullanilir.' },
  crypto: { name: 'Mergen Markets', brief: 'Gunluk kripto piyasa ozeti. SADECE verilen fiyat verisini ve haber basliklarini kullan; rakam uydurma. Yatirim tavsiyesi verme; sonda "not financial advice" de.' },
  explains: { name: 'Mergen Explains', brief: 'Karmasik konulari sade ve gorsel anlatan kanal: bir sey nasil calisir, neden oyle olur. Tek fikir, somut bir benzetme, dogrulanabilir bilgi. Abarti, tahmin ve tavsiye yok; emin olunmayan sey soylenmez.' },
  mergen: { name: 'Mergen OS', brief: 'Mergen OS\'un kendini tanittigi kanal. Mergen birinci agizdan konusur ("I am Mergen..."). Gercek ozelliklerini anlat: yerel+bulut beyin, sesli komut (Hey Mergen), ekran/bilgisayar kontrolu, onay kuyrugu ile guvenlik, otomatik video uretimi, paper trade, telefondan erisim, kendini gelistirme. Abartma, olmayan ozellik uydurma (orn. "%100 offline" deme; bulut + yerel hibrit). Ozellikleri anlatirken "diagram" tipiyle nasil calistigini goster. En az 2 sahnede kendi arayuzunu CANLI goster: {\"type\":\"demo\",\"url\":\"<hud_url>\",\"viewport\":\"desktop\",\"actions\":[{\"do\":\"wait\",\"s\":1},{\"do\":\"hover\",\"text\":\"Revenue Hub\"},{\"do\":\"type\",\"selector\":\"#input\",\"text\":\"Hey Mergen, make todays video\"}]} (Enter BASMA).' },
  promo: { name: 'Product & Company Promo', brief: 'Firma, urun, marka ve web siteleri icin profesyonel tanitim ve vitrin videosu. Sirketin veya urunun sundugu degeri, cozdugu problemi, one cikan ozelliklerini, web sitesi detaylarini ve AI gorsellerini harmanlayarak anlat. Sonunda guclu bir eylem cagrisi (CTA) ver.' },
  custom: { name: 'Custom Showcase', brief: 'Kullanicinin belirttigi ozel konu, marka, urun veya web sitesi icin video uretimi. Konunun baglamina uygun, ozgun ve etkileyici senaryo ve gorseller olustur.' },
};

const MERGEN_FACTS = [
  'Yerel model (Qwen3.5-4B, llama.cpp) + Gemini bulut beyni; bulut giderse yerelde calismaya devam eder',
  '"Hey Mergen" uyandirma kelimesi ve Turkce sesli yanit',
  'Ekrani gorur, fare/klavye ve gercek Chrome ile islem yapar',
  'Riskli her islem once onay kuyruguna duser; sifre/2FA asla girmez',
  'Her gun kendi videolarini senaryodan montaja kadar uretir (bu video dahil)',
  'Paper trade motoru: grid stratejisi, gunluk zarar limiti, gecmis veride test',
  'Telefondan HUD ve bildirimlerle erisim (sadece kullanicinin cihazlari)',
  'Haftalik olarak kendi kodunda iyilestirme onerir, testten gecerse onayla uygular',
];

function parseRss(xml, max = 8) {
  const items = [];
  const re = /<(item|entry)[\s>][\s\S]*?<\/\1>/g; let m;
  while ((m = re.exec(xml)) && items.length < max) {
    const b = m[0];
    const pick = tag => { const r = b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`)); return r ? r[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim() : ''; };
    const link = (b.match(/<link[^>]*href="([^"]+)"/) || [])[1] || pick('link');
    const title = pick('title').replace(/&amp;/g, '&').replace(/&#8217;|&#039;/g, "'").replace(/&quot;/g, '"');
    if (title) items.push({ title, link, date: pick('pubDate') || pick('updated') || pick('published') });
  }
  return items;
}

async function headlines(channel, max = 12) {
  const out = [];
  await Promise.all((FEEDS[channel] || []).map(async u => {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'MergenOS/3.0 (+rss)' }, signal: AbortSignal.timeout(10000) });
      const host = new URL(u).hostname.replace(/^www\./, '');
      for (const it of parseRss(await r.text(), 6)) out.push({ ...it, source: host });
    } catch (e) { /* rss */ }
  }));
  return out.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).slice(0, max);
}

async function fearGreed() {
  try { const j = await (await fetch('https://api.alternative.me/fng/?limit=2', { signal: AbortSignal.timeout(8000) })).json(); return (j.data || []).map(x => ({ value: +x.value, label: x.value_classification, date: new Date(+x.timestamp * 1000).toISOString().slice(0, 10) })); } catch (e) { return []; }
}

async function market() {
  const syms = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'];
  try {
    const r = await fetch('https://data-api.binance.vision/api/v3/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(syms)), { signal: AbortSignal.timeout(10000) });
    return (await r.json()).map(t => ({ symbol: t.symbol, price: +(+t.lastPrice).toFixed(2), changePct: +(+t.priceChangePercent).toFixed(2), volumeUsd: Math.round(+t.quoteVolume) }));
  } catch (e) { return []; }
}

const VISUAL_DOC = `Her sahnenin "visual" alani su tiplerden biri:
- {"type":"stock","query":"2-4 kelime INGILIZCE, somut ve gorsel arama (orn. 'person typing laptop night')"}  -> stok video
- {"type":"photo","query":"INGILIZCE arama"} -> fotograf (yavas yakinlasma)
- {"type":"ai_image","prompt":"INGILIZCE detayli sahne tarifi (konu, kompozisyon, isik, kamera acisi; YAZI YOK)","query":"yedek stok arama"} -> Mergen'in kendi urettigi ozgun gorsel (FLUX). Kanca sahnesi, soyut kavramlar ve stokta bulunmayacak sahneler icin kullan; videoda en fazla 2 adet (her biri ~6 dk uretim).
- {"type":"title","text":"en fazla 6 kelime buyuk baslik"}
- {"type":"stat","big":"kisa rakam (orn. %32, 3x, 84K$)","small":"aciklama (en fazla 6 kelime)"}
- {"type":"list","heading":"baslik","items":["en fazla 5 kisa madde"]}
- {"type":"headline","kicker":"BREAKING|TRENDING|NEW","text":"haber basligi","source":"site adi"}
- {"type":"chart","symbol":"BTCUSDT|ETHUSDT|SOLUSDT|BNBUSDT|XRPUSDT"} -> canli 48 saatlik mum grafigi (sadece crypto kanali)
- {"type":"screen","url":"https://..."} -> gercek web sayfasi goruntusu (araci tanitirken RESMI sitesi)
- {"type":"demo","url":"https://...","viewport":"mobile|desktop","actions":[{"do":"wait","s":1},{"do":"scroll","px":900},{"do":"hover","text":"gorunen buton yazisi"},{"do":"click","text":"..."},{"do":"type","selector":"input","text":"ornek arama"}]} -> CANLI DEMO: Mergen sayfayi gercek tarayicida acar, imlecle gezer ve kaydeder. Araclari tanitirken EN OZGUN secim (ai kanali: en az 1). Guvenli eylemler: giris/odeme/form gonderme YOK.
- {"type":"hook","text":"en fazla 8 kelimelik carpici kanca cumlesi","highlight":"renkli vurgulanacak 1-2 kelime","bg":{"prompt":"INGILIZCE sinematik sahne tarifi (FLUX)"} veya {"query":"stok arama"}} -> kelime kelime patlayan kinetik kanca (1. sahne icin EN IYI secim)
- {"type":"diagram","heading":"baslik","nodes":["adim 1","adim 2","adim 3"]} -> oklarla akis semasi (nasil calisir anlatimi, 3-5 kutu)
- {"type":"fng","value":0-100,"label":"Fear|Greed|Neutral..."} -> Korku & Acgozluluk gostergesi (sadece crypto, SADECE verilen fng verisiyle)
- {"type":"logo","text":"kisa paylasim cagrisi (orn. Send this to someone who needs this)"} -> kapanis
"stock" ve "photo" sahnelerine istege bagli "overlay":{"type":"stat"|"title",...} eklenebilir.`;

// ---- Kanca kutuphanesi: kanitlanmis 8 anlatim cercevesi & 64 kanca; QC kanca puanlariyla ogrenir ve son 10 calistirmayi tekrar etmez
const HookLib = require('./video/hook-library');
const HookPerf = require('./video/hook-perf');
const qcBest = require('./video/qc-best');   // Shorts QC: en iyi denemeyi sakla / geri yukle
// Canli DB'de sema degisikligi (ALTER) yok (CLAUDE.md §7): hooks tablosu eski semasiyla kalir; cerceve ve kanca kimligi
// kalip metninden ("[Cerceve] kalip") ve kutuphaneden turetilir. Yeni tablo yalniz CREATE TABLE IF NOT EXISTS.
try { db.exec('CREATE TABLE IF NOT EXISTS hook_history (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT, hook_id TEXT, ts TEXT DEFAULT (datetime(\'now\',\'localtime\')))'); } catch (e) { require('./core/swallow')('studio:111', e); }
db.exec('CREATE TABLE IF NOT EXISTS hooks (id INTEGER PRIMARY KEY, channel TEXT, pattern TEXT, uses INTEGER DEFAULT 0, score_sum REAL DEFAULT 0, UNIQUE(channel, pattern))');
const hookText = h => `[${h.framework}] ${h.pattern}`;
const HOOK_BY_TEXT = new Map(HookLib.HOOKS.map(h => [hookText(h), h]));
const HOOK_BY_ID = new Map(HookLib.HOOKS.map(h => [String(h.id), h]));
// Kutuphanedeki her kanca her kanalda bulunur (INSERT OR IGNORE: var olan satira ve puanina dokunmaz)
try {
  // 2026-11-11 canli: node:sqlite'ta db.transaction yok; her acilista 'Kanca sablonlari yuklenemedi' (once bos catch yutuyordu).
  db.exec('BEGIN');
  try {
    const ins = db.prepare('INSERT OR IGNORE INTO hooks(channel, pattern) VALUES (?,?)');
    for (const ch of ['ai', 'crypto', 'mergen', 'explains', 'promo', 'custom']) for (const h of HookLib.HOOKS) ins.run(ch, hookText(h));
    db.exec('COMMIT');
  } catch (e) { try { db.exec('ROLLBACK'); } catch (e2) { /* islem acik degil */ } throw e; }
} catch (e) { (this && typeof this.log === 'function' ? this.log('[HATA] Kanca sablonlari yuklenemedi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata')) : console.warn('[STUDIO] [HATA] Kanca sablonlari yuklenemedi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata'))); }
const withHookMeta = r => { const h = HOOK_BY_TEXT.get(r.pattern); return { ...r, framework: h ? h.framework : null, hook_id: h ? h.id : null }; };

// Senaryo vuruslari: 12-15. saniyede merak tazeleme, ardindan acik kaydetme cagrisi
const BEAT_RE = { rehook: /(wait|crazy|look|here is where|stop|secret|hold on|twist|don't miss)/i, save: /(save|bookmark|don't memorize)/i };
// Hazir cumleyi sahne metnine ekler; 220 karakteri asarsa sahne metni kelime sinirinda kisalir, eklenen cumle kesilmez.
function fitSay(add, say, before, max = 220) {
  const room = Math.max(0, max - add.length - 1); let base = String(say || '').trim();
  if (base.length > room) { base = base.slice(0, room); const sp = base.lastIndexOf(' '); base = (sp > room * 0.6 ? base.slice(0, sp) : base).replace(/[,;:\s]+$/, '') + '…'; }
  return (before ? `${add} ${base}` : `${base} ${add}`).trim();
}
// Jenerik takip cagrisi: yalniz tek basina 'follow' (+ me/us, + for more). 'following', 'followers' gibi kelimelere dokunmaz.
const FOLLOW_CTA = /\bf[o]llow(?:\s+(?:me|us))?(?:\s+for\s+more)?\b[.!]?/gi;
function hookMenu(channel) {
  let recentRows = [];
  try {
    recentRows = db.prepare('SELECT hook_id FROM hook_history WHERE channel=? ORDER BY id DESC LIMIT 10').all(channel);
  } catch (e) { /* kanca */ }
  const recentIds = new Set(recentRows.map(r => r.hook_id).filter(Boolean));
  for (const id of HookLib.getHistory(channel).slice(-10)) recentIds.add(id);

  let rows = [];
  try { rows = db.prepare('SELECT id,pattern,uses,score_sum FROM hooks WHERE channel=?').all(channel); } catch (e) { require('./core/swallow')('studio:144', e); }
  if (!rows || !rows.length) { try { rows = db.prepare("SELECT id,pattern,uses,score_sum FROM hooks WHERE channel IN ('ai', 'mergen')").all(); } catch (e) { require('./core/swallow')('studio:145', e); } }
  rows = (rows || []).map(withHookMeta);
  if (!rows.length) {
    rows = HookLib.HOOKS.map((h, i) => ({
      id: i + 1,
      pattern: `[${h.framework}] ${h.pattern}`,
      framework: h.framework,
      hook_id: h.id,
      uses: 0,
      score_sum: 0
    }));
  }

  // Son 10 calistirmada kullanilan kancalari ele (0 tekrar garantisi)
  let unplayed = rows.filter(r => !recentIds.has(r.hook_id) && !recentIds.has(String(r.id)));
  if (!unplayed.length) unplayed = rows;

  // Gercek izleyici verisi (video_perf: izlenme + etkilesim) varsa QC tahminiyle karistirilir (hook-perf.js)
  const real = HookPerf.scores(channel);
  const total = unplayed.reduce((a, r) => a + (r.uses || 0), 0) + 1;
  const ranked = unplayed.map(r => ({
    ...r,
    prio: (HookPerf.blend(r.uses ? r.score_sum / r.uses : 7, r.hook_id ? real.get(String(r.hook_id)) : null) + 2 * Math.sqrt(Math.log(total + 1) / ((r.uses || 0) + 1)))
  })).sort((a, b) => b.prio - a.prio);

  // Farkli anlatim cercevelerinden (PAS, BAB, Mythbuster, DataShock, MysteryBox, Contrast, SecretClub, Challenge) sec
  const selected = [];
  const seenFw = new Set();
  for (const r of ranked) {
    const fw = r.framework || 'General';
    if (!seenFw.has(fw) || selected.length < 3) {
      selected.push(r);
      seenFw.add(fw);
    }
    if (selected.length >= 6) break;
  }
  return selected.length ? selected : ranked.slice(0, 5);
}

// Gercek veride en iyi / en zayif kancalar (en az 3 olculmus video; yoksa bos). Yalniz ipucu: secimi zorlamaz.
function perfHint(channel) {
  const real = [...HookPerf.scores(channel)].sort((a, b) => b[1].score - a[1].score); if (real.length < 2) return '';
  const name = id => { const h = HOOK_BY_ID.get(id); return h ? `#${id} [${h.framework}]` : `#${id}`; };
  return `\nGERCEK IZLEYICI VERISI (YouTube izlenme + etkilesim, 1-10): en iyi ${real.slice(0, 2).map(([id, x]) => `${name(id)} ${x.score}`).join(', ')}; en zayif ${name(real[real.length - 1][0])} ${real[real.length - 1][1].score}. Iyi calisan cerceveye yakin dur.`;
}

function hookLearn(channel, hookId, hookScore) {
  if (!hookId || hookScore == null) return;
  // Kutuphane kimligi (orn. PAS_01) kalip metniyle, eski sayisal kimlik satir id'siyle eslesir
  const h = HOOK_BY_ID.get(String(hookId));
  try {
    if (h) db.prepare('UPDATE hooks SET uses=uses+1, score_sum=score_sum+? WHERE pattern=? AND channel=?').run(hookScore, hookText(h), channel);
    else db.prepare('UPDATE hooks SET uses=uses+1, score_sum=score_sum+? WHERE id=? AND channel=?').run(hookScore, hookId, channel);
  } catch (e) { /* istatistik */ }
}

function resolveMediaAsset(ref) {
  if (!ref) return null;
  const str = String(ref).trim();
  if (fs.existsSync(str)) return path.resolve(str);
  try {
    const att = require('./attachments');
    if (/^[0-9a-f]{12}$/.test(str)) {
      const loc = att.locate(str);
      if (loc && loc.file && fs.existsSync(loc.file)) return loc.file;
    }
    const list = att.list();
    const found = list.find(x => x.name === str || x.id === str || str.includes(x.id) || str.includes(x.name));
    if (found) {
      const loc = att.locate(found.id);
      if (loc && loc.file && fs.existsSync(loc.file)) return loc.file;
    }
  } catch (e) { /* dosya */ }
  try {
    const attDir = path.resolve(__dirname, '..', 'workspace', 'attachments');
    if (fs.existsSync(attDir)) {
      const files = fs.readdirSync(attDir);
      const m = files.find(f => f.includes(str) || str.includes(f.slice(0, 12)));
      if (m) return path.join(attDir, m);
    }
  } catch (e) { /* dosya */ }
  return null;
}

// Uzun video kontak sayfasindaki her karenin anlatimi (studio/longform.py ile ayni secim: bolumun ilk sahnesi, bolum icinde her ucuncu sahne, en cok 16).
// Eskiden ilk 16 sahnenin anlatimi gidiyordu; kareler videonun tamamina yayildigi icin QC "gorsel anlatimla uyusmuyor" diye yanlis alarm veriyordu (#345).
function contactNarration(r = {}) {
  const tl = Array.isArray(r.timeline) ? r.timeline : []; const byScene = new Map(tl.map(t => [t.scene, t]));
  let scenes = Array.isArray(r.contact_scenes) ? r.contact_scenes : null;
  if (!scenes) { scenes = []; const seen = {}; for (const t of tl) { const si = seen[t.chapter] = (seen[t.chapter] ?? -1) + 1; if (si === 0 || (scenes.length < 16 && si % 3 === 1)) scenes.push(t.scene); } scenes = scenes.slice(0, 16); }
  return scenes.map((s, i) => ({ frame: i + 1, scene: s, say: String((byScene.get(s) || {}).say || '') }));
}

// Satir basindaki senaryo etiketini atar: "Hook:", "**Point 2:**", "Call to Action:", "Kanca:", "Sahne 3 -" (yalniz bilinen etiketler; "Note: ..." gibi icerik kalir).
const { stripSceneLabel } = require('./video/script-parse');

// Kart metni: sahnenin ilk cumlesinden en cok 5 kelime (ayni metin iki kez kullanilmaz; bos kalirsa video basligi)
function sceneKeyPhrase(say, used, fallback) {
  const first = String(say || '').split(/(?<=[.!?])\s+/)[0] || '';
  const words = first.replace(/[.!?,;:]+$/g, '').split(/\s+/).filter(Boolean);
  let t = words.slice(0, 5).join(' ');
  if (!t || used.has(t.toLowerCase())) t = String(fallback || '').slice(0, 40);
  used.add(t.toLowerCase()); return t.slice(0, 40);
}

class Studio {
  constructor({ eventBus, llm }) {
    this.eventBus = eventBus; this.llm = llm; this.queue = []; this.busy = false; this.current = null;
    // Yeniden baslatmada yarim kalan render/kuyruk islerini geri al
    if (!require('./core/safety').TEST_MODE) setTimeout(() => { try { const rows = db.prepare("SELECT id FROM content WHERE channel IS NOT NULL AND status IN ('queued','rendering') ORDER BY id").all();
      for (const r of rows) { db.prepare("UPDATE content SET status='queued' WHERE id=?").run(r.id); this.enqueue(r.id); }
      if (rows.length) this.eventBus.emit('system:log', { message: `[STUDIO] Yarim kalan ${rows.length} video kuyruga geri alindi: ${rows.map(r => '#' + r.id).join(', ')}` }); } catch (e) { this.log('[HATA] Kesilen videolari kuyruga geri alma hatasi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata')); } }, 20000);
  }
  log(m) { this.eventBus.emit('system:log', { message: '[STUDIO] ' + m }); }

  async context(channel) {
    if (channel === 'crypto') return { market: await market(), fear_greed: await fearGreed(), headlines: await headlines('crypto') };
    if (channel === 'ai') return { headlines: await headlines('ai') };
    if (channel === 'explains') return { note: 'Evergreen explainer: no news, no live data.' };
    if (channel === 'mergen') return { facts: MERGEN_FACTS, hud_url: 'http://127.0.0.1:' + (process.env.PORT || 3000) + '/' };
    return { note: 'Custom / Promotional video for company, product, or requested topic.' };
  }

  async storyboard({ channel = 'ai', topic = '', visuals = 'auto' }) {
    const _args = arguments[0] || {};
    const script = _args.script || '';
    const images = _args.images || [];
    const audio = _args.audio || '';
    const infill = _args.infill || 'flux';
    const resolvedImgs = (Array.isArray(images) ? images : (images ? [images] : [])).map(resolveMediaAsset).filter(Boolean);
    const resolvedAudio = audio ? resolveMediaAsset(audio) : null;
    const hasCustomAssets = Boolean((script && String(script).trim()) || resolvedImgs.length > 0 || resolvedAudio);

    if (hasCustomAssets) {
      let audioDur = 0;
      if (resolvedAudio && fs.existsSync(resolvedAudio)) {
        try {
          const { execFileSync } = require('child_process');   // Ö8: yol kabuga gomulmez (tirnak/& enjeksiyonu)
          const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', String(resolvedAudio)], { encoding: 'utf-8', windowsHide: true });
          audioDur = parseFloat(out.trim()) || 0;
        } catch (e) { this.log('[HATA] Ses suresi olculemedi (ffprobe): ' + (e && e.message ? e.message.slice(0, 100) : 'hata')); }
      }

      const customTitle = (topic && topic.trim()) || (script ? String(script).trim().split('\n')[0].replace(/^[#*-]\s*/, '').slice(0, 60) : 'Custom Short Video');
      let scriptLines = [];
      if (script && String(script).trim()) {
        // Ham senaryo ayristirilir (video/script-parse.js): "Hook:" / "Point 1:" etiketleri, "[Section N]" basliklari ve "Visual:" yonergeleri anlatima
        // sizmaz (canli render #463: etiketler sesli okundu, altyaziya girdi); "Voiceover:" satirinin metni anlatim olur. Kisa videoda en cok ~30 kelime/sahne.
        scriptLines = require('./video/script-parse').parseScreenplay(String(script), { maxWords: 30 }).scenes.map(s => s.say);
        if (scriptLines.length < 3) scriptLines = (scriptLines.join(' ').match(/[^.!?]+[.!?]+|[^.!?]+$/g) || scriptLines).map(s => s.trim()).filter(Boolean);
      }

      const targetDurationSec = audioDur || 45;
      let sceneCount;
      // Kullanicinin senaryosu varsa satir basina bir sahne: ses suresine gore sahne cogaltilinca satirlar donguyle tekrar okunuyordu (2026-10-23)
      if (scriptLines.length) {
        sceneCount = scriptLines.length;
      } else if (infill === 'flux' && resolvedImgs.length > 0 && targetDurationSec > 35) {
        sceneCount = Math.max(resolvedImgs.length, Math.round(targetDurationSec / 6));
      } else {
        sceneCount = resolvedImgs.length || (scriptLines.length ? scriptLines.length : Math.round(targetDurationSec / 5));
      }
      sceneCount = Math.max(scriptLines.length ? 1 : 3, Math.min(18, sceneCount));

      if (!scriptLines.length) {
        if (resolvedImgs.length) {
          scriptLines = Array.from({ length: sceneCount }, (_, idx) => `${customTitle} - Part ${idx + 1}`);
        } else {
          scriptLines = [customTitle, 'Key Highlights and Details', 'Summary and Action'];
        }
      }

      const scenes = [];
      for (let idx = 0; idx < sceneCount; idx++) {
        const line = scriptLines[idx] || scriptLines[idx % Math.max(1, scriptLines.length)] || `${customTitle} - Scene ${idx + 1}`;
        let visual;
        if (infill === 'flux' && resolvedImgs.length > 0 && idx % 2 === 1 && Math.floor(idx / 2) < resolvedImgs.length) {
          visual = { type: 'ai_image', prompt: `cinematic 9:16 vertical composition illustrating: ${line.slice(0, 100)}, highly detailed, vibrant lighting, no text` };
        } else if (resolvedImgs.length > 0) {
          const imgIdx = (infill === 'flux' ? Math.floor(idx / 2) : idx) % resolvedImgs.length;
          visual = { type: 'user_image', path: resolvedImgs[imgIdx] };
        } else if (infill === 'cards' && idx % 2 === 1) {
          visual = { type: 'title', text: line.slice(0, 40) };
        } else {
          visual = { type: 'title', text: customTitle };
        }
        scenes.push({ say: line.slice(0, 220), visual });
      }

      let sb = {
        channel: channel || 'custom',
        hook_id: 'CUSTOM_01',
        narrative_framework: 'Showcase',
        save_for_later_anchor: true,
        save_anchor: HookLib.getRandomSaveAnchor(),
        cunningham_easter_egg: HookLib.getRandomCunninghamBait(),
        cliff_rehook_scene_idx: Math.min(3, Math.max(1, Math.floor(scenes.length / 2))),
        titles: {
          curiosity_gap: customTitle,
          direct_utility: customTitle,
          loss_aversion: `Stop ignoring ${customTitle}`
        },
        title: customTitle,
        title_alt: customTitle,
        description: script ? String(script).slice(0, 250) : customTitle,
        tags: ['video', channel, 'custom', 'shorts', 'vertical'],
        pinned_comment: `What do you think of ${customTitle}? Drop your thoughts below.`,
        cta: {
          type: 'identity_share',
          text: HookLib.getRandomIdentityCta()
        },
        client_mode: true,
        scenes,
        infill,
        visual_plan: {
          mode: infill === 'none' ? 'user_only' : (infill === 'flux' ? 'flux_infill' : 'cards_infill'),
          user_images: scenes.filter(s => s.visual.type === 'user_image').length,
          flux_infill: scenes.filter(s => s.visual.type === 'ai_image').length
        },
        ...(resolvedAudio ? { audio_file: resolvedAudio, audio: resolvedAudio } : {})
      };
      // Kullanici senaryosu var ama gorseli yok: eskiden TUM sahneler ayni video-basligi karti oluyordu (2026-11-12 canli render #463).
      // Gorsel planlayici her sahneyi kendi cumlesinden secer (uretilmis gorsel / kart / istatistik). Acik 'visuals' secimi ya da kullanici gorseli varsa dokunulmaz.
      if (!resolvedImgs.length && visuals !== 'stock' && infill !== 'none') {
        try {
          const VP = require('./video/visual-planner'), caps0 = VP.capabilities();
          const planned = VP.plan({ channel, ...sb, scenes: sb.scenes.map(s => ({ say: s.say })) }, visuals === 'generated' ? { ...caps0, stock: false } : caps0);
          const used = new Set();
          planned.scenes = planned.scenes.map((s, i) => {
            const v = s.visual || {};
            // Gercek kod uretimi yalniz uzun videoda (16:9 + fillPlaceholders); kisa videoda yer tutucu cizim yerine sahnenin kendi cumlesinden kart
            if (v.type === 'code_anim' && (!v.code || v.code === VP.PLACEHOLDER_CODE_ANIM)) return { ...s, visual: { type: 'title', text: sceneKeyPhrase(s.say, used, customTitle) } };
            if (v.type === 'title' && v.text === customTitle) return { ...s, visual: { type: 'title', text: sceneKeyPhrase(s.say, used, customTitle) } };
            return s;
          });
          sb = { ...sb, ...planned, scenes: planned.scenes, infill: 'auto' };
        } catch (e) { this.log('gorsel planlayici ozel senaryoda calismadi, kartlar kaldi: ' + String(e.message).slice(0, 100)); }
      }
      return sb;
    }

    const GV = require('./video/generated-visuals'); if (!GV.MODES.includes(visuals)) throw new Error('VISUALS_MODE_INVALID: auto | stock | generated | mixed');
    const ch = CHANNELS[channel] || {
      name: channel,
      brief: `Ozel firma, urun, marka veya web sitesi tanitim videosu (${channel}). Belirtilen konu, urun veya web sitesi icin etkileyici, modern ve profesyonel bir vitrin senaryosu uret. Urun/web sitesi detaylariyla AI gorsellerini harmanla.`
    };
    const ctx = await this.context(channel);
    const recent = db.prepare("SELECT title FROM content WHERE channel=? ORDER BY id DESC LIMIT 20").all(channel).map(r => '- ' + r.title).join('\n');
    const prompt = `Kanal: ${ch.name}. ${ch.brief.replace('<hud_url>', ctx.hud_url || '')}
${topic ? 'Konu: ' + topic : 'Konu: asagidaki guncel veriden en ilgi cekici ve faydali olani sec.'}
Guncel veri (${new Date().toISOString().slice(0, 10)}):
${JSON.stringify(ctx).slice(0, 5000)}
Kanca kaliplari (8 anlatim cercevesi arasindan birini sec, id'sini "hook_id", cercevesini "narrative_framework" alanina yaz):
${hookMenu(channel).map(h => `#${h.hook_id || h.id} [${h.framework || 'General'}] ${h.pattern}`).join('\n')}${perfHint(channel)}
Son videolar (tekrar etme):
${recent || '- (yok)'}

30-45 saniyelik (kesinlikle 55 saniyeyi gecmeyen) dikey Shorts/Reels/TikTok videosu icin storyboard yaz. DIL: INGILIZCE (tum say/title/description/kart metinleri Ingilizce, global izleyici). Dogal, enerjik ama sakin guven veren, hizli tempolu; kisa cumleler, konusma dili.

7 ASAMALI IKNA VE VIRALLIK KURGUSU (Persuasion Beat Sheet):
1. Sahne (0-3s) - Kanca (Hook / Pattern Interrupt): Secilen kanca kalibini kullan, tercihen "hook" tipi + bg.prompt (FLUX).
2. Sahne (3-7s) - Az Bilinen Bilgi (R2.3): Siradan egitim gibi anlatma; cogu kisinin atladigi ama DOGRULANABILIR bir ayrinti sun. Sahte gizlilik, 'sizdirildi', 'yasakli', 'bilmesi yasadisi' gibi gercek disi iddia YOK ("The top 0.1% of creators...", "What they didn't show on keynote...").
3. Sahne (7-11s) - Tartisma Sorusu (R2.2): Izleyicinin kendi deneyimini yazacagi durust bir soru ("Which flag would you change for your setup?"). Videoya KASITLI HATA KOYMA.
4. Sahne (11-15s) - 15. Saniye Ucurum Koruyucu Merak Sifirlamasi (R2.5): Dusecek dikkati toplayan merak yenileme cumlesi ("Wait, here is where it gets crazy...", "Stop scrolling, because this next step changes everything...").
5. Sahne (15-23s) - Temel Fayda & Kaydetme Deger Tuzagi (R2.1): Yuksek deger sunumu + ACIK kaydetme kancasi ("Don't memorize this syntax — save this reel right now so you don't lose the command").
6. Sahne (23-32s) - Kanit & Canli Demo: Ekran goruntusu, canli web demo, mimari sema veya veri karti.
7. Sahne (32-40s) - Sosyal Kimlik Paylasim CTA & Dongu (R2.4): ASLA jenerik takip cagrisi yazma! Statu ve paylasim odakli kimlik cagrisi ("Send this to the developer who still does this manually", "Tag a founder who needs this automation") + 1. sahneye baglanan dogal dongu.

Kurallar:
- 7-10 sahne. Her sahnenin "say" metni 1-2 kisa cumle (en fazla 22 kelime).
- 4. sahne (11-15s, index 3) kesinlikle merak sifirlama re-hook icersin.
- 5. sahne (veya save_anchor) kesinlikle acik kaydetme/bookmark kancasi icersin ("save this reel now", "bookmark this").
- Son sahnede ve cta alaninda ASLA jenerik takip veya abone cagrisi yapma! Paylasim CTA ("Send this to...", "Tag someone who...") kullan.
- OZEL MARKA / FIRMA / URUN / WEB SITESI VIDEOLARI (Client Mode):
  Eger video Mergen'in kendi resmi kanallari (Mergen AI, Mergen Markets, Mergen OS, Mergen Explains) disinda harici bir firma, sirket, urun, marka veya web sitesi (orn. Acme Corp, ozel SaaS araclari vb.) icin hazirlaniyorsa:
  * KESINLIKLE Mergen logosu veya Mergen kanali markalamasi KULLANMA. "client_mode": true olarak isaretle.
  * Son sahnede Mergen'e abone ol cagrisi ASLA yapma; firmanin web sitesine, urun demosuna veya lansmanina yonlendir (orn. "Check out example.com today").
  * Kurgu ve hikaye sablonunu cesitlendir:
    1) "Showcase & Hype": Problem -> Urunun Cikisi -> Canli Web/Arayuz -> Ana Ozellikler -> Eylem Cagrisi.
    2) "Problem-Agitation-Solution": Kullanicinin yasadigi buyuk agri -> Klasik cozumlerin yetersizligi -> Bu urunun getirdigi devrim.
    3) "Feature Spotlight": Urunun en carpan 1-2 ozelligine derin odaklanma ve somut fayda / sonuc.
  * Butun videolari ayni kalipla yapma: ritim, kurgu akisi, kart secimleri ve ses tonu urunun kimligine uygun olsun.
- Gorselleri cesitlendir: art arda ayni tip en fazla 2 kez. Kartlar (stat/list/headline/title/chart/diagram) ile stok/fotograf/screen dengeli olsun.
- Sadece verilen veriye dayali rakam kullan. Uydurma yok. Haber kullanirsan kaynagini "headline.source" alanina yaz.
${VISUAL_DOC}${this.perfHint ? this.perfHint(channel) : ''}
SADECE gecerli JSON dondur:
{
  "hook_id": "secilen kanca id (orn. ASYM_01, PAS_01)",
  "narrative_framework": "PAS|BAB|Mythbuster|DataShock|MysteryBox|Contrast|SecretClub|Challenge",
  "save_for_later_anchor": true,
  "save_anchor": "Don't memorize this syntax — save this reel right now so you don't lose the command.",
  "cunningham_easter_egg": "durust tartisma sorusu (kasitli hata yok), orn. Which flag would you change for your own setup?",
  "cliff_rehook_scene_idx": 3,
  "titles": {
    "curiosity_gap": "merak uyandiran A/B basligi (en fazla 70 karakter)",
    "direct_utility": "somut fayda ve ROI odakli A/B basligi",
    "loss_aversion": "kayiptan kacinma / tehlike odakli A/B basligi"
  },
  "title": "en fazla 70 karakter, merak uyandiran",
  "title_alt": "farkli acidan ikinci baslik (A/B testi)",
  "description": "2-3 cumle + kaynaklar + eylem cagrisi",
  "tags": ["6-10 etiket"],
  "pinned_comment": "yorumlari atesleyecek provokatif / tartisma baslatici soru",
  "cta": {
    "type": "identity_share",
    "text": "Send this to someone who still spends 3 hours on X manually."
  },
  "client_mode": false,
  "scenes": [{"phase":"hook|asymmetry|comment_bait|cliff_rehook|save_anchor|proof|identity_cta_loop","say":"...","visual":{...}}]
}`;
    const r = await this.llm.chat({ system: 'Sen viral kisa video yonetmeni, senaristi ve virallik psikolojisi uzmanisin. Eyleme cagri icin ASLA jenerik takip cagrisi yazma; sosyal kimlik paylasim cagrilarini ("Send this to someone who...", "Tag your coworker...") kullan. Sadece gecerli JSON uret.', messages: [{ role: 'user', content: prompt + GV.PROMPT_NOTE[visuals] }] });
    const m = r.text.match(/\{[\s\S]*\}/); if (!m) throw new Error('Storyboard uretilemedi');
    const sb = JSON.parse(m[0]);
    if (!Array.isArray(sb.scenes) || sb.scenes.length < 3) throw new Error('Storyboard eksik');
    sb.scenes = sb.scenes.slice(0, 12).map(s => ({ say: String(s.say || '').slice(0, 220), visual: s.visual || { type: 'title', text: sb.title } }));

    // Virallik Psikolojisi & Semantik Guvence (R2.1 - R2.5)
    sb.hook_id = String(sb.hook_id || (sb.scenes[0] && sb.scenes[0].hook_id) || 'PAS_01');
    sb.narrative_framework = sb.narrative_framework || 'PAS';
    sb.save_for_later_anchor = true;
    sb.save_anchor = sb.save_anchor || HookLib.getRandomSaveAnchor();
    sb.cunningham_easter_egg = sb.cunningham_easter_egg || HookLib.getRandomCunninghamBait();
    sb.cliff_rehook_scene_idx = typeof sb.cliff_rehook_scene_idx === 'number' ? sb.cliff_rehook_scene_idx : 3;

    // 3'lu Psikolojik A/B Basliklari
    if (!sb.titles || typeof sb.titles !== 'object') {
      sb.titles = {
        curiosity_gap: sb.title || 'Nobody expected this automation to do this...',
        direct_utility: sb.title_alt || sb.title || 'How to automate 4 hours of work in 20 seconds',
        loss_aversion: 'Stop doing this manually before this happens'
      };
    }
    if (!sb.titles.curiosity_gap) sb.titles.curiosity_gap = sb.title || 'Nobody expected this tool to do this...';
    if (!sb.titles.direct_utility) sb.titles.direct_utility = sb.title_alt || sb.title || 'How to save 4 hours of work';
    if (!sb.titles.loss_aversion) sb.titles.loss_aversion = 'Stop doing this manually before this happens';
    if (!sb.title) sb.title = sb.titles.curiosity_gap;
    if (!sb.title_alt) sb.title_alt = sb.titles.direct_utility;

    // Sosyal Kimlik CTAsi (R2.4: jenerik takip kesinlikle yasak)
    if (!sb.cta || typeof sb.cta !== 'object' || sb.cta.type !== 'identity_share') {
      sb.cta = {
        type: 'identity_share',
        text: (sb.cta && sb.cta.text) ? sb.cta.text.replace(FOLLOW_CTA, 'Send this to someone who needs this') : HookLib.getRandomIdentityCta()
      };
    }
    if (new RegExp(FOLLOW_CTA.source, 'i').test(sb.cta.text)) {
      sb.cta.text = HookLib.getRandomIdentityCta();
    }

    if (!sb.pinned_comment) {
      sb.pinned_comment = 'Is manual workflow completely dead in 2026, or are AI wrappers overhyped? Drop your stance below.';
    }

    // 12-15s Ucurum Merak Sifirlamasi (Sahne 4 / cliff_rehook_scene_idx guvencesi)
    const cliffIdx = Math.min(sb.cliff_rehook_scene_idx, sb.scenes.length - 1);
    const saveIdx = Math.min(cliffIdx + 1, sb.scenes.length - 2);
    const needs = [];
    if (cliffIdx >= 0 && sb.scenes[cliffIdx]) { sb.scenes[cliffIdx].phase = 'cliff_rehook'; if (!BEAT_RE.rehook.test(sb.scenes[cliffIdx].say || '')) needs.push({ idx: cliffIdx, kind: 'rehook' }); }
    // Kaydetme Deger Tuzagi (Sahne 5 / save_anchor guvencesi)
    if (saveIdx > cliffIdx && sb.scenes[saveIdx]) { sb.scenes[saveIdx].phase = 'save_anchor'; if (!BEAT_RE.save.test(sb.scenes[saveIdx].say || '')) needs.push({ idx: saveIdx, kind: 'save' }); }
    // Eksik vurus once dil modeliyle o sahnenin cumlesine dogal olarak islenir; olmazsa hazir cumle eklenir (cumle ortasindan kesilmez)
    if (needs.length) {
      const fixed = await this.repairBeats(sb, needs);
      for (const n of needs) {
        const sc = sb.scenes[n.idx], say = sc.say || '';
        if (fixed[n.idx]) sc.say = fixed[n.idx];
        else if (n.kind === 'rehook') sc.say = fitSay(HookLib.getRandomCliffRehook(), say, true);
        else sc.say = fitSay(sb.save_anchor, say, false);
      }
    }

    // Son Sahne Paylasim Cagrisi & Jenerik Takip Temizligi
    const lastIdx = sb.scenes.length - 1;
    if (lastIdx >= 0 && sb.scenes[lastIdx]) {
      if (typeof sb.scenes[lastIdx].say === 'string') sb.scenes[lastIdx].say = sb.scenes[lastIdx].say.replace(FOLLOW_CTA, sb.cta.text);
      if (sb.scenes[lastIdx].visual && sb.scenes[lastIdx].visual.text) {
        sb.scenes[lastIdx].visual.text = sb.scenes[lastIdx].visual.text.replace(FOLLOW_CTA, 'Share');
      }
    }

    // 10 Calistirma Anti-Repetition Kaydi
    try {
      db.prepare('INSERT INTO hook_history(channel, hook_id) VALUES (?,?)').run(channel, sb.hook_id);
    } catch (e) { /* kanca */ }
    HookLib.recordHookUsage(channel, sb.hook_id);
    // Gorsel kipi: 'generated' = gorsel tasiyan her sahne Mergen'in kendi urettigi gorsel (stok yok); 'mixed' = yari yariya. Donusum saf ve deterministiktir.
    // Belirtilmezse 'auto': karar motoru her sahne icin stok / uretilmis gorsel / uretilmis video secer ve nedenini storyboard'a yazar. Acik secim ustundur.
    if (visuals === 'auto') return require('./video/visual-planner').plan({ channel, ...sb }, require('./video/visual-planner').capabilities());
    return GV.apply({ channel, ...sb }, visuals);
  }

  // Eksik senaryo vuruslarini tek kisa dil modeli cagrisiyla o sahnenin kendi cumlesine isler. Donen her metin denetlenir
  // (dize, 20-220 karakter, vurus kelimesi); gecmeyen ya da hata veren sahne icin bos doner ve hazir cumleye dusulur.
  async repairBeats(sb, needs) {
    const out = {}; if (!this.llm || typeof this.llm.chat !== 'function') return out;
    const ask = { rehook: 'add a natural curiosity re-hook at the start (e.g. "Wait, here is where it gets interesting")', save: 'end with a natural, explicit reminder to save or bookmark this video' };
    const list = needs.map(n => `#${n.idx} (${ask[n.kind]}): ${JSON.stringify(String(sb.scenes[n.idx].say || '').slice(0, 220))}`).join('\n');
    try {
      const r = await this.llm.chat({ system: 'You edit short-video narration. Keep the meaning, keep it spoken English, max 220 characters per line. Return ONLY JSON.', messages: [{ role: 'user', content: `Rewrite each narration line so it does what is asked. No false claims, no follow/subscribe calls.\n${list}\nReturn {"<index>": "new line", ...}` }] });
      const m = String(r && r.text || '').match(/\{[\s\S]*\}/); const j = m ? JSON.parse(m[0]) : {};
      for (const n of needs) { const t = j && typeof j[String(n.idx)] === 'string' ? j[String(n.idx)].trim() : ''; if (t.length >= 20 && t.length <= 220 && BEAT_RE[n.kind].test(t) && !FOLLOW_CTA.test(t)) out[n.idx] = t; FOLLOW_CTA.lastIndex = 0; }
    } catch (e) { this.log && this.log('senaryo vurus onarimi atlandi: ' + e.message); }
    return out;
  }

  async create({ channel = 'ai', topic = '', visuals = 'auto' }, { preflight, signal } = {}) {
    // Icerik on kontrolu: gecerli ve 'allowed' bilet olmadan storyboard LLM cagrisi ve icerik kaydi YAPILMAZ.
    require('./core/content-preflight').requireVideo(preflight, 'storyboard'); require('./video/render-gate').assertFromArgs('studio.create', arguments);   // onayli video seslendirme istegi olmadan ilerlemez
    const sb = await this.storyboard(arguments[0] || { channel, topic, visuals }); cancelled(signal);   // is seridinde iptal edildiyse icerik kaydi YAZILMAZ
    const vis = {
      ...require('./video/generated-visuals').summary(sb),
      ...(sb.visual_plan && Array.isArray(sb.visual_plan.decisions) ? { plan: sb.visual_plan.decisions.filter(d => d.source !== 'card').map(d => `sahne ${d.scene + 1}: ${d.source} (${d.reason})`) } : (sb.visual_plan ? { plan: [sb.visual_plan.mode || 'custom'] } : {}))
    };
    const id = Number(db.prepare('INSERT INTO content(niche,channel,topic,title,description,tags,script,storyboard,status) VALUES (?,?,?,?,?,?,?,?,?)')
      .run('STUDIO_' + channel.toUpperCase(), channel, topic || sb.title, sb.title, sb.description || '', JSON.stringify(sb.tags || []), sb.scenes.map(s => s.say).join(' '), JSON.stringify(sb), 'queued').lastInsertRowid);
    audit('mergen', 'studio:create', `#${id} ${channel} ${sb.title}`);
    // Yerel render modu: storyboard hazir, render ONAY bekler (video_studio_render). Kuyruga alinmaz.
    if (require('./video/studio-render').modeOn()) { db.prepare("UPDATE content SET status='awaiting_approval' WHERE id=?").run(id); this.log(`#${id} "${sb.title}" storyboard hazir; render icin onay bekleniyor.`);
      return { id, title: sb.title, scenes: sb.scenes.length, visuals: vis, status: 'awaiting_approval', next: `Render icin video_studio_render araciyla id=${id} iste (onay veya kalici izin gerekir).` }; }
    this.enqueue(id);
    return { id, title: sb.title, scenes: sb.scenes.length, visuals: vis, queue: this.queue.length + (this.busy ? 1 : 0) };
  }

  enqueue(id) { if (!this.queue.includes(id)) this.queue.push(id); this.pump(); }
  // Is seridi icin: id'nin render'i bitince (basari, hata, iptal) cozulur. signal iptal edilirse render'i durdurur (kuyruktaysa cikarir).
  waitFor(id, signal) {
    id = Number(id); if (!this.queue.includes(id) && this.current !== id) return Promise.resolve({ ok: false, error: 'kuyrukta degil' });
    return new Promise(resolve => { (this.waiters = this.waiters || new Map()).set(id, (this.waiters.get(id) || []).concat(resolve));
      if (signal) { const stop = () => this.cancel(id); if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true }); } });
  }
  _settle(id, res) { const w = this.waiters && this.waiters.get(id); if (!w) return; this.waiters.delete(id); for (const f of w) { try { f(res || { ok: false }); } catch (e) { this.log('[HATA] Render bekleme geri cagirma hatasi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata')); } } }

  async pump() {
    if (require('./core/safety').blocked('Studio render kuyrugu')) return;
    if (require('./core/guard').killed()) return;
    if (this.busy || !this.queue.length) return;
    this.busy = true; const id = this.queue.shift(); this.current = id;
    let res; try { res = await this.render(id); } catch (e) { this.log(`#${id} hata: ${e.message}`); res = { ok: false, error: e.message }; }
    this._settle(id, res); this.busy = false; this.current = null; setImmediate(() => this.pump());
  }

  // Video sesi = Mergen'in sesi (kullanici karari 2026-10-17: butun videolarda ayni ses; secim services/voice/voice-style.js, kurulumda yapilir).
  // Motor her zaman yerel Supertonic; kurulu degilse render HATA verir (Kokoro'ya gecilmez). Eski 'm5'/'kokoro' ayari artik okunmaz.
  narrationVoice() { return require('./voice/voice-style').get(); }
  setNarrationVoice(v) { const x = String(v || '').toUpperCase(); if (x === 'KOKORO') throw new Error('NARRATION_VOICE_INVALID: videolar artik Mergen sesiyle (Supertonic) seslendirilir; Kokoro secenegi kaldirildi.'); require('./voice/voice-style').set(x); return this.narrationStatus(); }
  narrationStatus() { const installed = (() => { try { return !!require('./video/studio-provenance').supertonicDir(); } catch (e) { return false; } })();   // SK depo icindeki skills/ olabiliyordu (2026-10-17)
    return { voice: this.narrationVoice(), supertonicInstalled: installed, engine: 'supertonic', language: 'en' }; }
  render(id, opts) {
    const c = db.prepare('SELECT * FROM content WHERE id=?').get(id); if (!c || !c.storyboard) throw new Error('Storyboard yok: #' + id);
    const sb = JSON.parse(c.storyboard);
    const hasUserAudio = Boolean(sb.audio_file || sb.audio);
    // Faz 1A: merkezi ses politikasi. Yerel ses (Kokoro) yalniz acik HUD onizlemesi icindir; video seslendirme/render/export
    // fail-closed engellidir. Render baslatilmaz: alt surec, is dosyasi ve sentez YOK.
    const voiceGate = require('./voice/policy').narrationDecision('kokoro_local', 'video_narration');
    const cap = require('./core/content-preflight').narrationCapability();   // render LLM degildir: yalniz seslendirme yetenegi aranir
    // Asama 2: render kapisi. Gecerli video seslendirme istegi + ayni isteğe bagli onay olmadan (ve bu asamada her durumda) render baslamaz.
    const narrGate = require('./video/render-gate').check({ entry: 'studio.render', narration: opts && opts.narration });
    // Yerel render modu: onaya bagli TEK SEFERLIK bilet (render-ticket.js) varsa render ilerler; bilet yoksa asagidaki erteleme aynen gecerlidir.
    const Ticket = require('./video/render-ticket'); const ticket = require('./video/studio-render').modeOn() ? Ticket.redeem(Number(id), c.storyboard) : null;
    if (!hasUserAudio && !ticket && (!voiceGate.allowed || !cap.available || !narrGate.allowed)) {
      // 'failed' degil 'deferred': render denenmedi; otomatik yeniden deneme yok. Kuyruga daha once girmis kayitlar icin gecerlidir.
      const code = 'CONTENT_NARRATION_PROVIDER_REQUIRED';
      const msg = `${code}: video uretimi ertelendi (${voiceGate.code}; ses politikasi ${voiceGate.policyVersion}). Storyboard/render/yayin denenmedi.`;
      db.prepare("UPDATE content SET status='deferred', error=?, updated=datetime('now','localtime') WHERE id=?").run(msg.slice(0, 500), id);
      this.log(`#${id} render ertelendi: ${code}`);
      return Promise.resolve({ ok: false, deferred: true, error: msg, code, voiceCode: voiceGate.code, narrationGate: narrGate.code });
    }
    if (ticket) (this._qcTicket || (this._qcTicket = {}))[id] = { by: ticket.by, approvalId: ticket.approvalId };   // QC duzeltmesi ayni onayla bir kez daha render edilebilsin (2026-11-01: eskiden ertelemeye dusuyordu)
    const dir = path.join(OUT_ROOT, String(id)); fs.mkdirSync(dir, { recursive: true });
    const isMergenChannel = ['ai', 'crypto', 'mergen', 'explains'].includes(c.channel) && !sb.client_mode;
    const job = {
      ...sb,
      channel: c.channel,
      visual_mode: sb.visuals || 'stock', max_ai_images: Number.isInteger(sb.max_ai_images) ? sb.max_ai_images : 2,
      lang: 'en',
      brand_overlay: isMergenChannel,
      client_mode: !isMergenChannel,
      logo: isMergenChannel ? path.join(STUDIO_DIR, 'assets', 'logo.png') : (sb.logo || null),
      audio_file: sb.audio_file || sb.audio || null,
      music_dirs: [path.join(STUDIO_DIR, 'music'), process.env.STUDIO_MUSIC || require('path').join(require('./core/paths').skill('MoneyPrinterTurbo'), 'resource', 'songs')]
    };
    if (job.visual_mode === 'generated' && !require('./video/visual-planner').capabilities().image) {
      job.visual_mode = 'auto'; job.max_ai_images = 0;
      if (Array.isArray(job.scenes)) job.scenes = job.scenes.map(s => (s && s.visual && s.visual.type === 'ai_image' && !s.visual.query ? { ...s, visual: { ...s.visual, query: String(s.visual.prompt || c.title || 'technology').slice(0, 60) } } : s));
      this.log(`#${id} yerel gorsel uretici (FLUX) kurulu degil: uretilmis kip otomatik olarak yerel sahne/kart motoruna uyarlandi.`);
    }
    return (async () => {
    // Bulut gorseli (varsayilan kapali; yalniz kullanici HUD'dan acar): is dosyasi ve bilet ozeti bundan SONRA yazilir
    if (sb.format === 'long') { try { const ci = await require('./video/cloud-image').applyToLongJob(job, dir, { log: m => this.log(`#${id} ${m}`) }); if (ci.used) job.cloud_images = ci.media; } catch (e) { this.log(`#${id} bulut gorseli atlandi: ${e.message}`); } }
    // Uretilmis gorsellere (FLUX/SDXL) yazi yasagi: model harf/rakam ciziyor, uydurma yazi kareye gomuluyor ve altyaziyla cakisiyor ("DISMNTSALE THE BYTECODE", canli #466)
    const NOTXT = ', no text, no letters, no numbers, no watermark';
    const fixPrompt = v => { if (v && /^(ai_image|flux)$/.test(String(v.type)) && typeof v.prompt === 'string' && !/\bno (?:text|letters)\b/i.test(v.prompt)) v.prompt = v.prompt.slice(0, 380) + NOTXT; };
    try { for (const s of (job.scenes || [])) fixPrompt(s && s.visual); for (const ch of (job.chapters || [])) for (const s of (ch.scenes || [])) fixPrompt(s && s.visual); } catch (e) { /* istem duzeltilemedi: aynen kalir */ }
    const jf = path.join(dir, 'job.json'); fs.writeFileSync(jf, JSON.stringify(job, null, 1), 'utf-8');
    if (ticket) Ticket.writeMarker(dir, jf, ticket); else Ticket.clearMarker(dir);   // Python tarafi bileti ikinci kez dogrular; bilet yoksa seslendirme reddedilir
    db.prepare("UPDATE content SET status='rendering', error=NULL, updated=datetime('now','localtime') WHERE id=?").run(id);
    const narr = this.narrationStatus();
    // Yayin koken kaydi (studio-provenance.js): bu render'in bileti ve GERCEKTEN secilen ses motoru; accept() olcup qc.narration'a yazar.
    this._prov = this._prov || new Map(); this._prov.set(Number(id), { ticket: ticket ? { by: ticket.by, approvalId: ticket.approvalId || null, storyboardHash: ticket.storyboardHash } : null, engine: narr.engine, voice: narr.voice, long: sb.format === 'long' });
    this.log(`#${id} video sesi: ${narr.voice} (Supertonic, sohbetle ayni ses)${narr.supertonicInstalled ? '' : ' - KURULU DEGIL, render hata verecek'}`);
    this.log(`#${id} "${c.title}" render basladi (${sb.format === 'long' ? sb.chapters.length + ' bolum, uzun video' : sb.scenes.length + ' sahne'})`);
    return new Promise(resolve => {
      // Cocuk surece yalnizca izinli ortam (gerekce: policies/SAFE-MODE-NOTES.md)
      const env = require('./core/safety').childEnv({ names: ['KOKORO_DIR', 'LONG_PRESET', 'MERGEN_FFPLAY', 'CUDA_VISIBLE_DEVICES', 'NVIDIA_VISIBLE_DEVICES', 'CUDA_DEVICE_ORDER', 'GGML_CUDA_DEVICE', 'GGML_CUDA_FORCE_DEVICE', 'DXGI_GPU_PREFERENCE', 'STUDIO_GPU', 'STUDIO_ENCODER', 'SDCPP_BACKEND', 'MERGEN_FREE_STOCK'], prefixes: ['STUDIO_', 'SDCPP_'], secrets: ['PEXELS_API_KEY', 'PIXABAY_API_KEY'],
        extra: { STUDIO_BROWSER: process.env.STUDIO_BROWSER || 'chrome', PYTHONIOENCODING: 'utf-8', STUDIO_NARRATION_ENGINE: narr.engine, ...(narr.supertonicInstalled ? { MERGEN_SUPERTONIC_DIR: require('./video/studio-provenance').supertonicDir() } : {}), MERGEN_VOICE_STYLE: narr.voice, STUDIO_CACHE: path.join(OUT_ROOT, '_cache'), CUDA_VISIBLE_DEVICES: '0', CUDA_DEVICE_ORDER: 'PCI_BUS_ID', NVIDIA_VISIBLE_DEVICES: 'all', GGML_CUDA_DEVICE: '0', GGML_CUDA_FORCE_DEVICE: '0', STUDIO_GPU: '0', STUDIO_ENCODER: 'nvenc', DXGI_GPU_PREFERENCE: '2', SDCPP_BACKEND: 'cpu', HIP_VISIBLE_DEVICES: '', ROCR_VISIBLE_DEVICES: '', ...(ticket ? { [Ticket.ENV]: ticket.secret, ...(require('./kokoro-runtime').modelDir() ? { KOKORO_DIR: require('./kokoro-runtime').modelDir() } : {}) } : {}) } });
      let settled = false;
      const finish = res => { if (!settled) { settled = true; resolve(res); } };
      const totalScenes = sb.scenes ? sb.scenes.length : (sb.chapters ? (sb.chapters.reduce((n, c) => n + ((c && c.scenes && c.scenes.length) || 0), 0) || sb.chapters.length) : 0);   // uzun video: toplam SAHNE (bolum sayisi degil)
      this.progress = { id, scene: 0, total: totalScenes, phase: 'starting', pct: 0 };

      const p = spawn(PY, ['-u', path.join(STUDIO_DIR, sb.format === 'long' ? 'longform.py' : 'studio.py'), 'render', jf, dir], { env, windowsHide: true });
      // Render dusuk oncelikte: sesli yanit ve HUD render surerken de akici kalsin (2026-11-11: render sirasinda ilk ses 20-46 sn). Alt surecler (ffmpeg) onceligi devralir.
      try { if (p && p.pid) require('os').setPriority(p.pid, require('os').constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* oncelik ayarlanamadi: render normal oncelikte surer */ }
      this.proc = p; this.procId = id;
      const logf = fs.createWriteStream(path.join(dir, 'render.log'));

      // Canlı ilerleme: Python çıktısından sahne ilerlemesini yakala
      let lineBuf = '';
      p.stdout.on('data', chunk => {
        logf.write(chunk);
        lineBuf += chunk.toString();
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop(); // son yarım satırı tut
        for (const line of lines) {
          // studio.py formatı: "sahne 3/10 ses 2.1s" veya "scene 3/10"
          const m = line.match(/(?:sahne|scene)\s+(\d+)\s*\/\s*(\d+)/i);
          if (m) {
            const scene = parseInt(m[1]), total = parseInt(m[2]);
            const pct = Math.round((scene / total) * 80); // %80'e kadar sahne, %80-100 montaj
            this.progress = { id, scene, total, phase: 'scenes', pct };
            this.eventBus.emit('studio:progress', this.progress);
          }
          // longform.py formati: "15 sahne hazir, 3.1 dk" (toplam yok): uzun videoda ilerleme sahne sayisindan hesaplanir (2026-11-12: kartta belirsiz serit kaliyordu)
          else if (totalScenes > 0) { const m2 = line.match(/(\d+)\s+sahne\s+hazir/i); if (m2) { const scene = Math.min(totalScenes, parseInt(m2[1])); this.progress = { id, scene, total: totalScenes, phase: 'scenes', pct: Math.round((scene / totalScenes) * 80) }; this.eventBus.emit('studio:progress', this.progress); } }
          if (/(?:birle[sş]|concat|mux|montaj|merge)/i.test(line)) {
            this.progress = { id, scene: totalScenes, total: totalScenes, phase: 'montaj', pct: 85 };
            this.eventBus.emit('studio:progress', this.progress);
          }
          if (/(?:muzik|music|mix)/i.test(line)) {
            this.progress = { id, scene: totalScenes, total: totalScenes, phase: 'music', pct: 92 };
            this.eventBus.emit('studio:progress', this.progress);
          }
        }
      });
      p.stderr.pipe(logf);

      p.on('error', err => {
        const msg = 'Studio spawn hatası: ' + err.message;
        this.log(`#${id} ${msg}`);
        this.progress = null;
        db.prepare("UPDATE content SET status='failed', error=?, updated=datetime('now','localtime') WHERE id=?").run(msg.slice(0, 500), id);
        finish({ ok: false, error: msg });
      });

      p.on('close', () => {
        this.proc = null; this.procId = null; Ticket.clearMarker(dir);
        if (this.cancelled && this.cancelled.has(id)) { this.cancelled.delete(id); this.progress = null; db.prepare("UPDATE content SET status='cancelled', error='kullanici iptal etti', updated=datetime('now','localtime') WHERE id=?").run(id); this.log(`#${id} render iptal edildi.`); return finish({ ok: false, error: 'iptal' }); }
        this.progress = null;
        this.eventBus.emit('studio:progress', { id, phase: 'done', pct: 100 });
        let r = {}; try { r = JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf-8')); } catch (e) { r = { ok: false, error: 'sonuc dosyasi yok' }; }
        // Render sonrasi dosya denetimi: moov kutusu yoksa dosya yarim yazilmistir (surec cokmesi/disk); hazir sayilmaz.
        if (r.ok && r.video && /\.mp4$/i.test(String(r.video)) && path.isAbsolute(String(r.video)) && fs.existsSync(r.video)
          && !require('./outputs').mp4Complete(r.video)) r = { ...r, ok: false, error: 'video dosyasi tamamlanmamis (moov yok)' };
        if (r.ok) {
          db.prepare("UPDATE content SET status='qc', video_url=?, updated=datetime('now','localtime') WHERE id=?").run(r.video, id);
          this.log(`#${id} render bitti (${r.duration}s, ${r.render_s}s). Kalite kontrol...`);
          return this.review(id, r).then(finish, e => { this.log(`#${id} QC hatasi: ${e.message}`); this.accept(id, c.title, r, { score: null, verdict: 'unchecked', error: e.message }); finish(r); });
        } else {
          db.prepare("UPDATE content SET status='failed', error=?, updated=datetime('now','localtime') WHERE id=?").run(String(r.error || '').slice(0, 500), id);
          this.log(`#${id} basarisiz: ${String(r.error).slice(0, 160)}`);
        }
        finish(r);
      });
    });
    })();
  }

  // Yayin koken kaydi: kapi (youtube-contract) gevsemez; kayit yalniz olculmus olgulari yazar. Hata yayini acmaz, yalniz gunluge duser.
  recordProvenance(id, r, qc, deps = {}) {
    const p = this._prov && this._prov.get(Number(id)); if (this._prov) this._prov.delete(Number(id));
    if (!p || !r || !r.video) return Promise.resolve(null);
    const Prov = require('./video/studio-provenance'); const mh = Prov.manifestFor(Prov.PROVIDERS[p.engine], p.voice);
    return Prov.build({ contentId: Number(id), ticket: p.ticket, engine: p.engine, voice: p.voice, video: r.video, qc, long: p.long, manifestHash: mh }, deps).then(n => {
      const row = db.prepare('SELECT qc FROM content WHERE id=?').get(id); let cur = {}; try { cur = JSON.parse((row && row.qc) || '{}') || {}; } catch (e) { /* json */ }
      db.prepare('UPDATE content SET qc=? WHERE id=?').run(JSON.stringify({ ...cur, narration: n }), id);
      const ok = require('./youtube-contract').narrationProvenance(n, { manifestHash: mh, artifactSha256: n.artifactSha256 });
      this.log(`#${id} koken kaydi yazildi (${n.provider}, bilet: ${n.ticketBy || 'yok'}, kalite: ${n.quality.pass ? 'gecti' : n.quality.failed.join('/')}) -> yayin kapisi: ${ok.ok ? 'acik (onay gerekir)' : ok.reasonCode}`);
      return n;
    }).catch(e => { this.log(`#${id} koken kaydi yazilamadi: ${String(e.message).slice(0, 120)}`); return null; });
  }

  accept(id, title, r, qc) {
    db.prepare("UPDATE content SET status='ready', qc=?, updated=datetime('now','localtime') WHERE id=?").run(JSON.stringify(qc), id);
    this.log(`#${id} hazir · QC ${qc.score != null ? qc.score + '/10' : '-'} (${qc.verdict})`);
    let output = null; try { output = require('./core/jobs').relOutput(String(r.video || '')) || null; if (output && require('path').isAbsolute(output)) output = null; } catch (e) { output = null; }   // HUD "is bitti" karti: tiklayinca videoya gider (is seridi disi render yolu)
    this.eventBus.emit('content:ready', { id, topic: title, video: r.video, qc: qc.score, output });
    this.recordProvenance(id, r, qc);
    this.afterReady(id, r);
    // Donus degeri: render() bunu is seridinde bekleyene verir. Eskiden undefined dondugu icin hazir video bile "render basarisiz" sayiliyordu
    // (canli #466, 2026-11-12: video hazirdi, is #2 "basarisiz (17 dk)" dedi).
    return { ok: true, video: r.video || null, duration: r.duration || null, thumb: r.thumb || null, srt: r.srt || null, chapters: r.chapters || null };
  }
  // V5: meta paketi + platform denetimi (yerel, LLM'siz, yalniz kisa dikey video); sonuc videonun yanina yazilir, sorun varsa gunlukte tek satir
  afterReady(id, r) {
    if (!r || !r.video || r.format === 'long' || require('./core/safety').TEST_MODE) return;
    let sb = null; try { sb = JSON.parse(db.prepare('SELECT storyboard FROM content WHERE id=?').get(id).storyboard || 'null'); } catch (e) { /* json */ }
    try { require('./video/metadata-packager').emitForContent(id, { renderResult: r, videoUrl: r.video }); } catch (e) { this.log('[HATA] #' + id + ' Meta paketi olusturulamadi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata')); }
    require('./video/platform-qc').afterRender(r.video, { storyboard: sb }).then(q => {
      const bad = q && Array.isArray(q.items) ? q.items.filter(i => i.status === 'warn' || i.status === 'fail') : [];
      if (bad.length) this.log(`#${id} platform denetimi: ${bad.map(i => i.id + ' — ' + i.text).join('; ').slice(0, 300)}`);
    }).catch(() => {});
  }

  // ---- Kalite kontrol ajani: otomatik olcumler + Gemini gorsel inceleme; gerekirse storyboard'u duzeltip yeniden render eder.
  async review(id, r) {
    const c = db.prepare('SELECT * FROM content WHERE id=?').get(id); const sb = JSON.parse(c.storyboard);
    const attempt = (sb._qc_attempts || 0) + 1; const auto = [];
    if (sb.format === 'long') return this.reviewLong(id, c, sb, r);
    if (r.duration > 59) auto.push({ scene: 0, severity: 'critical', problem: `Video ${r.duration}s; Shorts icin 59s ustu`, fix: 'Sahneleri kisalt' });
    if (r.duration < 12) auto.push({ scene: 0, severity: 'major', problem: 'Video cok kisa', fix: 'Icerik ekle' });
    const brandHits = (r.timeline || []).filter(t => t.type === 'brand').map(t => t.scene);
    const stockFallback = (r.timeline || []).filter(t => ['stock', 'photo', 'video', 'image'].includes(t.type)).length;
    if (!r.contact || !fs.existsSync(r.contact)) throw new Error('contact sheet yok');
    const prompt = `You are a strict YouTube Shorts quality reviewer for the channel "${(CHANNELS[c.channel] || {}).name}".
The image is a contact sheet: one frame from the MIDDLE of each scene, numbered in red. Scene timeline with voiceover text:
${JSON.stringify((r.timeline || []).map(t => ({ scene: t.scene, type: t.type, dur: t.dur, say: t.say })))}
Title: ${c.title}
The words near the bottom of each frame are a word-by-word animated caption: a frozen frame shows only the 2-4 words being spoken at that instant, so a partial phrase there (e.g. "INTO A FINISHED") is EXPECTED and is not an issue. Judge only the large on-screen text above it for completeness; still report garbled, glued or overlapping caption words.
Check each scene: (1) visual matches what is said, (2) text is readable, not clipped/overflowing, not overlapping subtitles, (3) no wrong/garbled words or numbers,
(4) hook strength of scene 1 (would a viewer stop scrolling in 2s?), (5) visual variety, (6) looks premium, not cheap/generic stock.
Return ONLY JSON: {"score":1-10,"hook":1-10,"verdict":"pass"|"fix","issues":[{"scene":n,"severity":"minor|major|critical","problem":"...","fix":"concrete change: new stock query in English, shorter text, different visual type, etc."}],"summary":"one sentence"}
Use "fix" if score < 7, hook < 6, or any critical/major issue.`;
    let qc;
    try {
      const txt = await this.llm.vision(prompt, fs.readFileSync(r.contact));
      qc = JSON.parse((txt.match(/\{[\s\S]*\}/) || ['{}'])[0]);
    } catch (e) { qc = { score: null, verdict: 'pass', issues: [], summary: 'Gorsel inceleme yapilamadi: ' + e.message.slice(0, 80) }; }
    qc.issues = [...auto, ...(qc.issues || [])]; qc.attempt = attempt; qc.checked = new Date().toISOString();
    if (auto.some(a => a.severity === 'critical')) qc.verdict = 'fix';
    // kalibre baraj: 6+ ve kanca 5+ yayinlanabilir; kritik sorun veya (major + puan<7) duzeltilir
    const sev = qc.issues.map(x => x.severity);
    // 2026-11-04 (#338: 9/10 ilk render tek "critical" gorus yuzunden yeniden yapildi, puan 9->6->6, son surum kabul edildi): 8+ puanda
    // yalniz teknik (yerel olcum) kritik sorun yeniden render ettirir; modelin tek gorusu ettirmez
    const strong = qc.score != null && qc.score >= 8 && (qc.hook == null || qc.hook >= 5);
    qc.verdict = strong ? (auto.some(a => a.severity === 'critical') ? 'fix' : 'pass')
      : (qc.score != null && (qc.score < 6 || (qc.hook != null && qc.hook < 5))) || sev.includes('critical') || (sev.includes('major') && (qc.score || 0) < 7) ? 'fix' : 'pass';
    if (attempt === 1) hookLearn(c.channel, sb.hook_id, qc.hook);
    this.log(`#${id} QC deneme ${attempt}: ${qc.score ?? '-'}/10, kanca ${qc.hook ?? '-'}/10, ${qc.issues.length} sorun -> ${qc.verdict}`);
    if (qc.verdict !== 'fix' || attempt >= 3) {
      // En iyi deneme secilir: onceki bir deneme daha yuksek puan aldiysa onun dosyalari ve senaryosu geri yuklenir
      const best = qcBest.restoreIfBetter(r.video, sb._qc_best, qc.score);
      if (best) { this.log(`#${id} en iyi deneme geri yuklendi: deneme ${best.attempt} (${best.score}/10) > son deneme (${qc.score ?? '-'}/10)`);
        if (best.storyboard) db.prepare('UPDATE content SET storyboard=?, title=? WHERE id=?').run(JSON.stringify({ ...best.storyboard, _qc_attempts: attempt, _qc_history: [...(sb._qc_history || []), { score: qc.score, hook: qc.hook, issues: qc.issues.length }], _qc_best: sb._qc_best }), best.storyboard.title || c.title, id);
        return this.accept(id, (best.storyboard && best.storyboard.title) || c.title, best.result || r, { ...best.qc, verdict: best.qc && best.qc.verdict === 'fix' ? 'needs-review' : 'pass', restoredFrom: best.attempt }); }
      return this.accept(id, c.title, r, { ...qc, verdict: qc.verdict === 'fix' ? 'needs-review' : 'pass' });
    }
    const keep = qcBest.saveIfBest(r.video, sb._qc_best, { attempt, score: qc.score, hook: qc.hook, qc, storyboard: sb });
    // duzeltme: storyboard'u sorunlara gore yeniden yazdir
    const fixPrompt = `Fix this Shorts storyboard using the QC report. Keep what works, change only what is flagged. Keep it in the SAME LANGUAGE as the storyboard, 30-50s total.
QC: ${JSON.stringify(qc.issues)}
Storyboard: ${JSON.stringify({ title: sb.title, description: sb.description, tags: sb.tags, scenes: sb.scenes })}
${VISUAL_DOC}
Return ONLY the full corrected JSON with the same shape: {"title","description","tags","scenes":[{"say","visual"}]}`;
    const fr = await this.llm.chat({ system: 'You are a senior short-form video editor. Output valid JSON only.', messages: [{ role: 'user', content: fixPrompt }] });
    const m = fr.text.match(/\{[\s\S]*\}/); if (!m) return this.accept(id, c.title, r, { ...qc, verdict: 'needs-review' });
    const nsb = { ...sb, ...JSON.parse(m[0]), channel: sb.channel, _qc_attempts: attempt, _qc_best: keep, _qc_history: [...(sb._qc_history || []), { score: qc.score, hook: qc.hook, issues: qc.issues.length }] };
    db.prepare("UPDATE content SET storyboard=?, title=?, qc=?, status='queued', updated=datetime('now','localtime') WHERE id=?").run(JSON.stringify(nsb), nsb.title || c.title, JSON.stringify(qc), id);
    this.log(`#${id} QC duzeltmeleri uygulandi, yeniden render kuyruguna alindi`);
    const tk = this._qcTicket && this._qcTicket[id];
    if (tk) { try { require('./video/render-ticket').issue({ contentId: id, storyboard: JSON.stringify(nsb), by: tk.by, approvalId: tk.approvalId }); } catch (e) { this.log(`#${id} QC bileti verilemedi: ${e.message}`); } }
    this.queue.unshift(id);
    return r;
  }

  // Uzun video QC: sure/bolum kontrolu + gorsel ornek inceleme. Yeniden render pahali: sorun varsa insan incelemesine birakir.
  async reviewLong(id, c, sb, r) {
    const issues = []; const m = r.duration / 60;
    // Hedef sure kullanicinin istedigi sure (sb.est_minutes); belirtilmemisse eski 8-10 dk. Eskiden 3 dk istenen video "hedef 8-10 dk" diye major sorun aliyordu.
    const want = Number(sb.est_minutes) > 0 ? Number(sb.est_minutes) : 0;
    if (want ? m < Math.max(1, want * 0.6) : m < 6) issues.push({ severity: 'major', problem: `Video ${m.toFixed(1)} dk; hedef ${want ? '~' + want : '8-10'} dk`, fix: 'Bolumleri uzat' });
    if (want ? m > want * 1.6 + 2 : m > 14) issues.push({ severity: 'minor', problem: `Video ${m.toFixed(1)} dk; uzun`, fix: 'Bolum kisalt' });
    const types = (r.timeline || []).map(t => t.type); const cardShare = types.filter(t => ['title', 'stat', 'list', 'diagram', 'quote', 'timeline'].includes(t)).length / Math.max(1, types.length);
    if (cardShare > 0.6) { const stockKey = !!(process.env.PEXELS_API_KEY || process.env.PIXABAY_API_KEY);   // anahtar varken "anahtar ekle" demek yaniltiyordu (#345)
      issues.push({ severity: 'major', problem: `Sahnelerin %${Math.round(cardShare * 100)} kart; gercek goruntu az${stockKey ? ' (senaryo cogunlukla kart sahnesi secti)' : ' (stok anahtari yok)'}`, fix: stockKey ? 'Senaryoda kart yerine photo/ai_image sahnesi sec' : 'PEXELS_API_KEY ekle veya ai_image kullan' }); }
    let qc = { score: null, issues: [] };
    if (r.contact && fs.existsSync(r.contact)) { try {
      const txt = await this.llm.vision(`You review a 16:9 long-form YouTube video "${c.title}". The contact sheet shows sampled frames, numbered 1-16 in reading order. Narration spoken during each numbered frame (frame = sheet number): ${JSON.stringify(contactNarration(r).map(x => ({ frame: x.frame, say: x.say })))}. Burned-in subtitles in a frame show the exact words spoken there.
The words near the bottom of each frame are a word-by-word animated caption: a frozen frame shows only the words being spoken at that instant, so a partial phrase there is EXPECTED and is not an issue (do not report it). Judge only the large on-screen text above it for clipping; still report garbled or overlapping caption words.
Check: visuals match narration, text readable and not clipped, looks premium (not cheap stock), visual variety. Return ONLY JSON {"score":1-10,"issues":[{"scene":n,"severity":"minor|major|critical","problem":"...","fix":"..."}],"summary":"..."}`, fs.readFileSync(r.contact));
      qc = JSON.parse((txt.match(/\{[\s\S]*\}/) || ['{}'])[0]); } catch (e) { qc = { score: null, issues: [], summary: 'Gorsel inceleme yapilamadi: ' + e.message.slice(0, 80) }; } }
    qc.issues = [...issues, ...(qc.issues || [])]; qc.format = 'long'; qc.minutes = +m.toFixed(1); qc.chapters = r.chapters; if (r.credits) qc.credits = String(r.credits).slice(0, 3000); qc.thumb = r.thumb; qc.srt = r.srt;
    const sev = qc.issues.map(x => x.severity); qc.verdict = sev.includes('critical') || sev.includes('major') || (qc.score != null && qc.score < 6) ? 'needs-review' : 'pass';
    this.log(`#${id} uzun video QC: ${qc.score ?? '-'}/10, ${qc.minutes} dk, ${qc.issues.length} sorun -> ${qc.verdict}`);
    return this.accept(id, c.title, r, qc);
  }

  // Kuyruktaki isi cikarir veya calisan render surecini durdurur (kullanici tetikli)
  cancel(id) {
    id = Number(id); const i = this.queue.indexOf(id);
    if (i >= 0) { this.queue.splice(i, 1); db.prepare("UPDATE content SET status='cancelled', error='kullanici iptal etti', updated=datetime('now','localtime') WHERE id=?").run(id); this._settle(id, { ok: false, error: 'iptal' }); return { id, cancelled: 'queue' }; }
    if (this.procId === id && this.proc) { (this.cancelled = this.cancelled || new Set()).add(id); try { this.proc.kill(); } catch (e) { this.log('[HATA] #' + id + ' Render sureci durdurulamadi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata')); } return { id, cancelled: 'running' }; }
    return { id, cancelled: false };
  }
  status() { return { busy: this.busy, current: this.current, queue: [...this.queue] }; }
  promoTemplate(opts = {}) { return Studio.promoTemplate(opts); }
}

// Tanitim videosu sablonu (E6): Kanca -> Sorun -> Cozum (Demo/Diyagram) -> Kanit -> Eylem Cagrisi (5 sahne) + sosyal paylasim taslagi.
function promoTemplate({ product = 'Mergen OS', audience = 'creators and builders', problem = 'Repeating manual tasks across 10 tabs every day', solution = 'One local-first AI team that sees, acts, and asks before risky steps', proof = ['12 specialist agents', 'Exact approval gate', 'Local + cloud hybrid'], cta = 'Try it today — link in bio', url = '', channel = 'mergen', save = false } = {}) {
  const prod = String(product || 'Mergen OS').trim().slice(0, 60);
  const prob = String(problem).trim().slice(0, 140);
  const sol = String(solution).trim().slice(0, 140);
  const items = (Array.isArray(proof) ? proof : [String(proof)]).map(x => String(x).trim().slice(0, 48)).filter(Boolean).slice(0, 4);
  const call = String(cta).trim().slice(0, 60);
  const cleanUrl = /^https?:\/\//i.test(String(url || '').trim()) ? String(url).trim() : '';
  const scenes = [
    { phase: 'hook', say: `Stop wasting hours on ${prob.toLowerCase()}. Meet ${prod}.`, visual: { type: 'hook', text: `Meet ${prod}`, highlight: prod.split(' ')[0], bg: { query: 'futuristic workspace glowing screen' } } },
    { phase: 'problem', say: `For ${audience}, the biggest bottleneck is simple: ${prob}.`, visual: { type: 'title', text: 'The Daily Bottleneck' } },
    { phase: 'solution', say: `${prod} fixes this: ${sol}.`, visual: cleanUrl ? { type: 'screen', url: cleanUrl } : { type: 'diagram', heading: `How ${prod} Works`, nodes: ['Ask or Speak', 'Specialist Acts', 'You Approve'] } },
    { phase: 'proof', say: `Why teams switch to ${prod}: ${items.join(', ')}.`, visual: { type: 'list', heading: prod, items: items.length ? items : ['Fast setup', 'Approval-gated safety', 'Real results'] } },
    { phase: 'cta', say: `${call}. What would you automate first with ${prod}?`, visual: { type: 'logo', text: call } },
  ];
  const title = `${prod}: ${sol}`.slice(0, 70);
  const description = `${prod} for ${audience}. ${sol}. ${call}.`;
  const tags = [prod.toLowerCase().replace(/[^a-z0-9]+/g, ''), 'aiautomation', 'productivity', 'tech', 'workflow', 'shorts'].filter(Boolean);
  const storyboard = { template: 'promo', channel, title, description, tags, visuals: 'auto', scenes };
  const socialDraft = `🚀 ${prod}\n\n• Problem: ${prob}\n• Solution: ${sol}\n• Highlights: ${items.join(' · ')}\n\n👉 ${call}${cleanUrl ? ' ' + cleanUrl : ''}`;
  let id = null;
  if (save) {
    db.exec("CREATE TABLE IF NOT EXISTS content (id INTEGER PRIMARY KEY, niche TEXT, channel TEXT, topic TEXT, title TEXT, description TEXT, tags TEXT, script TEXT, storyboard TEXT, qc TEXT, status TEXT, video_url TEXT, error TEXT, ts TEXT DEFAULT (datetime('now','localtime')), updated TEXT)");
    id = Number(db.prepare('INSERT INTO content(niche,channel,topic,title,description,tags,script,storyboard,status) VALUES (?,?,?,?,?,?,?,?,?)')
      .run('STUDIO_PROMO', channel, prod, title, description, JSON.stringify(tags), scenes.map(s => s.say).join(' '), JSON.stringify(storyboard), 'awaiting_approval').lastInsertRowid);
  }
  return { id, title, channel, scenes: scenes.length, storyboard, socialDraft };
}

Studio.promoTemplate = promoTemplate;
module.exports = Studio;
module.exports.headlines = headlines;
module.exports.stripSceneLabel = stripSceneLabel;
module.exports.contactNarration = contactNarration;
module.exports.market = market;
module.exports.CHANNELS = CHANNELS;
module.exports.cancelled = cancelled;
module.exports.promoTemplate = promoTemplate;
module.exports.fitSay = fitSay;
module.exports.FOLLOW_CTA = FOLLOW_CTA;
module.exports.hookMenu = hookMenu;
