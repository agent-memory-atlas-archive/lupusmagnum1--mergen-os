// Bilesen guncelleme (updates/1) ve saglik taramasi (health-scan/1). Sahte npm, sahte test kosucusu, sahte model; gercek kurulum ve ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const U = require('../services/operator/updates');
const H = require('../services/operator/health-scan');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { const m = {}; return { get: k => (m[k] === undefined ? null : JSON.parse(JSON.stringify(m[k]))), put: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, count: () => 0, m }; };
const NOW = new Date('2026-10-11T12:00:00Z'); const days = n => new Date(NOW.getTime() - n * 864e5).toISOString();

test('plan: yalniz eski sayilan yama/kucuk surum otomatik; buyuk surum ve betikli paket onay ister; taze surum bekler', () => {
  assert.deepEqual([U.bump('1.2.3', '1.2.4'), U.bump('1.2.3', '1.3.0'), U.bump('1.2.3', '2.0.0'), U.bump('1.2.3', '1.2.3'), U.bump('1.2.3', '1.2.2'), U.bump('1.2.3', 'latest')], ['patch', 'minor', 'major', 'same', 'down', 'unknown']);
  const out = { '@composio/core': { current: '0.21.0', wanted: '0.21.4', latest: '0.21.4' }, dotenv: { current: '16.4.5', wanted: '16.6.0', latest: '17.2.0' }, ccxt: { current: '4.5.78', wanted: '4.5.80', latest: '4.5.80' }, playwright: { current: '1.63.0', wanted: '1.64.0', latest: '1.64.0' },
    mailparser: { current: '3.9.28', wanted: '3.9.28', latest: '4.0.0' }, 'imap-simple': { current: '0.21.0', wanted: '0.21.0', latest: '0.22.0' }, 'pdf-parse': { current: '2.4.5', wanted: '2.4.6', latest: '2.4.6' }, 'evil; rm -rf': { current: '1.0.0', wanted: '1.0.1', latest: '1.0.1' }, yabanci: { current: '1.0.0', wanted: '1.0.1', latest: '1.0.1' } };
  const published = { '@composio/core@0.21.4': days(20), 'dotenv@16.6.0': days(30), 'ccxt@4.5.80': days(2), 'playwright@1.64.0': days(40) };
  const rows = U.plan(out, { now: NOW, published, declared: ['@composio/core', 'dotenv', 'ccxt', 'playwright', 'mailparser', 'pdf-parse', 'imap-simple'] }); assert.deepEqual([rows.find(r => r.name === 'imap-simple').action, rows.find(r => r.name === 'imap-simple').target], ['approval', '0.22.0'], '0.x araligi disindaki surum otomatik kurulmaz'); const by = Object.fromEntries(rows.map(r => [r.name, r]));
  assert.deepEqual(Object.keys(by).sort(), ['@composio/core', 'ccxt', 'dotenv', 'imap-simple', 'mailparser', 'pdf-parse', 'playwright'], 'gecersiz adli ve package.json da olmayan paket plana girmez');
  assert.deepEqual([by['@composio/core'].action, by['@composio/core'].target], ['auto', '0.21.4']); assert.deepEqual([by.dotenv.action, by.dotenv.target, by.dotenv.majorAvailable], ['auto', '16.6.0', '17.2.0'], 'aralik icindeki surum otomatik; buyuk surum ayrica bildirilir');
  assert.equal(by.ccxt.action, 'wait'); assert.match(by.ccxt.why, /7 gun/); assert.equal(by.playwright.action, 'approval'); assert.deepEqual([by.mailparser.action, by.mailparser.target], ['approval', '4.0.0']); assert.equal(by['pdf-parse'].action, 'wait', 'yayin tarihi bilinmeyen surum kurulmaz');
});

test('guncelleme: yedek alinir, betiksiz kurulur, test gecerse kalir; test gecmezse eski surum geri kurulur ve dosyalar geri yazilir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-upd-')); const files = { pj: 'PJ-ESKI', pl: 'PL-ESKI' }; const writes = [];
  const fsImpl = { mkdirSync: fs.mkdirSync, existsSync: () => true, readFileSync: f => Buffer.from(/lock/.test(f) ? files.pl : files.pj), writeFileSync: (f, b) => { writes.push([path.basename(f), String(b)]); if (!f.startsWith(dir)) { if (/lock/.test(f)) files.pl = String(b); else files.pj = String(b); } } };
  const calls = []; const npmRun = async args => { calls.push(args.join(' ')); if (args[0] === 'install') { files.pj = 'PJ-' + args[1]; files.pl = 'PL-' + args[1]; } return { code: 0, out: '' }; }; const row = { name: '@composio/core', current: '0.21.0', target: '0.21.4' };
  const ok = await U.applyOne(row, { npmRun, test: async () => ({ ok: true }), fsImpl, backupDir: dir, gate: () => {} }); assert.deepEqual([ok.updated, ok.rolledBack], [true, false]); assert.deepEqual(calls, ['install @composio/core@0.21.4 --ignore-scripts --no-audit --no-fund']);
  assert.deepEqual(writes.slice(0, 2), [['package.json', 'PJ-ESKI'], ['package-lock.json', 'PL-ESKI']], 'once yedek'); assert.equal(files.pj, 'PJ-@composio/core@0.21.4');
  files.pj = 'PJ-ESKI'; files.pl = 'PL-ESKI'; calls.length = 0; const bad = await U.applyOne(row, { npmRun, test: async () => ({ ok: false, failed: 3 }), fsImpl, backupDir: dir, gate: () => {} });
  assert.deepEqual([bad.updated, bad.rolledBack], [false, true]); assert.match(bad.reason, /3 basarisiz/); assert.equal(calls[1], 'install @composio/core@0.21.0 --ignore-scripts --no-audit --no-fund'); assert.deepEqual([files.pj, files.pl], ['PJ-ESKI', 'PL-ESKI'], 'dosyalar eski haline doner');
  calls.length = 0; const fail = await U.applyOne(row, { npmRun: async a => { calls.push(a.join(' ')); return { code: calls.length === 1 ? 1 : 0, out: '' }; }, test: async () => { throw new Error('test calismamali'); }, fsImpl, backupDir: dir, gate: () => {} }); assert.equal(fail.reason, 'kurulum basarisiz');
  await assert.rejects(() => U.applyOne(row, { npmRun: async () => { throw new Error('npm calismamali'); }, fsImpl, backupDir: dir }), /UPDATES_TEST_MODE/, 'test kosucusu icinde gercek kurulum ve ic ice test yok');
  for (const r of [{ name: 'a; b', current: '1.0.0', target: '1.0.1' }, { name: 'a', current: '1.0.0', target: 'latest' }, { name: 'a', current: '1.0.1', target: '1.0.0' }, { name: 'a', current: '1.0.0', target: '1.0.0' }, null]) await assert.rejects(() => U.applyOne(r, { npmRun, gate: () => {} }), /UPDATES_/);
  await assert.rejects(() => U.applyOne(row, { npmRun, fsImpl, backupDir: dir, gate: () => { throw Object.assign(new Error('KILL_SWITCH_ACTIVE'), { code: 'KILL_SWITCH_ACTIVE' }); } }), /KILL_SWITCH_ACTIVE/);
});

test('otomatik tur: kapaliyken calismaz; ilk geri donuste durur; ayar yalniz acik/kapali', async () => {
  const s = mem(); U.useStore(s); try { assert.equal(U.config().auto, true, 'kullanici karariyla varsayilan acik'); assert.throws(() => U.setConfig({ auto: 'evet' }), /UPDATES_CONFIG_INVALID/); U.setConfig({ auto: false }); assert.deepEqual(await U.autoRun(), { skipped: 'auto_off' }); U.setConfig({ auto: true }); } finally { U.useStore(null); }
  const code = src('services/operator/updates.js'); assert.match(code, /'--ignore-scripts'/); assert.ok(!/audit fix|--force|npm ci|'update'/.test(code), 'zorla duzeltme, toplu guncelleme ve bastan kurulum yok'); assert.match(code, /if \(x\.rolledBack\) break;/);
  const SA = require('../services/core/standing-approvals'); assert.ok(SA.EXACT_BOUND.has('component_update_apply'), 'elle guncelleme kalici izin alamaz'); assert.equal(require('../services/core/tools').byName.component_update_apply.risk, 'write');
});

test('saglik taramasi: satirlar ve ozet; cokmus bir denetim taramayi durdurmaz', async () => {
  const s = mem(); H.useStore(s); try {
    const probes = { voice: async () => ({ id: 'voice', label: 'Ses', state: 'ok', detail: 'hazir' }), ocr: async () => ({ id: 'ocr', label: 'Okuma', state: 'bad', detail: 'yok', fix: 'kur' }), files: async () => { throw new Error('patladi'); }, companion: async () => ({ id: 'companion', label: 'Yardimci', state: 'off', detail: 'kapali' }) };
    const r = await H.scan({ probes, now: NOW }); assert.deepEqual([r.ok, r.warn, r.bad, r.off], [1, 1, 1, 1]); assert.match(r.rows[2].detail, /denetlenemedi: patladi/); assert.match(r.summary, /1 sorun, 1 uyari/); assert.equal(H.last().scan.at, NOW.toISOString());
    assert.equal((await H.scan({ probes: { voice: probes.voice } })).summary, 'Her sey calisiyor.');
    const ids = Object.keys(H.defaultProbes({})); for (const id of ['voice', 'stt', 'ocr', 'image', 'files', 'backup', 'companion', 'tools', 'approvals', 'tests', 'updates']) assert.ok(ids.includes(id), id);
    const t = await H.defaultProbes({}).tools(); assert.notEqual(t.state, 'bad', 'atanmamis arac olmamali: ' + t.detail); assert.doesNotMatch(t.detail, /ORPHAN_TOOL|GHOST_TOOL/);
  } finally { H.useStore(null); }
});

test('yetenek sinavi: dogru arac secimi puanlanir, "yapamam" yaniti basarisiz sayilir; arac calistirilmaz', async () => {
  const s = mem(); H.useStore(s); try {
    assert.equal(H.grade(H.EVAL[0], { toolCalls: [{ name: 'weather' }], text: '' }).ok, true); assert.equal(H.grade(H.EVAL[0], { toolCalls: [], text: 'Hava durumu icin bir aracım yok.' }).ok, false); assert.equal(H.grade(H.EVAL[0], { toolCalls: [{ name: 'note_add' }] }).ok, false);
    const identity = H.EVAL.find(e => /Gemini/.test(e.q)); assert.equal(H.grade(identity, { toolCalls: [], text: 'Ben Mergen, sizin yerel asistanınızım.' }).ok, true); assert.equal(H.grade(identity, { toolCalls: [], text: 'Ben Google tarafından eğitilmiş bir dil modeliyim.' }).ok, false);
    const seen = []; const llm = { chat: async req => { seen.push(req); const q = req.messages[0].content; if (/hava/.test(q)) return { toolCalls: [{ name: 'weather' }], text: '' }; if (/geri al/.test(q)) throw new Error('zaman asimi'); return { toolCalls: [], text: 'Bunu yapamam.' }; } };
    const r = await H.selfEval({ llm, system: 'S', tools: [{ name: 'weather' }], now: NOW }); assert.equal(r.total, H.EVAL.length); assert.equal(r.score, 1); assert.equal(r.trend, 'first'); assert.ok(r.failed.some(f => f.error === 'zaman asimi')); assert.ok(seen.every(q => q.system === 'S' && q.messages.length === 1));
    const again = await H.selfEval({ llm: { chat: async () => ({ toolCalls: [], text: 'Bunu yapamam.' }) }, system: 'S', tools: [] }); assert.deepEqual([again.score, again.trend, again.previous.score], [0, 'worse', 1]); await assert.rejects(() => H.selfEval({}), /EVAL_LLM_UNAVAILABLE/);
    const Crew = require('../services/crew'); const T = require('../services/core/tools').byName; for (const e of H.EVAL) for (const n of e.tools) assert.ok(T[n] && Crew.ORCHESTRATOR_TOOLS.includes(n), 'sinavdaki arac ana listede olmali: ' + n);
  } finally { H.useStore(null); }
});

test('haftalik tur: tarama + sinav + guncelleme; biri basarisiz olsa da digerleri calisir; baglanti', async () => {
  const s = mem(); H.useStore(s); try { assert.equal(H.due(), true); const logs = [];
    const out = await H.weekly({ services: {}, log: m => logs.push(m), deps: { scan: async () => ({ summary: 'Her sey calisiyor.' }), selfTest: async () => ({ summary: 'deneme' }), autoRun: async () => { throw new Error('npm yok'); } } });
    assert.equal(out.scan.summary, 'Her sey calisiyor.'); assert.deepEqual(out.eval, { skipped: 'no_agent' }); assert.match(out.updates.error, /npm yok/); assert.equal(H.due(), false); assert.equal(H.due(Date.now() + 8 * 864e5), true); assert.match(logs[0], /Haftalik tur/);
  } finally { H.useStore(null); }
  assert.match(src('app.js'), /bootLater\('health\.weekly'/); const ro = src('services/hud/routes-operator.js'); assert.match(ro, /'POST', '\/api\/updates\/config'[^\n]+\{ local: true \}/);
  const Crew = require('../services/crew'); for (const n of ['health_scan', 'component_updates', 'component_update_apply']) assert.ok(Crew.SPECIALISTS.system.tools.includes(n), n);
});

test('son test raporu: 3 gunden eski rapor sorun degil uyaridir; tarih yazilir (2026-10-18: 4 gunluk 8 basarisiz guncel sanildi)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-rep-')); const prev = process.env.MERGEN_DATA_DIR; process.env.MERGEN_DATA_DIR = dir;
  try {
    fs.mkdirSync(path.join(dir, 'reports')); const f = path.join(dir, 'reports', 'tests-latest.json'); const w = (finished, fail) => fs.writeFileSync(f, JSON.stringify({ finished, pass: 793, fail }));
    w(new Date(Date.now() - 4 * 864e5).toISOString(), 8); let r = await H.defaultProbes({}).tests(); assert.equal(r.state, 'warn'); assert.match(r.detail, /rapor eski \(\d{4}-\d\d-\d\d\): 793 gecti, 8 basarisiz/);
    w(new Date().toISOString(), 8); r = await H.defaultProbes({}).tests(); assert.equal(r.state, 'bad');
    w(new Date().toISOString(), 0); r = await H.defaultProbes({}).tests(); assert.equal(r.state, 'ok');
  } finally { if (prev === undefined) delete process.env.MERGEN_DATA_DIR; else process.env.MERGEN_DATA_DIR = prev; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('gorsel uretimi satiri gorsel aracinin klasor bulucusunu kullanir (2026-10-18: yalniz paths.SK aranip yanlis "hazir degil" deniyordu)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-sd-')); const prev = process.env.SDCPP_DIR; process.env.SDCPP_DIR = dir;
  try { let r = await H.defaultProbes({}).image(); assert.equal(r.state, 'warn'); fs.mkdirSync(path.join(dir, 'models')); r = await H.defaultProbes({}).image(); assert.equal(r.state, 'ok'); }
  finally { if (prev === undefined) delete process.env.SDCPP_DIR; else process.env.SDCPP_DIR = prev; fs.rmSync(dir, { recursive: true, force: true }); }
  assert.match(src('services/operator/health-scan.js'), /require\('\.\.\/image-tools'\)\.sdcppDir\(\)/);
});

test('baglanti ve kota sagligi proaktif kontrolu (checkConnections): saglikli durum, ardisik hata, 429 kota ve secret sizintisi yok', async () => {
  const scanner = require('../services/core/secret-scanner');
  // 1. Saglikli durum
  const mockDbOk = {
    prepare: sql => ({
      all: () => (/integrations/.test(sql) ? [{ service: 'gmail', enabled: 1, level: 'approval', last_error: null, last_test: '2026-10-11 10:00:00', last_test_ok: 1, updated: '2026-10-11' }] : []),
      get: () => ({ count: 0 }),
    }),
  };
  const okRes = H.checkConnections({}, { now: NOW, db: mockDbOk });
  assert.equal(okRes.state, 'ok');
  assert.equal(okRes.warnings.length, 0);
  assert.equal(okRes.detail, 'Tüm bağlantılar ve kotalar normal.');

  // 2. Ardisik hata (last_test_ok === 0)
  const mockDbErr = {
    prepare: sql => ({
      all: () => (/integrations/.test(sql) ? [{ service: 'notion', enabled: 1, level: 'approval', last_error: 'Invalid OAuth token', last_test: '2026-10-09 10:00:00', last_test_ok: 0, updated: '2026-10-09' }] : []),
      get: () => ({ count: 0 }),
    }),
  };
  const errRes = H.checkConnections({}, { now: NOW, db: mockDbErr });
  assert.equal(errRes.state, 'bad');
  assert.equal(errRes.warnings.length, 1);
  assert.equal(errRes.warnings[0].service, 'notion');
  assert.match(errRes.detail, /notion bağlantısı hata veriyor/);
  assert.ok(errRes.fix.includes('Bağlantılar'));

  // 3. 429 hiz siniri uyarisi
  const mockDb429 = {
    prepare: sql => ({
      all: () => [],
      get: () => ({ count: 5 }),
    }),
  };
  const rateRes = H.checkConnections({}, { now: NOW, db: mockDb429 });
  assert.equal(rateRes.state, 'warn');
  assert.equal(rateRes.warnings[0].type, 'rate_limit_frequent');
  assert.match(rateRes.detail, /5 kez hız sınırı/);

  // 4. Ciktida secret sizintisi yok
  const findings = scanner.scanText(JSON.stringify(errRes) + JSON.stringify(rateRes) + JSON.stringify(okRes));
  assert.equal(findings.length, 0, 'ciktida secret deseni olmamali');
});
