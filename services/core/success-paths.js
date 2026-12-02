'use strict';
// Mergen OS - Basari Hafizasi (success-paths/1). Kullanici karari 2026-10-23 ("istedigin siralama ile hepsini kur"): Harness² fikrinin
// uyarlamasi. experience-bank yalniz arac HATASINDAN ders cikarir ve kullanici bunu gormez; bu modul kullanicinin ONAYLAYIP basariyla
// biten cok adimli isini (plan_run) bir "yol" olarak saklar:
//   - Ayni is yeniden istenince (ayni anlamli sozcukler) model planlamaz: kayitli plan tek onay kartina duser (maliyet 0, bekleme yok).
//   - Benzer iste yol modele yalniz ipucu olarak gider (argumanlari yeni istege gore uyarlar).
//   - Kullanici yeniden sunulan yolu reddederse yol bir daha dogrudan sunulmaz (yalniz ipucu); yeni basarili calisma yolu gunceller.
// Guvenlik: dis icerik okunduktan sonra kurulan plan ("[dis icerik sonrasi]") ve gizli deger / hassas gorunen istek yol olarak YAZILMAZ;
// yeniden sunulan plan yine plan_run onayindan gecer ve calismada her adim yeniden denetlenir (plan-approval.js). Hicbir sey onaysiz calismaz.
// Gerekce (yeni dosya): agent ve plan-approval cekirdegini buyutmeden; veri data/success-paths.json (tracker-store), yeni tablo yok.
const path = require('path');
const { DATA_DIR } = require('./db');
const Store = require('../operator/tracker-store');

const VERSION = 'success-paths/1';
const FILE = () => path.join(DATA_DIR, 'success-paths.json');
const LIMITS = Object.freeze({ items: 200, hintMin: 0.5, requestMax: 300, minTokens: 2, weekDays: 7 });
const DAY = 86400000;
const STOP = new Set(('ve ile bir bu su sunu bunu da de mi mu icin sonra once bana beni benim lutfen simdi hemen sey seyi gibi ki ya ama hem ' +
  'the a an to and or of for please me my now then it this that').split(' '));

const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]);
function tokens(text) {
  return [...new Set(fold(text).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w)))].sort();
}
function similarity(a, b) {
  if (!a.length || !b.length) return 0;
  const B = new Set(b); const inter = a.filter(x => B.has(x)).length;
  return inter / (a.length + b.length - inter);
}

const load = () => { const r = Store.readJson(FILE()); return Array.isArray(r) ? r : []; };
const save = list => Store.writeJson(FILE(), list.slice(-LIMITS.items));

function unsafe(request, steps) {
  try { if (require('./model-policy').looksSensitive(request)) return true; } catch (e) {}
  try { if (require('./secret-scanner').scanText(JSON.stringify(steps || [])).length) return true; } catch (e) {}
  return false;
}

// Onaylanip TEMIZ biten plan_run: yol kaydi. Donus: kayit ya da null (yazilmadiysa nedeniyle birlikte)
function record({ request, title, steps, reason, result } = {}, { now = Date.now() } = {}) {
  const req = String(request || '').slice(0, LIMITS.requestMax);
  const st = (Array.isArray(steps) ? steps : []).filter(s => s && s.tool).map(s => ({ tool: String(s.tool), args: s.args && typeof s.args === 'object' ? s.args : {}, why: String(s.why || '').slice(0, 160) }));
  if (!req || !st.length) return { skipped: 'NO_REQUEST_OR_STEPS' };
  if (/\[dis icerik sonrasi\]/.test(String(reason || ''))) return { skipped: 'TAINTED' };
  if (/BASARISIZ|AYRI ONAY BEKLIYOR|DURDU|ENGELLENDI/.test(String(result || ''))) return { skipped: 'NOT_CLEAN' };
  if (unsafe(req, st)) return { skipped: 'SENSITIVE' };
  const tk = tokens(req); if (tk.length < LIMITS.minTokens) return { skipped: 'TOO_SHORT' };
  const list = load(); const sig = tk.join(' ');
  let p = list.find(x => x.sig === sig);
  if (p) Object.assign(p, { steps: st, title: String(title || p.title).slice(0, 120), successes: (p.successes || 0) + 1, lastAt: new Date(now).toISOString(), blocked: false });
  else { p = { id: Store.newId('path'), sig, request: req, title: String(title || 'Plan').slice(0, 120), steps: st, successes: 1, reused: 0, blocked: false, createdAt: new Date(now).toISOString(), lastAt: new Date(now).toISOString() }; list.push(p); }
  save(list);
  try { require('./db').audit('mergen', 'success_path:record', `${p.id} ${p.steps.length} adim: ${p.title}`); } catch (e) {}
  return p;
}

// En yakin yol: { path, score, exact } ya da null. exact: ayni anlamli sozcukler + engelli degil
function match(text) {
  const tk = tokens(text); if (tk.length < LIMITS.minTokens) return null;
  let best = null;
  for (const p of load()) { const s = similarity(tk, p.sig.split(' ')); if (!best || s > best.score) best = { path: p, score: s }; }
  if (!best || best.score < LIMITS.hintMin) return null;
  return { ...best, exact: best.score === 1 && !best.path.blocked };
}

// Yeniden sunum: plan_run argumanlari (fromPath ile; kullanici reddederse yol engellenir)
function replayArgs(p, request) {
  return { title: p.title, steps: p.steps.map(s => ({ tool: s.tool, args: s.args, why: s.why })), fromPath: p.id, request: String(request || '').slice(0, LIMITS.requestMax) };
}
function markReused(id) { const list = load(); const p = list.find(x => x.id === id); if (p) { p.reused = (p.reused || 0) + 1; save(list); } }
function onReject(args = {}) {
  if (!args || !args.fromPath) return false;
  const list = load(); const p = list.find(x => x.id === args.fromPath); if (!p) return false;
  p.blocked = true; save(list);
  try { require('./db').audit('user', 'success_path:blocked', p.id); } catch (e) {}
  return true;
}

// Modele ipucu (yalniz benzer, birebir olmayan iste): kisa, arac adlariyla
function hint(text) {
  const m = match(text); if (!m || m.exact) return '';
  const steps = m.path.steps.map((s, i) => `${i + 1}) ${s.tool} ${JSON.stringify(s.args).slice(0, 90)}`).join('; ');
  return `\n(Basari hafizasi: benzer bir is daha once onaylanip basariyla su planla yapildi: "${m.path.title}" - ${steps}. Uygunsa ayni araclarla plan_run kur, argumanlari bu istege gore uyarla.)`;
}

function list() { return load().map(p => ({ id: p.id, title: p.title, request: p.request, steps: p.steps.length, tools: p.steps.map(s => s.tool), successes: p.successes, reused: p.reused || 0, blocked: !!p.blocked, createdAt: p.createdAt, lastAt: p.lastAt })); }
function forget(id) { const l = load(); const n = l.filter(p => p.id !== id); if (n.length === l.length) return { ok: false, error: 'PATH_NOT_FOUND' }; save(n); return { ok: true, removed: id }; }
function learnedThisWeek({ now = Date.now() } = {}) { return list().filter(p => now - Date.parse(p.createdAt) <= LIMITS.weekDays * DAY); }

const TOOL = {
  name: 'success_paths', risk: 'internal',
  description: 'Basari hafizasi: kullanicinin onaylayip basariyla biten cok adimli islerinin kayitli yollari. list: ogrenilen yollar (kac kez basarili, kac kez yeniden kullanildi); forget: id ile bir yolu unut. Ayni is yeniden istenince Mergen modeli cagirmadan ayni plani tek onaya sunar.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['list', 'forget'] }, id: { type: 'string' } } },
  run: (a = {}) => (a.action === 'forget' ? forget(String(a.id || '')) : { version: VERSION, paths: list() }),
};

module.exports = { VERSION, LIMITS, tokens, similarity, record, match, replayArgs, markReused, onReject, hint, list, forget, learnedThisWeek, TOOL };
