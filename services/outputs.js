// Mergen OS - Uretilen ciktilarin listesi ve guvenli sunumu (outputs/1). Kullanici karari 2026-10-11: "uretilen gorselleri sohbette goster".
// Yalniz OKUR. Kapsam: calisma alaninin dort cikti klasoru (images, videos, social, office) ve sabit bir uzanti listesi.
//  - Yol kacisi yok: istek yolu parca parca dogrulanir; gercek yol (realpath) cikti klasorunun icinde degilse reddedilir (kisayol/junction dahil).
//  - SVG ve HTML sunulmaz (betik tasiyabilir). Belgeler indirme olarak, gorsel ve video satir ici sunulur.
//  - Hicbir dosyayi degistirmez, silmez, tasimaz; arac calistirmaz. Oturum ve uzak erisim denetimi hud-server'da (bu uclardan once) yapilir.
// Gerekce (yeni dosya): araclar ciktiyi calisma alanina yazar ama hicbir uc bu dosyalari tarayiciya sunmuyordu (yalniz icerik videolari sunuluyordu).
'use strict';
const fs = require('fs');
const path = require('path');
const VERSION = 'outputs/1';
const ROOTS = Object.freeze(['images', 'videos', 'social', 'office']);
const TYPES = Object.freeze({ '.png': ['image', 'image/png'], '.jpg': ['image', 'image/jpeg'], '.jpeg': ['image', 'image/jpeg'], '.webp': ['image', 'image/webp'], '.gif': ['image', 'image/gif'],
  '.mp4': ['video', 'video/mp4'], '.webm': ['video', 'video/webm'],
  '.pdf': ['doc', 'application/pdf'], '.docx': ['doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], '.xlsx': ['doc', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], '.pptx': ['doc', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'] });
const WRITING_QUIET_MS = 20000;   // son 20 sn icinde degisen render dosyasi "hala yaziliyor" sayilir
const LIMITS = Object.freeze({ maxDepth: 3, maxList: 500, maxScan: 6000, maxRel: 300 });
const fail = code => Object.assign(new Error(code), { code });
const workspace = () => path.resolve(process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace'));

// Istek yolu -> dogrulanmis mutlak yol. rel her zaman '/' ile ayrilir: "images/ad.png".
function resolve(rel, root = workspace()) {
  rel = String(rel == null ? '' : rel); if (!rel || rel.length > LIMITS.maxRel || /[\0\\:*?"<>|]/.test(rel)) throw fail('OUTPUT_PATH_REJECTED');
  const segs = rel.split('/'); if (segs.length < 2 || segs.length > LIMITS.maxDepth + 1 || !ROOTS.includes(segs[0]) || segs.some(s => !s || s.startsWith('.') || s.endsWith('.') || s.endsWith(' '))) throw fail('OUTPUT_PATH_REJECTED');
  const type = TYPES[path.extname(rel).toLowerCase()]; if (!type) throw fail('OUTPUT_TYPE_REJECTED');
  let base, real;
  try {
    base = fs.realpathSync(path.join(root, segs[0]));
    real = fs.realpathSync(path.join(root, ...segs));
  } catch (e) {
    if (segs[0] === 'videos' && path.resolve(root) === path.resolve(workspace())) {
      try {
        const dataVideos = path.join(__dirname, '..', 'data', 'videos');
        base = fs.realpathSync(dataVideos);
        real = fs.realpathSync(path.join(dataVideos, ...segs.slice(1)));
      } catch (err) { throw fail('OUTPUT_NOT_FOUND'); }
    } else {
      throw fail('OUTPUT_NOT_FOUND');
    }
  }
  if (!real.startsWith(base + path.sep)) throw fail('OUTPUT_PATH_REJECTED');
  const st = fs.statSync(real); if (!st.isFile()) throw fail('OUTPUT_NOT_FOUND');
  return { abs: real, rel, kind: type[0], mime: type[1], bytes: st.size, mtime: st.mtimeMs };
}
// MP4 tamam mi: ust duzey kutular gezilir, 'moov' (dizin) varsa oynatilabilir. Yarim yazilmis dosyada moov yoktur.
// Yalniz kutu basliklari okunur (dosya basina birkac 16 baytlik okuma); sonuc boyut+zamana gore onbellekte tutulur.
const _mp4Seen = new Map();
function mp4Complete(file, st) {
  try {
    st = st || fs.statSync(file); const key = file + '|' + st.size + '|' + Math.round(st.mtimeMs);
    if (_mp4Seen.has(key)) return _mp4Seen.get(key);
    let ok = false; const fd = fs.openSync(file, 'r');
    try { const h = Buffer.alloc(16); let pos = 0;
      for (let i = 0; i < 64 && pos + 8 <= st.size; i++) {
        if (fs.readSync(fd, h, 0, 16, pos) < 8) break;
        let size = h.readUInt32BE(0); const type = h.toString('latin1', 4, 8);
        if (type === 'moov') { ok = true; break; }
        if (size === 1) size = Number(h.readBigUInt64BE(8)); else if (size === 0) break;   // 0: kutu dosya sonuna kadar surer
        if (!(size >= 8)) break; pos += size;
      } } finally { fs.closeSync(fd); }
    if (_mp4Seen.size > 500) _mp4Seen.clear();
    _mp4Seen.set(key, ok); return ok;
  } catch (e) { return false; }
}
// En yeni ciktilar. since: epoch ms (yalniz bundan sonra degisenler); kind: image|video|doc.
function list({ since = 0, kind = null, limit = 60, root = workspace() } = {}) {
  since = Number(since) || 0; limit = Math.max(1, Math.min(LIMITS.maxList, Number(limit) || 60)); const out = []; let scanned = 0;
  const walk = (dir, rel, depth) => { let names = []; try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const d of names) { if (scanned++ > LIMITS.maxScan) return; if (d.name.startsWith('.') || d.name.startsWith('_')) continue; const r = rel + '/' + d.name;
      if (d.isDirectory()) { if (depth < LIMITS.maxDepth) walk(path.join(dir, d.name), r, depth + 1); continue; }
      const type = TYPES[path.extname(d.name).toLowerCase()]; if (!d.isFile() || !type || (kind && type[0] !== kind)) continue;
      let st; try { st = fs.statSync(path.join(dir, d.name)); } catch (e) { continue; } if (st.mtimeMs <= since) continue;
      out.push({ rel: r, name: d.name, kind: type[0], bytes: st.size, mtime: Math.round(st.mtimeMs) }); } };
  for (const r of ROOTS) walk(path.join(root, r), r, 1);
  if (path.resolve(root) === path.resolve(workspace()) && (!kind || kind === 'video')) {
    const dataVideos = path.join(__dirname, '..', 'data', 'videos');
    try {
      const dirs = fs.readdirSync(dataVideos, { withFileTypes: true });
      for (const d of dirs) {
        if (!d.isDirectory() || d.name.startsWith('.') || d.name.startsWith('_')) continue;
        const candidateFiles = ['final.mp4', 'video.mp4'];
        for (const fname of candidateFiles) {
          const vFile = path.join(dataVideos, d.name, fname);
          if (fs.existsSync(vFile)) {
            const st = fs.statSync(vFile);
            // Hala yazilan (render suren) dosya gosterilmez: yarim video sohbette oynatilabilir gorunuyordu (2026-11-11). Yazma durunca listeye girer.
            // Yarim kalmis (render ortasinda Mergen kapanmis) dosya da gosterilmez: #452 bozuk final.mp4 galeride oynatilabilir gorunuyordu (2026-11-12).
            if (st.mtimeMs > since && Date.now() - st.mtimeMs >= WRITING_QUIET_MS && mp4Complete(vFile, st)) {
              out.push({ rel: `videos/${d.name}/${fname}`, name: `Video #${d.name}.mp4`, kind: 'video', bytes: st.size, mtime: Math.round(st.mtimeMs) });
            }
            break; // Bir dizinden bir nihai video al
          }
        }
      }
    } catch (e) {}
  }
  out.sort((a, b) => b.mtime - a.mtime); return { version: VERSION, now: Date.now(), total: out.length, items: out.slice(0, limit) };
}
// Dosyayi akitir (video icin aralik istegi desteklenir). Betik calistirilamaz: nosniff + kisitli icerik politikasi.
function serve(req, res, rel, root) {
  let f; try { f = resolve(rel, root); } catch (e) { const code = e.code === 'OUTPUT_NOT_FOUND' ? 404 : 400; res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({ error: 'Cikti sunulamadi', code: e.code || 'OUTPUT_FAILED' })); return false; }
  const head = { 'Content-Type': f.mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=60', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Referrer-Policy': 'no-referrer', 'Accept-Ranges': 'bytes',
    'Content-Disposition': (f.kind === 'doc' ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(path.basename(f.rel)) };
  const m = /^bytes=(\d*)-(\d*)$/.exec(String((req.headers && req.headers.range) || ''));
  if (m && (m[1] || m[2]) && f.bytes > 0) { let start = m[1] ? parseInt(m[1], 10) : Math.max(0, f.bytes - parseInt(m[2], 10)), end = m[1] && m[2] ? parseInt(m[2], 10) : f.bytes - 1; end = Math.min(end, f.bytes - 1);
    if (!(start <= end)) { res.writeHead(416, { 'Content-Range': 'bytes */' + f.bytes }); res.end(); return false; }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${f.bytes}`, 'Content-Length': end - start + 1 }); fs.createReadStream(f.abs, { start, end }).pipe(res); return true; }
  res.writeHead(200, { ...head, 'Content-Length': f.bytes }); fs.createReadStream(f.abs).pipe(res); return true;
}
module.exports = { VERSION, ROOTS, TYPES, LIMITS, resolve, list, serve, workspace, mp4Complete };
