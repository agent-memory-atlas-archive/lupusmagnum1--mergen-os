// Mergen OS - Rehberli eslik (guides/1; docs/REHBERLI-ESLIK-PLANI.md G0+G1, kullanici karari 2026-10-24).
// Hazir bir rehberi (marketplace/guides/<ad>.json; kod degil, veri) adim adim yurutur: her adimda ne yapilacagini soyler,
// gereken sayfayi varsayilan tarayicida acar ve kullanicinin "tamam / geri / tekrar / rehberi durdur" demesini bekler.
// - Yalniz kullanici baslatir (yerel HUD). Arka planda kendiliginden baslamaz; zamanlayici, ajan araci, MCP, Telegram baslatamaz.
// - Hicbir dugmeye basmaz, hicbir alana yazmaz; hesap olustur / kaydet / gonder ve parola, kod, belirtec adimlari kullanicidadir (userOnly).
// - Acilan adres yalniz rehber dosyasindan gelir (https); ekrandan ya da sohbetten gelen adrese gidilmez. Kill switch acmayi durdurur.
// - Adimin bittigi yalniz yerel sinyalle anlasilir (G0: baglanti durumu, connections-overview; G4: kasadaki ayar ADININ varligi,
//   deger okunmaz). Ekran okunmaz (G2'de, yerel). "go" yalniz Mergen'in kendi HUD sayfasina ayni sekmede gecer; "copy" gizli
//   olmayan sabit metindir (adres, model adi) ve yalniz kullanici "Kopyala"ya basinca panoya gider.
// - Ses (kullanici karari 2026-10-24): her adim otomatik okunur; panelden kapatilabilir. Sesli komutla ilerlenince yaniti uyandirma
//   sesi okur (cift ses olmasin diye olay "none" der); HUD ya da centikten ilerlenince centik okur, centik kapaliysa HUD.
// - Durum yalniz bellekte tutulur (DB yok); Mergen yeniden baslayinca rehber kapanir.
'use strict';
const fs = require('fs');
const path = require('path');

const VERSION = 'guides/1';
const DIR = path.join(__dirname, '..', '..', 'marketplace', 'guides');
const LIMITS = Object.freeze({ steps: 20, say: 500, title: 120, copy: 200 });
const CONTROL = Object.freeze({
  next: ['tamam', 'tamamdır', 'tamamdir', 'bitti', 'oldu', 'yaptım', 'yaptim', 'sonraki', 'sonraki adım', 'sonraki adim', 'devam', 'devam et', 'ileri', 'okay', 'ok', 'done', 'next', 'next step', 'continue'],
  back: ['geri', 'geri dön', 'geri don', 'önceki', 'onceki', 'önceki adım', 'onceki adim', 'back', 'go back', 'previous'],
  repeat: ['tekrar', 'tekrarla', 'tekrar söyle', 'tekrar soyle', 'bir daha', 'yeniden söyle', 'repeat', 'again', 'say again'],
  stop: ['rehberi durdur', 'rehberi kapat', 'rehberi bitir', 'rehberden çık', 'rehberden cik', 'stop guide', 'stop the guide', 'end guide', 'exit guide', 'close guide']
});
const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const GO = /^\/[a-z0-9-]{1,30}(#[a-z0-9-]{1,40})?$/;   // yalniz Mergen'in kendi HUD sayfasi (ayni sekmede gecis)
const KEY = /^[A-Z][A-Z0-9_]{2,40}$/;                 // kasadaki ayarin ADI; deger hicbir zaman okunmaz, yalniz var/yok

let cache = null, active = null, bus = null, muted = false;

function pick(o, lang) { if (!o || typeof o !== 'object') return ''; return String(o[lang] || o.en || o.tr || '').trim(); }
function safeUrl(u) { try { const x = new URL(String(u)); return x.protocol === 'https:' && !x.username && !x.password ? x.href : null; } catch (e) { return null; } }

// Rehber dosyasi bicim denetimi: bilinmeyen alan yok sayilir; gecersiz rehber listeye girmez.
function validate(g) {
  const errs = [];
  if (!g || typeof g !== 'object') return ['GUIDE_NOT_OBJECT'];
  if (!ID.test(String(g.id || ''))) errs.push('GUIDE_ID');
  if (!pick(g.title, 'tr') || pick(g.title, 'en').length > LIMITS.title) errs.push('GUIDE_TITLE');
  if (!Array.isArray(g.steps) || !g.steps.length || g.steps.length > LIMITS.steps) errs.push('GUIDE_STEPS');
  (g.steps || []).forEach((s, i) => {
    const ok = l => s && s.say && typeof s.say[l] === 'string' && s.say[l].trim() && s.say[l].length <= LIMITS.say;   // iki dil de dolu olmali (yedege dusulmez)
    if (!ok('tr') || !ok('en')) errs.push('STEP_SAY_' + i);
    if (s && s.open != null && !safeUrl(s.open)) errs.push('STEP_OPEN_' + i);
    if (s && s.focus != null && !ID.test(String(s.focus))) errs.push('STEP_FOCUS_' + i);
    if (s && s.go != null && !GO.test(String(s.go))) errs.push('STEP_GO_' + i);
    if (s && s.copy != null && !(typeof s.copy === 'string' && s.copy.trim() && s.copy.length <= LIMITS.copy)) errs.push('STEP_COPY_' + i);
    const conn = d => d && ID.test(String(d.connection || '')) && Array.isArray(d.status) && d.status.length && d.status.every(x => ['partial', 'connected'].includes(x));
    if (s && s.done != null && !(conn(s.done) || (s.done && KEY.test(String(s.done.key || ''))))) errs.push('STEP_DONE_' + i);
  });
  return errs;
}

function load({ dir = DIR, log = () => {} } = {}) {
  const out = {};
  let files = []; try { files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(); } catch (e) { return out; }
  for (const f of files) {
    let g = null; try { g = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { log('[REHBER] okunamadi: ' + f); continue; }
    const errs = validate(g); if (errs.length) { log('[REHBER] gecersiz ' + f + ': ' + errs.slice(0, 3).join(',')); continue; }
    out[g.id] = g;
  }
  return out;
}
function all(opts) { return cache || (cache = load(opts)); }
function useGuides(map) { cache = map; active = null; muted = false; }
function useBus(b) { bus = b; }

function list(lang = 'tr') {
  return Object.values(all()).map(g => ({ id: g.id, area: g.area || null, connection: g.connection || null, minutes: g.minutes || null, title: pick(g.title, lang), summary: pick(g.summary, lang), steps: g.steps.length }));
}

function stepView(lang) {
  if (!active) return null; const g = all()[active.id]; if (!g) return null; const s = g.steps[active.index];
  return { index: active.index, total: g.steps.length, text: pick(s.say, lang), open: s.open ? safeUrl(s.open) : null, go: s.go || null, copy: s.copy || null, focus: s.focus || null, userOnly: s.userOnly === true, done: s.done || null, last: active.index === g.steps.length - 1 };
}
function status(deps = {}) {
  if (!active) return { active: false, muted, version: VERSION };
  const g = all()[active.id], v = stepView(active.lang);
  let stepDone = null;
  if (v && v.done && v.done.key && typeof deps.keySet === 'function') { try { stepDone = deps.keySet(v.done.key) === true; } catch (e) { stepDone = null; } }
  else if (v && v.done && v.done.connection && typeof deps.connStatus === 'function') { try { stepDone = v.done.status.includes(deps.connStatus(v.done.connection)); } catch (e) { stepDone = null; } }
  return { active: true, muted, version: VERSION, id: active.id, title: pick(g.title, active.lang), lang: active.lang, startedAt: active.startedAt, step: v, stepDone };
}

// Sesi kim okur: sesli komutla gelen yaniti uyandirma sesi okur; digerlerinde centik (calisiyorsa), yoksa HUD.
function speaker(source, deps) { if (muted || source === 'voice') return 'none'; return deps.companionRunning && deps.companionRunning() ? 'notch' : 'hud'; }

function show(source, deps = {}, { reopen = true } = {}) {
  const v = stepView(active.lang); let opened = false;
  if (v.open && reopen) {
    const blocked = (deps.killed && deps.killed()) || (deps.blocked && deps.blocked('rehber: sayfa acma'));
    if (!blocked && typeof deps.open === 'function') { try { deps.open(v.open); opened = true; } catch (e) { opened = false; } }
  }
  const g = all()[active.id];
  const ev = { id: active.id, title: pick(g.title, active.lang), index: v.index, total: v.total, text: v.text, focus: v.focus, userOnly: v.userOnly, last: v.last, opened, speak: speaker(source, deps) };
  try { bus && bus.emit('guide:step', ev); } catch (e) {}
  return { ...ev, open: v.open, go: v.go, copy: v.copy };
}

function start(id, { lang = 'tr', source = 'hud' } = {}, deps = {}) {
  const g = all()[String(id || '')]; if (!g) throw Object.assign(new Error('GUIDE_UNKNOWN'), { code: 'GUIDE_UNKNOWN' });
  if (deps.killed && deps.killed()) throw Object.assign(new Error('KILL_SWITCH_ACTIVE'), { code: 'KILL_SWITCH_ACTIVE' });
  active = { id: g.id, index: 0, lang: lang === 'tr' ? 'tr' : 'en', startedAt: new Date().toISOString() };
  try { deps.audit && deps.audit('user', 'guide:start', g.id); } catch (e) {}
  return show(source, deps);
}

function control(cmd, { source = 'hud' } = {}, deps = {}) {
  if (!active) return { active: false };
  const g = all()[active.id];
  if (cmd === 'stop' || (cmd === 'next' && active.index >= g.steps.length - 1)) {
    const id = active.id, lang = active.lang, finished = cmd === 'next'; active = null;
    try { deps.audit && deps.audit('user', finished ? 'guide:finish' : 'guide:stop', id); } catch (e) {}
    try { bus && bus.emit('guide:end', { id, finished }); } catch (e) {}
    return { active: false, id, lang, finished };
  }
  if (cmd === 'next') active.index++;
  else if (cmd === 'back') active.index = Math.max(0, active.index - 1);
  else if (cmd !== 'repeat') throw Object.assign(new Error('GUIDE_CONTROL'), { code: 'GUIDE_CONTROL' });
  return show(source, deps, { reopen: cmd !== 'repeat' });   // tekrar: yalniz soyler, sayfayi yeniden acmaz
}

function setMuted(on) { muted = on === true; return { muted }; }

// Sohbet/ses hizli yolu: yalniz bir rehber aciksa ve soz TAMAMEN bir kontrol sozuyse eslesir ("tamam su isi de yap" eslesmez).
function norm(t) { return String(t || '').toLocaleLowerCase('tr').replace(/[.,!?;:"'’…]+/g, ' ').replace(/\b(hey\s+)?mergen\b/g, ' ').replace(/\s+/g, ' ').trim(); }
function parseControl(text) {
  if (!active) return null; const t = norm(text); if (!t || t.length > 40) return null;
  for (const [cmd, words] of Object.entries(CONTROL)) if (words.includes(t)) return cmd;
  return null;
}
function sourceOf(origin) { return origin === 'wake' ? 'voice' : origin === 'companion' ? 'notch' : 'hud'; }
function replyOf(r) { const en = r && r.lang === 'en'; return r && r.active === false ? (r.finished ? (en ? 'Guide finished.' : 'Rehber bitti.') : (en ? 'Guide closed.' : 'Rehber kapatıldı.')) : String((r && r.text) || ''); }

// Calisma zamani bagimliliklari (HUD sunucusu ve ajan ayni kumeyi kullanir).
function depsFrom(services = {}) {
  return {
    killed: () => { try { return require('../core/guard').killed(); } catch (e) { return true; } },
    blocked: what => require('../core/safety').blocked(what),
    open: href => require('../core/tools').openInBrowser(href),
    audit: (who, what, detail) => require('../core/db').audit(who, what, detail),
    companionRunning: () => { try { return !!(services.companion && services.companion.status().running); } catch (e) { return false; } },
    keySet: name => KEY.test(String(name)) && typeof process.env[name] === 'string' && process.env[name].trim() !== '',   // yalniz var/yok
    connStatus: id => { const O = require('../connections-overview'); const it = (O.overview(O.probe(services)).items || []).find(i => i.id === id); return it ? it.status : 'missing'; }
  };
}

module.exports = { VERSION, LIMITS, CONTROL, DIR, validate, load, list, status, start, control, setMuted, parseControl, sourceOf, replyOf, depsFrom, useGuides, useBus };
