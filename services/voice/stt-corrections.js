// Mergen OS - Konusma tanima sozcuk duzeltme sozlugu (stt-fix/1). Tanima "Mergen"i "Merdan" gibi duydugunda yaziya dokulen metni duzeltir.
// Yalniz tanima CIKTISINA uygulanir (sesi veya modeli degistirmez); sozcuk sinirinda, buyuk/kucuk harfe duyarsiz eslesir.
// Yerlesik kisa liste + kullanicinin ekledikleri (ops_state; yeni tablo yok). Kullanici girisi yerlesik girisin onune gecer.
'use strict';

const VERSION = 'stt-fix/1';
const KEY = 'sttCorrections';
const LIMITS = Object.freeze({ max: 100, len: 40 });
// Yerlesik: uyandirma ve tanima kayitlarinda gorulen yanlis duyumlar
const BUILTIN = Object.freeze([['merdan', 'Mergen'], ['mergan', 'Mergen'], ['mergin', 'Mergen'], ['mer gen', 'Mergen'], ['mert gen', 'Mergen'], ['murgen', 'Mergen']]);
const TERM = /^[\p{L}\p{N}][\p{L}\p{N} '’.\-]*$/u;
const LET = '\\p{L}\\p{N}';

let store = null;
function dbStore() {
  const { db } = require('../core/db');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: v => { db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)); } };
}
const S = () => store || (store = dbStore());
function useStore(s) { store = s; }

const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const valid = s => s.length > 0 && s.length <= LIMITS.len && TERM.test(s);
function user() { let v = null; try { v = S().get(); } catch (e) { v = null; } return (Array.isArray(v) ? v : []).map(p => [norm(p && p[0]).toLocaleLowerCase('tr'), norm(p && p[1])]).filter(p => valid(p[0]) && valid(p[1])).slice(0, LIMITS.max); }
function list() { const u = user(), seen = new Set(u.map(p => p[0])); return { version: VERSION, user: u.map(p => ({ heard: p[0], write: p[1] })), builtin: BUILTIN.filter(p => !seen.has(p[0])).map(p => ({ heard: p[0], write: p[1] })) }; }
function add(heard, write) {
  const h = norm(heard).toLocaleLowerCase('tr'), w = norm(write);
  if (!valid(h) || !valid(w)) throw Object.assign(new Error('STT_FIX_INVALID: yalniz harf, rakam ve bosluk; en cok ' + LIMITS.len + ' karakter.'), { code: 'STT_FIX_INVALID' });
  if (h === w) throw Object.assign(new Error('STT_FIX_SAME: duyulan ve yazilacak ayni.'), { code: 'STT_FIX_SAME' });
  const u = user().filter(p => p[0] !== h); if (u.length >= LIMITS.max) throw Object.assign(new Error('STT_FIX_FULL: en cok ' + LIMITS.max + ' giris.'), { code: 'STT_FIX_FULL' });
  u.push([h, w]); S().put(u); return list();
}
function remove(heard) { const h = norm(heard).toLocaleLowerCase('tr'); S().put(user().filter(p => p[0] !== h)); return list(); }
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Dikte kendi kendini duzeltme ve dolgu sozcuk temizleme katmani (E3):
// - "ııı", "eee", "ıhm" gibi sesli dolgu seslerini temizler
// - Ardarda tekrarlanan ayni sozcukleri ("bugün bugün") tekler
// - Konusma ici duzeltmeleri ("saat 9'da yok 10'da", "Ali'ye pardon Veli'ye") son soylenenle degistirir
function cleanDictation(text) {
  let out = String(text == null ? '' : text); if (!out) return out;
  out = out.replace(/(^|\s)(?:ı{2,}|e{3,}|ıhm+|öhm+)(?=\s|$|[,.!?])/giu, '$1');
  out = out.replace(/(^|[^\p{L}\p{N}])(\d{1,2}(?:[:.]\d{2})?(?:['’][a-zçğıöşü]+)?)\s+(?:yok(?:\s+hayır)?|hayır|pardon|düzeltiyorum)\s+(\d{1,2}(?:[:.]\d{2})?(?:['’][a-zçğıöşü]+)?)(?=$|[^\p{L}\p{N}])/giu, '$1$3');
  out = out.replace(/(^|\s)([\p{L}\p{N}'’.\-]+)\s+(?:pardon|düzeltiyorum|yok\s+hayır|hayır\s+yok)\s+([\p{L}\p{N}'’.\-]+)/giu, '$1$3');
  out = out.replace(/(^|[^\p{L}\p{N}])([\p{L}]{2,})\s+\2(?=$|[^\p{L}\p{N}])/giu, '$1$2');
  return out.replace(/\s{2,}/g, ' ').trim();
}
// Saf: metne duzeltmeleri uygular. Uzun ifade once; yalniz tam sozcuk eslesir ("merdane" degismez).
function apply(text, pairs = null) {
  let out = String(text == null ? '' : text); if (!out) return out;
  const u = pairs || user(), seen = new Set(u.map(p => p[0])); const all = u.concat(BUILTIN.filter(p => !seen.has(p[0]))).slice().sort((a, b) => b[0].length - a[0].length);
  for (const [h, w] of all) { let rx; try { rx = new RegExp('(^|[^' + LET + '])' + esc(h).replace(/ /g, '\\s+') + '(?![' + LET + '])', 'giu'); } catch (e) { continue; } out = out.replace(rx, (m, a) => a + w); }
  return cleanDictation(out);
}

const TOOL = { name: 'voice_corrections', risk: 'internal', description: 'Konusma tanima sozcuk duzeltme sozlugu. Tanima bir ozel adi yanlis duyuyorsa (ornek: "Merdan" yerine "Mergen") kullanici soyleyince ekle. action=list | add (heard, write) | remove (heard). Yalniz yaziya dokulen metni duzeltir.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['list', 'add', 'remove'] }, heard: { type: 'string' }, write: { type: 'string' } }, required: ['action'] },
  run: a => (a && a.action === 'add' ? add(a.heard, a.write) : a && a.action === 'remove' ? remove(a.heard) : list()) };

module.exports = { VERSION, KEY, LIMITS, BUILTIN, list, add, remove, apply, cleanDictation, useStore, TOOL };
