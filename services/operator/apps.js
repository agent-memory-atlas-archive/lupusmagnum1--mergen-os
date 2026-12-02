// Mergen OS - kurulu uygulama dizini ve acma (apps/1). Kullanici karari 2026-10-16 (docs/TAM-YETKI-PLANI.md, K0):
// Mergen bilgisayarda kurulu her uygulamayi gorur ve adiyla acar; sabit 11'li liste kisayol olarak kalir.
// Dizin sidecars/app_index.py'den gelir (Windows "Uygulamalar" klasoru: Baslat menusu + Store/MSIX). Acma yalniz dizindeki
// kimlikle olur (model kimlik ya da yol veremez): explorer.exe shell:AppsFolder\<kimlik>. Kabuk yok, komut metni disaridan gelmez.
// Kaldirici/kurucu ogeler ve betik/adres kimlikleri acilmaz (kurma/kaldirma K3, ayri onayli yol).
'use strict';
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'sidecars', 'app_index.py');
const TTL_MS = 6 * 3600 * 1000;
const NOT_OPENABLE_NAME = /uninstall|kald[iı]r|remove|setup|installer|install|repair|onar/i;
const fail = (code, message, extra) => Object.assign(new Error(message || code), { code }, extra || {});
const fold = s => String(s == null ? '' : s).toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();

function python() { let sk = null; try { sk = require('../core/paths').SK; } catch (e) {} for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) { const p = path.join(d, 'wake', '.venv', 'Scripts', 'python.exe'); if (fs.existsSync(p)) return p; } return null; }

// Acilabilir kimlik: Store kimligi (AUMID) ya da mutlak .exe yolu. Adres, belge, betik kimlikleri acilmaz.
function openable(app) {
  if (!app || !app.id || !app.name || NOT_OPENABLE_NAME.test(app.name)) return false;
  const id = String(app.id);
  if (/:\/\//.test(id) || /[\r\n"<>|]/.test(id)) return false;
  if (/^[a-z]:\\/i.test(id)) return /\.exe$/i.test(id);
  if (/^\{[0-9A-F-]{36}\}\\[^\\/]+\.exe$/i.test(id)) return true;   // Windows bilinen klasoru (System32 vb.) altindaki program
  return !/[\\/]/.test(id);   // AUMID ya da kayitli kisa kimlik (Chrome, Microsoft.VisualStudioCode, Claude_xxx!Claude)
}

let cache = null;   // { at, apps }
function load({ exec = execFile, py = python(), timeout = 15000, script = SCRIPT } = {}) {
  return new Promise((resolve, reject) => {
    if (!py || !fs.existsSync(script)) return reject(fail('APPS_INDEX_UNAVAILABLE', 'Uygulama dizini icin Python ortami bulunamadi.'));
    exec(py, ['-I', '-u', script], { env: require('../core/safety').childEnv({ extra: { PYTHONIOENCODING: 'utf-8' } }), windowsHide: true, timeout, maxBuffer: 4 << 20 }, (err, stdout) => {
      let j = null; try { j = JSON.parse(String(stdout || '')); } catch (e) {}
      if (!j || !j.ok || !Array.isArray(j.apps)) return reject(fail('APPS_INDEX_FAILED', 'Uygulama dizini okunamadi' + (j && j.error ? ': ' + j.error : err ? ': ' + err.message : '')));
      resolve(j.apps.filter(a => a && typeof a.name === 'string' && typeof a.id === 'string').map(a => ({ name: a.name.slice(0, 120), id: a.id.slice(0, 400) })));
    });
  });
}
async function index({ refresh = false, now = Date.now(), loader = load } = {}) {
  if (!refresh && cache && now - cache.at < TTL_MS) return cache.apps;
  const apps = await loader(); cache = { at: now, apps }; return apps;
}
function reset() { cache = null; }

// Saf: ada gore aday siralama. 100 tam ad, 80 ad basi, 60 sozcuk basi, 40 icerir.
function match(query, apps) {
  const q = fold(query); if (!q) return [];
  const out = [];
  for (const a of apps) { if (!openable(a)) continue; const n = fold(a.name); let s = 0;
    if (n === q) s = 100; else if (n.startsWith(q + ' ') || n.startsWith(q)) s = 80; else if ((' ' + n).includes(' ' + q)) s = 60; else if (n.includes(q)) s = 40;
    if (s) out.push({ ...a, score: s }); }
  return out.sort((x, y) => y.score - x.score || x.name.length - y.name.length || x.name.localeCompare(y.name));
}
// Tek kazanan: en yuksek puanli tek aday ya da tam adla eslesen tek aday. Aksi halde belirsiz.
function pick(cands) {
  if (!cands.length) return { none: true };
  const top = cands.filter(c => c.score === cands[0].score);
  if (top.length === 1) return { app: top[0] };
  const exact = top.filter(c => c.score === 100); if (exact.length === 1) return { app: exact[0] };
  return { ambiguous: top.slice(0, 6).map(c => c.name) };
}

// Turkce hal eki ("Claude'u", "Docker'i", "Spotify'da"): eslesme yoksa sondaki kisa ek atilip bir kez daha denenir.
function pickWithSuffix(q, apps) {
  let r = pick(match(q, apps)); if (!r.none) return r;
  const t = fold(q).split(' '); if (t.length > 1 && t[t.length - 1].length <= 3) r = pick(match(t.slice(0, -1).join(' '), apps));
  return r;
}

function launch(app, { exec = execFile } = {}) {
  if (!openable(app)) throw fail('APP_NOT_OPENABLE', 'Bu oge uygulama olarak acilmaz: ' + app.name);
  exec('explorer.exe', ['shell:AppsFolder\\' + app.id], { env: require('../core/safety').childEnv(), windowsHide: true }, () => {});   // explorer basarili acilista da 1 donebilir
  return { opened: app.name, via: 'index' };
}

// Ust duzey: once dizin, bulunamazsa dizini tazeleyip bir kez daha. Belirsizse aday listesi doner (acmaz).
async function openByName(name, { exec = execFile, loader = load, now } = {}) {
  const q = String(name == null ? '' : name).replace(/\s+/g, ' ').trim().slice(0, 60);
  if (q.length < 2) throw fail('APP_NAME', 'Uygulama adi gerekli.');
  let apps = await index({ loader, now }); let r = pickWithSuffix(q, apps);
  if (r.none) { apps = await index({ refresh: true, loader, now }); r = pickWithSuffix(q, apps); }
  if (r.ambiguous) return { opened: null, ambiguous: true, candidates: r.ambiguous, note: 'Birden cok uygulama eslesti; kullaniciya hangisi oldugunu sor ve tam adla yeniden ac.' };
  if (r.none) {
    const blocked = apps.find(a => fold(a.name).includes(fold(q)) && NOT_OPENABLE_NAME.test(a.name));
    if (blocked) throw fail('APP_NEEDS_APPROVAL', 'Kurma/kaldirma ogeleri bu yoldan acilmaz (ayri onayli yol).');
    throw fail('APP_NOT_FOUND', `"${q}" adli kurulu uygulama bulunamadi.`, { suggestions: match(q.slice(0, 3), apps).slice(0, 5).map(a => a.name) });
  }
  return launch(r.app, { exec });
}
const listNames = apps => apps.filter(openable).map(a => a.name);
async function list({ query = '', limit, loader = load, now } = {}) {
  const apps = await index({ loader, now }); const all = query ? match(query, apps).map(a => a.name) : listNames(apps);
  const lim = typeof limit === 'number' && limit > 0 ? limit : 500;
  return { total: listNames(apps).length, shown: all.slice(0, lim), more: Math.max(0, all.length - lim) };
}

module.exports = { VERSION: 'apps/1', SCRIPT, TTL_MS, NOT_OPENABLE_NAME, fold, openable, load, index, reset, match, pick, pickWithSuffix, launch, openByName, list };
