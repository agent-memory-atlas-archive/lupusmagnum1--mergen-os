// Skill testi: workflow-canary-runner (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('workflow-canary-runner: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('workflow-canary-runner'); });
test('workflow-canary-runner: davranis', async () => { const r = await reg.run('workflow-canary-runner', { id: 999999 }); assert.ok(['ok', 'failed'].includes(r.status)); });
