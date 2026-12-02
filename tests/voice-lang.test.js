'use strict';
// Sesli yanit sorunun dilinde (kullanici karari 2026-10-16): on iki dilin sezgisi ve sesin yolu.
require('./helpers/env');   // gecici veri klasoru (test yalitimi, 2026-10-17)
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const { guess, LANGS } = require('../services/voice/lang');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('on iki dil: yazi sistemi ve sik sozcuklerle', () => {
  const cases = { 'What is the weather like today?': 'en', 'Bugün hava nasıl?': 'tr', 'Wie ist das Wetter heute?': 'de', '¿Qué tiempo hace hoy?': 'es',
    'Quel temps fait-il?': 'fr', 'Che tempo fa oggi?': 'it', 'Como está o tempo hoje?': 'pt', 'Как погода?': 'ru', 'كيف الطقس؟': 'ar',
    '今日の天気はどうですか': 'ja', '오늘 날씨 어때요': 'ko', '今天天气怎么样': 'zh-CN', 'आज मौसम कैसा है': 'hi' };
  for (const [t, l] of Object.entries(cases)) assert.strictEqual(guess(t), l, t);
  assert.strictEqual(LANGS.length, 13);
  assert.strictEqual(guess('Mergen'), 'tr', 'kanit yoksa varsayilan Turkce'); assert.strictEqual(guess('Bildirimleri oku.'), 'tr', 'canli deneme 2026-10-17: Ingilizce saniliyordu'); assert.strictEqual(guess('not defterini kur'), 'tr', 'canli deneme 2026-11-11 (33): not sozcugu Ingilizce sanilmasin'); assert.strictEqual(guess('not defterini ac'), 'tr'); assert.strictEqual(guess('Open notepad'), 'en'); assert.strictEqual(guess('Read my notifications'), 'en'); assert.strictEqual(guess('çok'), 'tr'); assert.strictEqual(guess('Was ist für mich?'), 'de'); assert.strictEqual(guess('Çok güzel olmuş'), 'tr');
});

test('ses yolu: uyandirmada yerel ses sorunun dilinde; HUD devrinde acik niyet; sunucu ayni sezgiyi kullanir', () => {
  const py = src('sidecars/wake_sidecar.py');
  assert.match(py, /LOCAL_LANGS = \("tr", "en", "de", "ru", "ar", "ko", "ja", "es", "fr", "it", "pt"\)/);
  assert.ok(py.includes('audio_tr(reply, lang or "tr")'));
  assert.ok(src('apps/hud/index.html').includes("r.spoken(d.reply, d.lang||hudLang(), true)"), 'HUD devri sessiz kalmaz');
  assert.ok(src('app.js').includes("require('./services/voice/lang').guess(t)"));
  const c = src('sidecars/companion.py'); assert.ok(c.includes('if lang in ("zh-CN", "hi"): log('), 'yardimci ses kapisini atlamaz');
});

test('sesli komut ipucu kullanici mesajina eklenmez (sohbette "1-2 kisa cumle" gorunmuyordu): yalniz bu turun sistem talimatinda', () => {
  const hs = src('services/hud-server.js'), ag = src('services/core/agent.js');
  assert.doesNotMatch(hs, /handle\([^)]*\+[^)]*Sesli komut/, 'metne eklenmez');
  assert.ok(hs.includes("{ channel: 'hud', origin: 'wake', hint: cut + hint, followup: followup === true"));
  assert.ok(hs.includes("...(voice === true ? { hint: '(Sesli komut:"), '/command yalniz sabit ipucu; serbest metin kabul edilmez');
  assert.ok(ag.includes("systemPrompt((this.orchestrator ? ORCH_PROMPT : '') + turnHint, ctxText)"));
  assert.doesNotMatch(src('apps/hud/voice-tr.html'), /command:q\+/);
});

test('2026-11-11 (33) bulgu #2: sesli komutta (voice: true / wake) markdown imleri temizlenir ve yanit en cok 3 kisa cumleye iner', () => {
  const Agent = require('../services/core/agent');
  const raw = 'Here is what I can do:\n- **Daily tasks**: reminders, notes, and weather.\n- **PC Control**: open apps and manage files.\n- **Studio**: create videos and images.\n- **Research**: search the web.';
  const out = Agent.stripVoiceMarkdown(raw);
  assert.doesNotMatch(out, /[*#`_]|^\s*-/m, 'markdown kalmaz');
  const sentences = out.split(/(?<=[.!?])\s+/).filter(Boolean);
  assert.ok(sentences.length <= 3, 'en cok 3 cumle: ' + out);
  assert.strictEqual(Agent.stripVoiceMarkdown('Dolar 34.50 TL. Hava 18.5 derece.'), 'Dolar 34.50 TL. Hava 18.5 derece.');
});
