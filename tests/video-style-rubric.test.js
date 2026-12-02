'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../services/video/style-rubric');
const CA = require('../services/video/code-anim');

const GOOD = '<svg viewBox="0 0 1080 1920" width="100%" height="100%"><style>:root{--bg:#080c14;--accent:#28d9ec}@keyframes p{from{opacity:0}to{opacity:1}} .a{animation:p 2s ease-in-out infinite}</style>' +
  '<rect width="1080" height="1920" fill="var(--bg)"/><text class="a" x="540" y="900" text-anchor="middle" fill="#ffffff" font-size="80">MERGEN</text></svg>';

test('rubric.json: kaynak ve lisans dolu, bes denetim', () => {
  const r = R.rubric();
  assert.strictEqual(r.source.license, 'MIT');
  assert.match(r.source.commit, /^[0-9a-f]{40}$/);
  assert.deepStrictEqual(r.checks.map(c => c.id), ['canvas', 'animated', 'timing', 'contrast', 'text_fit', 'transform_conflict']);
});

test('iyi SVG tum denetimlerden gecer', () => {
  const q = R.check(GOOD, { aspect: '9:16', duration: 6 });
  assert.deepStrictEqual(q.failed, []);
  assert.strictEqual(q.score, 1);
});

test('kotu SVG: tuval, hareket, sure, kontrast, tasma yakalanir', () => {
  const bad = '<svg viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#080c14"/>' +
    '<circle r="5"><animate attributeName="r" dur="9s" values="1;5"/></circle>' +
    '<text x="1000" y="500" fill="#101820" font-size="120">BU COK UZUN BIR BASLIK METNI</text></svg>';
  const ids = R.check(bad, { aspect: '9:16', duration: 6 }).failed.map(f => f.id);
  assert.ok(ids.includes('canvas')); assert.ok(ids.includes('timing')); assert.ok(ids.includes('contrast')); assert.ok(ids.includes('text_fit'));
  assert.ok(R.check('<svg viewBox="0 0 1080 1920"></svg>').failed.some(f => f.id === 'animated'));
  assert.match(R.fixMessage({ failed: [{ id: 'contrast', detail: 'x' }] }), /\[contrast\] x/);
  assert.strictEqual(R.fixMessage({ failed: [] }), '');
});

const BAD_Q = '<svg viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="#080c14"/><text x="540" y="900" text-anchor="middle" fill="#0a0e16" font-size="60">GIZLI</text><animate dur="2s"/></svg>';

test('stil secilince kalite turu bir kez duzeltme ister; stilsizde tur yok', async () => {
  let n = 0; const sys = [], last = [];
  const l = { chat: async ({ system, messages }) => { n++; sys.push(system); last.push(messages[messages.length - 1].content); return { text: n === 1 ? BAD_Q : GOOD }; } };
  const r = await CA.generateCodeAnim('baslik', { llm: l, style: 'lemo-swiss-motion', maxRetries: 1 });
  assert.strictEqual(n, 2);
  assert.match(last[1], /failed these quality checks.*\[contrast\]/);
  assert.deepStrictEqual(r.quality.failed, []);

  n = 0; const l2 = { chat: async () => { n++; return { text: BAD_Q }; } };
  const r2 = await CA.generateCodeAnim('baslik', { llm: l2, maxRetries: 1 });
  assert.strictEqual(n, 1, 'stilsiz uretimde ek tur yok (eski davranis)');
  assert.ok(r2.ok); assert.ok(r2.quality.failed.length);
});

test('kalite turu guvenlik denetimini gecemezse onceki gecerli kod kullanilir', async () => {
  let n = 0;
  const l = { chat: async () => { n++; return { text: n === 1 ? BAD_Q : '<svg viewBox="0 0 1080 1920"><script src="https://x.example/a.js"></script></svg>' }; } };
  const r = await CA.generateCodeAnim('baslik', { llm: l, style: 'lemo-swiss-motion', maxRetries: 1 });
  assert.ok(r.ok);
  assert.strictEqual(r.code, BAD_Q);
});

test('transform cakismasi: CSS transform animasyonu transform ozniteligini ezerse yakalanir', () => {
  const bad = '<svg viewBox="0 0 1080 1920"><style>@keyframes s{0%{transform:translateX(-40px)}100%{transform:translateX(0)}} .c{animation:s 1s ease-out forwards}</style><g class="c" transform="translate(300 500)"><rect width="10" height="10"/></g></svg>';
  assert.ok(R.check(bad).failed.some(f => f.id === 'transform_conflict'));
  const ok = bad.replace('<g class="c" transform="translate(300 500)">', '<g transform="translate(300 500)"><g class="c">').replace('</g></svg>', '</g></g></svg>');
  assert.ok(!R.check(ok).failed.some(f => f.id === 'transform_conflict'));
});
