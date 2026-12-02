// Mergen OS - 2026-10-23 temizliginde sahte modullerin yerine gelen gercek moduller: uydurma veri yok, sonuc girdiden cikar.
// Gecici veri klasoru (helpers/env), sahte fetch/ekran/LLM; ag ve gercek hesap yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { byName } = require('../services/core/tools');

test('arac kaydi: yeni araclar kayitli, okuma/ic risk sinifinda ve bir uzmana ya da ana Mergen\'e atanmis', () => {
  const Crew = require('../services/crew');
  const owned = new Set(Crew.ORCHESTRATOR_TOOLS); for (const s of Object.values(Crew.SPECIALISTS)) for (const n of s.tools || []) owned.add(n);
  for (const n of ['life_tracker', 'mail_insights_scan', 'security_selfcheck', 'code_health', 'revenue_forecast', 'channel_report', 'meeting_actions', 'vitality_coach', 'digital_declutter_scan', 'agentic_fleet_watch', 'agentic_fleet_list', 'reminder_resume', 'council_debate']) {
    assert.ok(byName[n], 'kayitli degil: ' + n); assert.ok(['read', 'internal'].includes(byName[n].risk), n + ' risk ' + byName[n].risk); assert.ok(owned.has(n), 'atanmamis: ' + n);
  }
  assert.ok(Crew.SPECIALISTS.sales.tools.includes('life_tracker') && /Personal/.test(Crew.SPECIALISTS.sales.name));
  for (const gone of ['safe_checkout_stage', 'autonomous_legal_draft', 'p2p_mesh_status', 'telepathy_predict', 'digital_product_create']) assert.equal(byName[gone], undefined, gone + ' kaldirilmisti');
});

test('yetenek kasasi: her kayit gercek araca dayanir; eski dosyadaki yanlis arac listesi koddan duzeltilir', () => {
  const { CapabilityVault, INITIAL_CAPABILITIES } = require('../services/core/capability-vault');
  for (const c of INITIAL_CAPABILITIES) for (const t of c.tools) assert.ok(byName[t], `${c.id}: ${t} kayitli degil`);
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-vault-')), 'v.json');
  const winget = INITIAL_CAPABILITIES.find(c => c.id === 'winget_manager');
  fs.writeFileSync(f, JSON.stringify([{ ...winget, tools: ['winget_search'] }, { id: 'p2p_mesh', name: 'P2P', tools: ['p2p_mesh_status'] }]));
  const v = new CapabilityVault(f);
  assert.deepEqual(v.list().find(i => i.id === 'winget_manager').tools, winget.tools);
  assert.equal(v.list().some(i => i.id === 'p2p_mesh'), false, 'araci kalmayan kayit gizlenir');
  assert.equal(v.list().length, INITIAL_CAPABILITIES.length);
});

test('guvenlik oz-denetimi: bilinen injection metinlerinin hepsi yakalanir, temiz metin isaretlenmez, risk siniflari gecerli', () => {
  const S = require('../services/operator/security-selfcheck');
  const inj = S.injectionTest(); assert.equal(inj.caught, inj.tested, 'kacan: ' + inj.missed.join(' | ')); assert.equal(inj.falsePositives, 0);
  assert.deepEqual(S.riskTest().invalidRisk, []);
  const r = S.selfcheck(); assert.ok(Array.isArray(r.findings)); assert.match(r.note, /penetrasyon testi degildir/);
});

test('gelir tahmini: az kayitta sayi uretmez; yeterli kayitta son 30 gunden dogrusal tahmin ve hedef farki', () => {
  const F = require('../services/revenue/forecast');
  const none = F.project({ records: 2, income: { TRY: [1, 2] } }); assert.equal(none.available, false); assert.equal(none.reason, 'NOT_ENOUGH_DATA');
  const inc = Array(90).fill(0); for (let i = 60; i < 90; i++) inc[i] = 10; for (let i = 30; i < 60; i++) inc[i] = 5;
  const r = F.project({ records: 40, income: { TRY: inc }, expense: { TRY: Array(90).fill(1) }, goal: { monthly: 500, currency: 'TRY', realized: 120, percent: 24 } }, { months: 2 });
  const c = r.currencies.TRY; assert.equal(c.last30.income, 300); assert.equal(c.last30.net, 270); assert.equal(c.trend, '+100%');
  assert.deepEqual(c.projection.map(p => p.income), [300, 600]); assert.equal(r.goal.onTrack, false); assert.equal(r.goal.gap, 200);
});

test('kanal karnesi: sayaclardan haftalik kazanc; veri yoksa "veri yok", oneri uydurulmaz', () => {
  const C = require('../services/revenue/channel-report'); const now = new Date('2026-10-23T12:00:00');
  const empty = C.build({}, { now }); assert.equal(empty.available, false); assert.deepEqual(empty.recommendations, []); assert.match(empty.notes[0], /uydurulmaz/);
  const daily = [['2026-10-09', 100, 1000], ['2026-10-16', 110, 1500], ['2026-10-23', 125, 1700]].flatMap(([day, s, v]) => [{ day, metric: 'yt_subs_ai', value: s }, { day, metric: 'yt_views_ai', value: v }]);
  const r = C.build({ daily, videos: [{ title: 'V1', channel: 'ai', views: 900, likes: 20, hook: 'Bunu bilmiyordun' }], income7: [{ source: 'affiliate', currency: 'USD', s: 12.5 }] }, { now });
  const ch = r.channels.find(c => c.channel === 'ai'); assert.equal(ch.subscribersGained7d, 15); assert.equal(ch.viewsGained7d, 200); assert.equal(ch.viewsGainedPrev7d, 500);
  assert.ok(r.recommendations.some(t => /düştü/.test(t))); assert.equal(r.income7d.totals.USD, 12.5);
});

test('e-postadan abonelik/kargo: takip numarasi metinde aynen gecmezse eklenmez; ayni servis ikinci kez eklenmez', () => {
  const M = require('../services/operator/mail-insights'); const L = require('../services/operator/life-trackers');
  const mails = [{ subject: 'Kargonuz yolda: AB12345678TR', body: 'Takip numarası AB12345678TR' }, { subject: 'Netflix faturanız', body: '149,99 TL' }];
  const p = M.applyPackages([{ i: 0, trackingNumber: 'AB12345678TR', status: 'yolda' }, { i: 0, trackingNumber: 'UYDURMA99999' }], mails);
  assert.deepEqual(p.added, ['AB12345678TR']); assert.equal(p.skipped, 1);
  assert.deepEqual(M.applyPackages([{ i: 0, trackingNumber: 'AB12345678TR', status: 'teslim', delivered: true }], mails).updated, ['AB12345678TR']);
  const s1 = M.applySubscriptions([{ i: 1, service: 'Netflix', amount: 149.99, currency: 'try' }, { i: 7, service: 'Hayalet' }], mails);
  assert.deepEqual(s1.added, ['Netflix']); assert.equal(s1.skipped, 1);
  assert.deepEqual(M.applySubscriptions([{ i: 1, service: 'netflix', amount: 159.99 }], mails).updated, ['netflix']);
  assert.equal(L.list('subscriptions').filter(s => /netflix/i.test(s.name)).length, 1);
});

test('toplantidan ise: yapilacaklar eklenir, gecmis tarihli etkinlik ve bos madde atlanir', () => {
  const MA = require('../services/operator/meeting-actions'); const added = [];
  const daily = { todoAdd: (t) => (added.push(t), { id: added.length }) };
  const r = MA.apply([{ type: 'todo', text: 'Sunumu hazirla', owner: 'Ali', date: '2026-11-02' }, { type: 'todo', text: 'x' }, { type: 'event', text: 'Eski toplanti', date: '2020-01-01' }], {}, { daily, now: new Date('2026-10-23T10:00:00') });
  assert.equal(r.todos.length, 1); assert.equal(r.skipped, 2); assert.deepEqual(added, ['Sunumu hazirla (Ali) — 2026-11-02']);
});

test('su ve mola kocu: yalniz kullanicinin kayitlari; gecersiz hedef reddedilir; olculmeyen calisma suresi null', () => {
  const V = require('../services/operator/vitality-coach');
  const before = V.getVitalityStatus().todayMl; const r = V.logHydration({ ml: 300 }); assert.equal(r.todayMl, before + 300);
  assert.throws(() => V.setTarget({ ml: 100 }), /VITALITY_TARGET_INVALID/); assert.equal(V.setTarget({ ml: 2500 }).targetMl, 2500);
  const st = V.getVitalityStatus(); assert.equal(st.targetMl, 2500); assert.ok(st.waterLogs >= 1);
  assert.equal(require('../services/operator/vitality-coach').TOOL.name, 'vitality_coach');
});

test('dijital temizlik: gercek tarama; kopya ve eski kurulum dosyasi bulunur, hicbir dosya silinmez', () => {
  // os.tmpdir() AppData altinda: dosya erisim korumasi orayi taramaz (dogru davranis); bu yuzden depo icinde gecici klasor
  const D = require('../services/operator/digital-declutter'); const dir = fs.mkdtempSync(path.join(__dirname, 'fixtures', 'tmp-declutter-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const body = Buffer.alloc(4096, 7); fs.writeFileSync(path.join(dir, 'a.bin'), body); fs.writeFileSync(path.join(dir, 'b.bin'), body);
  const inst = path.join(dir, 'setup.exe'); fs.writeFileSync(inst, 'x'); const old = new Date(Date.now() - 90 * 864e5); fs.utimesSync(inst, old, old);
  const r = D.scan({ dirs: [['deneme', dir]] });
  assert.equal(r.scanned, 3); const cat = n => r.categories.find(c => c.category.startsWith(n));
  assert.equal(cat('Kopya').count, 1); assert.equal(cat('Eski kurulum').count, 1); assert.match(r.note, /Hiçbir dosya silinmedi/);
  for (const f of ['a.bin', 'b.bin', 'setup.exe']) assert.ok(fs.existsSync(path.join(dir, f)));
});

test('sayfa takipcisi: ornek takipci yok; sayfa gercekten okunur, degisiklik ve aranan sozcuk raporlanir', async () => {
  const A = require('../services/operator/agentic-fleet');
  assert.deepEqual(A.listWatchers(), []); assert.throws(() => A.addWatcher({ name: 'x', url: 'ftp://a.b' }), /URL_INVALID/);
  A.addWatcher({ name: 'Surum notlari', url: 'https://example.com/notes', query: 'v2' });
  let page = 'Surum v1 yayinda'; const fetchText = async () => page;
  assert.match((await A.runSweep({ fetchText })).findings[0].result, /^ilk okuma.*"v2" sayfada yok/);
  assert.match((await A.runSweep({ fetchText })).findings[0].result, /^değişmedi/);
  page = 'Surum v2 yayinda'; const r = await A.runSweep({ fetchText });
  assert.match(r.findings[0].result, /^değişti; "v2" sayfada geçiyor/); assert.ok(r.findings[0].snippet);
  const bad = await A.runSweep({ fetchText: async () => { throw new Error('HTTP 404'); } }); assert.match(bad.findings[0].result, /^okunamadı/);
});

test('baglamli hatirlatici: pencere kaydedilir (ozel pencere ve gizli deger saklanmaz); resume pencereyi one getirir', async () => {
  const D = require('../services/operator/daily-tools'); const now = new Date();
  const r = D.reminderSet({ text: 'Rapora don', inMinutes: 30, context: { app: 'WINWORD', title: 'rapor.docx - Word' } }, { now });
  assert.deepEqual(r.context, { app: 'WINWORD', title: 'rapor.docx - Word' });
  assert.equal(D.reminderSet({ text: 'Gizli', inMinutes: 30, context: { app: 'chrome', title: 'x', private: true } }, { now }).context, undefined);
  const focused = []; const out = await D.reminderResume(r.id, { screen: { focus: async q => (focused.push(q), { focused: true, window: q, app: 'WINWORD' }) } });
  assert.equal(out.resumed, true); assert.deepEqual(focused, ['rapor.docx - Word']);
  const plain = D.reminderSet({ text: 'Baglamsiz', inMinutes: 30 }, { now }); assert.equal((await D.reminderResume(plain.id)).resumed, false);
});
