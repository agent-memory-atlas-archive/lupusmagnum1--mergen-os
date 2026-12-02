// Mergen OS - Secret taramasi (CLI). Kullanim: node scripts/secret-scan.js [--staged | --repo]
// Bulgu varsa cikis kodu 1. Degerler asla yazdirilmaz (yalnizca kural, dosya:satir, maskeli onizleme).
const path = require('path');
const S = require('../services/core/secret-scanner');
const ROOT = path.resolve(__dirname, '..');
const mode = process.argv.includes('--repo') ? 'repo' : 'staged';
const r = mode === 'repo' ? S.scanRepo(ROOT) : S.scanStaged(ROOT);
for (const f of r.findings) console.log(`${f.rule}\t${f.file}:${f.line}\t${f.preview}`);
console.log(`${mode}: ${r.findings.length} bulgu${r.scanned != null ? ` (${r.scanned} dosya)` : ''}`);
process.exitCode = r.findings.length ? 1 : 0;
