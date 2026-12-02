// Mergen OS - scripts/i18n-add-pairs.js. Kullanim: node scripts/i18n-add-pairs.js <depo-mutlak-yolu> <json>  — yeni [tr,en] ciftlerini hud-i18n-pages.js sonuna ekler, 10 dil dosyasina ayni sirayla ceviri yazar.
'use strict';
const fs = require('fs'), path = require('path');
const repo = process.argv[2], data = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const A = path.join(repo, 'apps', 'hud', 'assets');
const pf = path.join(A, 'hud-i18n-pages.js');
delete require.cache[require.resolve(pf)];
const P = require(pf);
let start = P.length;
const fresh = data.filter(r => !P.some(p => p[0] === r.tr));
if (!fresh.length) { console.log('yeni cift yok'); process.exit(0); }
let src = fs.readFileSync(pf, 'utf8');
const end = src.lastIndexOf('\n  ];');
const lines = fresh.map(r => '    ' + JSON.stringify([r.tr, r.en]) + ',').join('\n');
src = src.slice(0, end) + '\n' + lines + src.slice(end);
fs.writeFileSync(pf, src);
for (const lang of ['es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN']) {
  const lf = path.join(A, 'hud-i18n-pages-' + lang + '.js');
  let s = fs.readFileSync(lf, 'utf8');
  const close = s.indexOf('\n}; if (typeof module');
  if (close < 0) throw new Error('kapanis bulunamadi: ' + lf);
  const add = fresh.map((r, i) => (start + i) + ':' + JSON.stringify(r[lang])).join(',');
  const before = s.slice(0, close).replace(/,?\s*$/, '');
  s = before + ',\n' + add + s.slice(close);
  fs.writeFileSync(lf, s);
}
console.log('eklendi', fresh.length, 'cift, ilk sira', start);
