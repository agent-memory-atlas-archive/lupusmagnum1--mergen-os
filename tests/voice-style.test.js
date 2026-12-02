// Mergen'in sesi (voice-style/1; kullanici karari 2026-10-17): paketteki on yerel sesten biri secilir; sohbet, "Hey Mergen" ve videolar ayni sesi kullanir.
// Gecici DB, sahte surec; gercek ses motoru, ag veya canli DB YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const VS = require('../services/voice/voice-style');
const VoiceTr = require('../services/voice-tr');
const Prov = require('../services/video/studio-provenance');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('secim: varsayilan M5; yalniz kurulu ve gecerli stil; secim kalici; kucuk harf kabul', () => {
  const { db } = require('../services/core/db'); const all = () => VS.VOICES.slice();
  assert.deepEqual(VS.VOICES, ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5']); assert.equal(VS.DEFAULT, 'M5');
  try { db.prepare("DELETE FROM ops_state WHERE k='voiceStyle'").run(); } catch (e) {}
  assert.equal(VS.get(), 'M5');
  assert.throws(() => VS.set('X9', { installed: all }), /VOICE_STYLE_INVALID/); assert.throws(() => VS.set('kokoro', { installed: all }), /VOICE_STYLE_INVALID/);
  assert.throws(() => VS.set('F3', { installed: () => ['M5'] }), /VOICE_STYLE_NOT_INSTALLED/);
  const s = VS.set('f2', { installed: all }); assert.equal(s.voice, 'F2'); assert.equal(VS.get(), 'F2'); assert.equal(s.voices.length, 10); assert.equal(s.voices.find(v => v.id === 'F2').label.tr, 'Kadın sesi');
  VS.set('M5', { installed: all });
});

test('ses ucu: secili ses hem tek seferlik surece (ortam) hem surekli surece (istek alani) gider; gecersiz stil surec baslatmaz', async () => {
  const calls = []; const py = path.join(tmp, 'py-vs.exe'), script = path.join(tmp, 'voice_tr_vs.py'); fs.writeFileSync(py, ''); fs.writeFileSync(script, '');
  const spawnImpl = (file, args, opts) => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.stdin = { write() {}, end() {} }; c.kill = () => {}; calls.push({ args, env: opts.env });
    setImmediate(() => { fs.writeFileSync(args[3], Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(300)])); c.stdout.emit('data', Buffer.from(JSON.stringify({ ok: true, seconds: 1, provider: 'supertonic_local', voice: opts.env.MERGEN_VOICE_STYLE }))); c.emit('exit', 0); }); return c; };
  const v = new VoiceTr({ spawnImpl, python: py, script, tmpDir: path.join(tmp, 'vs-' + Date.now()), testMode: false, killed: () => false });
  const r = await v.speak('Merhaba.', 'tr', { voice: 'F4' }); assert.equal(calls[0].env.MERGEN_VOICE_STYLE, 'F4'); assert.equal(r.voice, 'F4');
  await assert.rejects(() => v.speak('Merhaba.', 'tr', { voice: 'Z1' }), /TR_VOICE_STYLE_INVALID/); assert.equal(calls.length, 1);
  assert.ok(src('services/voice-tr.js').includes("JSON.stringify({ id, out: file, lang, text, ...(voice ? { voice } : {}) })"), 'surekli surec istegi sesi tasir');
  const py2 = src('studio/voice_tr.py'); assert.ok(py2.includes('if voice is not None and (voice not in ST_STYLES or not st_ready(voice))'), 'surekli surec gecersiz stili reddeder'); assert.ok(py2.includes('v = v or os.environ.get("MERGEN_VOICE_STYLE") or ST_VOICE'));
});

test('video koken kaydi secili sesi yazar; M5 disi seste ozet o sesin stil dosyasindan', () => {
  const d = path.join(tmp, 'st-vs-' + Date.now()); fs.mkdirSync(path.join(d, 'voice_styles'), { recursive: true }); fs.mkdirSync(path.join(d, 'onnx'));
  for (const v of ['F2', 'M5']) fs.writeFileSync(path.join(d, 'voice_styles', v + '.json'), '{"v":"' + v + '"}'); fs.writeFileSync(path.join(d, 'onnx', 'vector_estimator.onnx'), 'x');
  const f2 = Prov.supertonicManifestHash(d, 'F2'), m5 = Prov.supertonicManifestHash(d, 'M5'); assert.match(f2, /^[0-9a-f]{64}$/); assert.notEqual(f2, m5);
  assert.equal(Prov.supertonicManifestHash(d, 'F3'), null, 'kurulu olmayan ses'); assert.equal(Prov.supertonicManifestHash(d, '../x'), null);
  const st = src('services/studio.js'); assert.ok(st.includes('Prov.manifestFor(Prov.PROVIDERS[p.engine], p.voice)')); assert.ok(src('services/core/tools.js').includes('manifestFor(prov && prov.provider, prov && prov.voice)'));
});

test('uclar: durum herkese, secim yalniz bu bilgisayardan', () => {
  const r = src('services/hud/routes-ops.js'); assert.ok(r.includes(".add('GET', '/api/voice/style'")); assert.match(r, /\.add\('POST', '\/api\/voice\/style'[^\n]*\{ local: true \}\)/);
});
