// Kalici hedef (/goal, goals/1, vizyon #12): modelsiz komutlar, yalniz insan kanali hedef acar, mevcut zamanlayici turunda adim,
// onay bekleyen adimda bekleme, adim/maliyet/yas sinirlari, GOAL_DONE / GOAL_STUCK, kill switch ve sessiz saat. Gecici DB; LLM yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db } = require('../services/core/db');
require('../services/core/agent'); require('../services/core/guard');
const G = require('../services/operator/goals');

const reset = () => db.exec("UPDATE goals SET status='cancelled' WHERE status='active'");
const deps = (agent, extra = {}) => ({ agent, notify: t => (extra.told || []).push(t), killed: () => false, quiet: () => false, idle: () => true, costOf: () => 0.01, ...extra });
const fakeAgent = replies => { const calls = []; return { calls, async handle(text, opts) { calls.push({ text, opts }); const r = replies.shift() || { reply: 'adim yapildi' }; return { pending: [], ...r }; } }; };

test('komut ayristirma: /goal <hedef>, durum, iptal (Turkce/Ingilizce), /hedef; komut olmayan metin null', () => {
  assert.deepEqual(G.parseCommand('/goal Bu hafta 3 video çıkar'), { cmd: 'create', text: 'Bu hafta 3 video çıkar', en: false });
  assert.deepEqual(G.parseCommand('/goal publish three videos this week'), { cmd: 'create', text: 'publish three videos this week', en: true });
  assert.equal(G.parseCommand('/goal durum').cmd, 'status'); assert.equal(G.parseCommand('/goal status 4').id, 4);
  assert.deepEqual([G.parseCommand('/goal iptal #2').cmd, G.parseCommand('/goal iptal #2').id], ['cancel', 2]);
  assert.equal(G.parseCommand('/hedef cancel').cmd, 'cancel'); assert.equal(G.parseCommand('/goal').cmd, 'status');
  assert.equal(G.parseCommand('goal: video'), null); assert.equal(G.parseCommand('/goals x'), null);
});

test('ajan: /goal model cagirmadan hedef acar; otonom kanal acamaz; en cok 3 etkin; gizli deger reddedilir', async () => {
  reset(); const Agent = require('../services/core/agent');
  const a = new Agent({ llm: { chat: async () => { throw new Error('model cagrilmamali'); } }, eventBus: bus(), services: {} });
  const r = await a.handle('/goal Bu hafta kanal için 3 video çıkar');
  assert.equal(r.command, 'goal'); assert.match(r.reply, /numaralı hedef kaydedildi/);
  for (const ch of ['workflow', 'mcp', 'openai', 'goal']) assert.match((await a.handle('/goal başka bir hedef yazısı', { channel: ch })).reply, /yalnız siz başlatabilirsiniz/, ch);
  assert.equal(G.create('ikinci hedef metni').ok, true); assert.equal(G.create('ucuncu hedef metni').ok, true);
  assert.equal(G.create('dorduncu hedef metni').error, 'GOAL_TOO_MANY');
  reset(); assert.equal(G.create('token ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8' + ' ile repo ac').error, 'GOAL_SECRET');
  assert.match((await a.handle('/goal durum')).reply, /Etkin hedefler \(0\/3\)/);
});

test('zamanlayici turu: adim ajan yolundan goal kanaliyla; onay bekleyen adimda bekler; karar gelince surer; GOAL_DONE ile biter', async () => {
  reset(); const now = Date.now(); const id = G.create('Hafta sonu için bir video fikri seç ve taslağını hazırla', { now: now - 120e3 }).id;
  const ap = Number(db.prepare("INSERT INTO approvals(tool,args,reason,channel) VALUES ('studio_create','{}','test','goal')").run().lastInsertRowid);
  const ag = fakeAgent([{ reply: 'Fikri seçtim, taslak için onay istedim.', pending: [{ id: ap, tool: 'studio_create' }] }, { reply: 'GOAL_DONE\nTaslak hazır.' }]);
  const told = [];
  let t = await G.tick(deps(ag, { now, told }));
  assert.equal(t.ran, 1); assert.equal(ag.calls[0].opts.channel, 'goal'); assert.equal(ag.calls[0].opts.persist, false); assert.match(ag.calls[0].text, /\[Kalıcı hedef #\d+, adım 1\/12\]/);
  assert.match(told[0], /onay bekliyor \(#\d+\)/);
  t = await G.tick(deps(ag, { now: now + 3600e3, told })); assert.equal(t.ran, 0, 'onay beklerken adim yok'); assert.equal(ag.calls.length, 1);
  db.prepare("UPDATE approvals SET status='approved' WHERE id=?").run(ap);
  t = await G.tick(deps(ag, { now: now + 2 * 3600e3, told })); assert.equal(t.ran, 1); assert.match(ag.calls[1].text, /Önceki adımlar:\n- \[onay bekliyor #\d+\] Fikri seçtim/);
  const g = G.get(id); assert.deepEqual([g.status, g.steps], ['done', 2]); assert.ok(Math.abs(g.cost_usd - 0.02) < 1e-9);
  assert.match(told[told.length - 1], /tamamlandı/);
  assert.match(G.statusText(id), /\[tamam\]/);
});

test('sinirlar: adim, maliyet, yas; GOAL_STUCK; adimlar arasi bekleme; kill switch, sessiz saat ve mesgul is seridi adim yaptirmaz', async () => {
  reset(); const now = Date.now();
  const a = G.create('adım sınırı denenen hedef', { maxSteps: 1, now: now - 120e3 }).id; const ag = fakeAgent([{ reply: 'bir adım' }]);
  assert.equal((await G.tick(deps(ag, { now }))).id, a);
  assert.equal((await G.tick(deps(ag, { now: now + 1 }))).ran, 0, 'adimlar arasi en az 10 dk'); assert.equal(G.get(a).status, 'stuck', 'adim siniri doldu');
  reset(); const b = G.create('maliyet sınırı denenen hedef', { maxCost: 0.01, now: now - 120e3 }).id;
  await G.tick(deps(fakeAgent([{ reply: 'pahalı adım' }]), { now, costOf: () => 0.5 }));
  await G.tick(deps(fakeAgent([]), { now: now + 3600e3 })); assert.match(G.get(b).note, /maliyet sınırı/);
  reset(); const c = G.create('takılacak hedef metni', { now: now - 120e3 }).id;
  await G.tick(deps(fakeAgent([{ reply: 'GOAL_STUCK: YouTube bağlı değil' }]), { now })); assert.deepEqual([G.get(c).status, G.get(c).note], ['stuck', 'YouTube bağlı değil']);
  reset(); const d = G.create('eski hedef metni', { now: now - 8 * 864e5 }).id; await G.tick(deps(fakeAgent([]), { now })); assert.match(G.get(d).note, /7 günde bitmedi/);
  reset(); G.create('bekleyen hedef metni', { now: now - 120e3 }); const ag2 = fakeAgent([]);
  assert.equal((await G.tick(deps(ag2, { now, killed: () => true }))).reason, 'killed');
  assert.equal((await G.tick(deps(ag2, { now, quiet: () => true }))).reason, 'wait');
  assert.equal((await G.tick(deps(ag2, { now, idle: () => false }))).reason, 'wait');
  assert.equal(ag2.calls.length, 0);
  const r = G.command(G.parseCommand('/goal iptal')); assert.match(r, /iptal edildi/); assert.equal(G.active().length, 0);
});

test('baglanti: zamanlayici turu hedefleri cagirir; goal kanali otonom; ozellik dokumunde', () => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(src('services/core/scheduler.js'), /require\('\.\.\/operator\/goals'\)\.tick\(/);
  assert.ok(require('../services/core/guard').AUTONOMOUS_CHANNELS.has('goal'));
  assert.ok(require('../services/core/capabilities').FEATURES.some(f => f.id === 'goals'));
});

test('goals: /goal ile Turkce harfsiz Turkce hedef Turkce yanit alir; Ingilizce hedef Ingilizce (canli deneme 2026-11-09)', () => {
  const G = require('../services/operator/goals.js');
  assert.strictEqual(G.parseCommand('/goal bu hafta 3 not yaz').en, false);
  assert.strictEqual(G.parseCommand('/goal publish 3 videos this week').en, true);
  assert.strictEqual(G.parseCommand('/hedef bu hafta 3 video').en, false);
});
