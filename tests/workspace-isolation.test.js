// Skill testi: workspace-isolation (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input, fn = 'run') => ({ status: 'ok', output: await require('../skills/' + n + '/handler')[fn](input, reg.context(reg.get(n), { dryRun: fn === 'dryRun' })) });

test('workspace-isolation: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('workspace-isolation'); });
test('workspace-isolation: davranis', async () => { const r = await direct('workspace-isolation', {}); assert.equal(r.output.active, 'personal'); assert.ok(r.output.namespaces.some(n => n.name === 'demo' && n.cloudAllowed === false)); });
