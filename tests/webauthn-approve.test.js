// Onayda parmak izi (WebAuthn; kullanici karari 2026-11-01): kayit, imza dogrulama, tek kullanimlik challenge, onaya baglilik,
// sayac tekrari, uzaktan cihaz ekleme/silme yasagi; telefon karti sade dil ve uzun komut yalniz bilgisayarda.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const W = require('../services/core/webauthn');

const RP = 'mergen.example.ts.net';
const b64u = b => Buffer.from(b).toString('base64url');
const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const spki = b64u(publicKey.export({ format: 'der', type: 'spki' }));
const credId = b64u(crypto.randomBytes(32));
const cdj = (type, challenge, origin = 'https://' + RP) => b64u(JSON.stringify({ type, challenge, origin }));
function assertion(challenge, { count = 1, flags = 0x05, rp = RP, key = privateKey, origin } = {}) {
  const auth = Buffer.concat([crypto.createHash('sha256').update(rp).digest(), Buffer.from([flags]), Buffer.alloc(4)]); auth.writeUInt32BE(count, 33);
  const clientDataJSON = cdj('webauthn.get', challenge, origin);
  const sig = crypto.sign('sha256', Buffer.concat([auth, crypto.createHash('sha256').update(Buffer.from(clientDataJSON, 'base64url')).digest()]), key);
  return { id: credId, clientDataJSON, authenticatorData: b64u(auth), signature: b64u(sig) };
}

test('kayit: IP adresi reddedilir, ilk kayit uzaktan yapilabilir, ikinci cihaz yalniz yerelden', () => {
  assert.equal(W.registerOptions({ rpId: '127.0.0.1:3000', local: true }).reasonCode, 'RPID_INVALID');
  const o = W.registerOptions({ rpId: RP + ':443', local: false }); assert.ok(o.ok); assert.equal(o.publicKey.rp.id, RP);
  assert.equal(o.publicKey.authenticatorSelection.userVerification, 'required');
  const bad = W.register({ id: credId, publicKey: spki, alg: -7, clientDataJSON: cdj('webauthn.create', o.publicKey.challenge, 'https://evil.example') }, { local: false });
  assert.equal(bad.reasonCode, 'ORIGIN_MISMATCH');
  const o2 = W.registerOptions({ rpId: RP, local: false });
  const r = W.register({ id: credId, publicKey: spki, alg: -7, clientDataJSON: cdj('webauthn.create', o2.publicKey.challenge) }, { local: false });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(W.enabled(), true);
  assert.equal(W.registerOptions({ rpId: RP, local: false }).reasonCode, 'ADD_ON_COMPUTER');
  const raw = fs.readFileSync(path.join(process.env.MERGEN_DATA_DIR, 'webauthn.json'), 'utf8'); assert.doesNotMatch(raw, /PRIVATE/);
});

test('imza: dogru imza gecer; challenge tek kullanimlik ve onay kimligine bagli; sayac tekrari reddedilir', () => {
  let o = W.assertOptions({ rpId: RP, approvalId: 7 }); assert.ok(o.ok);
  assert.equal(W.verifyAssertion(assertion(o.publicKey.challenge, { count: 5 }), 8).reasonCode, 'WRONG_APPROVAL');
  o = W.assertOptions({ rpId: RP, approvalId: 7 }); const a = assertion(o.publicKey.challenge, { count: 5 });
  assert.deepEqual(W.verifyAssertion(a, 7), { ok: true });
  assert.equal(W.verifyAssertion(a, 7).reasonCode, 'CHALLENGE_EXPIRED');   // ayni imza ikinci kez kullanilamaz
  o = W.assertOptions({ rpId: RP, approvalId: 7 }); assert.equal(W.verifyAssertion(assertion(o.publicKey.challenge, { count: 5 }), 7).reasonCode, 'COUNTER_REPLAY');
});

test('imza: parmak izi dogrulamasi (UV) yoksa, baska anahtarla ya da baska alan adiyla reddedilir', () => {
  let o = W.assertOptions({ rpId: RP, approvalId: 9 }); assert.equal(W.verifyAssertion(assertion(o.publicKey.challenge, { count: 20, flags: 0x01 }), 9).reasonCode, 'USER_NOT_VERIFIED');
  const other = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
  o = W.assertOptions({ rpId: RP, approvalId: 9 }); assert.equal(W.verifyAssertion(assertion(o.publicKey.challenge, { count: 21, key: other }), 9).reasonCode, 'BAD_SIGNATURE');
  o = W.assertOptions({ rpId: RP, approvalId: 9 }); assert.equal(W.verifyAssertion(assertion(o.publicKey.challenge, { count: 22, rp: 'evil.example' }), 9).reasonCode, 'RPID_MISMATCH');
  assert.equal(W.assertOptions({ rpId: 'baska.ts.net', approvalId: 9 }).reasonCode, 'NO_CREDENTIAL_FOR_HOST');
});

test('silme yalniz yerelden', () => {
  assert.equal(W.remove('*', { local: false }).reasonCode, 'REMOVE_ON_COMPUTER'); assert.equal(W.enabled(), true);
  assert.equal(W.remove('*', { local: true }).removed, 1); assert.equal(W.enabled(), false);
});

test('telefon karti: sade dil, gizli deger gizli, uzun komut yalniz bilgisayarda; sunucu kapilari bagli', () => {
  const { plainCard } = require('../services/operator/approval-explainer');
  const p = plainCard('run_powershell', { command: 'Get-Date' }, '[dis icerik sonrasi] saat'); assert.equal(p.title, 'Bilgisayarda komut çalıştırmak istiyor'); assert.equal(p.phoneOk, true); assert.equal(p.why, 'saat');
  assert.equal(plainCard('run_powershell', { command: 'x'.repeat(400) }).phoneOk, false);
  assert.equal(plainCard('run_powershell', { command: 'a\nb\nc\nd\ne' }).phoneOk, false);
  assert.match(plainCard('cx_composio_gmail_send_email', { to: 'a@b.c' }).title, /E-posta/);
  assert.doesNotMatch(plainCard('file_write', { path: 'a.txt', content: 'sk-ant-api03-' + 'A'.repeat(90) }).detail, /AAAAAAAAAAAAAAAA/);
  const hud = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.match(hud, /m\[2\] === 'approve' && req\.hudRemote\) \{[^\n]*\n\s*const g = this\.remoteApproveGate/);
  assert.match(hud, /req\.hudRemote && require\('\.\/core\/webauthn'\)\.enabled\(\)\) return this\.json\(res, 403, \{ ok: false, reasonCode: 'OPEN_APP_TO_APPROVE' \}/);
});
