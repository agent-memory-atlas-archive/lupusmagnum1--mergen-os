// Skill testi: cost-guard (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('cost-guard: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('cost-guard'); });
test('cost-guard: davranis', async () => { const r = await reg.run('cost-guard'); assert.ok(Array.isArray(r.output.scopes)); });

test('kullaniciya giden butce metni ham kapsam adi (llm-monthly) icermez (gece denemesi 2026-11-05)', () => {
  const CG = require('../services/operator/cost-guard');
  const st = [{ scope: 'llm-monthly', spendUSD: 5, limitUSD: 4, ratio: 1.25, state: 'blocked' }];
  const r = CG.check(st); assert.equal(r.allow, false); assert.match(r.reason, /aylık tavan/); assert.doesNotMatch(r.reason, /llm-/);
  assert.match(CG.check([{ scope: 'llm-daily', spendUSD: 0.9, limitUSD: 1, ratio: 0.9, state: 'warning' }]).warning, /günlük tavan/);
  const tool = require('../services/core/tools').byName.cost_status;
  assert.ok(tool.run().every(x => !('scope' in x) && /^(günlük|haftalık|aylık)$/.test(x.period)));
});
