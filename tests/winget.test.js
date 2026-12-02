// Program kurma/kaldirma (winget/1, kullanici karari 2026-10-16, tam yetki 5. adim, K3): ayristirma (ilerleme karakterleri dahil), yalniz winget
// kaynagi ve tam kimlik, kabuksuz arguman dizisi, onay karti, calistirmada yeniden denetim, dogrulama, asla listesi, katman baglantisi.
// Sahte winget surec; gercek kurulum yapilmaz, ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../services/operator/winget');

const SHOW = '   - \r   \\ \r\nFound 7-Zip [7zip.7zip]\nVersion: 26.04\nPublisher: Igor Pavlov\nLicense: LGPL-2.1\nInstaller:\n  Installer Type: wix\n  Installer Url: https://www.7-zip.org/a/7z2604-x64.msi\n  Installer SHA256: 0b01334a418654293513449f61d6bfc9\n';
const SEARCH = '\r   - \rName                               Id                        Version   Match      Source\n---------------------------------------------------------------------------------------\n7-Zip                              7zip.7zip                 26.04     Tag: 7zip  winget\nNanaZip                            M2Team.NanaZip            7.0.1843  Tag: 7zip  winget\n';
function fake({ installed = false, installOk = true, show = SHOW, agreement = false, userScope = true } = {}) {
  const calls = []; let inst = installed;
  const fn = (file, args, opts, cb) => { calls.push({ file, args, opts }); const [cmd] = args; const done = (code, out = '') => cb(code ? Object.assign(new Error('x'), { code }) : null, out, '');
    if (agreement) return done(-1978335212, 'You must accept the source agreements before using the source.');
    if (cmd === 'search') return done(0, SEARCH); if (cmd === 'show') return show ? done(0, show) : done(-1978335212, 'No package found matching input criteria.');
    if (cmd === 'list') return done(inst ? 0 : -1978335212, inst ? '7-Zip 7zip.7zip 26.04' : 'No installed package found');
    if (cmd === 'install') { const user = args.includes('--scope'); if (user && !userScope) return done(-1978335216, 'No applicable installer found'); if (installOk) inst = true; return done(installOk ? 0 : 1, ''); } if (cmd === 'uninstall') { inst = false; return done(0, ''); } return done(1); };
  fn.calls = calls; return fn; }
const open = { blocked: () => false, killed: () => false };
const head = n => async () => ({ headers: { get: k => (k === 'content-length' ? String(n) : null) } });

test('ayristirma: ilerleme karakterleri, tablo sutunlari, etiketler', () => {
  assert.deepEqual(W.parseSearch(SEARCH), [{ name: '7-Zip', id: '7zip.7zip', version: '26.04' }, { name: 'NanaZip', id: 'M2Team.NanaZip', version: '7.0.1843' }]);
  const d = W.parseShow(SHOW); assert.equal(d.id, '7zip.7zip'); assert.equal(d.name, '7-Zip'); assert.equal(d.publisher, 'Igor Pavlov'); assert.equal(d.installerType, 'wix'); assert.match(d.installerUrl, /^https:\/\/www\.7-zip\.org\//);
  const tr = W.parseShow('Bulundu 7-Zip [7zip.7zip]\nSürüm: 26.04\nYayımcı: Igor Pavlov\nLisans: LGPL-2.1\n  Yükleyici Türü: wix\n'); assert.deepEqual([tr.version, tr.publisher, tr.license, tr.installerType], ['26.04', 'Igor Pavlov', 'LGPL-2.1', 'wix']);
  assert.equal(W.parseShow('No package found'), null); assert.deepEqual(W.parseSearch('No package found'), []);
});

test('arama ve ayrinti: yalniz winget kaynagi, kabuksuz arguman dizisi, gecersiz girdi reddi, sozlesme kabul edilmez', async () => {
  W._reset(); const ex = fake(); const s = await W.search('7zip', { exec: ex }); assert.equal(s.results.length, 2);
  assert.deepEqual(ex.calls[0].args, ['search', '7zip', '--source', 'winget', '--disable-interactivity']); assert.equal(ex.calls[0].file, 'winget');
  const i = await W.info('7zip.7zip', { exec: ex, fetchImpl: head(2 * 1048576) }); assert.equal(i.sizeMb, 2); assert.equal(i.installerHost, 'www.7-zip.org'); assert.equal(i.blocked, null);
  assert.deepEqual(ex.calls[1].args, ['show', '--id', '7zip.7zip', '--exact', '--source', 'winget', '--disable-interactivity']);
  for (const bad of ['', '-h', '--source msstore', 'a b', '7zip.7zip;calc', '../x']) await assert.rejects(W.info(bad, { exec: ex }), e => e.code === 'PROGRAM_ID_INVALID', bad);
  await assert.rejects(W.search('-x', { exec: ex }), e => e.code === 'PROGRAM_QUERY_INVALID');
  await assert.rejects(W.info('Yok.Paket', { exec: fake({ show: null }) }), e => e.code === 'PROGRAM_NOT_FOUND');
  const ag = fake({ agreement: true }); await assert.rejects(W.search('7zip', { exec: ag }), e => e.code === 'WINGET_AGREEMENT_REQUIRED' && /program_agreements_accept/.test(e.message));
  for (const c of ex.calls.concat(ag.calls)) assert.equal(c.args.some(a => /accept-source-agreements/.test(a)), false, 'kaynak sozlesmesi Mergen tarafindan kabul edilmez');
  const missing = (f, a, o, cb) => cb(Object.assign(new Error('nf'), { code: 'ENOENT' }), '', ''); await assert.rejects(W.search('7zip', { exec: missing }), e => e.code === 'WINGET_MISSING');
});

test('onay karti: ayrinti varsa yayinci/surum/boyut/yukleyici/lisans; yoksa uyari; kaldirma geri alinamaz', async () => {
  W._reset(); assert.match(W.describe('program_install', { id: '7zip.7zip' }), /ayrinti alinmadi/);
  await W.info('7zip.7zip', { exec: fake(), fetchImpl: head(1990000) }); const c = W.describe('program_install', { id: '7zip.7zip' });
  for (const s of ['7-Zip (7zip.7zip)', 'yayinci Igor Pavlov', 'surum 26.04', 'kaynak winget', 'boyut 1.9 MB', 'wix @ www.7-zip.org', 'lisans LGPL-2.1', 'sozlesmesi kabul']) assert.ok(c.includes(s), s);
  assert.match(W.describe('program_uninstall', { id: '7zip.7zip' }), /KALDIR.*geri alinamaz/);
});

test('kurma: onaydan sonra yeniden denetim, sessiz kurulum, listede dogrulama; ayrinti degistiyse kurmaz', async () => {
  W._reset(); const ex = fake(); await W.info('7zip.7zip', { exec: ex, fetchImpl: head(1) });
  const r = await W.install({ id: '7zip.7zip' }, { exec: ex, fetchImpl: head(1), ...open }, { approved: true }); assert.equal(r.installed, true); assert.equal(r.publisher, 'Igor Pavlov');
  const inst = ex.calls.filter(c => c.args[0] === 'install'); assert.equal(inst.length, 1, 'kullanici kapsami yetti'); assert.equal(r.scope, 'user');
  assert.deepEqual(inst[0].args, ['install', '--id', '7zip.7zip', '--exact', '--source', 'winget', '--silent', '--disable-interactivity', '--accept-package-agreements', '--accept-source-agreements', '--scope', 'user']);
  assert.ok(inst[0].opts.timeout >= 10 * 60000); assert.equal(ex.calls.filter(c => c.args[0] === 'list').length, 3, 'once, kullanici kapsamindan sonra ve sonda listede denetim');
  // Paket kullanici kapsamina uygun degil: makine kapsamina gecilir ve HUD'a "Evet'e siz basin" bildirimi gider
  W._reset(); const msgs = []; const bus = { emit: (e, d) => msgs.push([e, d]) }; const mx = fake({ userScope: false });
  const m = await W.install({ id: '7zip.7zip' }, { exec: mx, fetchImpl: head(1), bus, ...open }, { approved: true }); assert.equal(m.scope, 'machine');
  const mi = mx.calls.filter(c => c.args[0] === 'install'); assert.equal(mi.length, 2); assert.equal(mi[1].args.includes('--scope'), false);
  assert.equal(msgs.length, 1); assert.equal(msgs[0][0], 'chat:message'); assert.match(msgs[0][1].content, /Evet.*siz basin.*tiklayamaz/);
  const again = await W.install({ id: '7zip.7zip' }, { exec: fake({ installed: true }), fetchImpl: head(1), ...open }, { approved: true }); assert.equal(again.already, true);
  W._reset(); await W.info('7zip.7zip', { exec: fake(), fetchImpl: head(1) });
  const evil = fake({ show: SHOW.replace('Publisher: Igor Pavlov', 'Publisher: Baskasi').replace('www.7-zip.org', 'evil.example') });
  await assert.rejects(W.install({ id: '7zip.7zip' }, { exec: evil, fetchImpl: head(1), ...open }, { approved: true }), e => e.code === 'PROGRAM_DETAILS_CHANGED'); assert.equal(evil.calls.some(c => c.args[0] === 'install'), false);
  assert.match(W.describe('program_install', { id: '7zip.7zip' }), /Baskasi/, 'sonraki onay karti yeni (degismis) ayrintiyi gosterir');
  W._reset();
  await assert.rejects(W.install({ id: '7zip.7zip' }, { exec: fake({ installOk: false }), fetchImpl: head(1), ...open }, { approved: true }), e => e.code === 'PROGRAM_INSTALL_FAILED');
  await assert.rejects(W.install({ id: '7zip.7zip' }, { exec: fake(), blocked: () => false, killed: () => true }, { approved: true }), e => e.code === 'KILL_SWITCH_ACTIVE');
  await assert.rejects(W.install({ id: '7zip.7zip' }, { exec: fake(), blocked: () => true, killed: () => false }, { approved: true }), e => e.code === 'TEST_MODE');
});

test('kaldirma ve asla listesi: guvenlik yazilimi, Mergen gereksinimleri, Tailscale, winget', async () => {
  W._reset(); const ex = fake({ installed: true }); const r = await W.uninstall({ id: '7zip.7zip' }, { exec: ex, ...open }); assert.equal(r.uninstalled, true);
  assert.deepEqual(ex.calls.find(c => c.args[0] === 'uninstall').args, ['uninstall', '--id', '7zip.7zip', '--exact', '--silent', '--disable-interactivity']);
  await assert.rejects(W.uninstall({ id: '7zip.7zip' }, { exec: fake(), ...open }), e => e.code === 'PROGRAM_NOT_INSTALLED');
  for (const id of ['Malwarebytes.Malwarebytes', 'ESET.Nod32', 'Bitdefender.Bitdefender']) assert.equal(W.blockedReason(id, '', 'uninstall'), 'PROGRAM_SECURITY_SOFTWARE', id);
  for (const id of ['OpenJS.NodeJS.LTS', 'Python.Python.3.12', 'Git.Git', 'Gyan.FFmpeg']) assert.equal(W.blockedReason(id, '', 'uninstall'), 'PROGRAM_MERGEN_DEPENDENCY', id);
  for (const op of ['install', 'uninstall']) { assert.equal(W.blockedReason('tailscale.tailscale', '', op), 'PROGRAM_NEVER'); assert.equal(W.blockedReason('Microsoft.AppInstaller', '', op), 'PROGRAM_NEVER'); }
  assert.equal(W.blockedReason('Malwarebytes.Malwarebytes', '', 'install'), null, 'guvenlik yazilimi KURMAK serbest'); assert.equal(W.blockedReason('7zip.7zip', '7-Zip', 'uninstall'), null);
  const spy = fake({ installed: true }); await assert.rejects(W.uninstall({ id: 'Git.Git' }, { exec: spy, ...open }), e => e.code === 'PROGRAM_MERGEN_DEPENDENCY'); assert.equal(spy.calls.length, 0, 'winget hic cagrilmaz');
});

test('sozlesme kabulu: yalniz onayli aracla; uygulama icindeki kabul/evet dugmeleri oturumda da her seferinde onay', async () => {
  const ex = fake(); const r = await W.acceptAgreements({}, { exec: ex, ...open }); assert.equal(r.accepted, true);
  assert.deepEqual(ex.calls[0].args, ['search', '--id', 'Microsoft.AppInstaller', '--source', 'winget', '--accept-source-agreements', '--disable-interactivity']);
  await assert.rejects(W.acceptAgreements({}, { exec: fake(), blocked: () => false, killed: () => true }), e => e.code === 'KILL_SWITCH_ACTIVE');
  assert.match(W.describe('program_agreements_accept', {}), /SOZLESMESINI KABUL ET/);
  const U = require('../services/operator/ui-act'); for (const n of ['I Agree', 'Agree', 'Kabul ediyorum', 'Katılıyorum', 'Evet', 'Yes', 'Akzeptieren', 'Accepter', 'Принять', '同意', 'はい']) assert.equal(U.dangerous(n), true, n);
  for (const n of ['Next', 'İleri', 'Geri', 'Back', 'Browse']) assert.equal(U.dangerous(n), false, n);
});

test('baglanti: araclar, K3 (kalici izne kapali), planli kanal, dis icerik, is seridi, uzman, onay karti kancasi', () => {
  const { byName } = require('../services/core/tools'); const SA = require('../services/core/standing-approvals'); const guard = require('../services/core/guard'); const jobs = require('../services/core/jobs');
  assert.equal(byName.program_search, undefined, 'arama program_info icinde'); assert.equal(byName.program_info.risk, 'read'); assert.equal(byName.program_install.risk(null, { id: '7zip.7zip' }), 'write', 'guvenilir listede degilken'); assert.equal(byName.program_uninstall.risk, 'write');
  for (const n of ['program_install', 'program_uninstall']) { assert.equal(SA.classify(n).grantable, false, n); assert.ok(guard.check(n, 'write', { channel: 'workflow' }).escalate, n); assert.ok(jobs.heavy(n, {}), n); }
  assert.equal(byName.program_agreements_accept.risk, 'write'); assert.equal(SA.classify('program_agreements_accept').grantable, false, 'sozlesme kabulu kalici izne kapali'); assert.ok(guard.check('program_agreements_accept', 'write', { channel: 'schedule' }).escalate);
  assert.equal(guard.wrapUntrusted('program_info', 'x').tainted, true);
  const crew = require('../services/crew'); for (const n of ['program_info', 'program_install', 'program_uninstall', 'program_agreements_accept']) assert.ok(crew.SPECIALISTS.system.tools.includes(n), n);
  assert.ok(crew.SPECIALISTS.system.tools.length <= 40);
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8'), /operator\/winget'\)\.describe\(name/);
});

test('guvenilir paketler (2026-10-20): onaysiz yalniz listedeki paket ve yalniz kullanici kapsami; makine kapsami icin onay istegi; asla listesi eklenemez', async () => {
  const mem = {}; W._useTrustStore({ get: () => JSON.parse(JSON.stringify(mem)), put: v => { for (const k of Object.keys(mem)) delete mem[k]; Object.assign(mem, v); } });
  try {
    const { byName } = require('../services/core/tools');
    W._reset(); await assert.rejects(W.install({ id: '7zip.7zip' }, { exec: fake(), fetchImpl: head(1), ...open }), e => e.code === 'PROGRAM_APPROVAL_REQUIRED');
    await assert.rejects(W.install({ id: '7zip.7zip' }, { exec: fake(), fetchImpl: head(1), ...open }, { approved: true, standing: true }), e => e.code === 'PROGRAM_APPROVAL_REQUIRED', 'kalici izin onay sayilmaz');
    assert.throws(() => W.trustProgram('tailscale.tailscale'), e => e.code === 'PROGRAM_NEVER'); assert.throws(() => W.trustProgram('bad id;'), e => e.code === 'PROGRAM_ID_INVALID');
    assert.deepEqual(W.trustProgram('7zip.7zip').map(x => x.id), ['7zip.7zip']);
    assert.equal(byName.program_install.risk(null, { id: '7ZIP.7zip' }), 'internal'); assert.equal(byName.program_install.risk(null, { id: 'Other.App' }), 'write');
    W._reset(); const ok = await W.install({ id: '7zip.7zip' }, { exec: fake(), fetchImpl: head(1), ...open }); assert.equal(ok.installed, true); assert.equal(ok.scope, 'user');
    W._reset(); const mx = fake({ userScope: false }); const q = [];
    const r = await W.install({ id: '7zip.7zip' }, { exec: mx, fetchImpl: head(1), ...open }, { requestApproval: (n, a) => (q.push([n, a.id]), { id: 41 }) });
    assert.equal(r.installed, false); assert.equal(r.queued, 41); assert.deepEqual(q, [['program_install', '7zip.7zip']]);
    assert.equal(mx.calls.filter(c => c.args[0] === 'install').length, 1, 'makine kapsamina onaysiz gecilmez');
    await assert.rejects(W.install({ id: '7zip.7zip' }, { exec: fake(), blocked: () => false, killed: () => true }), e => e.code === 'KILL_SWITCH_ACTIVE');
    assert.deepEqual(W.untrustProgram('7zip.7zip'), []); assert.equal(byName.program_install.risk(null, { id: '7zip.7zip' }), 'write');
    const guard = require('../services/core/guard'); assert.ok(guard.check('program_install', 'internal', { channel: 'workflow' }).escalate, 'planli kanalda yine insan onayi');
  } finally { W._useTrustStore(null); W._reset(); }
});
