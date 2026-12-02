// Skill testi: automation-opportunity-miner (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('automation-opportunity-miner: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('automation-opportunity-miner'); });
test('automation-opportunity-miner: davranis', async () => { const r = await reg.run('automation-opportunity-miner'); assert.equal(r.status, 'blocked'); });
