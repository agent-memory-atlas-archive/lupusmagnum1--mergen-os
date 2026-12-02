// Skill testi: research-intelligence (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('research-intelligence: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('research-intelligence'); });
test('research-intelligence: davranis', async () => { const r = await reg.run('research-intelligence', { question: 'q', sources: ['https://example.com/x'] }, { dryRun: true }); assert.equal(r.status, 'dry-run'); assert.equal(r.output.sources, 1); });
