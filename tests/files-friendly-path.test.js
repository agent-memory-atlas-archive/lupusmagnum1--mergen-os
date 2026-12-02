'use strict';
// Canli tur 4: "masaustume dosya olustur" isteginde model kullanici klasorunu uydurdu ve yanlis araci secti;
// onay karti yanlis yolla dustu, onaylaninca basarisiz oldu. Yol artik onaydan ONCE cozulur ve gecersiz hedef kart dusmeden reddedilir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const F = require('../services/operator/files');
const P = require('../services/core/paths');
const { byName } = require('../services/core/tools');

test('files.friendly: klasor adi, ~ ve uydurma kullanici klasoru gercek klasore cevrilir; baska yol aynen kalir', () => {
  const desk = P.userFolder('Desktop');
  assert.equal(F.friendly('Masaüstü/a.txt'), path.join(desk, 'a.txt'));
  assert.equal(F.friendly('desktop/alt/a.txt'), path.join(desk, 'alt', 'a.txt'));
  assert.equal(F.friendly('Belgeler/a.txt'), path.join(P.userFolder('Documents'), 'a.txt'));
  assert.equal(F.friendly('İndirilenler/a.pdf'), path.join(P.userFolder('Downloads'), 'a.pdf'));
  assert.equal(F.friendly('~/a.txt'), path.join(os.homedir(), 'a.txt'));
  if (process.platform === 'win32') {
    assert.equal(F.friendly('C:/Users/Boyle-Biri-Yok-9x7/Desktop/a.txt'), path.join(desk, 'a.txt'), 'olmayan kullanici klasoru: model tahmini');
    assert.equal(F.friendly('C:/Users/Public/Desktop/a.txt'), 'C:/Users/Public/Desktop/a.txt', 'var olan baska kullanici klasoru degismez');
    assert.equal(F.friendly('D:/x/y.txt'), 'D:/x/y.txt');
  }
  assert.equal(F.friendly('notlar/a.txt'), 'notlar/a.txt');
  assert.equal(F.friendly(''), '');
});

test('files.prepare: yasak ve gecersiz hedef onay kuyruguna girmeden reddedilir; gecerli yol cozulmus doner', { skip: process.platform !== 'win32' }, () => {
  assert.throws(() => F.prepare({ action: 'write', path: 'C:/Windows/System32/x.txt' }), e => /^FILE_/.test(e.code));
  assert.throws(() => F.prepare({ action: 'sil', path: 'Masaüstü/a.txt' }), e => e.code === 'FILE_ACTION_INVALID');
  assert.throws(() => F.prepare({ action: 'write', path: 'Masaüstü/.env' }), e => /^FILE_/.test(e.code));
  assert.equal(F.prepare({ action: 'write', path: 'Masaüstü/a.txt', content: 'x' }).path, path.join(P.userFolder('Desktop'), 'a.txt'));
});

test('arac kaydi: file_change ve file_write onay oncesi hazirlik tasir; file_write calisma alani disini kart dusmeden reddeder', () => {
  assert.equal(typeof byName.file_change.prepare, 'function');
  assert.throws(() => byName.file_write.prepare({ path: 'C:/Users/Kullanici/Desktop/a.txt', content: 'x' }), /file_change/);
  assert.deepEqual(byName.file_write.prepare({ path: 'notlar/a.txt', content: 'x' }), { path: 'notlar/a.txt', content: 'x' });
  const ag = require('fs').readFileSync(path.join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(ag, /typeof tdef\.prepare === 'function'\) args = tdef\.prepare\(/);
  assert.match(ag, /onay kuyruguna GIRMEDI/);
  assert.match(require('fs').readFileSync(path.join(__dirname, '..', 'services', 'crew.js'), 'utf8'), /NOT queued, nothing was done/);
});

test('files.whereOf: kullanici klasorundeki yol icin klasor adi; baska yol icin null (file_change sonucu klasoru acik soyler)', () => {
  assert.equal(F.whereOf(path.join(P.userFolder('Desktop'), 'a.txt')), 'Masaüstü');
  assert.equal(F.whereOf(path.join(P.userFolder('Documents'), 'alt', 'a.txt')), 'Belgeler');
  assert.equal(F.whereOf(F.friendly('İndirilenler/a.pdf')), 'İndirilenler');
  assert.equal(F.whereOf(path.join(require('os').tmpdir(), 'a.txt')), null);
  assert.equal(F.whereOf(''), null);
});
