// capture-quick/1: canli deneme 2026-11-09 (3. tur) - ucretsiz model kullanicinin metnini degistiriyor ve
// "[ajan denemesi]" etiketini dusuruyordu. Kesin cumle modelsiz, metin kullanicinin sozcukleriyle kaydedilir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../services/operator/capture-quick');

const now = new Date(2026, 10, 9, 20, 0, 0);

test('yapilacaklar: metin aynen, virgulle ayrilir, etiket her maddede korunur', () => {
  const it = C.intent('yapılacaklar listeme ekle: market alışverişi, faturayı öde [ajan denemesi]', { now });
  assert.deepEqual(it, { kind: 'todo_add', en: false, items: ['market alışverişi [ajan denemesi]', 'faturayı öde [ajan denemesi]'] });
  assert.deepEqual(C.intent('yapılacaklarıma ekle: rapor yaz', { now }).items, ['rapor yaz']);
  assert.deepEqual(C.intent('süt al listeme ekle', { now }).items, ['süt al']);
  assert.deepEqual(C.intent('add milk, eggs to my to-do list', { now }), { kind: 'todo_add', en: true, items: ['milk', 'eggs'] });
});

test('hatirlatici: yarin sabah, aksam, N dakika sonra; -mami eki emir kipine iner, etiket korunur', () => {
  assert.deepEqual(C.intent("yarın sabah 9'da dişçiyi aramamı hatırlat [ajan denemesi]", { now }),
    { kind: 'reminder_set', en: false, text: 'dişçiyi ara [ajan denemesi]', args: { at: '2026-11-10 09:00' } });
  assert.deepEqual(C.intent("akşam 7'de annemi ara diye hatırlat", { now }).args, { at: '19:00' });
  assert.deepEqual(C.intent('20 dakika sonra ilacımı almamı hatırlat', { now }), { kind: 'reminder_set', en: false, text: 'ilacımı al', args: { inMinutes: 20 } });
  assert.deepEqual(C.intent('2 saat sonra çamaşırı hatırlat', { now }).args, { inMinutes: 120 });
  // canli tur 3: metinde belirtme eki kaliyordu; yalniz unlu + iyelik + belirtme kirpilir
  assert.equal(C.intent("yarın 10'da denetim toplantısını hatırlat", { now }).text, 'denetim toplantısı');
  assert.equal(C.intent('2 saat sonra çamaşırı hatırlat', { now }).text, 'çamaşırı');
  assert.equal(C.intent('20 dakika sonra ödevi hatırlat', { now }).text, 'ödevi');
  assert.equal(C.intent('20 dakika sonra kapıyı hatırlat', { now }).text, 'kapıyı');
  assert.equal(C.imperative('dişçiyi gitmemi'), 'dişçiyi git');
  assert.equal(C.imperative('annemi'), 'annemi');
});

test('belirsiz ya da gecmis zaman modele gider', () => {
  for (const s of ['3 elma hatırlat', 'en önemli yapılacağım ne', "bugün 10'da toplantı hatırlat", 'hatırlatıcılarımı göster', 'yapılacaklarımı göster', 'yarın ne yapmam gerekiyor', "saat 25'te ara hatırlat", 'listeme ekle'])
    assert.equal(C.intent(s, { now }), null, s);
});

test('quick: araclar runTool ile, yanit kaydedilen metni ve numarayi gosterir; hata gizlenmez', async () => {
  const calls = [];
  const agent = { runTool: async (n, a) => { calls.push([n, a]); if (a.text === 'kotu') return 'HATA: TODO_TEXT_REQUIRED'; return n === 'todo_add' ? { id: calls.length, text: a.text } : { id: 35, text: a.text, at: '2026-11-10T06:00:00.000Z' }; } };
  const t = await C.quick({ kind: 'todo_add', en: false, items: ['market alışverişi [ajan denemesi]', 'kotu'] }, agent);
  assert.match(t.reply, /market alışverişi \[ajan denemesi\] \(#1\)/);
  assert.match(t.reply, /Eklenemedi: kotu/);
  assert.equal(t.ok, false);
  const r = await C.quick({ kind: 'reminder_set', text: 'dişçiyi ara [ajan denemesi]', args: { at: '2026-11-10 09:00' } }, agent);
  assert.match(r.reply, /Hatırlatıcı kuruldu: “dişçiyi ara \[ajan denemesi\]”.*\(#35\)/);
  assert.deepEqual(calls.at(-1), ['reminder_set', { text: 'dişçiyi ara [ajan denemesi]', at: '2026-11-10 09:00' }]);
});

test('agent zinciri capture-quick yolunu icerir', () => {
  const src = require('node:fs').readFileSync(require.resolve('../services/core/agent.js'), 'utf8');
  assert.match(src, /require\('\.\.\/operator\/capture-quick'\)/);
});

test('hatirlatici iptali: ada gore tek eslesme iptal edilir; birden cok ya da hic eslesmede secim sorulur', async () => {
  assert.deepEqual(C.intent('dişçi hatırlatıcısını iptal et, vazgeçtim'), { kind: 'reminder_cancel', query: 'dişçi' });
  assert.deepEqual(C.intent('35 numaralı hatırlatıcıyı sil'), { kind: 'reminder_cancel', id: 35 });
  assert.equal(C.intent('tüm hatırlatıcıları sil'), null);
  const list = [{ id: 35, text: 'dişçiyi ara [ajan denemesi]' }, { id: 36, text: 'ilacımı al' }, { id: 37, text: 'ilaç kutusu al' }];
  const calls = [];
  const agent = { runTool: async (n, a) => { calls.push([n, a]); return { cancelled: a.id, text: list.find(r => r.id === a.id).text }; } };
  const deps = { reminderList: () => list };
  const r = await C.quick({ kind: 'reminder_cancel', query: 'dişçi' }, agent, { deps });
  assert.equal(r.reply, 'Hatırlatıcı iptal edildi: “dişçiyi ara [ajan denemesi]” (#35)');
  assert.doesNotMatch(r.reply, /call/i);
  assert.deepEqual(calls, [['reminder_cancel', { id: 35 }]]);
  const many = await C.quick({ kind: 'reminder_cancel', query: 'ila' }, agent, { deps });
  assert.match(many.reply, /hangisini/); assert.equal(calls.length, 1, 'belirsizde iptal yok');
  const none = await C.quick({ kind: 'reminder_cancel', query: 'kuaför' }, agent, { deps });
  assert.match(none.reply, /bulamadım/); assert.equal(calls.length, 1);
});

require('node:test')('2026-11-11 canli tur 3: "yapılacaklara X ekle" (madde ortada) modelsiz yakalanir', () => {
  const assert = require('node:assert'); const C = require('../services/operator/capture-quick');
  const a = C.intent('yapılacaklara denetim raporunu oku ekle');
  assert.ok(a && a.kind === 'todo_add'); assert.deepEqual(a.items, ['denetim raporunu oku']);
  const b = C.intent('alışveriş listeme süt, ekmek ekle'); assert.deepEqual(b.items, ['süt', 'ekmek']);
  const c = C.intent('yapılacaklara ekle: fatura öde'); assert.deepEqual(c.items, ['fatura öde'], 'eski bicim degismedi');
});
