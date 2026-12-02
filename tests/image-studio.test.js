// Gorsel duzenleme studyosu (image-tools/2): nesne silme, tuval genisletme, buyutme, katman, kucuk resim, bolge yeniden uretme.
// Gercek Python yalniz model GEREKTIRMEYEN islemler icin ve gecici dizinde calisir. FLUX uretimi sahte alt surecle sinanir; ag veya paylasim YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { EventEmitter } = require('events');
const IT = require('../services/image-tools');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mg-ims-')));
function fakeSpawn(reply) { const calls = []; const spawn = (bin, args, opts) => { const ch = new EventEmitter(); ch.stdout = new EventEmitter(); ch.stderr = new EventEmitter(); let input = ''; ch.kill = () => {};
  ch.stdin = { write: b => { input += b.toString('utf8'); }, end: () => { calls.push({ bin, args, opts, job: JSON.parse(input) }); setImmediate(() => { if (reply.ok) fs.writeFileSync(args[2], 'x'); ch.stdout.emit('data', Buffer.from(JSON.stringify(reply))); ch.emit('exit', 0); }); } }; return ch; }; return { spawn, calls }; }
const deps = (root, f) => ({ root, spawnImpl: f.spawn, python: process.execPath, script: __filename, testMode: false });

test('yeni islemlerin dogrulamasi: alanlar, sinirlar, yol kurallari', () => {
  assert.equal(IT.VERSION, 'image-tools/2'); for (const o of ['remove_object', 'extend', 'upscale', 'overlay']) assert.ok(IT.OPS.includes(o), o);
  assert.deepEqual(IT.validOp({ op: 'remove_object', x: 10, y: 20, w: 30, h: 40 }), { op: 'remove_object', x: 10, y: 20, w: 30, h: 40 });
  assert.deepEqual(IT.validOp({ op: 'extend', aspect: '16:9' }), { op: 'extend', aspect: '16:9', fill: 'blur' }); assert.deepEqual(IT.validOp({ op: 'upscale' }), { op: 'upscale', factor: 2 });
  assert.deepEqual(IT.validOp({ op: 'overlay', path: 'images/cut.png' }), { op: 'overlay', path: 'images/cut.png', position: 'right', scale: 0.6 });
  for (const [o, c] of [[{ op: 'remove_object', x: 0, y: 0, w: 2, h: 40 }, 'IMAGE_OP_INVALID'], [{ op: 'remove_object', x: 0, y: 0, w: 30, h: 40, prompt: 'x' }, 'IMAGE_OP_INVALID'], [{ op: 'extend', aspect: '7:3' }, 'IMAGE_OP_INVALID'], [{ op: 'extend', aspect: '1:1', fill: 'ai' }, 'IMAGE_OP_INVALID'],
    [{ op: 'upscale', factor: 8 }, 'IMAGE_OP_INVALID'], [{ op: 'upscale', factor: 1.5 }, 'IMAGE_OP_INVALID'], [{ op: 'overlay', path: '../x.png' }, 'IMAGE_PATH_REJECTED'], [{ op: 'overlay', path: 'C:/x.png' }, 'IMAGE_PATH_REJECTED'], [{ op: 'overlay', path: 'images/a.txt' }, 'IMAGE_PATH_REJECTED'],
    [{ op: 'overlay', path: 'images/a.png', position: 'middle' }, 'IMAGE_OP_INVALID'], [{ op: 'overlay', path: 'images/a.png', scale: 2 }, 'IMAGE_OP_INVALID']]) assert.equal(code(() => IT.validOp(o)), c, JSON.stringify(o));
  const rm = { op: 'remove_object', x: 0, y: 0, w: 10, h: 10 };
  assert.equal(code(() => IT.validateEdit({ path: 'images/a.png', ops: [rm, rm, rm, rm, rm] })), 'IMAGE_OP_INVALID', 'en cok dort nesne silme'); assert.equal(code(() => IT.validateEdit({ path: 'images/a.png', ops: [{ op: 'upscale' }, { op: 'upscale' }] })), 'IMAGE_OP_INVALID');
});

test('kucuk resim ve yeniden uretme dogrulamasi: marka, bicim, bolge; gizli deger, izinsiz iddia ve gercek kisi reddedilir', () => {
  assert.deepEqual(IT.validateThumbnail({ title: ' Five AI tools ' }), { mode: 'thumbnail', title: 'Five AI tools', style: 'mergen', shape: 'youtube', layout: 'left', format: 'png' });
  assert.deepEqual(IT.validateThumbnail({ title: 'T', subtitle: 'S', badge: 'NEW', style: 'ai', shape: 'story', layout: 'center', format: 'jpg', background: 'images/bg.png', subject: 'images/cut.png' }),
    { mode: 'thumbnail', title: 'T', subtitle: 'S', badge: 'NEW', style: 'ai', shape: 'story', layout: 'center', format: 'jpg', background: 'images/bg.png', subject: 'images/cut.png' });
  for (const [a, c] of [[{}, 'IMAGE_SPEC_INVALID'], [{ title: 'x'.repeat(91) }, 'IMAGE_SPEC_INVALID'], [{ title: 'T', badge: 'x'.repeat(19) }, 'IMAGE_SPEC_INVALID'], [{ title: 'T', style: 'other' }, 'IMAGE_SPEC_INVALID'], [{ title: 'T', shape: 'wide' }, 'IMAGE_SPEC_INVALID'], [{ title: 'T', layout: 'top' }, 'IMAGE_SPEC_INVALID'],
    [{ title: 'T', background: '../bg.png' }, 'IMAGE_PATH_REJECTED'], [{ title: 'T', subject: 'https://x/y.png' }, 'IMAGE_PATH_REJECTED'], [{ title: 'Guaranteed income every month' }, 'IMAGE_CLAIM_REJECTED']]) assert.equal(code(() => IT.validateThumbnail(a)), c, JSON.stringify(a));
  assert.deepEqual(IT.validateRegenerate({ path: 'images/a.png', prompt: ' a red sports car ' }), { mode: 'regenerate', path: 'images/a.png', prompt: 'a red sports car', style: 'ai', strength: 0.6, format: 'png' });
  assert.deepEqual(IT.validateRegenerate({ path: 'images/a.png', prompt: 'a vase of flowers', region: { x: 10, y: 10, w: 100, h: 80 }, seed: 7 }), { mode: 'regenerate', path: 'images/a.png', prompt: 'a vase of flowers', style: 'ai', strength: 0.9, format: 'png', region: { x: 10, y: 10, w: 100, h: 80 }, seed: 7 });
  for (const [a, c] of [[{ prompt: 'a cat' }, 'IMAGE_PATH_REJECTED'], [{ path: '../a.png', prompt: 'a cat' }, 'IMAGE_PATH_REJECTED'], [{ path: 'images/a.png' }, 'IMAGE_PROMPT_INVALID'], [{ path: 'images/a.png', prompt: 'a cat', strength: 1 }, 'IMAGE_SPEC_INVALID'], [{ path: 'images/a.png', prompt: 'a cat', strength: 0.1 }, 'IMAGE_SPEC_INVALID'],
    [{ path: 'images/a.png', prompt: 'a cat', region: { x: 0, y: 0, w: 8, h: 8 } }, 'IMAGE_SPEC_INVALID'], [{ path: 'images/a.png', prompt: 'a cat', region: { x: 0, y: 0, w: 50, h: 50, feather: 3 } }, 'IMAGE_SPEC_INVALID'], [{ path: 'images/a.png', prompt: 'a cat', region: [0, 0, 50, 50] }, 'IMAGE_SPEC_INVALID'],
    [{ path: 'images/a.png', prompt: 'portrait of Elon Musk smiling' }, 'IMAGE_REAL_PERSON_REJECTED'], [{ path: 'images/a.png', prompt: 'banner saying guaranteed income every month' }, 'IMAGE_CLAIM_REJECTED']]) assert.equal(code(() => IT.validateRegenerate(a)), c, JSON.stringify(a));
});

test('akis (sahte alt surec): yollar calisma alaninda cozulur, cikti yeni dosya, yan kayit yapay zeka uretimini isaretler', async () => {
  const root = tmp(); fs.mkdirSync(path.join(root, 'images')); for (const n of ['bg.png', 'cut.png']) fs.writeFileSync(path.join(root, 'images', n), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]));
  const th = fakeSpawn({ ok: true, mode: 'thumbnail', width: 1280, height: 720, bytes: 1 }); const r = await IT.thumbnail({ title: 'Five AI tools', background: 'images/bg.png', subject: 'images/cut.png', name: 'kapak' }, deps(root, th));
  assert.deepEqual([r.file, r.width, r.height, r.posted, r.local], ['images/kapak.png', 1280, 720, false, true]); assert.equal(th.calls[0].job.background, path.join(root, 'images', 'bg.png')); assert.equal(th.calls[0].job.subject, path.join(root, 'images', 'cut.png'));
  await assert.rejects(IT.thumbnail({ title: 'T', background: 'images/none.png' }, deps(root, th)), x => x.code === 'IMAGE_FILE_NOT_FOUND');
  const ov = fakeSpawn({ ok: true, mode: 'edit', width: 10, height: 10, bytes: 1, ops: ['overlay'] }); await IT.edit({ path: 'images/bg.png', ops: [{ op: 'overlay', path: 'images/cut.png', position: 'left' }] }, deps(root, ov));
  assert.deepEqual(ov.calls[0].job.ops, [{ op: 'overlay', overlay: path.join(root, 'images', 'cut.png'), position: 'left', scale: 0.6 }], 'katman yolu mutlak ve dogrulanmis gider'); await assert.rejects(IT.edit({ path: 'images/bg.png', ops: [{ op: 'overlay', path: 'images/none.png' }] }, deps(root, ov)), x => x.code === 'IMAGE_FILE_NOT_FOUND');
  const rg = fakeSpawn({ ok: true, mode: 'regenerate', width: 800, height: 600, seed: 7, model: 'FLUX.1-schnell', promptHash: 'abc', bytes: 1 }); const g = await IT.regenerate({ path: 'images/bg.png', prompt: 'a vase of flowers', region: { x: 10, y: 10, w: 100, h: 80 } }, deps(root, rg));
  assert.deepEqual([g.file, g.source, g.sourceUnchanged, g.region, g.aiGenerated, g.posted], ['images/bg-region.png', 'images/bg.png', true, true, true, false]); assert.deepEqual(rg.calls[0].job.region, { x: 10, y: 10, w: 100, h: 80 }); assert.equal(rg.calls[0].job.strength, 0.9);
  const side = JSON.parse(fs.readFileSync(path.join(root, 'images', 'bg-region.png.json'), 'utf8')); assert.deepEqual([side.kind, side.aiGenerated, side.posted, side.source], ['region-regenerated', true, false, 'images/bg.png']); assert.ok(!JSON.stringify(side).includes('vase'), 'isteme metni yan kayda yazilmaz (yalniz ozeti)');
  const env = rg.calls[0].opts.env; assert.equal(env.STUDIO_PAUSE_LLM, '0'); for (const k of Object.keys(env)) assert.ok(!/KEY|TOKEN|SECRET/i.test(k), k);
  const v = await IT.regenerate({ path: 'images/bg.png', prompt: 'watercolor style' }, deps(root, rg)); assert.equal(v.file, 'images/bg-variation.png');
  await assert.rejects(IT.regenerate({ path: 'images/bg.png', prompt: 'a cat' }, { ...deps(root, rg), testMode: true }), x => x.code === 'IMAGE_TEST_MODE');
});

test('gercek duzenleme (Studio ortami varsa): nesne silme, genisletme, buyutme, katman, kucuk resim', async t => {
  let py; try { py = require('../services/core/paths').venvPy('studio'); } catch (e) {} if (!py || !fs.existsSync(py)) return t.skip('Studio ortami yok');
  const root = tmp(); fs.mkdirSync(path.join(root, 'in')); const input = path.join(root, 'in', 'src.png'), cut = path.join(root, 'in', 'cut.png');
  // Duz mavi zemin + ortada kirmizi kare (silinecek nesne); ayri saydam katman (yesil daire)
  const mk = spawnSync(py, ['-c', 'import sys\nfrom PIL import Image, ImageDraw\nim=Image.new("RGB",(800,600),(20,80,160)); ImageDraw.Draw(im).rectangle([380,280,420,320],fill=(230,20,20)); im.save(sys.argv[1])\nc=Image.new("RGBA",(200,200),(0,0,0,0)); ImageDraw.Draw(c).ellipse([10,10,190,190],fill=(20,220,60,255)); c.save(sys.argv[2])', input, cut], { windowsHide: true }); if (mk.status !== 0) return t.skip('Pillow yok');
  const px = (file, x, y) => { const r = spawnSync(py, ['-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB"); print(*im.getpixel((int(sys.argv[2]),int(sys.argv[3]))), *im.size)', path.join(root, file), String(x), String(y)], { windowsHide: true }); return String(r.stdout).trim().split(/\s+/).map(Number); };
  const before = fs.readFileSync(input); const d = { root, testMode: false };
  const hasCv = spawnSync(py, ['-c', 'import cv2'], { windowsHide: true }).status === 0;
  if (hasCv) { const r = await IT.edit({ path: 'in/src.png', ops: [{ op: 'remove_object', x: 375, y: 275, w: 50, h: 50 }], name: 'silindi' }, d); assert.deepEqual([r.width, r.height, r.ops], [800, 600, ['remove_object']]);
    const p = px(r.file, 400, 300); assert.ok(p[0] < 80 && p[2] > 110, 'kirmizi kare zemin rengiyle doldu: ' + p.slice(0, 3)); assert.deepEqual(px(r.file, 50, 50).slice(0, 3), [20, 80, 160], 'bolge disi degismez');
    await assert.rejects(IT.edit({ path: 'in/src.png', ops: [{ op: 'remove_object', x: 0, y: 0, w: 700, h: 500 }] }, d), x => x.code === 'IMAGE_REGION_TOO_LARGE'); await assert.rejects(IT.edit({ path: 'in/src.png', ops: [{ op: 'remove_object', x: 790, y: 0, w: 50, h: 50 }] }, d), x => x.code === 'IMAGE_CROP_OUT_OF_BOUNDS'); }
  const e = await IT.edit({ path: 'in/src.png', ops: [{ op: 'extend', aspect: '16:9' }], name: 'genis' }, d); assert.deepEqual([e.width, e.height], [1067, 600], 'tuval yalniz buyur'); assert.deepEqual(px(e.file, 533, 100).slice(0, 3), [20, 80, 160], 'kaynak ortada aynen durur');
  const m = await IT.edit({ path: 'in/src.png', ops: [{ op: 'extend', aspect: '9:16', fill: 'mirror' }], name: 'dikey' }, d); assert.deepEqual([m.width, m.height], [800, 1422]);
  const u = await IT.edit({ path: 'in/src.png', ops: [{ op: 'upscale', factor: 2 }], name: 'buyuk' }, d); assert.deepEqual([u.width, u.height], [1600, 1200]);
  const o = await IT.edit({ path: 'in/src.png', ops: [{ op: 'overlay', path: 'in/cut.png', position: 'center', scale: 0.5 }], name: 'katman' }, d); const op = px(o.file, 400, 300); assert.ok(op[1] > 180 && op[0] < 80, 'katman ortada: ' + op.slice(0, 3)); assert.deepEqual(px(o.file, 20, 20).slice(0, 3), [20, 80, 160]);
  const th = await IT.thumbnail({ title: 'Five AI tools that save an hour a day', subtitle: 'Tested for a week', badge: 'New', style: 'ai', background: 'in/src.png', subject: 'in/cut.png', name: 'kapak' }, d);
  assert.deepEqual([th.file, th.width, th.height, th.posted], ['images/kapak.png', 1280, 720, false]); assert.ok(fs.statSync(path.join(root, 'images', 'kapak.png')).size > 5000);
  for (const [shape, w, h] of [['square', 1080, 1080], ['story', 1080, 1920]]) { const r = await IT.thumbnail({ title: 'Yapay zeka ile bir saat kazanın', shape, layout: 'center', style: 'explains', format: 'jpg' }, d); assert.deepEqual([r.width, r.height], [w, h]); }
  assert.ok(before.equals(fs.readFileSync(input)), 'kaynak dosya degismedi');
});

test('baglantilar: yeni araclar yazma riskli; betik aga cikmaz, surec baslatmaz; bolge disi pikseller korunur', () => {
  const { byName } = require('../services/core/tools'); for (const n of ['image_thumbnail', 'image_regenerate']) { assert.ok(byName[n], n); assert.equal(byName[n].risk, 'write'); assert.ok(byName[n].parameters.required.includes('reason')); }
  assert.match(byName.image_regenerate.description, /YAVASTIR/); assert.match(byName.image_regenerate.description, /Gercek kisi adi gecen isteme reddedilir/); assert.match(byName.image_edit.description, /uretken degil/);
  const py = src('studio/image_tools.py'); for (const bad of ['urllib', 'import requests', 'http://', 'https://', 'socket', 'subprocess', 'os.remove', 'os.unlink']) assert.ok(!py.includes(bad), bad);
  assert.match(py, /gen = Image\.composite\(gen, src, soft\)/, 'yalniz maskeli bolge degisir'); assert.match(py, /soft = Image\.composite\(soft, Image\.new\("L", \(w, h\), 0\), full\)/, 'yumusak kenar bolge disina tasmaz');
  const st = src('studio/studio.py'); assert.match(st, /def ai_image_from\(init, prompt, channel, seed=0, strength=0\.6, mask=None\):/); assert.match(st, /if mask: cmd \+= \["--mask", mask\]/);
  const js = src('services/image-tools.js'); for (const bad of ['fetch(', 'http://', 'https://', 'shell: true', 'exec(']) assert.ok(!js.includes(bad), bad); assert.match(js, /mentionsPerson\(a\.prompt\)\) throw fail\('IMAGE_REAL_PERSON_REJECTED'\)/);
});

test('model tabanli buyutme (Real-ESRGAN): yalniz acik secimle; sinirlar; model dosyasi Python ile acilmaz', () => {
  assert.deepEqual(IT.validOp({ op: 'upscale', factor: 4, quality: 'model' }), { op: 'upscale', factor: 4, quality: 'model' }); assert.deepEqual(IT.validOp({ op: 'upscale', factor: 3, quality: 'fast' }), { op: 'upscale', factor: 3 }, 'varsayilan hizli yol');
  assert.equal(code(() => IT.validOp({ op: 'upscale', quality: 'ultra' })), 'IMAGE_OP_INVALID'); assert.equal(code(() => IT.validOp({ op: 'upscale', model: 'x.pth' })), 'IMAGE_OP_INVALID', 'model yolu disaridan verilemez');
  const py = src('studio/image_tools.py'); assert.match(py, /if w \* h > 1_100_000: raise ToolError\("IMAGE_TOO_LARGE_FOR_MODEL"\)/); assert.match(py, /if not S\.esrgan_model\(\): raise ToolError\("IMAGE_UPSCALE_MODEL_MISSING"\)/);
  const st = src('studio/studio.py'); assert.match(st, /ESRGAN_FILE = "RealESRGAN_x4plus\.pth"/); assert.match(st, /\[exe, "-M", "upscale", "--upscale-model", mdl, "-i", src, "-o", out, "--upscale-repeats", "1"\]/, 'sabit argumanlar; kabuk yok');
  const fn = st.slice(st.indexOf('def esrgan_upscale'), st.indexOf('# ------------------------------------------------------------------ katman uretecleri')); assert.doesNotMatch(fn, /torch\.load|pickle|shell=True/, 'pth dosyasi Python ile acilmaz');
  const js = src('services/image-tools.js'); assert.match(js, /job\.mode === 'regenerate' \|\| esr \? LIMITS\.regenMs/, 'uzun sure siniri'); assert.match(require('../services/core/tools').byName.image_edit.description, /Real-ESRGAN/);
});
