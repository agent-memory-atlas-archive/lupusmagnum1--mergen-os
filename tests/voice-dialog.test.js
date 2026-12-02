// Sesli sohbet akisi (voice-dialog/1): yanittan sonraki 8 sn penceresinde yerel "Mergen'e mi?" karari, durdurma sozleri,
// araya girme notu ve baglanti noktalari (sunucu, uyandirma sureci, HUD, centik). Gercek mikrofon, model veya ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const D = require('../services/voice/dialog');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const LAST = "Yarın İstanbul'da hava parçalı bulutlu, en yüksek sıcaklık 18 derece olacak.";
const yes = t => D.addressed(t, { lastReply: LAST }).addressed;

test('pencere: Mergen\'e yonelik sozler gecer', () => {
  for (const t of ['Peki cumartesi nasıl?', 'Yarın şemsiye almalı mıyım?', 'Mergen müziği aç', 'Teşekkürler', 'evet', 'Bunu bir de İngilizce söyle',
    'Sıcaklık kaç derece demiştin?', "YouTube'da caz çalar mısın", 'what about saturday?', 'Can you play some music?', 'Nixy, not al'])
    assert.equal(yes(t), true, t);
});

test('pencere: odadaki baska konusmalar elenir (hicbir yere gonderilmez)', () => {
  for (const t of ['Akşam ne yiyelim?', 'Ayşe, kapıyı kapatır mısın?', 'Annem aradı galiba', 'evet evet aynen öyle dedim ona', "let's go outside", 'Hm', 'hava güzelmiş', ''])
    assert.equal(yes(t), false, t);
  const r = D.addressed('Akşam ne yiyelim?', { lastReply: LAST }); assert.ok(r.reasons.includes('talking-to-others'));
});

test('durdurma sozleri: pencerede ve araya girerken yanit verilmez', () => {
  for (const t of ['dur', 'Sus!', 'yeter', 'Mergen dur', 'stop', 'tamam dur', 'iptal']) assert.equal(D.isStop(t), true, t);
  for (const t of ['durum nedir', 'durdur müziği', 'sustum']) assert.equal(D.isStop(t), false, t);
  assert.equal(D.addressed('dur', {}).stop, true);
});

test('araya girme: modele yanitin soylenen kismi not edilir; tekrar edilmez', () => {
  const full = LAST + ' Rüzgar hafif esecek. Akşam yağmur bekleniyor.';
  assert.equal(D.spokenPart(full, 0, 10), ''); assert.equal(D.spokenPart(full, 10, 10), full);
  const half = D.spokenPart(full, 6, 9); assert.ok(full.startsWith(half) && half.length > 0 && half.length < full.length);
  assert.match(D.interruptHint('Yarın hava bulutlu.', 'tr'), /keserek konuştu.*"Yarın hava bulutlu\."[\s\S]*tekrar etme/);
  assert.match(D.interruptHint('', 'en'), /cut off at the very start/); assert.ok(D.interruptHint('x'.repeat(900)).length < 700, 'not kisa tutulur');
  assert.equal(D.FOLLOWUP_SEC, 8, 'kullanici karari 2026-10-16');
});

test('sunucu: dur/eleme modelden, gunlukten ve HUD olayindan ONCE; araya girme notu son yanittan', () => {
  const s = src('services/hud-server.js'); const i = s.indexOf("url.pathname === '/api/voice-text'"); const body = s.slice(i, s.indexOf("url.pathname === '/api/voice'", i));
  const iStop = body.indexOf('VD.isStop(text)'), iFilter = body.indexOf('VD.addressed(text'), iThink = body.indexOf("state: 'thinking'"), iLog = body.indexOf("'system:log'"), iAgent = body.indexOf('this.agent.handle(');
  for (const [n, v] of Object.entries({ iStop, iFilter, iThink, iLog, iAgent })) assert.ok(v > 0, n);
  assert.ok(iStop < iThink && iFilter < iThink && iFilter < iLog && iFilter < iAgent, 'elenen soz gosterilmez, gunluge yazilmaz, modele gitmez');
  assert.ok(body.includes("if (followup === true)"), 'pencere eleme yalniz pencere sozunde'); assert.ok(body.includes('VD.spokenPart(this._voiceLast'), 'soylenen kisim sunucudaki son yanittan');
  assert.ok(body.includes('followupSec: VD.FOLLOWUP_SEC'));
});

test('uyandirma sureci: mikrofon kapanmaz; konusurken araya girme; 8 sn pencere; pencere metni gunluge yazilmaz', () => {
  const py = src('sidecars/wake_sidecar.py');
  assert.doesNotMatch(py, /stream\.stop\(\)/, 'mikrofon tur boyunca acik (araya girme ve pencere icin)');
  assert.ok(py.includes('def play_listen(q, ctx, samples=None, sr=0, est_sec=0.0):')); assert.ok(py.includes('if samples is not None: sd.stop()'), 'araya girilince ses hemen kesilir');
  assert.ok(py.includes('return "voice" if any(h in n for h in HEADPHONE_HINTS) else "word"'), 'kulaklikta ses, hoparlorde soz (kullanici karari)');
  assert.ok(py.includes('" hey m ergen " in t or " hey ergen " in t'), 'konusurken tek basina "Mergen" yetmez (kendi sesi)');
  assert.ok(py.includes('audio = record_command(q, noise, wait_s=float(r.get("followupSec") or FOLLOWUP_SEC)); extra = {"followup": True}'));
  assert.ok(py.includes('"state": "interrupted"'), 'HUD caliyorsa susar'); assert.ok(py.includes('audio = record_command(q, noise, preroll=pre)'), 'kulaklikta konusmanin basi kaybolmaz');
  assert.ok(py.includes("log(\"pencere: Mergen'e yonelik degil, gonderilmedi (%d harf)\" % len(text)"), 'elenen metin yazilmaz, yalniz uzunluk');
  assert.ok(py.indexOf('if not follow: log(f"STT') > 0 && py.indexOf('if follow: log(f"STT [{lang}] (pencere):", text)') > py.indexOf('if r.get("ignored") or r.get("stop"):'), 'pencere metni yalniz kabul edilince yazilir');
});

test('HUD ve centik: araya girmede ses susar; pencere HUD cekirdeginde ve adada gorunur', () => {
  const h = src('apps/hud/index.html'); assert.ok(h.includes("if(st==='interrupted'){ voiceBargeIn(); return; }")); assert.ok(h.includes("setCore('listening','LISTENING · '+n+'S')"));
  const py = src('sidecars/companion.py'); assert.ok(py.includes('elif ev == "voice:wake": post(lambda d=dict(data): st.update(voice_until='));
  assert.ok(py.includes('if time.time() < st.get("voice_until", 0): return "voice"')); assert.equal(require('../config/companion-i18n.json').s.nx_isl_voice.length, 12);
});
