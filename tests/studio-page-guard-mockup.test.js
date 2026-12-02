// 2026-11-18 uctan uca kullanici testi bulgulari: (a) PC penceresi/laptop cercevesinde DIKEY ekran, (b) 404/hata sayfasi videoya giriyordu.
// Python tarafi sahte yanit/sayfa nesneleriyle (tarayicisiz) ve gercek PIL cizimiyle denetlenir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const paths = require('../services/core/paths');

const STUDIO = path.join(__dirname, '..', 'studio');
const py = (() => { try { const p = paths.venvPy('studio'); return p && fs.existsSync(p) ? p : null; } catch { return null; } })();
const run = (code) => spawnSync(py, ['-I', '-c', 'import sys; sys.path.insert(0, r"' + STUDIO + '")\n' + code], { encoding: 'utf8', timeout: 90000 });

test('kaynak: dikey pencere yok, sayfa denetimi tum ekran yakalamalarinda', () => {
  const s = fs.readFileSync(path.join(STUDIO, 'studio.py'), 'utf8');
  const l = fs.readFileSync(path.join(STUDIO, 'longform.py'), 'utf8');
  assert.doesNotMatch(s, /wx0, wy0, wx1, wy1 = 60, 360, W_c - 60, 1480/);
  assert.match(s, /def assert_page_ok\(resp, pg/);
  assert.equal((s.match(/assert_page_ok\(/g) || []).length >= 3, true);   // tanim + ScreenBG + DemoBG
  assert.equal((l.match(/S\.assert_page_ok\(/g) || []).length, 2);        // screen_shot + mergen_shot
});

test('assert_page_ok: 404, yumusak 404, bos sayfa elenir; saglam sayfa gecer', { skip: !py && 'studio venv yok' }, () => {
  const r = run(`
import studio as S
class R:
    def __init__(s, st): s.status = st
class P:
    def __init__(s, title, body, media=0): s.t, s.b, s.m = title, body, media
    def title(s): return s.t
    def evaluate(s, js): return s.m if 'querySelectorAll' in js else s.b
def bad(resp, pg):
    try: S.assert_page_ok(resp, pg, "http://x"); return False
    except RuntimeError: return True
out = []
out.append(bad(R(404), P("Not Found", "x" * 100)))
out.append(bad(None, P("a", "b" * 100)))
out.append(bad(R(200), P("404 - Sayfa bulunamadi", "")))
out.append(bad(R(200), P("Site", "Aradiginiz sayfa bulunamadi. Ana sayfaya donun.")))
out.append(bad(R(200), P("Site", "", 0)))
out.append(bad(R(200), P("Just a moment...", "Checking your browser")))
out.append(not bad(R(200), P("Dokuman", "Mergen yerel AI isletim sistemi. " * 80, 5)))
out.append(not bad(R(200), P("Galeri", "", 12)))
print(",".join("1" if x else "0" for x in out))`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim().split('\n').pop(), '1,1,1,1,1,1,1,1');
});

test('laptop cercevesi: dikey kare ekran orana kirpilir (portre kalmaz); masaustu kaydi yatay', { skip: !py && 'studio venv yok' }, () => {
  const r = run(`
import studio as S
from PIL import Image
port = Image.new("RGB", (960, 1320), (200, 30, 30))
m = S.wrap_device_mockup(port, device="macbook", target_size=(S.W, S.H))
# ekran bolgesinin icinde (kirmizi) alanin bbox'i yatay olmali
px = m.convert("RGBA"); red = Image.new("L", m.size, 0)
import numpy as np
a = np.array(px); mask = (a[:,:,0] > 150) & (a[:,:,1] < 80) & (a[:,:,3] > 200)
ys, xs = np.where(mask); w = xs.max() - xs.min(); h = ys.max() - ys.min()
print("wide" if w > h * 1.3 else "portrait", w, h)`);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout.trim().split('\n').pop(), /^wide /);
});
