// Challenger M2-2: Chat message ID concurrency, monotonic uniqueness, and SSE deduplication stress tests.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const IR = require('../services/operator/intent-router');
const Agent = require('../services/core/agent');

function createTestDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE messages (
      id INTEGER PRIMARY KEY,
      channel TEXT,
      role TEXT,
      content TEXT,
      ts TEXT DEFAULT (datetime('now','localtime')),
      provider TEXT
    );
    CREATE TABLE commands (
      id INTEGER PRIMARY KEY,
      channel TEXT,
      text TEXT,
      ts TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
  return db;
}

function createTestBus() {
  const events = [];
  return {
    events,
    emit(event, data) {
      events.push({ event, data, ts: Date.now() });
    },
    on() {},
    once() {}
  };
}

test('Challenger M2-2: intent-router ardışık ve eşzamanlı 100 istekte userMsgId ve msgId pozitif tamsayıdır ve çakışmaz', async () => {
  const db = createTestDb();
  const eventBus = createTestBus();
  const deps = {
    safety: { blocked: () => false },
    guard: { killed: () => false },
    channel: 'hud',
    db,
    eventBus,
    agent: { runTool: async () => ({}) }
  };

  const CONCURRENCY = 100;
  // Ağ çağrısı gerektirmeyen (tamamen yerel/modelsiz) kesin hızlı yollar
  const queries = [
    'saat kaç',
    'bugün günlerden ne',
    'sessiz saatlerim neler',
    'gelir hedefim ne durumda',
    'hesap makinesini aç'
  ];

  // 100 eşzamanlı istek başlat
  const promises = [];
  for (let i = 0; i < CONCURRENCY; i++) {
    const q = queries[i % queries.length];
    promises.push(IR.route(q, { origin: `client_${i}` }, deps));
  }

  const results = await Promise.all(promises);

  const userIds = new Set();
  const aiIds = new Set();
  const allIds = new Set();

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    assert.ok(r, `Sonuç ${i} dönmeli`);
    assert.equal(typeof r.userMsgId, 'number', `userMsgId sayı olmalı (${i})`);
    assert.equal(typeof r.msgId, 'number', `msgId sayı olmalı (${i})`);
    assert.ok(Number.isInteger(r.userMsgId), `userMsgId tamsayı olmalı: ${r.userMsgId}`);
    assert.ok(Number.isInteger(r.msgId), `msgId tamsayı olmalı: ${r.msgId}`);
    assert.ok(r.userMsgId > 0, `userMsgId pozitif olmalı: ${r.userMsgId}`);
    assert.ok(r.msgId > 0, `msgId pozitif olmalı: ${r.msgId}`);
    assert.ok(r.msgId > r.userMsgId, `msgId > userMsgId olmalı (${r.msgId} > ${r.userMsgId})`);

    assert.ok(!userIds.has(r.userMsgId), `userMsgId çakışması olmamalı: ${r.userMsgId}`);
    assert.ok(!aiIds.has(r.msgId), `msgId çakışması olmamalı: ${r.msgId}`);
    assert.ok(!allIds.has(r.userMsgId), `Tüm ID havuzunda userMsgId çakışması olmamalı: ${r.userMsgId}`);
    assert.ok(!allIds.has(r.msgId), `Tüm ID havuzunda msgId çakışması olmamalı: ${r.msgId}`);

    userIds.add(r.userMsgId);
    aiIds.add(r.msgId);
    allIds.add(r.userMsgId);
    allIds.add(r.msgId);
  }

  assert.equal(userIds.size, CONCURRENCY, `${CONCURRENCY} benzersiz userMsgId olmalı`);
  assert.equal(aiIds.size, CONCURRENCY, `${CONCURRENCY} benzersiz msgId olmalı`);
  assert.equal(allIds.size, CONCURRENCY * 2, `${CONCURRENCY * 2} toplam benzersiz ID üretilmeli`);

  // DB kayıt bütünlüğü doğrulaması
  const dbRows = db.prepare('SELECT id, role FROM messages ORDER BY id ASC').all();
  assert.equal(dbRows.length, CONCURRENCY * 2, 'DB içinde tam 200 mesaj bulunmalı');
  for (const row of dbRows) {
    assert.ok(allIds.has(row.id), `DB'deki id=${row.id} sonuç kümesinde bulunmalı`);
  }

  // EventBus olaylarının id yayılımı
  const chatEvents = eventBus.events.filter(e => e.event === 'chat:message');
  assert.equal(chatEvents.length, CONCURRENCY * 2, 'Her istek için 2 chat:message eventi yayılmalı');
  const eventIds = new Set(chatEvents.map(e => e.data.id));
  assert.equal(eventIds.size, CONCURRENCY * 2, 'Yayılan eventlerdeki id\'ler benzersiz ve eksiksiz olmalı');
  for (const id of allIds) {
    assert.ok(eventIds.has(id), `Event id=${id} eventBus tarafından yayılmış olmalı`);
  }
});

test('Challenger M2-2: intent-router ardışık çağrılarda monoton artan ID üretir', async () => {
  const db = createTestDb();
  const eventBus = createTestBus();
  const deps = {
    safety: { blocked: () => false },
    guard: { killed: () => false },
    channel: 'hud',
    db,
    eventBus,
    agent: { runTool: async () => ({}) }
  };

  let lastId = 0;
  for (let i = 0; i < 30; i++) {
    const res = await IR.route('saat kaç', { origin: 'client_seq' }, deps);
    assert.ok(res.userMsgId > lastId, `userMsgId (${res.userMsgId}) önceki ID'den (${lastId}) büyük olmalı`);
    assert.ok(res.msgId > res.userMsgId, `msgId (${res.msgId}) userMsgId'den (${res.userMsgId}) büyük olmalı`);
    lastId = res.msgId;
  }
});

test('Challenger M2-2: intent-router sınır koşulları ve hata durumları (empty, long, persist:false, sql injection, db hatası)', async () => {
  const db = createTestDb();
  const eventBus = createTestBus();
  const deps = {
    safety: { blocked: () => false },
    guard: { killed: () => false },
    channel: 'hud',
    db,
    eventBus,
    agent: { runTool: async () => ({}) }
  };

  // 1. Boş metin ve yalnızca boşluk
  const rEmpty = await IR.route('', {}, deps);
  assert.equal(rEmpty, null, 'Boş metin null dönmeli');
  const rSpace = await IR.route('     ', {}, deps);
  assert.equal(rSpace, null, 'Boşluk metin null dönmeli');

  // 2. Çok uzun metin (intent-router modeller arası hızlı yol olduğundan tam eşleşme arar, bilinmeyen uzun cümle modele gider -> null)
  const longText = 'saat kaç ' + 'a'.repeat(10000);
  const rLong = await IR.route(longText, {}, deps);
  assert.equal(rLong, null, 'Tanınmayan uzun metin modele bırakılmalı (null)');

  // 3. SQL injection denemesi
  const sqlInj = "saat kaç'; DROP TABLE messages; --";
  const rInj = await IR.route(sqlInj, {}, deps);
  assert.equal(rInj, null, 'SQL injection metni hızlı yol sayılmamalı ve modele bırakılmalı');
  const tableCheck = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='messages'").get();
  assert.ok(tableCheck, 'messages tablosu silinmemiş olmalı');

  // 4. persist: false durumunda id yayılmaz, userMsgId/msgId null kalır
  const evCountBefore = eventBus.events.length;
  const dbCountBefore = db.prepare('SELECT COUNT(*) as c FROM messages').get().c;
  const rNoPersist = await IR.route('saat kaç', { persist: false }, deps);
  assert.ok(rNoPersist, 'persist:false durumunda yanıt dönmeli');
  assert.equal(rNoPersist.userMsgId, null, 'persist:false iken userMsgId null olmalı');
  assert.equal(rNoPersist.msgId, null, 'persist:false iken msgId null olmalı');
  const dbCountAfter = db.prepare('SELECT COUNT(*) as c FROM messages').get().c;
  assert.equal(dbCountAfter, dbCountBefore, 'persist:false iken DB\'ye yazılmamalı');
  const evCountAfter = eventBus.events.length;
  assert.equal(evCountAfter, evCountBefore, 'persist:false iken eventBus\'a chat:message yayılmamalı');

  // 5. DB hata simülasyonu (prepare fırlattığında sistem çökmeksizin null id ile dönmeli)
  const failingDb = {
    prepare() {
      throw new Error('Disk IO error / DB lock simulation');
    }
  };
  const rFail = await IR.route('saat kaç', {}, { ...deps, db: failingDb });
  assert.ok(rFail, 'DB hatasında yanıt yine dönmeli');
  assert.equal(rFail.userMsgId, null, 'DB hatasında userMsgId null olmalı');
  assert.equal(rFail.msgId, null, 'DB hatasında msgId null olmalı');
});

test('Challenger M2-2: agent.handle hızlı yolları eşzamanlı çalıştırıldığında ID çakışması yaşanmaz', async () => {
  const eventBus = createTestBus();
  const fakeLlm = {
    last: 'mock-llm',
    isCloud: () => false,
    chat: async () => ({ text: 'Model cevabı', toolCalls: [] })
  };

  const agent = new Agent({
    llm: fakeLlm,
    eventBus,
    services: {}
  });

  const CONCURRENCY = 20;
  const promises = [];
  for (let i = 0; i < CONCURRENCY; i++) {
    const q = i % 2 === 0 ? 'saat kaç' : 'bugün günlerden ne';
    promises.push(agent.handle(q, { channel: 'fast_con_test', origin: `client_${i}` }));
  }

  const results = await Promise.all(promises);

  const seenIds = new Set();
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    assert.ok(r.fast, 'Hızlı yol sonucu olmalı');
    assert.ok(r.userMsgId > 0, `userMsgId pozitif tamsayı olmalı: ${r.userMsgId}`);
    assert.ok(r.msgId > 0, `msgId pozitif tamsayı olmalı: ${r.msgId}`);
    assert.ok(r.msgId > r.userMsgId, `msgId > userMsgId olmalı`);

    assert.ok(!seenIds.has(r.userMsgId), `userMsgId çakışmamalı: ${r.userMsgId}`);
    assert.ok(!seenIds.has(r.msgId), `msgId çakışmamalı: ${r.msgId}`);
    seenIds.add(r.userMsgId);
    seenIds.add(r.msgId);
  }

  assert.equal(seenIds.size, CONCURRENCY * 2, '20 hızlı yol çağrısı 40 benzersiz ID üretmeli');
});

test('Challenger M2-2: Agent.attachQuickIds eşzamanlı komut ve mesaj akışında ID izolasyonu (çalma önlendi)', async () => {
  // Bu test, Agent.attachQuickIds fonksiyonunun eşzamanlı bir komut (/bütçe) ile
  // eşzamanlı bir hızlı yol ('saat kaç') aynı kanalda çalıştığında komutun hızlı yolun ID'sini çalmadığını doğrular.
  const bus = () => ({ logs: [], on() {}, emit() {} });
  const agent = new Agent({
    llm: { last: 'm', isCloud: () => false, chat: async () => ({}) },
    eventBus: bus(),
    services: {}
  });

  const [rFast, rCmd] = await Promise.all([
    agent.handle('saat kaç', { channel: 'test_col' }),
    agent.handle('/bütçe', { channel: 'test_col' })
  ]);

  // Hızlı yol DB'ye yazar ve kendi userMsgId ve msgId'sini doğru alır:
  assert.ok(rFast.userMsgId > 0);
  assert.ok(rFast.msgId > 0);

  // Komut (/bütçe) DB'ye yazmaz ve eşzamanlı hızlı yolun ID'sini çalmaz:
  assert.notEqual(rCmd.msgId, rFast.msgId, 'Komut hızlı yolun msgId değerini çalmamalı');
  assert.ok(rCmd.msgId == null, 'Komut DB mesaj tablosuna yazmadığı için msgId null/undefined olmalı');
});

test('Challenger M2-2: SSE ve İstemci tarafında yinelenen ya da eksik ID durumlarında mesaj çoğalması testi', () => {
  // Masaüstü HUD (apps/hud/index.html) simülasyonu
  class MockDesktopThread {
    constructor() {
      this.elements = [];
    }
    querySelector(selector) {
      const match = selector.match(/\[data-mid="(\d+)"\]/);
      if (match) {
        const mid = match[1];
        return this.elements.find(el => el.dataset && el.dataset.mid === mid) || null;
      }
      return null;
    }
    appendChild(el) {
      this.elements.push(el);
    }
  }

  const desktopThread = new MockDesktopThread();
  let lastMsgId = 0;

  function desktopAddMsg(role, text, o = {}) {
    const mid = o.id || o.mid || null;
    if (mid) {
      const existing = desktopThread.querySelector(`.msg[data-mid="${mid}"]`);
      if (existing) return existing;
    }
    const el = {
      className: 'msg ' + role,
      dataset: mid ? { mid: String(mid) } : {},
      content: text
    };
    desktopThread.appendChild(el);
    return el;
  }

  function desktopOnSSE(data) {
    if (data.id && desktopThread.querySelector(`.msg[data-mid="${data.id}"]`)) return;
    desktopAddMsg(data.role === 'user' ? 'user' : 'ai', data.content, { id: data.id, provider: data.provider });
    if (data.id) lastMsgId = Math.max(lastMsgId, Number(data.id));
  }

  function desktopSyncRows(rows) {
    if (Array.isArray(rows) && rows.length > 0) {
      rows.forEach(m => {
        if (m.id && desktopThread.querySelector(`.msg[data-mid="${m.id}"]`)) return;
        desktopAddMsg(m.role === 'user' ? 'user' : 'ai', m.content, { id: m.id, provider: m.provider });
        if (m.id) lastMsgId = Math.max(lastMsgId, Number(m.id));
      });
    }
  }

  // 1. Standart mesaj gelişi
  desktopOnSSE({ id: 101, role: 'ai', content: 'Saat 14:00' });
  assert.equal(desktopThread.elements.length, 1, '1 mesaj eklenmeli');
  assert.equal(lastMsgId, 101, 'lastMsgId güncellenmeli');

  // 2. Yinelenen SSE paketi gelişi (aynı id: 101)
  for (let i = 0; i < 5; i++) {
    desktopOnSSE({ id: 101, role: 'ai', content: 'Saat 14:00' });
  }
  assert.equal(desktopThread.elements.length, 1, 'Yinelenen SSE mesaj çoğalmasına yol açmamalı');

  // 3. Arka plan /api/messages senkronizasyonunda aynı ID'nin gelişi
  desktopSyncRows([{ id: 101, role: 'ai', content: 'Saat 14:00' }]);
  assert.equal(desktopThread.elements.length, 1, 'Sync sorgusu ile gelen yinelenen ID çoğalmamalı');

  // 4. EKSİK ID DURUMU (Worker M2-1 düzeltmesinden önceki durum):
  // Eğer SSE veya API id göndermezse, her gelen paket yeni bir DOM elementi basar ve çoğalır:
  desktopOnSSE({ id: null, role: 'ai', content: 'Numarasız mesaj 1' });
  desktopOnSSE({ id: null, role: 'ai', content: 'Numarasız mesaj 1 (tekrar)' });
  assert.equal(desktopThread.elements.length, 3, 'ID eksik olduğunda DOM çoğalması yaşandığı kanıtlandı');

  // Mobil HUD (apps/hud/m.html) simülasyonu
  const mobileChatSync = { last: 0, seen: new Set() };
  const mobileBox = [];

  function mobileChatRow(m) {
    const id = Number(m.id);
    if (!id || mobileChatSync.seen.has(id)) return null;
    mobileChatSync.seen.add(id);
    mobileChatSync.last = Math.max(mobileChatSync.last, id);
    const el = {
      className: 'chat-msg ' + (m.role === 'user' ? 'user' : 'ai'),
      dataset: { mid: id },
      content: m.content
    };
    mobileBox.push(el);
    return el;
  }

  function mobileOnCommandResponse(data) {
    if (data.msgId && mobileChatSync.seen.has(Number(data.msgId))) return;
    const reply = {
      className: 'chat-msg ai',
      dataset: data.msgId ? { mid: data.msgId } : {},
      content: data.reply || data.text
    };
    if (data.msgId) mobileChatSync.seen.add(Number(data.msgId));
    mobileBox.push(reply);
  }

  // Mobil senkronizasyonu
  mobileOnCommandResponse({ msgId: 202, reply: 'Hava 18 derece' });
  assert.equal(mobileBox.length, 1, 'Mobil komut yanıtı eklenmeli');

  // Yinelenen yanıt veya sync çağrısı
  mobileChatRow({ id: 202, role: 'ai', content: 'Hava 18 derece' });
  assert.equal(mobileBox.length, 1, 'Mobil sync yinelenen ID ile çoğaltmamalı');

  // Eksik veya geçersiz ID durumu
  const rInvalid = mobileChatRow({ id: null, role: 'ai', content: 'Geçersiz' });
  assert.equal(rInvalid, null, 'Geçersiz/eksik ID reddedilmeli');
  const rZero = mobileChatRow({ id: 0, role: 'ai', content: 'Sıfır ID' });
  assert.equal(rZero, null, '0 ID reddedilmeli');
  assert.equal(mobileBox.length, 1, 'Kutuda hâlâ tek mesaj olmalı');
});
