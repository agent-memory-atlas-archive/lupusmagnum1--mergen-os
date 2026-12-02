// Skill testi: opportunity-radar (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('opportunity-radar: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('opportunity-radar'); });
test('opportunity-radar: davranis', async () => { const r = await reg.run('opportunity-radar'); assert.ok(Array.isArray(r.output.items)); });
