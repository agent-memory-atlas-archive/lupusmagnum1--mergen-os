// Yerel ekran anlama (screen/1, kullanici karari 2026-10-16, K0): pencere secimi, agac metni, gizli deger redaksiyonu,
// ozel pencere reddi, zayif agacta yerel OCR, dis icerik isareti ve araclarin baglantisi. Sahte yardimci surec; ekran okunmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const S = require('../services/operator/screen');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const WINS = [
  { hwnd: 1, title: 'Claude', process: 'claude.exe', active: true, minimized: false, rect: [0, 0, 1000, 800], private: false },
  { hwnd: 2, title: 'Sign in - Claude - Google Chrome', process: 'chrome.exe', active: false, rect: [0, 0, 800, 600], private: false },
  { hwnd: 3, title: 'Mergen OS — Command Center', process: 'msedge.exe', active: false, rect: [100, 50, 1200, 900], private: false },
  { hwnd: 4, title: 'Kasa', process: 'KeePass.exe', active: false, rect: [0, 0, 500, 400], private: true },
  { hwnd: 5, title: 'Belge 1 - Not Defteri', process: 'notepad.exe', rect: [0, 0, 1, 1] }, { hwnd: 6, title: 'Belge 2 - Not Defteri', process: 'notepad.exe', rect: [0, 0, 1, 1] },
  { hwnd: 7, title: 'Rapor - Word', process: 'winword.exe' }, { hwnd: 8, title: 'Rapor - Excel', process: 'excel.exe' },
];
const NODES = [{ n: 1, role: 'Window', name: 'Claude', depth: 0 }, { n: 2, role: 'Button', name: 'New', depth: 1, actionable: true, enabled: true }, { n: 3, role: 'Edit', name: 'Mesaj', value: 'merhaba', depth: 1, actionable: true }];
function fakeExec(tree) { const calls = []; const fn = (file, args, opts, cb) => { const req = JSON.parse(args[args.length - 1]); calls.push(req);
  const out = req.action === 'windows' ? { ok: true, windows: WINS } : req.action === 'tree' ? (tree && tree(req)) || { ok: true, hwnd: req.hwnd, title: 'Claude', process: 'claude.exe', rect: [0, 0, 1000, 800], nodes: NODES, truncated: false } : { ok: true, hwnd: req.hwnd };
  cb(null, JSON.stringify(out)); }; fn.calls = calls; return fn; }
const deps = ex => ({ exec: ex, py: process.execPath, script: __filename });

test('pencere secimi: bos = etkin, surec adi tam eslesme baslik icerigine ustun, Turkce ek, ayni uygulama, belirsizlik', () => {
  assert.equal(S.pickWindow('', WINS).win.hwnd, 1);
  assert.equal(S.pickWindow('claude', WINS).win.hwnd, 1, 'claude.exe, Chrome basligindaki "Claude"dan once');
  assert.equal(S.pickWindow("Claude'un", WINS).win.hwnd, 1);
  assert.equal(S.pickWindow('mergen os', WINS).win.hwnd, 3);
  assert.equal(S.pickWindow('not defteri', WINS).win.hwnd, 5, 'ayni uygulamanin pencereleri belirsiz sayilmaz');
  assert.equal(S.pickWindow('rapor', WINS).ambiguous.length, 2);
  assert.equal(S.pickWindow('yok', WINS).none, true);
});

test('okuma: agac metni [n] numarali, deger gorunur, goruntu cihazdan cikmaz; anlik goruntu 3. adim icin tutulur', async () => {
  const ex = fakeExec(); const r = await S.read({ window: 'claude' }, {}, deps(ex));
  assert.equal(r.source, 'tree'); assert.equal(r.imageLeftDevice, false); assert.equal(r.elements, 3); assert.equal(r.actionable, 2);
  assert.match(r.text, /^Pencere: Claude \(claude\.exe\)/); assert.match(r.text, /\[2\] Button 'New'/); assert.match(r.text, /\[3\] Edit 'Mesaj' = merhaba/);
  assert.deepEqual(ex.calls.map(c => c.action), ['windows', 'tree']); assert.equal(ex.calls[1].hwnd, 1);
  assert.equal(S.snapshot().hwnd, 1); assert.equal(S.snapshot(Date.now() + S.LIMITS.snapshotMs + 1), null);
});

test('gizlilik: ozel pencere okunmaz; ekrandaki gizli deger redakte edilir', async () => {
  await assert.rejects(() => S.read({ window: 'keepass' }, {}, deps(fakeExec())), e => e.code === 'WINDOW_PRIVATE');
  const key = 'sk-' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8s9T0';
  const ex = fakeExec(() => ({ ok: true, hwnd: 1, title: 'Claude', process: 'claude.exe', nodes: [{ n: 1, role: 'Edit', name: 'Anahtar', value: key, depth: 0, actionable: true }] }));
  const r = await S.read({ window: 'claude' }, {}, deps(ex)); assert.equal(r.secretRedacted, true); assert.ok(!r.text.includes(key));
  assert.match(src('sidecars/ui_read.py'), /'\(gizli\)' if pw else/); assert.match(src('sidecars/ui_read.py'), /PRIVATE_PROCS = \{'1password\.exe', 'keepass\.exe'/);
});

test('zayif agacta yerel OCR (pencere bolgesi); ocr kipinde OCR yoksa acik hata', async () => {
  const ex = fakeExec(() => ({ ok: true, hwnd: 3, title: 'Oyun', process: 'msedge.exe', nodes: [{ n: 1, role: 'Window', name: 'Oyun', depth: 0 }] }));
  let region = null; const services = { desktop: { shot: async () => ({ width: 2000, height: 1000, jpeg: Buffer.from('x') }) } };
  const r = await S.read({ window: 'mergen os' }, { services }, { ...deps(ex), ocr: async (f, d, reg) => { region = reg; return { text: 'SKOR 42' }; } });
  assert.equal(r.source, 'tree+ocr'); assert.match(r.text, /<<OCR \(yerel\) metni>>\nSKOR 42/); assert.deepEqual(region, { fx: 0.05, fy: 0.05, fw: 0.6, fh: 0.9 });
  await assert.rejects(() => S.read({ window: 'mergen os', mode: 'ocr' }, {}, deps(ex)), e => e.code === 'OCR_UNAVAILABLE');
});

test('liste ve one alma; olmayan pencere acik hata verir', async () => {
  const ex = fakeExec(); const l = await S.list(deps(ex)); assert.equal(l.windows.length, WINS.length); assert.equal(l.windows[0].app, 'claude');
  const f = await S.focus('mergen os', deps(ex)); assert.equal(f.focused, true); assert.deepEqual(ex.calls.pop(), { action: 'focus', hwnd: 3 });
  await assert.rejects(() => S.focus('yokboyle', deps(ex)), e => e.code === 'WINDOW_NOT_FOUND');
});

test('baglanti: araclar kayitli, dis icerik isaretli, Hex uzmaninda; yardimci betik tiklamaz/yazmaz/aga cikmaz', () => {
  const { byName } = require('../services/core/tools'); assert.equal(byName.screen_read.risk, 'read'); assert.equal(byName.window_list.risk, 'read'); assert.equal(byName.window_focus.risk, 'internal');
  assert.match(src('services/core/guard.js'), /'notifications_read', 'screen_read', 'window_list'(\]\);|, )/);   // sonrasina eklenebilir (winget: program_info)
  assert.ok(src('services/crew.js').includes("'window_list', 'screen_read', 'window_focus'"));
  const py = src('sidecars/ui_read.py').replace(/"""[\s\S]*?"""/, '');
  assert.doesNotMatch(py, /subprocess|os\.system|urllib|socket|mouse_event|SendInput|Invoke\(|SetValue|open\(/);
  assert.equal((py.match(/keybd_event/g) || []).length, 2, 'yalniz one alma kilidi icin ALT bas-birak');
});
