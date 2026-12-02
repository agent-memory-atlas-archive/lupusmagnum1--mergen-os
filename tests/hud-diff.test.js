// Kod modu K5 (docs/KOD-MODU-PLANI.md §3): diff gorunumu. Saf ayristirici (apps/hud/assets/hud-diff.js) ve Developer gorunumu baglantilari.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const D = require('../apps/hud/assets/hud-diff.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const SAMPLE = ['--- a/x.js', '+++ b/x.js', '@@ -10,1 +10,2 @@', ' a', ' b', '-const M = 8;', '+const M = 12;', '+// yeni', ' c'].join('\n');

test('K5 ayristirici: satir numaralari, yan yana eslesme, sayilar; bozuk girdide hata yok', () => {
  assert.deepEqual(D.parse(SAMPLE).map(x => [x.t, x.o, x.n]), [['h', null, null], [' ', 10, 10], [' ', 11, 11], ['-', 12, null], ['+', null, 12], ['+', null, 13], [' ', 13, 14]]);
  assert.deepEqual(D.split(SAMPLE).map(r => r.h ? 'H' : (r.l ? r.l.o : '_') + ':' + (r.r ? r.r.n : '_')), ['H', '10:10', '11:11', '12:12', '_:13', '13:14']);
  assert.deepEqual(D.counts(SAMPLE), { added: 2, removed: 1 });
  // yeni dosya, sondaki satir sonu, "\ No newline" ve ust bilgi olmadan
  const created = ['--- /dev/null', '+++ b/n.md', '@@ -1,0 +1,2 @@', '+# Baslik', '+metin', ''].join('\n');
  assert.deepEqual(D.parse(created).map(x => x.t + (x.n || '')), ['h', '+1', '+2']);
  assert.deepEqual(D.parse('@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+b').map(x => x.t), ['h', '-', '+']);
  for (const bad of ['', null, undefined, 'duz metin', '--- a\n+++ b']) assert.deepEqual(D.parse(bad), [], String(bad));
  assert.equal(D.parse('@@ -1,1 +1,1 @@\n-<script>x</script>')[1].s, '<script>x</script>', 'metin aynen; kacis gorunumde yapilir');
});

test('K8 kod bloklari: ayirma, dil ve dosya adi; renklendirici her zaman kacisli HTML uretir', () => {
  const t = 'Bak:\n```js services/core/jobs.js:12\nif (q.length >= 8) { // dolu\n  return { c: \'<b>\' };\n}\n```\nbitti\n```py\ndef f(): # yorum\n    return "x"\n```';
  const b = D.blocks(t); assert.deepEqual(b.map(x => x.code ? x.lang + '|' + x.path : 'T'), ['T', 'js|services/core/jobs.js', 'T', 'py|null']);
  assert.equal(b[1].text, "if (q.length >= 8) { // dolu\n  return { c: '<b>' };\n}");
  assert.deepEqual(D.blocks('```js\nyarim kaldi').map(x => [x.code, x.text]), [[true, 'yarim kaldi']], 'kapanmamis blok sona kadar kod');
  assert.deepEqual(D.blocks('kod yok'), [{ code: false, text: 'kod yok' }]);
  const h = D.highlight(b[1].text, 'js');
  assert.match(h, /<span class="hk">if<\/span>/); assert.match(h, /<span class="hn">8<\/span>/); assert.match(h, /<span class="hc">\/\/ dolu<\/span>/); assert.match(h, /<span class="hs">&#39;&lt;b&gt;&#39;<\/span>/);
  assert.match(D.highlight(b[3].text, 'python'), /<span class="hk">def<\/span>[\s\S]*<span class="hc"># yorum<\/span>/);
  for (const [code, lang] of [['<script>alert(1)</script>', 'html'], ['"<img src=x onerror=alert(1)>"', 'js'], ['// <script>', 'js'], ['x = "<a>"', 'sh']]) {
    const out = D.highlight(code, lang); assert.doesNotMatch(out.replace(/<\/?span( class="h[kscn]")?>/g, ''), /[<>]/, code + ' kacislanir');
  }
});

test('K8 baglantilar: sohbette kod blogu; kopyala panoya yazar; dosya dugmesi yalniz Diff ya da @baglam', () => {
  const v = read('apps/hud/assets/hud-vnext.js'), css = read('apps/hud/assets/hud-vnext.css'), tr = read('apps/hud/assets/hud-i18n-tr.js');
  const body = v.slice(v.indexOf('function deckBody('), v.indexOf('function deckRepo('));
  assert.ok(body.includes("return '<pre>' + esc(m.text) + '</pre>'"), 'kod blogu yoksa duz kacisli metin');
  assert.ok(body.includes("<pre class=\"hx-cbc\"><code>' + D.highlight("), 'kod yalniz renklendiriciden (kacisli)');
  assert.doesNotMatch(body, /fetch\(|ccPost|getJSON|\/api\//, 'ag yok'); assert.match(body, /navigator\.clipboard\.writeText\(code\)/);
  const show = v.slice(v.indexOf('function ccShowFile('), v.indexOf('function ccAtFiles(')); assert.doesNotMatch(show, /ccPost|fetch|getJSON/); assert.match(show, /devTab\('diff'\)/); assert.match(show, /ccAt\(p\)/);
  assert.match(css, /\.hx-cbc \.hk\{color:var\(--hx-teal\)\}\.hx-cbc \.hs\{color:var\(--hx-amber\)\}/);
  for (const s of ['Copy code', 'Code copied', 'Copy failed', 'Show in Diff']) assert.ok(tr.includes("['" + s + "', "), s);
});

test('K5 baglantilar: diff yalniz gosterir; onaya gonderme mevcut parca onayi ucu; metin HTML olarak yorumlanmaz', () => {
  const v = read('apps/hud/assets/hud-vnext.js'), idx = read('apps/hud/index.html'), css = read('apps/hud/assets/hud-vnext.css'), tr = read('apps/hud/assets/hud-i18n-tr.js');
  const di = idx.indexOf('<script src="/assets/hud-diff.js"></script>'); assert.ok(di > 0 && di < idx.indexOf('<script src="/assets/hud-vnext.js"></script>'), 'ayristirici hud-vnext.js oncesinde yuklenir');
  const sec = v.slice(v.indexOf('function ccDiffShow('), v.indexOf('function ccUndo('));
  assert.deepEqual([...sec.matchAll(/'(\/api\/[^']+)'/g)].map(m => m[1]), ['/api/mergen-code/request-apply'], 'yalniz onay istegi acar');
  assert.doesNotMatch(sec, /mergen_code_apply|\/approve|fetch\(/, 'dogrudan uygulama yok');
  assert.ok(sec.includes("<span>' + esc(s) + '</span>")); assert.match(sec, /esc\(x\.s\)/); assert.match(sec, /esc\(f\.path\)/);
  assert.ok(v.indexOf('function ccDiffShow(') > v.indexOf('// ---------------- Mergen Code') && v.indexOf('function ccDiffShow(') < v.indexOf('// ---------------- Komut paleti'), 'Mergen Code bolumunde (uc denetimi orada)');
  assert.ok(v.includes("ccParts(d.changeId, d.files); ccDiffShow(d.changeId, d.files);"), 'oneri gelince Diff sekmesi dolar');
  for (const k of ["k === 'j' || k === 'k'", "k === 'x' || k === ' '", "k === 'u'", "k === 'a'"]) assert.ok(sec.includes(k), k);
  const dt = v.slice(v.indexOf('function devTab('), v.indexOf('function ctxGo(')); assert.doesNotMatch(dt, /ccPost|getJSON|fetch|\/api\//, 'sekme gecisi yalniz gorunum'); assert.match(dt, /e\.key !== 'd' && e\.key !== 'D'/);
  assert.match(css, /\.hx-dl\.a\{background:rgba\(var\(--t-cyan\),\.12\)/); assert.match(css, /\.hx-dl\.d\{background:rgba\(var\(--t-red\),\.12\)/);
  for (const [, en] of sec.matchAll(/T\('([^']+)'\)/g)) if (!['Changed files', 'Sending…', 'Failed', 'Approval request created. Approve it in Approvals to apply.'].includes(en)) assert.ok(tr.includes("['" + en + "', "), en + ' Turkce');
});
