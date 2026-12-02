#!/usr/bin/env node
// Mergen OS - Magaza katalogunu imzalar (kullanicinin bilgisayarinda; secenek A). Once paket dosyalarinin SHA-256 degerlerini kataloga yazar,
// sonra kanonik katalogu sifreli gizli anahtarla imzalar ve `mergen-marketplace.sig` yazar; en son config/marketplace-keys.json ile dogrular.
// Gizli anahtar dosyasi depo disinda kalir; parola gizli girisle sorulur. Gelistirme asistani bu betigi calistirmaz.
// Kullanim: node scripts/catalog-sign.js [katalog klasoru=marketplace] [--key <dosya>]
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const C = require('../services/skills/catalog');
const { defaultOut } = require('./catalog-keygen');

// Paket hash'lerini doldurur (dosya katalog klasoru disina cikamaz). Saf; katalogu dondurur.
function withHashes(dir, catalog) {
  const root = path.resolve(dir);
  for (const p of catalog.packages || []) { const f = path.resolve(root, String(p.path || '')); if (path.relative(root, f).startsWith('..')) throw new Error('Paket yolu katalog disinda: ' + p.path);
    p.sha256 = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); }
  return catalog;
}
function signDir(dir, privateKey, { keys = null } = {}) {
  const cf = path.join(dir, C.CATALOG_FILE); const catalog = withHashes(dir, JSON.parse(fs.readFileSync(cf, 'utf8'))); catalog.updatedAt = new Date().toISOString().slice(0, 10);
  const sig = C.signCatalog(catalog, privateKey);
  fs.writeFileSync(cf, JSON.stringify(catalog, null, 2) + '\n'); fs.writeFileSync(path.join(dir, C.SIG_FILE), JSON.stringify(sig, null, 2) + '\n');
  const trusted = keys || C.trustedKeys(); let verified = null; if (trusted.length) verified = C.verifyCatalog(catalog, sig, trusted);
  return { packages: catalog.packages.length, keyId: sig.keyId, verified };
}
async function main(argv) {
  const dir = argv.find(a => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--key') || 'marketplace'; const i = argv.indexOf('--key'); const keyFile = i >= 0 ? argv[i + 1] : defaultOut(false);
  const pass = await require('./catalog-verify').askSecret('Anahtar parolasi: ');
  const privateKey = crypto.createPrivateKey({ key: fs.readFileSync(keyFile, 'utf8'), format: 'pem', passphrase: pass });
  const r = signDir(dir, privateKey);
  console.log(`Imzalandi: ${r.packages} paket, anahtar ${r.keyId}. ` + (r.verified ? `Dogrulama tamam (${r.verified.role}).` : 'UYARI: config/marketplace-keys.json icinde guvenilen anahtar yok; Mergen bu katalogu kabul etmez.'));
}
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error('HATA: ' + e.message); process.exit(1); });
module.exports = { withHashes, signDir };
