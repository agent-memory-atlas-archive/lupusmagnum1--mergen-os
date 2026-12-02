// Mergen OS - Surum imza anahtari uretimi (app-update/1). YALNIZ GELISTIRICI, bir kez calistirir:
//   node scripts/release-keygen.js <depo DISINDA bir klasor>
// Ozel anahtar o klasore yazilir (mergen-release-private.pem); acik anahtar config/release-pubkey.pem olur ve depoya girer.
// MERGEN_RELEASE_PASSPHRASE ortam degiskeni verilirse ozel anahtar parolayla sifrelenir (onerilir).
// Ozel anahtari kaybetmeyin ve paylasmayin: kaybolursa eski kurulumlar yeni paketleri kabul etmez. Mevcut anahtarlarin USTUNE YAZMAZ.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const dir = process.argv[2];
if (!dir) { console.error('Kullanim: node scripts/release-keygen.js <depo disinda klasor>'); process.exit(2); }
const out = path.resolve(dir);
if (out === ROOT || out.startsWith(ROOT + path.sep)) { console.error('Ozel anahtar depo icine yazilmaz. Depo disinda bir klasor verin.'); process.exit(2); }
const priv = path.join(out, 'mergen-release-private.pem'), pub = path.join(ROOT, 'config', 'release-pubkey.pem');
for (const f of [priv, pub]) if (fs.existsSync(f)) { console.error('Zaten var, ustune yazilmaz: ' + f); process.exit(2); }
const pass = process.env.MERGEN_RELEASE_PASSPHRASE || '';
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: pass ? { type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: pass } : { type: 'pkcs8', format: 'pem' } });
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(priv, privateKey, { mode: 0o600, flag: 'wx' });
fs.mkdirSync(path.dirname(pub), { recursive: true }); fs.writeFileSync(pub, publicKey, { flag: 'wx' });
console.log('Ozel anahtar: ' + priv + (pass ? ' (parolali)' : ' (PAROLASIZ - MERGEN_RELEASE_PASSPHRASE ile yeniden uretmeyi dusunun)'));
console.log('Acik anahtar: config/release-pubkey.pem (commit edin). Ozel anahtarin yedegini guvenli bir yere alin.');
