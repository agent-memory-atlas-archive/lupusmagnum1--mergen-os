'use strict';
// Hizli yol: "Not Defteri'ne sunu yaz: ..." modele gitmez; app_open + ui_type runTool ile (canli deneme 2026-11-09).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../services/operator/app-type-quick');

test('app-type-quick: kesin kalip Not Defteri + metin yakalanir', () => {
  const a = Q.intent("Not Defteri'ni aç ve şunu yaz: Mergen canlı deneme 9 Kasım");
  assert.deepStrictEqual({ app: a.app, window: a.window, text: a.text }, { app: 'notepad', window: 'Not Defteri', text: 'Mergen canlı deneme 9 Kasım' });
  assert.strictEqual(Q.intent('not defterine "merhaba dünya" yaz').text, 'merhaba dünya');
  assert.strictEqual(Q.intent('Notepad’e şunu yazar mısın: alışveriş listesi').text, 'alışveriş listesi');
});

test('app-type-quick: Mergen notu, belirsiz ya da metinsiz cumle modele kalir', () => {
  for (const s of [
    'not al: süt al',
    'notlarıma ekle: yarın toplantı',
    "Not Defteri'ni aç",
    'not defterine bir şeyler yaz',
    'yazdığım not defteri nerede: masaüstünde mi',
    'Word\'e şunu yaz: merhaba',
    "Not Defteri'ne şunu yaz: a\nb",
    '',
  ]) assert.strictEqual(Q.intent(s), null, s);
  assert.strictEqual(Q.intent('not defterine yaz: ' + 'x'.repeat(2001)), null);
});

test('app-type-quick: araclar runTool uzerinden sirayla cagrilir; yazma hatasi acikca soylenir', async () => {
  const calls = [];
  const agent = { runTool: async (n, a) => { calls.push([n, a]); return n === 'ui_type' ? 'Yazildi.' : 'Acildi: notepad'; } };
  const it = Q.intent("Not Defteri'ne şunu yaz: deneme");
  const r = await Q.quick(it, agent, { wait: async () => {} });
  assert.deepStrictEqual(calls.map(c => c[0]), ['app_open', 'ui_type']);
  assert.strictEqual(calls[1][1].text, 'deneme');
  assert.ok(r.ok && /yazdım/.test(r.reply));
  const bad = { runTool: async n => (n === 'ui_type' ? 'HATA: alan bulunamadi' : 'ok') };
  const r2 = await Q.quick(it, bad, { wait: async () => {} });
  assert.ok(!r2.ok && /yazamadım/.test(r2.reply));
});
