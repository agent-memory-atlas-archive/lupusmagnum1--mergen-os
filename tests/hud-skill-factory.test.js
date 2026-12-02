// Faz 4 HUD: yalniz taslak Skill Factory gorunumu. Statik + yerel HUD sunucusu (gecici DB, gecici calisma alani).
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const PAGE = read('skill-factory.html'); const JS = PAGE.slice(PAGE.lastIndexOf('<script>'));
const IDX = read('index.html'), VN = read('assets/hud-vnext.js');
const I = require('../apps/hud/assets/hud-i18n.js');
const L = require('../services/skills/factory/lifecycle');

test('sayfa: uc banner, terfi/yayin/workflow kontrolu yok, yalniz skill-factory uclari; tek POST yalniz form gonderiminde', () => {
  for (const b of ['Draft only', 'Sandbox evaluation required', 'Human promotion required']) assert.match(PAGE, new RegExp('<span class="banner">' + b + '</span>'));
  assert.doesNotMatch(PAGE, /<button[^>]*>[^<]*(Promote|Release|Activate|Publish|workflow)/i, 'terfi/yayin/etkinlestirme dugmesi yok');
  assert.doesNotMatch(JS, /\/promote|\/release|\/activate|\/api\/skills\/|\/api\/schedules|\/api\/approvals\/\d|setMode|https?:\/\//);
  const urls = [...JS.matchAll(/fetch\((['`])([^'`]+)\1/g)].map(m => m[2]); assert.ok(urls.length >= 4);
  for (const u of urls) assert.match(u, /^\/api\/skill-factory\//, u);
  const posts = [...JS.matchAll(/fetch\(([^;]*?)method:'POST'/g)].map(m => m[1]); assert.equal(posts.length, 1); assert.match(posts[0], /'\/api\/skill-factory\/request'/);
  const loadFn = JS.slice(JS.indexOf('async function load()'), JS.indexOf("$('form').onsubmit")); assert.doesNotMatch(loadFn, /POST/, 'salt-okunur yukleme POST yapmaz');
  assert.match(JS, /s\.status===404/); assert.match(JS, /'The Skill Factory activates after the next Mergen restart\.'/);
  assert.match(JS, /'No skill drafts yet\.'/); assert.match(JS, /awaiting_approval:\['crimson','AWAITING HUMAN PROMOTION'\]/);
  assert.match(PAGE, /<link rel="stylesheet" href="\/assets\/hud-surface\.css"><script src="\/assets\/hud-surface\.js"><\/script>/);
  assert.match(PAGE, /\.card\{[^}]*min-width:0;overflow:hidden;overflow-wrap:anywhere\}/); assert.match(PAGE, /body\{[^}]*overflow-x:hidden\}/);
  const keys = [...JS.matchAll(/T\('([^']+)'\)/g)].map(m => m[1]).concat([...JS.matchAll(/\['(?:teal|amber|crimson|neutral)','([^']+)'\]/g)].map(m => m[1]));
  for (const k of new Set(keys)) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row && row.every(Boolean), k); }
  for (const k of ['Skill Factory', 'Request a draft', 'Describe the skill (read/internal only)', 'Optional name', 'Request draft (approval required)', 'No draft is written until you approve the request in Approvals.', 'Promotion is not available in this phase. Path: explicit approval → human review → git commit → Release Gate → separate promotion phase.', 'Sandbox evaluation required', 'Awaiting human promotion', 'Human promotion required (separate phase)'])
    assert.ok(I.ROWS.some(r => r[0] === k), k);
  assert.equal(I.dir('ar'), 'rtl'); assert.equal(I.t('Draft only', 'ar'), 'مسودة فقط');
});

test('kenar tepsisi: SYSTEM grubunda (HUD v2) benzersiz ikonlu giris; uc yoksa devre disi ve aciklamali', () => {
  assert.match(IDX, /<li><a href="\/factory" data-sheet="Skill workshop" data-tray="t-factory"><svg class="i" aria-hidden="true"><use href="#t-factory"\/><\/svg><span>Skill workshop<\/span><\/a><\/li>/);
  const build = IDX.slice(IDX.indexOf('>SYSTEM<'), IDX.indexOf('</ul>', IDX.indexOf('>SYSTEM<'))); assert.match(build, /href="\/skills"[\s\S]*href="\/factory"/);
  assert.match(IDX, /<symbol id="t-factory" viewBox="0 0 24 24">/);
  assert.match(VN, /if \(fac\) getJSON\('\/api\/skill-factory\/status'\)\.then\(/); assert.match(VN, /fac\.setAttribute\('aria-disabled', 'true'\)/);
  assert.match(VN, /hudToast\(T\(a\.getAttribute\('data-unavail-toast'\) \|\| 'Automation candidates activate after the next Mergen restart\.'\)\)/);
});

test('yerel HUD sunucusu: GET salt-okunur; istek yalniz onay kuyruguna gider, dosya yazmaz; kill switch fail-closed', async () => {
  const asked = []; const HUDServer = require('../services/hud-server');
  const hud = new HUDServer({ eventBus: bus(), agent: { requestApproval(tool, args, ch) { asked.push({ tool, args, ch }); return { id: 77 }; } }, services: {}, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const req = (method, p, body) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { host: '127.0.0.1:' + port, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ code: x.statusCode, d })); }); if (body) r.write(JSON.stringify(body)); r.end(); });
  const exists = () => fs.existsSync(L.draftsRoot()) ? fs.readdirSync(L.draftsRoot()) : [];
  try {
    const page = await req('GET', '/factory'); assert.equal(page.code, 200); assert.match(page.d, /Human promotion required/);
    const st = JSON.parse((await req('GET', '/api/skill-factory/status')).d); assert.equal(st.draftOnly, true); assert.equal(st.promotionAvailable, false); assert.equal(st.drafts, 0); assert.equal(st.toolRegistered, true);
    assert.deepEqual(JSON.parse((await req('GET', '/api/skill-factory/drafts')).d).items, []);
    assert.deepEqual(JSON.parse((await req('GET', '/api/skill-factory/intake')).d).items, []);
    assert.equal((await req('GET', '/api/skill-factory/drafts/draft-missing')).code, 404);
    assert.equal((await req('GET', '/api/skill-factory/drafts/..%2F..%2Fdata')).code, 404);
    for (const p of ['/api/skill-factory/promote', '/api/skill-factory/release', '/api/skill-factory/activate']) assert.equal((await req('POST', p, {})).code, 404, p);
    const r = await req('POST', '/api/skill-factory/request', { intent: 'Create a draft skill for analyzing weekly CSV performance reports.' });
    assert.equal(r.code, 200, r.d); const j = JSON.parse(r.d); assert.equal(j.approvalId, 77); assert.equal(j.written, false);
    assert.equal(asked.length, 1); assert.equal(asked[0].tool, 'skill_factory_draft'); assert.equal(asked[0].ch, 'hud'); assert.deepEqual(exists(), [], 'onaydan once dosya yok');
    assert.equal((await req('POST', '/api/skill-factory/request', { intent: 'short' })).code, 400);
    assert.equal((await req('POST', '/api/skill-factory/request', { intent: 'Create a draft skill for reports', name: '../x' })).code, 400);
    const guard = require('../services/core/guard'); const orig = guard.killed; guard.killed = () => true;
    try { assert.equal((await req('POST', '/api/skill-factory/request', { intent: 'Create a draft skill for analyzing reports' })).code, 423); } finally { guard.killed = orig; }
    assert.equal(asked.length, 1);
    // Taslak varken liste ve ayrinti (dogrudan derleyiciyle, gecici kokte)
    require('../services/skills/factory/draft-v2').createDraft({ intent: 'Create a draft skill for analyzing weekly CSV performance reports.', name: 'draft-ui-sample' });
    const list = JSON.parse((await req('GET', '/api/skill-factory/drafts')).d).items; assert.equal(list.length, 1); assert.equal(list[0].state, 'drafted'); assert.equal(list[0].next_step, 'Sandbox evaluation required');
    const det = JSON.parse((await req('GET', '/api/skill-factory/drafts/draft-ui-sample')).d); assert.equal(det.flags.registered, false); assert.match(det.skillMd, /Human promotion required/);
  } finally { hud.server.close(); }
});
