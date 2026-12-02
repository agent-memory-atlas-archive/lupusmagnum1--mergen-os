// Skill testi: failure-rehearsal (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('failure-rehearsal: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('failure-rehearsal'); });
test('failure-rehearsal: davranis', async () => { const r = await reg.run('failure-rehearsal', {}, { dryRun: true }); assert.ok(r.output.scenarios.length > 0); });
