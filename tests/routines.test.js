// Rutinler (2026-10-19): model cagrilmadan K0 adimlari; onay gereken adim calismaz. Gecici DB; gercek uygulama acilmaz.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../services/core/db');
const R = require('../services/operator/routines');
const { byName } = require('../services/core/tools');

test('rutin kurulur: schedules satiri, onek ve dogrulanmis adimlar; izinsiz arac reddedilir', () => {
  const out = R.create({ name: 'Sabah acilisi', daily_at: '09:00', steps: [{ tool: 'app_open', args: { app: 'Spotify' } }, { tool: 'open_url', args: { query: 'lofi' } }] });
  assert.match(out, /Rutin #\d+ "Sabah acilisi" kuruldu/);
  const row = db.prepare("SELECT * FROM schedules WHERE name='Sabah acilisi'").get();
  assert.ok(R.isRoutine(row)); assert.equal(R.parse(row.prompt).length, 2); assert.equal(row.daily_at, '09:00');
  assert.throws(() => R.create({ name: 'x', daily_at: '09:00', steps: [{ tool: 'run_powershell', args: { command: 'dir' } }] }), /yalniz app_open/);
  assert.throws(() => R.create({ name: 'x', daily_at: '9', steps: [{ tool: 'app_open' }] }), /SS:DD/);
  assert.throws(() => R.create({ name: 'x', daily_at: '09:00', steps: [{ tool: 'app_open' }] }, { channel: 'workflow' }), /Zamanlanmis/);
  assert.match(R.create({ name: 'Sabah acilisi', daily_at: '10:00', steps: [{ tool: 'app_open' }] }), /zaten var/);
  assert.ok(byName.routine_create, 'arac kayitli');
  const parsed = R.fromSentence("Her akşam 8'de Spotify'ı ve VS Code'u aç, https://github.com adresini aç ve müziği başlat");
  assert.equal(parsed.daily_at, '20:00');
  assert.deepEqual(parsed.steps.map(s => s.tool), ['app_open', 'app_open', 'open_url', 'media_control']);
  const out2 = R.create({ sentence: "Her sabah 08:30'da Notepad'i ve Discord'u aç, YouTube'da lofi aç" });
  assert.match(out2, /her gun 08:30, 3 adim/);
});

test('calistirma: yalniz read/internal adim calisir; onayli ya da izinsiz adim atlanir', async () => {
  const ran = [];
  const fake = { app_open: { risk: 'internal' }, open_url: { risk: () => 'external' }, media_control: { risk: 'internal' } };
  const s = { id: 1, name: 't', prompt: R.PREFIX + JSON.stringify({ steps: [{ tool: 'app_open', args: { app: 'X' } }, { tool: 'open_url', args: { url: 'https://example.invalid' } }, { tool: 'run_powershell', args: {} }] }) };
  const lines = await R.run(s, { byName: fake, risk: (t, a) => t.risk(a), runTool: async (n, a) => { ran.push(n); return 'ok'; } });
  assert.deepEqual(ran, ['app_open']);
  assert.match(lines[1], /onay gerektiriyor/); assert.match(lines[2], /izinli degil/);
});

test('zamanlayici rutini model cagirmadan calistirir (agent.handle cagrilmaz)', async () => {
  const { fmt } = require('../services/core/schedule-utils');
  db.prepare('INSERT INTO schedules(name,prompt,daily_at,every_minutes,next_run,enabled) VALUES (?,?,?,?,?,1)').run('Rutin sinama', R.PREFIX + JSON.stringify({ steps: [{ tool: 'app_open', args: { app: 'X' } }] }), '08:00', null, fmt(new Date(Date.now() - 60000)));
  const ran = [], notes = [];
  const Scheduler = require('../services/core/scheduler');
  const sc = new Scheduler({ eventBus: bus(), agent: { services: {}, handle: async () => { throw new Error('model cagrilmamali'); }, runTool: async n => { ran.push(n); return 'acildi'; } } });
  sc.notify = m => notes.push(m);
  // Yalniz bu satir vadeli kalsin: digerlerini ileri tarihe al
  db.prepare("UPDATE schedules SET next_run='2999-01-01 00:00:00' WHERE name<>'Rutin sinama'").run();
  await sc.tick();
  assert.deepEqual(ran, ['app_open']); assert.match(notes[0] || '', /Rutin sinama[\s\S]*✓ app_open/);
});

test('X3 Izle ve Ogren (Watch-Me-Once) ve X5 Canli Toplanti/Video Copilot (copilotWhisper): modelsiz K0 makro derleme ve yerel bilgi fisi', () => {
  const sw = R.startWatch({ durationSec: 30, name: 'Aksam Calisma', daily_at: '21:00' });
  assert.equal(sw.active, true);
  R.recordWatchEvent({ app: 'Code.exe', title: 'app.js - mergen-os - Visual Studio Code' });
  R.recordWatchEvent({ app: 'chrome.exe', title: 'Bank Login Password' }); // hassas pencere atlanir
  R.recordWatchEvent({ app: 'Spotify.exe', title: 'Spotify Premium' });
  R.recordWatchEvent({ url: 'https://news.ycombinator.com' });
  R.recordWatchEvent({ mediaAction: 'play_pause' });
  const stopped = R.stopWatch({ save: true });
  assert.equal(stopped.ok, true);
  assert.equal(stopped.saved, true);
  assert.deepEqual(stopped.steps.map(s => s.tool), ['app_open', 'app_open', 'open_url', 'media_control']);
  assert.equal(stopped.steps[0].args.app, 'VS Code');
  assert.equal(stopped.steps[1].args.app, 'Spotify');
  assert.match(stopped.message, /Rutin #\d+ "Aksam Calisma" kuruldu/);

  const RC = require('../services/hud/routes-companion');
  const w = RC.copilotWhisper(
    { text: 'Sozlesmedeki odeme vadesi 30 is gunu olarak belirlendi' },
    {
      filesAsk: () => ({ mode: 'concept', matches: [{ path: 'C:\\Belgeler\\sozlesme-v2.pdf', snippet: 'Madde 4: Teslim ve odeme vadesi 30 is gunudur.' }] }),
      mindRecall: () => [{ id: 7, content: 'Musteri vade tercihi 30 gun.', sensitivity: 'normal' }],
    }
  );
  assert.equal(w.status, 200);
  assert.equal(w.json.sentToCloud, false);
  assert.equal(w.json.cards.length, 2);
  assert.equal(w.json.cards[0].source, 'sozlesme-v2.pdf');
  assert.equal(w.json.cards[1].kind, 'memory');
});
