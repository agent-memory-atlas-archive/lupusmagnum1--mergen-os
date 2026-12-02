// Mergen OS - Lens: kanit esasli dogrulama (crew-lens.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Lens = require('../services/crew-lens');

test('Lens: basarili eylem araci kaniti varsa dogrulandi; puan kanit oranidir', () => {
  const r = Lens.auditTaskOutcome({ role: 'operator', responseText: 'Not Defterine yazdım.', evidence: [{ name: 'ui_type', risk: 'write', ok: true }] });
  assert.equal(r.status, 'VERIFIED'); assert.equal(r.score, 100); assert.match(r.badge, /1\/1 araç sonucu/); assert.match(r.badge, /ui_type/);
});

test('Lens: "yaptım" deyip basarili eylem araci yoksa dogrulanamadi (yalniz okuma araci yetmez)', () => {
  const r = Lens.auditTaskOutcome({ role: 'research', responseText: 'Dosyayı kaydettim.', evidence: [{ name: 'web_search', risk: 'read', ok: true }] });
  assert.equal(r.status, 'FAILED');
  const r2 = Lens.auditTaskOutcome({ role: 'operator', responseText: 'Gönderdim', evidence: [] });
  assert.equal(r2.status, 'FAILED');
});

test('Lens: arac yoksa bilgi uzmaninda "kanit yok", asla yesil tik degil', () => {
  const r = Lens.auditTaskOutcome({ role: 'research', responseText: 'Başkent Ankara.', evidence: [] });
  assert.equal(r.status, 'UNVERIFIED'); assert.equal(r.verified, false); assert.doesNotMatch(r.badge, /✅/);
});

test('Lens: onay bekleyen ve basarisiz araclar ayri raporlanir; tam puan verilmez', () => {
  const p = Lens.auditTaskOutcome({ role: 'mail', responseText: 'Taslak hazır', evidence: [{ name: 'mail_send', risk: 'external', ok: false, why: 'onay bekliyor (#5)' }], pending: [{ id: 5, tool: 'mail_send' }] });
  assert.equal(p.status, 'PENDING'); assert.match(p.badge, /#5/);
  const q = Lens.auditTaskOutcome({ role: 'research', responseText: 'Özet', evidence: [{ name: 'web_search', risk: 'read', ok: true }, { name: 'web_fetch', risk: 'read', ok: false, why: 'ERROR: 404' }] });
  assert.equal(q.status, 'PARTIAL'); assert.equal(q.score, 50);
});

test('Lens: bilgi yaniti basarili okuma kaynagina dayaniyorsa dogrulandi ve kaynak adi yazilir', () => {
  const r = Lens.auditTaskOutcome({ role: 'research', responseText: 'Dolar 41 TL.', evidence: [{ name: 'web_search', risk: 'read', ok: true }] });
  assert.equal(r.status, 'VERIFIED'); assert.match(r.badge, /Kaynak \(okuma\): web_search/);
});

test('Lens dayanak: yanittaki e-posta/konu arac ciktisinda yoksa UNGROUNDED, eksikler listelenir', () => {
  const src = 'ali@ornek.com | Fatura hazir | 2026-11-03 | id1\nveli@site.org | Toplanti notlari | 2026-11-02 | id2';
  const r = Lens.auditTaskOutcome({ role: 'mail', task: 'son e-postalarım', responseText: '1. Ali (ali@ornek.com): "Fatura hazir"\n2. Ayşe (ayse@uydurma.com): "Kargo yolda"', evidence: [{ name: 'gmail_list', risk: 'read', ok: true, text: src }] });
  assert.equal(r.status, 'UNGROUNDED'); assert.equal(r.verified, false);
  assert.ok(r.missing.includes('ayse@uydurma.com')); assert.ok(r.missing.includes('Kargo yolda')); assert.ok(!r.missing.includes('ali@ornek.com'));
  assert.match(r.badge, /uyuşmuyor/);
});

test('Lens dayanak: arac ciktisina dayanan yanit dogrulanir; tarih bicimi ve sayi ayiraci yanlis alarm vermez', () => {
  const src = '{"from":"Ali Kaya","subject":"Fatura","amount":"1250","date":"2026-11-03T10:00:00Z"}';
  const r = Lens.auditTaskOutcome({ role: 'mail', responseText: 'Ali Kaya, 03.11.2026 tarihinde 1.250 TL tutarında Fatura gönderdi.', evidence: [{ name: 'gmail_get', risk: 'read', ok: true, text: src }] });
  assert.equal(r.status, 'VERIFIED');
});

test('Lens dayanak: tek uydurma ad alarm vermez, cok sayida uydurma ad verir', () => {
  const src = 'Ali Kaya: proje toplantisi yarin';
  const one = Lens.groundingCheck('Yarın Ali Kaya ile toplantı var, Mehmet de gelebilir.', [src], '');
  assert.equal(one.flagged, false);
  const many = Lens.groundingCheck('Gelenler: Zeynep, Burak, Selin ve Kaan; Ali de var.', [src], '');
  assert.equal(many.flagged, true);
});

test('Lens: arac ciktisinda gecen sozcuk (e-posta konusundaki "posted") iddia sayilmaz', () => {
  const src = 'Chase AI Community | Chase posted "Masterclass" | id1';
  const r = Lens.auditTaskOutcome({ role: 'mail', responseText: '* **Chase AI Community** — Chase posted "Masterclass"', evidence: [{ name: 'gmail_fetch', risk: 'read', ok: true, text: src }] });
  assert.equal(r.status, 'VERIFIED');
  const f = Lens.auditTaskOutcome({ role: 'mail', responseText: 'E-postayı gönderdim.', evidence: [{ name: 'gmail_fetch', risk: 'read', ok: true, text: src }] });
  assert.equal(f.status, 'FAILED');
});

test('Lens dayanak: madde basi sozcukleri, ceviri basliklar ve ekli adlar yanlis alarm vermez', () => {
  const src = 'LinkedIn | Me Corporation bir Satis Uzman arıyor | id1\nChase AI Community | Claude + Video Editing Masterclass | id2';
  const r = Lens.groundingCheck('**İş İlanları:** İki ilan var. Biri Me Corporation için Uzmanı arıyor.\n* Kariyer: Chase "Claude + Video Düzenleme Ustalık Sınıfı" duyurdu.', [src], '');
  assert.equal(r.flagged, false, JSON.stringify(r));
});

test('dayanak: Ingilizce e-postanin Turkce ozeti ceviri yuzunden UNGROUNDED sayilmaz; uydurma adres yine yakalanir (gece denemesi 2026-11-05)', () => {
  const src = 'From: news@trade.com\nSubject: Export update\nThe new tariffs for the Turkish market are coming from Iran and this is important for your business. Contact sales@trade.com for the full report with 2400 units.';
  const ok = Lens.groundingCheck('Bu e-postada "Türk pazarı için" yeni tarifeler anlatılıyor ve İran kaynaklı bir değişiklik var; Ticaret Bakanlığı ile Avrupa Birliği de anılıyor. Ayrıntı için sales@trade.com, 2400 adet.', [src], 'son e-postalarımı özetle');
  assert.equal(ok.flagged, false, JSON.stringify(ok));
  const bad = Lens.groundingCheck('Bu e-postada yeni tarifeler var ve ayrıntı için ali@uydurma.com adresine yazılmalı.', [src], 'özetle');
  assert.equal(bad.flagged, true); assert.deepEqual(bad.missing, ['ali@uydurma.com']);
  assert.equal(Lens.groundingCheck('Iran hakkında: İran', ['iran haberleri'], '', { hardOnly: false }).flagged, false);
});

test('dayanak: gun-ay tarihleri kesin olgu; kaynakta yoksa ve bugunden/bu haftadan uzaksa eksik (canli deneme 2026-11-05)', () => {
  const now = new Date(2026, 10, 5, 19, 30).getTime(); const empty = ['{"items":[]}'];
  const g = (t, src = empty) => Lens.groundingCheck(t, src, 'Bu hafta takvimimde neler var?', { hardOnly: true, now });
  assert.deepEqual(g('Bu hafta (11 Kasım 2026 - 17 Kasım 2026) takvimde etkinlik yok.').missing, ['11 kasım', '17 kasım']);
  assert.equal(g('Bu hafta (2-8 Kasım) takviminiz boş.').flagged, false, 'bu haftanin gunleri hesaplanabilir');
  assert.equal(g('Bugün 5 Kasım, yarın 6 Kasım.').flagged, false);
  assert.equal(g('Toplantı 20 Kasım saat 10:00da.', ['{"start":"2026-11-20T10:00:00+03:00"}']).flagged, false, 'ISO tarih eslesir');
  assert.equal(g('Meeting on Nov 20.', ['Date: Fri, 20 Nov 2026']).flagged, false, 'yazili tarih eslesir');
  assert.equal(g('Meeting on Nov 20.').flagged, true);
});
