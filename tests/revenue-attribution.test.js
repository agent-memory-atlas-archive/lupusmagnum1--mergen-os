// Skill testi: revenue-attribution (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('revenue-attribution: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('revenue-attribution'); });
test('revenue-attribution: davranis', async () => { const r = await reg.run('revenue-attribution', { days: 7 }); for (const k of ['confirmed', 'pending', 'estimated']) assert.ok(k in r.output); });
