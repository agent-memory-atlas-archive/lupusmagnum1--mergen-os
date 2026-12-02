// Gunluk makbuz, tek adimda geri alma ve onaylardan ogrenme (receipt/1). Sahte depo; gercek veritabani ve model kullanilmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = require('../services/operator/receipt');
const D = require('../services/operator/daily-tools');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOW = new Date(2026, 9, 11, 14, 0, 0);
const mem = (extra = {}) => { const m = {}; return { get: k => (m[k] === undefined ? null : JSON.parse(JSON.stringify(m[k]))), put: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, proofs: () => [], decisions: () => [], pending: () => [], llm: () => [], crew: () => [], history: () => [], ...extra, m }; };

test('geri alma gunlugu: yalniz tersi bilinen islemler yazilir; son islem geri alinir; 24 saatten eskisi alinmaz', () => {
  const io = mem(); R.useIo(io); try {
    assert.equal(R.journal('file_delete', 'x', {}, { now: NOW }), false, 'tersi bilinmeyen islem gunluge girmez'); assert.equal(R.journal('youtube_publish', 'x', {}, { now: NOW }), false);
    assert.equal(R.undoLast({ now: NOW, actions: {} }).undone, false);
    assert.equal(R.journal('note_add', 'Not: sut al', { id: 3 }, { now: NOW }), true); assert.equal(R.journal('todo_add', 'Yapilacak: fatura', { id: 7 }, { now: new Date(NOW.getTime() + 1000) }), true);
    assert.deepEqual(R.undoable({ now: new Date(NOW.getTime() + 2000) }).map(e => e.tool), ['todo_add', 'note_add'], 'en yeni en ustte');
    const calls = []; const actions = { todo_remove: a => { calls.push(['todo_remove', a.id]); return { removed: a.id }; }, note_delete: a => { calls.push(['note_delete', a.id]); return {}; } };
    const u = R.undoLast({ now: new Date(NOW.getTime() + 3000), actions }); assert.deepEqual([u.undone, u.tool, u.what], [true, 'todo_add', 'Yapilacak: fatura']); assert.deepEqual(calls, [['todo_remove', 7]]);
    assert.equal(R.undoLast({ now: new Date(NOW.getTime() + 4000), actions }).tool, 'note_add', 'ayni islem iki kez geri alinmaz; siradaki alinir'); assert.equal(R.undoLast({ now: new Date(NOW.getTime() + 5000), actions }).undone, false);
    R.journal('note_add', 'eski', { id: 9 }, { now: NOW }); assert.equal(R.undoLast({ now: new Date(NOW.getTime() + 25 * 36e5), actions }).undone, false, '24 saatten eski islem geri alinmaz');
    assert.throws(() => R.undoLast({ now: new Date(NOW.getTime() + 6000), actions: {} }), /UNDO_NOT_SUPPORTED/, 'ters islev yoksa uydurma basari donmez');
    // file_restore: tam yetki 4. adim (yedekli dosya degisikligi; tests/files-access.test.js)
    for (const v of Object.values(R.INVERSE)) assert.match(v, /^(reminder_cancel|note_delete|todo_remove|todo_reopen|file_restore)$/);
  } finally { R.useIo(null); }
});

test('gunluk araclar geri alinir: not, yapilacak, tamamlama ve hatirlatici gercek ters islemlerle', () => {
  const io = mem(); R.useIo(io); D.useStore(io); try {
    const T = Object.fromEntries(D.TOOLS.map(t => [t.name, t]));
    T.note_add.run({ text: 'sut al' }); assert.equal(D.noteList().length, 1); assert.equal(R.undoLast().undone, true); assert.equal(D.noteList().length, 0);
    T.todo_add.run({ text: 'fatura ode' }); T.todo_done.run({ ref: 'fatura' }); assert.equal(D.todoList().open.length, 0); assert.equal(R.undoLast().tool, 'todo_done'); assert.equal(D.todoList().open.length, 1, 'tamamlama geri alindi'); assert.equal(R.undoLast().tool, 'todo_add'); assert.equal(D.todoList().open.length, 0);
    T.reminder_set.run({ text: 'cay', inMinutes: 20 }); assert.equal(D.reminderList().length, 1); assert.equal(R.undoLast().undone, true); assert.equal(D.reminderList().length, 0);
    assert.throws(() => D.noteDelete(99), /NOTE_UNKNOWN/); assert.throws(() => D.todoRemove(99), /TODO_UNKNOWN/); assert.throws(() => D.todoReopen(99), /TODO_UNKNOWN/);
  } finally { R.useIo(null); D.useStore(null); }
});

test('onaylardan ogrenme: hep onaylanan ve izin verilebilir arac icin izin onerisi; tekrar reddedilen icin kural onerisi', () => {
  const rows = [...Array(6).fill({ tool: 'image_generate', status: 'done' }), ...Array(6).fill({ tool: 'youtube_publish', status: 'done' }), ...Array(7).fill({ tool: 'file_write', status: 'done' }), ...Array(5).fill({ tool: 'social_post', status: 'done' }), { tool: 'social_post', status: 'rejected' },
    ...Array(3).fill({ tool: 'engage_reply', status: 'rejected', reason: 'ton uygun degil' }), { tool: 'engage_reply', status: 'done' }, ...Array(4).fill({ tool: 'x_rare', status: 'done' })];
  const classify = t => ({ grantable: t !== 'youtube_publish' }); const out = R.learn(rows, { classify, granted: t => t === 'file_write' });
  const grant = out.filter(o => o.kind === 'grant').map(o => o.tool), rule = out.filter(o => o.kind === 'rule').map(o => o.tool);
  assert.deepEqual(grant, ['image_generate'], 'izin verilemeyen (yayin), zaten izinli, bir kez reddedilmis ve az kullanilan arac onerilmez'); assert.deepEqual(rule, ['engage_reply']);
  assert.deepEqual(out.find(o => o.kind === 'rule').examples, ['ton uygun degil', 'ton uygun degil', 'ton uygun degil']); assert.deepEqual(R.learn([]), []); assert.deepEqual(R.learn(rows), out.filter(o => o.kind === 'rule'), 'siniflandirma yoksa izin onerisi cikmaz (fail-closed)');
  assert.deepEqual(R.learn(rows, { classify: () => { throw new Error('x'); } }).filter(o => o.kind === 'grant'), []);
});

test('makbuz: islemler araca gore toplanir, kararlar ve dis istekler ozetlenir; gecersiz gun reddedilir', () => {
  const io = mem({ proofs: () => [{ tool: 'note_add', ok: 1, ts: '2026-10-11 09:00:00' }, { tool: 'note_add', ok: 1, ts: '2026-10-11 09:05:00' }, { tool: 'file_write', ok: 0, shadow: 0, ts: '2026-10-11 10:00:00' }],
    decisions: () => [{ id: 1, tool: 'file_write', status: 'done', decided_ts: '2026-10-11 10:00:00' }, { id: 2, tool: 'social_post', status: 'rejected', decided_ts: '2026-10-11 11:00:00' }], pending: () => [{ id: 3, tool: 'x' }], llm: () => [{ provider: 'gemini', model: 'gemini-2.5-flash', calls: 12, tin: 1000, tout: 500 }] });
  const r = R.build({ day: '2026-10-11', now: NOW, io, rollback: t => (t === 'file_write' ? 'git ile geri alin' : null), cost: () => ({ usd: 0.01, unpriced: [] }), egress: { total: 13, rows: [{ dest: 'gemini', what: 'sohbet', requests: 12, approxChars: 4000 }, { dest: 'open-meteo', what: 'sehir', requests: 1, approxChars: 7 }] } });
  assert.deepEqual(r.actions.map(a => [a.tool, a.count, a.failed, a.rollback]), [['note_add', 2, 0, null], ['file_write', 1, 1, 'git ile geri alin']]); assert.deepEqual([r.decisions.approved, r.decisions.rejected, r.pending], [1, 1, 1]); assert.deepEqual([r.model.calls, r.model.usd], [12, 0.01]);
  assert.match(r.lines.join(' '), /3 islem yapti/); assert.match(r.lines.join(' '), /1 basarisiz/); assert.match(r.lines.join(' '), /13 dis istek cikti \(gemini, open-meteo\)/); assert.match(r.lines.join(' '), /1 islem onayinizi bekliyor/);
  const empty = R.build({ day: '2026-10-10', now: NOW, io: mem() }); assert.match(empty.lines[0], /islem yapmadi/); assert.match(empty.lines.join(' '), /dis istek yok/);
  assert.throws(() => R.build({ day: '11.10.2026', io: mem() }), /RECEIPT_DAY_INVALID/); assert.throws(() => R.build({ day: "2026-10-11' OR 1=1", io: mem() }), /RECEIPT_DAY_INVALID/);
});

test('baglanti: araclar kayitli ve atanmis, uclar tanimli, sayfa sabit; makbuz hicbir sey calistirmaz', () => {
  const T = require('../services/core/tools').byName; const Crew = require('../services/crew');
  assert.equal(T.daily_receipt.risk, 'read'); assert.equal(T.undo_last.risk, 'internal'); assert.ok(Crew.ORCHESTRATOR_TOOLS.includes('undo_last')); assert.ok(Crew.SPECIALISTS.review.tools.includes('daily_receipt')); assert.ok(Crew.SPECIALISTS.review.tools.includes('skill_candidates'));
  const ro = src('services/hud/routes-operator.js'); assert.match(ro, /'GET', '\/receipt'/); assert.match(ro, /'GET', '\/api\/receipt'/); assert.match(ro, /'POST', '\/api\/receipt\/undo'[^\n]+\{ local: true \}/, 'geri alma yalniz bu bilgisayardan');
  const page = src('apps/hud/receipt.html'); assert.match(page, /\/api\/receipt\/undo/); assert.ok(!/innerHTML=[^;]*\+x\.text\+/.test(page), 'metinler kacirilarak yazilir');
  const code = src('services/operator/receipt.js'); for (const bad of ['requestApproval', '.decide(', 'grant(', 'constitution', 'child_process', 'fetch(']) assert.ok(!code.includes(bad), 'makbuz ' + bad + ' kullanmaz');
});

test('anlik kalici izin onerisi (2026-10-20): 14 gunde 3 onay + ret yok + izne acik + izinli degil; arac basina 14 gunde bir; yalniz oneri', () => {
  const R = require('../services/operator/receipt'); const now = new Date('2026-10-20T12:00:00');
  const mk = rows => { const st = {}; return { get: k => (k in st ? JSON.parse(JSON.stringify(st[k])) : null), put: (k, v) => { st[k] = JSON.parse(JSON.stringify(v)); }, history: () => rows }; };
  const ok = t => ({ tool: t, status: 'done' }), cls = t => ({ grantable: t !== 'youtube_publish' }), off = () => false;
  let io = mk([ok('image_generate'), ok('image_generate')]); assert.equal(R.nudge('image_generate', { now, io, classify: cls, granted: off }), null, 'iki onay yetmez');
  io = mk([ok('image_generate'), ok('image_generate'), ok('image_generate')]);
  const n = R.nudge('image_generate', { now, io, classify: cls, granted: off }); assert.match(n, /image generate.*3 kez.*\/permissions/);
  assert.equal(R.nudge('image_generate', { now, io, classify: cls, granted: off }), null, 'ayni arac icin tekrar sormaz');
  assert.ok(R.nudge('image_generate', { now: new Date('2026-11-05T12:00:00'), io, classify: cls, granted: off }), '14 gun sonra yeniden');
  io = mk([ok('image_generate'), ok('image_generate'), ok('image_generate'), { tool: 'image_generate', status: 'rejected' }]); assert.equal(R.nudge('image_generate', { now, io, classify: cls, granted: off }), null, 'ret varsa sormaz');
  io = mk([ok('youtube_publish'), ok('youtube_publish'), ok('youtube_publish')]); assert.equal(R.nudge('youtube_publish', { now, io, classify: cls, granted: off }), null, 'izne kapali arac');
  io = mk([ok('image_generate'), ok('image_generate'), ok('image_generate')]); assert.equal(R.nudge('image_generate', { now, io, classify: cls, granted: () => true }), null, 'zaten izinli');
  const a = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8'); assert.ok(a.includes("require('../operator/receipt').nudge(row.tool)"));
  assert.equal(Object.keys(require('../services/core/tools').byName).some(n2 => /standing|permission_grant|always_allow/.test(n2)), false, 'ajanin izin verme araci yok');
});

test('2026-11-10 canli tur 2: "bugunku makbuzu goster" modelsiz; uzun ya da karisik cumle modele kalir', async () => {
  const R = require('../services/operator/receipt');
  for (const s of ['bugünkü makbuzu göster', 'makbuzu göster', 'Günlük makbuz', 'makbuz', 'hey mergen, bugünkü makbuzumu göster', "show today's receipt", 'receipt?']) assert.ok(R.intent(s), s);
  for (const s of ['dünkü makbuzu göster', 'makbuzu göster ve son işlemi geri al', 'fatura makbuzu oluştur', 'bugün ne yaptın', '']) assert.equal(R.intent(s), null, s);
  const t = R.intentText({ lines: ['Mergen bugun 3 islem yapti (2 farkli arac).', 'Dil modeli cagrisi yok.'], undoable: [{ id: 1, tool: 'note_add', label: 'Not: deneme' }] });
  assert.match(t, /^Mergen bugun 3 islem yapti/); assert.match(t, /geri alinabilir 1 islem var \(son: Not: deneme\)/); assert.match(t, /Ayrinti: \/receipt$/);
  assert.doesNotMatch(R.intentText({ lines: ['x'], undoable: [] }), /geri alinabilir/);
  const IR = require('../services/operator/intent-router');
  const r = await IR.route('bugünkü makbuzu göster', { channel: 'hud', persist: false }, {});
  assert.equal(r.fast, 'receipt'); assert.equal(r.provider, null); assert.match(r.reply, /Mergen bugun|Ayrinti: \/receipt/);
});

test('anti-library (D): kural kabulu hafizaya anti kaydi duser, secret redakte edilir, plan/oneride uyari notu eklenir (engellemez), unutulunca uyari kalkar', () => {
  const Mind = require('../services/core/contextual-mind');
  const PA = require('../services/core/plan-approval');
  const SG = require('../services/operator/suggestions');
  const scanner = require('../services/core/secret-scanner');

  const { db } = require('../services/core/db');
  const mind = new Mind({ db, testMode: false, workspace: 'anti-test-' + Math.random().toString(36).slice(2, 8) });

  // 1. Kural kabulu -> hafizaya anti kaydi duser, secret redakte edilir
  const secretKey = 'AIzaSy' + 'A'.repeat(33);
  const rec = R.saveAntiRule(mind, {
    tool: 'note_add',
    reason: `uygunsuz ton; secret=${secretKey}`,
    now: NOW,
  });

  assert.ok(rec && rec.id, 'kayit id donmeli');
  const saved = mind.store.getMemory(rec.id);
  assert.equal(saved.type, 'procedural');
  assert.equal(saved.user_confirmed, 1);
  assert.match(saved.tags, /anti/);
  assert.doesNotMatch(saved.content, new RegExp(secretKey), 'secret hafizaya sizmamali');
  assert.equal(scanner.scanText(saved.content).length, 0, 'secret scanner temiz olmali');

  // 2. getAntiRules ve checkAntiRules
  const antiRules = R.getAntiRules(mind);
  assert.equal(antiRules.length, 1);
  assert.equal(antiRules[0].id, rec.id);

  const matched = R.checkAntiRules(mind, ['note_add']);
  assert.equal(matched.length, 1);
  assert.equal(matched[0].tool, 'note_add');

  // 3. Plan onayi on kontrolu: engellenmez, aciklamaya uyari notu eklenir
  const planArgs = {
    title: 'Not Alma Akışı',
    steps: [{ tool: 'note_add', args: { text: 'deneme' }, why: 'not alma' }],
  };
  const desc = PA.describe(planArgs, { mind });
  assert.match(desc, /⚠️ Uyarı: "note_add" daha önce şu nedenle reddedildi/, 'uyari notu plana eklenmeli');
  assert.doesNotMatch(desc, /GECERSIZ PLAN/, 'plan engellenmemeli');

  // 4. Oneri karti: kart engellenmez, uyari notu ve dusuk oncelik alir
  const mockD = {
    killed: false, approvals: [], backlog: { items: [] }, contentCounts: [],
    lastContentAt: null, lastDraftAt: null, failingWorkflows: [], cost: [],
    lastBackupAt: null, codeChanges: [],
    proactive: [{ id: 'proactive:note_add', kind: 'workflow_suggest', priority: 2, title: 'Not Planı', detail: 'Yeni not alma önerisi: note_add', action: { type: 'open', href: '/store', label: 'Mağaza' } }],
    antiRules,
  };
  const cards = SG.rules(mockD, NOW);
  const pCard = cards.find(c => c.id === 'proactive:note_add');
  assert.ok(pCard, 'oneri karti uretilmeli (engellenmez)');
  assert.match(pCard.detail, /⚠️ Daha önce şu nedenle reddettiniz/);
  assert.equal(pCard.priority, 3, 'oncelik 3 seviyesine dusurulmeli');

  // 5. Unutulunca (forget / tombstone) uyari kalkar
  mind.forget(rec.id, 'kullanici kurali kaldirdi');
  assert.equal(R.getAntiRules(mind).length, 0, 'unutulan kural aktif listeden kalkmali');
  assert.equal(R.checkAntiRules(mind, ['note_add']).length, 0);

  const cleanDesc = PA.describe(planArgs, { mind });
  assert.doesNotMatch(cleanDesc, /⚠️ Uyarı/, 'unutulunca plandaki uyari kalkmali');
});
