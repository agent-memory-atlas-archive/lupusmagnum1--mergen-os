// Mergen OS - Oz-onarim motoru (core/self-healing.js). Yan etkili modul testsizdi (2026-11-11 (17) (b)):
// arac argumani BICIM hatasiyla dusunce bir kez duzeltip yeniden dener ve dersi Deneyim Bankasi'na yazar. Yalniz salt-okunur araclarda (agent.js).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const SH = require('../services/core/self-healing');
const { db } = require('../services/core/db');

const spy = (impl) => { const calls = []; const fn = async (name, args) => { calls.push({ name, args }); return impl ? impl(name, args) : 'ok'; }; fn.calls = calls; return fn; };

test('JSON metni argumani nesneye cevrilip bir kez yeniden denenir, ders kaydedilir', async () => {
  const runner = spy(() => ({ rows: 3 }));
  const r = await SH.probe({ toolName: 'memory_search', args: { filter: '{"a":1}', q: 'x' }, error: new Error('Unexpected token in JSON'), runner });
  assert.equal(r.healed, true); assert.equal(r.remedyKey, 'ARG_FORMAT'); assert.deepEqual(r.result, { rows: 3 });
  assert.equal(runner.calls.length, 1); assert.deepEqual(runner.calls[0].args, { filter: { a: 1 }, q: 'x' });
  const row = db.prepare('SELECT * FROM experience_bank WHERE pattern = ?').get('memory_search_arg_format');
  assert.ok(row, 'ders yazildi'); assert.equal(row.source, 'self_healing');
});

test('"12" -> 12 tur duzeltmesi; sayi metne cevrilmez', async () => {
  const runner = spy();
  const r = await SH.probe({ toolName: 'list_x', args: { limit: '12', name: 'abc', n: 5 }, error: 'limit must be a number', runner });
  assert.equal(r.healed, true); assert.deepEqual(runner.calls[0].args, { limit: 12, name: 'abc', n: 5 });
});

test('eslesmeyen hata, degismeyen argumanlar, eksik runner: yeniden deneme yok', async () => {
  const runner = spy();
  assert.equal((await SH.probe({ toolName: 't', args: { a: 1 }, error: new Error('401 Unauthorized'), runner })).healed, false);
  assert.equal((await SH.probe({ toolName: 't', args: { a: 'metin' }, error: new Error('Unexpected token'), runner })).healed, false);   // degisiklik yok -> denenmez
  assert.equal((await SH.probe({ toolName: 't', args: {}, error: new Error('x') })).healed, false);
  assert.equal(runner.calls.length, 0);
});

test('yeniden deneme de duserse iyilesmedi doner, ders yazilmaz', async () => {
  const runner = spy(() => { throw new Error('yine olmadi'); });
  const err = new Error('expected integer');
  const r = await SH.probe({ toolName: 'fail_tool', args: { k: '3' }, error: err, runner });
  assert.equal(r.healed, false); assert.equal(r.error, err); assert.equal(runner.calls.length, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM experience_bank WHERE pattern LIKE ?').get('fail_tool%').n, 0);
});

test('Deneyim dosyasi test ortaminda gecici veri klasorune yazilir', () => {
  assert.ok(fs.existsSync(path.join(process.env.MERGEN_DATA_DIR, 'EXPERIENCE.md')));
});

test('sinir: agent.js oz-onarimi yalniz salt-okunur araclarda cagirir', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(src, /risk !== 'read' \? null : await selfHealing\.probe\(/);
});

test('MERGEN_TEST_MODE=1: yan etki kapisi self_healing probe denemesini engeller', () => {
  const { execFileSync } = require('child_process');
  const out = execFileSync(process.execPath, [
    '-e',
    `
    process.env.MERGEN_TEST_MODE = '1';
    const SH = require('./services/core/self-healing');
    let called = 0;
    SH.probe({
      toolName: 'memory_search',
      args: { filter: '{"a":1}' },
      error: new Error('Unexpected token in JSON'),
      runner: async () => { called++; return 'ok'; }
    }).then(r => console.log(JSON.stringify({ healed: r.healed, called })));
    `
  ], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, MERGEN_TEST_MODE: '1' }, encoding: 'utf8' });
  const parsed = JSON.parse(out.trim().split('\n').pop());
  assert.equal(parsed.healed, false);
  assert.equal(parsed.called, 0);
});
