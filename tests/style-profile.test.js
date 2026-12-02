// Mergen OS - Uslubumla bitir (3. liste E, 2026-10-23): gonderilmis e-postalardan yerel, modelsiz uslup ozeti; metin saklanmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const SP = require('../services/operator/style-profile');

const sent = [
  'Merhaba Ahmet Bey,\nDosyayı ekte gönderiyorum, incelemenizi rica ederim.\nİyi çalışmalar\nYasin',
  'Merhaba,\nToplantıyı perşembeye alabilir miyiz? Size uyar mı?\nİyi çalışmalar',
  'Merhaba Ayşe Hanım,\nTeklifinizi aldım, teşekkür ederim. Cuma dönüş yapacağım.\nİyi çalışmalar\n\nOn Mon, X wrote:\n> eski metin selam!!!',
  'Selam,\nTamamdır.\nTeşekkürler',
];

test('ozellikler: selamlama/kapanis kalibi, siz hitabi, uzunluk; alinti ve imza altina bakilmaz; ad alinmaz', () => {
  const p = SP.features(sent);
  assert.equal(p.greeting, 'merhaba'); assert.equal(p.closing, 'iyi çalışmalar'); assert.equal(p.address, 'siz');
  assert.equal(p.exclamation, 0, 'alintidaki unlemler sayilmaz'); assert.equal(p.emoji, 0); assert.ok(p.words > 3 && p.words < 40);
  assert.ok(!JSON.stringify(p).match(/Ahmet|Ayşe|Yasin|Dosya/), 'ozette ad ya da metin yok');
  assert.match(SP.hint(p), /selamlama "merhaba"; kapanış "iyi çalışmalar"; hitap siz; uzunluk kısa/);
  assert.equal(SP.features(sent.slice(0, 2)), null, 'en az 3 e-posta');
  assert.equal(SP.ownText('Selam\n> alinti\nmetin'), 'Selam\nmetin');
});

test('kurulum: Gmail bagli degilse durust hata; bagliysa in:sent okunur, yalniz ozellik kaydedilir; mail_insights_scan kind=style', async () => {
  assert.equal((await SP.build({ force: true }, {})).error, 'GMAIL_NOT_CONNECTED');
  const tools = require('../services/core/tools'); const TN = require('../services/core/tool-names'); const name = TN.composioTool('GMAIL_FETCH_EMAILS');
  let q = null; tools.byName[name] = { name, parameters: { properties: { query: {}, max_results: {} } }, run: async a => { q = a.query; return { messages: sent.map((b, i) => ({ id: 'm' + i, messageText: b, subject: 's' })) }; } };
  try {
    const t = tools.byName.mail_insights_scan; assert.ok(t.parameters.properties.kind.enum.includes('style'));
    const r = await t.run({ kind: 'style', force: true }, {});
    assert.equal(r.ok, true); assert.equal(q, SP.QUERY); assert.match(r.hint, /hitap siz/);
    const saved = fs.readFileSync(path.join(process.env.MERGEN_DATA_DIR, 'style-profile.json'), 'utf8'); assert.ok(!/Ahmet|Dosyay|Teklif/.test(saved));
    assert.equal((await t.run({ kind: 'style' }, {})).cached, true, 'taze profil yeniden okunmaz');
  } finally { delete tools.byName[name]; }
});

test('centik: secim yardiminda 5. eylem "uslubumla", 12 dilde etiket; model istegi aracin adini soyler', () => {
  const py = fs.readFileSync(path.join(__dirname, '..', 'sidecars', 'companion.py'), 'utf8');
  assert.match(py, /\("a_style", "[^"]*mail_insights_scan kind=style/);
  const I = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'companion-i18n.json'), 'utf8'));
  assert.equal(I.s.a_style.length, I.langs.length);
});
