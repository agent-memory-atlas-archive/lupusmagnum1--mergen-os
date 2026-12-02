'use strict';
// Mergen OS - Calisma ritmi (work-rhythm/1). Kullanici karari 2026-10-23 (4. oneri listesi 5 ve 6).
// Kaynak YALNIZ zaten tutulan yerel etkinlik ornegidir (ops.sampleActivity: 5 dk'da bir on plandaki uygulama + baslik, 90 gun; ozel
// pencereler '[gizli]'). Yeni toplama yok, model yok, hicbir sey disari cikmaz.
//   5) Odak bekcisi: odak oturumu (focus-shield) ya da odak kipi aciksa ve on plana dikkat dagitan bir uygulama/site gelirse centikte
//      nazik bir soru (15 dk'da en cok bir); aksam "bugunun odak makbuzu" karti (dagitici sure, en uzun odak blogu).
//   6) Verimli saat ogrenici: son 14 gunde ayni is uygulamasinda kesintisiz kalinan saatler -> "en odakli saatlerin" haftalik karti.
// Gerekce (yeni dosya): iki ozellik ayni ornek tablosunu ayni siniflamayla okur; ops.js'e tek satir cagri.
const VERSION = 'work-rhythm/1';
const LIMITS = Object.freeze({ nudgeGapMin: 15, peakDays: 14, minSamples: 24, sampleMin: 5 });
const DISTRACT = /youtube|instagram|tiktok|twitter|\bx\.com|facebook|reddit|netflix|twitch|9gag|eksi ?s[oö]zl[uü]k|steam|epic games|disney\+|prime video|exxen|blutv|kick\.com/i;
const IDLE_APP = /^(LockApp|ScreenSaver|explorer|ShellExperienceHost|SearchHost|StartMenuExperienceHost|pythonw?|Mergen)$/i;
const mem = { last: 0 };
const safe = (fn, d) => { try { const v = fn(); return v === undefined ? d : v; } catch (e) { return d; } };
const isDistract = (app, title) => DISTRACT.test(`${app} ${title}`);
const isWork = (app, title) => !!app && !IDLE_APP.test(app) && title !== '[gizli]' && !isDistract(app, title);

// 5) Saf + hiz sinirli: odaktayken dagitici pencere -> balon metni (ya da null)
function focusCheck({ app = '', title = '' } = {}, { now = Date.now(), state = mem, focus = null, mode = null } = {}) {
  const f = focus !== null ? focus : safe(() => require('./focus-shield').getStatus().activeSession, null);
  const inFocus = !!f || mode === 'focus'; if (!inFocus || !isDistract(app, title)) return null;
  if (now - state.last < LIMITS.nudgeGapMin * 60e3) return null; state.last = now;
  const left = f && f.remainingMin != null ? ` (${f.remainingMin} dk kaldı${f.task ? ': ' + String(f.task).slice(0, 40) : ''})` : '';
  const what = (String(title).match(DISTRACT) || [app])[0];
  return `Odaktaydın${left}; şu an ${what} açık. Devam mı, kısa mola mı? Mola dersen süreyi kaydederim.`;
}

// Saf: ornek satirlari ({app,title,ts}) -> gunluk odak ozeti
function dayReport(rows = []) {
  let distract = 0, work = 0, best = { app: null, min: 0 }, run = { app: null, n: 0 }; const by = {};
  for (const r of rows) {
    if (isDistract(r.app, r.title)) { distract++; const k = (String(r.title).match(DISTRACT) || [r.app])[0].toLowerCase(); by[k] = (by[k] || 0) + 1; run = { app: null, n: 0 }; continue; }
    if (!isWork(r.app, r.title)) { run = { app: null, n: 0 }; continue; }
    work++; run = run.app === r.app ? { app: r.app, n: run.n + 1 } : { app: r.app, n: 1 };
    if (run.n * LIMITS.sampleMin > best.min) best = { app: r.app, min: run.n * LIMITS.sampleMin };
  }
  const m = LIMITS.sampleMin;
  return { workMin: work * m, distractMin: distract * m, bestBlock: best, top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => `${k} ${n * m} dk`) };
}

// 6) Saf: son gunlerin ornekleri -> en odakli 2 saatlik aralik (ayni is uygulamasinda art arda ornek = derin calisma)
function peakHours(rows = []) {
  const score = Array(24).fill(0); let prev = null, n = 0;
  for (const r of rows) {
    const h = Number(String(r.ts || '').slice(11, 13)); if (!Number.isFinite(h)) { prev = null; continue; }
    if (isWork(r.app, r.title)) { n++; if (prev && prev.app === r.app) score[h] += 1; prev = r; } else prev = null;
  }
  if (n < LIMITS.minSamples) return null;
  let bestH = -1, best = 0; for (let h = 6; h < 23; h++) { const s = score[h] + score[h + 1]; if (s > best) { best = s; bestH = h; } }
  if (bestH >= 0 && score[bestH] === 0) return { from: bestH + 1, to: bestH + 2, share: Math.round(best / Math.max(1, score.reduce((a, b) => a + b, 0)) * 100) };   // yalniz ikinci saat dolu
  return bestH < 0 || best === 0 ? null : { from: bestH, to: score[bestH + 1] ? bestH + 2 : bestH + 1, share: Math.round(best / Math.max(1, score.reduce((a, b) => a + b, 0)) * 100) };
}

const rowsSince = sql => safe(() => require('../core/db').db.prepare(`SELECT app, title, ts FROM activity WHERE ts >= ${sql} ORDER BY ts`).all(), []);
const pad = n => String(n).padStart(2, '0');

function cards({ now = new Date() } = {}) {
  const out = [];
  if (now.getHours() >= 18) {
    const d = dayReport(rowsSince("date('now','localtime')"));
    if (d.workMin + d.distractMin >= 60) out.push({ id: 'focus_day:' + now.toISOString().slice(0, 10), kind: 'focus_day', priority: 3, title: `Bugünün odak makbuzu: ~${d.workMin} dk iş, ~${d.distractMin} dk dağıtıcı`,
      detail: (d.bestBlock.app ? `En uzun kesintisiz blok: ${d.bestBlock.min} dk (${d.bestBlock.app}). ` : '') + (d.top.length ? `Dağıtanlar: ${d.top.join(', ')}.` : 'Dağıtıcı pencere yok.') + ' (5 dk\'lık yerel örnekten tahmin.)',
      action: { type: 'ask', prompt: 'Yarın için bir odak oturumu planla: focus_shield_session start ile kaç dakika ve hangi iş olsun, bana sor.', label: 'Yarını planla' } });
  }
  if (now.getDay() === 1) {   // pazartesi: haftalik verimli saat karti
    const p = peakHours(rowsSince(`datetime('now','localtime','-${LIMITS.peakDays} days')`));
    if (p) out.push({ id: 'peak_hours:' + now.toISOString().slice(0, 10), kind: 'peak_hours', priority: 3, title: `En odaklı saatlerin: ${pad(p.from)}:00–${pad(p.to)}:00`,
      detail: `Son ${LIMITS.peakDays} günde derin çalışmanın %${p.share}'i bu aralıkta. Zor işleri buraya koymak, toplantıları dışına almak işe yarar.`,
      action: { type: 'ask', prompt: `Hafta içi her gün ${pad(p.from)}:00'da 90 dakikalık odak oturumu başlatan bir rutin öner ve onayıma sun.`, label: 'Rutin öner' } });
  }
  return out;
}

module.exports = { VERSION, LIMITS, DISTRACT, isDistract, focusCheck, dayReport, peakHours, cards };
