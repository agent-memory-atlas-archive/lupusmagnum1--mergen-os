#!/usr/bin/env node
// Mergen OS - Magaza katalogu imza anahtari uretimi (kullanici karari 2026-10-24, secenek A).
// KULLANICININ bilgisayarinda calisir: ed25519 anahtar cifti uretir, gizli anahtari kullanicinin PAROLASIYLA sifreleyip (PKCS#8, AES-256)
// depo DISINDAKI bir dosyaya yazar (varsayilan ~/.mergen-keys/). Ekrana YALNIZ acik anahtar basilir. Gelistirme asistani bu betigi
// calistirmaz ve gizli anahtari gormez. Parola komut satirindan ya da ortam degiskeninden alinmaz; gizli girisle iki kez sorulur.
// Kullanim: node scripts/catalog-keygen.js [--backup] [--out <dosya>]
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../services/skills/catalog');
const REPO = path.resolve(__dirname, '..');
const MIN_PASS = 12;

const inside = (root, p) => { const r = path.relative(root, p); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
function defaultOut(backup) { return path.join(os.homedir(), '.mergen-keys', backup ? 'catalog-backup.pem' : 'catalog-primary.pem'); }
// Saf uretim (test edilebilir): parola disaridan verilir; dosya depo icindeyse ya da varsa reddedilir.
function generate({ out, passphrase, role = 'primary' }) {
  const file = path.resolve(out);
  if (inside(REPO, file)) throw new Error('Gizli anahtar depo icine yazilmaz: ' + file);
  if (fs.existsSync(file)) throw new Error('Dosya zaten var, uzerine yazilmaz: ' + file);
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASS) throw new Error('Parola en az ' + MIN_PASS + ' karakter olmali.');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'der' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase } });
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, privateKey, { mode: 0o600, flag: 'wx' });
  return { file, role, keyId: C.keyIdOf(publicKey), publicKey: publicKey.toString('base64') };
}
const ask = p => require('./catalog-verify').askSecret(p);
async function main(argv) {
  const backup = argv.includes('--backup'); const i = argv.indexOf('--out'); const out = i >= 0 ? argv[i + 1] : defaultOut(backup);
  const p1 = await ask('Anahtar parolasi (en az ' + MIN_PASS + ' karakter; ekranda gorunmez): '); const p2 = await ask('Parolayi tekrar girin: ');
  if (p1 !== p2) throw new Error('Parolalar ayni degil.');
  const r = generate({ out, passphrase: p1, role: backup ? 'backup' : 'primary' });
  console.log('\nGizli anahtar yazildi (sifreli): ' + r.file);
  console.log('Bu dosyanin bir kopyasini parolasiyla birlikte parola yoneticinize (Bitwarden/1Password) ekleyin. Depoya KOYMAYIN.\n');
  console.log('Acik anahtar (paylasilabilir) config/marketplace-keys.json "keys" listesine eklenecek kayit:');
  console.log(JSON.stringify({ role: r.role, keyId: r.keyId, publicKey: r.publicKey }, null, 2));
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error('HATA: ' + e.message); process.exit(1); });
module.exports = { generate, defaultOut, MIN_PASS };
