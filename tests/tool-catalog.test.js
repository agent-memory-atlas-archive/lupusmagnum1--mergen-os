// Arac katalogu (mcptoon deseni, 2026-10-19): cekirdek tam semayla, gerisi tool_call/tool_inspect. Gecici DB, sahte LLM; ag yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Agent = require('../services/core/agent');
const { byName } = require('../services/core/tools');
const Crew = require('../services/crew');
const C = require('../services/core/tool-catalog');

// Sahte LLM: verilen cagrilari sirayla dondurur, sonra metin; gorulen arac listelerini ve mesajlari kaydeder
function fakeLlm(calls) {
  const seen = { tools: [], messages: [] }; let n = 0;
  return { seen, isCloud: () => true, chat: async ({ tools, messages }) => { seen.tools.push(tools.map(t => t.name)); seen.messages = messages; const c = calls[n++]; return c ? { text: '', toolCalls: [c] } : { text: 'tamam', toolCalls: [] }; } };
}

test('cekirdek tam semayla, gerisi katalogda; her orkestrator araci erisilebilir kalir', () => {
  const a = new Agent({ llm: fakeLlm([]), eventBus: bus(), services: {} });
  const names = a.toolSpecs.map(s => s.name);
  for (const n of Crew.ORCHESTRATOR_CORE) if (byName[n]) assert.ok(names.includes(n), 'cekirdek: ' + n);
  assert.ok(names.includes('tool_call') && names.includes('tool_inspect'));
  for (const n of Crew.ORCHESTRATOR_TOOLS) assert.ok(names.includes(n) || a.catalog.includes(n), 'erisilemez: ' + n);
  for (const n of a.catalog) assert.ok(!names.includes(n), 'iki kez: ' + n);
  const cat = a.toolSpecs.find(s => s.name === 'tool_call');
  assert.deepEqual(cat.parameters.properties.name.enum, a.catalog);
  // Olcum: tam sema listesi eskisinden belirgin kucuk (her turda giden metin)
  const full = JSON.stringify(Crew.ORCHESTRATOR_TOOLS.filter(n => byName[n]).map(n => ({ n, d: byName[n].description, p: byName[n].parameters }))).length;
  const now = JSON.stringify(a.toolSpecs.map(s => ({ n: s.name, d: s.description, p: s.parameters }))).length;
  assert.ok(now < full * 0.8, `katalog kazanc saglamali (${now} / ${full})`);
});

test('MERGEN_TOOL_CATALOG=0 eski davranis: butun orkestrator araclari tam semayla', () => {
  process.env.MERGEN_TOOL_CATALOG = '0';
  try { const a = new Agent({ llm: fakeLlm([]), eventBus: bus(), services: {} }); const names = a.toolSpecs.map(s => s.name); assert.ok(!names.includes('tool_call')); assert.deepEqual(a.catalog, []); }
  finally { delete process.env.MERGEN_TOOL_CATALOG; }
});

test('tool_call gercek araci calistirir; arac mesaji modelin cagirdigi adla ve kimlikle doner', async () => {
  const llm = fakeLlm([{ id: 'k1', name: 'tool_call', args: { name: 'todo_list', args: {} } }]);
  const a = new Agent({ llm, eventBus: bus(), services: {} });
  assert.ok(a.catalog.includes('todo_list'));
  await a.handle('yapilacaklarim neler', { channel: 'hud' });
  const tm = llm.seen.messages.find(m => m.role === 'tool');
  assert.equal(tm.name, 'tool_call'); assert.equal(tm.toolCallId, 'k1');
  assert.ok(!/Bilinmeyen arac/.test(tm.content), tm.content);
});

test('onay gereken katalog araci onay kuyruguna GERCEK adla gider (kapi atlanmaz)', async () => {
  const name = Crew.ORCHESTRATOR_TOOLS.find(n => !Crew.ORCHESTRATOR_CORE.includes(n) && byName[n] && byName[n].risk === 'write');
  assert.ok(name, 'katalogda onayli bir arac olmali');
  const a = new Agent({ llm: fakeLlm([{ id: 'k2', name: 'tool_call', args: { name, args: { intent: 'Create a draft skill for analyzing weekly CSV performance reports.' } } }]), eventBus: bus(), services: {} });
  const r = await a.handle('x', { channel: 'hud' });
  assert.equal(r.pending.length, 1); assert.equal(r.pending[0].tool, name);
});

test('katalog disi ad cozulmez (fail-closed); tool_inspect semayi getirir, calistirmaz', async () => {
  const llm = fakeLlm([{ id: 'k3', name: 'tool_call', args: { name: 'run_powershell', args: { command: 'dir' } } }, { id: 'k4', name: 'tool_inspect', args: { name: 'todo_done' } }]);
  const a = new Agent({ llm, eventBus: bus(), services: {} });
  const r = await a.handle('x', { channel: 'hud' });
  assert.equal(r.pending.length, 0);
  const tools = llm.seen.messages.filter(m => m.role === 'tool');
  assert.match(tools[0].content, /Bilinmeyen arac/);
  const sch = JSON.parse(tools[1].content); assert.equal(sch.name, 'todo_done'); assert.ok(sch.parameters);
});

test('saf yardimcilar: imza, args metin olarak gelse de cozulur', () => {
  assert.match(C.signature({ name: 'x', description: 'Bir sey yapar. Ayrinti.', parameters: { properties: { a: {}, b: {} }, required: ['a'] } }, ' [ONAY GEREKIR]'), /^x\(a, b\?\): Bir sey yapar\. \[ONAY GEREKIR\]$/);
  const r = C.resolve({ id: '1', name: 'tool_call', args: { name: 'todo_list', args: '{"all":true}' } }, ['todo_list'], byName);
  assert.deepEqual(r.call, { id: '1', name: 'todo_list', args: { all: true }, via: 'tool_call' });
  assert.equal(C.resolve({ name: 'weather', args: {} }, ['todo_list'], byName).call.name, 'weather');
});

test('M2: kalabalik uzman (operator/studio/system) arac katalogu kullanir ve tool_call ile cozer', async () => {
  const seen = [];
  const llm = {
    chat: async ({ tools }) => {
      seen.push(tools.map(t => t.name));
      return seen.length === 1
        ? { text: '', toolCalls: [{ id: 's1', name: 'tool_call', args: { name: 'app_list', args: {} } }] }
        : { text: 'Acik uygulamalar listelendi.', toolCalls: [] };
    },
  };
  const c = new Crew({ eventBus: bus(), llm, services: {} });
  const out = await c.delegate('operator', 'acik uygulamalari listele', 'hud');
  assert.ok(seen[0].includes('tool_call') && seen[0].includes('tool_inspect'), 'uzmanda tool_call/tool_inspect var');
  assert.ok(seen[0].length <= 16, 'uzman sema sayisi sinirli: ' + seen[0].length);
  assert.match(out, /Acik uygulamalar listelendi/);
});

test('M3+M4+M5: bayat ekran onayi 30 dk sonra expired olur; sesli tur voice:progress yayar; feed_read XML ayristirir ve UNTRUSTED kalkanindadir', async () => {
  const { db } = require('../services/core/db');
  const guard = require('../services/core/guard');
  const feeds = require('../services/operator/feeds');
  assert.ok(guard.wrapUntrusted('feed_read', 'merhaba').tainted, 'feed_read UNTRUSTED');
  assert.ok(guard.wrapUntrusted('youtube_transcript', 'merhaba').tainted, 'youtube_transcript UNTRUSTED');
  assert.equal(feeds.extractVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(feeds.extractVideoId('https://youtu.be/dQw4w9WgXcQ?t=10'), 'dQw4w9WgXcQ');
  assert.equal(feeds.extractVideoId('gecersiz'), null);
  assert.equal(feeds.parseTimedText('<transcript><text start="65.2" dur="2.1">Merhaba &amp; dunya</text></transcript>'), '[01:05] Merhaba & dunya');
  const items = feeds.parseXmlFeed('<feed><entry><title>Test Video</title><link href="https://www.youtube.com/watch?v=123"/><published>2026-10-20</published></entry></feed>', 5);
  assert.equal(items.length, 1); assert.equal(items[0].title, 'Test Video'); assert.equal(items[0].url, 'https://www.youtube.com/watch?v=123');
  const events = []; const eb = { logs: [], on() {}, emit(e, d) { if (e === 'voice:progress') events.push(d); } };
  const a = new Agent({ llm: fakeLlm([{ id: 'v1', name: 'todo_list', args: {} }]), eventBus: eb, services: {} });
  const r = db.prepare("INSERT INTO approvals(tool,args,reason,channel,status,ts) VALUES ('ui_click','{}','test','hud','pending',datetime('now','localtime','-45 minutes'))").run();
  const expired = a.expireStaleApprovals(30);
  assert.ok(expired.includes(Number(r.lastInsertRowid)), '45 dk eski ui_click onayi dusuruldu');
  assert.equal(db.prepare('SELECT status FROM approvals WHERE id=?').get(r.lastInsertRowid).status, 'expired');
  // Diger onaylar gun kuralina tabi: 8 gunluk duser, 2 gunluk kalir; 0 = gun kurali kapali
  const old = db.prepare("INSERT INTO approvals(tool,args,reason,channel,status,ts) VALUES ('mail_send_draft','{}','test','hud','pending',datetime('now','localtime','-8 days'))").run();
  const fresh = db.prepare("INSERT INTO approvals(tool,args,reason,channel,status,ts) VALUES ('mail_send_draft','{}','test','hud','pending',datetime('now','localtime','-2 days'))").run();
  const ex2 = a.expireStaleApprovals(30);
  assert.ok(ex2.includes(Number(old.lastInsertRowid)), '8 gunluk onay dustu');
  assert.ok(!ex2.includes(Number(fresh.lastInsertRowid)), '2 gunluk onay kaldi');
  db.prepare("INSERT INTO ops_state(k,v) VALUES ('approvalExpireDays','0') ON CONFLICT(k) DO UPDATE SET v=excluded.v").run();
  const old2 = db.prepare("INSERT INTO approvals(tool,args,reason,channel,status,ts) VALUES ('mail_send_draft','{}','test','hud','pending',datetime('now','localtime','-30 days'))").run();
  assert.ok(!a.expireStaleApprovals(30).includes(Number(old2.lastInsertRowid)), 'gun kurali kapaliyken dusmez');
  db.prepare("DELETE FROM ops_state WHERE k='approvalExpireDays'").run();
  await a.handle('yapilacaklar', { channel: 'hud', origin: 'voice' });
  assert.ok(events.some(e => e.tool === 'todo_list'), 'sesli turda voice:progress yayildi');
});

test('2026-11-11 canli: aracin kendi adi name parametresine yazilmissa dusurulur; gercek ad korunur', () => {
  const assert = require('node:assert'); const C = require('../services/core/tool-catalog');
  const byName = { office_create: { name: 'office_create', risk: 'write', parameters: {} } };
  const a = C.resolve({ id: '1', name: 'tool_call', args: { name: 'office_create', args: { name: 'office_create', spec: { kind: 'docx' } } } }, ['office_create'], byName).call;
  assert.equal(a.name, 'office_create'); assert.deepEqual(a.args, { spec: { kind: 'docx' } });
  const b = C.resolve({ id: '2', name: 'tool_call', args: { name: 'office_create', args: { name: 'canli-deneme', spec: { kind: 'docx' } } } }, ['office_create'], byName).call;
  assert.equal(b.args.name, 'canli-deneme');
});

test('2026-11-11 canli olcum: adsiz ya da duz bicimli tool_call cozulur; katalog disi ad cozulmez ve yonerge doner', () => {
  const assert = require('node:assert'); const C = require('../services/core/tool-catalog');
  const byName = { image_generate: { name: 'image_generate', risk: 'write', parameters: { type: 'object', required: ['prompt', 'reason'], properties: { prompt: {}, reason: {}, name: {} } } } };
  const names = ['image_generate'];
  const a = C.resolve({ id: '1', name: 'tool_call', args: { tool: 'image_generate', args: { prompt: 'archer', reason: 'r' } } }, names, byName).call;
  assert.equal(a.name, 'image_generate'); assert.deepEqual(a.args, { prompt: 'archer', reason: 'r' });
  const b = C.resolve({ id: '2', name: 'tool_call', args: { name: 'image_generate', prompt: 'archer', reason: 'r', evil: 1 } }, names, byName).call;
  assert.equal(b.name, 'image_generate'); assert.deepEqual(b.args, { prompt: 'archer', reason: 'r' }, 'yalniz aracin kendi parametreleri');
  const c = C.resolve({ id: '3', name: 'tool_call', args: { tool: 'shell_exec', args: {} } }, names, byName).call;
  assert.match(c.name, /^katalog_disi:/, 'katalog disi ad es anlamli alandan da cozulmez');
  const d = C.resolve({ id: '4', name: 'tool_call', args: { args: { prompt: 'x' } } }, names, byName).call;
  assert.equal(d.name, 'katalog_disi:');
  const h = C.usageHint(d.name, names, byName);
  assert.match(h, /did not run/); assert.match(h, /"name":"image_generate"/); assert.match(h, /"prompt"/);
});

test('tool_call: bir kat fazla sarilmis argumanlar acilir; aracin kendi args parametresi varsa dokunulmaz', () => {
  const assert = require('node:assert'); const C = require('../services/core/tool-catalog');
  const byName = { office_create: { name: 'office_create', parameters: { type: 'object', properties: { name: {}, spec: {} } } }, sarici: { name: 'sarici', parameters: { type: 'object', properties: { args: {} } } } };
  const names = Object.keys(byName); const spec = { kind: 'docx', blocks: [{ p: 'x' }] };
  let r = C.resolve({ id: '1', name: C.CALL, args: { name: 'office_create', args: { args: { name: 'rapor', spec } } } }, names, byName);
  assert.deepEqual(r.call.args, { name: 'rapor', spec });
  r = C.resolve({ id: '2', name: C.CALL, args: { name: 'office_create', args: { args: { args: { spec } } } } }, names, byName);
  assert.deepEqual(r.call.args, { spec });
  r = C.resolve({ id: '3', name: C.CALL, args: { name: 'office_create', args: { name: 'rapor', spec } } }, names, byName);
  assert.deepEqual(r.call.args, { name: 'rapor', spec }, 'dogru bicim aynen kalir');
  r = C.resolve({ id: '4', name: C.CALL, args: { name: 'sarici', args: { args: { a: 1 } } } }, names, byName);
  assert.deepEqual(r.call.args, { args: { a: 1 } }, 'aracin kendi args parametresi acilmaz');
  r = C.resolve({ id: '5', name: C.CALL, args: { name: 'yok', args: { args: { a: 1 } } } }, names, byName);
  assert.match(r.call.name, /^katalog_disi:/);
});
