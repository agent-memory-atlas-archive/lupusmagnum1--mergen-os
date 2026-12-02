// Mergen OS - Takvim ve e-posta hizli okuma yolu (operator/inbox-cal-quick.js). Yan etkili modul testsizdi (2026-11-11 (17) (b)).
// Sahte ajan GERCEK runTool gibi JSON METNI dondurur (canli olcum 2026-11-11: testler nesne verdigi icin hava/kripto hatasi yakalanmamisti).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../services/operator/inbox-cal-quick');

// Gercek ajan gibi: arac listesi + runTool metin dondurur
const agentWith = (tool, payload, seen = []) => ({ toolSpecs: [{ name: tool }], runTool: async (name, args, ctx) => { seen.push({ name, args, ctx }); return typeof payload === 'string' ? payload : JSON.stringify(payload); } });

test('niyet: takvim ve e-posta kaliplari, yazma/ozet istekleri modele kalir', () => {
  assert.equal(Q.calendarIntent('bugün takvimimde ne var').kind, 'cal_today');
  assert.equal(Q.calendarIntent('bu hafta takvimimde neler var').kind, 'cal_week');
  assert.equal(Q.calendarIntent('sıradaki toplantım ne zaman').kind, 'cal_next');
  assert.equal(Q.calendarIntent('takvime toplantı ekle'), null);
  assert.equal(Q.emailIntent('son maillerim neler').kind, 'mail_list');
  assert.equal(Q.emailIntent('önemli e-postalarım var mı').kind, 'mail_important');
  assert.equal(Q.emailIntent('son e-postalarımı özetle'), null);
  assert.equal(Q.emailIntent('mail gönder'), null);
  assert.equal(Q.emailIntent('x'.repeat(90)), null);
});

test('parseItems: Composio ic ice JSON metni, duz dizi, bozuk metin', () => {
  assert.equal(Q.parseItems(JSON.stringify({ successful: true, data: { messages: [{ id: 1 }, { id: 2 }] } })).length, 2);
  assert.equal(Q.parseItems({ data: { response_data: { items: [{ id: 1 }] } } }).length, 1);
  assert.equal(Q.parseItems('[{"a":1}]').length, 1);
  assert.deepEqual(Q.parseItems('Queued for user approval (#3)'), []);
  assert.deepEqual(Q.parseItems(null), []);
  assert.deepEqual(Q.parseItems({ data: { data: { data: { data: { data: { data: [1] } } } } } }), []);   // derinlik siniri
});

test('e-posta: gercek metin donusunden yalniz gonderen + konu + saat, govde okunmaz', async () => {
  const seen = [];
  const msgs = [{ sender: 'Ayşe <a@example.com>', subject: 'Toplantı notları', messageTimestamp: '2026-11-11T09:05:00', messageText: 'GIZLI GOVDE' },
    { from: 'Bülten', subject: 'Haftalık', internalDate: 'bozuk' }];
  const r = await Q.quickEmail({ kind: 'mail_list', lang: 'tr' }, agentWith(Q.MAIL_TOOL, { successful: true, data: { messages: msgs } }, seen));
  assert.match(r.reply, /Son e-postalarınız \(2 adet\)/);
  assert.match(r.reply, /1\. Ayşe: Toplantı notları \(09:05\)/);
  assert.doesNotMatch(r.reply, /GIZLI GOVDE|a@example\.com|NaN/);
  assert.equal(seen[0].name, Q.MAIL_TOOL); assert.equal(seen[0].args.query, 'in:inbox'); assert.equal(seen[0].ctx.channel, 'hud');
});

test('e-posta: onemli sorgusu, bos kutu, bagli degil, arac hatasi', async () => {
  const seen = [];
  const empty = await Q.quickEmail({ kind: 'mail_important', lang: 'tr' }, agentWith(Q.MAIL_TOOL, { data: { messages: [] } }, seen));
  assert.equal(seen[0].args.query, 'is:important in:inbox'); assert.match(empty.reply, /önemli e-posta bulunmuyor/);
  const none = await Q.quickEmail({ kind: 'mail_list' }, { toolSpecs: [] });
  // byName'de de yoksa "bagli degil" (ortamda Composio araci kayitli olabilir; o zaman arac cagrisi yapilmaz, sahte ajan runTool'u yok)
  if (!require('../services/core/tools').byName[Q.MAIL_TOOL]) assert.match(none.reply, /bağlı değil/);
  const err = await Q.quickEmail({ kind: 'mail_list' }, { toolSpecs: [{ name: Q.MAIL_TOOL }], runTool: async () => { throw new Error('401'); } });
  assert.match(err.reply, /bağlı değil/);
});

test('arac hata/engel/onay dondurunce "bos" denmez, okunamadi denir', async () => {
  for (const out of ['BLOCKED: kill switch', 'Queued for user approval (#7). Tell the user.', { successful: false, error: 'Connection expired' }]) {
    const m = await Q.quickEmail({ kind: 'mail_list', lang: 'tr' }, agentWith(Q.MAIL_TOOL, out));
    assert.match(m.reply, /^E-postalar okunamadı: /); assert.doesNotMatch(m.reply, /yeni e-posta yok/);
    const c = await Q.quickCalendar({ kind: 'cal_today', lang: 'tr' }, agentWith(Q.CAL_TOOL, out));
    assert.match(c.reply, /^Takvim okunamadı: /);
  }
});

test('takvim: bugun listesi, siradaki toplanti, bos takvim (metin donusu)', async () => {
  const seen = [];
  const ev = [{ summary: 'Planlama', start: { dateTime: '2026-11-11T10:30:00' } }, { title: 'Öğle', start: { date: '2026-11-11' } }];
  const today = await Q.quickCalendar({ kind: 'cal_today', lang: 'tr' }, agentWith(Q.CAL_TOOL, { successful: true, data: { items: ev } }, seen));
  assert.match(today.reply, /^Bugün 2 etkinliğiniz var: 10:30 Planlama/);
  assert.equal(seen[0].args.calendarId, 'primary'); assert.ok(seen[0].args.timeMin < seen[0].args.timeMax);
  const next = await Q.quickCalendar({ kind: 'cal_next', lang: 'tr' }, agentWith(Q.CAL_TOOL, JSON.stringify({ data: { items: [ev[0]] } })));
  assert.match(next.reply, /Sıradaki toplantınız saat 10:30'de: Planlama/);
  const free = await Q.quickCalendar({ kind: 'cal_week', lang: 'en' }, agentWith(Q.CAL_TOOL, { data: { items: [] } }));
  assert.equal(free.reply, 'Your calendar is free this week.');
  assert.equal(free.fast, 'calendar'); assert.equal(free.trace.fast, true);
});
