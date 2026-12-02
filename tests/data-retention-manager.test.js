// Skill testi: data-retention-manager (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('data-retention-manager: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('data-retention-manager'); });
test('data-retention-manager: davranis', async () => { const r = await reg.run('data-retention-manager'); assert.equal(r.output.applied, 0); });
