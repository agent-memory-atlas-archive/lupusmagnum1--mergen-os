// F6: Kontrollu PC Use. Gecici proje koku; onay kuyrugu sahte; tarayici testi yalnizca 127.0.0.1 test sunucusuna.
const { tmp } = require('./helpers/env');
const path = require('path');
const fs = require('fs');
const ROOT = path.join(tmp, 'proje'); fs.mkdirSync(path.join(ROOT, 'services'), { recursive: true }); fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'package.json'), '{"name":"x"}\n'); fs.writeFileSync(path.join(ROOT, 'services', 'a.js'), 'const a = 1;\nmodule.exports = a;\n');
fs.writeFileSync(path.join(ROOT, '.env'), 'GIZLI=1'); fs.writeFileSync(path.join(ROOT, 'data', 'x.txt'), 'veri'); fs.writeFileSync(path.join(ROOT, 'run.ps1'), 'echo');
process.env.MERGEN_PCUSE_ROOT = ROOT;
const test = require('node:test');
const assert = require('node:assert/strict');

const PcUse = require('../services/pcuse');
const guard = require('../services/core/guard');
const { isBrowserUrlAllowed, isBrowserResourceAllowed } = require('../services/core/browser-policy');
// Senkron olay yolu (guard:changed dinleyicisi icin)
const bus = () => { const h = {}; return { logs: [], on(e, f) { (h[e] = h[e] || []).push(f); }, emit(e, d) { this.logs.push(e); (h[e] || []).forEach(f => f(d)); } }; };
function make() { const approvals = []; const b = bus(); guard.attach(b); const p = new PcUse({ eventBus: b, agent: { requestApproval: (tool, args) => { approvals.push({ tool, args }); return { id: approvals.length }; } }, services: {} }); return { p, approvals }; }
function openSession(p, purpose) { return p.activeSession() || p.startSession(purpose); }

test('yol izin listesi: proje disi, gizli ve veri klasorleri reddedilir', () => {
  const R = PcUse.resolveSafe;
  assert.equal(R('services/a.js').rel, 'services/a.js');
  for (const bad of ['../x', '/etc/passwd', 'C:\\Windows\\win.ini', '.env', 'data/x.txt', '.git/config', 'node_modules/a/b.js', 'k.pem', 'backups/a']) assert.throws(() => R(bad), undefined, bad);
});

test('PC Use Mergen ile etkin; acilis oturumu otomatik, izinler yine ayri', () => {
  const { p } = make();
  assert.equal(p.enabled(), true);
  p.setEnabled(false); assert.throws(() => p.readFile('package.json'), /kapali/);
  p.setEnabled(true);
  assert.ok(p.activeSession(), 'etkin PC Use oturumu Mergen ile birlikte baslar');
  const s = openSession(p, 'test'); assert.throws(() => p.startSession('x'), /Zaten acik/);
  assert.equal(p.readFile('package.json').content, '{"name":"x"}\n');
  assert.throws(() => p.readFile('.env'), /yasak/);
  assert.ok(p.status().log.some(l => l.action === 'read')); p.endSession(s.id);
});

test('Mergen acilisi onceki acik PC Use oturumunu kapatip bekleyen planlari gecersiz kilir', () => {
  const { p } = make(); p.setEnabled(true); const s = openSession(p, 'onceki surec');
  const plan = p.proposeEdit('package.json', '{"name":"stale"}', 'recovery');
  assert.equal(p.recoverActiveSessions(), 1);
  assert.equal(p.session(s.id).status, 'ended');
  assert.equal(p.getPlan(plan.planId).status, 'expired');
  p.endSession(s.id);
});

test('tarayici bulut icerigi izni acik onayla verilir ve PC Use kapaliyken de geri alinabilir', () => {
  const { p } = make();
  assert.equal(p.browserCloudSharingAllowed(), false);
  p.setBrowserCloudSharing(true);
  assert.equal(p.browserCloudSharingAllowed(), true);
  p.setEnabled(false);
  p.setBrowserCloudSharing(false);
  assert.equal(p.browserCloudSharingAllowed(), false);
});

test('masaustu izinleri ayri ve iptal edilebilir; kontrol acik PC Use oturumu gerektirir', () => {
  const { p } = make();
  p.setEnabled(false);
  assert.deepEqual(p.permissions(), { screenRead: false, desktopControl: false });
  assert.throws(() => p.assertScreenRead(), /PC Use kapali/);
  p.setEnabled(true);
  assert.throws(() => p.assertScreenRead(), /ekrani izni verilmedi/);
  assert.throws(() => p.setPermissions({ cloudVision: true }), /yalnizca screenRead ve desktopControl/i);
  p.setPermissions({ screenRead: true });
  assert.doesNotThrow(() => p.assertScreenRead());
  p.setPermissions({ desktopControl: true });
  assert.doesNotThrow(() => p.assertDesktopControl());
  let s = p.activeSession();
  p.endSession(s.id);
  assert.throws(() => p.assertDesktopControl(), /Acik PC Use oturumu yok/);
  s = openSession(p, 'masaustu kontrol testi');
  assert.doesNotThrow(() => p.assertDesktopControl());
  p.setPermissions({ desktopControl: false });
  assert.throws(() => p.assertDesktopControl(), /kontrol izni verilmedi/);
  p.setPermissions({ screenRead: false });
  assert.throws(() => p.assertScreenRead(), /ekrani izni verilmedi/);
  p.endSession(s.id);
  assert.equal(p.status().cloudVision.persistence, 'per_action_approval');
});

test('secilen klasor kapsaminda okuma/yazma ayri; revocation plani gecersiz kilip symlink kacisini reddeder', () => {
  const originalAppData = process.env.APPDATA;
  process.env.APPDATA = path.join(tmp, 'fake-appdata', 'Roaming');
  const folder = path.join(tmp, 'userdocs'), outside = path.join(tmp, 'outside');
  fs.mkdirSync(folder, { recursive: true }); fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(folder, 'note.txt'), 'okuma');
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
  const { p } = make(); p.setEnabled(true); const s = openSession(p, 'secilen klasor');
  try {
    assert.throws(() => p.grantFolder(ROOT, true), /Proje kokunu/);
    p.grantFolder(folder, false);
    assert.equal(p.readFile(path.join(folder, 'note.txt')).content, 'okuma');
    assert.throws(() => p.readFile(path.join(folder, '.env')), /yasak/);
    const link = path.join(folder, 'escape');
    try {
      fs.symlinkSync(outside, link, 'junction');
      assert.throws(() => p.readFile(path.join(link, 'secret.txt')), /Sembolik baglanti/);
    } catch (e) {
      if (!/Sembolik baglanti/.test(e.message)) assert.ok(/EPERM|EACCES|UNKNOWN/.test(e.code || e.message), e.message);
    }
    assert.throws(() => p.proposeEdit(path.join(folder, 'note.txt'), 'duzenlendi'), /secilmemis veya bu islem icin izinli degil/);
    p.grantFolder(folder, true);
    const plan = p.proposeEdit(path.join(folder, 'note.txt'), 'duzenlendi', 'test');
    assert.equal(p.getPlan(plan.planId).target, path.join(folder, 'note.txt'));
    p.revokeFolder(folder);
    assert.equal(p.getPlan(plan.planId).status, 'expired');
    assert.throws(() => p.applyEdit(plan.planId), /uygulanamaz/);
  } finally { p.endSession(s.id); if (originalAppData === undefined) delete process.env.APPDATA; else process.env.APPDATA = originalAppData; }
});

test('duzenleme: diff -> onay -> yedek + yazma; bayat plan ve yasak tur reddedilir', () => {
  const { p, approvals } = make(); p.setEnabled(true); const s = openSession(p, 'edit');
  const r = p.proposeEdit('services/a.js', 'const a = 2;\nmodule.exports = a;\n', 'deger');
  assert.equal(approvals[0].tool, 'pcuse_apply_edit'); assert.match(r.diff, /-const a = 1;/); assert.match(r.diff, /\+const a = 2;/);
  assert.equal(fs.readFileSync(path.join(ROOT, 'services/a.js'), 'utf8'), 'const a = 1;\nmodule.exports = a;\n', 'onaysiz yazilmaz');
  const out = p.applyEdit(r.planId); assert.ok(out.backup);
  assert.equal(fs.readFileSync(path.join(ROOT, 'services/a.js'), 'utf8'), 'const a = 2;\nmodule.exports = a;\n');
  assert.throws(() => p.applyEdit(r.planId), /uygulanamaz/);
  const r2 = p.proposeEdit('services/a.js', 'x', 'y'); fs.writeFileSync(path.join(ROOT, 'services/a.js'), 'baskasi degistirdi');
  assert.throws(() => p.applyEdit(r2.planId), /plandan sonra degisti/);
  assert.throws(() => p.proposeEdit('run.ps1', 'kotu', 'x'), /duzenlenemez/);
  const r3 = p.proposeEdit('services/yeni.md', '# yeni', 'not'); p.applyEdit(r3.planId); assert.ok(fs.existsSync(path.join(ROOT, 'services/yeni.md')));
  p.endSession(s.id);
});

test('silme iki ayri onay ister ve karantinaya tasir (kalici silme yok)', () => {
  const { p, approvals } = make(); p.setEnabled(true); const s = openSession(p, 'sil');
  const d = p.proposeDelete('services/yeni.md', 'gereksiz');
  assert.throws(() => p.deleteStep2(d.planId), /Ilk onay olmadan/);
  p.deleteStep1(d.planId); assert.equal(approvals.at(-1).tool, 'pcuse_delete_confirm2');
  const out = p.deleteStep2(d.planId); assert.ok(out.quarantineId);
  assert.equal(fs.existsSync(path.join(ROOT, 'services/yeni.md')), false);
  assert.ok(fs.readdirSync(path.join(process.env.MERGEN_DATA_DIR, 'quarantine')).some(f => f.endsWith('yeni.md')), 'karantinada (gecici veri dizini)');
  p.endSession(s.id);
});

test('Mergen profili genel webi acar, ozel ag ve riskli URL semalarini engeller', () => {
  const { p } = make(); p.setEnabled(true); const s = openSession(p, 'web');
  for (const u of ['https://example.com', 'http://example.com/path', 'http://127.0.0.1:3000/']) assert.equal(p.browserUrlAllowed(u), true, u);
  for (const u of ['http://192.168.1.2:3000/', 'http://evil.localhost:3000/', 'http://10.0.0.1/', 'file:///C:/x', 'https://user:pass@example.com']) assert.equal(p.browserUrlAllowed(u), false, u);
  assert.ok(p.proposeBrowser('https://example.com/account', []).planId);
  assert.throws(() => p.proposeBrowser('http://127.0.0.1:3000/', [{ action: 'fill', selector: '#password', value: 'x' }]), /kimlik bilgisi/);
  assert.throws(() => p.proposeBrowser('http://127.0.0.1:3000/', [{ action: 'evaluate' }]), /Desteklenmeyen/);
  assert.throws(() => p.proposeBrowser('http://127.0.0.1:3000/', [{ action: 'goto', url: 'http://192.168.1.9/' }]), /genel HTTP\/HTTPS/);
  const external = p.proposeBrowser('https://example.com/account', [{ action: 'goto', url: 'https://example.com/settings' }]);
  assert.ok(external.planId);
  assert.equal(p.browserResourceAllowed('http://127.0.0.1:3000/private', { fromOrigin: 'https://example.com', mainNavigation: false }), false);
  assert.equal(p.browserResourceAllowed('http://127.0.0.1:3000/', { fromOrigin: 'https://example.com', mainNavigation: true, expectedNavigationOrigin: 'http://127.0.0.1:3000' }), true);
  assert.equal(p.browserResourceAllowed('http://127.0.0.1:3001/', { fromOrigin: 'http://127.0.0.1:3000/', mainNavigation: false }), false);
  assert.equal(isBrowserResourceAllowed('https://public.example/resource', { fromUrl: 'https://example.com' }), true);
  assert.equal(isBrowserUrlAllowed('http://192.168.1.2/'), false);
  assert.ok(p.proposeBrowser('http://localhost:3000/', [{ action: 'click', selector: '#ok' }]).planId);
  p.endSession(s.id);
});

test('PC Use tarayici planlari Mergen yonetimli kalici profile gider', async () => {
  let currentUrl = '';
  const page = {
    url: () => currentUrl, waitForTimeout: async () => {},
    screenshot: async ({ path: file }) => fs.writeFileSync(file, 'screenshot'),
    locator: () => ({ click: async () => {}, evaluate: async () => false, fill: async () => {} }),
    keyboard: { press: async () => {} }
  };
  const browser = { navigate: async url => { currentUrl = url.endsWith('/redirect') ? 'http://192.168.1.9/' : url; return page; } };
  const { p } = make(); p.services.browser = browser; p.setEnabled(true); const s = openSession(p, 'tarayici');
  const plan = p.proposeBrowser('https://example.com/', [{ action: 'click', selector: '#b' }]);
  const r = await p.runBrowser(plan.planId);
  assert.equal(r.ok, true); assert.equal(r.profile, 'mergen-managed'); assert.equal(r.screenshots.length, 2);
  for (const f of r.screenshots) assert.ok(fs.existsSync(p.evidenceFile(f)));
  const redirect = p.proposeBrowser('https://example.com/redirect', []);
  await assert.rejects(() => p.runBrowser(redirect.planId), /Tarayici gorevi basarisiz/);
  assert.equal(p.getPlan(redirect.planId).status, 'failed');
  p.endSession(s.id);
});

test('kill switch ve oturum sonu: yurutme durur, bekleyen planlar gecersiz, gecici dosyalar silinir', () => {
  const { p } = make(); p.setEnabled(true); const s = openSession(p, 'kill');
  const r = p.proposeEdit('package.json', '{"name":"y"}\n', 'x');
  guard.setKill(true, 'test');
  assert.throws(() => p.applyEdit(r.planId), /Kill switch|kapali|uygulanamaz|Oturum kapali/);
  assert.equal(p.activeSession(), null, 'kill switch oturumu sonlandirdi');
  assert.equal(p.getPlan(r.planId).status, 'expired');
  assert.equal(fs.existsSync(path.join(process.env.MERGEN_PCUSE_EVIDENCE_DIR, 'session-' + s.id, 'staged')), false);
  guard.setKill(false, 'test');
});

test('yurutme araclari LLM\'e kapali ve onayli; eski kabuk koprusu baglanmaz', () => {
  const { byName } = require('../services/core/tools');
  for (const n of ['pcuse_apply_edit', 'pcuse_delete_confirm1', 'pcuse_delete_confirm2', 'pcuse_browser_run', 'pcuse_screenshot']) { assert.equal(byName[n].risk, 'write', n); assert.equal(byName[n].internalOnly, true, n); }
  assert.equal(byName.pcuse_screenshot_cloud.risk, 'external');
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'pcuse.js'), 'utf8');
  assert.ok(!/require\(['"]\.\/(pc-controller|pc-agent-bridge|openclaw-bridge)/.test(src));
  assert.ok(!/child_process/.test(src), 'PC Use kabuk/surec calistirmaz');
});
