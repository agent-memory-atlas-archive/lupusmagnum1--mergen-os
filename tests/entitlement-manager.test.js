// Skill testi: entitlement-manager (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input, fn = 'run') => ({ status: 'ok', output: await require('../skills/' + n + '/handler')[fn](input, reg.context(reg.get(n), { dryRun: fn === 'dryRun' })) });

test('entitlement-manager: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('entitlement-manager'); });
test('entitlement-manager: davranis', async () => { const r = await direct('entitlement-manager', { edition: 'creator', capability: 'content-quality-gate' }); assert.equal(r.output.allowed, true); assert.equal(r.output.enforced, false); assert.equal((await direct('entitlement-manager', { edition: 'yok' })).output.allowed, false); });
