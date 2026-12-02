// Skill testi: content-quality-gate (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('content-quality-gate: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('content-quality-gate'); });
test('content-quality-gate: davranis', async () => { const r = await reg.run('content-quality-gate', { title: 'AI araclari %90 zaman kazandirir', sources: [], script: 'x' }); assert.equal(r.output.verdict, 'block'); });
