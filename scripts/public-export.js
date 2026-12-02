#!/usr/bin/env node
// Mergen OS - acik depo kaynagi uretir (kullanici karari 2026-11-04: eski depo ozel kalir, acik depo taze klasorde tek ilk commit).
// HEAD'in `git archive` kopyasini hedef klasore acar; trade kodunu, ic calisma belgelerini ve kisisel izleri disarida birakir,
// package.json/package-lock.json'dan ccxt'yi ve yalniz onun kullandigi paketleri cikarir, sonra kisisel iz + gizli deger taramasi yapar.
// Tarama temiz degilse cikis kodu 1. Hicbir seyi silmez/tasimaz: kaynak depoya dokunmaz, hedef klasor bos olmalidir. Push yok.
// Kullanim: node scripts/public-export.js <hedef-klasor> [--commit]
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

// Acik depoya girmeyenler: dizin onekleri (/ ile biter) ve tam yollar.
const EXCLUDE = [
  // trade (kullanici karari 2026-10-31: trade ozel depoda kalir)
  'services/trader.js', 'services/trade/', 'services/paper-trade-contract.js', 'services/hud/routes-trade-safety.js',
  'services/creator/paper-trading-analyst.js', 'skills/paper-trading-analyst/', 'tests/paper-trading-analyst.test.js',
  'tests/trade-backtest.test.js', 'tests/trade-demo-report.test.js', 'tests/trade-emergency-disable.test.js', 'tests/trade-risk-plane.test.js',
  'docs/TRADE-BACKTEST.md', 'docs/TRADE-DEMO-REPORT.md', 'docs/TRADE-RISK-PLANE.md', 'docs/TRADING-STATUS.md',
  'docs/PAPER-TRADE-ACTIVATION.md', 'docs/PAPER-TRADE-APPROVAL-CONTRACT.md',
  // gelistirme asistaninin ve kullanicinin ic calisma notlari (kisisel karar gunlugu, yapilacaklar, oturum devirleri)
  'CLAUDE.md', 'PROJECT.md', '.claude/', '.mergen-patch-preview/', 'data/', 'vault/',
  'docs/SESSION-HANDOFF.md', 'docs/YASIN-ACTIONS.md', 'docs/CONTINUE-HANDOFF.md', 'docs/CURRENT-STATUS-2026-10-15.md',
  'docs/DEVAM-NOTU.md', 'docs/DEVAM-COMPOSIO-GENISLETME.md', 'docs/CANLI-DENEME-2026-10-31.md', 'docs/KONUSULUP-EKLENMEYENLER.md',
  'docs/HESAPLAR-VE-OAUTH-YAPILACAKLAR.md', 'docs/TEMIZLIK-ADAYLARI.md', 'docs/LAUNCH-PLAN.md', 'docs/LISANS-SADE.md',
  'docs/PHASE-REPORTS/', 'docs/arsiv/', 'docs/IMPLEMENTATION-STATUS.md',
  // bu betik kisisel arama desenleri icerir; ozel depoda kalir
  'scripts/public-export.js',
];
// Testlerde ve taslaklarda ornek kullanici adi olarak gecen gercek ad notr bir adla degisir.
const RENAME = [[/\bYasin'in\b/g, "kullanıcının"], [/\bYasin\b/g, 'Deniz']];
// ajan devir/gorev/is plani/kontrol notlari ic calisma belgesidir (ad oruntusu)
const INTERNAL_RX = /^(docs\/)?(GOREV-|AJAN-DEVIR-|IS-PLANI-|KONTROL-)/;
const excluded = f => INTERNAL_RX.test(f) || EXCLUDE.some(e => (e.endsWith('/') ? f.startsWith(e) : f === e));

// Kisisel iz desenleri. Telif sahibi adi yalniz lisans dosyalarinda gecebilir.
const NAME_OK = new Set(['CLA.md', 'COMMERCIAL-LICENSE.md', 'NOTICE', 'tests/license.test.js']);
const PERSONAL = [
  { id: 'kullanici_yolu', re: new RegExp('Users[\\\\/]+' + require('os').userInfo().username.replace(/[^\w.-]/g, '') + '\\b', 'i') },   // ornek yollar (Users\\me, Users\\...) serbest
  { id: 'e_posta_adi', re: /yasinucgun/i },
  { id: 'tailnet_adi', re: /\btail[0-9a-f]{4,}\.ts\.net\b(?<!tail0000\.ts\.net)(?<!tail1234\.ts\.net)/i },
  { id: 'ad_soyad', re: /\bYasin\b|U[cç][gğ][uü]n/, nameRule: true },
];

function sh(cmd, args, cwd) { return execFileSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 256 << 20, windowsHide: true }); }

function walk(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, base, out); else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

// ccxt'yi ve yalniz ondan ulasilan paketleri lockfile'dan cikarir (yeniden uretmez; kalan girdiler birebir ayni).
function pruneLock(lock, dropDeps) {
  const pk = lock.packages; const root = pk['']; for (const d of dropDeps) for (const k of ['dependencies', 'optionalDependencies', 'devDependencies']) if (root[k]) delete root[k][d];
  const resolve = (from, name) => { let dir = from; for (;;) { const k = (dir ? dir + '/' : '') + 'node_modules/' + name; if (pk[k]) return k; if (!dir) return null; const i = dir.lastIndexOf('/node_modules/'); dir = i < 0 ? '' : dir.slice(0, i); } };
  const keep = new Set(['']); const stack = [''];
  while (stack.length) { const k = stack.pop(); const e = pk[k] || {}; for (const t of ['dependencies', 'optionalDependencies', 'peerDependencies']) for (const n of Object.keys(e[t] || {})) { const r = resolve(k, n); if (r && !keep.has(r)) { keep.add(r); stack.push(r); } } }
  const removed = Object.keys(pk).filter(k => !keep.has(k)); for (const k of removed) delete pk[k]; return removed;
}

function scan(dir) {
  const S = require('../services/core/secret-scanner'); const findings = [];
  for (const f of walk(dir)) {
    const abs = path.join(dir, f); let text; try { if (fs.statSync(abs).size > 4e6) continue; text = fs.readFileSync(abs, 'utf8'); } catch (e) { continue; }
    if (/\u0000/.test(text.slice(0, 4096))) continue;
    for (const p of PERSONAL) { if (p.nameRule && NAME_OK.has(f)) continue; const lines = text.split('\n'); lines.forEach((l, i) => { if (p.re.test(l)) findings.push({ kind: p.id, file: f, line: i + 1 }); }); }
    for (const s of S.scanFile(abs, f)) findings.push({ kind: 'gizli_deger:' + (s.rule || s.id || '?'), file: f, line: s.line, warn: f.startsWith('tests/') });   // testlerde sahte degerler: uyari, elle bakilir
    if (/trade|ccxt/i.test(f)) findings.push({ kind: 'trade_dosyasi', file: f, line: 0 });
  }
  return findings;
}

function main() {
  const target = path.resolve(process.argv[2] || ''); const commit = process.argv.includes('--commit');
  if (!process.argv[2]) { console.error('Kullanim: node scripts/public-export.js <hedef-klasor> [--commit]'); process.exit(2); }
  if (target.startsWith(path.resolve(ROOT) + path.sep)) { console.error('Hedef klasor kaynak deponun icinde olamaz.'); process.exit(2); }
  if (fs.existsSync(target) && fs.readdirSync(target).length) { console.error('Hedef klasor bos degil: ' + target); process.exit(2); }
  fs.mkdirSync(target, { recursive: true });
  const files = sh('git', ['ls-files', '-z'], ROOT).split('\0').filter(Boolean);
  const head = sh('git', ['rev-parse', '--short', 'HEAD'], ROOT).trim();
  const take = files.filter(f => !excluded(f));
  // HEAD'in arsivi gecici tar dosyasina, oradan hedefe; disarida kalanlar acildiktan sonra hedeften kaldirilir (kaynak depoya dokunulmaz)
  const tar = path.join(target, '.export.tar'); execFileSync('git', ['archive', '--format=tar', '-o', tar, 'HEAD'], { cwd: ROOT, windowsHide: true });
  execFileSync('tar', ['-xf', '.export.tar'], { cwd: target, windowsHide: true }); fs.unlinkSync(tar);   // goreli yol: Windows tar'i "C:" onekini uzak makine sanmasin
  for (const f of files.filter(excluded)) fs.rmSync(path.join(target, f), { force: true });
  const prune = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) { const p = path.join(d, e.name); prune(p); if (!fs.readdirSync(p).length) fs.rmdirSync(p); } }; prune(target);
  const copied = walk(target).length;

  for (const f of walk(target)) { if (NAME_OK.has(f) || !/\.(js|md|html|json|py|txt)$/.test(f)) continue; const abs = path.join(target, f); const t = fs.readFileSync(abs, 'utf8'); let u = t; for (const [re, to] of RENAME) u = u.replace(re, to); if (u !== t) fs.writeFileSync(abs, u); }

  const DROP = ['ccxt'];
  // Kodun dogrudan require ettigi ama yalniz cikarilan paket uzerinden gelen paketler (ornek fflate) acik bagimlilik olur; yeni indirme yok.
  const lock0 = JSON.parse(fs.readFileSync(path.join(target, 'package-lock.json'), 'utf8')); const promoted = [];
  { const pkg0 = JSON.parse(fs.readFileSync(path.join(target, 'package.json'), 'utf8')); const deps = pkg0.dependencies || {}; const used = new Set();
    for (const f of walk(target)) { if (!/\.js$/.test(f)) continue; for (const m of fs.readFileSync(path.join(target, f), 'utf8').matchAll(/require\(['"]((?:@[\w.-]+\/)?[\w.-]+)/g)) used.add(m[1]); }
    for (const n of used) { const e = lock0.packages['node_modules/' + n]; if (e && !deps[n] && !DROP.includes(n)) { deps[n] = '^' + e.version; lock0.packages[''].dependencies = { ...(lock0.packages[''].dependencies || {}), [n]: '^' + e.version }; promoted.push(n); } }
    pkg0.dependencies = deps; fs.writeFileSync(path.join(target, 'package.json'), JSON.stringify(pkg0, null, 2) + '\n'); fs.writeFileSync(path.join(target, 'package-lock.json'), JSON.stringify(lock0, null, 2) + '\n'); }
  const pj = path.join(target, 'package.json'); const pkg = JSON.parse(fs.readFileSync(pj, 'utf8')); for (const d of DROP) delete (pkg.dependencies || {})[d]; fs.writeFileSync(pj, JSON.stringify(pkg, null, 2) + '\n');
  const lj = path.join(target, 'package-lock.json'); const lock = JSON.parse(fs.readFileSync(lj, 'utf8')); const removedPkgs = pruneLock(lock, DROP); fs.writeFileSync(lj, JSON.stringify(lock, null, 2) + '\n');
  const ej = path.join(target, '.env.example'); if (fs.existsSync(ej)) { const t = fs.readFileSync(ej, 'utf8').split('\n'); const i = t.findIndex(l => /CCXT/.test(l)); if (i >= 0) { let j = i + 1; while (j < t.length && t[j].trim() && !t[j].startsWith('#')) j++; t.splice(i, j - i); } fs.writeFileSync(ej, t.join('\n')); }

  const findings = scan(target);
  const report = { source: head, target, copied, excluded: files.length - take.length, promoted, lockRemoved: removedPkgs, findings };
  fs.writeFileSync(path.join(path.dirname(target), path.basename(target) + '-export-report.json'), JSON.stringify(report, null, 2));
  const errors = findings.filter(f => !f.warn);
  console.log(JSON.stringify({ source: head, copied, excluded: report.excluded, promoted, lockRemoved: removedPkgs, errors: errors.length, warnings: findings.length - errors.length }, null, 2));
  for (const f of findings.slice(0, 60)) console.log(`  ${f.warn ? 'uyari' : 'HATA '} ${f.kind}  ${f.file}:${f.line}`);
  if (errors.length) process.exit(1);
  if (commit) {
    sh('git', ['init', '-q', '-b', 'main'], target); sh('git', ['add', '-A'], target);
    sh('git', ['-c', 'user.name=Mergen OS', '-c', 'user.email=agent@mergen.os', 'commit', '-q', '-m', 'Mergen OS: ilk acik surum'], target);
    console.log('commit: ' + sh('git', ['log', '--oneline', '-1'], target).trim());
  }
}

if (require.main === module) main();
module.exports = { EXCLUDE, excluded, pruneLock, PERSONAL };
