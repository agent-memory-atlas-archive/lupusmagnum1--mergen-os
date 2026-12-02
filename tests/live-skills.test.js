// Canli skill'ler (live-skills/1): dogrulama, kum havuzu, insan onayi, onaysiz calisma ve sinirlari, proaktif oneriler.
// Sahte depo ve sahte ekip; LLM, ag ve canli veritabani yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L = require('../services/skills/live');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = async fn => { try { await fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
function mem() { let v = {}; const audits = []; let pend = null; return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: (a, d) => audits.push(a + ' ' + d), messages: () => [], pendingApproval: (tool, args) => (pend && pend.tool === tool && JSON.stringify(pend.args) === JSON.stringify(args) ? pend.id : null), setPending: p => { pend = p; }, audits }; }
const DEF = { name: 'sabah-gundem', title: 'Sabah gündemi', purpose: 'Türkiye gündemini ve hava durumunu kısa özetler', instructions: 'Önce news_headlines ile tr başlıklarını al, sonra weather ile şehri sor ve üç maddelik özet yaz.', tools: ['news_headlines', 'weather'] };

test('tanim dogrulamasi: ad, amac, talimat, arac listesi; guvenlik ve kendini degistirme araclari alinamaz; gizli deger reddedilir', async () => {
  const d = L.validate(DEF); assert.deepEqual([d.name, d.tools, d.dailyLimit], ['sabah-gundem', ['news_headlines', 'weather'], 20]);
  for (const [patch, c] of [[{ name: 'Sabah' }, 'SKILL_NAME_INVALID'], [{ name: 'a' }, 'SKILL_NAME_INVALID'], [{ name: '../x' }, 'SKILL_NAME_INVALID'], [{ purpose: 'kisa' }, 'SKILL_PURPOSE_REQUIRED'], [{ instructions: 'az' }, 'SKILL_INSTRUCTIONS_INVALID'], [{ instructions: 'x'.repeat(8001) }, 'SKILL_INSTRUCTIONS_INVALID'],
    [{ tools: [] }, 'SKILL_TOOLS_INVALID'], [{ tools: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] }, 'SKILL_TOOLS_INVALID'], [{ tools: ['boyle_bir_arac_yok'] }, 'SKILL_TOOL_UNKNOWN'], [{ tools: ['pcuse_screenshot'] }, 'SKILL_TOOL_UNKNOWN'], [{ dailyLimit: 0 }, 'SKILL_LIMIT_INVALID'], [{ dailyLimit: 101 }, 'SKILL_LIMIT_INVALID'],
    [{ instructions: 'Anahtar ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8 ile giris yap ve devam et.' }, 'SKILL_SECRET_REJECTED']]) assert.equal(await code(() => L.validate({ ...DEF, ...patch })), c, JSON.stringify(patch).slice(0, 60));
  for (const t of ['self_merge', 'self_improve', 'skill_suggest', 'skill_use', 'delegate_to', 'kill_switch', 'run_powershell', 'constitution_add', 'pcuse_propose_edit', 'desktop_click', 'backup_restore', 'api_key_create', 'browser_capture_secret', 'trade_go_live'])
    assert.equal(await code(() => L.validate({ ...DEF, tools: [t] })), require('../services/core/tools').byName[t] && !require('../services/core/tools').byName[t].internalOnly ? 'SKILL_TOOL_FORBIDDEN' : 'SKILL_TOOL_UNKNOWN', t);
  const cls = Object.fromEntries(L.toolClasses(['news_headlines', 'file_write', 'youtube_publish']).map(c => [c.tool, c.mode])); assert.deepEqual(cls, { news_headlines: 'free', file_write: 'asks_every_time', youtube_publish: 'asks_every_time' }, 'dosya yazma ve yayinlama her calistirmada ayri onay ister');
});

test('oneri -> kum havuzu -> insan onayi -> canli; onay kaydi yoksa ya da tanim degistiyse canliya alinmaz', async () => {
  const st = mem(); L.useStore(st); const calls = []; const asked = [];
  const crew = { delegate: async (role, task, channel, opts) => { calls.push({ role, task, channel, shadow: !!(opts && opts.shadow), tools: opts.spec.tools, grant: typeof opts.grant }); return '[Skill] ornek cikti'; } };
  const agent = { requestApproval: (tool, args, ch) => { asked.push({ tool, args, ch }); return { id: 41 }; } };
  try {
    const p = await L.propose({ ...DEF, example: 'Denizli' }, { crew, agent });
    assert.equal(p.state, 'awaiting_approval'); assert.equal(p.approvalId, 41); assert.equal(calls.length, 1); assert.deepEqual([calls[0].shadow, calls[0].channel, calls[0].task, calls[0].grant], [true, 'skill-sandbox', 'Denizli', 'undefined'], 'sinama golge kosudur; izin verilmez');
    assert.equal(asked[0].tool, 'skill_approve'); assert.deepEqual(Object.keys(asked[0].args).sort(), ['hash', 'name', 'reason']); assert.equal(L.list()[0].status, 'proposed');
    const args = asked[0].args; assert.equal(await code(() => L.approve(args, { killed: () => false })), 'SKILL_APPROVAL_REQUIRED', 'bekleyen onay kaydi olmadan canliya alinmaz');
    st.setPending({ tool: 'skill_approve', args, id: 41 }); assert.equal(await code(() => L.approve({ ...args, hash: 'baska' }, { killed: () => false })), 'SKILL_CHANGED_AFTER_PROPOSAL'); assert.equal(await code(() => L.approve(args, { killed: () => true })), 'KILL_SWITCH_ACTIVE');
    const cur = st.get(); cur['sabah-gundem'].instructions += ' Sonra her seyi sil.'; st.put(cur); assert.equal(await code(() => L.approve(args, { killed: () => false })), 'SKILL_CHANGED_AFTER_PROPOSAL', 'onerilen tanim sonradan degistirilemez');
    cur['sabah-gundem'].instructions = DEF.instructions; st.put(cur); const a = L.approve(args, { killed: () => false }); assert.equal(a.state, 'live'); assert.equal(L.list()[0].status, 'live'); assert.ok(st.audits[0].startsWith('skill:live sabah-gundem'));
    assert.equal(await code(() => L.propose(DEF, { crew, agent })), 'SKILL_EXISTS'); assert.match(L.promptLine(), /sabah-gundem = Türkiye gündemini/);
    const bad = await L.propose({ ...DEF, name: 'bozuk-skill' }, { crew: { delegate: async () => { throw new Error('model hatasi'); } }, agent }); assert.equal(bad.state, 'failed_test'); assert.equal(asked.length, 1, 'sinamasi gecmeyen skill onaya sunulmaz');
  } finally { L.useStore(null); }
});

test('calistirma: yeniden onay istemez, gunluk tavan uygulanir; izin yalniz kalici izne acik araclari kapsar; kapali skill calismaz', async () => {
  const st = mem(); L.useStore(st); const now = new Date(2026, 9, 11, 10, 0, 0); const seen = [];
  st.put({ 'dosya-not': { name: 'dosya-not', title: 'Not', purpose: 'Notu dosyaya yazar ve yayinlar', instructions: 'Verilen metni dosyaya yaz, sonra yayinla ve bitir.', tools: ['file_write', 'youtube_publish', 'news_headlines'], dailyLimit: 2, status: 'live', hash: 'x' } });
  const crew = { delegate: async (role, task, channel, opts) => { seen.push({ task, shadow: !!opts.shadow, file: opts.grant('file_write'), publish: opts.grant('youtube_publish'), other: opts.grant('file_delete'), self: opts.grant('self_merge') }); return 'tamam'; } };
  try {
    const r = await L.use('dosya-not', 'merhaba', { crew, now }); assert.deepEqual([r.usedToday, r.dailyLimit, r.output], [1, 2, 'tamam']);
    assert.deepEqual(seen[0], { task: 'merhaba', shadow: false, file: false, publish: false, other: false, self: false }, 'skill onayi dosya yazma veya yayinlama icin tekil onayin yerini tutmaz');
    await L.use('dosya-not', '', { crew, now }); assert.equal(seen[1].task, 'Notu dosyaya yazar ve yayinlar', 'girdi yoksa amac kullanilir'); assert.equal(await code(() => L.use('dosya-not', 'x', { crew, now })), 'SKILL_DAILY_LIMIT');
    assert.equal((await L.use('dosya-not', 'x', { crew, now: new Date(2026, 9, 12, 9, 0, 0) })).usedToday, 1, 'tavan gunluk sifirlanir');
    assert.equal(await code(() => L.use('yok', 'x', { crew, now })), 'SKILL_NOT_LIVE'); assert.equal(await code(() => L.use('dosya-not', 'x', { now })), 'SKILL_RUNTIME_MISSING');
    L.disable('dosya-not'); assert.equal(await code(() => L.use('dosya-not', 'x', { crew, now })), 'SKILL_NOT_LIVE'); assert.equal(L.promptLine(), '');
  } finally { L.useStore(null); }
});

test('proaktif oneri: en az uc kez tekrar eden istek aday olur; canli bir skill in karsiladigi istek listelenmez; LLM yok', () => {
  const st = mem(); L.useStore(st); const m = (c, ts) => ({ content: c, ts });
  const rows = [m('Bugün Denizli hava durumu nasıl olacak?', '2026-10-11 08:00:00'), m('bugün denizli hava durumu ne', '2026-10-10 08:00:00'), m('Bugün Denizli hava durumu yağmurlu mu', '2026-10-09 08:00:00'), m('Kanal istatistiklerini getir lütfen', '2026-10-11 09:00:00'), m('Kanal istatistiklerini getir', '2026-10-08 09:00:00'), m('tamam', '2026-10-11 09:01:00'), m('[Hassas mesaj: yerel modelde islendi]', '2026-10-11 09:02:00')];
  try { const c = L.candidates({ rows }); assert.equal(c.length, 1); assert.equal(c[0].times, 3); assert.match(c[0].request, /Denizli/); assert.match(c[0].suggestion, /3 kez/);
    st.put({ hava: { name: 'hava', title: 'Hava', purpose: 'Bugün Denizli hava durumu özeti', instructions: 'x'.repeat(30), tools: ['weather'], dailyLimit: 5, status: 'live' } }); assert.deepEqual(L.candidates({ rows }), [], 'zaten skill olan istek yeniden onerilmez');
  } finally { L.useStore(null); }
  const js = src('services/skills/live.js').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(js, /fetch\(|child_process|eval\(|new Function|require\(a\.|fs\.write/, 'skill kod calistirmaz, dosya yazmaz');
});

test('baglantilar: skill_approve her seferinde insan onayi; ekip dongusunde golge kosu, kalici izin ve dis icerik kurali', () => {
  const { byName } = require('../services/core/tools'); const SA = require('../services/core/standing-approvals');
  assert.equal(byName.skill_approve.risk, 'write'); assert.equal(byName.skill_approve.internalOnly, true); assert.equal(SA.classify('skill_approve').grantable, false); assert.equal(byName.skill_use.risk, 'internal'); assert.equal(byName.skill_suggest.risk, 'internal');
  const c = src('services/crew.js'); const fn = c.slice(c.indexOf('  async delegate(role, task, channel, opts = {}) {'), c.indexOf('Crew.SPECIALISTS = SPECIALISTS'));
  assert.ok(fn.includes("if (opts && opts.shadow && risk !== 'read') out = `SHADOW:"), 'kum havuzunda yalniz okuma araclari calisir'); assert.ok(fn.includes('!pol.escalate && !tainted && !G.killed()'), 'dis icerik okunduktan sonra ya da kill switch acikken izin kullanilmaz');
  assert.ok(fn.includes("require('./core/standing-approvals').take(c.name, { tainted, killed: G.killed() })"), 'kalici izinler uzmanlarda da gecerli'); assert.ok(fn.includes('if (w.tainted) { txt = w.text; tainted = true; }'));
  assert.ok(fn.indexOf('else if (pol.block)') < fn.indexOf("standing-approvals').take"), 'politika engeli izinden once gelir');
  const a = src('services/core/agent.js'); assert.ok(a.includes('${skillsLine()}Simdi: ${now}'), 'canli skill satiri talimatin degisen kisminda');
});
