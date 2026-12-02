// Mergen OS - Gelen kutusu taslagi -> onay -> gercek gonderim (inbox-mail-send.test.js). Gmail araclari sahtedir; ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { byName } = require('../services/core/tools');
const TN = require('../services/core/tool-names');
const M = require('../services/operator/inbox-calendar-automator');

// 2026-10-23: gercek kayit adi (eskiden test de kodla ayni cift onekli yanlis adi kullaniyordu: cx_composio_gmail_gmail_...)
const FETCH = TN.composioTool('GMAIL_FETCH_EMAILS');
const SEND = TN.composioTool('GMAIL_SEND_EMAIL');
const REPLY = TN.composioTool('GMAIL_REPLY_TO_THREAD');

test('Gmail bagli degilse sahte veri uretmez; dil modeli yoksa sabit taslak yazmaz', async () => {
  const r = await M.triageAndDraft({ max: 2 }, {});
  assert.equal(r.ok, false); assert.equal(r.error, 'GMAIL_NOT_CONNECTED');
  byName[FETCH] = { parameters: { properties: { query: {}, max_results: {} } }, run: async () => ({ data: { messages: [] } }) };
  const r2 = await M.triageAndDraft({ max: 2 }, {});
  assert.equal(r2.error, 'LLM_UNAVAILABLE');
  delete byName[FETCH];
});

test('okunmamis e-posta -> dil modeli taslagi -> onay karti; bulten atlanir', async () => {
  let q = null;
  byName[FETCH] = { parameters: { properties: { query: {}, max_results: {} } }, run: async a => { q = a; return { data: { messages: [
    { messageId: 'm1', threadId: 't1', sender: 'Ayse <ayse@example.com>', subject: 'Toplanti', messageText: 'Yarin uygun musun?' },
    { messageId: 'm2', threadId: 't2', sender: 'noreply@shop.example', subject: 'Kampanya', messageText: 'Indirim' },
  ] } }; } };
  const llm = { chat: async () => ({ text: 'Merhaba Ayse, yarin 14:00 uygun.' }) };
  const cards = [];
  const r = await M.triageAndDraft({ max: 5 }, { services: { llm }, requestApproval: (n, a) => { cards.push({ n, a }); return { id: 42 }; } });
  assert.equal(r.ok, true); assert.equal(r.draftedCount, 1); assert.equal(r.skipped, 1);
  assert.equal(q.query, 'is:unread in:inbox'); assert.equal(q.max_results, 5);
  assert.equal(cards[0].n, 'mail_send_draft'); assert.equal(cards[0].a.to, 'ayse@example.com'); assert.equal(cards[0].a.subject, 'Re: Toplanti');
  assert.equal(r.drafts[0].approvalId, 42);
  delete byName[FETCH];
});

test('mail_send_draft: onayla konu zincirine yanit verir, ikinci kez gondermez; arac kayitli ve onay ister', async () => {
  const sent = [];
  byName[FETCH] = { parameters: { properties: { query: {} } }, run: async () => ({ data: { messages: [{ messageId: 'x', threadId: 'th9', sender: 'b@example.com', subject: 'Soru', messageText: 'Fiyat?' }] } }) };
  byName[REPLY] = { parameters: { properties: { thread_id: {}, message_body: {}, recipient_email: {} } }, run: async a => { sent.push(a); return { successful: true }; } };
  byName[SEND] = { parameters: { properties: { recipient_email: {}, subject: {}, body: {} } }, run: async () => { throw new Error('send kullanilmamali'); } };
  const r = await M.triageAndDraft({ max: 1 }, { services: { llm: { chat: async () => ({ text: 'Fiyat 100 TL.' }) } } });
  const id = r.drafts[0].draftId;
  const s1 = await M.sendDraft({ draftId: id }, {});
  assert.equal(s1.sent, true); assert.equal(s1.via, REPLY);
  assert.deepEqual(sent[0], { recipient_email: 'b@example.com', message_body: 'Fiyat 100 TL.', thread_id: 'th9' });
  const s2 = await M.sendDraft({ draftId: id }, {});
  assert.equal(s2.alreadySent, true); assert.equal(sent.length, 1);
  const t = byName.mail_send_draft; assert.ok(t, 'arac kayitli'); assert.equal(t.risk, 'external');
  for (const n of [FETCH, REPLY, SEND]) delete byName[n];
});

test('takvim: Google Takvim yoksa yalniz yerel kaynaklar; cakisma bulunur', async () => {
  const { db } = require('../services/core/db');
  const h = d => new Date(Date.now() + d * 3600000).toISOString();
  db.prepare('INSERT INTO calendar_events (title, start_time, end_time) VALUES (?, ?, ?)').run('A', h(2), h(3));
  db.prepare('INSERT INTO calendar_events (title, start_time, end_time) VALUES (?, ?, ?)').run('B', h(2.5), h(4));
  const r = await M.checkCalendarConflicts({ daysAhead: 1 });
  assert.equal(r.conflictsFound, 1); assert.match(r.note, /Google Takvim bagli degil/);
});
