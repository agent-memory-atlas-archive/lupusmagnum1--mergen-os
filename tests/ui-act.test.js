// Oge adiyla eylem ve oturum izni (ui-act/1, kullanici karari 2026-10-16, K1): tehlikeli ad listesi, hedef cozumu, risk karari,
// calistirmada yeniden denetim, Store cerceve sureci ayrimi, kill switch, planli kanal, baglanti. Sahte yardimci surec; ekrana dokunulmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const U = require('../services/operator/ui-act');
const S = require('../services/operator/screen');
const guard = require('../services/core/guard');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const WINS = [
  { hwnd: 1, title: 'Claude', process: 'claude.exe', active: true, rect: [0, 0, 1000, 800] },
  { hwnd: 2, title: 'Hesap Makinesi', process: 'ApplicationFrameHost.exe', rect: [0, 0, 400, 600] },
  { hwnd: 3, title: 'Ayarlar', process: 'ApplicationFrameHost.exe', rect: [0, 0, 800, 600] },
];
const TREES = {
  1: [{ n: 1, role: 'Window', name: 'Claude', depth: 0 }, { n: 2, role: 'Button', name: 'New', actionable: true, rect: [10, 10, 20, 20] }, { n: 3, role: 'Edit', name: 'Mesaj yaz', actionable: true }, { n: 4, role: 'Button', name: 'Send message', actionable: true }, { n: 5, role: 'Button', name: 'New project', actionable: true }],
  2: [{ n: 1, role: 'Button', name: 'Yedi', actionable: true }], 3: [{ n: 1, role: 'Button', name: 'Sistem', actionable: true }],
};
function fakeExec() { const calls = []; const fn = (file, args, opts, cb) => { const req = JSON.parse(args[args.length - 1]); calls.push(req);
  const w = WINS.find(x => x.hwnd === req.hwnd) || WINS[0];
  const out = req.action === 'windows' ? { ok: true, windows: WINS } : req.action === 'tree' ? { ok: true, hwnd: w.hwnd, title: w.title, process: w.process, rect: w.rect, nodes: TREES[w.hwnd] } : { ok: true, method: req.action === 'type' ? 'keys' : 'invoke' };
  cb(null, JSON.stringify(out)); }; fn.calls = calls; return fn; }
const deps = ex => ({ exec: ex, py: process.execPath, script: __filename });
const acts = ex => ex.calls.filter(c => c.action === 'click' || c.action === 'type');

test('tehlikeli ogeler (cok dilli) oturumda da onay ister; siradan ogeler degil', () => {
  for (const n of ['Gönder', 'Send message', 'Submit', 'Sil', 'Delete chat', 'Öde', 'Satın al', 'Buy now', 'Checkout', 'Yayınla', 'Publish', 'Post', 'Paylaş', 'Install', 'Kaldır', 'Onayla', 'Confirm', 'Senden', 'Envoyer', 'Отправить', '送信', '发送', 'Allow', 'Sign in'])
    assert.equal(U.dangerous(n), true, n);
  for (const n of ['Yedi', 'New', 'New chat', 'Code', 'Mode', 'Eşittir', 'Search', 'Hide sidebar', 'Ayarlar', 'Mesaj yaz', 'Artı']) assert.equal(U.dangerous(n), false, n);
});

test('hedef: [n], tam ad, ad basi; belirsizlik ve bulunamama acik hata', () => {
  const N = TREES[1];
  assert.equal(U.resolveTarget(2, N).name, 'New'); assert.equal(U.resolveTarget('4', N).name, 'Send message');
  assert.equal(U.resolveTarget('new', N).name, 'New', 'tam ad, "New project"ten once');
  assert.equal(U.resolveTarget('mesaj', N).name, 'Mesaj yaz');
  assert.throws(() => U.resolveTarget(99, N), e => e.code === 'ELEMENT_NOT_FOUND');
  assert.throws(() => U.resolveTarget('yok', N), e => e.code === 'ELEMENT_NOT_FOUND');
  assert.throws(() => U.resolveTarget('', N), e => e.code === 'UI_TARGET');
  assert.throws(() => U.resolveTarget('proj', [{ n: 1, name: 'Proj A', actionable: true }, { n: 2, name: 'Proj B', actionable: true }]), e => e.code === 'ELEMENT_AMBIGUOUS');
});

test('oturum: yalniz onayla baslar; ayni uygulamada siradan oge internal, tehlikeli/Enter/baska uygulama write; calistirmada yeniden denetim', async () => {
  U._reset(); const ex = fakeExec();
  await S.read({ window: 'claude' }, {}, deps(ex));
  assert.equal(U.riskOf('ui_click', { target: 'New' }), 'write', 'oturum yokken');
  await assert.rejects(() => U.startSession({ app: 'claude' }, {}, deps(ex)), e => e.code === 'UI_SESSION_APPROVAL_REQUIRED');
  const st = await U.startSession({ app: 'claude', minutes: 200 }, { approved: true }, deps(ex)); assert.equal(st.session, 'claude'); assert.equal(st.minutes, 120, 'en cok 120 dk (kullanici karari 2026-10-20)');
  assert.equal(U.riskOf('ui_click', { target: 'New' }), 'internal');
  assert.equal(U.riskOf('ui_click', { target: 'Send message' }), 'write');
  assert.equal(U.riskOf('ui_type', { target: 'Mesaj yaz', text: 'x', enter: true }), 'write');
  assert.equal(U.riskOf('ui_type', { target: 'Mesaj yaz', text: 'x' }), 'internal');
  assert.equal(U.riskOf('ui_click', { target: 'Sistem', window: 'ayarlar' }), 'write', 'baska uygulama (Hesap Makinesi artik gundelik serbest: ayri test)');
  const r = await U.act('ui_click', { target: 'New' }, {}, deps(ex)); assert.equal(r.done, 'clicked'); assert.equal(r.session.actions, 1);
  assert.deepEqual(acts(ex).pop(), { action: 'click', hwnd: 1, el: { name: 'New', role: 'Button', id: '', rect: [10, 10, 20, 20] } });
  const q = []; const qr = await U.act('ui_click', { target: 'Send message' }, { requestApproval: (n, a) => (q.push([n, a]), { id: 7 }) }, deps(ex));
  assert.equal(qr.queued, 7); assert.deepEqual(q[0], ['ui_click', { target: 'Send message', window: 'Claude' }]); assert.equal(acts(ex).length, 1, 'tehlikeli oge calismadi');
  await assert.rejects(() => U.act('ui_type', { target: 'Mesaj yaz', text: 'merhaba', enter: true }, { approved: true, standing: true }, deps(ex)), e => e.code === 'UI_APPROVAL_REQUIRED');
  const t = await U.act('ui_type', { target: 'Mesaj yaz', text: 'merhaba', enter: true }, { approved: true }, deps(ex)); assert.equal(t.done, 'typed');
  assert.deepEqual(acts(ex).pop(), { action: 'type', hwnd: 1, el: { name: 'Mesaj yaz', role: 'Edit', id: '', rect: null }, text: 'merhaba', enter: true });
  assert.equal(U.endSession('test').actions, 2); assert.equal(U.status().app, null);
});

test('Store cerceve sureci: bir Store uygulamasina verilen oturum digerlerini kapsamaz', async () => {
  U._reset(); const ex = fakeExec();
  await U.startSession({ app: 'hesap makinesi' }, { approved: true }, deps(ex));
  await S.read({ window: 'hesap makinesi' }, {}, deps(ex)); assert.equal(U.riskOf('ui_click', { target: 'Yedi' }), 'internal');
  await S.read({ window: 'ayarlar' }, {}, deps(ex)); assert.equal(U.riskOf('ui_click', { target: 'Sistem' }), 'write');
  await assert.rejects(() => U.act('ui_click', { target: 'Sistem', window: 'ayarlar' }, {}, deps(ex)), e => e.code === 'UI_APPROVAL_REQUIRED');
  assert.notEqual(U.keyOf(WINS[1]), U.keyOf(WINS[2])); U.endSession('test');
});

test('kill switch oturumu bitirir ve eylemi durdurur; planli kanalda oturum gecmez', async () => {
  U._reset(); const ex = fakeExec(); await U.startSession({ app: 'claude' }, { approved: true }, deps(ex)); await S.read({ window: 'claude' }, {}, deps(ex));
  const before = guard.killed();
  try { guard.setKill(true, 'test'); assert.equal(U.status().app, null); await assert.rejects(() => U.act('ui_click', { target: 'New' }, { approved: true }, deps(ex)), e => e.code === 'KILL_SWITCH_ACTIVE'); }
  finally { guard.setKill(before, 'test'); }
  { const p = guard.check('ui_click', 'internal', { channel: 'workflow' }); assert.ok(p.escalate && !p.block, 'oturumla internal: planli kanalda onaya duser (tam yetki 7. adim)'); }
  assert.ok(guard.check('ui_type', 'write', { channel: 'schedule' }).escalate, 'oturumsuz write: planli kanalda onay');
  assert.ok(guard.check('ui_session_start', 'write', { channel: 'workflow' }).escalate);
});

test('baglanti: araclar kayitli, oturum izni kalici izne kapali, uzman risk icin argumani iletir, onay kartinda oge adi', () => {
  const { byName } = require('../services/core/tools'); assert.equal(typeof byName.ui_click.risk, 'function'); assert.equal(byName.ui_session_start.risk, 'write'); assert.equal(byName.ui_session_end.risk, 'internal');
  assert.equal(require('../services/core/standing-approvals').classify('ui_session_start').grantable, false);
  assert.equal(require('../services/core/standing-approvals').classify('ui_click').grantable, false);
  assert.ok(src('services/crew.js').includes("t.risk(this.services, c.args || {})")); assert.ok(src('services/crew.js').includes("'ui_click', 'ui_type', 'ui_session_start', 'ui_session_end'"));
  assert.match(src('services/core/agent.js'), /if \(\/\^ui_\(click\|type\|session_start\)\$\/\.test\(name\)\)/);
  assert.equal(require('../services/crew.js').SPECIALISTS.operator.tools.length <= 40, true);
  const py = src('sidecars/ui_act.py').replace(/"""[\s\S]*?"""/, ''); assert.doesNotMatch(py, /subprocess|os\.system|urllib|socket|open\(|ShellExecute|SetValue/);
  assert.match(py, /if el\.CurrentIsPassword:\s*\n\s*return \{'ok': False, 'error': 'PASSWORD_FIELD'\}/); assert.match(py, /if pname\.lower\(\) in R\.PRIVATE_PROCS/);
});

test('gundelik serbest eylemler (kullanici karari 2026-10-16): Not Defteri/Hesap Makinesi oturumsuz; tarayicida yalniz arama kutusu; tehlikeli/kaydet/parola yine onayli', async () => {
  U._reset();
  const np = { process: 'Notepad.exe', title: 'Adsız - Not Defteri' }, calc = { process: 'ApplicationFrameHost.exe', title: 'Hesap Makinesi' }, set = { process: 'ApplicationFrameHost.exe', title: 'Ayarlar' }, br = { process: 'chrome.exe', title: 'Google - Chrome' };
  assert.equal(U.everydayKind(np), 'app'); assert.equal(U.everydayKind(calc), 'app'); assert.equal(U.everydayKind(set), null); assert.equal(U.everydayKind(br), 'browser'); assert.equal(U.everydayKind({ process: 'claude.exe', title: 'Claude' }), null);
  const doc = { role: 'Document', name: 'Metin düzenleyicisi' };
  assert.equal(U.freeAction('ui_type', { text: 'merhaba', enter: true }, np, doc), true, 'Not Defterine yazmak (Enter = yeni satir)');
  assert.equal(U.freeAction('ui_click', {}, calc, { role: 'Button', name: 'Yedi' }), true);
  assert.equal(U.freeAction('ui_click', {}, np, { role: 'MenuItem', name: 'Kaydet' }), false, 'kaydetme onayli');
  assert.equal(U.freeAction('ui_click', {}, np, { role: 'Button', name: 'Farklı kaydet' }), false);
  assert.equal(U.freeAction('ui_click', {}, np, { role: 'Button', name: 'Sil' }), false, 'tehlikeli ad');
  assert.equal(U.freeAction('ui_click', {}, set, { role: 'Button', name: 'Sistem' }), false, 'gundelik olmayan uygulama');
  assert.equal(U.freeAction('ui_type', { text: 'hava durumu', enter: true }, br, { role: 'Edit', name: 'Adres ve arama çubuğu' }), true, 'tarayicida arama');
  assert.equal(U.freeAction('ui_type', { text: 'x' }, br, { role: 'ComboBox', name: 'Google\'da Ara' }), true);
  assert.equal(U.freeAction('ui_type', { text: 'x' }, br, { role: 'Edit', name: 'Yorum yaz' }), false, 'tarayicida arama disi alan');
  assert.equal(U.freeAction('ui_click', {}, br, { role: 'Link', name: 'Haberler' }), false, 'tarayicida tiklama onayli kalir');
  assert.equal(U.freeAction('ui_type', { text: 'x' }, br, { role: 'Edit', name: 'Şifre' }), false, 'parola alani');
  // calistirma: oturumsuz Not Defteri yazisi onaysiz calisir ve denetim kaydi birakir; Kaydet onaya duser
  const W = [{ hwnd: 9, title: 'Adsız - Not Defteri', process: 'Notepad.exe', active: true, rect: [0, 0, 800, 600] }];
  const T = [{ n: 1, role: 'Document', name: 'Metin düzenleyicisi', actionable: true }, { n: 2, role: 'MenuItem', name: 'Kaydet', actionable: true }];
  const calls = []; const ex = (file, args, opts, cb) => { const req = JSON.parse(args[args.length - 1]); calls.push(req); cb(null, JSON.stringify(req.action === 'windows' ? { ok: true, windows: W } : req.action === 'tree' ? { ok: true, hwnd: 9, title: W[0].title, process: W[0].process, rect: W[0].rect, nodes: T } : { ok: true, method: 'keys' })); };
  await S.read({ window: 'not defteri' }, {}, deps(ex));
  assert.equal(U.riskOf('ui_type', { target: 'Metin', text: 'merhaba' }), 'internal');
  assert.equal(U.riskOf('ui_click', { target: 'Kaydet' }), 'write');
  const r = await U.act('ui_type', { target: 'Metin', text: 'merhaba', enter: true }, {}, deps(ex)); assert.equal(r.done, 'typed');
  const q = []; const qr = await U.act('ui_click', { target: 'Kaydet' }, { requestApproval: (n, a) => (q.push(n), { id: 3 }) }, deps(ex)); assert.equal(qr.queued, 3);
  assert.equal(calls.filter(c => c.action === 'type' || c.action === 'click').length, 1, 'Kaydet calismadi');
  assert.equal(U.riskOf('ui_type', { target: 'x', text: 'y', window: 'Not Defteri' }), 'internal', 'pencere henuz okunmadan da (act yeniden denetler)');
});

test('Not Defteri: hedef olarak uygulama adi ya da bilinmeyen ad verilse de ana yazi alanina yazar (kullanici notu 2026-10-17)', async () => {
  U._reset();
  const W = [{ hwnd: 1, title: 'Claude', process: 'claude.exe', active: true, rect: [0, 0, 1000, 800] }, { hwnd: 9, title: 'Untitled - Notepad', process: 'Notepad.exe', rect: [0, 0, 800, 600] }];
  const T = { 1: TREES[1], 9: [{ n: 1, role: 'MenuItem', name: 'File', actionable: true }, { n: 2, role: 'Document', name: 'Text editor', actionable: true }] };
  const calls = []; const ex = (file, args, opts, cb) => { const req = JSON.parse(args[args.length - 1]); calls.push(req); const w = req.window && /notepad/i.test(req.window) ? W[1] : (W.find(x => x.hwnd === req.hwnd) || W[0]);
    cb(null, JSON.stringify(req.action === 'windows' ? { ok: true, windows: W } : req.action === 'tree' ? { ok: true, hwnd: w.hwnd, title: w.title, process: w.process, rect: w.rect, nodes: T[w.hwnd] } : { ok: true, method: 'keys' })); };
  await S.read({ window: 'claude' }, {}, deps(ex));   // eski anlik goruntu baska pencere
  assert.equal(U.riskOf('ui_type', { target: 'Notepad', text: 'merhaba dünya' }), 'internal', 'uygulama adi = pencere; onaysiz');
  const r = await U.act('ui_type', { target: 'Notepad', text: 'merhaba dünya' }, {}, deps(ex));
  assert.equal(r.done, 'typed'); assert.match(r.element, /Document 'Text editor'/); assert.equal(r.window, 'Untitled - Notepad');
  const r2 = await U.act('ui_type', { target: 'Ana metin alani', text: 'x', window: 'notepad' }, {}, deps(ex)); assert.match(r2.element, /Text editor/);
  await assert.rejects(() => U.act('ui_click', { target: 'Ana metin alani', window: 'notepad' }, {}, deps(ex)), e => e.code === 'ELEMENT_NOT_FOUND', 'tiklamada yedek yok');
});

test('open_url: "internette ara" icin query ile arama sayfasi (read, onaysiz)', () => {
  const t = require('../services/core/tools').byName.open_url;
  assert.equal(t.risk, 'read'); assert.ok(t.parameters.properties.query); assert.ok(!t.parameters.required, 'url zorunlu degil');
  assert.match(src('services/core/tools.js'), /https:\/\/www\.google\.com\/search\?q=' \+ encodeURIComponent/);
  // Kullanici notu 2026-10-17: "internette ara" arka planda dogru yanit verdi ama sekme acmadi; "ara/bul" ise arka planda kalir
  assert.match(t.description, /internette X ara" icin url yerine query ver/); assert.match(t.description, /Yalniz "X ara\/bul" denirse sekme acma/);
  assert.match(require('../services/core/tools').byName.web_search.description, /internette ara" derse sayfayi gormek ister: open_url query/);
});

test('guvenilir uygulamalar (2026-10-20): yalniz listedekiler; tarayici/komut satiri/gezgin eklenemez; tehlikeli oge ve Enter yine onayli', async () => {
  U._reset(); const mem = {}; U._useTrustStore({ get: () => JSON.parse(JSON.stringify(mem)), put: v => { for (const k of Object.keys(mem)) delete mem[k]; Object.assign(mem, v); } });
  try {
    for (const p of ['chrome.exe', 'msedge', 'cmd.exe', 'powershell.exe', 'WindowsTerminal.exe', 'explorer.exe', 'code.exe', 'ApplicationFrameHost.exe', 'regedit.exe', 'keepass.exe'])
      assert.throws(() => U.trustApp(p), e => e.code === 'UI_TRUST_NEVER', p);
    assert.throws(() => U.trustApp('..\\x.exe'), e => e.code === 'UI_TRUST_INVALID');
    const ex = fakeExec(); await S.read({ window: 'claude' }, {}, deps(ex));
    assert.equal(U.riskOf('ui_click', { target: 'New' }), 'write', 'listede degilken');
    assert.deepEqual(U.trustApp('claude').map(x => x.process), ['claude.exe']);
    assert.equal(U.riskOf('ui_click', { target: 'New' }), 'internal');
    assert.equal(U.riskOf('ui_click', { target: 'Send message' }), 'write', 'tehlikeli oge');
    assert.equal(U.riskOf('ui_type', { target: 'Mesaj yaz', text: 'x', enter: true }), 'write', 'Enter');
    const r = await U.act('ui_click', { target: 'New' }, {}, deps(ex)); assert.equal(r.done, 'clicked');
    const q = []; const qr = await U.act('ui_click', { target: 'Send message' }, { requestApproval: (n, a) => (q.push(n), { id: 9 }) }, deps(ex)); assert.equal(qr.queued, 9);
    const st = await U.act('ui_click', { target: 'New' }, { approved: true, standing: true, requestApproval: () => ({ id: 1 }) }, deps(ex)); assert.equal(st.done, 'clicked');
    assert.deepEqual(U.untrustApp('claude.exe'), []); assert.equal(U.riskOf('ui_click', { target: 'New' }), 'write');
    guard.setKill(true); await assert.rejects(() => U.act('ui_click', { target: 'New' }, {}, deps(ex)), e => e.code === 'KILL_SWITCH_ACTIVE'); guard.setKill(false);
  } finally { U._useTrustStore(null); U._reset(); }
  const s = src('services/hud/routes-ops.js'); for (const p of ['/api/permissions/trusted-app']) { const i = s.indexOf(".add('POST', '" + p + "'"); assert.ok(i > 0, p); assert.ok(s.slice(i, s.indexOf('.add(', i + 10)).includes('{ local: true }'), p + ' yalniz yerel'); }
  assert.equal(Object.keys(require('../services/core/tools').byName).some(n => /trust_(add|app|program|set)|trusted/.test(n)), false, 'ajana acik guven araci yok');
});

test('gundelik genisletme (2026-10-20): medya ve Dosya Gezgini - tiklama serbest, dosya islemi ve tehlikeli oge onayli, yazma yalniz arama kutusuna', () => {
  const media = { process: 'Spotify.exe', title: 'Spotify' }, ex = { process: 'explorer.exe', title: 'Indirilenler' };
  assert.equal(U.everydayKind(media), 'media'); assert.equal(U.everydayKind(ex), 'explorer');
  assert.equal(U.freeAction('ui_click', {}, media, { role: 'Button', name: 'Play' }), true);
  assert.equal(U.freeAction('ui_click', {}, media, { role: 'Button', name: 'Buy Premium' }), false);
  assert.equal(U.freeAction('ui_type', { text: 'x' }, media, { role: 'Edit', name: 'Search' }), true);
  assert.equal(U.freeAction('ui_type', { text: 'x' }, media, { role: 'Edit', name: 'Playlist name' }), false);
  assert.equal(U.freeAction('ui_click', {}, ex, { role: 'ListItem', name: 'rapor.pdf' }), true);
  for (const n of ['Yeniden adlandır', 'Rename', 'Kes', 'Delete', 'Sil', 'Paste', 'Taşı', 'Yönetici olarak çalıştır', 'Özellikler'])
    assert.equal(U.freeAction('ui_click', {}, ex, { role: 'MenuItem', name: n }), false, n);
  assert.equal(U.freeAction('ui_type', { text: 'C:\\' }, ex, { role: 'Edit', name: 'Adres' }), true);
  assert.equal(U.freeAction('ui_type', { text: 'x' }, ex, { role: 'Edit', name: 'rapor.pdf' }), false, 'dosya adi alani (yeniden adlandirma) onayli');
});
