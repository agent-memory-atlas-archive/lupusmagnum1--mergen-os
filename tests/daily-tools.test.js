// Gunluk araclar (daily-tools/1): hatirlatici, not, yapilacaklar, dosya bulma, program/pencere, gune basla. Sahte depo; gercek program acilmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const D = require('../services/operator/daily-tools');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
const mem = () => { const m = {}; return { get: k => (m[k] === undefined ? null : JSON.parse(JSON.stringify(m[k]))), put: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, m }; };
const NOW = new Date(2026, 9, 11, 14, 0, 0);

test('hatirlatici: dakika, saat ve tarih bicimleri; gecmis ve gecersiz zaman reddedilir; zamani gelen bir kez doner', () => {
  D.useStore(mem()); try {
    assert.equal(D.parseWhen({ inMinutes: 20 }, NOW).getTime(), NOW.getTime() + 20 * 60000); assert.equal(D.parseWhen({ at: '14:30' }, NOW).getHours(), 14); assert.equal(D.parseWhen({ at: '09:00' }, NOW).getDate(), 12, 'gecmis saat yarina kurulur');
    assert.equal(D.parseWhen({ at: '2026-10-12 09:15' }, NOW).toISOString(), new Date(2026, 9, 12, 9, 15).toISOString());
    for (const a of [{}, { inMinutes: 0 }, { inMinutes: -5 }, { inMinutes: 'x' }, { at: '25:00' }, { at: '12:99' }, { at: '2026-10-10 09:00' }, { at: '2026-13-01 09:00' }, { at: '2030-01-01 09:00' }, { at: 'yarin' }]) assert.equal(code(() => D.parseWhen(a, NOW)), 'REMINDER_TIME_INVALID', JSON.stringify(a));
    const r = D.reminderSet({ text: '  Çayı  demle ', inMinutes: 20 }, { now: NOW }); assert.deepEqual([r.id, r.text, r.inMinutes], [1, 'Çayı demle', 20]); D.reminderSet({ text: 'Toplantı', at: '16:00' }, { now: NOW });
    assert.equal(code(() => D.reminderSet({ text: '', inMinutes: 5 }, { now: NOW })), 'REMINDER_TEXT_REQUIRED'); assert.equal(code(() => D.reminderSet({ text: 'anahtar ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8', inMinutes: 5 }, { now: NOW })), 'DAILY_SECRET_REJECTED');
    assert.deepEqual(D.reminderList().map(x => x.text), ['Çayı demle', 'Toplantı']); assert.deepEqual(D.due(new Date(NOW.getTime() + 19 * 60000)), []);
    const hit = D.due(new Date(NOW.getTime() + 21 * 60000)); assert.deepEqual(hit.map(x => x.text), ['Çayı demle']); assert.deepEqual(D.due(new Date(NOW.getTime() + 22 * 60000)), [], 'ayni hatirlatici ikinci kez donmez');
    assert.equal(D.reminderCancel(2).cancelled, 2); assert.equal(code(() => D.reminderCancel(2)), 'REMINDER_UNKNOWN'); assert.deepEqual(D.reminderList(), []);
    const ev = []; const bus = { emit: (e, d) => ev.push([e, d]) }; assert.equal(D.start({}), false, 'olay yolu yoksa baslamaz'); assert.equal(D.start({ eventBus: bus, intervalMs: 999999 }), true); assert.equal(D.start({ eventBus: bus }), false, 'tek zamanlayici'); D.stop();
  } finally { D.stop(); D.useStore(null); }
});

test('not ve yapilacaklar: ekleme, arama, tamamlama (id ya da metin), belirsiz eslesme; gizli deger reddedilir', () => {
  D.useStore(mem()); try {
    D.noteAdd('Kanal adı fikri: Mergen Explains', { now: NOW }); D.noteAdd('Dişçi randevusu salı', { now: NOW }); assert.deepEqual(D.noteList({ q: 'KANAL' }).map(n => n.id), [1]); assert.equal(D.noteList().length, 2); assert.equal(D.noteList()[0].id, 2, 'en yeni basta');
    assert.equal(code(() => D.noteAdd(' ')), 'NOTE_TEXT_REQUIRED'); assert.equal(code(() => D.noteAdd('sifre: sk-' + 'A'.repeat(48))), 'DAILY_SECRET_REJECTED');
    assert.equal(D.todoAdd('Faturayı öde', { now: NOW }).open, 1); D.todoAdd('Videoyu izle', { now: NOW }); D.todoAdd('Videoyu yükle', { now: NOW });
    assert.equal(D.todoDone('fatura', { now: NOW }).open, 2); assert.equal(code(() => D.todoDone('video')), 'TODO_AMBIGUOUS'); assert.equal(D.todoDone('2').text, 'Videoyu izle'); assert.equal(code(() => D.todoDone('yok')), 'TODO_UNKNOWN'); assert.equal(code(() => D.todoDone('1')), 'TODO_UNKNOWN', 'tamamlanan yeniden tamamlanmaz');
    const l = D.todoList({ all: true }); assert.deepEqual(l.open.map(x => x.text), ['Videoyu yükle']); assert.equal(l.doneCount, 2); assert.equal(l.done.length, 2);
    // Centik checkbox toggle + X sure sonra kendiliginden silinme (TODO_PURGE_MS)
    const tg1 = D.todoToggle(3, { now: NOW }); assert.equal(tg1.done, true); assert.ok(tg1.purgeInSec > 0);
    const tg2 = D.todoToggle(3, { now: NOW }); assert.equal(tg2.done, false); assert.equal(tg2.purgeInSec, null);
    D.todoToggle(3, { now: NOW });
    const before = D.todoList({ all: true, now: new Date(NOW.getTime() + 60000), purgeMs: 300000 });
    assert.ok(before.done.some(x => x.id === 3), 'suresi dolmadan silinmez');
    const after = D.todoList({ all: true, now: new Date(NOW.getTime() + 301000), purgeMs: 300000 });
    assert.ok(!after.done.some(x => x.id === 3), 'X sure gecince tamamlanan maddeler kendiliginden silinir');
  } finally { D.useStore(null); }
});

test('dosya bulma: yalniz secilen klasorlerde ad, tur ve tarih; icerik okunmaz; gizli ve sistem klasorleri atlanir', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mg-find-'))); const mk = (rel, days = 0) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, 'gizli icerik'); const t = (NOW.getTime() - days * 864e5) / 1000; fs.utimesSync(p, t, t); };
  mk('Sözleşme Kira 2026.pdf', 2); mk('alt/kira-makbuzu.PDF', 40); mk('alt/rapor.docx', 1); mk('node_modules/kira.pdf'); mk('.gizli/kira.pdf'); mk('vault/kira.pdf');
  D.useStore(mem()); try {
    const r = D.fileFind({ query: 'KİRA', ext: 'pdf' }, { folders: [root], now: NOW }); assert.deepEqual(r.results.map(x => x.name), ['Sözleşme Kira 2026.pdf', 'kira-makbuzu.PDF'], 'en yeni basta; atlanan klasorler yok'); assert.equal(r.total, 2); assert.ok(!JSON.stringify(r).includes('gizli icerik'));
    assert.deepEqual(D.fileFind({ query: 'kira', days: 7 }, { folders: [root], now: NOW }).results.map(x => x.name), ['Sözleşme Kira 2026.pdf']); assert.equal(D.fileFind({ ext: 'docx' }, { folders: [root], now: NOW }).total, 1);
    for (const [a, c] of [[{}, 'FIND_QUERY_REQUIRED'], [{ query: 'a' }, 'FIND_QUERY_REQUIRED'], [{ query: 'kira', ext: '../x' }, 'FIND_EXT_INVALID'], [{ query: 'kira', days: 0 }, 'FIND_DAYS_INVALID']]) assert.equal(code(() => D.fileFind(a, { folders: [root], now: NOW })), c, JSON.stringify(a));
    assert.equal(code(() => D.setFindFolders([])), 'FIND_FOLDERS_INVALID'); assert.equal(code(() => D.setFindFolders([path.join(root, 'vault')])), 'FIND_FOLDER_REJECTED'); assert.deepEqual(D.setFindFolders([root]).folders, [root]); assert.deepEqual(D.findFolders(), [root]);
  } finally { D.useStore(null); }
  const js = src('services/operator/daily-tools.js'); const fn = js.slice(js.indexOf('function fileFind('), js.indexOf('// ---------- program ve pencere')); assert.doesNotMatch(fn, /readFileSync|createReadStream|writeFile|unlink|rmSync/, 'dosya icerigi okunmaz, hicbir sey yazilmaz');
});

test('program ve pencere: yalniz sabit liste; kullanici metni komuta girmez; test modunda calismaz', () => {
  assert.equal(D.resolveApp('Chrome'), 'chrome'); assert.equal(D.resolveApp('not defteri'), 'notepad'); assert.equal(D.resolveApp('HESAP MAKİNESİ'), 'calculator'); assert.equal(D.resolveApp('hud'), 'mergen');
  for (const bad of ['powershell', 'cmd', 'regedit', 'chrome & calc', 'C:\\x.exe', '', null]) assert.equal(D.resolveApp(bad), null, String(bad));
  const calls = []; const exec = (bin, args) => calls.push([bin, args]);
  assert.equal(code(() => D.appOpen('regedit', { exec })), 'APP_NOT_ALLOWED'); assert.equal(code(() => D.windowControl('format_c', { exec })), 'WINDOW_ACTION_INVALID'); assert.equal(code(() => D.windowControl('__proto__', { exec })), 'WINDOW_ACTION_INVALID');
  assert.equal(calls.length, 0, 'izinsiz adla hicbir sey calismaz'); const blocked = require('../services/core/safety').blocked('program acma');
  if (blocked) { assert.equal(code(() => D.appOpen('chrome', { exec })), 'DAILY_TEST_MODE'); assert.equal(calls.length, 0); }
  else { assert.deepEqual(D.appOpen('Google Chrome', { exec }), { opened: 'chrome' }); assert.deepEqual(calls[0].slice(0, 2), ['cmd.exe', ['/c', 'start', '', 'chrome']]); assert.deepEqual(D.windowControl('lock', { exec, py: 'py.exe' }), { done: 'lock' }); assert.equal(calls[1][0], 'py.exe'); assert.deepEqual(calls[1][1].slice(0, 1).concat(calls[1][1][2]), ['-u', 'lock']); assert.match(calls[1][1][1], /desk_ctl\.py$/); assert.equal(code(() => D.windowControl('mute', { exec, py: 'py.exe' })), 'WINDOW_ACTION_INVALID', 'ses komutlari media_control aracina tasindi'); }
  const g = src('services/operator/daily-tools.js'); assert.ok(g.includes("gate('program acma');") && g.includes("gate('pencere komutu');"), 'test modu ve kill switch her cagrida denetlenir'); assert.ok(g.includes("if (safety.blocked(what)) throw fail('DAILY_TEST_MODE')"));
  const js = src('services/operator/daily-tools.js'); assert.ok(js.includes("exec('cmd.exe', ['/c', 'start', '', APPS[k]]"), 'komuta yalniz listedeki sabit deger girer'); assert.ok(js.includes("exec(py, ['-u', DESK_SCRIPT, action]")); assert.doesNotMatch(js, /['"]powershell(\.exe)?['"]/i, 'gunluk araclarda PowerShell kalmadi'); assert.doesNotMatch(js, /shell:\s*true|exec\(`|\$\{name\}|\$\{action\}/);
  assert.deepEqual(D.WINDOW, ['minimize_all', 'restore_all', 'lock']); const dpy = src('sidecars/desk_ctl.py').split('\n').filter(l => !l.trim().startsWith('#')).join('\n'); for (const bad of ['powershell', 'subprocess', 'os.system', 'urllib', 'socket', 'open(']) assert.ok(!dpy.toLowerCase().includes(bad), bad);
});

test('gune basla ve baglantilar: toplu ozet yalniz okur; araclar atanmis; hatirlatici olayi HUD da gosterilir', async () => {
  D.useStore(mem()); try { D.todoAdd('Faturayı öde', { now: NOW }); D.reminderSet({ text: 'Toplantı', at: '16:00' }, { now: NOW }); D.reminderSet({ text: 'Yarınki iş', at: '2026-10-12 10:00' }, { now: NOW });
    const T = { weather: { run: async a => ({ place: a.place, now: { temperatureC: 18 } }) }, news_headlines: { run: async () => Array.from({ length: 9 }, (_, i) => ({ title: 'Başlık ' + i, source: 's', link: 'x' })) } };
    const r = await D.dayStart({ place: 'Denizli' }, { tools: T, now: NOW }); assert.equal(r.weather.place, 'Denizli'); assert.equal(r.headlines.length, 5); assert.deepEqual(Object.keys(r.headlines[0]), ['title', 'source']); assert.deepEqual(r.todos.map(t => t.text), ['Faturayı öde']); assert.deepEqual(r.reminders.map(x => x.text), ['Toplantı'], 'yalniz bugunku hatirlaticilar');
    const again = await D.dayStart({}, { tools: T, now: NOW }); assert.equal(again.weather.place, 'Denizli', 'sehir hatirlanir');
    const fresh = mem(); D.useStore(fresh); assert.match((await D.dayStart({}, { tools: T, now: NOW })).weather.note, /No home city/);
  } finally { D.useStore(null); }
  const { byName } = require('../services/core/tools'); for (const [n, risk] of [['reminder_set', 'internal'], ['reminder_list', 'read'], ['note_add', 'internal'], ['todo_done', 'internal'], ['file_find', 'read'], ['app_open', 'internal'], ['window_control', 'internal'], ['day_start', 'read']]) { assert.ok(byName[n], n); assert.equal(byName[n].risk, risk, n); }
  assert.ok(src('services/hud-server.js').includes("'reminder:due'")); assert.ok(src('apps/hud/index.html').includes("if(ev==='reminder:due'){")); assert.ok(src('app.js').includes("require('./services/operator/daily-tools').start({ eventBus })"));
});

test('yapilacaklar ve notlar yerel saati de verir (model UTC degerini yerel sanip 3 saat geri soyluyordu, 2026-11-01)', () => {
  D.useStore(mem()); try {
    const at = new Date(2026, 10, 1, 13, 3);   // yerel 13:03
    D.todoAdd('Süt al', { now: at }); D.noteAdd('Bir not', { now: at });
    assert.equal(D.todoList().open[0].local, '2026-11-01 13:03');
    assert.equal(D.noteList()[0].local, '2026-11-01 13:03');
  } finally { D.useStore(null); }
});

test('2026-11-11 canli: file_find sorgusuz, yalniz days ya da folder ile en yeni dosyalari doner', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const D = require('../services/operator/daily-tools');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-find-'));
  try {
    const now = new Date('2026-11-10T12:00:00Z');
    const mk = (n, daysAgo) => { const p = path.join(root, n); fs.writeFileSync(p, 'x'); const t = new Date(now.getTime() - daysAgo * 864e5); fs.utimesSync(p, t, t); };
    mk('eski.txt', 40); mk('orta.pdf', 5); mk('yeni.docx', 1);
    assert.deepEqual(D.fileFind({ days: 30 }, { folders: [root], now }).results.map(x => x.name), ['yeni.docx', 'orta.pdf']);
    // folder tek basina sorgu kapisini gecer; gecici klasor korunan alanda (AppData) oldugu icin klasor denetimine takilir (FIND_QUERY_REQUIRED degil)
    assert.throws(() => D.fileFind({ folder: path.join(os.homedir(), 'AppData', 'Local', 'Temp') }, { folders: [root], now }), /FIND_FOLDER_REJECTED/);
    assert.throws(() => D.fileFind({}, { folders: [root], now }), /FIND_QUERY_REQUIRED/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

require('node:test')('2026-11-11 canli tur 3: day_start kayitli sehrin ustune yazmaz', () => {
  const assert = require('node:assert'); const src = require('node:fs').readFileSync(require.resolve('../services/operator/daily-tools.js'), 'utf8');
  assert.match(src, /clean\(a\.place, 60\)\.length >= 2 && !S\(\)\.get\('homeCity'\)\) \{ try \{ S\(\)\.put\('homeCity'/);
});

require('node:test')('2026-11-11 (33) bulgu #1: "not defterini kur" turunda app_open uygulamayi acmaz ve inferDelegationRole system uzmanina yonlendirir', async () => {
  const TC = require('../services/core/turn-context');
  const Agent = require('../services/core/agent');
  assert.equal(Agent.inferDelegationRole('not defterini kur'), 'system');
  assert.equal(Agent.inferDelegationRole('7zip programını yükle'), 'system');
  assert.equal(Agent.inferDelegationRole('hatırlatıcı kur'), null);
  const calls = [];
  await assert.rejects(
    () => TC.run({ text: 'not defterini kur' }, () => D.appOpenAny('not defteri', { exec: (b, a) => calls.push([b, a]) })),
    err => err && err.code === 'APP_OPEN_NOT_INSTALL'
  );
  assert.equal(calls.length, 0, 'kurulum isteginde uygulama acilmaz');
});
