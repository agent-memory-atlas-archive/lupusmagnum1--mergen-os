// Skill testi: proof-mode (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('proof-mode: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('proof-mode'); });
test('proof-mode: davranis', async () => { const r = await reg.run('proof-mode', { action: 'list' }); assert.equal(r.status, 'ok'); assert.ok(Array.isArray(r.output.items)); });
