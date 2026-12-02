// Video sesi canlilik paketi (2026-11-05, kullanici: "okumalar cok robotik", "arka plan sesleri tek duze",
// "efektler sesi bogmasin: konusmada konusmanin %30'unu gecmesin, muzikli yerde muzigi engellemesin").
// (1) cumle bazinda hiz/duraklama plani, (2) cumle sonu nefesi kirpilmaz, (3) bolume gore degisen muzik altligi,
// (4) efekt kazanci olculerek: konusma ustunde <= %30, muzik ustunde muzigin altinda.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const STUDIO = path.join(ROOT, 'studio');
const py = require('../services/core/paths').venvPy('studio');
const studio = fs.readFileSync(path.join(STUDIO, 'studio.py'), 'utf8');
const longform = fs.readFileSync(path.join(STUDIO, 'longform.py'), 'utf8');
const hasPy = (() => { try { cp.execFileSync(py, ['-c', 'import numpy, soundfile'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const run = code => JSON.parse(cp.execFileSync(py, ['-B', '-c', code], { cwd: STUDIO, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }).trim().split('\n').pop());

test('ifadeli okuma plani: soru yavas, unlem hizli, paragraf sonu uzun duraklama, son cumleden sonra duraklama yok, ayni metin ayni plan', { skip: !hasPy && 'studio Python ortami yok' }, () => {
  const r = run(String.raw`
import json, voice_tr as vt
t = "Bitcoin hit a new high today after weeks of waiting. Why does it matter?\n\nBecause liquidity changed everything! The end."
p = vt.prosody_plan(t); print(json.dumps({"p": p, "again": vt.prosody_plan(t) == p}))`);
  const [a, q, ex, end] = r.p;
  assert.equal(r.p.length, 4); assert.equal(r.again, true);
  assert.ok(q[1] < a[1], 'soru daha yavas'); assert.ok(ex[1] > q[1], 'unlem sorudan hizli');
  assert.ok(q[2] > 0.55, 'paragraf sonu uzun duraklama: ' + q[2]); assert.ok(a[2] > 0.25 && a[2] < 0.45);
  assert.equal(end[2], 0); for (const s of r.p) assert.ok(s[1] >= 0.88 && s[1] <= 1.12);
});

test('bosluk kirpici: sentence_pause ile cumle sonu nefesi korunur, virgulsuz kelime arasi yine kirpilir', { skip: !hasPy && 'studio Python ortami yok' }, () => {
  const r = run(String.raw`
import os, json, tempfile, numpy as np, soundfile as sf, studio as S
sr = 16000
tone = lambda s: (0.3 * np.sin(2 * np.pi * 220 * np.arange(int(s * sr)) / sr)).astype(np.float32)
sil = lambda s: np.zeros(int(s * sr), dtype=np.float32)
d = tempfile.mkdtemp(); p = os.path.join(d, 'a.wav'); sf.write(p, np.concatenate([tone(0.5), sil(0.6), tone(0.5), sil(0.6), tone(0.5)]), sr)
w = [{'w': 'end.', 't': 0.0, 'd': 0.5}, {'w': 'next', 't': 1.1, 'd': 0.5}, {'w': 'word', 't': 2.2, 'd': 0.5}]
_, a, _ = S.scrub_dead_air(p, [dict(x) for x in w], out_wav_path=os.path.join(d, 'b.wav'), sentence_pause=(0.8, 0.5), comma_pause=(0.45, 0.26))
_, b, _ = S.scrub_dead_air(p, [dict(x) for x in w], out_wav_path=os.path.join(d, 'c.wav'))
print(json.dumps({"new_gap1": a[1]['t'] - 0.5, "new_gap2": a[2]['t'] - a[1]['t'] - 0.5, "old_gap1": b[1]['t'] - 0.5}))`);
  assert.ok(Math.abs(r.new_gap1 - 0.6) < 0.02, 'cumle sonu 0.6 sn bosluk kaldi: ' + r.new_gap1);
  assert.ok(r.new_gap2 < 0.3, 'kelime arasi kirpildi: ' + r.new_gap2);
  assert.ok(r.old_gap1 < 0.3, 'parametresiz eski davranis aynen: ' + r.old_gap1);
});

test('efekt kazanci olculur: konusma ustunde konusmanin %30u, muzik ustunde muzigin altinda; muzik altligi bolumle degisir', { skip: !hasPy && 'studio Python ortami yok' }, () => {
  const r = run(String.raw`
import os, json, tempfile, numpy as np, soundfile as sf, studio as S
sr = 44100; d = tempfile.mkdtemp()
t = np.arange(int(12 * sr)) / sr
voice = (0.4 * np.sin(2 * np.pi * 180 * t)).astype(np.float32); voice[int(8 * sr):] = 0
vp = os.path.join(d, 'v.wav'); sf.write(vp, voice, sr)
mp = os.path.join(d, 'm.wav'); sf.write(mp, (0.2 * np.sin(2 * np.pi * 330 * t)).astype(np.float32), sr)
out = S.sfx_track([(2.0, 'whoosh', 'speech'), (9.0, 'whoosh', 'music')], 12.0, vp, mp, 0.3, os.path.join(d, 's.wav'))
y, _ = sf.read(out); y = y.mean(axis=1) if y.ndim > 1 else y
def rms(a, b):
    s = y[int(a * sr):int(b * sr)]; h = 441; n = len(s) // h; r = np.sqrt((s[:n * h].reshape(n, h) ** 2).mean(axis=1)); pk = np.abs(s).max(); r = r[r > pk * 0.01]
    return float(np.sqrt((r ** 2).mean()))
v_rms, _ = S._level(vp); m_rms, _ = S._level(mp)
print(json.dumps({"speech": rms(2.0, 5.0) / v_rms, "music": rms(9.0, 12.0) / (m_rms * 0.3), "len": len(y) / sr}))`);
  assert.ok(r.speech <= 0.31, 'konusma ustu efekt <= %30: ' + r.speech);
  assert.ok(r.music <= 0.86, 'muzik ustu efekt muzigin altinda: ' + r.music);
  assert.ok(Math.abs(r.len - 12) < 0.05);
  assert.equal(require('child_process').execFileSync(py, ['-B', '-c', 'import studio as S; print(S.SFX_SPEECH_RATIO)'], { cwd: STUDIO, encoding: 'utf8' }).trim().split('\n').pop(), '0.3');
});

test('uzun video hatti: ifadeli okuma, cumle nefesi, muzik altligi ve olculu efektler bagli; hata olursa eski yol', () => {
  assert.match(studio, /vt\.synth_st_expressive\(wav, "en", text\)/);
  assert.match(studio, /scrub_dead_air\(wav, words, sentence_pause=\(0\.8, 0\.5\), comma_pause=\(0\.45, 0\.26\)\)/);
  assert.match(longform, /bed = S\.music_bed\(/); assert.match(longform, /except Exception as e: S\.log\("muzik altligi atlandi:"/);
  assert.match(longform, /sfx = S\.sfx_track\(sfx_ev, total, body, music, vol/); assert.match(longform, /except Exception as e: S\.log\("gecis efektleri atlandi:"/);
  assert.match(longform, /music, music_tracks, tone = None, \[\], None/); assert.match(longform, /tone = job\.get\("music_mood"\) or S\.music_tone\(/);
});

test('muzik tonu: basliktan ton bulunur; tona uyan klasor once, bossa genel; LISANS.txt manifeste gecer', { skip: !hasPy && 'studio Python ortami yok' }, () => {
  const r = run(String.raw`
import os, json, tempfile, studio as S, longform as L
d = tempfile.mkdtemp(); os.makedirs(os.path.join(d, 'gerilimli'))
for n in ('a.mp3', 'b.mp3'): open(os.path.join(d, 'gerilimli', n), 'wb').close()
open(os.path.join(d, 'gerilimli', 'LISANS.txt'), 'w', encoding='utf-8').write('YouTube Ses Kitapligi, atif gerekmez')
pick = S.pick_music([d], mood='x', tone='gerilimli'); fb = S.pick_music([d], mood='x', tone='olmayan_ton')
print(json.dumps({
  "t1": S.music_tone("The Crypto Crash Nobody Saw Coming", "Warning signs"), "t2": S.music_tone("Bitcoin hits all-time high"),
  "t3": S.music_tone("How to build your future"), "t4": S.music_tone("Ethereum explained for beginners"), "t5": S.music_tone("Monday notes"),
  "t6": S.music_tone("Borsada büyük çöküş"), "t7": S.music_tone("Building Mergen OS"), "t8": S.music_tone("Why markets crashes"),
  "t9": S.music_tone("Explaining the blockchain"), "t10": S.music_tone("Warm window notes"), "pick_in_tone": os.path.dirname(pick) == os.path.join(d, 'gerilimli'),
  "fallback_general": bool(fb) and os.path.basename(os.path.dirname(fb)) not in ('gerilimli', 'enerjik', 'ilham', 'sakin', 'olmayan_ton'),
  "lic": L.music_license_info([pick]), "nolic": L.music_license_info([fb])['risk']}))`);
  assert.equal(r.t1, 'gerilimli'); assert.equal(r.t2, 'enerjik'); assert.equal(r.t3, 'ilham'); assert.equal(r.t4, 'sakin');
  assert.equal(r.t5, null); assert.equal(r.t6, 'gerilimli');
  assert.equal(r.t7, 'ilham'); assert.equal(r.t8, 'gerilimli'); assert.equal(r.t9, 'sakin'); assert.equal(r.t10, null, 'kisa sozcuk serbest ek almaz');
  assert.equal(r.pick_in_tone, true, 'tona uyan klasorden secildi'); assert.equal(r.fallback_general, true, 'bos tonda genel klasor');
  assert.deepEqual(r.lic, { license: 'YouTube Ses Kitapligi, atif gerekmez', risk: 'declared' }); assert.equal(r.nolic, 'review');
});
