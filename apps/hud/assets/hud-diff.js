// Mergen HUD - kod modunun saf yardimcilari (docs/KOD-MODU-PLANI.md §3): K5 birlesik (unified) diff metnini satir satir gorunume cevirir;
// K8 yanittaki ``` kod bloklarini ayirir ve kucuk yerel renklendiriciyle kacisli HTML uretir.
// Saf: DOM'a, aga ve onaya dokunmaz; yalniz metni ayristirir. Kaynak: Mergen Code onizleme diff'i (services/devbridge/mergen-code.js diffPreview)
// "--- a/x", "+++ b/x", "@@ -s,n +s,m @@" ve " "/"-"/"+" satirlari. Bozuk ya da kesilmis metinde ayristirabildigini dondurur, hata firlatmaz.
// Tarayicida window.MergenDiff, Node testlerinde module.exports.
(function (root) {
  'use strict';
  var HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
  // Saf: [{ t: 'h'|' '|'-'|'+', s, o, n }] - o eski, n yeni satir numarasi (yoksa null)
  function parse(text) {
    var out = [], o = 0, n = 0, inHunk = false, lines = String(text == null ? '' : text).split('\n');
    if (lines.length && lines[lines.length - 1] === '') lines.pop();   // metnin sonundaki satir sonu bos satir degildir
    lines.forEach(function (line) {
      if (!inHunk && (/^--- /.test(line) || /^\+\+\+ /.test(line))) return;
      var h = HUNK.exec(line); if (h) { o = Number(h[1]); n = Number(h[3]); inHunk = true; out.push({ t: 'h', s: line, o: null, n: null }); return; }
      if (!inHunk) return; var c = line.charAt(0), s = line.slice(1);
      if (c === '-') out.push({ t: '-', s: s, o: o++, n: null });
      else if (c === '+') out.push({ t: '+', s: s, o: null, n: n++ });
      else if (c === ' ' || line === '') out.push({ t: ' ', s: s, o: o++, n: n++ });
      else if (c === '\\') return;   // "\ No newline at end of file"
    });
    return out;
  }
  // Saf: yan yana satirlar [{ l, r, h }]; ardisik silinen blok ile ardindan gelen eklenen blok yan yana eslenir
  function split(text) {
    var rows = [], p = parse(text), i = 0;
    while (i < p.length) {
      var x = p[i];
      if (x.t === 'h') { rows.push({ h: x.s }); i++; continue; }
      if (x.t === ' ') { rows.push({ l: x, r: x }); i++; continue; }
      var del = [], add = []; while (i < p.length && p[i].t === '-') del.push(p[i++]); while (i < p.length && p[i].t === '+') add.push(p[i++]);
      for (var k = 0; k < Math.max(del.length, add.length); k++) rows.push({ l: del[k] || null, r: add[k] || null });
    }
    return rows;
  }
  // Saf: eklenen / silinen sayisi (sunucu sayisi yoksa)
  function counts(text) { var a = 0, r = 0; parse(text).forEach(function (x) { if (x.t === '+') a++; else if (x.t === '-') r++; }); return { added: a, removed: r }; }
  // ---- Kod modu K8: kod bloklari ve kucuk yerel renklendirici (bagimlilik yok). Cikti HER ZAMAN kacisli HTML'dir; girdi metin olarak kalir.
  function escHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Saf: metni duz metin ve ``` bloklarina ayirir: [{ code: false, text } | { code: true, lang, path, text }]. Kapanmamis blok sona kadar kod sayilir.
  function blocks(text) {
    var out = [], re = /```([^\n`]*)\n([\s\S]*?)(?:```|$)/g, s = String(text == null ? '' : text), last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) out.push({ code: false, text: s.slice(last, m.index) });
      var info = m[1].trim().split(/\s+/), lang = (info[0] || '').toLowerCase().replace(/[^a-z0-9+#-]/g, ''), p = info.slice(1).concat(info[0] && /[\/.]/.test(info[0]) && !/^[a-z0-9+#-]+$/i.test(info[0]) ? [info[0]] : []).filter(function (x) { return /^[\w.\-\/]+\.[a-z0-9]+(:\d+)?$/i.test(x); })[0] || null;
      out.push({ code: true, lang: lang, path: p ? p.replace(/:\d+$/, '') : null, text: m[2].replace(/\n$/, '') }); last = re.lastIndex; if (!m[0].endsWith('```')) break;
    }
    if (last < s.length) out.push({ code: false, text: s.slice(last) }); return out;
  }
  var KW = { js: 'async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield',
    py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield',
    sh: 'case do done elif else esac export fi for function if in local return then until while echo set' };
  var LANG = { js: 'js', javascript: 'js', ts: 'js', typescript: 'js', jsx: 'js', tsx: 'js', json: 'js', mjs: 'js', cjs: 'js', css: 'js', py: 'py', python: 'py', sh: 'sh', bash: 'sh', shell: 'sh', ps1: 'sh', powershell: 'sh' };
  // Saf: kacisli HTML; sinif adlari hk (anahtar), hs (dize), hc (yorum), hn (sayi). Bilinmeyen dilde yalniz kacis.
  function highlight(code, lang) {
    var L = LANG[String(lang || '').toLowerCase()], s = String(code == null ? '' : code); if (!L) return escHtml(s);
    var kw = {}; KW[L].split(' ').forEach(function (w) { kw[w] = 1; });
    var hashC = L !== 'js', re = new RegExp((hashC ? '(#[^\\n]*)' : '(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/)') + '|("(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'|`(?:\\\\.|[^`\\\\])*`)|\\b(\\d+(?:\\.\\d+)?)\\b|([A-Za-z_$][\\w$]*)', 'g');
    var out = '', last = 0, m;
    while ((m = re.exec(s))) {
      out += escHtml(s.slice(last, m.index)); last = re.lastIndex;
      if (m[1]) out += '<span class="hc">' + escHtml(m[1]) + '</span>'; else if (m[2]) out += '<span class="hs">' + escHtml(m[2]) + '</span>';
      else if (m[3]) out += '<span class="hn">' + escHtml(m[3]) + '</span>'; else out += kw[m[4]] ? '<span class="hk">' + escHtml(m[4]) + '</span>' : escHtml(m[4]);
    }
    return out + escHtml(s.slice(last));
  }
  // K9: cikti satirindaki renk (SGR, ESC[..m) kodlarini kacisli HTML'e cevirir: yalniz sinif adlari (hx-a-*), renk degeri yazilmaz
  // (renkler tema belirtecleri, hud-vnext.css). On plan 30-37/90-97, 1 kalin, 2 soluk, 3 italik, 4 alti cizili, 0/22/23/24/39 sifirlar;
  // arka plan ve 256/24-bit renk yok sayilir. Diger kacislar ve kontrol karakterleri cikmaz. Hata firlatmaz.
  var ANSI_FG = ['k', 'r', 'g', 'y', 'bl', 'm', 'c', 'w'];
  function ansi(src) {
    var s = String(src == null ? '' : src), re = /\u001b\[([0-9;]*)m/g, out = '', last = 0, st = { fg: '', b: false, d: false, i: false, u: false }, m;
    var open = function (t) { if (!t) return ''; var c = []; if (st.fg) c.push('hx-a-' + st.fg); if (st.b) c.push('hx-a-b'); if (st.d) c.push('hx-a-d'); if (st.i) c.push('hx-a-i'); if (st.u) c.push('hx-a-u');
      t = escHtml(t.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')); return c.length ? '<span class="' + c.join(' ') + '">' + t + '</span>' : t; };
    while ((m = re.exec(s))) {
      out += open(s.slice(last, m.index)); last = re.lastIndex;
      var p = m[1] === '' ? [0] : m[1].split(';').map(Number);
      for (var k = 0; k < p.length; k++) { var n = p[k];
        if (n === 38 || n === 48) { k += p[k + 1] === 5 ? 2 : p[k + 1] === 2 ? 4 : 0; continue; }
        if (n === 0) st = { fg: '', b: false, d: false, i: false, u: false }; else if (n === 1) st.b = true; else if (n === 2) st.d = true; else if (n === 3) st.i = true; else if (n === 4) st.u = true;
        else if (n === 22) { st.b = false; st.d = false; } else if (n === 23) st.i = false; else if (n === 24) st.u = false; else if (n === 39) st.fg = '';
        else if (n >= 30 && n <= 37) st.fg = ANSI_FG[n - 30]; else if (n >= 90 && n <= 97) st.fg = ANSI_FG[n - 90]; }
    }
    return out + open(s.slice(last));
  }
  var api = { parse: parse, split: split, counts: counts, blocks: blocks, highlight: highlight, escHtml: escHtml, ansi: ansi };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (root) root.MergenDiff = api;
})(typeof window !== 'undefined' ? window : null);
