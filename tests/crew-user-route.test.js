// Mergen OS - Uzman devrinde model yonlendirmesi (kullanici karari 2026-11-11: "devredilen isler Vertex ya da Gemini ile calissin, zorluk puanina gore").
// Canli olcum 2026-11-11: kullanicinin istegi uzmana devredilince userFacing gecmiyor, is ucretsiz OpenRouter'da 32-52 sn bekliyordu.
// Kullanici kanalinda (hud/ses/telegram) uzman cagrilari userFacing tasir; zamanlanmis is (workflow), canli deneme ve skill kum havuzu tasimaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Crew = require('../services/crew');

function spyLlm() { const calls = []; return { calls, chat: async req => { calls.push(req); return { text: 'Tamam.', toolCalls: [] }; } }; }
async function run(role, channel) { const llm = spyLlm(); await new Crew({ eventBus: { emit() {} }, llm, services: {} }).delegate(role, 'bu hafta icin uc video fikri cikar', channel); return llm.calls; }

test('kullanici kanalinda uzman cagrisi userFacing tasir', async () => {
  for (const ch of ['hud', 'voice', 'telegram', undefined]) {
    const calls = await run('research', ch);
    assert.ok(calls.length >= 1); assert.ok(calls.every(c => c.userFacing === true), 'kanal ' + ch);
  }
});

test('workflow, canli deneme ve skill kum havuzu eski sirada kalir', async () => {
  for (const ch of ['workflow', 'trial', 'skill-sandbox']) {
    const calls = await run('research', ch);
    assert.ok(calls.length >= 1); assert.ok(calls.every(c => c.userFacing === undefined), 'kanal ' + ch);
  }
});

test('bilgisayar operatoru pc_operator etiketini korur', async () => {
  const calls = await run('operator', 'hud');
  assert.ok(calls.every(c => c.taskKind === 'pc_operator' && c.userFacing === true));
});

test('politika: userFacing basit is Vertex, zor is Gemini Pro (zorluk puani)', () => {
  const P = require('../services/core/model-policy');
  if (!P.isVertexConfigured()) return;   // Vertex yapilandirilmamis ortamda olculemez (complexity-engine testiyle ayni sinir)
  const easy = P.arbitrate({ text: 'bu hafta icin uc video fikri', userFacing: true });
  assert.equal(easy.layer, 'vertex_credit');
  const hard = P.arbitrate({ text: 'x', tier: 'high_reasoning', userFacing: true });
  assert.equal(hard.candidate.provider === 'gemini' || hard.candidate.provider === 'vertex', true);
});
