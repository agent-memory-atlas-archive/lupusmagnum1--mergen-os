// Skill testi: skills-compiler (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('skills-compiler: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('skills-compiler'); });
test('skills-compiler: davranis', async () => { const r = await reg.run('skills-compiler', { name: 'x-y' }, { dryRun: true }); assert.equal(r.status, 'blocked'); });
