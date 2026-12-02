// Skill testi: digital-twin-sandbox (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('digital-twin-sandbox: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('digital-twin-sandbox'); });
test('digital-twin-sandbox: davranis', async () => { const r = await reg.run('digital-twin-sandbox', { plan: [{ tool: 'youtube_publish' }] }); assert.equal(r.status, 'blocked'); });
