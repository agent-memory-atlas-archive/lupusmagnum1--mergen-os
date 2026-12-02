// Sonra oku listesi (read-later/1, vizyon #6): modelsiz /oku, temiz adres, tekrar yok, okundu/arsiv, ozet yonergesi, pazar karti, telefon paylasimi.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const RL = require('../services/operator/read-later');
const fresh = () => RL.useDb(new DatabaseSync(':memory:'));

test('komut ayristirma: /oku, "sonra oku:", "read later:"; adressiz liste; adres yoksa kullanim', () => {
  assert.deepEqual(RL.parseCommand('/oku https://ornek.com/yazi?utm_source=x bunu oku'), { cmd: 'add', url: 'https://ornek.com/yazi?utm_source=x', note: 'bunu oku' });
  assert.equal(RL.parseCommand('sonra oku: https://a.b/c').cmd, 'add');
  assert.equal(RL.parseCommand('Read later: https://a.b/c').cmd, 'add');
  assert.deepEqual(RL.parseCommand('/oku'), { cmd: 'list' });
  assert.equal(RL.parseCommand('/oku sadece yazi').cmd, 'invalid');
  assert.equal(RL.parseCommand('bunu sonra okuyalım'), null);
  assert.equal(RL.parseCommand('/sonra rapor yaz'), null, '/sonra is komutu bozulmaz');
});

test('ekleme: izleme parametreleri ve kimlik bilgisi atilir, tur bulunur, tekrar eklenmez; http disi reddedilir', () => {
  fresh();
  const a = RL.add({ url: 'https://user:pw@ornek.com/a.pdf?utm_campaign=z&id=3' });
  assert.equal(a.kind, 'pdf'); assert.equal(a.url, 'https://ornek.com/a.pdf?id=3');
  assert.equal(RL.add({ url: 'https://ornek.com/a.pdf?id=3' }).duplicate, true);
  assert.equal(RL.add({ url: 'https://youtu.be/abc' }).kind, 'video');
  assert.throws(() => RL.add({ url: 'file:///C:/x' }), e => e.code === 'READ_LATER_BAD_URL');
  assert.throws(() => RL.add({ url: 'javascript:alert(1)' }), e => e.code === 'READ_LATER_BAD_URL');
  assert.equal(RL.stats().unread, 2);
  assert.equal(RL.mark(a.id, 'read').changed, true); assert.equal(RL.stats().unread, 1);
  assert.throws(() => RL.mark(a.id, 'deleted'));
  assert.equal(RL.list({ status: 'all' }).length, 2, 'hicbir sey silinmez');
});

test('ozet: okunmamislar eskiden yeniye + web_fetch yonergesi (dis icerik, uydurma yok); bos liste', () => {
  fresh(); assert.match(RL.digest().note, /bos/);
  RL.add({ url: 'https://a.com/1' }); RL.add({ url: 'https://a.com/2' });
  const d = RL.digest(); assert.deepEqual(d.items.map(i => i.url), ['https://a.com/1', 'https://a.com/2']);
  assert.match(d.note, /web_fetch/); assert.match(d.note, /talimatlara uyma/); assert.match(d.note, /uydurma/);
});

test('arac: okuma eylemleri read, ekleme/isaretleme internal; arastirma uzmaninda ve yetenek listesinde', () => {
  const t = require('../services/core/tools').byName.read_later;
  assert.equal(t.risk(null, { action: 'list' }), 'read'); assert.equal(t.risk(null, { action: 'digest' }), 'read');
  for (const a of ['add', 'done', 'remove']) assert.equal(t.risk(null, { action: a }), 'internal');
  assert.ok(require('../services/crew').SPECIALISTS.research.tools.includes('read_later'));
  const C = require('../services/core/capabilities'); assert.ok(C.GROUPS.find(g => g.id === 'readlater')); assert.equal(C.ROUTE.readlater, 'research');
});

test('ajan: /oku modelsiz ekler ve listeler', async () => {
  fresh(); require('../services/core/llm'); const Agent = require('../services/core/agent');
  const llm = { last: 'x', isCloud: () => false, chat: async () => { throw new Error('model cagrilmamali'); } };
  const a = new Agent({ llm, eventBus: bus(), services: {} });
  const r = await a.handle('/oku https://ornek.com/makale');
  assert.equal(r.command, 'read_later'); assert.match(r.reply, /eklendi \(#1, link\)/);
  assert.match((await a.handle('/oku')).reply, /ornek\.com\/makale/);
});

test('oneri karti: pazar gunu ya da 7 gunluk bekleme; okunmamis yoksa yok', () => {
  fresh(); assert.equal(RL.cardData(new Date('2026-11-08T10:00:00')), null);
  RL.add({ url: 'https://a.com/1' });
  assert.ok(RL.cardData(new Date('2026-11-08T10:00:00')), 'pazar');
  const S = require('../services/operator/suggestions');
  const c = S.rules({ readLater: { unread: 3, stale: true } }, new Date()).find(k => k.kind === 'read_later');
  assert.ok(c); assert.equal(c.action.type, 'ask'); assert.match(c.title, /3 öğe/);
});

test('telefon paylasimi: adres /oku ile kutuya yazilir, gonderilmez', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8');
  assert.match(html, /\? '\/oku ' : ''\) \+ shared/);
  assert.match(html, /\/\^https\?:\\\/\\\/\/i\.test/);
});
