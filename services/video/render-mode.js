// Mergen OS - Yerel render modu: kanitlanmis canary hattinin (onay -> rezervasyon -> tek seferlik belirtec -> Kokoro -> render ->
// ffprobe -> kalite -> koken) ayri bir test kipi OLMADAN ve gunde birden cok kez kullanilabilmesi icin kullanici ayari.
// - Varsayilan KAPALI. Yalniz kullanici, yalniz yerel HUD'dan acar/kapatir. Ajanin cagirabilecegi bir arac yoktur.
// - Her render yine birebir, tek kullanimlik onay ister; mod yalniz "tek hak" ve "test modu" kosullarinin yerini alir.
// - Gunluk tavan (varsayilan 6, en cok 20). Calisan bir render varken yenisi baslamaz. Kill switch her zaman ustundur.
// - Uc kod kapisi (EXECUTION_MODE, REAL_RENDER_ENABLED, CANARY_BRIDGE_ENABLED) KAPALI kalir: render yalniz belirtec kapsaminda acilir.
// Depolama: mevcut ops_state tablosunda tek kayit; yeni tablo yok.
'use strict';
const KEY = 'localRenderMode';
// Varsayilan 6: uc marka icin gunde birer kisa video (3) + gunde en cok bir uzun video (haftada 3) + iki yeniden deneme payi.
const LIMITS = Object.freeze({ defaultDaily: 6, maxDaily: 20 });
const fail = code => Object.assign(new Error(code), { code });
const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

function dbStore() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)),
    audit: (action, detail) => { try { db.prepare('INSERT INTO audit(actor,action,detail,ok) VALUES (?,?,?,1)').run('user', action, String(detail).slice(0, 200)); } catch (e) {} } };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
const read = () => { const s = S().get(); return s && typeof s === 'object' ? s : { enabled: false }; };

function set({ enabled, dailyLimit } = {}, { now = new Date() } = {}) {
  const cur = read(); const lim = dailyLimit === undefined || dailyLimit === null || dailyLimit === '' ? (cur.dailyLimit || LIMITS.defaultDaily) : Number(dailyLimit);
  if (!Number.isInteger(lim) || lim < 1 || lim > LIMITS.maxDaily) throw fail('RENDER_MODE_LIMIT_INVALID');
  const next = { enabled: enabled === true, dailyLimit: lim, used: cur.used || {}, changedAt: now.toISOString() }; S().put(next); S().audit('local_render_mode:' + (next.enabled ? 'enable' : 'disable'), 'dailyLimit=' + lim); return status({ now });
}
const enabled = () => read().enabled === true;
function usedToday(now = new Date()) { const s = read(); return (s.used && s.used[dayOf(now)]) || 0; }
// Yeni bir render baslatilabilir mi? (mod acik, gunluk tavan dolmamis, calisan render yok)
function canStart({ now = new Date(), running = false, killed = false } = {}) { const s = read(); return s.enabled === true && !killed && !running && usedToday(now) < (s.dailyLimit || LIMITS.defaultDaily); }
// Bir calistirma baslarken cagrilir (basarisiz calistirma da sayilir).
function noteStart({ now = new Date() } = {}) { const s = read(); const d = dayOf(now); s.used = { [d]: ((s.used && s.used[d]) || 0) + 1 }; S().put(s); S().audit('local_render_mode:use', `${s.used[d]}/${s.dailyLimit || LIMITS.defaultDaily}`); return s.used[d]; }
function status({ now = new Date() } = {}) { const s = read(); const lim = s.dailyLimit || LIMITS.defaultDaily; const u = usedToday(now); return { enabled: s.enabled === true, dailyLimit: lim, usedToday: u, remainingToday: s.enabled === true ? Math.max(0, lim - u) : 0, maxDaily: LIMITS.maxDaily, everyRenderNeedsApproval: true, codeGatesStayClosed: true, changedAt: s.changedAt || null }; }

module.exports = { KEY, LIMITS, set, enabled, canStart, noteStart, usedToday, status, useStore };
