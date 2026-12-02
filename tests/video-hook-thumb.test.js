// Kapak ve ilk 5 saniye (2026-11-05, kullanici: "video kalitesi: kapak gorseli ve ilk 5 saniye").
// Kapak: siyah bantlar kirpilir, ilk 3 gorsel sahneden (sira cezali) en canli kare, kontur. Acilis: siyah kareyle baslamaz,
// ilk sahne yavas yaklasir, ilk 6 sn altyazi en cok 4 sozcuk, acilista olculu vurgu efekti.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const STUDIO = path.join(__dirname, '..', 'studio');
const py = require('../services/core/paths').venvPy('studio');
const src = fs.readFileSync(path.join(STUDIO, 'longform.py'), 'utf8');
const hasPy = (() => { try { cp.execFileSync(py, ['-c', 'import numpy, PIL'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const run = code => JSON.parse(cp.execFileSync(py, ['-B', '-c', code], { cwd: STUDIO, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }).trim().split('\n').pop());

test('kapak: siyah bant kirpilir; canli kare sonuk/karanliktan yuksek puan alir; ilk 3 aday ve sira cezasi', { skip: !hasPy && 'studio Python ortami yok' }, () => {
  const r = run(String.raw`
import json, longform as L
from PIL import Image, ImageDraw
im = Image.new("RGB", (1280, 720), (0, 0, 0)); ImageDraw.Draw(im).rectangle([0, 90, 1279, 629], fill=(200, 80, 40))
c = L.crop_bars(im)
vivid = Image.new("RGB", (320, 180), (230, 60, 30)); ImageDraw.Draw(vivid).rectangle([0, 0, 160, 180], fill=(20, 120, 230))
dull = Image.new("RGB", (320, 180), (120, 120, 120)); dark = Image.new("RGB", (320, 180), (10, 10, 12))
print(json.dumps({"size": c.size, "vivid": L.thumb_score(vivid), "dull": L.thumb_score(dull), "dark": L.thumb_score(dark),
                  "same": L.crop_bars(vivid).size}))`);
  assert.deepEqual(r.size, [1280, 540], 'ust/alt bant kirpildi');
  assert.deepEqual(r.same, [320, 180], 'bantsiz goruntu degismez');
  assert.ok(r.vivid > r.dull && r.dull > r.dark, JSON.stringify(r));
  assert.match(src, /cands = cands\[:3\]; im = max\(cands, key=lambda c: thumb_score\(c\) - 18 \* cands\.index\(c\)\)/);
  assert.match(src, /stroke_width=6, stroke_fill=\(0, 0, 0\)/);
  assert.match(src, /thumbnail\(job, ch, thumb_cands or first_visual,/);
});

test('acilis: ilk 6 sn altyazi en cok 4 sozcuk, sonrasi eski sinir; ilk sahne karartmasiz yaklasma; acilis vurgusu', { skip: !hasPy && 'studio Python ortami yok' }, () => {
  const r = run(String.raw`
import json, longform as L
w = [{"w": "w%d" % i, "t": i * 0.4, "d": 0.35} for i in range(30)]
print(json.dumps({"hook": [len(t.split()) for _, _, t in L.srt_lines(w, 0, hook_until=6.0)], "plain": [len(t.split()) for _, _, t in L.srt_lines(w, 0)], "vf": L.hook_motion_vf(8.0)}))`);
  assert.ok(r.hook.slice(0, 3).every(n => n <= 4), 'acilista kisa parcalar: ' + r.hook);
  assert.ok(r.hook.slice(-1)[0] <= 9 && Math.max(...r.hook) > 4, 'acilis sonrasi uzun parcaya doner: ' + r.hook);
  assert.deepEqual(r.plain.slice(0, 3), [9, 9, 9], 'hook yoksa eski davranis');
  assert.match(r.vf, /zoompan=z='1\+0\.08\*min\(on\/150,1\)'/); assert.doesNotMatch(r.vf, /fade=t=in/);
  assert.match(src, /if k == 0 and job\.get\("hook_motion", True\):\s*# ilk 5 sn/);
  assert.match(src, /sfx_ev\.append\(\(0\.0, "impact", "speech"\)\)/);
});

test('uretilen gorsel istemi: konu baglami eklenir, sorgu basindaki dolgu sozcukleri atilir, 200 karakter siniri korunur', () => {
  const GV = require('../services/video/generated-visuals');
  const p = GV.promptFor({ query: 'still visual identity' }, 'My OS was nearly finished, but it still had no visual identity. On October 30th, I made a critical decision about the look.', 'How I Built a Personal OS Alone in 49 Days');
  assert.match(p, /^visual identity, cinematic scene illustrating: My OS/); assert.match(p, /; topic: How I Built a Personal OS Alone in 49 Days$/);
  assert.ok(p.length <= GV.LIMITS.promptMax);
  assert.equal(GV.promptFor({}, '', ''), 'abstract technology concept, cinematic scene', 'konu yoksa eski bicim');
  assert.equal(GV.promptFor({ prompt: 'own words' }, 'x', 'T'), 'own words', 'yazarin tarifi aynen');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'longform.js'), 'utf8'), /; topic: \$\{String\(customTitle \|\| ''\)\.slice\(0, 50\)\}/);
});

require('node:test')('2026-11-11 canli: services altinda db.transaction kullanilmaz (node:sqlite desteklemez; kanca sablonlari yuklenemiyordu)', () => {
  const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
  const bad = walk(path.join(__dirname, '..', 'services')).filter(f => /\bdb\.transaction\(/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(bad.map(f => path.basename(f)), []);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'studio.js'), 'utf8'), /db\.exec\('BEGIN'\);[\s\S]{0,400}INSERT OR IGNORE INTO hooks[\s\S]{0,300}db\.exec\('COMMIT'\)/);
});
