// Skill testi: content-repurposer (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('content-repurposer: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('content-repurposer'); });
test('content-repurposer: davranis', async () => { const r = await reg.run('content-repurposer', { contentId: 999999 }, { dryRun: true }); assert.equal(r.status, 'dry-run'); assert.ok(Array.isArray(r.output.items)); });
