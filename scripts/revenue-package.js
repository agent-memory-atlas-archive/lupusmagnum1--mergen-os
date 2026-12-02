// Mergen OS - Revenue Engine v1: urun paketi komutu (yerel; ag, DB, LLM yok).
// Kullanim:  node scripts/revenue-package.js <productId> <version>            -> bellekte derler, ozet yazar, DOSYA YAZMAZ
//            node scripts/revenue-package.js <productId> <version> --write    -> workspace/revenue-delivery altina yazar (ezmez)
// Kalite kapisi gecmezse yazmaz ve 1 ile cikar. Canli Mergen'e, DB'ye veya onay kuyruguna dokunmaz.
'use strict';
const P = require('../services/revenue/package');
const [productId, version, flag] = process.argv.slice(2);
if (!productId || !version || (flag && flag !== '--write')) { console.log('Kullanim: node scripts/revenue-package.js <productId> <version> [--write]'); process.exit(1); }
try {
  const src = P.loadSource(productId, version); const built = P.assemble(src);
  console.log(`${built.manifest.title} ${built.manifest.version} | dosya: ${built.manifest.files.length} | paket hash: ${built.manifest.packageHash.slice(0, 16)} | kalite kapisi: ${built.gate.pass ? 'GECTI' : 'KALDI'} (${built.gate.checks.filter(c => c.pass).length}/${built.gate.checks.length})`);
  for (const c of built.gate.checks.filter(c => !c.pass)) console.log('  KALDI:', c.id, c.detail);
  for (const p of built.manifest.sellerPlaceholders) console.log('  Satici dolduracak:', p);
  if (!built.gate.pass) process.exit(1);
  if (flag !== '--write') { console.log('Dosya yazilmadi (yazmak icin --write).'); process.exit(0); }
  const w = P.write(src);
  console.log(w.written ? `Yazildi: ${w.dir} | surum ${w.version} | ZIP ${w.manifest.bundle.file} (${w.manifest.bundle.bytes} B, sha256 ${w.manifest.bundle.sha256.slice(0, 16)})` : `Ayni paket zaten var, yazilmadi: ${w.dir}`);
} catch (e) { console.log('DURDU:', e.code || e.message); process.exit(1); }
