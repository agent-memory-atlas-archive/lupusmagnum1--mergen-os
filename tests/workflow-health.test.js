// Skill testi: workflow-health (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('workflow-health: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('workflow-health'); });
test('workflow-health: davranis', async () => { const r = await reg.run('workflow-health'); assert.equal(r.status, 'ok'); assert.ok('summary' in r.output); });

test('hata orani yarinin ustundeyse son calisma basarili olsa da healthy degil (gece denemesi 2026-11-05)', () => {
  const WH = require('../services/operator/workflow-health');
  const runs = [true, false, false, true, false, false, true, false, false, true, false].map(ok => ({ ok }));   // %64 hata, son calisma basarili
  const a = WH.assess({ enabled: 1, every_minutes: 1440 }, runs);
  assert.equal(a.status, 'degraded'); assert.ok(a.issues.some(i => /Hata orani %64/.test(i)));
  assert.equal(WH.assess({ enabled: 1, every_minutes: 1440 }, [true, false, true, true, false, true].map(ok => ({ ok }))).status, 'healthy');
});

test('pencere istenen sureye uyar (canli deneme 2026-11-05: "son 1 hafta" sorusuna 14 gun anlatiliyordu)', async () => {
  const WH = require('../services/operator/workflow-health');
  assert.equal(WH.windowOf(7), 7); assert.equal(WH.windowOf(undefined), 14); assert.equal(WH.windowOf(0), 14); assert.equal(WH.windowOf(90), 30); assert.equal(WH.windowOf('abc'), 14);
  assert.equal(WH.report({ days: 7 }).summary.windowDays, 7); assert.equal(WH.report().summary.windowDays, 14);
  const tool = require('../services/core/tools').tools.find(t => t.name === 'workflow_health');
  assert.ok(tool.parameters.properties.days); assert.equal((await tool.run({ days: 7 })).summary.windowDays, 7);
});
