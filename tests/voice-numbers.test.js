// Ingilizce sayi okuma (2026-11-04 canli bulgu: #340'ta "$77,900" seslendirmeye "77900 dollars" gitti, konusma taninca "$7,700"
// duyuldu; "$1,250.50" -> "1250 dollars.50" bozuluyordu). Studio Python ortami yoksa test atlanir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const py = require('../services/core/paths').venvPy('studio');
const have = py && fs.existsSync(py);

test('Ingilizce para ve buyuk sayilar sozcukle okunur; yil, kucuk sayi ve Turkce dal degismez', { skip: !have && 'studio Python ortami yok' }, () => {
  const code = `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'studio'))}); import voice_tr as V
cases = ['Bitcoin is pushing past $77,900.', 'It costs $1,250.50 today.', 'In 2026, 12,345 users paid $1.', 'Up 3.5% to $2.5K.', 'Over 150000 people and 25 agents.']
print(json.dumps([V.normalize_speech_text(c, 'en') for c in cases] + [V.normalize_speech_text('Bitcoin $77,900 oldu.', 'tr')]))`;
  const out = JSON.parse(execFileSync(py, ['-I', '-c', code], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }).trim().split('\n').pop());
  assert.equal(out[0], 'Bitcoin is pushing past seventy-seven thousand nine hundred dollars.');
  assert.equal(out[1], 'It costs one thousand two hundred fifty dollars and fifty cents today.');
  assert.equal(out[2], 'In 2026, twelve thousand three hundred forty-five users paid one dollar.');
  assert.equal(out[3], 'Up 3.5 percent to 2.5 thousand dollars.');
  assert.equal(out[4], 'Over one hundred fifty thousand people and 25 agents.');
  assert.equal(out[5], 'Bitcoin 77900 dolar oldu.');
});
