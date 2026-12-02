// Kredi bitti duyurusu ajanin nihai yanitina eklenir (kullanici karari 2026-11-01); onceki turdan kalan duyuru eklenmez.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
require('../services/core/llm');
const Agent = require('../services/core/agent');

test('alt kademeye inilen turda yanitin sonunda hangi modelin kredisinin bittigi ve kredi sayfasi yazar; sonraki turda yazmaz', async () => {
  const notice = '⚠️ gemini:gemini-2.5-pro modelinin kredisi bitti; bu yanıt bir alt kademedeki vertex ile verildi. Kredi eklemek için: [faturalandırma sayfası](https://aistudio.google.com/)';
  let n = 0; const llm = { last: 'test', isCloud: () => false, chat: async () => { n++; if (n === 1) llm.creditNotice = { at: Date.now(), text: notice }; return { text: 'Cevap.', toolCalls: [] }; } };
  const a = new Agent({ llm, eventBus: bus(), services: {} });
  const r1 = await a.handle('bir soru', { channel: 'credit-a' });
  assert.equal(r1.reply, 'Cevap.\n\n' + notice);
  const r2 = await a.handle('ikinci soru', { channel: 'credit-a' });
  assert.equal(r2.reply, 'Cevap.', 'eski duyuru tekrar eklenmez');
});

test('yanit alamamis eski kullanici mesaji modele gitmez (2026-11-01: arama sorusuna eski Excel istegi yanitlandi)', async () => {
  const { db } = require('../services/core/db');
  const ch = 'unanswered-' + Date.now();
  const ins = db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)');
  ins.run(ch, 'user', 'eski soru'); ins.run(ch, 'assistant', 'eski yanit');
  ins.run(ch, 'user', 'Excel tablosu olustur');   // bu turda model hata verdi, yanit kaydedilmedi
  let seen = null; const llm = { last: 'test', isCloud: () => false, chat: async req => { seen = req.messages.map(m => m.content); return { text: 'Arama sonucu.', toolCalls: [] }; } };
  const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('internette ara', { channel: ch });
  assert.equal(r.reply, 'Arama sonucu.');
  assert.ok(!seen.some(x => /Excel/.test(String(x))), 'yanitsiz eski istek gitmedi');
  assert.ok(seen.some(x => /eski yanit/.test(String(x))), 'yanitli gecmis korunur');
});
