'use strict';
// Mergen OS - Fiyat alarmi (price-watch/1). Vizyon genisletme #5 (kullanici onayi 2026-11; docs/VIZYON-GENISLETME-2026-11.md).
// "Su urun X'in altina inerse haber ver": urun adresi + hedef fiyat kaydedilir; MEVCUT zamanlayici (core/scheduler.js) gunde bir
// tek bir "[PRICE_WATCH]" satiriyla bu modulu cagirir (ikinci zamanlayici yok, sohbet modeli cagrilmaz). Sessiz saatlerde zamanlayici
// isi zaten atlar; burada da denetlenir. Kill switch zamanlayicida.
// Guvenlik: sayfa yalniz OKUNUR (GET); satin alma, form, giris, sepet YOK. Sayfa dis icerik: injection kalkanindan gecer (karantina
// karari gelirse fiyat yazilmaz); fiyat yalniz yapisal isaretlemeden (JSON-LD offers.price, itemprop/og fiyat meta) sayi olarak alinir,
// sayfa metni bildirime ya da modele GITMEZ. Bildirim metni kullanicinin etiketi + sayilar + adresin alan adindan kurulur.
// Kayit: ops_state 'priceWatches' (yeni tablo yok). Dis istek sayaci: egress-log 'page_fetch' (yalniz alan adi sayaci).
// Gerekce (yeni dosya): kayit, ayiklama ve gunluk tur tek yerde; scheduler.js'e yalniz tek satirlik kanca eklenir.
const VERSION = 'price-watch/1';
const KEY = 'priceWatches';
const PREFIX = '[PRICE_WATCH]';
const TOOL_NAME = 'price_watch';
const LIMITS = Object.freeze({ max: 20, dailyAt: '10:17', bytes: 2e6, timeoutMs: 20000 });
try { require('../core/guard').markUntrusted(TOOL_NAME); } catch (e) {}

let store = null;
function dbStore() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)) };
}
const S = () => store || (store = dbStore());
function useStore(s) { store = s; }
const read = () => { const v = S().get(); return v && Array.isArray(v.items) ? v : { items: [], nextId: 1 }; };

function isPrivateHost(host) {
  const h = String(host || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost')) return true;
  if (require('net').isIP(h)) return /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1|fc|fd|fe80)/.test(h);
  return false;
}
function checkUrl(u) {
  let x; try { x = new URL(String(u || '').trim()); } catch (e) { throw new Error('PRICE_URL_INVALID: gecerli bir urun adresi verin (https://...).'); }
  if (!/^https?:$/.test(x.protocol) || isPrivateHost(x.hostname) || x.username || x.password) throw new Error('PRICE_URL_INVALID: yalniz herkese acik http(s) adresi izlenir.');
  return x;
}
const num = v => require('./fx').amountOf(v);

// ---- Saf: sayfadan fiyat (yalniz yapisal isaretleme). Dondurur { price, currency, via } ya da null.
function extractPrice(html) {
  const h = String(html || '').slice(0, LIMITS.bytes);
  const ok = (p, cur, via) => { const n = num(String(p).trim()); return n != null && n > 0 && n < 1e9 ? { price: n, currency: /^[A-Z]{3}$/.test(String(cur || '')) ? String(cur) : null, via } : null; };
  // 1) JSON-LD (schema.org Product/Offer)
  for (const m of h.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const t = m[1]; const p = t.match(/"(?:lowPrice|price)"\s*:\s*"?([\d][\d.,]*)"?/); if (!p) continue;
    const c = t.match(/"priceCurrency"\s*:\s*"([A-Z]{3})"/); const r = ok(p[1], c && c[1], 'json-ld'); if (r) return r;
  }
  // 2) meta etiketleri (itemprop, Open Graph / product)
  const meta = name => { const a = h.match(new RegExp('<meta[^>]*(?:itemprop|property|name)=["\']' + name + '["\'][^>]*content=["\']([^"\']+)["\']', 'i')) || h.match(new RegExp('<meta[^>]*content=["\']([^"\']+)["\'][^>]*(?:itemprop|property|name)=["\']' + name + '["\']', 'i')); return a ? a[1] : null; };
  const cur = meta('product:price:currency') || meta('og:price:currency') || meta('priceCurrency');
  for (const n of ['product:price:amount', 'og:price:amount', 'price']) { const v = meta(n); if (v) { const r = ok(v, cur, 'meta'); if (r) return r; } }
  // 3) itemprop="price" content="..." (meta olmayan oge)
  const ip = h.match(/itemprop=["']price["'][^>]*content=["']([\d][\d.,]*)["']/i) || h.match(/content=["']([\d][\d.,]*)["'][^>]*itemprop=["']price["']/i);
  if (ip) return ok(ip[1], cur, 'itemprop');
  return null;
}

// ---- Zamanlayici satiri (tek satir; gunde bir)
const isPriceSchedule = s => typeof (s && s.prompt) === 'string' && s.prompt.startsWith(PREFIX);
function ensureSchedule() {
  const { db } = require('../core/db'); const row = db.prepare('SELECT id, enabled FROM schedules WHERE prompt LIKE ?').get(PREFIX + '%');
  if (row) { if (!row.enabled) db.prepare('UPDATE schedules SET enabled=1 WHERE id=?').run(row.id); return row.id; }
  const { computeNextRun } = require('../core/schedule-utils');
  return db.prepare('INSERT INTO schedules(name,prompt,daily_at,every_minutes,next_run) VALUES (?,?,?,?,?)').run('Fiyat alarmı', PREFIX + ' Daily price check of watched product pages (read-only; runs without the chat model).', LIMITS.dailyAt, null, computeNextRun({ daily_at: LIMITS.dailyAt })).lastInsertRowid;
}

// ---- Kayit
function list() { return read().items.map(w => ({ ...w })); }
function add({ url, target, label, currency } = {}) {
  const u = checkUrl(url); const t = num(target); if (t == null || !(t > 0) || t >= 1e9) throw new Error('PRICE_TARGET_INVALID: hedef fiyat pozitif bir sayi olmali.');
  const st = read(); if (st.items.length >= LIMITS.max) throw new Error('PRICE_WATCH_FULL: en cok ' + LIMITS.max + ' urun izlenir; once birini kaldirin.');
  const dup = st.items.find(w => w.url === u.href); if (dup) { dup.target = t; dup.notified = false; S().put(st); return { updated: true, watch: { ...dup } }; }
  const w = { id: st.nextId++, url: u.href, host: u.hostname, label: String(label || u.hostname).replace(/[\r\n<>]/g, ' ').slice(0, 80).trim() || u.hostname, target: t,
    currency: /^[A-Z]{3}$/.test(String(currency || '').toUpperCase()) ? String(currency).toUpperCase() : null, createdAt: new Date().toISOString(), lastPrice: null, lastCheck: null, lastError: null, notified: false };
  st.items.push(w); S().put(st); let scheduleId = null; try { scheduleId = ensureSchedule(); } catch (e) {}
  try { require('../core/db').audit('user', 'price_watch:add', `#${w.id} ${w.host} <= ${t}`); } catch (e) {}
  return { added: true, watch: { ...w }, scheduleId };
}
function remove(id) {
  const st = read(); const i = st.items.findIndex(w => w.id === Number(id)); if (i < 0) throw new Error('PRICE_WATCH_NOT_FOUND: #' + id + ' yok.');
  const [w] = st.items.splice(i, 1); S().put(st);
  if (!st.items.length) { try { require('../core/db').db.prepare('UPDATE schedules SET enabled=0 WHERE prompt LIKE ?').run(PREFIX + '%'); } catch (e) {} }   // bos liste: gunluk tur durur (silinmez)
  return { removed: true, id: w.id, label: w.label };
}

// ---- Tek urun okuma
async function fetchPrice(w) {
  const u = checkUrl(w.url);
  try { require('../core/egress-log').record('web', u.hostname, 'page_fetch', u.href.length); } catch (e) {}
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 MergenOS', Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(LIMITS.timeoutMs) });
  if (!r || !r.ok) throw new Error('PRICE_FETCH_FAILED: sayfa ' + (r ? r.status : '') + ' dondu.');
  const html = String(await r.text()).slice(0, LIMITS.bytes);
  // Injection kalkani: sayfa dis icerik. Karantina karari -> fiyat yazilmaz (fail-closed). Metin modele/bildirime gitmez.
  const G = require('../core/guard'); const wr = G.wrapUntrusted(TOOL_NAME, html);
  if (wr && wr.verdict === 'quarantine') throw new Error('PRICE_PAGE_QUARANTINED: sayfada talimat benzeri icerik bulundu; fiyat okunmadi.');
  const p = extractPrice(html); if (!p) throw new Error('PRICE_NOT_FOUND: sayfada makine okunur fiyat yok (JSON-LD/meta).');
  return p;
}
const fmt = (n, c) => Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + (c ? ' ' + c : '');
const alertText = (w, p) => `Fiyat alarmı: "${w.label}" ${fmt(p.price, p.currency || w.currency)} oldu (hedefiniz ${fmt(w.target, w.currency || p.currency)}). Sayfa: ${w.url} — Mergen satın almaz; karar sizin.`;

// Gunluk tur: her urun bir kez okunur; esik ASAGI dogru gecilince bir kez haber verilir (fiyat yeniden ustune cikarsa alarm yeniden kurulur).
async function checkAll({ now = new Date(), notify = null, ids = null } = {}) {
  let quiet = false; try { quiet = require('./quiet-hours').isQuiet(now); } catch (e) { quiet = false; }
  if (quiet && !ids) return { ok: true, skipped: 'QUIET', checked: 0 };
  try { if (require('../core/guard').killed()) return { ok: false, skipped: 'KILLED', checked: 0 }; } catch (e) {}
  const st = read(); const out = { ok: true, checked: 0, alerts: [], errors: [] };
  for (const w of st.items) {
    if (ids && !ids.includes(w.id)) continue;
    out.checked++; w.lastCheck = now.toISOString();
    try {
      const p = await fetchPrice(w); w.lastPrice = p.price; w.lastError = null; if (!w.currency && p.currency) w.currency = p.currency;
      if (p.price <= w.target) { if (!w.notified) { w.notified = true; const t = alertText(w, p); out.alerts.push({ id: w.id, price: p.price, text: t }); if (notify && !quiet) { try { await notify(t); } catch (e) {} } } }
      else w.notified = false;
    } catch (e) { w.lastError = String(e.message).slice(0, 160); out.errors.push({ id: w.id, error: w.lastError }); }
  }
  S().put(st);
  try { require('../core/db').audit('scheduler', 'price_watch:check', `${out.checked} urun, ${out.alerts.length} alarm, ${out.errors.length} hata`, true); } catch (e) {}
  return out;
}

const TOOLS = [{
  name: TOOL_NAME, risk: 'internal',
  description: 'Price alert for a product page: "tell me if this drops below X". action=add (url, target, optional label/currency) saves it and checks once a day with the existing scheduler (read-only page fetch; never buys, never fills forms or logs in; respects quiet hours); action=list shows watches with last price; action=remove (id); action=check (optional id) reads now. Price comes only from machine-readable markup (JSON-LD/meta); if missing it says so.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['add', 'list', 'remove', 'check'] }, url: { type: 'string' }, target: { type: 'number' }, label: { type: 'string' }, currency: { type: 'string' }, id: { type: 'integer' } }, required: ['action'] },
  run: async (a = {}) => {
    const act = (a && a.action) || 'list';
    if (act === 'add') { const r = add(a); const c = await checkAll({ ids: [r.watch.id] }).catch(e => ({ errors: [{ error: e.message }] })); const w = list().find(x => x.id === r.watch.id) || r.watch;
      return { ...r, watch: w, firstCheck: w.lastPrice != null ? { price: w.lastPrice, belowTarget: w.lastPrice <= w.target } : { error: w.lastError || (c.errors && c.errors[0] && c.errors[0].error) || null }, note: 'Günde bir kez okunur; hedefin altına inince bildirim gelir. Satın alma yapılmaz.' }; }
    if (act === 'remove') return remove(a.id);
    if (act === 'check') return checkAll({ ids: a.id ? [Number(a.id)] : list().map(w => w.id) });
    return { watches: list(), note: list().length ? '' : 'İzlenen ürün yok.' };
  },
}];

module.exports = { VERSION, KEY, PREFIX, LIMITS, extractPrice, isPriceSchedule, ensureSchedule, list, add, remove, checkAll, fetchPrice, useStore, checkUrl, TOOLS };
