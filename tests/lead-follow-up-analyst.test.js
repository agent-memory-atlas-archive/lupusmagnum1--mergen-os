// Skill testi: lead-follow-up-analyst (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('lead-follow-up-analyst: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('lead-follow-up-analyst'); });
test('lead-follow-up-analyst: davranis', async () => { const r = await direct('lead-follow-up-analyst', { leads: [{ name: 'X', lastContact: '2020-01-01', status: 'open' }, { name: 'Y', status: 'closed' }] }); assert.equal(r.output.sent, 0); assert.equal(r.output.items.length, 1); assert.equal(r.output.items[0].priority, 'high'); });
