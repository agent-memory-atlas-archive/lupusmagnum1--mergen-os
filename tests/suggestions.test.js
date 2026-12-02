// Proaktif oneri kartlari: kural tabanli, salt-okunur, LLM'siz. Sahte okuyucularla; canli DB, ag veya model YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const SG = require('../services/operator/suggestions');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NOW = new Date('2026-10-10T12:00:00');
const ago = h => { const d = new Date(NOW.getTime() - h * 3600e3); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
// Sakin durum: her sey guncel, bekleyen is yok
const calm = () => ({ killed: false, approvals: [], backlog: { items: [] }, contentCounts: [{ status: 'published', n: 4 }], lastContentAt: ago(5), lastDraftAt: ago(5), failingWorkflows: [], cost: [{ scope: 'daily', state: 'ok' }], lastBackupAt: new Date(NOW.getTime() - 3600e3).toISOString(), codeChanges: [] });
const io = (d, store = {}) => ({ ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, () => { if (v instanceof Error) throw v; return v; }])), snoozed: () => store.v || {}, putSnoozed: v => { store.v = v; }, store });
const kinds = d => SG.rules(d, NOW).map(c => c.kind);

test('kurallar: sakin durumda kart yok; her sinyal kendi kartini uretir; oncelik sirasi sabit', () => {
  assert.deepEqual(kinds(calm()), []); const b = SG.build({}, { now: NOW, io: io(calm()) }); assert.deepEqual([b.cards.length, b.total, b.readOnly, b.usesLLM, b.note], [0, 0, true, false, 'Şu an önerecek bir şey yok.']);
  assert.deepEqual(kinds({ ...calm(), killed: true }), ['kill_switch']);
  assert.deepEqual(kinds({ ...calm(), approvals: [{ id: 1, tool: 'video_studio_render', ts: ago(2) }, { id: 2, tool: 'office_create', ts: ago(1) }] }), ['approvals_pending']);
  assert.deepEqual(kinds({ ...calm(), approvals: [{ id: 1, tool: 'x', ts: ago(30) }, { id: 2, tool: 'y', ts: ago(1) }] }), ['approvals_stale'], 'eski istek varsa tek kart');
  assert.deepEqual(kinds({ ...calm(), codeChanges: [{ id: 'mc-1', project: 'demo', files: 2 }] }), ['code_change_pending']);
  assert.deepEqual(kinds({ ...calm(), failingWorkflows: ['daily-brief'] }), ['workflow_failing']); assert.deepEqual(kinds({ ...calm(), cost: [{ scope: 'daily', state: 'warning' }] }), ['cost_warning']);
  assert.deepEqual(kinds({ ...calm(), contentCounts: [{ status: 'ready', n: 2 }] }), ['content_review']);
  const bl = { items: [{ id: 7, title: 'How GPS works', channel: 'explains', score: 81, canResubmit: true, retryable: true }, { id: 8, title: 'Waiting', score: 99, canResubmit: false, retryable: true }, { id: 9, title: 'Broken', score: 95, canResubmit: true, retryable: false }] };
  const c = SG.rules({ ...calm(), backlog: bl }, NOW); assert.deepEqual(c.map(x => x.id), ['backlog_resubmit:7']); assert.match(c[0].title, /^1 içerik fikri/); assert.match(c[0].detail, /How GPS works/); assert.deepEqual(c[0].action, { type: 'open', href: '/backlog', label: 'Bekleyen Fikirler' });
  assert.deepEqual(kinds({ ...calm(), lastContentAt: ago(24 * 6) }), ['content_gap']); assert.deepEqual(kinds({ ...calm(), lastContentAt: null }), ['content_gap']); assert.deepEqual(kinds({ ...calm(), lastContentAt: ago(24 * 6), backlog: bl }), ['backlog_resubmit'], 'bekleyen fikir varken yeni fikir onerilmez');
  assert.deepEqual(kinds({ ...calm(), lastDraftAt: ago(24 * 9) }), ['drafts_gap']); assert.deepEqual(kinds({ ...calm(), lastBackupAt: new Date(NOW.getTime() - 9 * 24 * 3600e3).toISOString() }), ['backup_old']);
  const all = SG.rules({ killed: true, approvals: [{ id: 1, tool: 'x', ts: ago(30) }], backlog: bl, contentCounts: [{ status: 'ready', n: 1 }], lastContentAt: ago(1), lastDraftAt: null, failingWorkflows: ['a'], cost: [{ scope: 'daily', state: 'blocked' }], lastBackupAt: null, codeChanges: [{ id: 'mc-1', project: 'p', files: 1 }] }, NOW);
  assert.deepEqual(all.map(x => x.kind), ['kill_switch', 'approvals_stale', 'workflow_failing', 'cost_warning', 'code_change_pending', 'backlog_resubmit', 'content_review', 'drafts_gap', 'backup_old']); assert.deepEqual(all.map(x => x.priority), [1, 1, 1, 1, 2, 2, 2, 3, 3]);
  for (const k of all) assert.ok(SG.KINDS.includes(k.kind));
});

test('kartlar hicbir sey calistirmaz: eylem yalniz yerel sayfa baglantisi veya kullanicinin gonderecegi metin', () => {
  const all = SG.rules({ killed: true, approvals: [{ id: 1, tool: 'x', ts: ago(30) }], backlog: { items: [{ id: 7, title: 't', canResubmit: true, retryable: true }] }, contentCounts: [{ status: 'ready', n: 1 }], lastContentAt: null, lastDraftAt: null, failingWorkflows: ['a'], cost: [{ scope: 'd', state: 'warning' }], lastBackupAt: null, codeChanges: [{ id: 'c', project: 'p', files: 1 }] }, NOW)
    .concat(SG.rules({ ...calm(), lastContentAt: null }, NOW));
  for (const c of all) { assert.ok(['open', 'ask'].includes(c.action.type), c.kind); if (c.action.type === 'open') assert.match(c.action.href, /^\/[a-z-]*$/, 'yalniz yerel sayfa'); else { assert.ok(c.action.prompt.length > 20); assert.match(c.action.prompt, /üretme|Paylaşma/, 'istek metni yan etkisiz adim ister'); } }
  const mod = src('services/operator/suggestions.js'); for (const bad of ['requestApproval', 'runTool', 'llm.chat', 'fetch(', 'http', 'child_process', '.decide(', 'UPDATE approvals', 'INSERT INTO approvals', 'DELETE ']) assert.ok(!mod.includes(bad), bad);
  assert.deepEqual([...mod.matchAll(/INSERT INTO (\w+)/g)].map(m => m[1]), ['ops_state'], 'tek yazma: gizleme kaydi');
});

test('dayaniklilik: okunamayan veri o kurali atlar; hic veri yoksa kart uretmez (uydurmaz)', () => {
  assert.deepEqual(kinds({}), []); const broken = io({ ...calm(), approvals: new Error('db'), backlog: new Error('x'), lastDraftAt: new Error('no table'), cost: new Error('y'), failingWorkflows: ['wf'] });
  assert.deepEqual(SG.build({}, { now: NOW, io: broken }).cards.map(c => c.kind), ['workflow_failing']);
  assert.deepEqual(kinds({ ...calm(), approvals: [{ id: 1, tool: 'x', ts: 'garbage' }] }), ['approvals_pending'], 'tarihi okunamayan istek eski sayilmaz');
  const many = SG.build({}, { now: NOW, io: io({ killed: true, approvals: [{ id: 1, tool: 'x', ts: ago(30) }], backlog: { items: [{ id: 7, title: 't', canResubmit: true, retryable: true }] }, contentCounts: [{ status: 'ready', n: 1 }], lastContentAt: ago(1), lastDraftAt: null, failingWorkflows: ['a'], cost: [{ scope: 'd', state: 'blocked' }], lastBackupAt: null, codeChanges: [{ id: 'c', project: 'p', files: 1 }] }) });
  assert.deepEqual([many.cards.length, many.total], [SG.LIMITS.max, 9], 'en cok alti kart gosterilir');
});

test('"simdi degil": yalniz var olan kart gizlenir; sure dolunca geri gelir; geri getir hepsini acar', () => {
  const src2 = io({ ...calm(), failingWorkflows: ['a'], lastDraftAt: null });
  assert.deepEqual(SG.build({}, { now: NOW, io: src2 }).cards.map(c => c.id), ['workflow_failing', 'drafts_gap']);
  assert.throws(() => SG.snooze('nope', {}, { now: NOW, io: src2 }), e => e.code === 'SUGGESTION_NOT_FOUND'); assert.throws(() => SG.snooze(null, {}, { now: NOW, io: src2 }), e => e.code === 'SUGGESTION_NOT_FOUND');
  const s = SG.snooze('drafts_gap', { days: 2 }, { now: NOW, io: src2 }); assert.equal(s.until, new Date(NOW.getTime() + 2 * 24 * 3600e3).toISOString());
  const b = SG.build({}, { now: NOW, io: src2 }); assert.deepEqual([b.cards.map(c => c.id), b.hidden, b.total], [['workflow_failing'], 1, 2]);
  assert.equal(SG.build({}, { now: NOW, io: src2, includeSnoozed: true }).cards.find(c => c.id === 'drafts_gap').snoozedUntil, s.until);
  assert.deepEqual(SG.build({}, { now: new Date(NOW.getTime() + 3 * 24 * 3600e3), io: src2 }).cards.map(c => c.id).includes('drafts_gap'), true, 'sure dolunca geri gelir');
  assert.equal(SG.snooze('workflow_failing', { days: 9999 }, { now: NOW, io: src2 }).until, new Date(NOW.getTime() + SG.LIMITS.snoozeDaysMax * 24 * 3600e3).toISOString(), 'sure tavani');
  assert.equal(SG.restore({ now: NOW, io: src2 }).cards.length, 2); assert.deepEqual(src2.store.v, {});
});

test('baglantilar: arac salt-okunur; uclar; gizleme yalniz yerel; sayfa kart metnini HTML olarak yorumlamaz ve yalniz yerel baglanti acar', (t0) => {
  // Arac gercek saati kullanir; ornek veri sabit NOW'a gore yazildi. Saat NOW'a sabitlenir, yoksa test gun gectikce yeni "eski yedek" kartlari gorur.
  t0.mock.timers.enable({ apis: ['Date'], now: NOW.getTime() });
  const { byName } = require('../services/core/tools'); const t = byName.suggestions_list; assert.ok(t); assert.equal(t.risk, 'read'); assert.ok(!t.internalOnly);
  SG.useIo(io({ ...calm(), failingWorkflows: ['a'], lastContentAt: null })); const out = t.run({}, {}); SG.useIo(null);
  assert.deepEqual(out.cards.map(c => [c.where, !!c.suggestedRequest]), [['/operator', false], [null, true]]);
  const ro = src('services/hud/routes-operator.js'); assert.match(ro, /\.add\('GET', '\/suggestions',/); assert.match(ro, /\.add\('GET', '\/api\/suggestions', safe\(/);
  for (const p of ['snooze', 'restore', 'create-workflow']) assert.match(ro, new RegExp("\\.add\\('POST', '/api/suggestions/" + p + "',[^\\n]*\\{ local: true \\}\\)"), p);
  assert.match(src('services/operator/briefing.js'), /b\.suggestions = require\('\.\/suggestions'\)\.build\(services\)\.cards\.slice\(0, 3\)/);
  const page = src('apps/hud/suggestions.html'); assert.match(page, /hiçbir şeyi çalıştırmaz/); assert.match(page, /\$\{esc\(c\.title\)\}/); assert.match(page, /\$\{esc\(c\.detail\)\}/); assert.match(page, /\$\{esc\(a\.prompt\)\}/);
  assert.match(page, /\/\^\\\/\[a-z0-9\\\/-\]\*\$\/\.test\(a\.href\|\|''\)/, 'yalniz yerel yol baglanti olur');
  assert.deepEqual([...new Set([...page.matchAll(/'(\/api\/[^']+)'/g)].map(m => m[1]))].sort(), ['/api/suggestions', '/api/suggestions/create-workflow', '/api/suggestions/restore', '/api/suggestions/snooze']);
  for (const bad of ['/api/approvals', '/api/command', 'approve', 'eval(']) assert.ok(!page.includes(bad), bad);
  assert.match(page, /<meta charset="utf-8"><script src="\/assets\/hud-dialog\.js"><\/script><script src="\/assets\/hud-theme\.js"><\/script>/);
});

test('blocked_work: sahte services/jobs ile tikanan is kart uretir; tikanma yoksa uretmez; ayni is iki kez kart olmaz; snooze edilmis gosterilmez', () => {
  // 1. Tıkanma yokken kart yok
  const noBlock = io({
    ...calm(),
    jobs: { running: [{ id: 1, tool: 'video_edit', state: 'running' }], queued: [{ id: 2, tool: 'image_generate', state: 'queued', queuedSec: 60 }], recent: [] }
  });
  const b1 = SG.build({}, { now: NOW, io: noBlock });
  assert.equal(b1.cards.some(c => c.kind === 'blocked_work'), false);

  // 2. Uzun süre sırada kalan iş (10+ dk / 600+ sn) -> blocked_work kartı üretir
  const longQueue = io({
    ...calm(),
    jobs: { running: [], queued: [{ id: 3, tool: 'video_studio_render', label: 'Mergen Tanıtım', state: 'queued', queuedSec: 750 }], recent: [] }
  });
  const b2 = SG.build({}, { now: NOW, io: longQueue });
  const c2 = b2.cards.find(c => c.id === 'blocked_work:3');
  assert.ok(c2, 'uzun sure bekleyen is icin kart olusmali');
  assert.equal(c2.kind, 'blocked_work');
  assert.match(c2.title, /uzun süredir/i);
  assert.match(c2.detail, /Mergen Tanıtım/);
  assert.match(c2.detail, /Operatör/);
  assert.equal(c2.action.type, 'open');
  assert.equal(c2.action.href, '/operator');

  // 3. Maliyet blocked iken bekleyen iş
  const costBlocked = io({
    ...calm(),
    cost: [{ scope: 'daily', state: 'blocked' }],
    jobs: { running: [], queued: [{ id: 4, tool: 'longform_create', state: 'queued', queuedSec: 30 }], recent: [] }
  });
  const b3 = SG.build({}, { now: NOW, io: costBlocked });
  const c3 = b3.cards.find(c => c.id === 'blocked_work:4');
  assert.ok(c3, 'butce doluyken bekleyen is icin kart olusmali');
  assert.equal(c3.priority, 1);
  assert.match(c3.title, /bütçe/i);
  assert.match(c3.detail, /bütçesi dolduğu için/);

  // 4. Bağlantı eksikliğinden başarısız olan son iş
  const connFailed = io({
    ...calm(),
    jobs: { running: [], queued: [], recent: [{ id: 5, tool: 'slack_send', status: 'failed', error: 'AUTH_REQUIRED: token expired' }] }
  });
  const b4 = SG.build({}, { now: NOW, io: connFailed });
  const c4 = b4.cards.find(c => c.id === 'blocked_work:5');
  assert.ok(c4, 'baglanti hatasindan dusen is icin kart olusmali');
  assert.match(c4.title, /bağlantı sorunu/i);
  assert.equal(c4.action.href, '/integrations');

  // 5. Aynı iş iki kez kart olmaz
  const dupCheck = SG.rules({
    ...calm(),
    jobs: { running: [], queued: [{ id: 6, tool: 'video_studio_render', state: 'queued', queuedSec: 900 }], recent: [] }
  }, NOW);
  assert.equal(dupCheck.filter(c => c.id === 'blocked_work:6').length, 1);

  // 6. Snooze edilmiş gösterilmez
  const srcIo = io({
    ...calm(),
    jobs: { running: [], queued: [{ id: 7, tool: 'image_generate', state: 'queued', queuedSec: 800 }], recent: [] }
  });
  assert.ok(SG.build({}, { now: NOW, io: srcIo }).cards.some(c => c.id === 'blocked_work:7'));
  SG.snooze('blocked_work:7', { days: 1 }, { now: NOW, io: srcIo });
  assert.equal(SG.build({}, { now: NOW, io: srcIo }).cards.some(c => c.id === 'blocked_work:7'), false, 'snooze edilen kart gizlenmeli');
  assert.equal(SG.build({}, { now: NOW, io: srcIo, includeSnoozed: true }).cards.some(c => c.id === 'blocked_work:7'), true);
});

test('connection_health: saglikli durumda kart yok; hata ve kota durumunda 3 parcali kart; snooze calisir', () => {
  // 1. Saglikli: kart yok
  const okD = {
    ...calm(),
    connectionHealth: { state: 'ok', warnings: [], detail: 'Tüm bağlantılar ve kotalar normal.' },
  };
  assert.deepEqual(SG.rules(okD, NOW).filter(c => c.kind === 'connection_health'), []);

  // 2. Servis hatasi: connection_health karti uretir
  const errD = {
    ...calm(),
    connectionHealth: {
      state: 'bad',
      warnings: [{ service: 'notion', type: 'error', detail: 'OAuth expired', days: 2 }],
      detail: 'notion bağlantısı hata veriyor (2 gündür)',
    },
  };
  const errCards = SG.rules(errD, NOW).filter(c => c.kind === 'connection_health');
  assert.equal(errCards.length, 1);
  assert.equal(errCards[0].id, 'connection_health:notion');
  assert.equal(errCards[0].priority, 2);
  assert.match(errCards[0].title, /notion bağlantısı hata veriyor/);
  assert.match(errCards[0].detail, /2 gündür hata veriyor/);
  assert.deepEqual(errCards[0].action, { type: 'open', href: '/integrations', label: 'Bağlantılar' });

  // 3. Token suresi dolumu ve 429 uyarilari
  const warnD = {
    ...calm(),
    connectionHealth: {
      state: 'warn',
      warnings: [
        { service: 'google_workspace', account: 'test@example.com', type: 'token_expiring', daysLeft: 2 },
        { service: 'rate_limit', type: 'rate_limit_frequent', count: 4 },
      ],
      detail: 'uyari',
    },
  };
  const warnCards = SG.rules(warnD, NOW).filter(c => c.kind === 'connection_health');
  assert.equal(warnCards.length, 2);
  assert.ok(warnCards.some(c => c.id === 'connection_health:google_workspace:test@example.com'));
  assert.ok(warnCards.some(c => c.id === 'connection_health:rate_limit'));

  // 4. Snooze calisir
  const errIo = io(errD);
  assert.ok(SG.build({}, { now: NOW, io: errIo }).cards.some(c => c.id === 'connection_health:notion'));
  SG.snooze('connection_health:notion', { days: 1 }, { now: NOW, io: errIo });
  assert.equal(SG.build({}, { now: NOW, io: errIo }).cards.some(c => c.id === 'connection_health:notion'), false);
});

test('memory_cleanup: celiski veya eskiyen kural varsa kart uretir; eylem /mind; snooze calisir', () => {
  // 1. Temiz durumda kart yok
  const cleanD = {
    ...calm(),
    memoryReport: { conflicts: [], staleCandidates: [], recentDecayed: 0, summary: 'Hafızada çelişen veya eskiyen kural bulunamadı.' },
  };
  assert.deepEqual(SG.rules(cleanD, NOW).filter(c => c.kind === 'memory_cleanup'), []);

  // 2. Celiski + eskiyen kural kart uretir
  const reportD = {
    ...calm(),
    memoryReport: {
      conflicts: [{ a: { id: 1 }, b: { id: 2 }, status: 'possible_conflict' }],
      staleCandidates: [{ id: 3, summary: 'eski kural', unusedDays: 100 }],
      recentDecayed: 0,
      summary: '1 kural çifti çelişiyor, 1 kural 3+ aydır kullanılmıyor',
    },
  };
  const cards = SG.rules(reportD, NOW).filter(c => c.kind === 'memory_cleanup');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].id, 'memory_cleanup');
  assert.equal(cards[0].priority, 2);
  assert.match(cards[0].title, /1 kural çiftiniz çelişiyor görünüyor, 1 kural 3\+ aydır kullanılmıyor/);
  assert.match(cards[0].detail, /Hafıza sayfasını açabilirsiniz/);
  assert.deepEqual(cards[0].action, { type: 'open', href: '/mind', label: 'Hafıza' });

  // 3. Snooze calisir
  const srcIo = io(reportD);
  assert.ok(SG.build({}, { now: NOW, io: srcIo }).cards.some(c => c.id === 'memory_cleanup'));
  SG.snooze('memory_cleanup', { days: 1 }, { now: NOW, io: srcIo });
  assert.equal(SG.build({}, { now: NOW, io: srcIo }).cards.some(c => c.id === 'memory_cleanup'), false);
});
