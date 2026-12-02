'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert');
const swallow = require('../services/core/swallow');

function capture(fn) {
  const saved = { t: process.env.MERGEN_TEST_MODE, c: process.env.NODE_TEST_CONTEXT, w: console.warn };
  delete process.env.MERGEN_TEST_MODE; delete process.env.NODE_TEST_CONTEXT;
  const out = []; console.warn = (...a) => out.push(a.join(' '));
  try { fn(); } finally {
    console.warn = saved.w;
    if (saved.t !== undefined) process.env.MERGEN_TEST_MODE = saved.t;
    if (saved.c !== undefined) process.env.NODE_TEST_CONTEXT = saved.c;
  }
  return out;
}

test('swallow: ayni yer pencerede bir kez yazar, farkli yer ayrica yazar', () => {
  swallow._reset();
  const out = capture(() => { swallow('a:1', new Error('x')); swallow('a:1', new Error('y')); swallow('b:2', new Error('z')); });
  assert.strictEqual(out.length, 2);
  assert.match(out[0], /\[YUTULAN HATA\] a:1: x/);
});

test('swallow: gizli deger gunluge gecmez', () => {
  swallow._reset();
  const key = 'sk-' + 'A'.repeat(40);
  const out = capture(() => swallow('k:1', new Error('anahtar ' + key)));
  assert.strictEqual(out.length, 1);
  assert.ok(!out[0].includes(key), out[0]);
});

test('swallow: testte sessiz; tuhaf girdide hata firlatmaz', () => {
  swallow._reset();
  const w = console.warn; let n = 0; console.warn = () => { n++; };
  try { swallow('t:1', new Error('x')); swallow(undefined, null); swallow('t:2', { get message() { throw new Error('boom'); } }); } finally { console.warn = w; }
  assert.strictEqual(n, 0);
  assert.doesNotThrow(() => capture(() => swallow('t:3', { get message() { throw new Error('boom'); } })));
});
