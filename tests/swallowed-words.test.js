// Yutulan kelime duzeltmeleri (2026-10-31, kullanici: "yutulan kelimeler var, kusursuz hale getir"):
// (1) bosluk kirpici hizalama zamani yanlissa konusmayi KESMEZ (enerji denetimi), gercek sessizligi yine kirpar;
// (2) hizalama basarisizsa kirpma yapilmaz; (3) doruk sessizligi konusmayi susturmaz, onceki sahneye eklenir.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.join(__dirname, '..');
const STUDIO = path.join(ROOT, 'studio');
const py = require('../services/core/paths').venvPy('studio');
const src = fs.readFileSync(path.join(STUDIO, 'studio.py'), 'utf8');
const hasPy = (() => { try { cp.execFileSync(py, ['-c', 'import numpy, soundfile'], { stdio: 'ignore' }); return true; } catch { return false; } })();

const CODE = String.raw`
import sys, os, json, tempfile, numpy as np, soundfile as sf
sys.path.insert(0, os.getcwd()); import studio as S
sr = 16000
def tone(sec, amp=0.3): t = np.arange(int(sec * sr)) / sr; return (amp * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
sil = lambda sec: np.zeros(int(sec * sr), dtype=np.float32)
d = tempfile.mkdtemp(); out = {}
# A: kelime1 0.0-0.5, GERCEK sessizlik 0.5-1.5, kelime2 1.5-2.0 -> kirpilir
a = np.concatenate([tone(0.5), sil(1.0), tone(0.5)]); pa = os.path.join(d, 'a.wav'); sf.write(pa, a, sr)
w = [{'w': 'bir', 't': 0.0, 'd': 0.5}, {'w': 'iki', 't': 1.5, 'd': 0.5}]
_, _, da = S.scrub_dead_air(pa, w, out_wav_path=os.path.join(d, 'a2.wav')); out['real_gap'] = da
# B: hizalama kelime1'i 0.2 sn bitti saniyor ama ses 0.9'a kadar suruyor (yanlis zaman) -> konusma kesilmemeli
b = np.concatenate([tone(0.9), sil(0.6), tone(0.5)]); pb = os.path.join(d, 'b.wav'); sf.write(pb, b, sr)
w = [{'w': 'uzun', 't': 0.0, 'd': 0.2}, {'w': 'son', 't': 1.5, 'd': 0.5}]
_, _, db = S.scrub_dead_air(pb, w, out_wav_path=os.path.join(d, 'b2.wav'))
y, _ = sf.read(os.path.join(d, 'b2.wav')); out['wrong_align'] = db; out['voiced_kept'] = float((np.abs(y) > 0.05).sum() / sr)
print(json.dumps(out))
`;

test('bosluk kirpici: gercek sessizligi kirpar, yanlis hizalamada konusmayi kesmez', { skip: !hasPy && 'studio Python ortami yok' }, () => {
  const r = JSON.parse(cp.execFileSync(py, ['-B', '-c', CODE], { cwd: STUDIO, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }).trim().split('\n').pop());
  assert.ok(r.real_gap < 1.5, 'gercek 1 sn sessizlik kisaldi: ' + r.real_gap);
  assert.ok(Math.abs(r.wrong_align - 2.0) < 0.02, 'konusma iceren aralik kesilmedi: ' + r.wrong_align);
  assert.ok(r.voiced_kept > 1.2, 'sesli kisim korundu (1.4 sn sinusun ~%89u esik ustu = 1.25): ' + r.voiced_kept);
});

test('hizalama basarisizsa kirpma yok; doruk sessizligi sahneye eklenir, konusma susturulmaz', () => {
  assert.match(src, /aligned = False/);
  assert.match(src, /if aligned:\s*\n\s*try: wav, words, dur = scrub_dead_air/);
  assert.match(src, /plan\[climax_idx - 1\]\["dur"\] \+= drop_dur; t_climax \+= drop_dur/);
});
