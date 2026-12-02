// Skill testi: knowledge-quarantine (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('knowledge-quarantine: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('knowledge-quarantine'); });
test('knowledge-quarantine: davranis', async () => { const r = await reg.run('knowledge-quarantine'); assert.equal(r.status, 'ok'); assert.ok(r.output.count >= 0); });
