// Skill testi: repo-guardian (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('repo-guardian: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('repo-guardian'); });
test('repo-guardian: davranis', async () => { const r = await reg.run('repo-guardian'); assert.equal(r.output.actionsTaken, 0); });
