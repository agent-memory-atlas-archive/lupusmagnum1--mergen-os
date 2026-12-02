// Mergen OS - Calisma ritmi (4. liste 5 ve 6, 2026-10-23): odak bekcisi, odak makbuzu, verimli saatler. Yerel ornekten, modelsiz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const W = require('../services/operator/work-rhythm');

test('odak bekcisi: yalniz odaktayken ve dagitici pencerede; 15 dk da en cok bir; is penceresinde sessiz', () => {
  const st = { last: 0 }; const t0 = Date.parse('2026-10-23T10:00:00Z'); const focus = { remainingMin: 20, task: 'Rapor' };
  assert.equal(W.focusCheck({ app: 'chrome', title: 'YouTube - Google Chrome' }, { now: t0, state: st, focus: null, mode: 'normal' }), null, 'odak yokken susar');
  const m = W.focusCheck({ app: 'chrome', title: 'YouTube - Google Chrome' }, { now: t0, state: st, focus }); assert.match(m, /20 dk kaldı: Rapor.*YouTube.*mola/);
  assert.equal(W.focusCheck({ app: 'chrome', title: 'Reddit' }, { now: t0 + 5 * 60e3, state: st, focus }), null);
  assert.ok(W.focusCheck({ app: 'chrome', title: 'Reddit' }, { now: t0 + 16 * 60e3, state: st, focus: false, mode: 'focus' }), 'odak kipi de sayilir');
  assert.equal(W.focusCheck({ app: 'Code', title: 'app.js' }, { now: t0 + 60 * 60e3, state: st, focus }), null);
});

const row = (h, m, app, title) => ({ ts: `2026-10-${String(h.d || 20).padStart(2, '0')} ${String(h.h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`, app, title });
test('odak makbuzu ve verimli saatler: ardisik ayni is uygulamasi derin sayilir; dagitici ayri; az veride sonuc yok', () => {
  const rows = [row({ h: 9 }, 0, 'Code', 'a'), row({ h: 9 }, 5, 'Code', 'a'), row({ h: 9 }, 10, 'Code', 'b'), row({ h: 9 }, 15, 'chrome', 'YouTube'), row({ h: 9 }, 20, 'WINWORD', 'r'), row({ h: 9 }, 25, 'Code', '[gizli]')];
  const d = W.dayReport(rows); assert.equal(d.workMin, 20); assert.equal(d.distractMin, 5); assert.deepEqual(d.bestBlock, { app: 'Code', min: 15 }); assert.deepEqual(d.top, ['youtube 5 dk']);
  const many = []; for (let d2 = 10; d2 < 20; d2++) for (let i = 0; i < 6; i++) { many.push(row({ d: d2, h: 10 }, i * 5, 'Code', 'x')); many.push(row({ d: d2, h: 15 }, i * 5, i % 2 ? 'chrome' : 'Slack', 'y')); }
  many.sort((a, b) => a.ts.localeCompare(b.ts));
  const p = W.peakHours(many); assert.equal(p.from, 10); assert.equal(p.to, 11);
  assert.equal(W.peakHours(rows), null, 'en az 24 ornek');
});

test('baglanti: ops ornegi odak bekcisini kill switch disinda cagirir; proaktif kartlarda; kart turleri kayitli', () => {
  const ops = fs.readFileSync(path.join(__dirname, '..', 'services', 'ops.js'), 'utf8'); assert.match(ops, /killed\(\) \? null : require\('\.\/operator\/work-rhythm'\)\.focusCheck/);
  const S = fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'suggestions.js'), 'utf8'); assert.match(S, /'focus_day', 'peak_hours'/);
  assert.ok(Array.isArray(W.cards({ now: new Date('2026-10-26T19:00:00') })));
});
