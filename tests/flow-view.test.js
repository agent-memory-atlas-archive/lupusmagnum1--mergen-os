'use strict';
// J6: Salt-okunur workflow akis gorunumu (apps/hud/assets/hud-flow-view.js + store.html).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const FV = require('../apps/hud/assets/hud-flow-view');

test('J6: render tum adim turlerini ve durumlarini salt-okunur sema olarak cizer', () => {
  const html = FV.render({
    title: 'Haftalık Takip',
    status: 'paused',
    trigger: { kind: 'schedule', title: 'Pazartesi 09:00' },
    tainted: true,
    changed: false,
    steps: [
      { n: 1, id: 'tara', type: 'tool', tool: 'biz_followups_due', state: 'ok', output: '3 takip bulundu' },
      { n: 2, id: 'ozetle', type: 'ai', state: 'ok', when: '{{tara}} != ""', output: 'Özet hazır' },
      { n: 3, id: 'onay', type: 'approve', state: 'waiting', note: 'Onay #42 bekliyor' },
      { n: 4, id: 'bitis', type: 'stop', state: 'not run' },
    ],
  });

  assert.ok(html.includes('Akış şeması (salt-okunur)'));
  assert.ok(html.includes('data-mfv-node="trigger"'));
  assert.ok(html.includes('Pazartesi 09:00'));
  assert.ok(html.includes('biz_followups_due'));
  assert.ok(html.includes('AI adımı'));
  assert.ok(html.includes('onay durağı'));
  assert.ok(html.includes('erken bitiş'));
  assert.ok(html.includes('onay bekliyor'));
  assert.ok(html.includes('dış içerik'));
  assert.ok(html.includes('3 takip bulundu'));
  assert.equal(FV.render(null), '');
  assert.equal(FV.render({}), '');
});

test('J6: XSS kacisi, salt-okunurluk ve tema belirtecleri (sabit renk/duzenleme yok)', () => {
  const html = FV.render({
    title: '<script>alert(1)</script>',
    status: 'failed',
    trigger: { kind: 'webhook', title: '<img src=x onerror=alert(2)>' },
    steps: [
      { n: 1, id: '<b>bad</b>', type: 'tool', tool: 'x', state: 'failed', note: '"><svg onload=1>', output: '<script>evil()</script>' },
    ],
  });

  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img '));
  assert.ok(!html.includes('<svg '));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const src = fs.readFileSync(path.join(ROOT, 'apps', 'hud', 'assets', 'hud-flow-view.js'), 'utf8');
  assert.doesNotMatch(src, /<input|<textarea|<form|contenteditable|draggable|fetch\(|localStorage|alert\(|confirm\(|prompt\(/i, 'duzenlenebilir tuval veya mutasyon yok');
  assert.doesNotMatch(FV.STYLE_CSS, /#[0-9a-f]{3,8}\b/i, 'sabit hex renk kodu yok; yalniz tema belirtecleri');
});

test('J6: store.html hud-flow-view.js yukler ve run-detail icinde cagirir', () => {
  const store = fs.readFileSync(path.join(ROOT, 'apps', 'hud', 'store.html'), 'utf8');
  assert.ok(store.includes('/assets/hud-flow-view.js'));
  assert.ok(store.includes('MergenFlowView.render(d)'));
  assert.ok(store.includes("interrupted:'yarıda kaldı'"));
});
