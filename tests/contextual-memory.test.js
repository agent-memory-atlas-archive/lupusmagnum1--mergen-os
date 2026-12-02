// Skill testi: contextual-memory (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('contextual-memory: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('contextual-memory'); });
test('contextual-memory: davranis', async () => { const r = await reg.run('contextual-memory', { query: 'x' }); assert.equal(r.status, 'ok'); assert.ok(Array.isArray(r.output.items)); });
