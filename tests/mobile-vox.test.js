// Telefon sayfasi (m.html): mikrofon gercekten kaydeder ve yerel tanimaya gonderir; odak karti ornek veri gostermez (2026-11-01 canli bulgu).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8');

test('mobil ses: getUserMedia + MediaRecorder ile kaydedilir, /api/stt ye gider, metin mevcut gonderme yolundan iletilir', () => {
  assert.match(html, /navigator\.mediaDevices\.getUserMedia/);
  assert.match(html, /new MediaRecorder\(/);
  assert.match(html, /fetch\('\/api\/stt'/);
  assert.match(html, /\$\('btnSend'\)\.onclick\(null, true\)/);   // ikinci arguman: sesli soru -> yanit seslendirilir
  assert.match(html, /isSecureContext/, 'https olmayan baglantida acik uyari');
});

test('mobil odak karti: ornek uygulama adi ve sabit sayilar yok; sunucunun yeni alanlari okunur', () => {
  assert.doesNotMatch(html, /AutoCAD|Proje_A/);
  assert.match(html, /d\.cpuPct/);
  assert.match(html, /d\.ramGb/);
  const ops = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-ops.js'), 'utf8');
  assert.match(ops, /activeApp: act &&/);
  assert.match(ops, /cpuPct:/);
  assert.match(ops, /spendToday:/);
});

test('mobil sayfa uygulama olarak kurulabilir: kendi tanimi (/m.webmanifest) bagli ve servis calisani kaydedilir (bildirim icin sart)', () => {
  assert.match(html, /<link rel="manifest" href="\/m\.webmanifest">/);
  assert.match(html, /navigator\.serviceWorker\.register\('\/sw\.js'\)/);
  assert.match(html, /apple-touch-icon/);
  const srv = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.match(srv, /'\/m\.webmanifest'[\s\S]{0,200}start_url: '\/m'/);
});

test('bildirimden onay: yalniz yerel ve geri alinabilir isler hizli onaylanir; sunucu kurali kayittaki araca gore yeniden denetler', () => {
  const S = require('../services/core/standing-approvals');
  assert.equal(S.quickApprovable('image_generate', {}), true);
  for (const t of ['run_powershell', 'youtube_publish', 'winget_install', 'mail_send_draft', 'plan_run', 'bilinmeyen_arac']) assert.equal(S.quickApprovable(t, {}), false, t);
  assert.equal(S.quickApprovable('image_generate', { reason: 'kapak [dis icerik sonrasi]' }), false, 'dis icerikten sonra dogan is');
  assert.equal(S.quickApprovable('image_generate', { tainted: true }), false);
  const srv = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.match(srv, /\/quick\$\/[\s\S]{0,900}quickApprovable\(row\.tool, args\)[\s\S]{0,120}OPEN_APP_TO_APPROVE/);
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'); assert.match(app, /approvalId: a\.id, quick:/);
});

test('servis calisani: onay dugmeleri, 403te uygulamayi karta acar, baglanti yokken aciklayici ekran (yalniz sayfa acilislari)', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'apps', 'hud', 'sw.js'), 'utf8');
  assert.match(sw, /action: 'approve', title: 'Onayla'/); assert.match(sw, /action: 'open', title: 'Aç ve onayla'/);
  assert.match(sw, /\/api\/approvals\/\$\{id\}\/quick/); assert.match(sw, /r\.status === 403 \? openUrl\(target\)/);
  assert.match(sw, /e\.request\.mode !== 'navigate'\) return/); assert.match(sw, /Tailscale açık/);
});

test('kisayollar ve Paylas menusu: tanimda var; paylasilan icerik kutuya yazilir, gonderilmez', () => {
  const srv = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.match(srv, /url: '\/m#ses'/); assert.match(srv, /url: '\/m#onaylar'/); assert.match(srv, /share_target: \{ action: '\/m', method: 'GET'/);
  const fn = html.slice(html.indexOf('function openFromLink'), html.indexOf("window.addEventListener('hashchange', openFromLink)"));
  assert.match(fn, /\$\('chatInput'\)\.value = \(.*'\/oku ' : ''\) \+ shared/);   // 2026-11-05: adres sonra oku komutuyla gelir (vizyon #6) assert.doesNotMatch(fn, /btnSend/, 'otomatik gonderme yok');
});
