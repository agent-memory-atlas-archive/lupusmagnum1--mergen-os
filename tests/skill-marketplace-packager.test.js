// Skill testi: skill-marketplace-packager (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input, fn = 'run') => ({ status: 'ok', output: await require('../skills/' + n + '/handler')[fn](input, reg.context(reg.get(n), { dryRun: fn === 'dryRun' })) });

test('skill-marketplace-packager: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('skill-marketplace-packager'); });
test('skill-marketplace-packager: davranis', async () => { const r = await direct('skill-marketplace-packager', { name: 'cost-guard' }, 'dryRun'); assert.equal(r.output.uploaded, false); assert.ok(r.output.files.includes('handler.js')); });
