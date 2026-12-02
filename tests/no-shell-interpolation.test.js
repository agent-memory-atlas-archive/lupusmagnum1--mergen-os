'use strict';
require('./helpers/env');
// Ö8 (tarama 2026-11-11 §3.2-1): yol/tarih kabuk komut dizesine gomulmez (tirnak, & ya da ; ile enjeksiyon).
// Degisken iceren alt surec cagrisi execFileSync/spawn + arguman dizisiyle yapilir.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const files = [path.join(ROOT, 'app.js')];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) files.push(p); } })(path.join(ROOT, 'services'));

test('services: execSync/exec komut dizesine ${...} gomulmez', () => {
  const bad = [];
  // Yalniz child_process cagrilari: "x.exec(`...`)" SQLite'tir (db/raw), kabuk degil.
  const RX = /(?:^|[^.\w])(?:execSync|exec|child_process\.exec|cp\.exec)\s*\(\s*`[^`]*\$\{/;
  for (const f of files) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (RX.test(line)) bad.push(path.relative(ROOT, f) + ':' + (i + 1)); });
  }
  assert.deepStrictEqual(bad, []);
});
