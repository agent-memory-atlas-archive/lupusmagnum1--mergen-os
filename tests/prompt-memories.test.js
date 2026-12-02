'use strict';
require('./helpers/env');   // gecici veri klasoru: agent.js DB acar
// Talimattaki hafiza satirlari: ayni aracin tekrar eden red kayitlari tek ve kisa satir, birebir ayni metin bir kez (2026-10-18).
const test = require('node:test');
const assert = require('node:assert');
const { promptMemories } = require('../services/core/agent');

test('ayni aracin red kayitlari tek satir; en yenisi kalir, etiket ve parantez atilir', () => {
  const out = promptMemories([
    'Kullanici ui_session_start islemini reddetti:  [Hex · PC Operator] · Hesap Makinesi uygulamasinda 5 dk onaysiz tiklama/yazma (gonder/sil/ode yine onayli). Benzer islemleri sormadan onerme.',
    'Kullanici ui_session_start islemini reddetti:  [Hex · PC Operator] · Calculator uygulamasinda 5 dk. Benzer islemleri sormadan onerme.',
    'Kullanici Denizli sehrinde yasiyor.',
    'Kullanici screen_look islemini reddetti:  [Hex · PC Operator]. Benzer islemleri sormadan onerme.',
    'Kullanici Denizli sehrinde yasiyor.',
  ]);
  assert.deepEqual(out, [
    'Reddedildi: ui_session_start (Hesap Makinesi uygulamasinda 5 dk onaysiz tiklama/yazma); sormadan onerme.',
    'Kullanici Denizli sehrinde yasiyor.',
    'Reddedildi: screen_look; sormadan onerme.',
  ]);
});

test('sinir farkli satir sayisina uygulanir', () => {
  const texts = []; for (let i = 0; i < 30; i++) texts.push('bilgi ' + (i % 20));
  const out = promptMemories(texts, 12);
  assert.equal(out.length, 12); assert.equal(new Set(out).size, 12);
});

test('kurulum tekrarlari tekillenir, dil kurali varsayilana cevrilir ve karakter butcesi talimati 9500 altinda tutar', () => {
  const out = promptMemories([
    'Oncelikli hedefleri: gunluk isleri ve bilgisayari yonetmek.',
    'Oncelikli hedefleri: eski hedef listesi.',
    'Varsayilan konusma dili Turkce; kullanici baska dilde yazar ya da konusursa o dilde yanit ver.',
    'Kullaniciyla Turkce konus.',
    'Kullanicinin adi: Yasin.',
    'A'.repeat(300), 'B'.repeat(300), 'C'.repeat(300), 'D'.repeat(300),
  ], 12, 850);
  assert.equal(out.filter(x => x.startsWith('Oncelikli hedefleri:')).length, 1);
  assert.equal(out.filter(x => x.startsWith('Varsayilan konusma dili')).length, 1);
  assert.equal(out.some(x => /^Kullanicinin adi:/i.test(x)), false);
  assert.ok(out.join('\n').length <= 900);
});

test('workflow kanali: onceki zamanlanmis gorev yanitlarini gecmis olarak tasimaz ve plan_run ipucu talimatta yer alir', async () => {
  const Agent = require('../services/core/agent'); const { bus } = require('./helpers/env');
  assert.match(Agent.ORCH_PROMPT, /plan_run/);
  const seen = [];
  const llm = { last: 'test', isCloud: () => false, chat: async req => { seen.push(req); return { text: 'Gorev calisti.', toolCalls: [] }; } };
  const ag = new Agent({ llm, eventBus: bus(), services: {} });
  await ag.handle('[Zamanlanmis workflow "Birinci"] ilk is', { channel: 'workflow' });
  await ag.handle('[Zamanlanmis workflow "Ikinci"] ikinci is', { channel: 'workflow' });
  assert.equal(seen[1].messages.length, 1, 'onceki workflow turu gecmise karismaz');
  assert.equal(seen[1].messages[0].content, '[Zamanlanmis workflow "Ikinci"] ikinci is');
  assert.match(seen[1].system, /Zamanlanmis gorev tetiklendi: gorev zaten kayitli/);
});


test('yanittaki kacak Cince/Japonca parca atilir; kullanici o yaziyla yazdiysa dokunulmaz (gece denemesi 2026-11-05)', () => {
  const A = require('../services/core/agent');
  assert.equal(A.stripStrayCjk('Yarın hava nasıl?', 'Şemsiye alın. 🌧️外套'), 'Şemsiye alın. 🌧️');
  assert.equal(A.stripStrayCjk('外套 ne demek?', '外套 "palto" demek.'), '外套 "palto" demek.');
  assert.equal(A.stripStrayCjk('merhaba', 'Merhaba!'), 'Merhaba!');
});

test('Turkce istege yanitta dil karismasi yerelde bulunur; yapisik sozcuk ayrilir (canli deneme 2026-11-05: "AncakAhead of you")', () => {
  const A = require('../services/core/agent');
  const r = A.langMixCheck('Bugün takvimimde ne var?', 'Bugün iki toplantın var. AncakAhead of you is a busy afternoon.');
  assert.equal(r.mixed, true); assert.match(r.reply, /Ancak Ahead of you/); assert.ok(r.fragments.some(f => /Ancak\+EN/.test(f)));
  const ok = A.langMixCheck('Bugün takvimimde ne var?', 'Bugün iki toplantın var: YouTube ekibiyle ve GitHub incelemesi. Ayrıntı: `the end of file` ve https://example.org/of/the/you');
  assert.equal(ok.mixed, false, 'marka adi, kod ve adres karisma sayilmaz'); assert.equal(ok.reply.includes('YouTube'), true);
  assert.equal(A.langMixCheck('What is on my calendar today?', 'You have two meetings and a call with the team.').mixed, false, 'Ingilizce istekte denetim yok');
  assert.equal(A.langMixCheck('Dosyayı aç', 'Dosya açıldı, bu iş için bir kopya da var.').mixed, false);
});
