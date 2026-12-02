// Kendini gelistirme (self-dev/2), acilis korumasi (self-boot/1) ve yedek provasi (backup-rehearsal/1).
// Gercek git birlestirmesi, LLM cagrisi veya canli veritabani YOK: sahte calistirici, gecici klasor.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SelfDev = require('../services/self-dev');
const R = require('../services/core/backup-rehearsal');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('korunan cekirdek: guvenlik, onay, politika, kimlik ve kendini gelistirme dosyalari degistirilemez; diger servisler ve testler izinli', async () => {
  for (const f of ['services/core/guard.js', 'services/core/agent.js', 'services/core/tools.js', 'services/core/standing-approvals.js', 'services/core/safety.js', 'services/core/session.js', 'services/core/db.js', 'services/core/capabilities.js', 'services/self-dev.js', 'services/self-dev-boot.js', 'services/pcuse.js',
    'services/hud-server.js', 'services/hud/routes-pcuse.js', 'services/integrations.js', 'services/trader.js', 'services/crew.js', 'services/voice/policy.js', 'services/video/render-ticket.js', 'services/skills/release-gate.js', 'services/skills/factory/tool.js', 'services/devbridge/mergen-code.js', 'tests/helpers/env.js', 'apps/hud/approvals.html', 'apps/hud/login.html'])
    { assert.equal(SelfDev.isProtected(f), true, f); assert.equal(SelfDev.isAllowed(f), false, f); }
  for (const f of ['services/trend.js', 'services/operator/review.js', 'services/revenue/charts.js', 'apps/hud/review.html', 'apps/hud/assets/hud-vnext.js', 'playbooks/sabah.md', 'sidecars/wake_sidecar.py', 'tests/yeni-ozellik.test.js', 'skills/ornek/index.js']) assert.equal(SelfDev.isAllowed(f), true, f);
  for (const f of ['app.js', '.env', 'package.json', 'scripts/db-backup.js', 'data/mergen.db', '../x.js', 'services/../app.js', 'studio/studio.py', 'CLAUDE.md', 'config/x.json']) assert.equal(SelfDev.isAllowed(f), false, f);
  const sd = new SelfDev({ llm: { chat: async () => { throw new Error('LLM cagrilmamali'); } }, eventBus: { emit() {} } });
  await assert.rejects(() => sd.propose({ goal: 'onay kuyrugunu gevset', files: ['services/core/agent.js', 'services/trend.js'] }), /SELF_PROTECTED: services\/core\/agent\.js/, 'korunan dosya istenirse hic baslamaz');
  await assert.rejects(() => sd.propose({ goal: 'x', files: ['app.js'] }), /Degistirilecek dosya/);
  await assert.rejects(() => sd.propose({ goal: 'x', files: ['services/yok-boyle-dosya.js'] }), /SELF_FILE_NOT_FOUND: var olmayan dosya: services\/yok-boyle-dosya\.js/, 'var olmayan dosya adlari reddedilir');
});

test('birlestirme kapilari: sinanmamis ya da sinandiktan sonra degismis dal birlestirilmez; yedek ve etiket birlestirmeden once; self_merge kalici izinle calismaz', async () => {
  const s = src('services/self-dev.js'); const m = s.slice(s.indexOf('  async merge({ branch }) {'), s.indexOf('SelfDev.ALLOWED = ALLOWED'));
  const order = ['SELF_NOT_TESTED', 'SELF_CHANGED_AFTER_TEST', "['diff', '--name-only', 'HEAD...' + branch]", 'SELF_BACKUP_FAILED: veritabani yedegi alinamadi', "['tag', preTag, 'HEAD']", "['merge', '--no-ff'", 'recordMerge({ branch, mergeCommit, preTag })', 'process.exit(75)'];
  let at = -1; for (const k of order) { const i = m.indexOf(k); assert.ok(i > at, 'sira: ' + k); at = i; }
  assert.ok(m.includes("if (!changed.length || bad.length) throw new Error('SELF_PROTECTED"), 'degisen dosyalar birlestirmeden once yeniden denetlenir');
  const p = s.slice(s.indexOf('  async propose('), s.indexOf('  async merge({ branch }) {')); assert.ok(p.includes("['--test', '--test-timeout=120000', 'tests/**/*.test.js'], WT, TEST_MS"), 'tam test paketi calisma agacinda'); assert.ok(p.includes("['-c', 'core.autocrlf=false', 'worktree', 'add', '-b', branch, WT, 'HEAD']"), 'satir sonu donusumu kapali'); assert.ok(p.includes('const ok = syntaxOk && tests.ran && tests.fail === 0 && tests.total > 0;'));
  const sd = new SelfDev({ llm: {}, eventBus: { emit() {} } }); await assert.rejects(() => sd.merge({ branch: 'main' }), /Gecersiz branch/); await assert.rejects(() => sd.merge({ branch: 'mergen/self-209901010000' }), /SELF_NOT_TESTED/);
  const SA = require('../services/core/standing-approvals'); const c = SA.classify('self_merge'); assert.equal(c.grantable, false, 'her birlestirme ayri insan onayi ister'); assert.equal(require('../services/core/tools').byName.self_merge.risk, 'write');
});

test('acilis korumasi: ilk acilis sayilir; saglikli isaretlenmeden ikinci acilis onceki surume doner; saglikli acilis kaydi kapatir', () => {
  const B = require('../services/self-dev-boot'); const keep = fs.existsSync(B.FILE) ? fs.readFileSync(B.FILE) : null; const calls = []; const exits = [];
  const exec = (cmd, args) => { calls.push(cmd + ' ' + args.join(' ')); return Buffer.from(''); };
  try {
    try { fs.unlinkSync(B.FILE); } catch (e) {}
    assert.deepEqual(B.bootCheck({ exec, exit: c => exits.push(c) }), { action: 'none' }, 'bekleyen yoksa hicbir sey yapmaz');
    B.recordMerge({ branch: 'mergen/self-202610110000', mergeCommit: 'abc1234def', preTag: 'mergen/pre-x' }); assert.equal(B.read().state, 'merged');
    assert.equal(B.bootCheck({ exec, exit: c => exits.push(c) }).action, 'first_boot'); assert.equal(B.read().state, 'booting'); assert.equal(calls.length, 0, 'ilk acilista geri alma yok');
    assert.equal(B.markHealthy(), true); assert.equal(B.read(), null, 'saglikli acilis kaydi kapatir'); assert.equal(B.markHealthy(), false);
    B.recordMerge({ branch: 'mergen/self-202610110001', mergeCommit: 'abc1234def', preTag: 'mergen/pre-y' }); B.bootCheck({ exec, exit: c => exits.push(c) });
    assert.equal(B.bootCheck({ exec, exit: c => exits.push(c) }).action, 'rolled_back'); assert.deepEqual(calls, ['git revert -m 1 --no-edit abc1234def']); assert.deepEqual(exits, [75], 'onceki kodla yeniden baslatilir'); assert.equal(B.read().state, 'rolled_back');
    assert.deepEqual(B.bootCheck({ exec, exit: c => exits.push(c) }), { action: 'none' }, 'geri alinan kayit yeniden islenmez'); assert.equal(calls.length, 1);
    B.recordMerge({ branch: 'mergen/self-202610110002', mergeCommit: 'not-a-hash; rm -rf', preTag: 't' }); B.bootCheck({ exec, exit() {} }); assert.equal(B.bootCheck({ exec, exit() {} }).action, 'rollback_failed'); assert.equal(calls.length, 1, 'gecersiz kimlikle git calistirilmaz');
  } finally { try { fs.unlinkSync(B.FILE); } catch (e) {} if (keep) fs.writeFileSync(B.FILE, keep); }
  const b = src('services/self-dev-boot.js'); assert.doesNotMatch(b.replace(/^\s*\/\/.*$/gm, ''), /require\('\.\/|require\('\.\.\//, 'baska Mergen modulu yuklemez (cokmus koda bagli olamaz)');
  const app = src('app.js'); assert.ok(app.indexOf("require('./services/self-dev-boot').bootCheck()") < app.indexOf("const fs = require('fs');"), 'acilis korumasi her seyden once'); assert.ok(app.includes("if (hud.listening) require('./services/self-dev-boot').markHealthy();"));
});

test('yedek provasi: en yeni yedek gecici yere acilir, butunluk ve ozet denetlenir, gecici kopya kaldirilir; canli veritabanina dokunulmaz', () => {
  const { DatabaseSync } = require('node:sqlite'); const crypto = require('crypto'); const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-rh-')); const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-rht-'));
  const mk = (name, { badHash = false, corrupt = false } = {}) => { const dir = path.join(root, name); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, 'mergen.snapshot.db');
    if (corrupt) fs.writeFileSync(f, 'bu bir veritabani degil'); else { const db = new DatabaseSync(f); db.exec("CREATE TABLE messages (id INTEGER PRIMARY KEY, t TEXT); INSERT INTO messages(t) VALUES ('a'),('b'); CREATE TABLE approvals (id INTEGER PRIMARY KEY);"); db.close(); }
    const h = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase(); fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ snapshot: { file: 'mergen.snapshot.db', sha256: badHash ? 'A'.repeat(64) : h } })); return dir; };
  assert.deepEqual(R.run({ dirs: [path.join(root, 'yok')], tmpRoot }).problems, ['BACKUP_NOT_FOUND']);
  mk('2026-10-01-ok'); const ok = R.run({ dirs: [root], tmpRoot }); assert.equal(ok.ok, true); assert.equal(ok.integrity, 'ok'); assert.equal(ok.hashMatch, true); assert.deepEqual(ok.rows, { messages: 2, approvals: 0 }); assert.equal(ok.tables, 2); assert.equal(ok.backup, '2026-10-01-ok');
  assert.deepEqual(fs.readdirSync(tmpRoot), [], 'gecici kopya kaldirildi');
  const later = Date.now() + 5000; fs.utimesSync(path.join(mk('2026-10-02-badhash', { badHash: true }), 'mergen.snapshot.db'), later / 1000, later / 1000); const bh = R.run({ dirs: [root], tmpRoot }); assert.equal(bh.backup, '2026-10-02-badhash', 'en yeni yedek sinanir'); assert.equal(bh.ok, false); assert.deepEqual(bh.problems, ['HASH_MISMATCH']);
  const l2 = Date.now() + 10000; fs.utimesSync(path.join(mk('2026-10-03-corrupt', { corrupt: true }), 'mergen.snapshot.db'), l2 / 1000, l2 / 1000); const cr = R.run({ dirs: [root], tmpRoot }); assert.equal(cr.ok, false); assert.ok(cr.problems.some(p => /OPEN_FAILED|INTEGRITY_FAILED/.test(p)), cr.problems.join());
  let saved = null; R.useStore({ get: () => saved, put: v => { saved = v; } }); try { assert.equal(R.due(), true); const r = R.rehearse({ dirs: [root], tmpRoot }); assert.equal(saved.at, r.at); assert.equal(R.due(Date.parse(r.at) + 1000), false); assert.equal(R.due(Date.parse(r.at) + 8 * 24 * 3600 * 1000), true); } finally { R.useStore(null); }
  const js = src('services/core/backup-rehearsal.js').replace(/^\s*\/\/.*$/gm, ''); assert.ok(js.includes('readOnly: true')); assert.doesNotMatch(js, /DATA_DIR|data['"], 'mergen\.db|fetch\(|DROP |DELETE FROM/i, 'canli veritabani ve ag yok');
  const t = require('../services/core/tools').byName.backup_restore_test; assert.ok(t); assert.equal(t.risk, 'internal');
});

test('X4 Sifirdan Urune Otonom Atolye (launchSprint) ve X6 Otonom Gece Vardiyasi (nightlyDigest): korunan cekirdek disi adaylar ve tam lansman paketi', () => {
  const OB = require('../services/creator/offer-builder');
  const sprint = OB.launchSprint({
    niche: 'AI Ajan Otomasyonu',
    audience: 'Bagimsiz gelistiriciler',
    problem: 'Cok adimli is akislarini tek tikla kurma',
    title: 'Mergen Otomasyon Kitabi',
  });
  assert.equal(sprint.version, 'creator-sprint/1');
  assert.equal(sprint.status, 'draft');
  assert.ok(sprint.sprintId >= 1);
  assert.ok(sprint.offer && sprint.offer.title);
  assert.equal(sprint.promoStoryboard.scenes.length, 5);
  assert.ok(sprint.socialDraft.x && sprint.socialDraft.linkedin);

  const digest = SelfDev.nightlyDigest({
    customMarks: {
      companion_notch: { result: 'fail', note: 'Centik acilista gecikti' },
      voice_wake: { result: 'pass', note: 'Calisiyor' },
    },
    customFailures: [
      { tool: 'feed_read', n: 3, lastErr: 'RSS zaman asimi sk-' + 'A'.repeat(48) },
      { tool: 'kill_switch', n: 2, lastErr: 'korunan arac' },
    ],
  });
  assert.equal(digest.version, 'nightly-selfdev/1');
  assert.equal(digest.totalCandidates, 2);
  assert.ok(digest.candidates.every(c => c.files.every(f => SelfDev.isAllowed(f) && !SelfDev.isProtected(f))));
  assert.ok(!JSON.stringify(digest).includes('sk-AAAA'), 'hata metnindeki gizli deger maskelenir');
});
