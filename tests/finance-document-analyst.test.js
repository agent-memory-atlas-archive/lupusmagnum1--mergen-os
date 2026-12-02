// Skill testi: finance-document-analyst (Faz 7)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');
const direct = async (n, input) => ({ status: 'ok', output: await require('../skills/' + n + '/handler').run(input, reg.context(reg.get(n))) });

test('finance-document-analyst: sozlesme (manifest, policy, statik kontrol, mod)', async () => { await contract('finance-document-analyst'); });
test('finance-document-analyst: davranis', async () => { const r = await direct('finance-document-analyst', { text: 'Odeme 05.04.2026 tarihinde 3.400 TL, kart 4111 1111 1111 1111' }); assert.ok(r.output.amounts.length >= 1); assert.ok(!r.output.masked.includes('4111 1111 1111 1111')); });
