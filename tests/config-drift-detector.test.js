// Skill testi: config-drift-detector (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('config-drift-detector: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('config-drift-detector'); });
test('config-drift-detector: davranis', async () => { const r = await reg.run('config-drift-detector'); assert.equal(r.status, 'ok'); assert.ok(Array.isArray(r.output.findings)); });
