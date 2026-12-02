#!/usr/bin/env node
// Mergen OS - Magaza katalogunu DOGRULAR (gizli anahtar gerekmez; GitHub is akisi da bunu calistirir). Imza config/marketplace-keys.json
// anahtarlariyla, her paket dosyasi katalogdaki SHA-256 ile, SKILL.md adi katalog kimligiyle karsilastirilir. Bir hata varsa cikis kodu 1.
// Kullanim: node scripts/catalog-verify.js [katalog klasoru=marketplace]
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const C = require('../services/skills/catalog');

function verifyDir(dir, { keys = null } = {}) {
  const root = path.resolve(dir); const catalog = JSON.parse(fs.readFileSync(path.join(root, C.CATALOG_FILE), 'utf8'));
  const sig = JSON.parse(fs.readFileSync(path.join(root, C.SIG_FILE), 'utf8')); const v = C.verifyCatalog(catalog, sig, keys || C.trustedKeys());
  const problems = [];
  for (const p of catalog.packages) { const f = path.resolve(root, p.path); if (path.relative(root, f).startsWith('..') || !fs.existsSync(f)) { problems.push(p.id + ': dosya yok'); continue; }
    const buf = fs.readFileSync(f); if (crypto.createHash('sha256').update(buf).digest('hex') !== p.sha256) problems.push(p.id + ': SHA-256 tutmuyor');
    try { if (require('../services/skills/store').parseSkillMd(buf.toString('utf8')).name !== p.id) problems.push(p.id + ': SKILL.md adi katalog kimligiyle ayni degil'); } catch (e) { problems.push(p.id + ': ' + e.message); } }
  return { ok: problems.length === 0, keyId: v.keyId, role: v.role, packages: catalog.packages.length, problems };
}
function askSecret(prompt) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin; if (!stdin.isTTY) return reject(new Error('Parola icin etkilesimli bir terminal gerekir.'));
    process.stdout.write(prompt); stdin.setRawMode(true); stdin.resume(); let buf = '';
    const on = ch => { for (const c of ch.toString('utf8')) { if (c === '\r' || c === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', on); process.stdout.write('\n'); return resolve(buf); }
      if (c === '\u0003') { stdin.setRawMode(false); process.stdout.write('\n'); process.exit(130); } if (c === '\u007f' || c === '\b') buf = buf.slice(0, -1); else buf += c; } };
    stdin.on('data', on);
  });
}
if (require.main === module) { try { const r = verifyDir(process.argv[2] || 'marketplace'); console.log(JSON.stringify(r, null, 2)); process.exit(r.ok ? 0 : 1); } catch (e) { console.error('HATA: ' + e.message); process.exit(1); } }
module.exports = { verifyDir, askSecret };
