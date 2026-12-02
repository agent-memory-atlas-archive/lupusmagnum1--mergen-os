// Hafiza bakimi (kullanici karari 2026-11-05, Mercury 2-1): onem, birlestirme, eskime, eski tablo tekillestirme, /hafiza komutu. Gecici DB; LLM yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');

const { db } = require('../services/core/db');
require('../services/core/agent'); require('../services/core/guard');
db.exec('CREATE TABLE IF NOT EXISTS memories (id INTEGER PRIMARY KEY, text TEXT NOT NULL, tags TEXT DEFAULT \'\', ts TEXT DEFAULT (datetime(\'now\',\'localtime\')))');
const Mind = require('../services/core/contextual-mind');
const MM = require('../services/core/contextual-mind/memory-maintenance');
const mk = () => new Mind({ db, eventBus: bus(), testMode: false, workspace: 'mt-' + Math.random().toString(36).slice(2, 8) });

test('onem: onayli + kullanilan kayit, model cikarimindan yuksek', () => {
  const a = MM.importance({ type: 'semantic', user_confirmed: 1, use_count: 6, confidence: 1 });
  const b = MM.importance({ type: 'episodic', user_confirmed: 0, use_count: 0, confidence: 0.5 });
  assert.ok(a > b && a <= 1 && b >= 0);
});

test('birlestirme: neredeyse ayni iki kayit tek kalir, onayli olan kalir, silinmez', () => {
  const m = mk();
  const x = m.remember({ content: 'Kullanici sabah toplantilarini saat dokuzda yapmayi tercih ediyor', sourceKind: 'model' });
  const y = m.remember({ content: 'Kullanici sabah toplantilarini saat dokuzda yapmayi tercih ediyor.', sourceKind: 'user', userConfirmed: true });
  const z = m.remember({ content: 'Kullanici kahveyi sekersiz iciyor', sourceKind: 'model' });
  const r = m.maintain();
  assert.equal(r.merged, 1);
  assert.equal(m.store.getMemory(x.id).status, 'superseded');
  assert.equal(m.store.getMemory(x.id).superseded_by, y.id);
  assert.equal(m.store.getMemory(y.id).status, 'active');
  assert.equal(m.store.getMemory(z.id).status, 'active');
  assert.ok(m.store.events({ workspace: m.workspace }).some(e => e.event === 'memory:merged'));
});

test('eskime: uzun sure kullanilmayan model cikarimi stale olur; onayli ve sik kullanilan kalir', () => {
  const m = mk();
  const old = m.remember({ content: 'Kullanici bir ara kirmizi temayi denedi', sourceKind: 'model' });
  const conf = m.remember({ content: 'Kullanici Denizli Merkezefendi ilcesinde calisiyor', sourceKind: 'user', userConfirmed: true });
  const used = m.remember({ content: 'Kullanici videolarda Supertonic sesini seciyor', sourceKind: 'model' });
  m.store.touch([used.id], 5);
  const future = Date.now() + (MM.DECAY_DAYS + 5) * 864e5;
  // last_used su an; gelecekte bakiliyor -> used de eski gorunur ama 5 kullanim esigin ustunde
  const r = m.maintain({ nowMs: future });
  assert.ok(r.staled >= 1);
  assert.equal(m.store.getMemory(old.id).status, 'stale');
  assert.equal(m.store.getMemory(conf.id).status, 'active');
  assert.equal(m.store.getMemory(used.id).status, 'active');
});

test('baglam derleme kullanim sayar, updated tarihini degistirmez', () => {
  const m = mk();
  const w = m.remember({ content: 'Kullanici kisa ve net yanit istiyor', sourceKind: 'user', userConfirmed: true });
  const before = m.store.getMemory(w.id).updated;
  m.assemble({ query: 'kisa yanit', cloud: false });
  const after = m.store.getMemory(w.id);
  assert.equal(after.use_count, 1); assert.ok(after.last_used); assert.equal(after.updated, before);
});

test('due: bakimdan sonra 24 saat dolmadan tekrar gerekmez', () => {
  const m = mk();
  assert.equal(m.maintenanceDue(), true);
  m.maintain();
  assert.equal(m.maintenanceDue(), false);
  assert.equal(m.maintenanceDue(Date.now() + 25 * 3600e3), true);
});

test('eski tablo: birebir tekrar unutuldu,birlesti etiketlenir; ret kurali dokunulmaz; getirmeye girmez', () => {
  const ins = (t, g) => Number(db.prepare('INSERT INTO memories(text,tags) VALUES (?,?)').run(t, g).lastInsertRowid);
  const a = ins('Kullanici HUD panelini sagda istiyor', 'tercih'), b = ins('kullanici hud panelini  sagda istiyor', 'tercih');
  const r1 = ins('Kullanici send_email islemini reddetti: x. Benzer islemleri sormadan onerme.', 'ogrenme,red'), r2 = ins('Kullanici send_email islemini reddetti: x. Benzer islemleri sormadan onerme.', 'ogrenme,red');
  const m = new Mind({ db, eventBus: bus(), testMode: false });
  m.maintain();
  const tag = id => db.prepare('SELECT tags FROM memories WHERE id=?').get(id).tags;
  assert.match(tag(a), /unutuldu,birlesti/); assert.doesNotMatch(tag(b), /unutuldu/);
  assert.doesNotMatch(tag(r1), /unutuldu/); assert.doesNotMatch(tag(r2), /unutuldu/);
  assert.ok(!m.store.legacyMemories().some(l => l.id === a));
});

test('/hafiza komutu: ayristirma ve ozet (hassas icerik yazilmaz)', () => {
  assert.deepEqual(MM.parseCommand('/hafıza'), { cmd: 'summary' });
  assert.deepEqual(MM.parseCommand('/hafiza bakım'), { cmd: 'maintain' });
  assert.deepEqual(MM.parseCommand('/HAFIZA unut #12'), { cmd: 'forget', id: 12 });
  assert.deepEqual(MM.parseCommand('/hafıza ne'), { cmd: 'help' });
  assert.equal(MM.parseCommand('hafıza ne durumda'), null);
  const m = mk();
  m.remember({ content: 'Kullanicinin ilac tedavisi devam ediyor', sourceKind: 'user', userConfirmed: true });
  m.remember({ content: 'Kullanici kisa yanit istiyor', sourceKind: 'user', userConfirmed: true });
  const s = m.memorySummary();
  assert.match(s, /2 etkin/); assert.match(s, /hassas kayıt/); assert.doesNotMatch(s, /tedavi/);
});

test('ajan: /hafiza model cagirmadan yanit verir', async () => {
  const Agent = require('../services/core/agent');
  const m = mk(); m.remember({ content: 'Kullanici kisa yanit istiyor', sourceKind: 'user', userConfirmed: true });
  const a = new Agent({ llm: { chat: async () => { throw new Error('model cagrilmamali'); } }, eventBus: bus(), services: { mind: m } });
  const r = await a.handle('/hafıza');
  assert.equal(r.command, 'memory'); assert.match(r.reply, /Hafıza: 1 etkin/);
  const f = await a.handle('/hafıza unut 1');
  assert.match(f.reply, /unutuldu/);
});

test('weeklyReport: celisen cift tespit edilir, ayni yonlu edilmez, onayli kayit silinmez, DB degismez, bos hafizada cokmez', () => {
  // 1. Bos hafizada cokmez
  const empty = mk();
  const r0 = empty.weeklyReport();
  assert.equal(r0.conflicts.length, 0);
  assert.equal(r0.staleCandidates.length, 0);
  assert.equal(r0.readOnly, true);

  // 2. Celisen cift tespit edilir, ayni yonlu cift edilmez
  const m = mk();
  const cA = m.remember({ content: 'Kullanıcı sabah toplantısı istemiyor', sourceKind: 'user', type: 'procedural' });
  const cB = m.remember({ content: 'Kullanıcı sabah toplantısı istiyor', sourceKind: 'model', type: 'procedural' });
  const cC = m.remember({ content: 'Kullanıcı sabah toplantılarını tercih ediyor', sourceKind: 'model', type: 'procedural' });

  const rep = m.weeklyReport();
  assert.ok(rep.conflicts.length >= 1, 'celisen cift bulunmali');
  // Celisen cift (cA, cB) veya (cA, cC) olmali; cB ile cC ayni yonlu oldugundan celiski sayilamaz
  const hasSameDirection = rep.conflicts.some(c => (c.a.id === cB.id && c.b.id === cC.id) || (c.a.id === cC.id && c.b.id === cB.id));
  assert.equal(hasSameDirection, false, 'ayni yonlu ciftler celiski sayilmamali');
  const hasConflict = rep.conflicts.some(c => (c.a.id === cA.id && c.b.id === cB.id) || (c.a.id === cB.id && c.b.id === cA.id));
  assert.equal(hasConflict, true, 'zit yonlu cift celiski olarak tespit edilmeli');

  // 3. user_confirmed kayit asla silme onerisine girmez
  const oldUnconf = m.remember({ content: 'Eski model tahmini hava guzel', sourceKind: 'model', userConfirmed: false });
  const oldConf = m.remember({ content: 'Kullanicinin sabit tercihi siyah tema', sourceKind: 'user', userConfirmed: true });

  // 100 gun sonrasina gore calistir
  const futureMs = Date.now() + 100 * 864e5;
  const countBefore = m.store.memories({ workspace: m.workspace, statuses: null, limit: 100 }).length;

  const repFuture = m.weeklyReport({ nowMs: futureMs });
  assert.ok(repFuture.staleCandidates.some(s => s.id === oldUnconf.id), 'onaysiz eski kayit aday olmali');
  assert.equal(repFuture.staleCandidates.some(s => s.id === oldConf.id), false, 'user_confirmed kayit ASLA silme onerisine girmez');

  // 4. Rapor DB yi degistirmez (salt-okunur)
  const countAfter = m.store.memories({ workspace: m.workspace, statuses: null, limit: 100 }).length;
  assert.equal(countBefore, countAfter, 'weeklyReport sonrasi hafiza kayit sayisi esit kalmali');
  assert.equal(m.store.getMemory(oldUnconf.id).status, 'active', 'rapor kayit durumunu staled yapmamali, yalniz onermeli');
});
