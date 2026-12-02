// Mergen OS - Sessiz saatler (quiet/1): belirlenen saat araliginda zamanlanmis is akislari CALISTIRILMAZ (dil modeli cagrisi ve butce harcamasi olmaz).
// Aralik icine denk gelen is o gun atlanir ve bir sonraki olagan zamanina ilerletilir; sessiz saat bitince birikmis isler topluca calismaz.
// Varsayilan KAPALI. Ayar ops_state icinde (yeni tablo yok). Yalniz zamanlayiciyi etkiler: sohbet, onaylar ve kill switch ayni kalir.
'use strict';

const VERSION = 'quiet/1';
const KEY = 'quietHours';
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT = Object.freeze({ enabled: false, start: '23:00', end: '07:00' });

let store = null;
function dbStore() {
  const { db } = require('../core/db');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: v => { db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)); } };
}
const S = () => store || (store = dbStore());
function useStore(s) { store = s; }

const clean = v => (v && typeof v === 'object' && HHMM.test(v.start) && HHMM.test(v.end) && v.start !== v.end ? { enabled: v.enabled === true, start: v.start, end: v.end } : { ...DEFAULT });
function get() { return clean(S().get()); }
function set({ enabled, start, end } = {}) {
  const cur = get(); const next = { enabled: enabled === undefined ? cur.enabled : enabled === true, start: start === undefined ? cur.start : String(start), end: end === undefined ? cur.end : String(end) };
  if (!HHMM.test(next.start) || !HHMM.test(next.end)) throw Object.assign(new Error('QUIET_TIME_INVALID: saat SS:DD biciminde olmali (ornek 23:00).'), { code: 'QUIET_TIME_INVALID' });
  if (next.start === next.end) throw Object.assign(new Error('QUIET_RANGE_EMPTY: baslangic ve bitis ayni olamaz.'), { code: 'QUIET_RANGE_EMPTY' });
  S().put(next); return { ...next, version: VERSION };
}
const mins = s => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
// Saf: verilen ayar ve an icin sessiz saat icinde mi? Gece yarisini asan aralik (23:00-07:00) desteklenir. Bozuk ayar -> sessiz degil.
function isQuiet(now = new Date(), cfg = null) {
  let c; try { c = cfg ? clean(cfg) : get(); } catch (e) { return false; }
  if (!c.enabled) return false; const m = now.getHours() * 60 + now.getMinutes(), a = mins(c.start), b = mins(c.end);
  return a < b ? (m >= a && m < b) : (m >= a || m < b);
}

const TOOL = { name: 'quiet_hours', risk: 'internal', description: 'Sessiz saatler: belirlenen saat araliginda zamanlanmis is akislari calistirilmaz (o gunku calisma atlanir, sonradan topluca calismaz). action=get mevcut ayari gosterir; action=set ile enabled (true/false), start ve end (SS:DD) ayarlanir. Yalniz zamanlayiciyi etkiler.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['get', 'set'] }, enabled: { type: 'boolean' }, start: { type: 'string' }, end: { type: 'string' } }, required: ['action'] },
  run: a => (a && a.action === 'set' ? set({ enabled: a.enabled, start: a.start, end: a.end }) : { ...get(), version: VERSION, activeNow: isQuiet() }) };

module.exports = { VERSION, KEY, DEFAULT, get, set, isQuiet, useStore, TOOL };
