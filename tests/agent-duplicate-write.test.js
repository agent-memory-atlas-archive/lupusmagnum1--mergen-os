// Ayni turda ayni yazma cagrisi bir kez calisir (2026-11-01 canli bulgu: ucretsiz model todo_add ve reminder_set'i
// sonucu aldiktan sonra ayni bilgilerle bir kez daha cagirdi -> iki madde, iki hatirlatma). Okuma araclari etkilenmez.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
require('../services/core/llm');
const Agent = require('../services/core/agent');
const T = require('../services/core/tools').byName;

const scripted = steps => { const calls = []; return { calls, last: 'test', isCloud: () => false, chat: async req => { calls.push(req); const s = steps[Math.min(calls.length - 1, steps.length - 1)]; return { text: s.text || '', toolCalls: s.toolCalls || [] }; } }; };

test('ayni yazma cagrisi ikinci kez calistirilmaz; farkli bilgi ve okuma araci calisir', async () => {
  let writes = 0, reads = 0;
  T.__dup_w = { name: '__dup_w', risk: 'internal', description: 'x', parameters: { type: 'object', properties: {} }, run: () => (++writes, 'eklendi') };
  T.__dup_r = { name: '__dup_r', risk: 'read', description: 'x', parameters: { type: 'object', properties: {} }, run: () => (++reads, 'okundu') };
  try {
    const llm = scripted([
      { toolCalls: [{ id: '1', name: '__dup_w', args: { text: 'Mergen deneme' } }, { id: '2', name: '__dup_r', args: {} }] },
      { toolCalls: [{ id: '3', name: '__dup_w', args: { text: 'Mergen deneme' } }, { id: '4', name: '__dup_r', args: {} }, { id: '5', name: '__dup_w', args: { text: 'baska madde' } }] },
      { text: 'Ekledim.' }]);
    const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('listeme ekle', { channel: 'dup-a' });
    assert.equal(r.reply, 'Ekledim.');
    assert.equal(writes, 2, 'ayni bilgiyle ikinci cagri calismaz; farkli bilgiyle calisir');
    assert.equal(reads, 2, 'okuma araci her seferinde calisir');
    const toolMsgs = llm.calls[2].messages.filter(m => m.role === 'tool').map(m => m.content);
    assert.ok(toolMsgs.some(x => /ZATEN YAPILDI/.test(x)), 'modele tekrarin yapilmadigi soylenir');
  } finally { delete T.__dup_w; delete T.__dup_r; }
});
