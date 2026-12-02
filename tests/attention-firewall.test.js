// Skill testi: attention-firewall (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('attention-firewall: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('attention-firewall'); });
test('attention-firewall: davranis', async () => { const r = await direct('attention-firewall', { items: [{ from: 'a', text: 'Acil: guvenlik guncellemesi bugun bitmeli' }, { from: 'b', text: 'ok' }] }); assert.equal(r.output.items[0].class, 'urgent'); assert.equal(r.output.delivered, 0); });
