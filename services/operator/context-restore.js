'use strict';
// Mergen OS - Baglam isinlama (context-restore/1). Kullanici karari 2026-10-23 (3. oneri listesi A).
// Uzun aradan donuste "Nerede kalmistin" ozeti ve tek tikla geri kurma. Yeni toplama YOK: kaynak, Context Time Machine'in zaten tuttugu
// ayak izi halkasi (ops.recordFootprint; ozel/parola pencereleri oraya hic yazilmaz, basliklar gizli deger taramasindan gecer).
// Geri kurma yalniz K0 adimlardir: acik pencereyi one getirme (screen.focus) ya da kapandiysa uygulamayi acma (daily-tools appOpenAny).
// Tarayici sekmesi ve dosya yeniden ACILMAZ (ayak izinde adres/tam yol yok; uydurulmaz): adlari kullaniciya soylenir.
// Kendi basina calismaz: centik balonu yalniz oneri gosterir, kullanici tiklarsa istek `time_machine action=restore` olarak gider.
// Gerekce (yeni dosya): ops.js'i buyutmeden ayak izinden oturum cikarma + geri kurma; araci yeni ad almaz (time_machine'e action eklenir).
const VERSION = 'context-restore/1';
const LIMITS = Object.freeze({ gapMin: 30, spanMin: 180, windows: 4, title: 90, park: 8, parkMaxH: 20 });
const path = require('path');
const Store = require('./tracker-store');
const PARK = () => path.join(require('../core/db').DATA_DIR, 'desk-park.json');
const SECRET = /password|şifre|sifre|parola|bank|login|sign in|2fa|otp|incognito|inprivate|gizli sekme|1password|bitwarden|keepass/i;
const redact = s => { try { return require('../core/secret-scanner').redact(String(s || '')); } catch (e) { return ''; } };
const SKIP_APP = /^(LockApp|ScreenSaver|ShellExperienceHost|StartMenuExperienceHost|SearchHost|SearchApp|ApplicationFrameHost|pythonw?|Mergen|companion)$/i;
const BROWSER = /^(chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i;
const ms = s => Date.parse(String(s || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(s || '')) ? '' : 'Z'));
// ops.js'in tuttugu halka (ops_state 'context:footprints'); okuma yalniz.
const storedRing = () => { const r = require('../core/db').db.prepare("SELECT v FROM ops_state WHERE k='context:footprints'").get(); const v = r ? JSON.parse(r.v) : []; return Array.isArray(v) ? v : []; };
const short = (s, n = LIMITS.title) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// Ayak izlerinden `before` anindan onceki son calisma oturumu: aralar gapMin'i asinca oturum biter. Saf (ring disaridan verilebilir).
function lastSession({ before = new Date(), ring = null, ops = null } = {}) {
  const list = Array.isArray(ring) ? ring : (() => { try { return typeof ops === 'function' ? ops() : storedRing(); } catch (e) { return []; } })();
  const cut = before instanceof Date ? before.getTime() : ms(before);
  const items = list.map(fp => ({ fp, start: ms(fp.ts), end: ms(fp.lastTs || fp.ts) }))
    .filter(x => Number.isFinite(x.start) && x.start <= cut && x.fp && x.fp.app && x.fp.title && x.fp.title !== '[gizli]' && !SKIP_APP.test(String(x.fp.app)))
    .sort((a, b) => b.end - a.end);
  if (!items.length) return null;
  const sess = [items[0]]; let edge = items[0].start; const floor = items[0].end - LIMITS.spanMin * 60e3;
  for (const x of items.slice(1)) { if (edge - x.end > LIMITS.gapMin * 60e3 || x.start < floor) break; sess.push(x); edge = Math.min(edge, x.start); }
  const seen = new Map();
  for (const x of sess) { const k = x.fp.app + '|' + x.fp.title; const w = seen.get(k) || { app: x.fp.app, title: x.fp.title, file: x.fp.file || null, project: x.fp.project || null, dwell: 0, last: 0 }; w.dwell += x.fp.dwellCount || 1; w.last = Math.max(w.last, x.end); seen.set(k, w); }
  const windows = [...seen.values()].sort((a, b) => b.dwell - a.dwell || b.last - a.last).slice(0, LIMITS.windows);
  return { from: new Date(edge).toISOString(), to: new Date(items[0].end).toISOString(), windows };
}

// Centik balonu metni + tiklaninca gidecek istek. Bos oturumda null.
function offer(opts = {}) {
  const p = parked(opts); const s = p || lastSession(opts); if (!s || !s.windows.length) return null;
  const what = (p ? 'park ettiğin masa: ' : '') + s.windows.slice(0, 2).map(w => short(`${w.app} — ${w.file || w.project || w.title}`, 70)).join(', ');
  return { what, windows: s.windows.length, prompt: 'Kaldığım yeri geri kur (time_machine action=restore).' };
}

// Geri kurma: acik pencereyi one getir, yoksa uygulamayi ac. Her pencere tek basina denenir; biri basarisizsa digerleri surer.
async function restore({ before = new Date(), ring = null, deps = {} } = {}) {
  const p = parked({ before }); const s = p || lastSession({ before, ring, ops: deps.ring }); if (!s || !s.windows.length) return { restored: 0, note: 'Son çalışma oturumuna ait ayak izi yok (etkinlik örnekleme kapalı olabilir).' };
  const screen = deps.screen || require('./screen'); const daily = deps.daily || require('./daily-tools'); const out = [];
  for (const w of s.windows) {
    let r = { app: w.app, title: short(w.title) };
    try { const f = await screen.focus(w.title); if (f && f.focused) { out.push({ ...r, done: 'focused' }); continue; } } catch (e) { if (e && e.code === 'TEST_MODE') throw e; }
    if (BROWSER.test(w.app)) { out.push({ ...r, done: 'not_reopened', note: 'Tarayıcı sekmesi kapanmış; adres kayıtlı olmadığı için açılmadı.' }); continue; }
    try { const o = await daily.appOpenAny(w.app); out.push({ ...r, done: o ? 'opened' : 'not_found', ...(w.file ? { note: `Dosya (${w.file}) ayrıca açılmadı; yolu kayıtlı değil.` } : {}) }); }
    catch (e) { if (e && e.code === 'TEST_MODE') throw e; out.push({ ...r, done: 'failed', error: String(e && (e.code || e.message) || e).slice(0, 80) }); }
  }
  if (p) Store.writeJson(PARK(), { ...Store.readJson(PARK()), restoredAt: new Date().toISOString() });   // park bir kez geri kurulur
  return { restored: out.filter(x => x.done === 'focused' || x.done === 'opened').length, from: s.from, to: s.to, parked: !!p, windows: out };
}

// Masayi topla (4. liste 1, 2026-10-23): gun sonunda acik pencereler (uygulama + baslik) "yarin icin" kaydedilir; hicbir pencere
// KAPATILMAZ. Ertesi donuste offer/restore once taze parki (20 saat icinde, henuz geri kurulmamis) kullanir. Ozel pencere kaydedilmez.
async function park({ now = new Date(), deps = {} } = {}) {
  const wins = await (deps.screen || require('./screen')).windows(deps);
  const keep = []; const seen = new Set();
  for (const w of wins || []) {
    const app = String(w.process || '').replace(/\.exe$/i, ''), title = String(w.title || '').trim();
    if (!app || !title || w.private || SKIP_APP.test(app) || SECRET.test(app + ' ' + title) || seen.has(app + '|' + title)) continue;
    seen.add(app + '|' + title); keep.push({ app, title: redact(title).slice(0, 220) });
  }
  const list = keep.slice(0, LIMITS.park); Store.writeJson(PARK(), { at: now.toISOString(), windows: list });
  return { parked: list.length, windows: list.map(w => short(`${w.app} — ${w.title}`, 80)), note: list.length ? 'Pencereler kapatılmadı; yarın "kaldığım yeri geri kur" ile öne gelir ya da açılır.' : 'Kaydedilecek açık pencere yok.' };
}
function parked({ before = new Date() } = {}) {
  const r = Store.readJson(PARK()); const t = r && Date.parse(r.at); const b = before instanceof Date ? before.getTime() : Date.parse(before);
  if (!r || !Array.isArray(r.windows) || !r.windows.length || r.restoredAt || !Number.isFinite(t) || t > b + 60e3 || b - t > LIMITS.parkMaxH * 3600e3) return null;
  return { from: r.at, to: r.at, windows: r.windows.map(w => ({ app: w.app, title: w.title, file: null, project: null })) };
}

module.exports = { VERSION, LIMITS, lastSession, offer, restore, park, parked };
