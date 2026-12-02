// Sesle kurulum ayristiricisi (services/onboarding-voice.js): 12 dilde evet/hayir, ad, saat, kontrol sozleri, sayi ve secenek eslemesi. Modelsiz, ag yok.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../services/onboarding-voice');

// [dil, evet, hayir, ad sozu, beklenen ad, saat sozu, beklenen saat]
const CASES = [
  ['en', 'Yes, that is right', 'No', 'My name is John', 'John', 'nine pm', '21:00'],
  ['tr', 'Evet doğru', 'Hayır', "Benim adım Yasin'dir", 'Yasin', 'akşam dokuzda', '21:00'],
  ['es', 'Sí, correcto', 'No', 'Me llamo Ana', 'Ana', 'a las nueve de la noche', '21:00'],
  ['fr', 'Oui', 'Non merci', "Je m'appelle Marie", 'Marie', '21h00', '21:00'],
  ['de', 'Ja, genau', 'Nein', 'Ich heiße Jürgen', 'Jürgen', 'halb zehn', '09:30'],
  ['it', 'Sì', 'No', 'Mi chiamo Luca', 'Luca', 'alle nove di sera', '21:00'],
  ['pt', 'Sim', 'Não', 'Meu nome é João', 'João', 'às nove e meia', '09:30'],
  ['ru', 'Да, верно', 'Нет', 'Меня зовут Иван', 'Иван', 'в девять вечера', '21:00'],
  ['ar', 'نعم', 'لا', 'اسمي أحمد', 'أحمد', 'الساعة التاسعة مساء', '21:00'],
  ['ja', 'はい、そうです', 'いいえ', '私の名前はゆきです', 'ゆき', '午後九時', '21:00'],
  ['ko', '네, 맞아요', '아니요', '제 이름은 민수입니다', '민수', '오후 아홉 시', '21:00'],
  ['zh-CN', '是的', '不是', '我叫李明', '李明', '晚上九点半', '21:30'],
];

for (const [lang, yes, no, nameSay, nameWant, timeSay, timeWant] of CASES) {
  test(`${lang}: evet / hayir / ad / saat`, () => {
    assert.equal(V.yesNo(yes, lang), true, yes);
    assert.equal(V.yesNo(no, lang), false, no);
    assert.equal(V.name(nameSay, lang), nameWant, nameSay);
    assert.equal(V.time(timeSay, lang), timeWant, timeSay);
    assert.deepEqual(V.understand(yes, { lang, expect: 'yesno' }), { control: null, value: true });
    assert.equal(V.understand(nameSay, { lang, expect: 'name' }).value, nameWant);
  });
}

test('saat: rakamli bicimler ve dile ozgu kaliplar', () => {
  assert.equal(V.time('9 am', 'en'), '09:00');
  assert.equal(V.time('9 a.m.', 'en'), '09:00');
  assert.equal(V.time('21:00', 'en'), '21:00');
  assert.equal(V.time('half past seven in the evening', 'en'), '19:30');
  assert.equal(V.time('dokuzda', 'tr'), '09:00');
  assert.equal(V.time("saat 9'da", 'tr'), '09:00');
  assert.equal(V.time('on ikide', 'tr'), '12:00');
  assert.equal(V.time('dokuz buçukta', 'tr'), '09:30');
  assert.equal(V.time('um neun Uhr', 'de'), '09:00');
  assert.equal(V.time('9時半', 'ja'), '09:30');
  assert.equal(V.time('아홉 시 반', 'ko'), '09:30');
  assert.equal(V.time('十二点', 'zh-CN'), '12:00');
  assert.equal(V.time('٩:٠٠', 'ar'), '09:00');
  assert.equal(V.time('noon', 'en'), '12:00');
  assert.equal(V.time('midnight', 'en'), '00:00');
  assert.equal(V.time('bilmiyorum', 'tr'), null);
});

test('ad: kalipsiz kisa soz ad sayilir; kontrol ve evet/hayir sozu ad olmaz', () => {
  assert.equal(V.name('deniz', 'tr'), 'Deniz');
  assert.equal(V.name('Bana Ali de', 'tr'), 'Ali');
  assert.equal(V.name("I'm Sam", 'en'), 'Sam');
  assert.equal(V.name('evet', 'tr'), null);
  assert.equal(V.name('geri', 'tr'), null);
  assert.equal(V.name('this is a very long sentence about nothing', 'en'), null);
});

test('kontrol sozleri: geri / tekrar / atla / devam / sesi kapat (12 dil ornekleri)', () => {
  const C = { en: ['back', 'repeat', 'skip', 'next'], tr: ['geri', 'tekrar', 'atla', 'devam'], es: ['atrás', 'repite', 'saltar', 'siguiente'], fr: ['retour', 'répète', 'passer', 'suivant'],
    de: ['zurück', 'nochmal', 'überspringen', 'weiter'], it: ['indietro', 'ripeti', 'salta', 'avanti'], pt: ['voltar', 'repete', 'pular', 'próximo'], ru: ['назад', 'повтори', 'пропустить', 'дальше'],
    ar: ['رجوع', 'كرر', 'تخطى', 'التالي'], ja: ['戻る', 'もう一度', 'スキップ', '次へ'], ko: ['뒤로', '다시', '건너뛰기', '다음'], 'zh-CN': ['返回', '再说一遍', '跳过', '下一步'] };
  for (const [lang, [b, r, s, n]] of Object.entries(C)) {
    assert.equal(V.control(b, lang), 'back', lang + ' ' + b); assert.equal(V.control(r, lang), 'repeat', lang + ' ' + r);
    assert.equal(V.control(s, lang), 'skip', lang + ' ' + s); assert.equal(V.control(n, lang), 'next', lang + ' ' + n);
  }
  assert.equal(V.control('sesi kapat', 'tr'), 'stop');
  assert.equal(V.control('geri gelince ara', 'tr'), null);   // cumle icinde gecen kelime kontrol degil
  // Rehberli eslik sozlugu de anlasilir (ortak desen)
  assert.equal(V.control('sonraki adım', 'tr'), 'next');
  assert.equal(V.control('Hey Mergen, geri', 'tr'), 'back');
  assert.deepEqual(V.understand('tekrar', { lang: 'tr', expect: 'name' }), { control: 'repeat', value: null });
});

test('kontrol sozleri: tek kelimelik bulanik esleme (Levenshtein distance <= 1)', () => {
  assert.equal(V.control('giri', 'tr'), 'back');
  assert.equal(V.control('gery', 'tr'), 'back');
  assert.equal(V.control('tekrarr', 'tr'), 'repeat');
  assert.equal(V.control('giriş', 'tr'), null);
  assert.equal(V.control('Gerald', 'tr'), null);
  assert.equal(V.control('Gerald', 'en'), null);
});

test('ad: Arapca yanlis duyulan onekler ayiklanir (اسمية سين -> سين)', () => {
  assert.equal(V.name('اسمية سين', 'ar'), 'سين');
  assert.equal(V.name('أنا اسمية سين', 'ar'), 'سين');
  assert.equal(V.name('اسميه سين', 'ar'), 'سين');
});

test('sayi: rakam, binlik ayirici, CJK', () => {
  assert.equal(V.number('250', 'tr'), 250);
  assert.equal(V.number('saati 1.500 lira', 'tr'), 1500);
  assert.equal(V.number('about 40 dollars', 'en'), 40);
  assert.equal(V.number('二百五十', 'zh-CN'), 250);
  assert.equal(V.number('hiç', 'tr'), null);
});

test('secenek: tek ve coklu secim, ortak kelime ayirt etmez, sira sozu', () => {
  const AUT = [{ value: 'careful', labels: ['Dikkatli', 'Careful'] }, { value: 'balanced', labels: ['Dengeli', 'Balanced'] }, { value: 'bold', labels: ['Cesur', 'Bold'] }];
  assert.equal(V.choice('dengeli olsun', 'tr', AUT), 'balanced');
  assert.equal(V.choice('bold please', 'en', AUT), 'bold');
  assert.equal(V.choice('ikinci', 'tr', AUT), 'balanced');
  assert.equal(V.choice('bilmem', 'tr', AUT), null);
  assert.equal(V.choice('慎重', 'ja', [{ value: 'careful', labels: ['慎重'] }, { value: 'bold', labels: ['大胆'] }]), 'careful');
  const CH = [{ value: 'ai', labels: ['Mergen AI'] }, { value: 'crypto', labels: ['Mergen Markets'] }, { value: 'mergen', labels: ['Mergen OS'] }];
  assert.deepEqual(V.multi('Mergen AI and Mergen OS', 'en', CH), ['ai', 'mergen']);
  assert.deepEqual(V.multi('hepsi', 'tr', CH), ['ai', 'crypto', 'mergen']);
  assert.deepEqual(V.multi('hiçbiri', 'tr', CH), []);
  const G = [{ value: 'content', labels: ['İçerik ve YouTube', 'Content & YouTube'] }, { value: 'research', labels: ['Araştırma', 'Research'] }, { value: 'inbox', labels: ['E-posta ve takvim', 'Email & calendar'] }];
  assert.deepEqual(V.multi('içerik ve araştırma', 'tr', G), ['content', 'research']);
  assert.equal(V.multi('bilmiyorum', 'tr', G), null);
});

test('sesle kurulum uclari yalniz yerel; sihirbaz tarayici konusma tanimasini kullanmaz, anahtar adiminda dinlemez; 12 dil sozlugu tam', () => {
  const fs = require('fs'); const path = require('path'); const src = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const ro = src('services/hud/routes-ops.js');
  for (const p of ['/api/onboarding/detect', '/api/onboarding/listen', '/api/onboarding/understand']) {
    const k = ro.indexOf("'" + p + "'"); assert.ok(k > 0, p); const end = ro.indexOf('.add(', k + 10); assert.ok(ro.slice(k, end > 0 ? end : undefined).includes('{ local: true }'), p + ' yalniz yerel');
  }
  const w = src('apps/hud/welcome.html');
  assert.ok(!/SpeechRecognition/.test(w), 'tarayici konusma tanimasi yok (sesi buluta gonderir)');
  assert.match(w, /if\(s==='6k'\)\{ await say\([^)]*\)\); return; \}/, 'anahtar adiminda mikrofon acilmaz');
  assert.ok(w.includes('<script src="/assets/welcome-i18n.js"></script>'));
  const rows = require('../apps/hud/assets/welcome-i18n.js').ROWS; for (const r of rows) assert.equal(r.filter(Boolean).length, 12, r[0]);
  const cov = require('../scripts/i18n-coverage.js').pageReport('welcome.html'); for (const l of V.LANGS) assert.equal(cov.missing[l], 0, 'welcome.html eksik ceviri: ' + l);
});

test('dil kodu normallestirme ve bilinmeyen dil', () => {
  assert.equal(V.langOf('zh'), 'zh-CN'); assert.equal(V.langOf('pt-BR'), 'pt'); assert.equal(V.langOf('xx'), 'en');
  assert.equal(V.LANGS.length, 12);
  for (const l of V.LANGS) for (const k of ['yes', 'no', 'back', 'repeat', 'skip', 'next', 'stop']) assert.ok(V.WORDS[l][k].length > 0, l + ' ' + k);
});
