// Arastirma niyeti dogrudan Atlas'a (kullanici karari 2026-11-04: "arastirma Atlas tarafindan yapilmali"). Canli denemede
// "Webde araştır: ..." istegini orkestrator kendi web_search'uyle yapti; Lens o yolda calismadigindan yanit denetlenmedi.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Agent = require('../services/core/agent');

test('acik arastirma istekleri Atlas (research) uzmanina gider', () => {
  for (const t of ['Webde araştır: Node.js 24 yenilikleri', 'Yapay zeka ajanlarını araştırır mısın', 'Bunu internette ara ve özetle', 'Elektrikli araç pazarını kaynaklarıyla anlat', 'Kapsamlı bir rapor hazırla ve araştır'])
    assert.equal(Agent.inferDelegationRole(t), 'research', t);
});

test('dosya, e-posta aramasi ve sohbet Atlas a gitmez', () => {
  for (const t of ['Dosyalarımda faturayı araştır', 'E-postalarımda kargo maili ara', 'Merhaba nasılsın', 'Hava nasıl', 'Not Defteri aç'])
    assert.notEqual(Agent.inferDelegationRole(t), 'research', t);
});
