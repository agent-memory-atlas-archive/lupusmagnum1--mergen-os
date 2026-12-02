// Skill testi: policy-simulator (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('policy-simulator: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('policy-simulator'); });
test('policy-simulator: davranis', async () => { const r = await reg.run('policy-simulator', { tool: 'kesinlikle_yok_arac' }); assert.equal(r.status, 'ok'); assert.ok(r.output); });
