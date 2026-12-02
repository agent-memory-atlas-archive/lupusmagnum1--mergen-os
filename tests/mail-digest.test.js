// Gmail listeleme sonucu kisaltilirken her e-posta tek satira iner (2026-11-04 canli deneme): once kisaltmaya yalniz ilk e-posta
// siginiyordu; model eksik e-postalari uyduruyordu. Tam sonuc depoda kalir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const RS = require('../services/core/result-store');

const mail = i => ({ messageId: 'm' + i, sender: `Gonderen ${i} <g${i}@ornek.test>`, subject: `Konu ${i}`, messageTimestamp: '2026-11-0' + (i % 9 + 1) + 'T08:00:00Z',
  preview: { subject: `Konu ${i}`, body: 'Kisa onizleme ' + i }, messageText: 'Uzun govde '.repeat(400) });

test('gmail listesi: 12 e-postanin hepsi gonderen | konu | tarih | id satiri olarak sigar; govde gitmez; tam sonuc aranabilir', () => {
  RS._reset();
  const raw = JSON.stringify({ successful: true, data: { messages: Array.from({ length: 12 }, (_, i) => mail(i + 1)) } });
  const out = RS.compact('cx_composio_gmail_fetch_emails', raw);
  assert.ok(raw.length > 20000 && out.length < 6000, 'ozet uzman sinirina sigar');
  for (let i = 1; i <= 12; i++) assert.match(out, new RegExp(`${i}\\. Gonderen ${i} <g${i}@ornek\\.test> \\| Konu ${i} \\| 2026-11-0\\d`));
  assert.match(out, /E-POSTA LISTESI \(12 adet/); assert.match(out, /eksik e-posta uydurma/);
  assert.doesNotMatch(out, /Uzun govde Uzun govde/, 'govde ozete girmez');
  const id = out.match(/result_search\(id="(r\d+)"/)[1]; assert.ok(RS.get(id).text.includes('"subject":"Konu 7"'), 'tam sonuc depoda');
});

test('e-posta disi araclar ve liste olmayan e-posta sonucu eski kisaltmayla devam eder', () => {
  RS._reset();
  const big = 'satir\n'.repeat(1000);
  assert.match(RS.compact('web_fetch', big), /SONUC KISALTILDI/);
  assert.match(RS.compact('cx_composio_gmail_fetch_emails', big), /SONUC KISALTILDI/, 'JSON degilse eski yol');
  assert.equal(RS.compact('cx_composio_gmail_fetch_emails', '{"a":1}'), '{"a":1}', 'kisa sonuc aynen');
});
