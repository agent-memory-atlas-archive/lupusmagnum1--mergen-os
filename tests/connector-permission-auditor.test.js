// Skill testi: connector-permission-auditor (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('connector-permission-auditor: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('connector-permission-auditor'); });
test('connector-permission-auditor: davranis', async () => { const r = await reg.run('connector-permission-auditor'); assert.equal(r.status, 'ok'); });
