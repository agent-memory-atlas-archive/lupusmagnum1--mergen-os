// Skill testi: recovery-brain (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('recovery-brain: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('recovery-brain'); });
test('recovery-brain: davranis', async () => { const r = await reg.run('recovery-brain'); assert.equal(r.status, 'ok'); assert.ok(r.output); });
