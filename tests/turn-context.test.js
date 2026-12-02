// Mergen OS - Arac ici model cagrilari kullanicinin turundan zorluk devralir (kullanici karari 2026-11-11).
// Canli 2026-11-11: "uc youtube video fikri" -> longform.js json() kendi uzun istemiyle zorluk 100 -> Gemini 2.5 Pro, 88 sn.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const TC = require('../services/core/turn-context');
const policy = require('../services/core/model-policy');
const LLM = require('../services/core/llm');

const TOOL_PROMPT = 'Analyze these long-form YouTube videos and extract the winning format. Write code-like JSON schema with steps: 1) parse titles 2) compute retention 3) rank 4) generate 10 original ideas. ' + 'Video: '.repeat(300);

test('baglam yoksa ya da istek kendi yonlendirmesini tasiyorsa devralinmaz', async () => {
  assert.equal(TC.inheritFor({ messages: [] }), null);
  await TC.run({ text: 'uc video fikri', userFacing: true }, async () => {
    assert.ok(TC.inheritFor({ messages: [] }));
    for (const own of [{ tier: 'high_reasoning' }, { taskKind: 'pc_operator' }, { userFacing: false }, { userFacing: true }, { sensitive: true }]) assert.equal(TC.inheritFor(own), null, JSON.stringify(own));
  });
});

test('baglam is seridi gibi sonradan calisan promiselerde de kalir', async () => {
  let seen = null;
  await TC.run({ text: 'uc video fikri', userFacing: true }, () => new Promise(r => setTimeout(() => { seen = TC.get(); r(); }, 5)));
  assert.equal(seen && seen.text, 'uc video fikri');
  assert.equal(TC.get(), null);
});

test('llm.chat arac ici cagrida zorlugu kullanici cumlesinden olcer', async () => {
  const orig = policy.arbitrate; const seen = [];
  policy.arbitrate = a => { seen.push(a); throw new Error('DUR'); };
  try {
    const llm = new LLM({ emit() {} });
    await assert.rejects(TC.run({ text: 'bu hafta icin uc youtube video fikri', userFacing: true }, () => llm.chat({ system: 'json', messages: [{ role: 'user', content: TOOL_PROMPT }] })), /DUR/);
    assert.equal(seen[0].text, 'bu hafta icin uc youtube video fikri'); assert.equal(seen[0].userFacing, true);
    // agentin kendi cagrisi (userFacing acik) kendi metniyle olculur
    await assert.rejects(TC.run({ text: 'x', userFacing: true }, () => llm.chat({ messages: [{ role: 'user', content: 'kendi metni' }], userFacing: true })), /DUR/);
    assert.equal(seen[1].text, 'kendi metni');
    // baglam disi cagri eskisi gibi
    await assert.rejects(llm.chat({ messages: [{ role: 'user', content: TOOL_PROMPT }] }), /DUR/);
    assert.equal(seen[2].text, TOOL_PROMPT); assert.equal(seen[2].userFacing, false);
  } finally { policy.arbitrate = orig; }
});

test('kullanici cumlesi basitse arac istemi zor gorunse de zor kademe secilmez', () => {
  assert.equal(policy.classifyComplexity(TOOL_PROMPT).level === 'low', false);   // eski davranisin kaynagi: arac istemi zor puanlaniyor
  assert.notEqual(policy.classifyComplexity('bu hafta icin uc youtube video fikri').level, 'high');
});
