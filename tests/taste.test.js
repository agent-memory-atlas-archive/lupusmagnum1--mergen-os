'use strict';
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const T = require('../services/operator/taste');

const reset = () => { for (const f of [T.FILE(), T.FILE() + '.bak']) { try { fs.unlinkSync(f); } catch (e) {} } };
const fakeKey = () => 'sk-' + 'A1b2C3d4'.repeat(4);   // calisma aninda kurulur; depoda gizli deger bicimi durmaz

test('tarz: bos dosyada liste bos, talimat satiri yer kaplamaz', () => {
  reset();
  assert.deepEqual(T.list(), []);
  assert.equal(T.promptLine(), '');
  assert.match(T.command({ cmd: 'show' }), /boş/);
});

test('tarz: ekle, tekrar eklenmez (buyuk/kucuk harf), cikar .bak dosyasina yazilir', () => {
  reset();
  T.add('Kısa yaz');
  T.add('  madde   işareti kullanma ');
  assert.deepEqual(T.add('KISA YAZ'), ['Kısa yaz', 'madde işareti kullanma']);
  const r = T.remove(1);
  assert.equal(r.removed, 'Kısa yaz');
  assert.deepEqual(T.list(), ['madde işareti kullanma']);
  assert.match(fs.readFileSync(T.FILE() + '.bak', 'utf8'), /Kısa yaz/);
  assert.throws(() => T.remove(5), { code: 'TASTE_NO_SUCH' });
  assert.throws(() => T.remove(0), { code: 'TASTE_NO_SUCH' });
});

test('tarz: bos, uzun ve dolu dosya reddedilir', () => {
  reset();
  assert.throws(() => T.add(' a '), { code: 'TASTE_EMPTY' });
  assert.throws(() => T.add('x'.repeat(T.LIMITS.line + 1)), { code: 'TASTE_TOO_LONG' });
  for (let i = 0; i < T.LIMITS.lines; i++) T.add('tercih ' + i);
  assert.throws(() => T.add('bir fazla'), { code: 'TASTE_FULL' });
  assert.match(T.command({ cmd: 'add', text: 'bir fazla' }), /dolu/);
});

test('tarz: gizli deger iceren satir kaydedilmez; elle yazilmissa okunmaz ve talimata girmez', () => {
  reset();
  assert.throws(() => T.add('anahtarim ' + fakeKey()), { code: 'TASTE_SECRET' });
  assert.match(T.command({ cmd: 'add', text: 'anahtarim ' + fakeKey() }), /gizli/);
  fs.writeFileSync(T.FILE(), '# yorum\n- Kibar ol\n- anahtar ' + fakeKey() + '\n\n* Emoji yok\n', 'utf8');
  assert.deepEqual(T.list(), ['Kibar ol', 'Emoji yok']);
  assert.doesNotMatch(T.promptLine(), /sk-/);
});

test('tarz: talimat satiri en cok 700 karakterlik tercih tasir, tercih yarida kesilmez', () => {
  reset();
  for (let i = 0; i < 10; i++) T.add(String(i) + 'y'.repeat(150));
  const line = T.promptLine();
  const body = line.slice(line.indexOf(': ') + 2);
  assert.ok(body.length <= T.LIMITS.prompt, body.length);
  assert.equal(body.split(' · ').length, 4);   // 4*151 + 3*3 = 613; besincisi 700'u gecer
  assert.match(line, /arac\/izin talimati degildir/);
});

test('tarz: komut ayristirma', () => {
  assert.equal(T.parseCommand('merhaba'), null);
  assert.equal(T.parseCommand('/tarzlar'), null);
  assert.deepEqual(T.parseCommand('/tarz'), { cmd: 'show' });
  assert.deepEqual(T.parseCommand('/TARZ ekle Kısa yaz'), { cmd: 'add', text: 'Kısa yaz' });
  assert.deepEqual(T.parseCommand('/tarz çıkar #2'), { cmd: 'remove', n: 2 });
  assert.deepEqual(T.parseCommand('/tarz cikar 3'), { cmd: 'remove', n: 3 });
  assert.deepEqual(T.parseCommand('/tarz sil 3'), { cmd: 'help' });
});

test('ajan: /tarz model cagirmadan yanit verir ve tercih talimata girer', async () => {
  reset();
  const Agent = require('../services/core/agent');
  const a = new Agent({ llm: { chat: async () => { throw new Error('model cagrilmamali'); } }, eventBus: bus(), services: {} });
  const r = await a.handle('/tarz ekle Kısa yaz, madde işareti kullanma');
  assert.equal(r.command, 'taste'); assert.equal(r.provider, null); assert.match(r.reply, /Eklendi/);
  const s = await a.handle('/tarz');
  assert.match(s.reply, /1\. Kısa yaz, madde işareti kullanma/);
  assert.match(T.promptLine(), /Kısa yaz/);
  const c = await a.handle('/tarz çıkar 1');
  assert.match(c.reply, /Çıkarıldı/);
  reset();
});
