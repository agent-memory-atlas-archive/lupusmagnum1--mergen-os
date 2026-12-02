// Skill testi: context-time-machine (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('context-time-machine: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('context-time-machine'); });
test('context-time-machine: davranis', async () => { const r = await reg.run('context-time-machine', { from: '2026-01-01' }); assert.equal(r.status, 'ok'); });
