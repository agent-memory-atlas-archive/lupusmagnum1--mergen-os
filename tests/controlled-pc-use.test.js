// Skill testi: controlled-pc-use (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('controlled-pc-use: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('controlled-pc-use'); });
test('controlled-pc-use: davranis', async () => { const r = await reg.run('controlled-pc-use', { action: 'status' }); assert.equal(r.status, 'blocked'); });
