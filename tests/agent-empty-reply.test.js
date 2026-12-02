// Bos model yaniti (arac yok, metin yok) "Tamam." olarak kullaniciya gitmez: bir kez yeniden sorulur (canli deneme 2026-11-12).
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
require('../services/core/llm');
const Agent = require('../services/core/agent');

const scripted = steps => { const calls = []; return { calls, last: 'test', isCloud: () => false, chat: async req => { calls.push(req); const s = steps[Math.min(calls.length - 1, steps.length - 1)]; return { text: s.text || '', toolCalls: s.toolCalls || [], raw: null }; } }; };

test('bos yanit bir kez yeniden sorulur ve ikinci yanit kullaniciya gider', async () => {
  const llm = scripted([{ text: '' }, { text: 'Bekleyen onayınız yok.' }]);
  const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('onay bekleyen işlerim neler', { channel: 'er-a' });
  assert.equal(r.reply, 'Bekleyen onayınız yok.'); assert.equal(llm.calls.length, 2);
});

test('ikinci yanit da bossa dongu olmaz: tek yeniden deneme', async () => {
  const llm = scripted([{ text: '' }, { text: '' }]);
  await new Agent({ llm, eventBus: bus(), services: {} }).handle('merhaba nasılsın', { channel: 'er-b' });
  assert.equal(llm.calls.length, 2);
});
