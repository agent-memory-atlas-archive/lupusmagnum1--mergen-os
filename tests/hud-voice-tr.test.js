// Ana sohbette Turkce sesli yanit (dugmesiz) ve "Hey Mergen" uyandirma calisma zamani. DOM, mikrofon, gercek surec veya ag YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const V = require('../apps/hud/assets/hud-voice-tr.js');
const W = require('../services/wake-runtime');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('seslendirilecek metin: bicim, baglanti, kod ve ek imleri cikarilir; cumle sinirinda kisaltilir', () => {
  assert.equal(V.speakable('Bak: https://ornek.com/x?y=1 burada.'), 'Bak: burada.'); assert.equal(V.speakable('Ek [ek:0123456789ab rapor.pdf] okundu.'), 'Ek okundu.');
  assert.equal(V.speakable('Once\n```js\nrm -rf /\n```\nsonra'), 'Once sonra'); assert.equal(V.speakable(null), ''); assert.equal(V.speakable('   '), '');
  const out = V.speakable('Bu bir cumledir. '.repeat(200)); assert.ok(out.length <= V.MAX_SPEAK); assert.ok(out.endsWith('.'), 'cumle sonunda biter');
});

test('dil sezgisi: Turkce yanit seslendirilir, Ingilizce yanit bu yoldan seslendirilmez', () => {
  for (const t of ['Bugün iki toplantınız var.', 'Tamam, not aldım.', 'Evet', 'Hava yağmurlu olacak', 'Bu bir deneme']) assert.equal(V.looksTurkish(t), true, t);
  for (const t of ['You have two meetings today.', 'Done.', 'OK', '', null]) assert.equal(V.looksTurkish(t), false, String(t));
});

test('betik: ayri dugme yok; yalniz mikrofonla baslayan istegin yaniti okunur; mevcut akis ve politika degismedi', () => {
  const js = src('apps/hud/assets/hud-voice-tr.js').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(js, /createElement\('button'\)|hxVoiceTr|getUserMedia|MediaRecorder/, 'TR dugmesi ve ayri kayit kaldirildi');
  assert.ok(js.includes("url === '/api/stt'") && js.includes("url === '/command' && pending"), 'yalniz ses tanimadan sonraki komut');
  assert.ok(js.includes('r.clone().json()'), 'yanit kopyasi okunur, degistirilmez'); assert.ok(js.includes("'/api/voice-tr/speak'")); assert.ok(js.includes('onReply(j.reply)'));
  assert.ok(js.includes("if (vr && vr.isOn && vr.isOn()) return;"), 'sesli yanit anahtari aciksa bu betik susar (cift ses olmaz)'); assert.ok(js.includes("var LOCAL = ['tr', 'de', 'ru', 'ar', 'ko'];")); assert.ok(js.includes('vr.spoken(speakable(text), hudLang(), true)'), 'yerel sesi olmayan dil oturumluk sesli yanita devredilir');
  assert.doesNotMatch(js, /https?:\/\/|localStorage|setInterval|innerHTML|SpeechRecognition/);
  assert.equal((src('apps/hud/index.html').match(/<script src="\/assets\/hud-voice-tr\.js"><\/script>/g) || []).length, 1);
  const P = require('../services/voice/policy'); assert.ok(P.TEXT_ONLY_LOCALES.includes('tr'), 'Kokoro politikasi degismedi');
});

function rig(over = {}) {
  const r = { spawns: [], children: [], open: false, logs: [] }; const home = fs.mkdtempSync(path.join(tmp, 'wake-')); fs.mkdirSync(path.join(home, '.venv', 'Scripts'), { recursive: true }); fs.mkdirSync(path.join(home, 'model')); fs.writeFileSync(path.join(home, '.venv', 'Scripts', 'python.exe'), '');
  const script = path.join(home, 'wake_sidecar.py'); fs.writeFileSync(script, '');
  r.spawnImpl = (file, args, opts) => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => { setImmediate(() => c.emit('exit', null)); return true; }; r.spawns.push({ file, args, opts }); r.children.push(c); if (r.onSpawn) r.onSpawn(c); return c; };
  r.rt = new W({ log: m => r.logs.push(m), killed: () => false, spawnImpl: r.spawnImpl, probe: async () => r.open, testMode: false, enabled: true, home, script, logDir: path.join(home, 'logs'), sleep: () => new Promise(x => setImmediate(x)), limits: { pollMs: 1, cooldownMs: 1, startTimeoutMs: 2000 }, ...over });
  return r;
}
const settle = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(x => setImmediate(x)); };

test('uyandirma calisma zamani: baslatma, sabit komut, model ve HUD adresi ortamda; zaten calisan/test modu/kill switch/kapali ayar', async () => {
  const r = rig(); r.onSpawn = () => { r.open = true; }; const s = await r.rt.start(); assert.deepEqual([s.state, s.managed, s.alwaysListening, s.wakePhrase], ['ready', true, true, 'Hey Mergen']);
  const c = r.spawns[0]; assert.deepEqual(c.args.map(a => path.basename(a)), ['-u', 'wake_sidecar.py']); assert.equal(c.opts.shell, undefined); assert.ok(c.opts.env.MERGEN_WAKE_MODEL.endsWith('model')); assert.equal(c.opts.env.MERGEN_WAKE_KWS, path.join(r.rt.home, 'kws'), 'anahtar sozcuk modeli MERGEN_HOME ortamina bagli kalmaz (2026-10-16: hic yuklenmiyordu)'); assert.match(c.opts.env.MERGEN_URL, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(Object.keys(c.opts.env).some(k => /KEY|TOKEN|SECRET|PASSWORD/i.test(k)), false); assert.equal((await r.rt.start()).state, 'ready'); assert.equal(r.spawns.length, 1);
  r.rt.stopNow(); await settle(); assert.equal(r.rt.status().state, 'stopped'); assert.equal(r.spawns.length, 1, 'durdurulan sidecar yeniden baslatilmaz');
  let x = rig(); x.open = true; assert.equal((await x.rt.start()).state, 'external'); assert.equal(x.spawns.length, 0);
  x = rig({ testMode: true }); assert.equal((await x.rt.start()).lastError, 'TEST_MODE'); x = rig({ killed: () => true }); assert.equal((await x.rt.start()).lastError, 'KILL_SWITCH_ACTIVE');
  x = rig({ enabled: false }); assert.equal((await x.rt.start()).state, 'disabled'); assert.equal(x.spawns.length, 0);
  x = rig(); fs.rmSync(path.join(x.rt.home, 'model'), { recursive: true }); assert.equal((await x.rt.start()).lastError, 'WAKE_RUNTIME_NOT_INSTALLED');
});

test('uyandirma: cokme -> en cok 3 yeniden baslatma; app.js baglantisi; sidecar Turkce yaniti yerel sesle okur', async () => {
  const r = rig(); r.onSpawn = c => { r.open = true; setImmediate(() => { r.open = false; c.emit('exit', 1); }); }; await r.rt.start(); await settle(300);
  assert.equal(r.spawns.length, 1 + W.LIMITS.maxRestarts); assert.equal(r.rt.status().lastError, 'WAKE_RESTART_LIMIT_REACHED');
  const app = src('app.js'); assert.match(app, /bootLater\('wake', 8000, \(\) => services\.wakeRuntime\.start\(\)\)/); assert.match(app, /'kokoro', 'wake'\]/); assert.match(app, /wakeRuntime\.stopNow\(\)/);
  const py = src('sidecars/wake_sidecar.py'); assert.ok(py.includes('def audio_tr(reply, lang="tr"):'), 'yanit sesi sorunun dilinde (sesli sohbet akisi: once ses alinir, sonra araya girme dinlenerek calinir)'); assert.ok(py.includes('"/api/voice-tr/speak"')); assert.ok(py.includes('"play": None if tr else "hud"')); assert.doesNotMatch(py, /edge_tts|edge-tts/);
  assert.doesNotMatch(src('services/wake-runtime.js').replace(/^\s*\/\/.*$/gm, ''), /schtasks|shell:\s*true|exec\(|0\.0\.0\.0/);
});

test('uyandirma: ikinci motor (sherpa-onnx KWS) Vosk ile birlikte; yuklenemezse Vosk calismaya devam eder; ag veya bulut yok', () => {
  const py = src('sidecars/wake_sidecar.py');
  assert.match(py, /ENGINE = os\.environ\.get\("MERGEN_WAKE_ENGINE", "both"\)\.lower\(\)/, 'varsayilan: iki motor birlikte');
  assert.match(py, /def kws_load\(\):[\s\S]*?if ENGINE == "vosk": return None, None[\s\S]*?except Exception as e:\s*\n\s*log\("KWS yuklenemedi; yalniz Vosk:", e\); return None, None/, 'hata uyandirmayi bozmaz');
  assert.match(py, /by_kws = kws_hit\(kws, kst, block\); by_vosk = ENGINE != "kws" and is_wake\(text\)/); assert.match(py, /if not \(by_vosk or by_kws\): continue/);
  assert.match(py, /if kws is None and ENGINE == "kws": by_vosk = is_wake\(text\)/, 'KWS istenip yuklenemezse Vosk yedegi');
  assert.match(py, /provider="cpu"/); const kws = py.slice(py.indexOf('def kws_load'), py.indexOf('def drain'));
  assert.doesNotMatch(kws, /urllib|http|requests|socket|subprocess/, 'anahtar sozcuk tespiti yereldir: ag ve alt surec yok');
  assert.ok(py.includes('KWS_KEYWORDS = ["\\u2581HE Y \\u2581ME R G EN @HEY_MERGEN"'), 'anahtar sozcuk kaynakta tanimli');
});
