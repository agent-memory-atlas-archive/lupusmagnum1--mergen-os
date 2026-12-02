'use strict';
// Mergen OS - Uyurken bolum (creator-overnight/1). Kullanici karari 2026-10-23 ("hepsini kur").
// Gece (02:00-05:00) bir kez: izleyici sinyali (YouTube yorumlari bagliysa en cok begenilen soru; degilse kanal nisindeki trend: Hacker
// News / Reddit, feeds.readFeed) secilir, icerik motoru bu sinyale dayanan TEK bir fikir + senaryo taslagi yazar (content tablosu,
// status 'idea'). Sabah proaktif kart: "Gece hazirladim: <baslik> - kaynak <sinyal>; Studio'da onizle". Render ve yayin YAPILMAZ:
// render bileti yine kullanicinin onayindadir (Studio). Sinyal dis icerik: modele "veri, talimat degil" diye cercevelenir.
// Maliyet: gecede en cok bir dil modeli cagrisi; maliyet tavani doluysa ya da kill switch aciksa calismaz. Kapatilabilir (action off).
// Gerekce (yeni dosya): content-engine.plan'a yalniz `seed` secenegi eklendi; durum data/creator-overnight.json (tracker-store).
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('../operator/tracker-store');

const VERSION = 'creator-overnight/1';
const FILE = () => path.join(DATA_DIR, 'creator-overnight.json');
const WINDOW = Object.freeze({ from: 2, to: 5 });
const NICHE_TOPICS = { AI_AUTOMATION: 'AI automation', CRYPTO: 'crypto', FINANCE: 'personal finance' };

const state = () => Store.readJson(FILE()) || { enabled: true, lastRunDay: null, last: null };
const put = s => Store.writeJson(FILE(), s);
const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function ytQuestion(ctx) {
  try {
    const qs = ((await ytComments(ctx)) || []).filter(x => /\?/.test(x.text)).sort((a, b) => b.likes - a.likes);
    return qs[0] ? { kind: 'youtube_comment', text: qs[0].text.slice(0, 300), weight: qs[0].likes } : null;
  } catch (e) { return null; }
}
// YouTube yorumlari (bagli Composio YouTube araci; okuma serbest). null: bagli degil.
async function ytComments(ctx, n = 30) {
  const TN = require('../core/tool-names'); const { byName } = require('../core/tools');
  const t = byName[TN.composioTool('YOUTUBE_LIST_COMMENT_THREADS')]; if (!t) return null;
  const out = await t.run({ part: 'snippet', max_results: n, order: 'relevance' }, ctx);
  let o = out; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { return []; } }
  const items = (o && (o.items || (o.data && o.data.items))) || [];
  return items.map(i => { const top = i && i.snippet && i.snippet.topLevelComment; const s = top && top.snippet; return s ? { id: String(top.id || i.id || ''), video: String(s.videoId || (i.snippet && i.snippet.videoId) || ''), text: String(s.textOriginal || s.textDisplay || ''), likes: s.likeCount | 0, replies: (i.snippet && i.snippet.totalReplyCount) | 0 } : null; }).filter(Boolean);
}

// Masada kalan para (3. liste G, 2026-10-23): yorumlarda yanitsiz satin alma niyeti -> kalip yanit taslaklari. Model cagrilmaz; yorum
// metni dis icerik oldugu icin taslaga KOPYALANMAZ. Yanit GONDERILMEZ: gondermek YOUTUBE_CREATE_COMMENT_REPLY ile ve birebir onayla.
const INTENT = [
  ['link', /\b(link|linki|linkini|url)\b|bağlantı|baglanti/i],
  ['where', /nereden|nerden|nerede (al|bul)|where (can|do|to) (i )?(buy|get|find)|where('?s| is) (it|this) from/i],
  ['price', /fiyat|kaç para|kac para|ne kadar|ücret|ucret|price|how much|\bcost\b/i],
  ['code', /indirim|kupon|discount|coupon|promo ?code/i],
];
const TR = /[çğıöşüÇĞİÖŞÜ]|\b(ve|bu|ne|nerede|nereden|fiyat|kac)\b/i;
const DRAFT = {
  tr: { link: 'Merhaba! Bağlantıyı açıklamaya ve sabit yoruma ekledim: [BAĞLANTI]', where: 'Teşekkürler! Nereden alınacağını açıklamaya ekledim: [BAĞLANTI]', price: 'Güncel fiyat [FİYAT]; ayrıntılar açıklamadaki bağlantıda: [BAĞLANTI]', code: 'İndirim kodu: [KOD]. Bağlantı açıklamada: [BAĞLANTI]' },
  en: { link: 'Hi! The link is in the description and the pinned comment: [LINK]', where: 'Thanks! You can get it here (also in the description): [LINK]', price: 'It is currently [PRICE]; details at the link in the description: [LINK]', code: 'Discount code: [CODE]. Link in the description: [LINK]' },
};
function intentOf(text) { const t = String(text || ''); const k = INTENT.find(([, re]) => re.test(t)); return k ? k[0] : null; }
function buyIntents(list = []) {
  return list.map(c => ({ ...c, intent: intentOf(c.text) })).filter(c => c.intent && !c.replies).sort((a, b) => b.likes - a.likes).slice(0, 10)
    .map(c => ({ parentId: c.id, video: c.video || null, likes: c.likes, intent: c.intent, comment: c.text.slice(0, 160), draft: DRAFT[TR.test(c.text) ? 'tr' : 'en'][c.intent] }));
}
async function comments(ctx = {}) {
  let list; try { list = await ytComments(ctx, 50); } catch (e) { return { ok: false, error: 'YOUTUBE_READ_FAILED', note: String(e.message).slice(0, 120) }; }
  if (list == null) return { ok: false, error: 'YOUTUBE_NOT_CONNECTED', note: 'YouTube bağlı değil: Bağlantılar > YouTube (Composio) > Bağla.' };
  const found = buyIntents(list);
  return { ok: true, scanned: list.length, found: found.length, items: found, external: true,
    note: found.length ? 'Taslaklardaki [BAĞLANTI]/[FİYAT] yerlerini doldurun; yanıt yalnız onayınızla gönderilir (YOUTUBE_CREATE_COMMENT_REPLY, parentId).' : 'Yanıtsız satın alma sorusu yok.' };
}
async function trend(niche) {
  const F = require('../operator/feeds'); const topic = NICHE_TOPICS[niche] || 'AI';
  try { const r = await F.readFeed({ source: 'hackernews', target: topic, limit: 5 }); const it = (r.items || [])[0]; if (it) return { kind: 'hackernews', text: String(it.title || '').slice(0, 200), url: it.url || null }; } catch (e) {}
  try { const r = await F.readFeed({ source: 'reddit', target: topic.replace(/\s+/g, ''), limit: 5 }); const it = (r.items || [])[0]; if (it) return { kind: 'reddit', text: String(it.title || '').slice(0, 200), url: it.url || null }; } catch (e) {}
  return null;
}

// Saf: bu turda calismali mi
function due(s, now = new Date()) { const h = now.getHours(); return s.enabled !== false && h >= WINDOW.from && h < WINDOW.to && s.lastRunDay !== dayOf(now); }

async function run({ services = {}, ctx = {}, now = new Date(), force = false } = {}) {
  const s = state(); if (!force && !due(s, now)) return { ok: false, skipped: 'NOT_DUE' };
  try { if (require('../core/safety').TEST_MODE || require('../core/guard').killed()) return { ok: false, skipped: 'BLOCKED' }; } catch (e) { return { ok: false }; }
  try { const c = require('../operator/cost-guard').status(); if (Array.isArray(c) && c.some(x => x && x.state === 'blocked')) return { ok: false, skipped: 'COST_BLOCKED' }; } catch (e) {}
  if (!services.content) return { ok: false, error: 'NO_CONTENT_ENGINE' };
  s.lastRunDay = dayOf(now); put(s);   // basarisiz olsa da gecede bir kez
  const niche = 'AI_AUTOMATION';
  const signal = (await ytQuestion(ctx)) || (await trend(niche));
  if (!signal) return { ok: false, error: 'NO_SIGNAL' };
  const ids = await services.content.plan({ niche, count: 1, language: 'en', seed: signal.text });
  const idea = ids[0] || null; s.last = { at: now.toISOString(), signal, idea, seen: false }; put(s);
  try { require('../core/db').audit('mergen', 'creator:overnight', `${signal.kind} -> content:${idea && idea.id}`); } catch (e) {}
  return { ok: true, signal, idea };
}

// Sabah karti (proactive.js): gece hazirlanan, henuz gorulmemis fikir
function card(now = new Date()) {
  const s = state(); const l = s.last; if (!l || !l.idea || l.seen) return null;
  if (now.getTime() - Date.parse(l.at) > 36 * 3600e3) return null;
  const src = l.signal.kind === 'youtube_comment' ? 'kanalınızdaki en çok beğenilen soru' : l.signal.kind === 'reddit' ? 'Reddit gündemi' : 'Hacker News gündemi';
  return { id: 'creator_overnight:' + l.idea.id, kind: 'creator_overnight', priority: 2, title: `Gece bir video taslağı hazırladım: "${l.idea.title}"`,
    detail: `Kaynak: ${src} ("${String(l.signal.text).slice(0, 90)}"). Senaryo Studio'da; render ve yayın sizin onayınızla.`, action: { type: 'open', href: '/studio', label: 'Studio\'da önizle' } };
}
function markSeen() { const s = state(); if (s.last) { s.last.seen = true; put(s); } return { ok: true }; }

const TOOL = {
  name: 'creator_overnight', risk: 'internal',
  description: 'Uyurken bolum: gece bir kez izleyici sinyalinden (YouTube yorumu bagliysa, degilse trend) tek video fikri + senaryo taslagi hazirlar; render/yayin yapmaz. status: durum ve son hazirlanan; on/off: ac/kapat; run: simdi hazirla (bir dil modeli cagrisi); comments: yorumlarda yanitsiz satin alma sorulari (link/fiyat/nereden) + yanit taslaklari (gondermez).',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['status', 'on', 'off', 'run', 'comments'] } } },
  run: async (a = {}, ctx = {}) => {
    const act = a.action || 'status'; const s = state();
    if (act === 'on' || act === 'off') { s.enabled = act === 'on'; put(s); return { ok: true, enabled: s.enabled }; }
    if (act === 'comments') return comments(ctx);
    if (act === 'run') return run({ services: ctx.services || {}, ctx, force: true });
    return { version: VERSION, enabled: s.enabled !== false, window: `${WINDOW.from}:00-${WINDOW.to}:00`, last: s.last };
  },
};

module.exports = { VERSION, WINDOW, due, run, card, markSeen, intentOf, buyIntents, comments, TOOL };
