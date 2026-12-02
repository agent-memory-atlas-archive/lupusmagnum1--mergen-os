// HUD klavye kisayollari (saf durum makinesi) ve workflow maliyeti cubuk grafigi. DOM, ag veya surec YOK.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const K = require('../apps/hud/assets/hud-keys.js');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ev = (key, o = {}) => ({ key, ctrl: false, alt: false, meta: false, typing: false, now: 1000, ...o });

test('kisayollar: g + harf dogru sayfaya gider; ? yardim; Esc kapatir', () => {
  const want = { c: '/capabilities', a: '/activation', o: '/operations', p: '/approvals', w: '/workflow-cost' };
  assert.deepEqual(Object.fromEntries(Object.entries(K.MAP).map(([k, v]) => [k, v[0]])), want);
  for (const [k, p] of Object.entries(want)) { const a = K.step({ armedAt: null }, ev('g')); assert.equal(a.action, null); assert.deepEqual(K.step(a.state, ev(k, { now: 1200 })).action, { type: 'go', path: p }); }
  assert.deepEqual(K.step(K.step({ armedAt: null }, ev('G')).state, ev('C', { now: 1100 })).action, { type: 'go', path: '/capabilities' }, 'buyuk harf');
  assert.deepEqual(K.step({ armedAt: null }, ev('?')).action, { type: 'help' }); assert.deepEqual(K.step({ armedAt: 900 }, ev('Escape')).action, { type: 'close' });
});

test('catisma: yazi alaninda, degistirici tusla, sure dolunca veya bilinmeyen harfte eylem yok', () => {
  const armed = K.step({ armedAt: null }, ev('g')).state;
  assert.equal(K.step(armed, ev('c', { typing: true })).action, null); assert.equal(K.step({ armedAt: null }, ev('?', { typing: true })).action, null);
  for (const m of ['ctrl', 'alt', 'meta']) assert.equal(K.step(armed, ev('c', { [m]: true })).action, null, m);
  assert.equal(K.step(armed, ev('c', { now: 1000 + K.WINDOW_MS + 1 })).action, null, 'sure doldu'); assert.equal(K.step(armed, ev('x', { now: 1100 })).action, null);
  assert.equal(K.step({ armedAt: null }, ev('c')).action, null, 'g olmadan harf'); assert.deepEqual(K.step(K.step(armed, ev('x', { now: 1100 })).state, ev('c', { now: 1200 })).action, null, 'yanlis harf durumu sifirlar');
  assert.equal(K.isTyping({ nodeName: 'INPUT' }), true); assert.equal(K.isTyping({ nodeName: 'textarea' }), true); assert.equal(K.isTyping({ nodeName: 'SELECT' }), true); assert.equal(K.isTyping({ nodeName: 'DIV', isContentEditable: true }), true); assert.equal(K.isTyping({ nodeName: 'BUTTON' }), false); assert.equal(K.isTyping(null), false);
});

test('betik yalniz gezinir: ag istegi, form gonderimi veya onay yok; ilgili sayfalara yuklu; hedef route lar var', () => {
  const js = src('apps/hud/assets/hud-keys.js').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|\.submit\(|sendBeacon|localStorage|innerHTML/);
  for (const p of ['index', 'capabilities', 'activation', 'insights']) assert.equal((src('apps/hud/' + p + '.html').match(/<script src="\/assets\/hud-keys\.js"><\/script>/g) || []).length, 1, p);
  const routes = src('services/hud/routes-ops.js') + src('services/hud-server.js') + fs.readdirSync(path.join(__dirname, '..', 'services', 'hud')).map(f => src('services/hud/' + f)).join('');
  for (const v of Object.values(K.MAP)) assert.ok(routes.includes("'" + v[0] + "'"), v[0]);
  const I = require('../apps/hud/assets/hud-i18n.js'); for (const k of ['Keyboard shortcuts', 'Press Esc to close']) { assert.notEqual(I.t(k, 'tr'), k); assert.notEqual(I.t(k, 'ar'), k); }
});

test('workflow maliyeti grafigi: SVG, kutuphane yok, veri yoksa cizilmez, ipucu metni kacislidir', () => {
  const page = src('apps/hud/insights.html'); assert.ok(page.includes('function chart(rows)')); assert.ok(page.includes('chart(WC.rows)+')); assert.ok(page.includes("filter(r=>r.estCostUSD>0); if(!top.length) return '';"));
  assert.ok(page.includes('<title>${esc(')); assert.doesNotMatch(page, /cdn\.|chart\.js|d3\.|<script src="http/i); assert.doesNotMatch(page, /method\s*:|<button|<form|setInterval/);
});
