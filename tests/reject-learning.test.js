// Kullanici karari 2026-11-05 (gece denemesi §2-2): tek ret kalici "sormadan onerme" kurali degildir. Ayni arac 14 gunde 3'ten fazla
// reddedilince kural yazilir; kural 90 gun sonra talimata girmez; memory_forget kaydi silmeden 'unutuldu' isaretler ve denetime yazar.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../services/core/db');
require('../services/core/llm');
const Agent = require('../services/core/agent');
const T = require('../services/core/tools').byName;

const rule = tool => db.prepare("SELECT id, text, tags FROM memories WHERE text LIKE ?").all(`Kullanici ${tool} islemini reddetti:%`);
const reject = async (a, tool) => { const ap = a.requestApproval(tool, { reason: 'deneme' }, 'rl'); return a.decide(ap.id, false); };

test('ret kurali: 4. retten once yazilmaz, sonra bir kez yazilir; memory_forget kullanilmaz yapar', async () => {
  const a = new Agent({ llm: { isCloud: () => false, chat: async () => ({ text: '' }) }, eventBus: bus(), services: {} });
  const tool = 'screen_look';
  for (let i = 0; i < 3; i++) await reject(a, tool);
  assert.equal(rule(tool).length, 0, '3 ret: kural yok');
  await reject(a, tool); assert.equal(rule(tool).length, 1, '4. ret: kural');
  await reject(a, tool); assert.equal(rule(tool).length, 1, 'etkin kural varken ikinci kez yazilmaz');
  assert.match(Agent.systemPrompt ? Agent.systemPrompt(Agent.ORCH_PROMPT, null) : '', /Reddedildi: screen_look/);
  assert.match(String(T.memory_forget.run({ tool })), /Unutuldu: 1 kayit/);
  assert.match(rule(tool)[0].tags, /unutuldu/); assert.equal(rule(tool).length, 1, 'satir silinmez');
  assert.doesNotMatch(Agent.systemPrompt(Agent.ORCH_PROMPT, null), /Reddedildi: screen_look/);
  assert.ok(!T.memory_search.run({ query: 'screen_look reddetti' }).some(r => /screen_look/.test(r.text)), 'aramada da yok');
  assert.ok(db.prepare("SELECT 1 FROM audit WHERE action='memory:forget'").get(), 'denetim kaydi');
  assert.equal(T.memory_forget.run({ tool }), 'Unutulacak etkin kayit bulunamadi.');
  assert.throws(() => T.memory_forget.run({}), /id ya da tool/);
});

test('ret kurali 90 gunden eskiyse talimata girmez; diger hafiza girer', () => {
  db.prepare("INSERT INTO memories(text,tags,ts) VALUES (?,?,datetime('now','localtime','-91 days'))").run('Kullanici file_write islemini reddetti: x. Benzer islemleri sormadan onerme.', 'ogrenme,red');
  db.prepare("INSERT INTO memories(text,tags,ts) VALUES (?,?,datetime('now','localtime','-200 days'))").run('Kullanici kahveyi sekersiz sever.', 'tercih');
  const p = Agent.systemPrompt(Agent.ORCH_PROMPT, null);
  assert.doesNotMatch(p, /Reddedildi: file_write/); assert.match(p, /kahveyi sekersiz/);
});
