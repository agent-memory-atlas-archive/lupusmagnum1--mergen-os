// Mergen OS - Workflow Health (Faz 3). Zamanlayici verisinden (schedules + audit) saglik puani hesaplar. YALNIZCA okur.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS workflow_health (id INTEGER PRIMARY KEY, schedule_id INTEGER, name TEXT, score INTEGER, status TEXT, issues TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
const parseTs = s => Date.parse(String(s || '').replace(' ', 'T'));

// Saf hesaplama (test edilebilir): schedule + son calisma kayitlari -> puan ve sorunlar
function assess(s, runs = [], { now = Date.now(), dupCount = 1 } = {}) {
  const issues = []; let score = 100;
  const fails = runs.filter(r => !r.ok); let consecutive = 0; for (const r of runs) { if (r.ok) break; consecutive++; }
  if (!s.enabled) return { score: null, status: 'disabled', issues: ['Devre disi'] };
  if (consecutive >= 3) { score -= 50; issues.push(`Ust uste ${consecutive} basarisiz calisma`); } else if (consecutive) { score -= 20 * consecutive; issues.push(`Son ${consecutive} calisma basarisiz`); }
  // Yarisindan cogu basarisizsa son calisma basarili olsa da 'healthy' olamaz (gece denemesi 2026-11-05: %64 hata, 80 puan, healthy)
  const rate = runs.length >= 5 ? fails.length / runs.length : 0;
  if (rate > 0.3) { score -= rate > 0.5 ? 35 : 20; issues.push(`Hata orani %${Math.round(rate * 100)}`); }
  const interval = s.every_minutes ? s.every_minutes * 60e3 : 24 * 3600e3; const next = parseTs(s.next_run);
  if (isFinite(next) && now - next > interval * 2) { score -= 25; issues.push('Gecikmis: planlanan calisma zamani cok gecti (zamanlayici calismiyor olabilir)'); }
  if (dupCount > 1) { score -= 30; issues.push(`Ayni adla ${dupCount} etkin workflow (kopya)`); }
  if (s.every_minutes && s.every_minutes < 30) { score -= 10; issues.push(`Cok sik calisiyor (${s.every_minutes} dk): maliyet/bildirim yuku`); }
  score = Math.max(0, score); return { score, status: score >= 80 ? 'healthy' : score >= 50 ? 'degraded' : 'failing', issues };
}

// days: incelenen pencere (1-30, varsayilan 14). Canli deneme 2026-11-05: "son 1 hafta" sorusuna 14 gunluk pencere anlatiliyordu;
// pencere artik istenen sureye uyar ve ozet windowDays tasir (runs14d/fails14d adlari uyumluluk icin korunur; degerleri pencereye aittir).
const windowOf = d => { const n = Math.round(Number(d)); return Number.isFinite(n) && n >= 1 ? Math.min(30, n) : 14; };
function report({ record = false, days = 14 } = {}) {
  const W = windowOf(days);
  const sch = all('SELECT id, name, enabled, every_minutes, daily_at, last_run, next_run FROM schedules ORDER BY id');
  const runs = all("SELECT detail, ok, ts FROM audit WHERE actor='scheduler' AND action='run' AND ts > datetime('now','localtime',?) ORDER BY id DESC", `-${W} days`);
  const dups = {}; for (const s of sch) if (s.enabled) { const k = String(s.name).trim().toLowerCase(); dups[k] = (dups[k] || 0) + 1; }
  const rows = sch.map(s => { const r = runs.filter(x => String(x.detail).startsWith(`#${s.id} `)).slice(0, 20); const a = assess(s, r, { dupCount: dups[String(s.name).trim().toLowerCase()] || 1 });
    return { id: s.id, name: s.name, enabled: !!s.enabled, schedule: s.every_minutes ? `${s.every_minutes} dk` : s.daily_at || '—', lastRun: s.last_run, nextRun: s.next_run, runs14d: r.length, fails14d: r.filter(x => !x.ok).length, ...a }; });
  if (record) for (const r of rows.filter(x => x.enabled)) { try { db.prepare('INSERT INTO workflow_health(schedule_id,name,score,status,issues) VALUES (?,?,?,?,?)').run(r.id, r.name, r.score, r.status, JSON.stringify(r.issues)); } catch (e) {} }
  const en = rows.filter(r => r.enabled);
  return { summary: { windowDays: W, total: rows.length, enabled: en.length, healthy: en.filter(r => r.status === 'healthy').length, degraded: en.filter(r => r.status === 'degraded').length, failing: en.filter(r => r.status === 'failing').length }, rows };
}
// On kosul (kullanici karari 2026-10-16, "zamanlanmis isler bosa calisiyor"): is calismadan ONCE, model cagrisi yapmadan denetlenir.
// Gerektirdigi hesap bagli degilse ya da ayni isin kopyasi bugun zaten calistiysa atlanir. Saf: bagimliliklar disaridan verilir.
// s: schedules satiri; all: etkin isler; deps: { youtube(): bool, mail(): bool, now: Date }. Donus: null (calissin) | { code, reason }.
const NEEDS = [
  { code: 'NEEDS_YOUTUBE', test: /youtube (?:seo|kanal)|studio_create|video (?:uret|üret)|video uretim|video üretim|dikey (?:sosyal medya )?video|video studio|yorum turu|engage_sweep|comment sweep/i, dep: 'youtube', reason: 'YouTube kanali bagli degil (video ve yorum isleri bosa calisir)' },
  { code: 'NEEDS_MAIL', test: /delegate_to mail|gelen kutusu|inbox triage/i, dep: 'mail', reason: 'e-posta hesabi bagli degil' },
];
const normPrompt = t => String(t || '').toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/g, ' ').trim().slice(0, 80);
const dayOf = v => String(v || '').slice(0, 10);
function preflight(s, all = [], deps = {}) {
  const text = String(s.name || '') + ' ' + String(s.prompt || '');
  for (const n of NEEDS) if (n.test.test(text)) { let ok = false; try { ok = !!(deps[n.dep] && deps[n.dep]()); } catch (e) { ok = false; } if (!ok) return { code: n.code, reason: n.reason }; }
  const today = dayOf((deps.fmt || (d => d.toISOString().replace('T', ' ')))(deps.now || new Date())); const key = normPrompt(s.prompt);
  const twin = key.length >= 30 && all.find(o => o.id !== s.id && normPrompt(o.prompt) === key && dayOf(o.last_run) === today);
  if (twin) return { code: 'DUPLICATE_TODAY', reason: `ayni is bugun #${twin.id} "${String(twin.name).slice(0, 40)}" olarak calisti` };
  return null;
}

// Kopya veya ust uste hata veren zamanlanmis isleri temizler (yalniz devre disi birakir, silmez).
function repair({ dryRun = false } = {}) {
  const { audit } = require('../core/db');
  const { computeNextRun } = require('../core/schedule-utils');
  const sch = all('SELECT id, name, prompt, enabled, every_minutes, daily_at, last_run, next_run FROM schedules WHERE enabled=1 ORDER BY id');
  const runs = all("SELECT detail, ok, ts FROM audit WHERE actor='scheduler' AND action='run' AND ts > datetime('now','localtime','-14 days') ORDER BY id DESC");
  const seenNames = new Map(), seenPrompts = new Map();
  const disabled = [];
  const fixed = [];
  const now = Date.now();
  for (const s of sch) {
    const nk = String(s.name || '').trim().toLowerCase();
    const pk = normPrompt(s.prompt);
    const r = runs.filter(x => String(x.detail).startsWith(`#${s.id} `)).slice(0, 20);
    let consecutive = 0; for (const x of r) { if (x.ok) break; consecutive++; }
    let reason = null;
    if (nk && seenNames.has(nk)) reason = `kopya ad (#${seenNames.get(nk)} ile ayni)`;
    else if (pk.length >= 30 && seenPrompts.has(pk)) reason = `kopya gorev (#${seenPrompts.get(pk)} ile ayni)`;
    else if (consecutive >= 5) reason = `ust uste ${consecutive} basarisiz calisma`;
    if (reason) {
      if (!dryRun) {
        db.prepare('UPDATE schedules SET enabled=0 WHERE id=?').run(s.id);
        try { audit('user', 'workflow:repair', `#${s.id} ${s.name}: ${reason}`, true); } catch (e) {}
      }
      disabled.push({ id: s.id, name: s.name, reason });
    } else {
      if (nk) seenNames.set(nk, s.id);
      if (pk.length >= 30) seenPrompts.set(pk, s.id);
      const interval = s.every_minutes ? s.every_minutes * 60e3 : 24 * 3600e3;
      const next = parseTs(s.next_run);
      if (isFinite(next) && now - next > interval * 2) {
        const newNext = computeNextRun(s);
        if (!dryRun) {
          db.prepare('UPDATE schedules SET next_run=? WHERE id=?').run(newNext, s.id);
          try { audit('user', 'workflow:repair', `#${s.id} ${s.name}: gecikmis zamanlayici onarildi (${s.next_run} -> ${newNext})`, true); } catch (e) {}
        }
        fixed.push({ id: s.id, name: s.name, reason: `Gecikmiş zamanlayıcı takvimi onarıldı (${s.next_run} ➔ ${newNext})` });
      }
    }
  }
  return { ok: true, dryRun: !!dryRun, disabledCount: disabled.length, disabled, fixedCount: fixed.length, fixed, keptCount: sch.length - disabled.length };
}

module.exports = { assess, report, preflight, repair, NEEDS, windowOf };
