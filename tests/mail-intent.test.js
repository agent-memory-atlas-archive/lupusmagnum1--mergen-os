// E-posta niyeti dogrudan Iris'e (2026-11-04 canli deneme): "Son e-postalarımı özetle" ucretsiz modele dusup e-posta okumadan
// "icerigi paylasin" diye yanit veriyordu. Ozetleme/okuma/gosterme ve gelen kutusu istekleri mail uzmanina gider.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Agent = require('../services/core/agent');

test('e-posta ozet/okuma istekleri mail uzmanina gider; sohbet ve diger isler gitmez', () => {
  for (const t of ['Son e-postalarımı özetle', 'maillerimi oku', 'Gmail\'de yeni ne var göster', 'gelen kutumu özetler misin', 'bugünkü takvimimi listele', 'e-postama bak'])
    assert.equal(Agent.inferDelegationRole(t), 'mail', t);
  for (const t of ['merhaba', 'bu makaleyi özetle', 'dosyayı oku', 'nasılsın'])
    assert.notEqual(Agent.inferDelegationRole(t), 'mail', t);
});

test('bildirim ve tam yollu yerel dosya Hex\'e, is akisi sagligi Core\'a gider (gece denemesi 2026-11-05)', () => {
  for (const t of ['Son bildirimlerimi oku.', 'bildirimlerimi göster', 'H:\\Downloads\\Mergen OS — İlerleme Kaydı.md dosyasını 5 maddede özetle.', 'C:\\notlar\\plan.txt ne yazıyor'])
    assert.equal(Agent.inferDelegationRole(t), 'operator', t);
  assert.equal(Agent.inferDelegationRole('Hangi otomatik iş akışlarım var ve hangisi sağlıksız?'), 'system');
  for (const t of ['bildirim sesini kapat', 'merhaba']) assert.equal(Agent.inferDelegationRole(t), null, t);
});

test('sosyal taslak/caption/hashtag istekleri Echo\'ya gider, nota gitmez (gece denemesi 2026-11-05 §2-5)', () => {
  for (const t of ['Instagram taslağı kaydet: yeni ürün tanıtımı', 'yarınki gönderi için TikTok caption hazırla', 'şunu taslaklara kaydet, instagram için', 'LinkedIn için hashtag öner'])
    assert.equal(Agent.inferDelegationRole(t), 'social', t);
  for (const t of ['bir not al: süt al', 'e-posta taslağı yaz']) assert.notEqual(Agent.inferDelegationRole(t), 'social', t);
});
