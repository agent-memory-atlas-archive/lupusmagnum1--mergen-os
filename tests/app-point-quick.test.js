'use strict';
// Hizli yol: "X'te Y nerede goster" modele gitmez; app_open + screen_read {point} (canli deneme 2026-11-09: screen_look'a gidiyordu).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../services/operator/app-point-quick');

test('app-point-quick: gundelik uygulamada oge yakalanir', () => {
  const a = Q.intent("Not Defteri'nde kaydet nerede, bana göster");
  assert.deepStrictEqual({ app: a.app, window: a.window, item: a.item, fileMenu: a.fileMenu }, { app: 'notepad', window: 'Not Defteri', item: 'kaydet', fileMenu: true });
  assert.strictEqual(Q.intent("Paint'te fırça düğmesi nerede?").item, 'fırça');
  const c = Q.intent('Hesap Makinesinde karekök tuşu nerede göster');
  assert.strictEqual(c.app, 'calc'); assert.strictEqual(c.item, 'karekök'); assert.strictEqual(c.fileMenu, false);
});

test('app-point-quick: dosya aramasi, baska uygulama ve belirsiz cumle modele kalir', () => {
  for (const s of [
    "Not Defteri'nde kaydettiğim dosya nerede",
    'Chrome\'da ayarlar nerede',
    'Not Defteri nerede',
    "Not Defteri'nde kaydet göster",
    '',
  ]) assert.strictEqual(Q.intent(s), null, s);
});

test('app-point-quick: once oge, bulunamazsa Dosya menusu gosterilir; tiklama yok', async () => {
  const calls = [];
  const agent = { runTool: async (n, a) => { calls.push([n, a]); if (n !== 'screen_read') return 'ok';
    return JSON.stringify(a.point === 'Dosya' ? { tutor: { pointed: { name: 'Dosya' } } } : { tutor: { pointed: null, error: 'bulunamadi' } }); } };
  const r = await Q.quick(Q.intent("Not Defteri'nde kaydet nerede göster"), agent, { wait: async () => {} });
  assert.deepStrictEqual(calls.map(c => c[0]), ['app_open', 'screen_read', 'screen_read']);
  assert.strictEqual(calls[1][1].point, 'Kaydet'); assert.strictEqual(calls[2][1].point, 'Dosya');
  assert.ok(r.ok && /Dosya menüsünde/.test(r.reply) && /Ctrl\+S/.test(r.reply));
  assert.ok(!calls.some(c => /click|type|screen_look/.test(c[0])), 'tiklama/yazma/bulut yok');
  const none = { runTool: async n => (n === 'screen_read' ? JSON.stringify({ tutor: { pointed: null, error: 'yok' } }) : 'ok') };
  const r2 = await Q.quick(Q.intent('Hesap Makinesinde karekök nerede göster'), none, { wait: async () => {} });
  assert.ok(!r2.ok && /bulunamadı/.test(r2.reply));
});
