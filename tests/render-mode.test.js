// Yerel render modu: ayar, gunluk tavan, calisan render kurali, rezervasyonun yeniden acilmasi, HUD ve matris baglantisi.
// Gercek seslendirme, render, ffmpeg veya ag YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const RM = require('../services/video/render-mode');
const M = require('../services/capability-matrix');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { let v = null; const log = []; return { get: () => (v ? JSON.parse(JSON.stringify(v)) : null), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: (a, d) => log.push(a + ' ' + d), log }; };

test('ayar: varsayilan kapali; acma/kapama denetim kaydi yazar; tavan sinirlari', () => {
  const s = mem(); RM.useStore(s); assert.equal(RM.enabled(), false); assert.equal(RM.canStart(), false); assert.deepEqual([RM.status().enabled, RM.status().remainingToday, RM.status().dailyLimit], [false, 0, 6]);
  const on = RM.set({ enabled: true }); assert.deepEqual([on.enabled, on.dailyLimit, on.remainingToday, on.everyRenderNeedsApproval, on.codeGatesStayClosed], [true, 6, 6, true, true]);
  for (const bad of [0, 21, 2.5, 'x']) assert.throws(() => RM.set({ enabled: true, dailyLimit: bad }), /RENDER_MODE_LIMIT_INVALID/, String(bad));
  assert.equal(RM.set({ enabled: true, dailyLimit: 20 }).dailyLimit, 20); assert.equal(RM.set({ enabled: false }).enabled, false); assert.equal(RM.canStart(), false);
  assert.ok(s.log.some(l => l.startsWith('local_render_mode:enable')) && s.log.some(l => l.startsWith('local_render_mode:disable')));
});

test('baslatma kurali: gunluk tavan, gun degisimi, calisan render ve kill switch', () => {
  RM.useStore(mem()); RM.set({ enabled: true, dailyLimit: 2 }); const d1 = new Date('2026-10-09T10:00:00'), d2 = new Date('2026-10-10T08:00:00');
  assert.equal(RM.canStart({ now: d1 }), true); assert.equal(RM.canStart({ now: d1, running: true }), false, 'calisan render varken yenisi baslamaz'); assert.equal(RM.canStart({ now: d1, killed: true }), false);
  assert.equal(RM.noteStart({ now: d1 }), 1); assert.equal(RM.noteStart({ now: d1 }), 2); assert.equal(RM.canStart({ now: d1 }), false, 'tavan doldu'); assert.equal(RM.status({ now: d1 }).remainingToday, 0);
  assert.equal(RM.canStart({ now: d2 }), true, 'yeni gun'); assert.equal(RM.usedToday(d2), 0);
});

// Eski deneme hattinin rezervasyon testi 2026-10-17'de modulle kaldirildi.
test('baglanti: HUD ve matris; genel render kapisi acik, eski deneme hatti yok; ajana ayar araci yok', () => {
  assert.match(src('services/video/render-gate.js'), /const REAL_RENDER_ENABLED = true;/);
  for (const f of ['services/video/canary-tool.js', 'services/video/canary-execution-adapter.js', 'studio/canary_bridge.py']) assert.equal(fs.existsSync(path.join(__dirname, '..', f)), false, 'eski deneme hatti silindi: ' + f);
  const routes = src('services/hud/routes-ops.js'); const i = routes.indexOf(".add('POST', '/api/render-mode'"); assert.ok(i > 0); assert.ok(routes.slice(i, routes.indexOf('.add(', i + 10)).includes('{ local: true }'));
  assert.equal(Object.keys(require('../services/core/tools').byName).some(n => /render_mode/.test(n)), false);
  assert.equal(M.build({ kokoro: true, ffprobe: true, renderMode: { enabled: true, remainingToday: 2 } }).rows.find(r => r.id === 'canary'), undefined, 'matriste canary satiri yok (2026-10-17)');
  assert.ok(src('apps/hud/permissions.html').includes("fetch('/api/render-mode'"));
});
