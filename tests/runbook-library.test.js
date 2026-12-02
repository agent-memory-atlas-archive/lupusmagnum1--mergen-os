// Skill testi: runbook-library (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('runbook-library: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('runbook-library'); });
test('runbook-library: davranis', async () => { const r = await reg.run('runbook-library', { name: 'builtin:restart-safely' }); assert.equal(r.output.executed, false); });
