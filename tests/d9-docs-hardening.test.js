// Master direktif Faz 9 — Dokumantasyon ve sertlestirme: zorunlu belgeler var, gizli deger/alan adi/e-posta icermez,
// zorunlu konulari kapsar; runtime ciktilari Git'e girmez.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DOCS = ['FEATURES-AND-OPERATIONS', 'SECURITY-MODEL', 'SKILL-DEVELOPMENT-GUIDE', 'RECOVERY-RUNBOOK', 'PRODUCT-EDITIONS', 'ARCHITECTURE', 'MANUAL-SETUP-CHECKLIST', 'KNOWN-LIMITATIONS', 'CONTEXTUAL-MIND', 'IMPLEMENTATION-STATUS'];
const read = d => fs.readFileSync(path.join(ROOT, 'docs', d + '.md'), 'utf8');

test('zorunlu belgeler mevcut ve bos degil', require('./helpers/edition').needDoc('CLAUDE.md'), () => {
  for (const d of DOCS) assert.ok(read(d).length > 800, d);
  assert.ok(fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8').length > 800);
});

test('belgelerde gizli deger, alan adi veya e-posta yok', require('./helpers/edition').needDoc('CLAUDE.md'), () => {
  const S = require('../services/core/secret-scanner');
  const files = [...DOCS.map(d => path.join(ROOT, 'docs', d + '.md')), path.join(ROOT, 'CLAUDE.md'), ...fs.readdirSync(path.join(ROOT, 'runbooks')).map(f => path.join(ROOT, 'runbooks', f))];
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8');
    assert.equal(S.scanText(t).length, 0, f);
    assert.doesNotMatch(t, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, 'e-posta: ' + f);
    assert.doesNotMatch(t, /\b[a-z0-9-]+\.(com|net|org|io|dev|app|ai|ts\.net)\b/i, 'alan adi: ' + f);
  }
});

test('belgeler zorunlu konulari kapsar', require('./helpers/edition').needDoc('CLAUDE.md'), () => {
  const all = DOCS.map(read).join('\n');
  for (const k of ['Funnel', 'Serve', 'OAuth', 'MERGEN_TEST_MODE', 'kill switch', 'karantina', 'tombstone', 'Release Gate', 'git revert', 'Gemini', 'fail-closed', 'retention', 'export', 'namespace', 'Offline'])
    assert.ok(all.toLowerCase().includes(k.toLowerCase()), k);
  assert.match(read('SKILL-DEVELOPMENT-GUIDE'), /manifest lint → policy check → injection test/);
  assert.match(read('PRODUCT-EDITIONS'), /lisans, ödeme veya abonelik \*\*bağlı değildir\*\*/);
});

test('runtime ciktilari ve gizli dosyalar Git tarafindan yok sayilir', () => {
  let out = '';
  try { out = execFileSync('git', ['check-ignore', '--no-index', 'data/mergen.db', 'data/exports/x.json', 'data/skill-packages/x.json', 'data/reports/tests-latest.json', 'workspace/skill-drafts/x/skill.json', 'workspace/research/x.json', 'backups/manual/x', 'logs/x.log', '.env', 'node_modules/x'], { cwd: ROOT, encoding: 'utf8', windowsHide: true }); } catch (e) { out = String(e.stdout || ''); }
  for (const p of ['data/mergen.db', 'data/exports/x.json', 'data/skill-packages/x.json', 'data/reports/tests-latest.json', 'workspace/skill-drafts/x/skill.json', 'workspace/research/x.json', 'backups/manual/x', 'logs/x.log', '.env', 'node_modules/x']) assert.ok(out.includes(p), 'ignore edilmiyor: ' + p);
});

test('her HUD route modulu dosyasi var ve ROUTE_MODULES ile eslesir', () => {
  const src = fs.readFileSync(path.join(ROOT, 'services', 'hud-server.js'), 'utf8');
  const mods = JSON.parse(src.match(/ROUTE_MODULES = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  for (const m of mods.filter(x => x !== 'trade-safety' || require('./helpers/edition').TRADE)) assert.ok(fs.existsSync(path.join(ROOT, 'services', 'hud', `routes-${m}.js`)), m);
  for (const f of fs.readdirSync(path.join(ROOT, 'services', 'hud')).filter(f => /^routes-.*\.js$/.test(f))) assert.ok(mods.includes(f.slice(7, -3)), 'kayitsiz route modulu: ' + f);
});
