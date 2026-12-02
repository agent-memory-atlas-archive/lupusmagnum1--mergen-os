// Mergen HUD - Kucuk QR kodlayici (hud-qr/1). Yeni paket eklemeden telefona baglanti gostermek icin (ornek: Telegram BotFather).
// Bayt kipi, hata duzeltme M, surum 1-10 (en cok ~210 bayt). Algoritma ISO/IEC 18004 ve Nayuki'nin acik kaynak
// "QR Code generator" tarifini izler; ag istegi yok, depolama yok. Cikti SVG metnidir; acik zemin uzerinde koyu kare
// (taranabilirlik icin) — renkler --qr-dark / --qr-light degiskenleriyle degistirilebilir.
(function (root) {
  'use strict';
  var ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];   // M, surum 1..10
  function rawModules(v) { var r = (16 * v + 128) * v + 64; if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; }
  function dataCodewords(v) { return Math.floor(rawModules(v) / 8) - ECC[v] * BLOCKS[v]; }
  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; }
  function divisor(deg) { var r = []; for (var i = 0; i < deg - 1; i++) r.push(0); r.push(1); var root = 1;
    for (i = 0; i < deg; i++) { for (var j = 0; j < r.length; j++) { r[j] = mul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = mul(root, 0x02); } return r; }
  function remainder(data, div) { var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); }); return r; }
  function utf8(s) { var out = [], e = unescape(encodeURIComponent(String(s))); for (var i = 0; i < e.length; i++) out.push(e.charCodeAt(i)); return out; }
  function bit(x, i) { return ((x >>> i) & 1) !== 0; }

  function encode(text) {
    var bytes = utf8(text), ver = 0;
    for (var v = 1; v <= 10; v++) { var cc = v < 10 ? 8 : 16; if (4 + cc + bytes.length * 8 <= dataCodewords(v) * 8) { ver = v; break; } }
    if (!ver) throw new Error('QR: metin cok uzun');
    var bb = [], push = function (val, len) { for (var i = len - 1; i >= 0; i--) bb.push((val >>> i) & 1); };
    push(4, 4); push(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(function (b) { push(b, 8); });
    var cap = dataCodewords(ver) * 8; push(0, Math.min(4, cap - bb.length)); push(0, (8 - bb.length % 8) % 8);
    for (var pad = 0xEC; bb.length < cap; pad ^= 0xEC ^ 0x11) push(pad, 8);
    var data = []; for (var i = 0; i < bb.length; i += 8) { var x = 0; for (var j = 0; j < 8; j++) x = (x << 1) | bb[i + j]; data.push(x); }
    // bloklara bol, hata duzeltme ekle, ic ice dok
    var nb = BLOCKS[ver], el = ECC[ver], raw = Math.floor(rawModules(ver) / 8), nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = divisor(el), blocks = [], k = 0;
    for (i = 0; i < nb; i++) { var dat = data.slice(k, k + shortLen - el + (i < nShort ? 0 : 1)); k += dat.length; var ecc = remainder(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ecc)); }
    var cw = []; for (i = 0; i < blocks[0].length; i++) for (j = 0; j < blocks.length; j++) if (i !== shortLen - el || j >= nShort) cw.push(blocks[j][i]);

    var size = ver * 4 + 17, m = [], fn = [];
    for (i = 0; i < size; i++) { m.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    var setF = function (x, y, d) { m[y][x] = d; fn[y][x] = true; };
    for (i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
      var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy; if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4); } });
    var al = []; if (ver > 1) { var na = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2; al = [6]; for (var p = size - 7; al.length < na; p -= step) al.splice(1, 0, p); }
    for (i = 0; i < al.length; i++) for (j = 0; j < al.length; j++) { if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
      for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) setF(al[i] + ax, al[j] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1); }
    var format = function (mask) { var d = mask, r = d; for (var q = 0; q < 10; q++) r = (r << 1) ^ ((r >>> 9) * 0x537); var b = ((d << 10) | r) ^ 0x5412;   // M seviyesi bitleri 00
      for (q = 0; q <= 5; q++) setF(8, q, bit(b, q)); setF(8, 7, bit(b, 6)); setF(8, 8, bit(b, 7)); setF(7, 8, bit(b, 8)); for (q = 9; q < 15; q++) setF(14 - q, 8, bit(b, q));
      for (q = 0; q < 8; q++) setF(size - 1 - q, 8, bit(b, q)); for (q = 8; q < 15; q++) setF(8, size - 15 + q, bit(b, q)); setF(8, size - 8, true); };
    format(0);
    if (ver >= 7) { var rv = ver; for (i = 0; i < 12; i++) rv = (rv << 1) ^ ((rv >>> 11) * 0x1F25); var vb = (ver << 12) | rv;
      for (i = 0; i < 18; i++) { var a = size - 11 + i % 3, b2 = Math.floor(i / 3); setF(a, b2, bit(vb, i)); setF(b2, a, bit(vb, i)); } }
    var n = 0; for (var right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) { var cx = right - j, up = ((right + 1) & 2) === 0, cy = up ? size - 1 - vert : vert;
        if (!fn[cy][cx] && n < cw.length * 8) { m[cy][cx] = bit(cw[n >>> 3], 7 - (n & 7)); n++; } } }
    var MASKS = [function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; }, function (x, y) { return (x + y) % 3 === 0; },
      function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; }, function (x, y) { return x * y % 2 + x * y % 3 === 0; },
      function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];
    var flip = function (mk) { for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) if (!fn[y][x] && MASKS[mk](x, y)) m[y][x] = !m[y][x]; };
    // Basitlestirilmis ceza: uzun ayni renk dizileri, 2x2 bloklar, koyu/acik dengesi (desen secimi okunabilirlik icindir; her desen gecerli QR uretir)
    var penalty = function () { var s = 0, dark = 0, y, x;
      for (var t = 0; t < 2; t++) for (y = 0; y < size; y++) { var run = 1; for (x = 1; x < size; x++) { var c = t ? m[x][y] : m[y][x], pc = t ? m[x - 1][y] : m[y][x - 1];
        if (c === pc) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1; } }
      for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) { var c0 = m[y][x]; if (c0 === m[y][x + 1] && c0 === m[y + 1][x] && c0 === m[y + 1][x + 1]) s += 3; }
      for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (m[y][x]) dark++;
      return s + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10; };
    var best = 0, bestScore = Infinity;
    for (var mk = 0; mk < 8; mk++) { flip(mk); format(mk); var sc = penalty(); if (sc < bestScore) { best = mk; bestScore = sc; } flip(mk); }
    flip(best); format(best);
    return { version: ver, size: size, modules: m };
  }
  function svg(text, opts) {
    var q = encode(text), border = 4, dim = q.size + border * 2, path = [];
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.modules[y][x]) path.push('M' + (x + border) + ',' + (y + border) + 'h1v1h-1z');
    var label = String((opts && opts.label) || 'QR').replace(/[&<>"]/g, '');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + ' ' + dim + '" shape-rendering="crispEdges" role="img" aria-label="' + label + '">' +
      '<rect width="100%" height="100%" fill="var(--qr-light,#fff)"/><path d="' + path.join('') + '" fill="var(--qr-dark,#000)"/></svg>';
  }
  var api = { encode: encode, svg: svg, VERSION: 'hud-qr/1' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MergenQR = api;
})(typeof window !== 'undefined' ? window : null);
