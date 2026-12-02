// Turkce ses: yerel tanima/konusma sarmalayicisi (sahte surec), sinirlar, gecici dosya temizligi ve HUD route'lari.
// Gercek Python, model, mikrofon veya ag YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const VoiceTr = require('../services/voice-tr');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(300)]);

function rig(reply, over = {}) {
  const r = { calls: [] }; const py = path.join(tmp, 'py-tr.exe'), script = path.join(tmp, 'voice_tr.py'); fs.writeFileSync(py, ''); fs.writeFileSync(script, '');
  r.spawnImpl = (file, args, opts) => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); let stdin = Buffer.alloc(0); c.stdin = { write: d => { stdin = Buffer.concat([stdin, Buffer.from(d)]); }, end() {} }; c.kill = () => {};
    r.calls.push({ file, args, opts, stdin: () => stdin.toString('utf8'), fileExisted: args[2] === 'transcribe' ? fs.existsSync(args[3]) : null });
    setImmediate(() => { if (args[2] === 'speak') fs.writeFileSync(args[3], WAV); c.stdout.emit('data', Buffer.from(JSON.stringify(typeof reply === 'function' ? reply(args) : reply))); c.emit('exit', 0); }); return c; };
  r.v = new VoiceTr({ spawnImpl: r.spawnImpl, python: py, script, tmpDir: path.join(tmp, 'vtr-' + Math.random().toString(16).slice(2)), testMode: false, killed: () => false, ...over }); return r;
}

test('tanima: sabit komut, kabuksuz, izinli ortam; gecici ses dosyasi islemden sonra silinir', async () => {
  const r = rig({ ok: true, text: 'Merhaba Mergen', audioSeconds: 2.1, seconds: 1.2, provider: 'faster_whisper_local' });
  const out = await r.v.transcribe(Buffer.alloc(500, 1), '.webm'); assert.deepEqual([out.text, out.language, out.provider], ['Merhaba Mergen', 'tr', 'faster_whisper_local']);
  const c = r.calls[0]; assert.deepEqual(c.args.slice(0, 3).map(a => path.basename(a)), ['-u', 'voice_tr.py', 'transcribe']); assert.equal(c.fileExisted, true); assert.equal(fs.existsSync(c.args[3]), false, 'gecici dosya silindi');
  assert.equal(c.opts.shell, undefined); assert.equal(c.opts.env.HF_HUB_OFFLINE, '1'); assert.equal(Object.keys(c.opts.env).some(k => /KEY|TOKEN|SECRET|PASSWORD/i.test(k)), false);
  await assert.rejects(() => r.v.transcribe(Buffer.alloc(10)), /TR_VOICE_AUDIO_REQUIRED/); await assert.rejects(() => r.v.transcribe(Buffer.alloc(VoiceTr.LIMITS.maxAudioBytes + 1)), /TR_VOICE_AUDIO_TOO_LARGE/); await assert.rejects(() => r.v.transcribe(Buffer.alloc(500), '.exe'), /TR_VOICE_AUDIO_TYPE/);
  assert.equal(r.calls.length, 1, 'gecersiz girdi surec baslatmaz');
});

test('konusma: metin stdin ile gider, WAV doner, dosya silinir; sinirlar ve hata kodlari', async () => {
  const r = rig({ ok: true, seconds: 3.2, provider: 'supertonic_local', voice: 'M5' });
  const out = await r.v.speak('Merhaba, nasılsın?'); assert.equal(out.wav.toString('ascii', 0, 4), 'RIFF'); assert.equal(out.voice, 'M5'); assert.equal(r.calls[0].stdin(), 'Merhaba, nasılsın?'); assert.equal(fs.existsSync(r.calls[0].args[3]), false);
  assert.equal(r.calls[0].args.includes('Merhaba, nasılsın?'), false, 'metin komut satirina konmaz');
  await assert.rejects(() => r.v.speak('  '), /TR_VOICE_TEXT_REQUIRED/); await assert.rejects(() => r.v.speak('a'.repeat(VoiceTr.LIMITS.maxChars + 1)), /TR_VOICE_TEXT_TOO_LONG/);
  const bad = rig({ ok: false, error: 'TR_VOICE_ENGINE_MISSING' }); await assert.rejects(() => bad.v.speak('x'), /TR_VOICE_ENGINE_MISSING/); assert.equal(bad.v.busy, false, 'hata sonrasi mesgul kalmaz');
});

test('kapilar: test modu, kill switch, kurulu degil ve es zamanli istek reddedilir', async () => {
  await assert.rejects(() => rig({ ok: true }, { testMode: true }).v.speak('x'), /TR_VOICE_TEST_MODE/); await assert.rejects(() => rig({ ok: true }, { killed: () => true }).v.speak('x'), /KILL_SWITCH_ACTIVE/);
  await assert.rejects(() => rig({ ok: true }, { python: path.join(tmp, 'yok.exe') }).v.speak('x'), /TR_VOICE_NOT_INSTALLED/);
  const r = rig({ ok: true, seconds: 1 }); const p = r.v.speak('bir'); await assert.rejects(() => r.v.speak('iki'), /TR_VOICE_BUSY/); await p; assert.equal(r.calls.length, 1);
  assert.deepEqual(await rig({ ok: true }, { testMode: true }).v.health(), { ok: false, reason: 'TR_VOICE_TEST_MODE' });
  const h = await rig({ ok: true, tts: true, stt: true, voice: 'M5', sttModel: 'small' }).v.health(); assert.equal(h.ok, true); assert.equal(h.network, false);
});

test('HUD: route lar yalniz yerel; sayfa kaydi ve metni saklamaz; betik ag kullanmaz; Kokoro politikasi degismedi', () => {
  const routes = src('services/hud/routes-ops.js'); assert.ok(routes.includes(".add('GET', '/voice-tr'")); assert.ok(routes.includes(".add('GET', '/api/voice-tr/health'"));
  const seg = p => { const i = routes.indexOf(".add('POST', '" + p + "'"); assert.ok(i > 0, p); return routes.slice(i, routes.indexOf('.add(', i + 10)); };
  assert.ok(seg('/api/voice-tr/transcribe').includes('{ local: true }'), 'yazi dokumu yerel');
  // kullanici karari 2026-11-01: seslendirme oturumlu telefon HUD'una da acik (sesli soruya sesli yanit); yalniz metni sese cevirir
  assert.ok(!seg('/api/voice-tr/speak').includes('{ local: true }'), 'seslendirme telefona acik');
  const page = src('apps/hud/voice-tr.html'); assert.doesNotMatch(page, /localStorage|indexedDB|setInterval/); assert.ok(page.includes("fetch('/api/voice-tr/transcribe'")); assert.ok(page.includes("fetch('/command'"));
  const py = src('studio/voice_tr.py'); assert.doesNotMatch(py, /requests\.|urllib|http\.client|socket\./); assert.ok(py.includes('language="tr"')); assert.ok(py.includes('HF_HUB_OFFLINE'));
  const js = src('services/voice-tr.js').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(js, /fetch\(|shell:\s*true|exec\(/);
  const P = require('../services/voice/policy'); assert.ok(P.TEXT_ONLY_LOCALES.includes('tr'), 'Kokoro politikasinda Turkce hala yalniz metin'); assert.equal(Object.keys(P.KOKORO_LOCALES).includes('tr'), false);
});

test('yerel ses dilleri: on bir dil; dil sabit listeden; bilinmeyen dil alt surec baslatmadan reddedilir', async () => {
  assert.deepEqual(VoiceTr.LANGS, ['tr', 'de', 'ru', 'ar', 'ko', 'en', 'es', 'fr', 'it', 'pt', 'ja'], 'tek ses (Supertonic) kuruluysa on bir dil; Cince ve Hintce burada yok');
  const v = new VoiceTr({ spawnImpl: () => { throw new Error('baslatilmamali'); }, python: process.execPath, script: __filename, testMode: false, killed: () => false });
  for (const bad of ['zh', 'hi', 'xx', '', '../tr', 'tr;rm', null, 5]) await assert.rejects(() => v.speak('Hallo', bad), /TR_VOICE_LANG_UNSUPPORTED/, String(bad));
  const py = src('studio/voice_tr.py'); assert.ok(py.includes('if lang not in ST_LANGS: out({"ok": False, "error": "TR_VOICE_LANG_UNSUPPORTED"}, 2)'));
  assert.doesNotMatch(py, /piper|PiperVoice|VOICES|TR_VOICE_MODEL_MISSING/i, 'GPL lisansli eski ses paketi betikte yok'); assert.doesNotMatch(py, /requests\.|urllib|http\.client|socket\./);
  const js = src('services/voice-tr.js'); assert.ok(js.includes("lang === 'tr' ? ['speak', f] : ['speak', f, lang]"), 'Turkce cagri bicimi degismedi'); assert.ok(src('services/hud/routes-ops.js').includes("voiceTr().speak(b.text, b.lang === undefined ? 'tr' : String(b.lang), { voice:"), 'ses ucu: dil + secili ses (voice-style, 2026-10-17)');
});

test('tek ses (Supertonic 3, M5): on bir dil ayni ses; indirme yok; motor yoksa yedek motor yok (fail-closed); saglik ucu motoru ve dilleri bildirir', () => {
  const py = src('studio/voice_tr.py'); assert.ok(py.includes('ST_VOICE = "M5"')); assert.ok(py.includes('ST_LANGS = ("en", "tr", "de", "ru", "ar", "ko", "ja", "es", "fr", "it", "pt")'));
  assert.ok(py.includes('TTS(model_dir=ST_DIR, auto_download=False)'), 'model indirilmez'); assert.ok(py.includes('if not st_ready(): out({"ok": False, "error": "TR_VOICE_ENGINE_MISSING"}, 3)'), 'motor yoksa ses uretilmez');
  assert.ok(py.includes('"engine": "supertonic_local", "languages": list(ST_LANGS) if tts else []')); assert.doesNotMatch(py, /requests.|urllib|http.client|socket./);
  assert.ok(src('services/voice-tr.js').includes("'MERGEN_SUPERTONIC_DIR'"));
  const VR = require('../apps/hud/assets/hud-voice-replies.js'); assert.equal(VR.route('en'), 'tts', 'sunucu bildirmeden once Ingilizce mevcut uca gider');
  assert.deepEqual(VR.setLocal(['en', 'tr', 'ja', 'EN', '../x', 5, 'zh-CN']), ['en', 'tr', 'ja'], 'yalniz iki harfli dil kodlari'); assert.equal(VR.route('en'), 'local'); assert.equal(VR.route('ja'), 'local'); assert.equal(VR.route('zh-CN'), 'tts', 'Cince Kokoro da kalir'); assert.equal(VR.route('de'), null, 'sunucunun bildirmedigi dil yerel uca gitmez');
  assert.deepEqual(VR.setLocal([]), ['en', 'tr', 'ja'], 'bos liste mevcut durumu bozmaz'); VR.setLocal(VR.LOCAL);
  const tr = src('apps/hud/assets/hud-voice-tr.js'); assert.ok(tr.includes("realFetch('/api/voice-tr/health')")); assert.ok(tr.includes('win.MergenVoiceReplies.setLocal(LOCAL)'));
});

test('surekli ses sureci: bir kez baslar, istekler ayni surece gider; hata sureci dusurmez; surec olurse tek seferlik kipe doner; ag portu yok', async () => {
  const { EventEmitter } = require('events'); const os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-vw-')); const py = path.join(dir, 'py.exe'), script = path.join(dir, 'voice_tr.py'); fs.writeFileSync(py, ''); fs.writeFileSync(script, '');
  const wav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(60)]); const spawns = []; let mode = 'ok';
  const spawnImpl = (bin, args) => { const ch = new EventEmitter(); ch.stdout = new EventEmitter(); ch.stderr = new EventEmitter(); ch.killed = false; ch.kill = () => { if (!ch.killed) { ch.killed = true; setImmediate(() => ch.emit('exit', 0)); } }; spawns.push({ args: args.slice(2), ch });
    const say = o => ch.stdout.emit('data', Buffer.from(JSON.stringify(o) + '\n'));
    if (args[2] === 'serve') { ch.stdin = { write: line => { const j = JSON.parse(line); setImmediate(() => { if (mode === 'die') return ch.kill(); if (j.text === 'boom') return say({ id: j.id, ok: false, error: 'TR_VOICE_FAILED' }); fs.writeFileSync(j.out, wav); say({ id: j.id, ok: true, provider: 'supertonic_local', voice: 'M5', lang: j.lang, seconds: 1 }); }); }, end() {} };
      setImmediate(() => say(mode === 'missing' ? { ready: false, error: 'TR_VOICE_ENGINE_MISSING' } : { ready: true })); }
    else { let input = ''; ch.stdin = { write: b => { input += b; }, end: () => setImmediate(() => { fs.writeFileSync(args[3], wav); ch.stdout.emit('data', Buffer.from(JSON.stringify({ ok: true, provider: 'supertonic_once', voice: 'x', seconds: 1 }))); ch.emit('exit', 0); }) }; }
    return ch; };
  const mk = () => new VoiceTr({ spawnImpl, python: py, script, tmpDir: path.join(dir, 't' + Math.random().toString(16).slice(2)), testMode: false, killed: () => false, persistent: true, idleMs: 60000 });
  const v = mk(); const a = await v.speak('Hello there.', 'en'); const b = await v.speak('Merhaba.', 'tr');
  assert.deepEqual([a.provider, a.voice, b.lang], ['supertonic_local', 'M5', 'tr']); assert.equal(spawns.length, 1, 'iki istek tek surec'); assert.deepEqual(spawns[0].args, ['serve']); assert.equal(v.workerStatus().running, true);
  await assert.rejects(() => v.speak('boom', 'en'), /TR_VOICE_FAILED/); assert.equal(spawns.length, 1, 'istek hatasi sureci dusurmez ve tek seferlik kipe gecirmez'); assert.equal((await v.speak('Again.', 'en')).provider, 'supertonic_local');
  assert.deepEqual(fs.readdirSync(v.tmpDir), [], 'gecici ses dosyalari silinir');
  mode = 'die'; const c = await v.speak('Hello.', 'en'); assert.equal(c.provider, 'supertonic_once', 'surec olurse ayni betik tek seferlik calisir'); assert.equal(spawns[spawns.length - 1].args[0], 'speak'); assert.equal(v.workerStatus().running, false);
  mode = 'missing'; const m = mk(); const n0 = spawns.length; await m.speak('Hello.', 'en'); await m.speak('Hello.', 'en'); assert.equal(spawns.length - n0, 3, 'motor yoksa surec bir kez denenir, sonra dogrudan tek seferlik'); assert.equal(m.workerStatus().persistent, false);
  mode = 'ok'; const k = mk(); await k.speak('Hello.', 'en'); k.stopWorker(); assert.equal(k.workerStatus().running, false);
  const off = new VoiceTr({ spawnImpl, python: py, script, tmpDir: path.join(dir, 'off'), testMode: false, killed: () => false }); const n1 = spawns.length; await off.speak('Hello.', 'en'); assert.equal(spawns[n1].args[0], 'speak', 'sahte alt surecle varsayilan: surekli surec kapali');
  const pysrc = src('studio/voice_tr.py'); const fn = pysrc.slice(pysrc.indexOf('def serve():'), pysrc.indexOf('STT_MODEL = os.environ.get')); assert.doesNotMatch(fn, /socket|listen\(|\.bind\(|http/i, 'ag portu acilmaz'); assert.match(fn, /os\.path\.exists\(path\)/, 'var olan dosyanin uzerine yazilmaz');
  const js = src('services/voice-tr.js'); assert.match(js, /process\.once\('exit'/, 'Mergen kapaninca surec sonlanir'); assert.match(js, /workerIdleMs: 10 \* 60 \* 1000/); assert.doesNotMatch(js.replace(/^\s*\/\/.*$/gm, ''), /fetch\(|shell:\s*true|exec\(|listen\(/);
});

test('konusma: emoji ve gorunmez birlestiriciler sese gitmez (U+FE0F motoru bozuyordu, 2026-10-17)', async () => {
  assert.equal(VoiceTr.speakable('Merhaba ⚠️ dünya 📢.'), 'Merhaba dünya .');
  assert.equal(VoiceTr.speakable('👍🏽 🇹🇷 1️⃣'), '1');
  const r = rig({ ok: true, seconds: 0.5, provider: 'supertonic' });
  await r.v.speak('Bildirimler ⚠️ hazir.', 'tr'); assert.equal(/[️⚠]/.test(r.calls[0].stdin()), false);
  await assert.rejects(() => r.v.speak('⚠️📢', 'tr'), /TR_VOICE_TEXT_REQUIRED/);
});

test('surekli stt sureci: transcribe istekleri surekli surece gider, beam optimizasyonu calisir, surec duserse tek seferlik kipe duser', async () => {
  const { EventEmitter } = require('events'); const os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-stt-')); const py = path.join(dir, 'py.exe'), script = path.join(dir, 'voice_tr.py'); fs.writeFileSync(py, ''); fs.writeFileSync(script, '');
  const dummyAudio = Buffer.alloc(1000, 1); const spawns = []; let mode = 'ok'; const receivedCmds = [];
  const spawnImpl = (bin, args) => {
    const ch = new EventEmitter(); ch.stdout = new EventEmitter(); ch.stderr = new EventEmitter(); ch.killed = false; ch.kill = () => { if (!ch.killed) { ch.killed = true; setImmediate(() => ch.emit('exit', 0)); } }; spawns.push({ args: args.slice(2), ch });
    const say = o => ch.stdout.emit('data', Buffer.from(JSON.stringify(o) + '\n'));
    if (args[2] === 'serve') {
      ch.stdin = {
        write: line => {
          const j = JSON.parse(line);
          receivedCmds.push(j);
          setImmediate(() => {
            if (mode === 'die') return ch.kill();
            if (j.in && j.in.includes('boom')) return say({ id: j.id, ok: false, error: 'TR_VOICE_FAILED' });
            if (j.cmd === 'transcribe') {
              say({ id: j.id, ok: true, provider: 'faster_whisper_local', text: 'evet', language: j.lang || 'tr', audioSeconds: 2, seconds: 0.3 });
            }
          });
        },
        end() {}
      };
      setImmediate(() => say({ ready: true }));
    } else {
      ch.stdin = {
        write: () => {},
        end: () => setImmediate(() => {
          ch.stdout.emit('data', Buffer.from(JSON.stringify({ ok: true, provider: 'faster_whisper_once', text: 'tek-sefer', language: 'tr', audioSeconds: 2, seconds: 2.5 })));
          ch.emit('exit', 0);
        })
      };
    }
    return ch;
  };
  const v = new VoiceTr({ spawnImpl, python: py, script, tmpDir: path.join(dir, 't' + Math.random().toString(16).slice(2)), testMode: false, killed: () => false, persistent: true, idleMs: 60000 });
  const a = await v.transcribe(dummyAudio, '.wav', 'tr');
  const b = await v.transcribe(dummyAudio, '.wav', 'en', { beam_size: 1 });
  assert.equal(a.text, 'evet');
  assert.equal(a.provider, 'faster_whisper_local');
  assert.equal(spawns.length, 1, 'iki stt istegi tek surecte calisir');
  assert.equal(receivedCmds[0].cmd, 'transcribe');
  assert.equal(receivedCmds[0].beam_size, 1, 'varsayilan kisa komut beam=1');
  assert.equal(receivedCmds[1].lang, 'en');
  assert.equal(fs.readdirSync(v.tmpDir).length, 0, 'gecici ses dosyalari silinir');
  mode = 'die';
  const c = await v.transcribe(dummyAudio, '.wav', 'tr');
  assert.equal(c.provider, 'faster_whisper_once', 'surec duserse tek seferlik kipe duser');
  assert.equal(spawns[spawns.length - 1].args[0], 'transcribe');
  v.stopWorker();
});
