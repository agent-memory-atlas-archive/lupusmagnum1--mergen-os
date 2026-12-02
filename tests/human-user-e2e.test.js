process.env.MERGEN_SAFE_MODE = '1';
require('./helpers/env');   // gecici veri ve calisma klasoru (test-isolation)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

test('Human User E2E: 1. Centik tusu HUD arayuzunden tamamen kaldirildi mi?', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../apps/hud/index.html'), 'utf8');
  assert.equal(indexHtml.includes('id="nixyBtn"'), false, 'nixyBtn butonu bulunmamali');
  assert.equal(indexHtml.includes("$('nixyBtn')"), false, 'nixyBtn tiklama isleyicisi bulunmamali');
});

test('Human User E2E: 2. Duvar kagidi ekolayzir sabit kipirdama (ambient jitter) kapatildi mi?', () => {
  // Yalniz depodaki kaynak sinanir (depo disindaki Lively kopyasi testin konusu degil)
  const wpApp = fs.readFileSync(path.join(__dirname, '../apps/hud/wallpaper.html'), 'utf8');
  const props = JSON.parse(fs.readFileSync(path.join(__dirname, '../apps/hud/LivelyProperties.json'), 'utf8'));
  assert.match(wpApp, /let ambientEqualizer = false;/);
  assert.equal(props.ambientEqualizer.value, false);
});

test('Human User E2E: 3. Mobil Tam HUD dugmesi ve uzak erisim onboarding acilmasini engelliyor mu?', () => {
  const srv = fs.readFileSync(path.join(__dirname, '../services/hud-server.js'), 'utf8');
  const idx = fs.readFileSync(path.join(__dirname, '../apps/hud/index.html'), 'utf8');

  // Server should permit GET /api/onboarding on remote/mobile
  assert.match(srv, /url\.pathname === '\/api\/onboarding' && req\.method === 'GET'/);
  // Index.html should only open sheet if done === false explicitly
  assert.match(idx, /o && o\.done === false && window\.openSheet/);
});

test('Human User E2E: 4. Gorsel ve dosya yuklemede idle durumu gosterimi (hud-attach.js)', () => {
  const attJs = fs.readFileSync(path.join(__dirname, '../apps/hud/assets/hud-attach.js'), 'utf8');
  assert.ok(attJs.includes('hxAttachTray'), 'Görsel önizleme tepsisi olmalı');
  assert.ok(attJs.includes('Hazır (Idle)'), 'Idle durumu metni olmalı');
  assert.ok(attJs.includes('hx-attach-chip'), 'Chip bileşeni olmalı');
  assert.ok(!attJs.includes('innerHTML'), 'Güvenlik kuralı: innerHTML kullanılmamalı');
});

test('Human User E2E: 5. Mergen Ajanina disaridan gorsel verildiginde multimodal gorsel cozumleniyor mu?', async () => {
  const Agent = require('../services/core/agent');
  const llm = require('../services/core/llm');
  const attachMod = require('../services/attachments');

  // Gecici bir test gorseli olustur ve attachMod ile kaydet
  const tmpDir = path.join(process.env.MERGEN_WORKSPACE, 'attachments');   // helpers/env: gecici calisma klasoru
  fs.mkdirSync(tmpDir, { recursive: true });
  const testId = 'a1b2c3d4e5f6';
  const testFile = path.join(tmpDir, `${testId}-test_sample.png`);
  // 1x1 saydam PNG baytlari
  const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  fs.writeFileSync(testFile, png1x1);

  try {
    const loc = attachMod.locate(testId);
    assert.equal(loc.name, 'test_sample.png');

    // Ajan mesaj cozumleyicisini sına
    const fakeLlm = {
      name: 'mock',
      model: 'mock-model',
      async chat({ messages }) {
        const last = messages[messages.length - 1];
        assert.ok(last.images && last.images.length > 0, 'Model gorsel verilerini multimodal olarak almali');
        assert.equal(last.images[0].name, 'test_sample.png');
        assert.equal(last.images[0].mimeType, 'image/png');
        assert.ok(last.images[0].data.length > 0);
        return { text: 'Görseli inceledim, 1x1 piksel test görseli.', toolCalls: [] };
      }
    };

    const agent = new Agent({ llm: fakeLlm });
    const reply = await agent.handle(`[ek:${testId} test_sample.png] bu resme bak`, { channel: 'test', persist: false });
    assert.match(reply.reply, /Görseli inceledim/);
  } finally {
    try { fs.unlinkSync(testFile); } catch (_) {}
  }
});

test('Human User E2E: 6. Centik / Dynamic Island normal calisma kipinde aktif ve monitorde acilabilir mi?', () => {
  const py = fs.readFileSync(path.join(__dirname, '../sidecars/companion.py'), 'utf8');
  // Bosta ada gorunur ("idle"); kullanici "Centigi Gizle" derse gizlenir (2026-10-23)
  assert.match(py, /def island_kind\(\):\r?\n\s+if st\.get\("pending"\): return "ap"\r?\n\s+if sess\.get\("app"\): return "k1"\r?\n[^\n]*"voice"\r?\n\s+if st\.get\("autohide"\):\r?\n[^\n]*\r?\n\s+return "idle" if mon and near_island\(x, y, mon\) else None\r?\n\s+return "idle"/);
  // Oyunlar harici maximized pencereler engellenmemeli
  assert.ok(py.includes('is_game_app and edge: return False, w_curr'), 'Maximized uygulamalarda centik calismali');
  // Ada uzerine gelince ya da tiklayinca acilir
  // 2026-10-24: ada ustune gelince uygulamaya gore bekler (HOVER_MS), cikinca iptal; tiklama hemen acar
  assert.ok(py.includes('icv.bind("<Enter>", island_hover_start); icv.bind("<Leave>", island_hover_stop)') && py.includes('island_open("island")))'));
  assert.match(py, /def island_hover_start[\s\S]{0,500}hover_delay_ms\(w\["exe"\], w\["cls"\]\)[\s\S]{0,200}root\.after\(int\(wait\)/);
});

test('Human User E2E: 7. Kullanici gorsel, senaryo ve ses kaydi verdiginde Video Studio dogrudan bu varliklari kullaniyor mu?', async () => {
  const Studio = require('../services/studio');
  const attachMod = require('../services/attachments');

  const tmpDir = path.join(process.env.MERGEN_WORKSPACE, 'attachments');   // helpers/env: gecici calisma klasoru
  fs.mkdirSync(tmpDir, { recursive: true });
  const imgId = 'f1e2d3c4b5a6';
  const imgFile = path.join(tmpDir, `${imgId}-user_photo.png`);
  fs.writeFileSync(imgFile, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

  const audioId = '1234567890ab';
  const audioFile = path.join(tmpDir, `${audioId}-user_voice.mp3`);
  fs.writeFileSync(audioFile, Buffer.from('FAKE_AUDIO_BYTES'));

  try {
    const studio = new Studio({ eventBus: { emit() {} }, llm: { async chat() { throw new Error('LLM cagrilmamali: kullanici varliklari kullanilmali'); } } });

    const userScript = 'Merhaba bu benim ozel urun tanitimim.\nIkinci sahnede urunun ozelliklerini goruyoruz.\nSon sahnede ise sitemize davet ediyoruz.';
    const sb = await studio.storyboard({
      channel: 'custom',
      topic: 'Ozel Urun Lansmani',
      script: userScript,
      images: [imgId],
      audio: audioId
    });

    assert.equal(sb.title, 'Ozel Urun Lansmani');
    assert.equal(sb.client_mode, true);
    assert.equal(sb.scenes.length, 3, 'Senaryodaki 3 satir 3 sahneye donusmeli');
    assert.equal(sb.scenes[0].say, 'Merhaba bu benim ozel urun tanitimim.');
    assert.equal(sb.scenes[0].visual.type, 'user_image');   // studio.py user_image turunu isler
    assert.equal(sb.scenes[0].visual.path, imgFile, 'Kullanici gorseli sahneye dogrudan atanmali');
    assert.equal(sb.audio_file, audioFile, 'Kullanicinin kendi ses kaydi atanmali');
  } finally {
    try { fs.unlinkSync(imgFile); } catch (_) {}
    try { fs.unlinkSync(audioFile); } catch (_) {}
  }
});

test('Human User E2E: 8. Sohbet balonlari hem kullanici hem asistan icin dolgulu ve uyumlu cam tasarimina sahip mi?', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../apps/hud/index.html'), 'utf8');
  const vnextCss = fs.readFileSync(path.join(__dirname, '../apps/hud/assets/hud-vnext.css'), 'utf8');

  // Hem kullanici hem de Mergen AI baloncuklari linear-gradient dolgulu olmali
  assert.match(indexHtml, /\.msg\.user \.bub\{[^}]*linear-gradient/);
  assert.match(indexHtml, /\.msg\.ai \.bub\{[^}]*linear-gradient/);

  assert.match(vnextCss, /body\.hx2 #chat \.msg \.bub\{background:linear-gradient/);
  assert.match(vnextCss, /body\.hx2 #chat \.msg\.user \.bub\{background:linear-gradient/);
});
