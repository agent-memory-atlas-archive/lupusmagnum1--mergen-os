// Skill testi: secret-hygiene-scanner (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('secret-hygiene-scanner: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('secret-hygiene-scanner'); });
test('secret-hygiene-scanner: davranis', async () => { const fake = 'key=' + 'AIza' + 'Q'.repeat(35); const r = await reg.run('secret-hygiene-scanner', { text: fake }, {}); assert.ok(r.output.findings.length >= 1); assert.ok(!JSON.stringify(r).includes('Q'.repeat(35))); });
