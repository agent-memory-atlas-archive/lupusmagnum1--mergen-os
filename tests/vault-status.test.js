// Gece denemesi 2026-11-05 §2-4 / kullanici karari (karar 5): "kasam kilitli mi" icin salt-okunur arac; deger, ad, parola donmez.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../services/core/tools').byName;

test('vault_status: salt-okunur, kilitliyken kayit sayisi ve deger yok; orkestratorde ve yetenek listesinde', () => {
  const t = T.vault_status; assert.equal(t.risk, 'read');
  const r = t.run(); assert.deepEqual(Object.keys(r).sort(), ['kayitSayisi', 'kilideKalanDk', 'kilitli', 'kurulu', 'not'].sort());
  assert.equal(r.kilitli, true); assert.equal(r.kayitSayisi, null); assert.match(r.not, /kurulmamis|Kilitli/);
  assert.doesNotMatch(JSON.stringify(r), /password|parola":|secret/i);
  assert.ok(require('../services/crew').ORCHESTRATOR_TOOLS.includes('vault_status'));
  assert.ok(require('../services/core/capabilities').GROUPS.some(g => (g.tools || []).includes('vault_status')));
});
