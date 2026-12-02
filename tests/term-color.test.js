// K9: cikti renkleri. Sunucu yalniz renk (SGR) kodlarini gorunume tasir; gunluk/ozet/baglam duz metin; gizli deger renk arasindan sizmaz.
// HUD tarafinda renkler yalniz sinif adi (tema belirteci), metin kacisli.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const CC = require('../services/devbridge/project');
const D = require('../apps/hud/assets/hud-diff.js');
const ROOT = path.join(__dirname, '..');
const E = '\u001b';
const plainRedact = s => s;
const maskRedact = s => s.replace(/ghp_[A-Za-z0-9]+/g, '[REDACTED]');

test('termLine: renk kodlari korunur, diger kacislar silinir, duz satir redakte', () => {
  const r = CC.termLine(E + '[32m✔ ok' + E + '[39m ' + E + '[2K' + E + '[?25l' + E + ']0;title' + '\u0007done\r', plainRedact, 400);
  assert.equal(r.line, '✔ ok done'); assert.equal(r.ansi, E + '[32m✔ ok' + E + '[39m done');
  assert.deepEqual(CC.termLine('duz satir', plainRedact, 400), { line: 'duz satir', ansi: null });
});

test('termLine: gizli deger maskelenince ya da satir kesilince renk birakilir', () => {
  const sec = 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0';
  const r = CC.termLine(E + '[31m' + sec.slice(0, 8) + E + '[0m' + sec.slice(8), maskRedact, 400);
  assert.equal(r.line, '[REDACTED]'); assert.equal(r.ansi, null);
  const long = CC.termLine(E + '[31m' + 'x'.repeat(50) + E + '[0m', plainRedact, 20);
  assert.equal(long.line.length, 20); assert.equal(long.ansi, null);
});

test('ansi(): sinif adlari, kacis, sifirlama; renk degeri ve ham kacis yazilmaz', () => {
  assert.equal(D.ansi(E + '[1;31mFAIL' + E + '[0m <b>'), '<span class="hx-a-r hx-a-b">FAIL</span> &lt;b&gt;');
  assert.equal(D.ansi(E + '[34mblue' + E + '[39m'), '<span class="hx-a-bl">blue</span>');
  assert.equal(D.ansi(E + '[38;5;196mx' + E + '[92my'), 'x<span class="hx-a-g">y</span>');
  assert.equal(D.ansi('a' + E + 'b\u0007c'), 'abc');
  assert.ok(!/#[0-9a-f]{3,6}|rgb\(|\u001b|style=/.test(D.ansi(E + '[31;42;1;4mz')));
});

test('ozet ve baglam duz metin; HUD gunlugu renk icin ansi() kullanir', () => {
  const run = fs.readFileSync(path.join(ROOT, 'services/devbridge/mergen-run.js'), 'utf8'), ea = fs.readFileSync(path.join(ROOT, 'services/devbridge/external-agent.js'), 'utf8');
  for (const s of [run, ea]) { assert.match(s, /CC\.termLine\(/); assert.match(s, /tail = \(tail \+ line \+/); }
  const v = fs.readFileSync(path.join(ROOT, 'apps/hud/assets/hud-vnext.js'), 'utf8');
  assert.match(v, /window\.MergenDiff\.ansi\(x\.ansi\)/);
});
