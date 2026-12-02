// Tests for Cyberpunk Glass Mobile Command Center (mobile-hud.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('mobile-hud: m.html Cyberpunk Glass tasarim ogelerini icerir', () => {
  const mPath = path.resolve(__dirname, '..', 'apps', 'hud', 'm.html');
  assert.ok(fs.existsSync(mPath), 'apps/hud/m.html bulunamadi');

  const content = require('./helpers/hud-colors').dark(fs.readFileSync(mPath, 'utf8'));

  // Glassmorphism & Neon paleti
  assert.match(content, /backdrop-filter:\s*blur\(24px\)/);
  assert.match(content, /#28d9ec/); // Cyan
  assert.match(content, /#ff3056/); // Crimson
  assert.match(content, /#35e0a1/); // Emerald
  assert.match(content, /#ffb547/); // Amber

  // 2026-11-01 tasarim (kullanici karari, Coucou ornegi): kaydirarak onay kalkti (dugmeyle ayni isi yapiyordu); ust "Simdi" karti,
  // sade dilli onay kartlari, parmak iziyle onay, son kararlar; K0..K4 / SYSTEM ARMED jargonu ve sahte FEED seridi yok.
  assert.match(content, /id="nowCard"/); assert.match(content, /function renderNow\(\)/);
  assert.match(content, /class="appr-title"/); assert.match(content, /Ayrıntıyı göster/); assert.match(content, /id="recentList"/);
  assert.match(content, /\/api\/webauthn\/assert\/options/); assert.match(content, /navigator\.credentials\.get/);
  assert.doesNotMatch(content, /<span[^>]*>SYSTEM ARMED</); assert.doesNotMatch(content, /ONAYLAMAK İÇİN KAYDIRIN/);

  // Canli aktif telemetri seridi
  assert.match(content, /active-cockpit-strip/);
  assert.match(content, /acTitle/);
  assert.match(content, /acCpu/);
  assert.match(content, /acRam/);

  // Hizli eylem dock'u
  assert.match(content, /action-dock/);
  assert.match(content, /Masamı Topla/);
  assert.doesNotMatch(content, /Acil Durdur</, 'ust bardaki DURDUR ile ayni is; tekrar kalkti');
  assert.match(content, /Kasayı Kilitle/);
  assert.match(content, /Toplantı Dinle/);

  // PWA Vox canvas waveform overlay
  assert.match(content, /voxOverlay/);
  assert.match(content, /voxCanvas/);
  assert.match(content, /startWaveform/);

  // Kara-Kizil Cyberpunk Kimligi
  assert.match(content, /brand-crimson/);
  assert.match(content, /rgba\(255,\s*48,\s*86/);

  // Orijinal Mergen Logo Varligi (Signature SVG)
  assert.match(content, /\/assets\/mergen-signature\.svg/);
  assert.match(content, /class="brand-logo"/);
  assert.match(content, /class="orb-center-logo"/);

  // Vektor Bildirim Zil Simgesi (Emoji degil, inline SVG)
  assert.match(content, /id="headerNotifBtn"/);
  assert.match(content, /class="icon-bell"/);
  assert.doesNotMatch(content, /🔔/, 'Fotograf gibi emoji zil yerine vektor SVG simge kullanilmali');

  // Calisan Ana HUD Baglantisi (Masaustune Direkt Gecis ?full=1)
  assert.match(content, /id="btnGoHud"/);
  assert.match(content, /class="btn-hud-link"/);
  assert.match(content, /location\.assign\('\/\?full=1'\)/);
  assert.match(content, /href="\/\?full=1"/);

  // Parcacikli Canli Arka Plan
  assert.match(content, /id="mobileBgfx"/);
  assert.match(content, /class="mobile-bgfx"/);
  assert.match(content, /initMobileParticles/);

  // Cift Nokta (::) Kaldirildi (MERGEN OS & MERGEN AI)
  assert.doesNotMatch(content, /MERGEN::OS/i, 'MERGEN::OS cift nokta kaldirilmali');
  assert.doesNotMatch(content, /MERGEN::AI/i, 'MERGEN::AI cift nokta kaldirilmali');
  assert.match(content, /<span class="brand-crimson">MERGEN<\/span>\s*<span class="brand-os">OS<\/span>/);
  assert.match(content, /<span>MERGEN<\/span>/);

  // Mobilde HUD Tusu Kesilme Korumasi & Kesikli Cyber Buton
  assert.match(content, /id="btnGoHud"[^>]*class="btn-hud-link"/);
  assert.match(content, /\.btn-hud-link\s*\{[^}]*flex-shrink:\s*0/);
  assert.match(content, /\.btn-hud-link\s*\{[^}]*clip-path:\s*polygon/);
  assert.match(content, /\.action-btn\s*\{[^}]*clip-path:\s*polygon/);

  // Zıt Renkli Sohbet Balonları (User Cyan / AI Crimson)
  assert.match(content, /\.chat-msg\.user\s*\{[^}]*rgba\(40,\s*217,\s*236/);
  assert.match(content, /\.chat-msg\.ai\s*\{[^}]*rgba\(255,\s*48,\s*86/);

  // Alt Bar Mikrofon Ikonu Ortalama (5 Kolonlu Grid)
  assert.match(content, /\.bottom-dock\s*\{[^}]*grid-template-columns:\s*1fr 1fr 56px 1fr 1fr/);
  assert.match(content, /\.bottom-dock\s*\{[^}]*justify-items:\s*center/);
  // 2026-11-05 kullanici karari: alt ortadaki mikrofon yerine PC ekrani simgesi; ustteki EKRAN yazili dugme kalkti
  assert.match(content, /class="vox-trigger-btn" id="btnPcScreen"[^>]*aria-label="PC ekranını aç"/);
  assert.doesNotMatch(content, /id="dockVoxBtn"|<span>EKRAN<\/span>/);
  // PC ekrani yatay kip: Android tam ekran + yatay kilit, iOS'ta ipucu; kapaninca birakilir
  assert.match(content, /screen\.orientation\.lock\('landscape'\)/);
  assert.match(content, /id="pcScrRot"/);
  // iki parmakla yakinlastirma: tarayici dokunusu almaz, olcek 1-5 arasi
  assert.match(content, /\.pc-scr-view \{[^}]*touch-action: none/);
  assert.match(content, /Math\.min\(5, Math\.max\(1, z\.k0 \* pr\.d \/ z\.d0\)\)/);
  assert.match(content, /function close\(\)\{[^}]*unlandscape\(\)/);
  assert.match(content, /@media \(orientation: landscape\) and \(max-height: 600px\)/);

  // Mobil Sohbet /command Entegrasyonu
  assert.match(content, /fetch\('\/command'/);
  assert.match(content, /body:\s*JSON\.stringify\(\{\s*command:\s*text,\s*client:\s*'mobile'/);

  // FEED seridi kalkti (2026-11-01): ayni bilgi ust kartta. Sohbet yaniti markdown ile, okunur yazi tipiyle.
  assert.doesNotMatch(content, /class="ticker-tag">FEED<\/div>/);
  assert.match(content, /class="msg-body">\$\{md\(data\.reply/);

  // Kara-Kizil Tema Butunlugu (Olaylar, Bugun, Tunel)
  assert.match(content, /id="viewApprovals"/);
  assert.match(content, /id="viewToday"/);
  assert.match(content, /id="viewTimeline"/);
  assert.match(content, /id="btnRollbackLast"/);
  assert.match(content, /fetch\('\/api\/receipt\/undo'/);
});

test('mobile-hud: /api/mobile/telemetry ucu context ve sistem metriklerini doner', () => {
  const routesPath = path.resolve(__dirname, '..', 'services', 'hud', 'routes-ops.js');
  const code = fs.readFileSync(routesPath, 'utf8');
  assert.ok(code.includes("'/api/mobile/telemetry'"), 'routes-ops.js /api/mobile/telemetry rotasini icermelidir');

  const CG = require('../services/core/context-graph');
  const act = CG.activeContext();
  assert.ok(act);
  assert.ok(typeof act.summary === 'string');
});

// Telefon (a), kullanici karari 2026-11-05: PC ekrani dugmesi ayni uclari kullanir; dongu yalniz acikken
test('mobile-hud: PC ekrani dugmesi ve goruntuleyici', () => {
  const c = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8');
  assert.match(c, /id="btnPcScreen"/);
  assert.match(c, /id="pcScr" role="dialog"/);
  assert.match(c, /\/api\/screen\.jpg\?w=/);
  assert.match(c, /\/api\/screen\/input/);
  assert.match(c, /if \(!s\.open\) return;/);
  assert.match(c, /op: 'key', key: 'enter'/);
});

// Telefon (b), 2026-11-05: telefon sohbeti masaustu HUD ile ayni 'hud' kanalindan gecmis + artimli eszamanlama; ayni mesaj iki kez yazilmaz
test('mobile-hud: sohbet eszamanlama', () => {
  const c = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8');
  assert.match(c, /\/api\/messages\?channel=hud&limit=40/);
  assert.match(c, /\/api\/messages\?channel=hud&since=/);
  assert.match(c, /chatSync\.seen\.has\(id\)/);
  assert.match(c, /!full && chatSync\.sending/);
  assert.match(c, /data\.userMsgId/);
});

// Telefon (c/d), 2026-11-05: bildirim dugmesi durum gosterir, hatayi soyler, kapatinca abonelik sunucudan silinir, anahtar degisince yeniden abone olur
test('mobile-hud: bildirim dugmesi ve push aboneligi', () => {
  const c = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8');
  assert.match(c, /function pushBtn\(state\)/);
  assert.match(c, /\/api\/push\/unsubscribe/);
  assert.match(c, /applicationServerKey\) \{ const old = new Uint8Array/);
  assert.match(c, /\/api\/push\/test/);
  assert.match(c, /isSecureContext/);
  assert.doesNotMatch(c, /catch \(err\) \{\}/);
});

test('push: abonelik kaldirma ve son hata', () => {
  const push = require('../services/core/push');
  push.subscribe({ endpoint: 'https://push.example.test/x1', keys: {} }, 'ua');
  assert.equal(push.has('https://push.example.test/x1'), true);
  assert.equal(push.unsubscribe('https://push.example.test/x1'), 1);
  assert.equal(push.has('https://push.example.test/x1'), false);
  assert.ok('lastError' in push);
});

// Telefon (e), 2026-11-05: sesli giris sohbetin icinde (tam ekran katman yok); mikrofon dugmesi giris satirinda, iptal gondermez
test('mobile-hud: sesli giris sohbetin icinde', () => {
  const c = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8');
  const chat = c.slice(c.indexOf('id="viewChat"'), c.indexOf('id="viewApprovals"'));
  assert.match(chat, /id="voxOverlay"/); assert.match(chat, /id="chatMicBtn"/); assert.match(chat, /id="btnVoxCancel"/);
  assert.doesNotMatch(c, /\.vox-overlay \{\s*position: absolute;/);
  assert.match(c, /function cancelVox\(\) \{[^\n]*rec\.onstop = null/);
  assert.match(c, /chatTab\.click\(\)/);
});

// Ekler (2026-11-05): bildirimden tek dokunusla o onay karti; baglanti kopunca acik uyari
test('mobile-hud: onay kartina tek dokunus ve baglanti uyarisi', () => {
  const c = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8');
  const sw = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'sw.js'), 'utf8');
  assert.match(sw, /'\/m#onay-' \+ Number\(id\)/);
  assert.ok(c.includes('/^#onay-(\\d+)$/.exec(h)'));
  assert.match(c, /go\.onclick = \(\) => focusApproval\(Number\(p\.id\)\)/);
  assert.match(c, /id="connBar" role="alert" hidden/);
  assert.match(c, /CONN\.fails >= 2 \|\| !navigator\.onLine/);
});

// Satir ici betiklerin hepsi derlenebilir olmali (2026-11-05: bir tirnak hatasi butun telefon betigini durdurmustu)
test('mobile-hud: satir ici betikler sozdizimi hatasiz', () => {
  const c = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'm.html'), 'utf8'); let n = 0;
  for (const m of c.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)) { n++; assert.doesNotThrow(() => new Function(m[1]), 'betik ' + n); }
  assert.ok(n >= 5);
});
