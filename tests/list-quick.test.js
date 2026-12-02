'use strict';
// Liste hizli yolu (services/operator/list-quick.js): canli deneme 2026-11-09'da ucretsiz model "Yapilacaklarimi goster" sorusuna
// araci cagirmadan uydurma liste yazdi. Kesin listeleme cumlesi modelsiz ve gercek kayittan yanitlanir; belirsiz cumle modele gider.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../services/operator/list-quick');

test('list-quick niyeti: kesin listeleme cumleleri eslesir, belirsiz ve yazma cumleleri eslesmez', () => {
  assert.deepEqual(L.intent('Yapılacaklarımı göster.'), { kind: 'todos', en: false });
  assert.deepEqual(L.intent('Hatırlatıcılarımı listele.'), { kind: 'reminders', en: false });
  assert.deepEqual(L.intent('Notlarımı göster'), { kind: 'notes', en: false });
  assert.deepEqual(L.intent('Show my todos'), { kind: 'todos', en: true });
  assert.deepEqual(L.intent('list my reminders'), { kind: 'reminders', en: true });
  for (const s of ['yapılacaklarımdan en önemlisi ne', 'notlarımı sil', 'yapılacaklarıma süt ekle', 'hatırlatıcı kur yarın 10da', '']) assert.equal(L.intent(s), null, s);
});

test('list-quick yaniti: yalniz gercek kayit; hatirlatici ve not yapilacak diye gosterilmez', () => {
  const D = { todoList: () => ({ open: [{ id: 5, text: 'süt al' }] }), reminderList: () => [{ id: 34, text: 'su iç', at: '2026-11-10T07:00:00.000Z' }], noteList: () => [{ id: 6, text: 'deneme notu' }] };
  const t = L.quick({ kind: 'todos', en: false }, D); assert.match(t, /süt al \(#5\)/); assert.doesNotMatch(t, /su iç|deneme notu/);
  assert.match(L.quick({ kind: 'reminders', en: false }, D), /su iç \(#34\)/);
  assert.match(L.quick({ kind: 'notes', en: true }, D), /^Your latest notes:/);
  assert.equal(L.quick({ kind: 'todos', en: false }, { todoList: () => ({ open: [] }) }), 'Yapılacaklar listeniz boş.');
});

test('ajan: "Yapilacaklarimi goster" model cagrilmadan todo_list izine doner', async () => {
  const Agent = require('../services/core/agent');
  let llmCalls = 0; const llm = { last: 'test', isCloud: () => false, chat: async () => { llmCalls++; return { text: 'x', toolCalls: [] }; } };
  const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('Yapılacaklarımı göster.', { channel: 'list-test', persist: false });
  assert.equal(r.fast, 'list'); assert.deepEqual(r.trace.tools, ['todo_list']); assert.equal(llmCalls, 0, 'model cagrilmaz');
  assert.match(r.reply, /^Yapılacak/);
});

test('list-quick: "dunku ozet" ve "bugun en onemli" kesin cumleleri eslesir; hava ve benzerleri eslesmez (canli deneme motoru 2026-11-09)', () => {
  assert.deepEqual(L.intent('Dünkü işlerimin özetini çıkar: ne yaptın, ne onay bekliyor?'), { kind: 'yesterday', en: false });
  assert.deepEqual(L.intent('Bana bugün yapmam gereken en önemli 3 şeyi söyle.'), { kind: 'today_top', en: false });
  assert.deepEqual(L.intent('What are the most important things today?'), { kind: 'today_top', en: true });
  for (const s of ['dün hava nasıldı', 'bugün hava nasıl', 'dünyanın özeti', 'bugün saat kaç']) assert.equal(L.intent(s), null, s);
  assert.equal(L.TOOL_OF.yesterday, 'evening_digest'); assert.equal(L.TOOL_OF.today_top, 'day_start');
});

test('list-quick: bugun ozeti yalniz gercek kayittan (bugunku hatirlatici once, en cok 3 madde)', () => {
  const at = new Date(); at.setHours(15, 0, 0, 0);
  const D = { reminderList: () => [{ id: 1, text: 'doktor', at: at.toISOString() }, { id: 2, text: 'yarinki is', at: new Date(Date.now() + 3 * 864e5).toISOString() }],
    todoList: () => ({ open: [{ id: 5, text: 'süt al' }, { id: 6, text: 'fatura öde' }, { id: 7, text: 'kitap' }] }) };
  const t = L.quick({ kind: 'today_top', en: false }, D);
  assert.match(t, /^Kayıtlarınıza göre bugün öne çıkanlar:\n1\. \d\d:\d\d — doktor\n2\. süt al\n3\. fatura öde/); assert.doesNotMatch(t, /yarinki/);
  assert.match(L.quick({ kind: 'today_top', en: false }, { reminderList: () => [], todoList: () => ({ open: [] }) }), /Bugün için kayıtlı bir şey yok|Onayınızı bekleyen/);
});
