// Mergen OS - Cekirdek baslatici
// Kendini gelistirme acilis korumasi: Mergen'in birlestirdigi yeni kod onceki acilista cokmusse burada onceki surume donulur (baska modul yuklenmeden).
try { require('./services/self-dev-boot').bootCheck(); } catch (e) { console.error('[SELF-DEV] acilis korumasi calismadi:', e.message); }
// Uygulama guncellemesi acilis korumasi (app-update-boot/1): kurulan surum onceki acilista saglikli isaretlenmediyse eski dosyalar geri konur.
try { require('./services/app-update-boot').bootCheck(); } catch (e) { console.error('[GUNCELLEME] acilis korumasi calismadi:', e.message); }
const fs = require('fs');
const path = require('path');
// Tek kopya (2026-10-25 canli bulgu: tepsiden yeniden baslatma / Mergen.exe ikinci kez acilinca iki Mergen calisiyordu; ikincisi HUD portunu
// alamasa da ses, zamanlayici, Telegram gibi her seyi yeniden aciyordu). Kilit dosyasindaki surec yasiyorsa bu kopya HUD'u one acip cikar.
const LOCK = path.join(__dirname, 'data', 'mergen.lock');
if (process.env.MERGEN_TEST_MODE !== '1') {
  let other = null; try { const pid = Number(JSON.parse(fs.readFileSync(LOCK, 'utf8')).pid); if (pid && pid !== process.pid) { process.kill(pid, 0);
    // PID baska bir programa verilmis olabilir: yalniz node.exe ise "calisiyor" say
    const tl = process.platform === 'win32' ? String(require('child_process').execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 })) : 'node';
    if (/node/i.test(tl)) other = pid; } } catch (e) { /* kilit */ }
  if (other) {
    console.log(`[MERGEN] Zaten calisiyor (PID ${other}); ikinci kopya acilmadi, HUD one getiriliyor.`);
    try { require('child_process').spawn('cmd.exe', ['/d', '/c', 'start', '', 'http://127.0.0.1:' + (process.env.PORT || '3000')], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch (e) { /* pencere */ }
    process.exit(0);
  }
  try { fs.mkdirSync(path.dirname(LOCK), { recursive: true }); fs.writeFileSync(LOCK, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); } catch (e) { console.warn('[KILIT] Kilit dosyasi yazilamadi:', (e && e.message ? e.message.slice(0, 100) : 'hata')); }
  process.on('exit', () => { try { if (Number(JSON.parse(fs.readFileSync(LOCK, 'utf8')).pid) === process.pid) fs.unlinkSync(LOCK); } catch (e) { /* temizlik */ } });
}
process.removeAllListeners('warning');
process.on('warning', w => { if (w.name !== 'ExperimentalWarning') console.warn(w); });

// .env yukle (disaridaki degerleri ezmez)
const fileEnv = {};
try {
  const envPath = path.resolve(__dirname, '.env');
  if (fs.existsSync(envPath)) for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) fileEnv[m[1]] = m[2].replace(/^["']|["']$/g, '');
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = fileEnv[m[1]];
  }
} catch (e) { /* env */ }
process.chdir(__dirname);

// Eski/gecersiz yol degiskenlerini yalnizca bu surec icin duzelt (sistem/User ortami degistirilmez).
// Kok cozumu tek yerde: services/core/paths.js (gecersiz MERGEN_HOME'u zaten yok sayar).
{
  const paths = require('./services/core/paths');
  const VARS = { MERGEN_HOME: 'dir', MERGEN_SKILLS: 'dir', MERGEN_BACKUP_DIR: 'out', MERGEN_DATA_DIR: 'out', MERGEN_WORKSPACE: 'out', STUDIO_OUT: 'out', MPT_DIR: 'dir', MERGEN_PYTHON: 'file', MERGEN_TTS_PYTHON: 'file', STUDIO_PYTHON: 'file' };
  const OWNED = ['MERGEN_HOME', 'MERGEN_SKILLS', 'MERGEN_BACKUP_DIR']; // paths.js yukleme aninda okur
  for (const [k, kind] of Object.entries(VARS)) {
    if (!process.env[k] || !process.env[k].trim()) continue;
    const why = paths.checkPath(process.env[k], kind);
    if (!why) continue;
    let action;
    if (k === 'MERGEN_HOME') { process.env[k] = paths.HOME; action = 'dogrulanmis proje kokune ayarlandi'; }
    else if (!OWNED.includes(k) && fileEnv[k] && !paths.checkPath(fileEnv[k], kind)) { process.env[k] = fileEnv[k]; action = '.env degeri kullanildi'; }
    else { delete process.env[k]; action = 'yok sayildi, varsayilan kullanilacak'; }
    console.warn(`[YOL] ${k} gecersiz (${why}): ${action}.`);
  }
}

const EventBus = require('./services/event-bus');
const HardwareMonitor = require('./services/hardware-monitor');
const MarketMonitor = require('./services/market-monitor');
const LLM = require('./services/core/llm');
const Agent = require('./services/core/agent');
const Scheduler = require('./services/core/scheduler');
const PatternDetector = require('./services/core/pattern-detector');
const { db } = require('./services/core/db');
const Browser = require('./services/core/browser');
const vault = require('./services/core/vault');
const Desktop = require('./services/core/desktop');
const push = require('./services/core/push');
const TelegramBridge = require('./services/telegram-bridge');
const SlackBridge = require('./services/slack-bridge');
const ContentEngine = require('./services/content-engine');
const YouTube = require('./services/youtube');
const Edition = require('./services/core/edition');
const SelfDev = require('./services/self-dev');
const HUDServer = require('./services/hud-server');

const VERSION = '3.0.0';
console.log('====================================================');
console.log(` MERGEN OS ${VERSION} - cekirdek baslatiliyor`);
console.log('====================================================');

const eventBus = new EventBus();
const safety = require('./services/core/safety'); safety.attach(eventBus);
require('./services/core/security-findings').attach(eventBus);
if (safety.TEST_MODE) console.warn('[TEST-MODE] Guvenli test modu ACIK: dis yazma, bildirim, trade, workflow, yedek, render ve DB yazimi engelli.');
// Gunluk (2026-10-24 canli bulgu): Mergen.exe baslaticisi ciktiyi yonlendirmez, logs/mergen.log bos kaliyordu. Cikti bir dosyaya
// yonlenmiyorsa (start-mergen.cmd yonlendirir; o zaman cift yazilmaz) Mergen ayni dosyaya kendisi ekler.
try {
  const fs = require('fs');
  if (!safety.TEST_MODE && !fs.fstatSync(1).isFile()) {
    fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true });
    const out = fs.createWriteStream(path.join(__dirname, 'logs', 'mergen.log'), { flags: 'a' }); out.on('error', () => {});
    const fmt = require('util').format;
    for (const k of ['log', 'warn', 'error']) { const orig = console[k].bind(console); console[k] = (...a) => { orig(...a); out.write(fmt(...a) + '\n'); }; }
  }
} catch (e) { /* gunluk */ }
eventBus.on('system:log', d => console.log(new Date().toLocaleTimeString('tr-TR'), d.message));
eventBus.on('system:error', d => console.error(new Date().toLocaleTimeString('tr-TR'), 'HATA', d.message));

const llm = new LLM(eventBus);
const desktop = new Desktop(eventBus);
const services = { llm, browser: new Browser(eventBus), desktop, push };
services.content = new ContentEngine({ eventBus, llm });
services.studio = new (require('./services/studio'))({ eventBus, llm });
services.youtube = new YouTube({ eventBus, port: parseInt(process.env.PORT || '3000', 10) });
const Trader = Edition.tradeEnabled ? require('./services/trader') : null;
services.trader = Trader ? new Trader({ eventBus }) : null;
services.affiliate = new (require('./services/affiliate'))({ eventBus, services, port: parseInt(process.env.LINK_PORT || '3100', 10) });
services.selfdev = new SelfDev({ llm, eventBus });
try { services.business = require('./services/business')({ eventBus, llm, services }); } catch (e) { eventBus.emit('system:error', { message: '[BUSINESS] baslatilamadi: ' + (e && e.message ? e.message.slice(0, 120) : 'hata') }); }
// J1: Acilista yarida kalmis workflow/onay/agir isleri 'interrupted' isaretle (asla kendiliginden tekrar calistirmaz)
try { const iw = require('./services/core/interrupted-work').reconcileOnBoot({ flows: require('./services/operator/flows') }); if (iw.count) eventBus.emit('system:log', { message: `[GUVENILIRLIK] ${iw.count} yarida kalan is isaretlendi (otomatik tekrar yok).` }); } catch (e) {}
eventBus.on('trade:halt', () => notify('⛔ Trade motoru günlük zarar limiti nedeniyle durdu.'));
services.stt = async (buf, mime) => {
  safety.assertAllowed('ses tanima (STT)');
  // Birincil: Gemini (Turkcede en dogru). Yedek: bilgisayardaki faster-whisper (internet/kota yoksa).
  try { const t = await llm.transcribe(buf, mime); if (String(t || '').trim()) return t; } catch (e) { eventBus.emit('system:log', { message: '[APP] [SES] LLM ses cozme basarisiz, yerel whisper\'a geciliyor: ' + (e && e.message ? e.message.slice(0, 100) : 'hata') }); }
  const r = await fetch((process.env.MERGEN_STT_URL || 'http://127.0.0.1:8768') + '/stt', { method: 'POST', body: buf, headers: { 'Content-Type': mime || 'application/octet-stream' }, signal: AbortSignal.timeout(60000) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Yerel STT hatasi'); return j.text;
};
const guessLang = t => require('./services/voice/lang').guess(t);   // on iki dil (kullanici karari 2026-10-16: soru hangi dildeyse sesli yanit o dilde)
// Faz 1A / dilim 2: tum TTS cagrilari merkezi ses kapisindan gecer (services/voice/preview.js). Bulut (edge-tts) yedegi KALDIRILDI.
// Baglam (acik kullanici niyeti + etkilesimli oturum + gecici HUD onizlemesi) tasimayan her cagri fail-closed reddedilir;
// yerel ses saglayicisi kapaliysa baska saglayiciya dusulmez. Ses yalniz bellekte uretilir, dosya yazilmaz.
const voiceGate = require('./services/voice/preview').createVoiceGate({ log: m => eventBus.emit('system:log', { message: m }) });
services.voiceGate = voiceGate;
// Kokoro yerel ses sunucusu: Mergen ile birlikte baslar (yalniz 127.0.0.1; test modunda ve kill switch aciksa baslamaz)
services.kokoroRuntime = new (require('./services/kokoro-runtime'))({ log: m => eventBus.emit('system:log', { message: m }) });
// "Hey Mergen" uyandirma sozcugu: yerel sidecar Mergen ile birlikte baslar (test modunda ve kill switch aciksa baslamaz; MERGEN_WAKE_AUTOSTART=0 kapatir)
services.wakeRuntime = new (require('./services/wake-runtime'))({ log: m => eventBus.emit('system:log', { message: m }) });
services.tts = async (text, lang, ctx) => {
  safety.assertAllowed('ses sentezi (TTS)');
  const t = String(text == null ? '' : text);
  return voiceGate.synthesize(t, lang || guessLang(t), ctx);
};
// ---- Sosyal medya metrikleri (HUD) ----
db.exec("CREATE TABLE IF NOT EXISTS social_snap (platform TEXT, day TEXT, followers INTEGER, views INTEGER, engagement REAL, PRIMARY KEY (platform, day))");
let socialCache = { t: 0, v: null };
services.social = async () => {
  if (socialCache.v && Date.now() - socialCache.t < 10 * 60e3) return socialCache.v;
  const day = new Date().toISOString().slice(0, 10);
  const hist = p => db.prepare('SELECT day, followers, views FROM social_snap WHERE platform=? ORDER BY day DESC LIMIT 14').all(p).reverse();
  const out = [];
  const yt = { platform: 'youtube', name: 'YouTube', status: services.youtube.connected() ? 'on' : (services.youtube.configured() ? 'wait' : 'off') };
  if (yt.status === 'on') {
    try {
      const conn = services.youtube.slots().filter(x => x.connected).map(x => x.slot); const slots = conn.length ? conn : [null];
      const agg = { followers: 0, views: 0, posts: 0 }; const names = []; let st = [];
      for (const sl of slots) {
        const c = await services.youtube.channel(sl); names.push(c.title); agg.followers += c.subscribers; agg.views += c.views; agg.posts += c.videos;
        const ids = db.prepare("SELECT platform_ids FROM content WHERE platform_ids LIKE '%youtube%' AND (? IS NULL OR channel=?) ORDER BY id DESC LIMIT 30").all(sl, sl).map(r => { try { return JSON.parse(r.platform_ids).youtube; } catch (e) { return null; } }).filter(Boolean);
        if (ids.length) st = st.concat(await services.youtube.stats(ids, sl));
      }
      Object.assign(yt, { account: names.join(' · '), channels: names.length, ...agg });
      const v = st.reduce((a, x) => a + x.views, 0), e = st.reduce((a, x) => a + x.likes + x.comments, 0);
      yt.interactions = e; yt.engagement = v ? +(e / v * 100).toFixed(2) : 0;
      db.prepare('INSERT OR REPLACE INTO social_snap VALUES (?,?,?,?,?)').run('youtube', day, yt.followers, yt.views, yt.engagement);
    } catch (e) { yt.error = e.message.slice(0, 120); }
  }
  yt.history = hist('youtube'); out.push(yt);
  for (const [platform, name, key] of [['tiktok', 'TikTok', 'TIKTOK_CLIENT_KEY'], ['instagram', 'Instagram', 'META_APP_ID'], ['x', 'X', 'X_CLIENT_ID']])
    out.push({ platform, name, status: process.env[key] ? 'wait' : 'off', history: hist(platform) });
  const c = db.prepare("SELECT COUNT(*) n, SUM(status='published') pub, SUM(status='ready') ready FROM content").get();
  const v = { platforms: out, content: { total: c.n || 0, published: c.pub || 0, ready: c.ready || 0 } };
  socialCache = { t: Date.now(), v }; return v;
};
// ---- HUD: kayan bant + studio karti ----
let tickCache = {};
const tickTranslationCache = new Map();

function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
}

async function translateHeadline(text, targetLang = 'en') {
  const cleanLang = String(targetLang || 'en').toLowerCase().slice(0, 2);
  const cleanText = decodeEntities(text).trim();
  if (!cleanText || cleanLang === 'en') return cleanText;
  const key = cleanLang + ':' + cleanText;
  if (tickTranslationCache.has(key)) return tickTranslationCache.get(key);
  try {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' + encodeURIComponent(cleanLang) + '&dt=t&q=' + encodeURIComponent(cleanText);
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(3500) });
    if (!r.ok) return cleanText;
    const data = await r.json();
    const res = (data && data[0] && Array.isArray(data[0])) ? decodeEntities(data[0].map(x => x[0]).join('')) : cleanText;
    if (res) tickTranslationCache.set(key, res);
    return res || cleanText;
  } catch (e) {
    return cleanText;
  }
}

services.ticker = async (lang = 'en') => {
  const cleanLang = String(lang || 'en').toLowerCase().slice(0, 2);
  if (tickCache[cleanLang] && Date.now() - tickCache[cleanLang].t < 90e3) return tickCache[cleanLang].v;
  const S = require('./services/studio');
  // Akis kaynaklari daima sabit (Global AI, Tech & Crypto akislari)
  const [mk, ai, cr] = await Promise.all([S.market(), S.headlines('ai', 5), S.headlines('crypto', 5)]);
  const rawNews = [...cr.slice(0, 4), ...ai.slice(0, 4)].map(h => ({ title: decodeEntities(h.title), source: h.source }));

  // Yalnizca aktarilan dil kullanicinin HUD anadiline gore cevrilir
  const translatedNews = await Promise.all(rawNews.map(async item => {
    if (cleanLang === 'en') return item;
    const trTitle = await translateHeadline(item.title, cleanLang);
    return { title: trTitle, source: item.source };
  }));

  let spark = [];
  try { spark = (await (await fetch('https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=24', { signal: AbortSignal.timeout(8000) })).json()).map(k => +k[4]); } catch (e) { /* piyasa */ }
  const v = { market: mk, news: translatedNews, btcSpark: spark };
  tickCache[cleanLang] = { t: Date.now(), v }; return v;
};
services.studioInfo = () => {
  const st = services.studio.status(); let progress = null;
  if (st.current) {
    try {
      const log = fs.readFileSync(path.join(process.env.STUDIO_OUT || path.join(__dirname, 'data', 'videos'), String(st.current), 'render.log'), 'utf-8');
      const m = [...log.matchAll(/sahne (\d+)\/(\d+) (ses|goruntu)/g)].pop();
      if (m) progress = Math.round(((m[3] === 'ses' ? 0 : 0.25) + (m[3] === 'ses' ? 0.25 : 0.75) * Number(m[1]) / Number(m[2])) * 100);
    } catch (e) { eventBus.emit('system:log', { message: '[APP] [STUDIO] Render ilerleme logu okunamadi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata') }); }
  }
  const cur = st.current ? db.prepare('SELECT id,title,channel FROM content WHERE id=?').get(st.current) : null;
  const recent = db.prepare("SELECT id,title,channel,status,ts,qc,video_url FROM content WHERE (status IN ('ready','published','done') OR video_url IS NOT NULL) ORDER BY id DESC LIMIT 24").all().map(r => { let q = null; try { q = JSON.parse(r.qc || 'null'); } catch (e) { /* json */ } return { ...r, channel: r.channel || 'Studio', qc: q ? q.score : null, verdict: q ? q.verdict : null }; });
  const inQc = db.prepare("SELECT COUNT(*) n FROM content WHERE status='qc'").get().n;
  return { busy: st.busy, current: cur, progress, queue: st.queue.length, recent, inQc };
};
services.guessLang = t => guessLang(String(t || ''));
services.vision = async q => { const s = await desktop.shot(1280, 70); services.pcuse.assertScreenRead(); return await llm.vision(q, s.jpeg); };
require('./services/core/guard').attach(eventBus);
// Contextual Mind (Faz 2): mevcut SQLite uzerinde; test modunda bellek ici gecici depo
// Faz 8: aktif namespace (HUD > Gizlilik) acilista okunur; varsayilan 'personal'
services.mind = new (require('./services/core/contextual-mind'))({ db, eventBus, workspace: (() => { try { return require('./services/privacy/workspaces').active(); } catch (e) { return 'personal'; } })() });
const agent = new Agent({ llm, eventBus, services });
// PC Use (F6): varsayilan kapali; yalnizca onay kuyrugundan yurutulur. Eski pc-controller/pc-agent-bridge baglanmaz.
services.pcuse = new (require('./services/pcuse'))({ eventBus, agent, services });
desktop.setPermissionBroker(services.pcuse);
services.browser.setPermissionBroker(services.pcuse);
try { services.pcuse.recoverActiveSessions(); services.pcuse.startRuntimeSession(); }
catch (e) { eventBus.emit('system:error', { message: '[PC USE] Acilis oturumu baslatilamadi: ' + e.message }); }
// Faz 7: skill platformu onaylari mevcut onay kuyruguna baglanir ve Trust Ledger'a islenir
try { require('./services/skills/registry').attach(eventBus, agent); } catch (e) { console.error('[BOOT] skill kaydi baglanamadi: ' + e.message); }
if (services.crew) services.crew.agent = agent;
const telegram = new TelegramBridge({ eventBus, agent, stt: (buf, mime) => services.stt(buf, mime) });
services.telegram = telegram;   // yalniz kurulum durumu icin (connections-overview); mesaj gonderme yolu degismedi
// Bildirim yedegi (Mercury 4): telefona push gitmezse Telegram (yalniz fallback isteyen bildirimler; Telegram bagli degilse sessiz)
push.setFallback((title, body) => { if (!(telegram.running && telegram.allowed)) throw new Error('telegram bagli degil'); telegram.send(`🔔 ${title}: ${body}`); });
const slack = new SlackBridge({ eventBus, agent });
const notifyRaw = text => { if (safety.blocked('bildirim (Telegram/Slack/push)')) return; telegram.send(text); slack.send(text); push.send('Mergen', String(text).replace(/[*`#]/g, '')).catch(() => {}); eventBus.emit('system:briefing', { text }); eventBus.emit('system:log', { message: text }); };
const notify = text => { if (services.ops && !services.ops.gate(text)) return; notifyRaw(text); };
services.notify = notify;
eventBus.on('vault:saved', ({ name }) => { if (name === 'TELEGRAM_BOT_TOKEN') telegram.start(); if (/^SLACK_/.test(name)) slack.start().catch(e => eventBus.emit('system:error', { message: '[SLACK] ' + e.message })); });
eventBus.on('approval:new', a => push.send('Onay bekliyor', `#${a.id} ${a.tool}${a.reason ? ' — ' + a.reason : ''}`, '/approvals', { tag: 'approval-' + a.id, approvalId: a.id, quick: (() => { try { return require('./services/core/standing-approvals').quickApprovable(a.tool, a.args) && !require('./services/core/webauthn').enabled(); } catch (e) { return false; } })() }).catch(() => {}));   // bildirim dugmeleri (sw.js); hizli onay kurali sunucuda da
// Onay nereden verilirse verilsin (HUD, centik, telefon) telefondaki bekleyen bildirim kapanir (kullanici karari 2026-10-24)
const PUSH_DONE = { done: 'onaylandı', failed: 'onaylandı, başarısız', rejected: 'reddedildi', expired: 'süresi doldu' };
eventBus.on('approval:decided', d => { if (!d || !d.id) return; push.send('Onay kapandı', `#${d.id} ${PUSH_DONE[d.status] || d.status || ''}`, '/approvals', { tag: 'approval-' + d.id, silent: true, close: true }).catch(() => {}); });
eventBus.on('video:done', v => push.send('Video hazır', v.topic, '/', { fallback: true }).catch(() => {}));
// Otopilot: kanal bagliysa hazir video otomatik olarak yayin onayina duser (tek dokunusla yayin).
eventBus.on('content:ready', c => {
  try {
    // Uzun video hatti icerikleri icin otomatik yayin onayi istenmez (yalnizca taslak meta veri; yukleme ayri karar)
    try { const sbr = db.prepare('SELECT storyboard FROM content WHERE id=?').get(c.id); if (sbr && /"_pipeline":/.test(sbr.storyboard || '')) return; } catch (e) { require('./services/core/swallow')('app:267', e); }
    const ct = services.content.get(c.id); if (!ct || !['ai', 'crypto', 'mergen'].includes(ct.channel) || !services.youtube.connected(ct.channel)) return;
    if (db.prepare("SELECT 1 FROM approvals WHERE tool='youtube_publish' AND status='pending' AND args LIKE ?").get('%"id":' + c.id + '%')) return;
    agent.requestApproval('youtube_publish', { id: c.id, privacy: 'public', reason: `Otopilot: "${ct.title}" (${ct.channel}) yayina hazir` }, 'autopilot');
  } catch (e) { eventBus.emit('system:error', { message: '[OTOPILOT] ' + e.message }); }
});
eventBus.on('content:ready', c => { try { services.crew.crossPack(c.id); } catch (e) { require('./services/core/swallow')('app:273', e); } });
eventBus.on('content:ready', c => notify(`🎬 İçerik #${c.id} hazır: ${c.topic}. Yayınlamak için "#${c.id} içeriğini YouTube'da yayınla" de.`));
const scheduler = new Scheduler({ agent, eventBus, notify });
services.ops = new (require('./services/ops'))({ eventBus });
services.mind.ops = services.ops;
services.perf = new (require('./services/perf'))({ eventBus, services });
services.studio.perfHint = ch => services.perf.promptHint(ch);
global.__mergenOps = services.ops;
services.workspace = new (require('./services/workspace'))({ eventBus, notify: t => services.notify && services.notify(t) });
services.integrations = new (require('./services/integrations'))({ eventBus, services });
services.socialDrafts = new (require('./services/social-drafts'))({ eventBus, llm, services });
services.crew = new (require('./services/crew'))({ eventBus, llm, services });
services.crew.agent = agent;
services.engage = new (require('./services/engage'))({ eventBus, llm, services, agent, notify });
try {
  db.prepare("UPDATE schedules SET prompt=? WHERE name='Comment sweep'").run('Yorum turu: engage_sweep cagir ve sonucu tek satirda ozetle. Bagli kanal yoksa sessizce bitir.'); } catch (e) { /* sema */ }
services.products = new (require('./services/products'))({ eventBus, llm, notify });
const watchdog = new (require('./services/watchdog'))({ eventBus, notify }); if (!safety.blocked('watchdog (servis yeniden baslatma/schtasks)')) watchdog.start(); services.watchdog = () => watchdog.status();
const patterns = new PatternDetector({ eventBus, notify });
const hw = new HardwareMonitor(eventBus);
const market = new MarketMonitor(eventBus);

// Ilk calistirmada varsayilan sabah brifingi workflowu
if (db.prepare('SELECT COUNT(*) n FROM schedules').get().n === 0) {
  const { computeNextRun } = require('./services/core/schedule-utils');
  db.prepare('INSERT INTO schedules(name,prompt,daily_at,next_run) VALUES (?,?,?,?)').run('Sabah brifingi',
    'Sabah brifingi hazirla: system_status, BTCUSDT fiyati, son 7 gunun kasa ozeti, bekleyen onaylar ve bugunku workflowlar. En fazla 8 satir.', '09:00', computeNextRun({ daily_at: '09:00' }));
}


// Gunluk icerik hatti (varsayilan kapali degil ama sadece uretir; yayin onaya duser)
if (!db.prepare("SELECT 1 FROM schedules WHERE name='Günlük içerik hattı'").get()) {
  const { computeNextRun } = require('./services/core/schedule-utils');
  db.prepare('INSERT INTO schedules(name,prompt,daily_at,next_run) VALUES (?,?,?,?)').run('Günlük içerik hattı',
    'Gunluk icerik hatti: content_plan ile AI_AUTOMATION nisinde 1 ve FINANCE_CRYPTO nisinde 1 fikir uret, sonra her biri icin content_render cagir. Video motoru veya Pexels hazir degilse sadece durumu bildir. En sonda kisa ozet ver.', '10:00', computeNextRun({ daily_at: '10:00' }));
}


function seedWorkflow(name, prompt, daily_at) {
  if (db.prepare('SELECT 1 FROM schedules WHERE name=?').get(name)) return;
  const { computeNextRun } = require('./services/core/schedule-utils');
  db.prepare('INSERT INTO schedules(name,prompt,daily_at,next_run) VALUES (?,?,?,?)').run(name, prompt, daily_at, computeNextRun({ daily_at }));
}
function seedWeekly(name, prompt) {
  if (db.prepare('SELECT 1 FROM schedules WHERE name=?').get(name)) return;
  const { fmt } = require('./services/core/schedule-utils'); const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); d.setHours(21, 0, 0, 0);
  db.prepare('INSERT INTO schedules(name,prompt,every_minutes,next_run) VALUES (?,?,?,?)').run(name, prompt, 10080, fmt(d));
}
seedWeekly('Weekly performance report', 'Haftalik performans raporu: youtube_stats, trade_status, ledger_summary, content_list ve guard_status ile gecen haftayi incele. Kanal bazinda en iyi/en kotu video, trade getirisi, kasa degisimi ve guvenlik olaylari. Sonra gelecek hafta icin 3 somut aksiyon oner. En fazla 12 satir, Turkce.');
seedWorkflow('Comment sweep', 'Yorum turu: youtube_stats ile hangi kanallarin bagli oldugunu gor; her bagli kanal icin youtube_comments cagir. Cevaplanmamis, spam olmayan ve soru/iltifat iceren en fazla 5 yorum icin kisa, samimi, Ingilizce yanit hazirla ve youtube_reply ile onaya gonder (asla link, fiyat tahmini veya yatirim tavsiyesi verme). Bagli kanal yoksa sessizce bitir.', '20:00');
seedWeekly('Weekly product drop', 'Haftalik dijital urun: product_ideas ile ai ve crypto nislerinde fikir uret, talep gerekcesi en guclu 1 fikri sec ve product_build ile uret. Hazir olunca kullaniciya kisa ozet ver; yayin icin onay beklenecek.');
seedWorkflow('Inbox triage', 'Gelen kutusu: delegate_to mail ile son 24 saatin okunmamis e-postalarini onem sirasina gore ozetle, yanit gerekenlere Gmail TASLAGI hazirlat (gonderme), bugunun takvimini ekle. Google bagli degilse sessizce bitir.', '08:30');
seedWorkflow('CRM follow-ups', 'CRM takibi: crm_list due=true ile bugun/yarin takip edilecek kisileri getir. Varsa her biri icin kisa bir takip mesaji TASLAGI yaz (gonderme) ve kullaniciya ozetle. Yoksa sessizce bitir.', '10:00');
// Eski Turkce kopyalar (Ingilizce karsiliklari var) kapatildi
try { db.prepare("UPDATE schedules SET enabled=0 WHERE name IN ('Günlük içerik hattı','Fırsat taraması','Gün sonu öğrenme','Haftalık kendini geliştirme')").run(); db.prepare("UPDATE content SET status='archived', error='eski Turkce motor' WHERE channel IS NULL AND status IN ('ready','idea','failed')").run(); } catch (e) { /* sema */ }
if (false) seedWorkflow('Fırsat taraması', 'Proaktif firsat taramasi: trade_status, content_list, social_accounts ve varsa youtube_stats ile durumu incele. Kullaniciya gelir artirmak veya zaman kazanmak icin en fazla 3 somut, uygulanabilir oneri sun. Kisa tut.', '13:00');
seedWorkflow('Gün sonu öğrenme', 'Gun sonu yansitma: conversation_review ile son 24 saati incele. Kullanicinin tercihleri, tekrar eden istekleri ve reddettigi seyler hakkinda yeni ogrendiklerini memory_save ile (tekrar etmeden) kaydet. Sonra tek paragraf ozet ver.', '23:30');
seedWeekly('Haftalık kendini geliştirme', 'Kendini gelistirme: son 7 gunun hatalarini ve kullanici sikayetlerini conversation_review(hours=168) ile incele. En faydali TEK kucuk iyilestirmeyi sec ve self_improve ile branch hazirla. Birlestirme yapma; sonucu ve branch adini raporla.');


function gpuPct() { return new Promise(r => require('child_process').execFile('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'], { env: safety.childEnv(), timeout: 3000, windowsHide: true }, (e, o) => r(e ? null : Number(String(o).split('\n')[0])))); }
async function ollamaUp() { try { return (await fetch((process.env.LOCAL_LLM_URL || 'http://127.0.0.1:8081/v1').replace(/\/v1\/?$/, '') + '/health', { signal: AbortSignal.timeout(1500) })).ok; } catch (e) { return false; } }
services.overview = async () => {
  const [gpu, local, trade] = await Promise.all([gpuPct(), ollamaUp(), Edition.tradeEnabled ? services.trader.status().catch(() => null) : null]);
  const u = llm.usage();
  const content = db.prepare("SELECT status, COUNT(*) n FROM content GROUP BY status").all();
  const cq = Object.fromEntries(content.map(r => [r.status, r.n]));
  const income = db.prepare("SELECT currency, SUM(amount) s FROM ledger WHERE kind='income' AND ts >= datetime('now','localtime','-30 days') GROUP BY currency").all();
  const pending = db.prepare("SELECT id, tool, reason FROM approvals WHERE status='pending' ORDER BY id DESC LIMIT 5").all();
  const next = db.prepare('SELECT name, next_run FROM schedules WHERE enabled=1 ORDER BY next_run LIMIT 4').all();
  return { local, cloud: !!(process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY), gpu, usage: u, trade, content: cq, income, pending, next, youtube: services.youtube.connected(), pexels: !!process.env.PEXELS_API_KEY, video: !!services.studio };
};

const started = Date.now();
const hud = new HUDServer({
  eventBus, agent, services, port: parseInt(process.env.PORT || '3000', 10),
  status: () => ({ version: VERSION, testMode: safety.TEST_MODE, llmPolicy: llm.policySummary(), uptimeSec: Math.round((Date.now() - started) / 1000), llm: llm.describe(), lastProvider: llm.last, telegram: telegram.enabled, slack: slack.enabled, youtube: services.youtube.connected(), push: push.enabled ? push.count() : null, video: !!services.studio, market: market.latest,
    pendingApprovals: db.prepare("SELECT COUNT(*) n FROM approvals WHERE status='pending'").get().n, schedules: db.prepare('SELECT COUNT(*) n FROM schedules WHERE enabled=1').get().n })
});

// ---- Guvenli loglama + boot izolasyonu ----
let shuttingDown = false;
const redact = s => String(s == null ? '' : s)
  .replace(/(bearer\s+)[^\s"']+/gi, '$1***')
  .replace(/((?:api[_-]?key|token|secret|password|passwd|authorization)["']?\s*[:=]\s*["']?)[^\s"'&,;]+/gi, '$1***')
  .replace(/\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|\d{6,}:[A-Za-z0-9_-]{30,})\b/g, '***')
  .replace(/[A-Za-z0-9+/_-]{40,}={0,2}/g, '***');
const errText = (e, withStack) => {
  const head = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  const stack = withStack && e && e.stack ? '\n' + String(e.stack).split('\n').slice(1, 6).join('\n') : '';
  return redact(head).slice(0, 400) + redact(stack);
};
const safeEmit = (evt, message) => { try { eventBus.emit(evt, { message }); } catch (e) { (evt === 'system:error' ? console.error : console.log)(message); } };
// Test modunda dis etkili/arka plan servisleri hic baslatilmaz
const TEST_SKIP = new Set(['affiliate', 'engage', 'workspace', 'connectors.startAll', 'composio.start', 'ops', 'perf', 'trader', 'trend', 'market', 'telegram', 'slack', 'scheduler', 'patterns', 'kokoro', 'wake']);
const bootStep = (name, fn) => {
  if (safety.TEST_MODE && TEST_SKIP.has(name)) return safety.log(name + ' baslatilmadi');
  const fail = e => safeEmit('system:error', `[BOOT] ${name} baslatilamadi: ${errText(e)}`);
  try { const r = fn(); if (r && typeof r.catch === 'function') r.catch(fail); } catch (e) { fail(e); }
};
const bootLater = (name, ms, fn) => setTimeout(() => { if (!shuttingDown) bootStep(name, fn); }, ms);

(async () => {
if (safety.TEST_MODE) safety.log('kasa (vault) yuklenmedi; gizli anahtarlar bu surece alinmadi'); else try { const n = await vault.loadIntoEnv(); if (n) eventBus.emit('system:log', { message: `[KASA] ${n} anahtar yüklendi.` }); require('./services/core/llmkeys').apply(); llm.refresh(); } catch (e) { eventBus.emit('system:error', { message: '[KASA] ' + e.message }); }
bootStep('hud', () => hud.start());
// Kendini gelistirme: HUD bir dakika ayakta kaldiysa bekleyen birlestirme 'saglikli' sayilir (aksi halde sonraki acilista geri alinir)
setTimeout(() => { try { if (hud.listening) require('./services/self-dev-boot').markHealthy(); } catch (e) { eventBus.emit('system:log', { message: '[APP] [SELF-DEV] Saglikli isaretleme hatasi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata') }); } try { if (hud.listening) require('./services/app-update-boot').markHealthy(); } catch (e) { eventBus.emit('system:log', { message: '[APP] [GUNCELLEME] Saglikli isaretleme hatasi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata') }); } }, 60000).unref();
// Hafiza bakimi (2026-11-05): gunde bir; birlestirme + eskime + saklama, SILMEZ. Kill switch aktifken atlanir.
bootLater('memory.maintenance', 300000, () => { const tick = () => { try { if (require('./services/core/guard').killed() || !services.mind.maintenanceDue()) return; const r = services.mind.maintain(); safeEmit('system:log', `[ZIHIN] Bakim: ${r.merged} birlesti, ${r.staled + r.retention} eskidi, eski tablo ${r.legacyMerged}`); } catch (e) { safeEmit('system:error', '[ZIHIN] Bakim: ' + String(e.message).slice(0, 120)); } }; tick(); const t = setInterval(tick, 6 * 3600e3); if (t.unref) t.unref(); });
// Yedekten geri donme provasi: haftada bir, acilistan birkac dakika sonra (canli veritabanina dokunmaz)
bootLater('backup.rehearsal', 180000, () => { const R = require('./services/core/backup-rehearsal'); if (R.due()) { const r = R.rehearse(); safeEmit(r.ok ? 'system:log' : 'system:error', '[YEDEK] Geri donme provasi: ' + (r.ok ? 'basarili (' + r.backup + ')' : 'BASARISIZ ' + (r.problems || []).join(', '))); } });
bootStep('kokoro', () => services.kokoroRuntime.start());
bootStep('reminders', () => require('./services/operator/daily-tools').start({ eventBus }));
// Dosya dizini: arka planda artimli; yalniz okur, kill switch aktifken durur
// Haftalik saglik turu: tarama + yetenek sinavi + bilesen guncelleme turu (yama/kucuk surum, testli, geri donuslu)
bootLater('health.weekly', 420000, () => { const H = require('./services/operator/health-scan'); H.bind(services); return H.start({ services, log: m => safeEmit('system:log', m) }); });
// Proaktif katman (2026-10-23): soz defteri, toplanti cantasi, olay kurallari, uyurken bolum, dürtmeler; test modunda baslamaz
bootLater('proactive', 300000, () => require('./services/operator/proactive').start({ services, agent, eventBus, log: m => safeEmit('system:log', m) }));
bootLater('files.index', 240000, () => require('./services/files-index').start({ log: m => safeEmit('system:log', m) }));
bootLater('wake', 8000, () => services.wakeRuntime.start());
// Acilista sesli karsilama brifingi: hava durumu, e-posta, takvim, planlanan isler ve onaylar (kullanici istegi)
bootLater('welcome.briefing', 5000, () => require('./services/operator/welcome-briefing').deliver({ services, eventBus, log: m => safeEmit('system:log', m) }));
// Ekran yardimcisi: HUD ayaga kalktiktan sonra (yalniz 127.0.0.1; test modunda ve kill switch acikken baslamaz)
bootLater('companion', 12000, () => { services.companion = services.companion || new (require('./services/companion-runtime'))({ log: m => safeEmit('system:log', m) }); return services.companion.start(); });
// Tepsi simgesi (2026-10-24 canli bulgu: Mergen.exe tepsiyi acmiyordu). wscript hemen cikar: tepsi Mergen'in surec agacinda kalmaz,
// "Mergeni Yeniden Baslat" kendini oldurmez. Tek kopya betikte (mutex). Test modunda ve MERGEN_NO_TRAY=1 iken acilmaz.
bootLater('tray', 15000, () => {
  if (process.platform !== 'win32' || safety.TEST_MODE || process.env.MERGEN_NO_TRAY === '1') return;
  const vbs = path.join(__dirname, 'Mergen-Tray.vbs'); if (!require('fs').existsSync(vbs)) return;
  require('child_process').spawn('wscript.exe', [vbs], { env: safety.childEnv(), detached: true, stdio: 'ignore', windowsHide: true }).unref();
});
bootStep('affiliate', () => services.affiliate.start());
bootStep('engage', () => services.engage.start());
bootStep('workspace', () => services.workspace.start());
bootStep('longform', () => { services.longform = new (require('./services/longform'))({ eventBus, llm, studio: services.studio }); services.longform.requestApproval = (name, args) => agent.requestApproval(name, args, 'workflow'); });
bootStep('longform.pipeline', () => { services.longformPipeline = new (require('./services/longform-pipeline'))({ eventBus, llm, studio: services.studio, longform: services.longform }); services.longformPipeline.startTimers(); });
bootStep('connectors', () => { services.connectors = new (require('./services/connectors'))({ eventBus }); });
bootLater('connectors.startAll', 30000, () => services.connectors ? services.connectors.startAll() : safeEmit('system:error', '[BOOT] connectors yok, startAll atlandi'));
bootStep('composio', () => { services.composio = new (require('./services/composio'))({ eventBus, connectors: services.connectors }); });
bootLater('composio.start', 8000, () => services.composio ? services.composio.start() : safeEmit('system:error', '[BOOT] composio yok, start atlandi'));
eventBus.on('vault:saved', ({ name }) => { if (/^COMPOSIO_(API_KEY|AUTH_CONFIG_)/.test(name) && services.composio) bootStep('composio.start', () => services.composio.start()); if (/^(GEMINI_API_KEY|GOOGLE_PAID_API_KEY|VERTEX_|OPENAI_|ANTHROPIC_|OPENROUTER_|LLM_CHAIN)/.test(name)) { try { require('./services/core/llmkeys').apply(); llm.refresh(); } catch (e) { eventBus.emit('system:log', { message: '[APP] [KASA] LLM anahtarlari yenilenemedi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata') }); } } });
eventBus.on('vault:saved', ({ name }) => { if (/^(YOUTUBE_CLIENT|GOOGLE_OAUTH|GOOGLE_USER_EMAIL)/.test(name)) { services.workspace.stop(); services.workspace.restarts = 0; setTimeout(() => services.workspace.start(), 3000); } });
bootStep('ops', () => { services.ops.sink = notifyRaw; services.ops.start(); });
bootStep('perf', () => services.perf.start());
bootStep('trader', () => {
  if (!Edition.tradeEnabled) return;
  services.trader.headlines = () => require('./services/studio').headlines('crypto', 12);
  services.trader.start();
});
bootStep('trend', () => { services.trend = new (require('./services/trend'))({ eventBus, llm, studio: services.studio, notify }); services.trend.start(); });
bootStep('hardware', () => hw.startMonitoring());
bootStep('market', () => market.start());
bootStep('telegram', () => telegram.start());
bootStep('slack', () => slack.start());
bootStep('scheduler', () => scheduler.start());
bootStep('patterns', () => patterns.start());
eventBus.emit('system:log', { message: `[LLM] Zincir: ${llm.describe()}` });
})();

// ---- Kapanis ----
async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('Mergen OS kapatiliyor...');
  try { hud.server && hud.server.close(); } catch (e) { /* temizlik */ }
  try { scheduler && scheduler.stop(); } catch (e) { /* temizlik */ }
  try { services.trader && services.trader.stop(); } catch (e) { /* temizlik */ }
  try { hw && hw.stopMonitoring(); } catch (e) { /* temizlik */ }
  try { market && market.stop(); } catch (e) { /* temizlik */ }
  try { patterns && patterns.stop(); } catch (e) { /* temizlik */ }
  try { services.workspace && services.workspace.stop(); } catch (e) { /* temizlik */ }
  try { if (services.browser) await services.browser.close(); }
  catch (e) { console.error('[BROWSER] Mergen profili kapatilamadi:', e.message); }
  try { services.pcuse && services.pcuse.stopAll('Mergen kapatildi'); } catch (e) { /* temizlik */ }
  try { services.browser && services.browser.stop(); } catch (e) { /* temizlik */ }
  try { desktop && desktop.stop(); } catch (e) { /* temizlik */ }
  try { services.kokoroRuntime && services.kokoroRuntime.stopNow(); } catch (e) { /* temizlik */ }
  try { services.wakeRuntime && services.wakeRuntime.stopNow(); } catch (e) { /* temizlik */ }
  process.exit(code);
}
process.on('exit', () => { try { services.pcuse && services.pcuse.stopAll('process exit'); } catch (e) { /* temizlik */ } try { services.browser && services.browser.stop(); } catch (e) { /* temizlik */ } try { desktop.stop(); } catch (e) { /* temizlik */ } });
process.on('SIGINT', () => shutdown(0)); process.on('SIGTERM', () => shutdown(0));
// uncaughtException sonrasi surec durumu guvenilir degil: logla, yeni is almayi kes, kontrollu kapan.
process.on('uncaughtException', (e, origin) => {
  try { console.error(new Date().toLocaleTimeString('tr-TR'), 'KRITIK', `[${origin || 'uncaughtException'}] ${errText(e, true)}`); } catch (x) { /* gunluk */ }
  if (shuttingDown) return process.exit(1);
  shutdown(1);
});
// unhandledRejection: davranis korunur (fatal degil), ama programlama hatalari ayri ve stack ile loglanir.
const PROGRAMMING = ['TypeError', 'ReferenceError', 'SyntaxError', 'RangeError'];
process.on('unhandledRejection', e => {
  const prog = e instanceof Error && PROGRAMMING.includes(e.name);
  safeEmit('system:error', `unhandledRejection${prog ? ' [PROGRAM HATASI]' : ''}: ${errText(e, prog)}`);
});
