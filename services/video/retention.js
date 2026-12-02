// Mergen OS - Izleyici tutma analizi (retention/1, V2): YouTube Analytics'ten videonun saniye saniye izleyici egrisi.
// Salt-okunur: yalniz kullanici `analytics_readonly` amacini etkinlestirip kanali bu izinle baglarsa calisir (aksi halde sessizce atlar).
// Egriden: 3. ve 15. saniyede kalan izleyici orani, ortalama izlenme orani ve izleyicinin en cok ayrildigi an; o an render'in
// timeline.json'undaki sahneye eslenir (sahne no, tur). Sonuc yeni video_retention tablosunda (CREATE TABLE IF NOT EXISTS; sema degisikligi yok).
// LLM'siz; kanca puanina (hook-perf) ve oneri kartlarina girer.
'use strict';
const fs = require('fs');
const path = require('path');

const VERSION = 'retention/1';
const LIMITS = Object.freeze({ skipFirst: 3, window: 2, perRun: 10 });
const dbOf = deps => deps.db || require('../core/db').db;
function ensure(db) {
  db.exec("CREATE TABLE IF NOT EXISTS video_retention (yt_id TEXT PRIMARY KEY, content_id INTEGER, channel TEXT, duration REAL, r3 REAL, r15 REAL, avg REAL, drop_at REAL, drop_scene INTEGER, drop_kind TEXT, curve TEXT, ts TEXT DEFAULT (datetime('now','localtime')))");
}

// Egri: [[oran 0-1, izleyici orani]] sirali. Orandaki izleyici, dogrusal ara degerle.
function at(curve, ratio) {
  const c = curve; if (!c.length) return null; if (ratio <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (ratio <= c[i][0]) { const [x0, y0] = c[i - 1], [x1, y1] = c[i]; return x1 === x0 ? y1 : y0 + (y1 - y0) * (ratio - x0) / (x1 - x0); }
  return c[c.length - 1][1];
}
// scenes: [{ scene, start, dur, type }] (timeline.json)
function analyze(rawCurve, duration, scenes = []) {
  const curve = (rawCurve || []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).sort((a, b) => a[0] - b[0]);
  const d = Number(duration); if (curve.length < 5 || !(d > 0)) return null;
  const r = s => (s < d ? Math.round(at(curve, s / d) * 1000) / 1000 : null);
  const avg = Math.round(curve.reduce((s, p) => s + Math.min(1, p[1]), 0) / curve.length * 1000) / 1000;
  // En buyuk dusus: ilk 3 sn (kaydirip gecme) haric, 2 sn'lik pencerede en cok azalan nokta
  let best = null; const step = LIMITS.window / d;
  for (const [x, y] of curve) { const t = x * d; if (t < LIMITS.skipFirst || x + step > 1) continue; const drop = y - at(curve, x + step); if (drop > 0 && (!best || drop > best.drop)) best = { t, drop }; }
  const sc = best ? (scenes || []).find(s => best.t >= Number(s.start) && best.t < Number(s.start) + Number(s.dur)) : null;
  return { r3: r(3), r15: r(15), avg, dropAt: best ? Math.round(best.t * 10) / 10 : null, dropSize: best ? Math.round(best.drop * 1000) / 1000 : null, dropScene: sc ? Number(sc.scene) : null, dropKind: sc ? String(sc.type || '') : null };
}
const timelineOf = video => { try { return JSON.parse(fs.readFileSync(path.join(path.dirname(video), 'timeline.json'), 'utf8')); } catch (e) { return []; } };
const durationOf = tl => (tl.length ? Math.max(...tl.map(s => Number(s.start) + Number(s.dur))) : null);

// Perf anlik goruntusunden cagrilir: yalniz amac etkinse; en fazla perRun video; hata/izin yoksa sessiz.
async function collect({ youtube, slot, rows }, deps = {}) {
  let enabled = deps.enabled; if (enabled === undefined) { try { enabled = require('../activation-tools').enabledPurposes().includes('analytics_readonly'); } catch (e) { enabled = false; } }
  if (!enabled || !youtube || typeof youtube.retention !== 'function') return { skipped: 'analytics_not_enabled', saved: 0 };
  const db = dbOf(deps); ensure(db); let saved = 0;
  for (const r of (rows || []).slice(0, LIMITS.perRun)) {
    try {
      const tl = r.video_url ? timelineOf(r.video_url) : []; const dur = durationOf(tl); if (!dur) continue;
      const a = analyze(await youtube.retention(r.yt_id, slot), dur, tl); if (!a) continue;
      db.prepare('INSERT OR REPLACE INTO video_retention(yt_id,content_id,channel,duration,r3,r15,avg,drop_at,drop_scene,drop_kind,curve) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(r.yt_id, r.content_id || null, slot, dur, a.r3, a.r15, a.avg, a.dropAt, a.dropScene, a.dropKind, null); saved++;
    } catch (e) { if (e && e.code === 'YT_ANALYTICS_SCOPE') return { skipped: 'analytics_scope_missing', saved }; }
  }
  return { saved };
}
function byContent(channel, deps = {}) {
  try { const db = dbOf(deps); ensure(db); return db.prepare('SELECT * FROM video_retention WHERE channel=? ORDER BY ts DESC').all(String(channel)); } catch (e) { return []; }
}
function latest(deps = {}) { try { const db = dbOf(deps); ensure(db); return db.prepare('SELECT * FROM video_retention WHERE drop_at IS NOT NULL ORDER BY ts DESC LIMIT 1').get() || null; } catch (e) { return null; } }

module.exports = { VERSION, LIMITS, at, analyze, collect, byContent, latest, ensure };
