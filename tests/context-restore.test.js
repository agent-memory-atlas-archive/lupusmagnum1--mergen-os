// Mergen OS - Baglam isinlama (3. liste A, 2026-10-23): ayak izinden son calisma oturumu, centik onerisi ve K0 geri kurma.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const CR = require('../services/operator/context-restore');

const at = (h, m) => `2026-10-23 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
const ring = [
  { ts: at(15, 40), app: 'Code', title: 'app.js - mergen-os - Visual Studio Code', file: 'app.js', project: 'mergen-os', dwellCount: 6, lastTs: at(16, 10) },
  { ts: at(15, 55), app: 'chrome', title: 'Node test runner - Google Chrome', dwellCount: 2, lastTs: at(16, 5) },
  { ts: at(16, 0), app: 'pythonw', title: 'Mergen centik', dwellCount: 9 },
  { ts: at(16, 2), app: 'Code', title: '[gizli]', dwellCount: 3 },
  { ts: at(13, 0), app: 'WINWORD', title: 'rapor.docx - Word', file: 'rapor.docx', dwellCount: 20, lastTs: at(14, 0) },   // 2 saat once: ayri oturum
  { ts: at(17, 0), app: 'Spotify', title: 'Spotify', dwellCount: 1 },                                                       // aradan sonra: sayilmaz
].reverse();

test('son oturum: aradan onceki pencereler; 30 dk boslukta ve gizli/kendi pencerede durur; en uzun kalinan once', () => {
  const s = CR.lastSession({ before: new Date(at(16, 30).replace(' ', 'T') + 'Z'), ring });
  assert.deepEqual(s.windows.map(w => w.app), ['Code', 'chrome']);
  assert.equal(s.windows[0].file, 'app.js');
  assert.equal(CR.lastSession({ before: new Date('2026-10-23T12:00:00Z'), ring }), null, 'oncesinde iz yoksa null');
  assert.equal(CR.lastSession({ before: new Date(at(16, 30).replace(' ', 'T') + 'Z'), ring: [] }), null);
});

test('oneri: kisa ozet ve tiklaninca gidecek sabit istek; bos oturumda null', () => {
  const o = CR.offer({ before: new Date(at(16, 30).replace(' ', 'T') + 'Z'), ring });
  assert.match(o.what, /Code — app\.js/); assert.match(o.prompt, /time_machine action=restore/);
  assert.equal(CR.offer({ ring: [] }), null);
});

test('geri kurma: acik pencere one gelir, kapanan uygulama acilir, tarayici sekmesi uydurulmaz; test modu kapisi gecer', async () => {
  const opened = [];
  const deps = { screen: { focus: async q => ({ focused: /Chrome/.test(q) }) }, daily: { appOpenAny: async n => { opened.push(n); return { ok: true }; } } };
  const r = await CR.restore({ before: new Date(at(16, 30).replace(' ', 'T') + 'Z'), ring, deps });
  assert.equal(r.restored, 2); assert.deepEqual(opened, ['Code']);
  assert.equal(r.windows.find(w => w.app === 'chrome').done, 'focused');
  const r2 = await CR.restore({ before: new Date(at(16, 30).replace(' ', 'T') + 'Z'), ring, deps: { screen: { focus: async () => ({ focused: false }) }, daily: deps.daily } });
  assert.equal(r2.windows.find(w => w.app === 'chrome').done, 'not_reopened');
  const tm = Object.assign(new Error('x'), { code: 'TEST_MODE' });
  await assert.rejects(CR.restore({ before: new Date(at(16, 30).replace(' ', 'T') + 'Z'), ring, deps: { screen: { focus: async () => { throw tm; } }, daily: deps.daily } }), /x/);
});

test('arac: time_machine restore yalniz action ile; risk internal (onaysiz K0), varsayilan okuma', () => {
  const t = require('../services/core/tools').byName.time_machine;
  assert.equal(t.risk({}, { action: 'restore' }), 'internal'); assert.equal(t.risk({}, {}), 'read');
  assert.deepEqual(t.parameters.properties.action.enum, ['recall', 'restore', 'park', 'find']);
});

test('siz yokken ucu: resume alani HUD dilinde metin + istek tasir', () => {
  const RC = require('../services/hud/routes-companion');
  const r = RC.away({}, '2026-10-23 16:30:00');
  assert.equal(r.status, 200); assert.ok('resume' in r.json);
  assert.match(RC.tr('resume', 'en', { what: 'Code — app.js' }), /Where you left off: Code — app\.js/);
});

test('masayi topla: acik pencereler kaydedilir (ozel/parola/Mergen haric, kapatilmaz); ertesi geri kurma once parki kullanir, bir kez', async () => {
  const wins = [{ process: 'Code.exe', title: 'app.js - mergen-os' }, { process: 'chrome.exe', title: 'Bitwarden Web Vault' }, { process: 'msedge.exe', title: 'Haber', private: true }, { process: 'pythonw.exe', title: 'Mergen' }, { process: 'WINWORD.EXE', title: 'rapor.docx - Word' }];
  const eve = new Date('2026-10-23T21:30:00');
  const p = await CR.park({ now: eve, deps: { screen: { windows: async () => wins } } });
  assert.equal(p.parked, 2); assert.match(p.note, /kapatılmadı/);
  const morning = new Date('2026-10-24T08:30:00');
  assert.match(CR.offer({ before: morning, ring: [] }).what, /^park ettiğin masa: Code — app\.js/);
  const opened = [];
  const r = await CR.restore({ before: morning, ring: [], deps: { screen: { focus: async () => ({ focused: false }) }, daily: { appOpenAny: async n => { opened.push(n); return {}; } } } });
  assert.equal(r.parked, true); assert.deepEqual(opened, ['Code', 'WINWORD']);
  assert.equal(CR.parked({ before: morning }), null, 'park bir kez geri kurulur');
  assert.equal(CR.parked({ before: new Date('2026-10-25T12:00:00') }), null);
  const t = require('../services/core/tools').byName.time_machine; assert.equal(t.risk({}, { action: 'park' }), 'internal');
  const n = require('../services/operator/proactive').nudges({ now: new Date('2026-10-24T21:10:00') }).find(x => x.id.startsWith('park:'));
  assert.ok(n && /time_machine action=park/.test(n.prompt));
});
