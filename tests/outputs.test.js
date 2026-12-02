// Uretilen ciktilarin listesi, guvenli sunumu ve sohbette gosterimi (outputs/1, hud-media/1). Gecici klasor; gercek calisma alani ve ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PassThrough } = require('stream');
const O = require('../services/outputs');
const M = require('../apps/hud/assets/hud-media.js');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function rig() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-out-')); for (const d of ['images', 'videos', 'social/set-1', 'office', 'attachments', 'images/_cache']) fs.mkdirSync(path.join(root, d), { recursive: true });
  const w = (rel, data = 'x') => fs.writeFileSync(path.join(root, rel), data);
  w('images/kedi.png', 'PNGDATA'); w('images/kedi.png.json', '{}'); w('images/çiçek resmi.jpg'); w('images/zararli.svg', '<svg onload=1>'); w('images/sayfa.html'); w('images/_cache/gizli.png'); w('images/.gizli.png');
  w('videos/klip.mp4', '0123456789'); w('social/set-1/slayt-1.png'); w('office/rapor.pdf'); w('attachments/ozel.png'); w('sir.png');
  return root;
}
function res() { const s = new PassThrough(); const chunks = []; s.on('data', c => chunks.push(c)); s.writeHead = (code, head) => { s.code = code; s.head = head || {}; }; s.body = () => new Promise(r => s.on('end', () => r(Buffer.concat(chunks).toString()))); return s; }

test('liste: yalniz dort cikti klasoru ve izinli uzantilar; yeni olan ustte; since, kind ve limit', () => {
  const root = rig(); const all = O.list({ root }); const rels = all.items.map(i => i.rel).sort();
  assert.deepEqual(rels, ['images/kedi.png', 'images/çiçek resmi.jpg', 'office/rapor.pdf', 'social/set-1/slayt-1.png', 'videos/klip.mp4'].sort(), 'svg, html, json, gizli, onbellek, ekler ve kok disarida');
  assert.deepEqual(O.list({ root, kind: 'video' }).items.map(i => i.rel), ['videos/klip.mp4']); assert.equal(O.list({ root, kind: 'doc' }).items[0].kind, 'doc'); assert.equal(O.list({ root, limit: 2 }).items.length, 2); assert.equal(O.list({ root, limit: 2 }).total, 5);
  assert.equal(O.list({ root, since: Date.now() + 60000 }).items.length, 0); const old = new Date(Date.now() - 86400000); fs.utimesSync(path.join(root, 'images/kedi.png'), old, old);
  assert.ok(!O.list({ root, since: Date.now() - 3600000 }).items.some(i => i.rel === 'images/kedi.png'), 'eski dosya since ile gelmez'); assert.equal(O.list({ root }).items.at(-1).rel, 'images/kedi.png', 'en eski sonda');
  assert.equal(O.list({ root: path.join(root, 'yok') }).items.length, 0);
});

test('yol dogrulama: kacis, mutlak yol, ters egik cizgi, izinsiz klasor ve uzanti reddedilir; baglanti ile disari cikilamaz', () => {
  const root = rig(); const ok = O.resolve('images/kedi.png', root); assert.equal(ok.kind, 'image'); assert.equal(ok.mime, 'image/png'); assert.equal(ok.bytes, 7); assert.equal(O.resolve('social/set-1/slayt-1.png', root).kind, 'image'); assert.equal(O.resolve('images/çiçek resmi.jpg', root).mime, 'image/jpeg');
  for (const bad of ['', 'images', 'images/', '../sir.png', 'images/../sir.png', 'images/../../x.png', '/images/kedi.png', 'images\\kedi.png', 'C:/Windows/win.png', 'images/kedi.png\0.jpg', 'attachments/ozel.png', 'sir.png', 'images/.gizli.png', 'images//kedi.png', 'images/a/b/c/d.png', 'images/' + 'a'.repeat(400) + '.png', 'images/kedi.png.', 'images/kedi.png::$DATA'])
    assert.throws(() => O.resolve(bad, root), e => e.code === 'OUTPUT_PATH_REJECTED' || e.code === 'OUTPUT_TYPE_REJECTED', JSON.stringify(bad));
  for (const bad of ['images/zararli.svg', 'images/sayfa.html', 'images/kedi.png.json', 'images/betik.js']) assert.throws(() => O.resolve(bad, root), { code: 'OUTPUT_TYPE_REJECTED' }, bad);
  assert.throws(() => O.resolve('images/yok.png', root), { code: 'OUTPUT_NOT_FOUND' }); assert.throws(() => O.resolve('videos/klasor.mp4/x.mp4', root), { code: 'OUTPUT_NOT_FOUND' });
  // Cikti klasorunun icinden disariyi gosteren baglanti (junction): gercek yol disarida kaldigi icin reddedilir
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-out-dis-')); fs.writeFileSync(path.join(outside, 'sizinti.png'), 'S'); let linked = true; try { fs.symlinkSync(outside, path.join(root, 'images', 'kopru'), 'junction'); } catch (e) { linked = false; }
  if (linked) { assert.throws(() => O.resolve('images/kopru/sizinti.png', root), { code: 'OUTPUT_PATH_REJECTED' }); }
});

test('sunum: icerik turu, nosniff ve kisitli icerik politikasi; belge indirme olarak; video icin aralik; hata govdesinde yol yok', async () => {
  const root = rig(); const a = res(); assert.equal(O.serve({ headers: {} }, a, 'images/kedi.png', root), true); assert.equal(await a.body(), 'PNGDATA'); assert.equal(a.code, 200);
  assert.equal(a.head['Content-Type'], 'image/png'); assert.equal(a.head['X-Content-Type-Options'], 'nosniff'); assert.match(a.head['Content-Security-Policy'], /default-src 'none'; sandbox/); assert.match(a.head['Content-Disposition'], /^inline; /); assert.match(a.head['Cache-Control'], /private/);
  const d = res(); O.serve({ headers: {} }, d, 'office/rapor.pdf', root); await d.body(); assert.match(d.head['Content-Disposition'], /^attachment; filename\*=UTF-8''rapor\.pdf$/);
  const v = res(); O.serve({ headers: { range: 'bytes=2-5' } }, v, 'videos/klip.mp4', root); assert.equal(await v.body(), '2345'); assert.equal(v.code, 206); assert.equal(v.head['Content-Range'], 'bytes 2-5/10'); assert.equal(v.head['Content-Length'], 4);
  const tail = res(); O.serve({ headers: { range: 'bytes=-3' } }, tail, 'videos/klip.mp4', root); assert.equal(await tail.body(), '789'); const bad = res(); O.serve({ headers: { range: 'bytes=20-30' } }, bad, 'videos/klip.mp4', root); await bad.body(); assert.equal(bad.code, 416);
  const x = res(); assert.equal(O.serve({ headers: {} }, x, '../sir.png', root), false); const body = await x.body(); assert.equal(x.code, 400); assert.equal(JSON.parse(body).code, 'OUTPUT_PATH_REJECTED'); assert.ok(!body.includes(root));
  const nf = res(); O.serve({ headers: {} }, nf, 'images/yok.png', root); await nf.body(); assert.equal(nf.code, 404);
  const code = src('services/outputs.js'); assert.doesNotMatch(code, /writeFile|unlink|rmSync|rename|child_process|requestApproval|fetch\(/, 'yalniz okur');
});

test('uclar ve arayuz: yalniz GET; sohbet betigi yalniz cikti uclarini kullanir; dugmeler sohbete istek yazar; galeri sayfasi', () => {
  const r = src('services/hud/routes-ops.js'); assert.match(r, /\.add\('GET', '\/gallery'/); assert.match(r, /\.add\('GET', '\/api\/outputs',/); assert.match(r, /\.add\('GET', '\/api\/outputs\/file',/); assert.doesNotMatch(r, /'(POST|PUT|DELETE)', '\/api\/outputs/);
  const js = src('apps/hud/assets/hud-media.js'); const urls = [...js.matchAll(/fetch\('([^'?]+)/g)].map(m => m[1]); assert.deepEqual(urls, ['/api/outputs'], 'tek veri ucu'); assert.doesNotMatch(js, /method:|innerHTML|eval\(|\/command|\/api\/approvals/, 'yazma istegi, ham HTML ve dogrudan arac cagrisi yok');
  assert.equal(M.fileUrl('images/çiçek resmi.jpg'), '/api/outputs/file?p=images%2F%C3%A7i%C3%A7ek%20resmi.jpg');
  assert.equal(M.command('enlarge', 'images/a.png', 'tr'), '"images/a.png" görselini büyüt (upscale).'); assert.equal(M.command('nobg', 'images/a.png', 'en'), 'Remove the background of the image "images/a.png".'); assert.match(M.command('regen', 'images/a"b.png', 'de'), /^Regenerate the image "images\/ab\.png"/); assert.equal(M.command('sil', 'images/a.png', 'tr'), '');
  const seen = {}; assert.equal(M.fresh([{ rel: 'a', mtime: 1 }, { rel: 'b', mtime: 1 }], seen).length, 2); assert.deepEqual(M.fresh([{ rel: 'a', mtime: 1 }, { rel: 'a', mtime: 2 }], seen).map(i => i.mtime), [2], 'ayni dosya yeniden gosterilmez; degisen gosterilir');
  assert.equal(M.PAIRS.length, Object.keys(M.LABELS).length);
  const idx = src('apps/hud/index.html'); assert.ok(idx.includes('<script src="/assets/hud-attach.js"></script>\n<script src="/assets/hud-media.js"></script>\n<script src="/assets/hud-voice-tr.js"></script>'), 'betik sirasi'); assert.ok(src('apps/hud/m.html').includes('<script src="/assets/hud-media.js"></script>'), 'telefon sayfasi');
  const g = src('apps/hud/gallery.html'); assert.match(g, /fetch\('\/api\/outputs\?limit=200'/); assert.doesNotMatch(g, /innerHTML|method:\s*'POST'/); assert.ok(g.includes('<script src="/assets/hud-media.js"></script>'));
  const py = src('sidecars/companion.py'); assert.ok(py.includes('http("/api/outputs?since=" + str(int(since_ms)) + "&kind=image&limit=4"')); assert.ok(py.includes('.endswith(".png")'), 'yardimci yalniz PNG onizler');
});

test('mp4Complete: moov kutusu olmayan (yarim yazilmis) video tamam sayilmaz', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mp4-'));
  const box = (type, n) => { const b = Buffer.alloc(8 + n); b.writeUInt32BE(8 + n, 0); b.write(type, 4, 'latin1'); return b; };
  const half = path.join(dir, 'half.mp4'); fs.writeFileSync(half, Buffer.concat([box('ftyp', 16), box('free', 0), box('mdat', 4000).subarray(0, 2000)]));
  const tail = path.join(dir, 'tail.mp4'); fs.writeFileSync(tail, Buffer.concat([box('ftyp', 16), box('mdat', 4000), box('moov', 64)]));
  const fast = path.join(dir, 'fast.mp4'); fs.writeFileSync(fast, Buffer.concat([box('ftyp', 16), box('moov', 64), box('mdat', 4000)]));
  const junk = path.join(dir, 'junk.mp4'); fs.writeFileSync(junk, Buffer.alloc(100));
  assert.equal(O.mp4Complete(half), false);
  assert.equal(O.mp4Complete(tail), true);
  assert.equal(O.mp4Complete(fast), true);
  assert.equal(O.mp4Complete(junk), false);
  assert.equal(O.mp4Complete(path.join(dir, 'yok.mp4')), false);
  fs.rmSync(dir, { recursive: true, force: true });
});
