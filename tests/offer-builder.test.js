// Skill testi: offer-builder (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('offer-builder: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('offer-builder'); });
test('offer-builder: davranis', async () => { const r = await reg.run('offer-builder', {}, { dryRun: true }); assert.equal(r.status, 'blocked'); });
