// Canli deneme 2026-11-05 (aksam): uc istek orkestratorde kalip yanlis yanitlandi.
// YouTube istatistigi -> Echo (social), dil modeli harcamasi -> Vera (review, cost_status); harcama araci yetenek listesinde.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Agent = require('../services/core/agent');

test('YouTube izlenme/abone sorusu social; siradan kanal sozu gitmez', () => {
  for (const t of ['YouTube kanalımın son videosu kaç izlenme aldı?', 'kanalımın abone sayısı kaç', 'youtube istatistiklerimi göster'])
    assert.equal(Agent.inferDelegationRole(t), 'social', t);
  for (const t of ['televizyonda hangi kanal var', 'merhaba']) assert.notEqual(Agent.inferDelegationRole(t), 'social', t);
});

test('dil modeli harcamasi review; kisisel butce sorusu gitmez', () => {
  for (const t of ['Bu ay dil modellerine ne kadar harcadım, bütçemin ne kadarı kaldı?', 'Gemini için ne kadar harcama yaptık', 'API maliyetim ne durumda'])
    assert.equal(Agent.inferDelegationRole(t), 'review', t);
  for (const t of ['market alışverişinde ne kadar harcadım', 'bu ayki kira bütçem']) assert.notEqual(Agent.inferDelegationRole(t), 'review', t);
});

test('harcama araci yetenek listesinde ve ilk tur kurali var', () => {
  const C = require('../services/core/capabilities');
  const g = C.GROUPS.find(x => x.id === 'cost'); assert.ok(g && g.tools.includes('cost_status'));
  assert.equal(C.ROUTE.cost, 'review');
});

test('dosya bulma sorusu Hex (file_find); e-posta/Drive ve icerik sorusu gitmez', () => {
  for (const t of ['Bilgisayarımda "İlerleme Kaydı" adlı bir dosya var mı, nerede?', 'masaüstünde bütçe adlı klasörü bul', 'indirilenler klasöründe fatura dosyası var mı'])
    assert.equal(Agent.inferDelegationRole(t), 'operator', t);
  for (const t of ['e-postamda ekli dosya var mı', 'Drive\'da sunum dosyası nerede', 'bu dosyayı özetle']) assert.notEqual(Agent.inferDelegationRole(t), 'operator', t);
});

test('ham arac cagrisi kullaniciya gitmez; baglanti durumu yetenek listesinde', () => {
  const r = Agent.stripToolSyntax('Bağlantı kuruluysa: `delegate_to(role="relay", task="test")` şeklinde gönderebilirim.');
  assert.doesNotMatch(r, /delegate_to/); assert.match(r, /ilgili uzmana devrederek/);
  assert.equal(Agent.stripToolSyntax('Normal yanıt, kod yok.'), 'Normal yanıt, kod yok.');
  const C = require('../services/core/capabilities');
  assert.ok(C.GROUPS.find(g => g.id === 'connections').tools.includes('settings')); assert.equal(C.ROUTE.connections, 'self');
});

test('canli deneme 2026-11-06 gerilemesi: acik programlar sorusu dogrudan Hex e; alakasiz "acik" sorulari gitmez', () => {
  const A = require('../services/core/agent'); const f = A.inferDelegationRole;
  for (const q of ['Şu an bilgisayarımda hangi programlar açık?', 'Açık uygulamaları listele', 'What apps are open right now?', 'show me running programs']) assert.equal(f(q), 'operator', q);
  for (const q of ['Bu program açık kaynak mı?', 'Toplantı hangi saatte açık?']) assert.equal(f(q), null, q);
});
