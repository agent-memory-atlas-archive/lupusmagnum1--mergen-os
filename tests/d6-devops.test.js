// Master direktif Faz 6 — Developer & Ops Copilot. Salt-okunur: duzeltme, paket guncelleme, deploy, kabuk YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('repo guardian: semver uyumu ve rapor yapisi; hicbir eylem yapilmaz', () => {
  const RG = require('../services/devops/repo-guardian');
  assert.equal(RG.satisfies('^1.2.0', '1.9.3'), true);
  assert.equal(RG.satisfies('^1.2.0', '2.0.0'), false);
  assert.equal(RG.satisfies('~1.2.0', '1.3.0'), false);
  const r = RG.report();
  assert.equal(r.actionsTaken, 0);
  assert.ok(Array.isArray(r.dependencies.items) && r.dependencies.items.length > 0);
  assert.match(r.dependencies.audit, /calistirilmadi/);
  assert.ok('uncommitted' in r.git && 'branch' in r.git);
  assert.ok(typeof r.secrets.repo === 'number');
});

test('repo guardian ve tani kaynaginda yazici git/npm/docker/wsl komutu yok', () => {
  for (const f of ['repo-guardian.js', 'diagnostics.js', 'release-gate.js', 'runbooks.js']) {
    const s = strip(fs.readFileSync(path.join(__dirname, '..', 'services', 'devops', f), 'utf8'));
    assert.doesNotMatch(s, /'(commit|push|reset|clean|checkout|add|stash|merge|rebase|install|update|audit)'/, f);
    assert.doesNotMatch(s, /(?<!db\.)\bexec\(|spawn\(|execSync\(/, f);
    assert.doesNotMatch(s, /execFileSync\('(docker|wsl|npm|powershell)/, f);
  }
});

test('release gate: engelleyici maddeler not-ready, temiz durum ready', () => {
  const G = require('../services/devops/release-gate');
  const base = { git: { uncommitted: 0 }, secrets: { staged: 0, repo: 0, scanned: 10 }, dependencies: { problems: [] }, dbBackup: { latest: 'x', integrity: 'ok' }, bigTrackedFiles: [], tests: { tests: 5, pass: 5, fail: 0, ageHours: 1 } };
  const ok = G.evaluate({ repo: base, drift: [], restartPending: false });
  assert.equal(ok.verdict, 'ready');
  const bad = G.evaluate({ repo: { ...base, tests: { tests: 5, pass: 4, fail: 1, ageHours: 1 }, secrets: { staged: 1, repo: 0, scanned: 1 } }, drift: [{ id: 'funnel', severity: 'high' }] });
  assert.equal(bad.verdict, 'not-ready');
  assert.deepEqual(bad.blockers.sort(), ['drift', 'secrets-staged', 'tests']);
  assert.ok(bad.nextSteps.length === 3);
  const warnOnly = G.evaluate({ repo: { ...base, git: { uncommitted: 4 }, bigTrackedFiles: [{ file: 'a', sizeMB: 9 }] }, restartPending: true });
  assert.equal(warnOnly.verdict, 'ready');
  const noTests = G.evaluate({ repo: { ...base, tests: { data: 'yok' } } });
  assert.equal(noTests.verdict, 'not-ready');
});

test('runbook kutuphanesi: yerlesik + kullanici runbooklari listelenir, adimlar calistirilmaz, yol gecisi engellenir', () => {
  const ws = process.env.MERGEN_WORKSPACE || path.join(tmp, 'ws'); process.env.MERGEN_WORKSPACE = ws;
  fs.mkdirSync(path.join(ws, 'runbooks'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'runbooks', 'benim.md'), '---\ntitle: Benim runbook\nrisk: internal\nrequiresApproval: false\n---\n1. Birinci\n2. Ikinci\n');
  const RB = require('../services/devops/runbooks');
  const list = RB.list();
  assert.ok(list.some(r => r.name === 'builtin:restart-safely' && r.requiresApproval));
  assert.ok(list.some(r => r.name === 'builtin:tailscale-funnel-off'));
  const mine = list.find(r => r.name === 'user:benim'); assert.ok(mine); assert.equal(mine.steps, 2); assert.equal(mine.requiresApproval, false);
  const g = RB.get('builtin:restart-safely'); assert.equal(g.executed, false); assert.ok(g.steps.length >= 4);
  assert.throws(() => RB.get('builtin:../../package'), /Gecersiz/);
  assert.throws(() => RB.get('evil:x'), /Gecersiz/);
  assert.throws(() => RB.get('builtin:yok-boyle'), /bulunamadi/);
  const p = RB.parse('baslik yok\n1. a'); assert.equal(p.risk, 'unknown'); assert.equal(p.requiresApproval, true);
});

test('runbook metinleri gizli deger/alan adi/e-posta icermez', () => {
  const S = require('../services/core/secret-scanner');
  const dir = path.join(__dirname, '..', 'runbooks');
  for (const f of fs.readdirSync(dir)) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.equal(S.scanText(t).length, 0, f);
    assert.doesNotMatch(t, /[\w.-]+@[\w-]+\.\w+|\.ts\.net/, f);
  }
});

test('tani: salt-okunur, en fazla git --version calistirir', () => {
  const D = require('../services/devops/diagnostics');
  const r = D.report();
  assert.ok(r.commandsExecuted <= 1);
  assert.ok(r.tools.find(t => t.tool === 'node').present);
  for (const t of ['docker', 'wsl', 'ffmpeg']) assert.ok(r.tools.some(x => x.tool === t));
  assert.equal(D.which('kesinlikle-olmayan-arac-xyz'), null);
});

test('HUD route: tum devops uclari GET; durum gosteren uclar yalnizca yerel', () => {
  const routes = [];
  const router = { hud: { services: {}, port: 0, file() {} }, add(method, p, fn, opts) { routes.push({ method, p: String(p), opts: opts || {} }); return this; } };
  require('../services/hud/routes-devops')(router);
  assert.ok(routes.length >= 6);
  assert.ok(routes.every(r => r.method === 'GET'));
  for (const p of ['/api/devops/repo', '/api/devops/release', '/api/devops/diagnostics']) assert.equal(routes.find(r => r.p === p).opts.local, true, p);
  const hs = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.match(hs, /ROUTE_MODULES = \[[^\]]*'devops'/);
});

test('araclar: devops araclari salt-okunur ve kayitli', () => {
  const tools = require('../services/core/tools');
  const list = Array.isArray(tools) ? tools : (tools.TOOLS || tools.tools || tools.list || []);
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'tools.js'), 'utf8');
  for (const n of ['repo_guardian', 'release_readiness', 'runbook_list']) assert.match(src, new RegExp(`name: '${n}', risk: 'read'`));
  if (list.length) for (const n of ['repo_guardian', 'runbook_list']) assert.ok(list.some(t => t.name === n));
});

test('test-report betigi: tap ozetini ayristirir', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'test-report.js'), 'utf8');
  assert.match(s, /tests-latest\.json/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'), /"test:report"/);
});
