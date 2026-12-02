// Skill testi: meeting-to-action (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('meeting-to-action: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('meeting-to-action'); });
test('meeting-to-action: davranis', async () => { const r = await direct('meeting-to-action', { text: 'Gundem\n- Ayse: sunumu hazirlayacak (cuma)\n- notlar' }); assert.equal(r.output.created, 0); assert.equal(r.output.items.length, 1); assert.equal(r.output.items[0].owner, 'Ayse'); });
