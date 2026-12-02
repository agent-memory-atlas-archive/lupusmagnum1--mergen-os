'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Outputs = require('../services/outputs');

// Render bitisinde moov denetimi: studio.js tamamlanmamis mp4'u hazir saymaz; denetimin dayandigi mp4Complete gercek dosyada dogru ayirir.
test('mp4Complete: moov kutusu olan tamam, olmayan yarim sayilir', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'moov-'));
  try {
    const box = (type, n) => { const b = Buffer.alloc(n); b.writeUInt32BE(n, 0); b.write(type, 4, 'latin1'); return b; };
    const ok = path.join(d, 'ok.mp4'), half = path.join(d, 'half.mp4');
    fs.writeFileSync(ok, Buffer.concat([box('ftyp', 24), box('mdat', 64), box('moov', 40)]));
    fs.writeFileSync(half, Buffer.concat([box('ftyp', 24), box('mdat', 64)]));
    assert.equal(Outputs.mp4Complete(ok), true);
    assert.equal(Outputs.mp4Complete(half), false);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('studio.js: render sonucu ok olsa da moov yoksa basarisiz isaretlenir', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'studio.js'), 'utf8');
  assert.match(src, /mp4Complete\(r\.video\)\) r = \{ \.\.\.r, ok: false, error: 'video dosyasi tamamlanmamis \(moov yok\)' \}/);
});
