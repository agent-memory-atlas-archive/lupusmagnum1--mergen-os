'use strict';
// Hizli yol: icerigi belli "unut" istegi modele gitmez (canli deneme 2026-11-09: model arac cagirmadan "silindi" dedi).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../services/operator/forget-quick');

test('forget-quick: icerikli ve numarali istek yakalanir; yalin "bunu unut" ve "unutma" modele kalir', () => {
  const a = Q.intent('Hafızanda en sevdiğim test rengi turkuaz diye bir bilgi var, bunu unut.');
  assert.deepStrictEqual(a.words, ['sevdigim', 'test', 'rengi', 'turkuaz']);
  assert.strictEqual(Q.intent("#24'ü unut").id, 24);
  assert.strictEqual(Q.intent('24 numaralı kaydı unut').id, 24);
  for (const s of ['bunu unut', 'Bunu unut lütfen', 'yarın toplantıyı unutma', 'şifremi unuttum', 'merhaba', '']) assert.strictEqual(Q.intent(s), null, s);
});

test('forget-quick: tek guclu eslesme unutulur; zayif eslesme unutulmaz; coklu eslesmede sorulur', async () => {
  const mk = list => { const calls = []; return { calls, runTool: async (n, a) => { calls.push([n, a]); return n === 'memory_search' ? JSON.stringify(list) : 'Unutuldu: 1 kayit (#' + a.id + ').'; } }; };
  const it = Q.intent('en sevdiğim test rengi turkuaz bilgisini unut');
  const one = mk([{ id: 24, text: 'Kullanıcının canlı deneme için en sevdiği test rengi: turkuaz' }, { id: 7, text: 'Kullanıcı kahveyi şekersiz sever' }]);
  const r = await Q.quick(it, one);
  assert.ok(r.ok && /#24/.test(r.reply)); assert.deepStrictEqual(one.calls.map(c => c[0]), ['memory_search', 'memory_forget']); assert.strictEqual(one.calls[1][1].id, 24);
  const weak = mk([{ id: 7, text: 'Kullanıcı kahveyi şekersiz sever' }]);
  const r2 = await Q.quick(it, weak);
  assert.ok(!r2.ok && /bulamadım/.test(r2.reply)); assert.ok(!weak.calls.some(c => c[0] === 'memory_forget'), 'zayif eslesme unutulmaz');
  const many = mk([{ id: 24, text: 'en sevdiği test rengi turkuaz' }, { id: 25, text: 'test için sevdiği renk turkuaz, ikinci' }]);
  const r3 = await Q.quick(it, many);
  assert.ok(!r3.ok && /#24/.test(r3.reply) && /#25/.test(r3.reply)); assert.ok(!many.calls.some(c => c[0] === 'memory_forget'));
  const byId = mk([]);
  assert.ok((await Q.quick({ kind: 'forget', id: 24 }, byId)).ok);
});
