// Yerel Google belirteci durup izin gecersizse gw_ araclari gizlenir (2026-11-01 canli: Iris Composio Gmail'i okudu, sonra yerel
// gw_ aracinin "ACTION REQUIRED" hatasiyla "Google'a baglanin" dedi). Yeni belirtec yazilinca ya da basarili cagrida geri gelir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const W = require('../services/workspace');

test('yetki hatasi gw_ araclarini gizler; yeni belirtec ya da basarili cagri geri getirir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-ws-')); const old = process.env.MERGEN_DATA_DIR; process.env.MERGEN_DATA_DIR = dir;
  try {
    const creds = path.join(dir, 'google-creds'); fs.mkdirSync(creds); const f = path.join(creds, 'hesap.json'); fs.writeFileSync(f, '{}');
    const past = new Date(Date.now() - 60000); fs.utimesSync(f, past, past);
    const w = Object.create(W.prototype); W._authFail.at = 0;
    assert.equal(w.authorized(), true);
    W._noteAuth("Error calling tool 'get_gmail_message_content': **ACTION REQUIRED: Google Authentication Needed**", true);
    assert.equal(w.authorized(), false, 'yetki hatasindan sonra gizli');
    W._noteAuth('{"messages":[{"id":"1"}]}'); assert.equal(w.authorized(), true, 'basarili cagri sifirlar');
    W._noteAuth('ERROR: token has been expired or revoked'); assert.equal(w.authorized(), false);
    const now = new Date(Date.now() + 1000); fs.utimesSync(f, now, now); assert.equal(w.authorized(), true, 'yeni belirtec yazilinca geri gelir');
    W._noteAuth('Konu: OAuth nedir? (siradan e-posta icerigi)'); assert.equal(W._authFail.at, 0, 'icerikte gecen kelime hata sayilmaz');
    // 2026-11-05: iz yeniden baslatmada kalir; yeni hata uzmana Composio araclarini soyler
    assert.equal(W._noteAuth('ERROR: token has been expired or revoked'), true, 'yeni hata isaretlenir');
    assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'google-auth-hold.json'), 'utf8')).at > 0, 'iz dosyaya yazildi');
    assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'workspace.js'), 'utf8'), /AUTH_HINT = '[^']*cx_composio_gmail_/);
  } finally { W._authFail.at = 0; if (old === undefined) delete process.env.MERGEN_DATA_DIR; else process.env.MERGEN_DATA_DIR = old; }
});
