// Kalici izinler: siniflandirma, verme/geri alma, gunluk tavan, dis icerik ve kill switch kurallari, ajan dongusu ve HUD route'lari.
// Gercek ag, surec veya dis yazma YOK. Gecici DB.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db } = require('../services/core/db'); require('../services/ops'); require('../services/core/agent');
const SA = require('../services/core/standing-approvals');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const T = { note_save: { name: 'note_save', risk: 'write', description: 'not' }, mail_send: { name: 'mail_send', risk: 'external', description: 'gonder' }, file_delete: { name: 'file_delete', risk: 'write', description: 'sil' }, pay: { name: 'pay', risk: 'money' },
  look: { name: 'look', risk: 'read' }, kill_switch: { name: 'kill_switch', risk: 'write' }, youtube_publish: { name: 'youtube_publish', risk: 'write' }, dyn: { name: 'dyn', risk: () => 'external' } };
const mem = () => { let v = {}; const log = []; return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: (a, d) => log.push(a + ' ' + d), log }; };

test('siniflandirma: okuma izne gerek duymaz; guvenlik ve birebir-onay araclari kapali; geri alinamaz turler ayri sinif', () => {
  assert.equal(SA.classify('look', T).reason, 'NO_APPROVAL_NEEDED'); assert.equal(SA.classify('nope', T).reason, 'UNKNOWN_TOOL'); assert.equal(SA.classify('kill_switch', T).reason, 'SAFETY_PLANE');
  assert.equal(SA.classify('youtube_publish', T).reason, 'EXACT_APPROVAL_ONLY'); assert.equal(SA.classify('dyn', T).grantable, false, 'riski calisma aninda belirlenen arac kapali');
  const n = SA.classify('note_save', T); assert.deepEqual([n.grantable, n.irreversible, n.defaultLimit, n.maxLimit, n.phrase], [true, false, 50, 500, null]);
  for (const k of ['mail_send', 'file_delete', 'pay']) { const c = SA.classify(k, T); assert.deepEqual([c.grantable, c.reason, c.irreversible], [false, 'EXACT_APPROVAL_ONLY', true], k); }
  const real = require('../services/core/tools').byName; for (const k of [...SA.EXACT_BOUND, ...SA.SAFETY_PLANE]) if (real[k]) assert.equal(SA.classify(k, real).grantable, false, k);
  assert.equal(SA.classify('office_create', real).grantable, true); assert.equal(SA.classify('run_powershell', real).grantable, false); assert.equal(SA.classify('file_delete', real).grantable, false);
  assert.deepEqual([SA.classify('browser_safe_click', real).grantable, SA.classify('browser_safe_click', real).irreversible], [true, false]);
  for (const name of ['browser_click', 'browser_type', 'file_write', 'ops_export', 'ops_shadow', 'integration_quarantine_credentials', 'pcuse_screenshot', 'context_correct', 'skill_factory_draft'])
    assert.deepEqual([SA.classify(name, real).grantable, SA.classify(name, real).reason], [false, 'EXACT_APPROVAL_ONLY']);
});

test('guvenli browser click yalniz form disi sekme ve disclosure kontrollerini kabul eder', () => {
  const { safeClickTarget } = require('../services/core/browser');
  for (const target of [
    { tag: 'button', label: 'Menu', type: 'button', inForm: false, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null },
    { tag: 'button', label: 'More options', type: 'button', inForm: false, ariaDisabled: null, ariaExpanded: 'false', ariaHaspopup: 'menu' },
    { tag: 'summary', label: 'Details', type: '', inForm: false, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null },
    { tag: 'div', role: 'tab', label: 'Results', type: '', inForm: false, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null }
  ]) assert.equal(safeClickTarget(target), true, JSON.stringify(target));
  for (const target of [
    { tag: 'a', label: 'Menu', type: '', inForm: false, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null },
    { tag: 'a', role: 'tab', label: 'Results', type: '', inForm: false, link: true, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null },
    { tag: 'button', label: 'Submit', type: 'submit', inForm: false, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null },
    { tag: 'button', label: 'Menu', type: 'button', inForm: true, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null },
    { tag: 'button', label: 'Delete account', type: 'button', inForm: false, ariaDisabled: null, ariaExpanded: 'false', ariaHaspopup: null },
    { tag: 'input', label: 'Search', type: 'text', inForm: false, ariaDisabled: null, ariaExpanded: null, ariaHaspopup: null },
    { tag: 'button', label: 'Expand', type: 'button', inForm: false, ariaDisabled: 'true', ariaExpanded: null, ariaHaspopup: null }
  ]) assert.equal(safeClickTarget(target), false, JSON.stringify(target));
});

test('verme: yalniz geri alinabilir araclarda kalici izin; tavan sinirlari; geri alma ve denetim kaydi', () => {
  const s = mem(); SA.useStore(s);
  assert.deepEqual(SA.grant('note_save', {}, T), { tool: 'note_save', enabled: true, dailyLimit: 50, irreversible: false });
  assert.throws(() => SA.grant('mail_send', {}, T), /STANDING_NOT_GRANTABLE_EXACT_APPROVAL_ONLY/);
  assert.throws(() => SA.grant('file_delete', {}, T), /STANDING_NOT_GRANTABLE_EXACT_APPROVAL_ONLY/);
  for (const name of ['browser_click', 'browser_type', 'file_write', 'ops_export', 'ops_shadow', 'integration_quarantine_credentials', 'pcuse_screenshot', 'context_correct', 'skill_factory_draft'])
    assert.throws(() => SA.grant(name), /STANDING_NOT_GRANTABLE_EXACT_APPROVAL_ONLY/, name);
  assert.throws(() => SA.grant('note_save', { dailyLimit: 501 }, T), /STANDING_LIMIT_INVALID/); assert.throws(() => SA.grant('note_save', { dailyLimit: 0 }, T), /STANDING_LIMIT_INVALID/); assert.throws(() => SA.grant('note_save', { dailyLimit: 2.5 }, T), /STANDING_LIMIT_INVALID/);
  for (const [k, code] of [['kill_switch', 'SAFETY_PLANE'], ['youtube_publish', 'EXACT_APPROVAL_ONLY'], ['look', 'NO_APPROVAL_NEEDED'], ['nope', 'UNKNOWN_TOOL']]) assert.throws(() => SA.grant(k, { confirm: 'KALICI IZIN: ' + k }, T), new RegExp('STANDING_NOT_GRANTABLE_' + code));
  assert.deepEqual(SA.list({}, T).filter(r => r.enabled).map(r => r.tool), ['note_save']); assert.equal(SA.list({}, T).some(r => r.tool === 'look'), false, 'okuma araclari listede yok');
  assert.deepEqual(SA.revoke('note_save'), { tool: 'note_save', enabled: false, revoked: true }); assert.equal(SA.revoke('note_save').revoked, false); assert.deepEqual(SA.revokeAll(), { revoked: 0 }); assert.deepEqual(SA.list({}, T).filter(r => r.enabled), []);
  assert.ok(s.log.some(l => l.startsWith('standing_approval:grant note_save'))); assert.ok(s.log.some(l => l.startsWith('standing_approval:revoke_all')));
});

test('kullanim: gunluk tavan, gun degisince sifirlanir; dis icerik sonrasi ve kill switch aciksa kullanilmaz; izinsiz arac onaya gider', () => {
  const s = mem(); SA.useStore(s); SA.grant('note_save', { dailyLimit: 2 }, T); const d1 = new Date('2026-10-09T10:00:00'), d2 = new Date('2026-10-10T09:00:00');
  assert.equal(SA.take('mail_send', { now: d1 }, T), false, 'izin verilmemis'); assert.equal(SA.take('note_save', { now: d1, tainted: true }, T), false, 'dis icerik sonrasi'); assert.equal(SA.take('note_save', { now: d1, killed: true }, T), false, 'kill switch');
  assert.equal(SA.take('note_save', { now: d1 }, T), true); assert.equal(SA.take('note_save', { now: d1 }, T), true); assert.equal(SA.take('note_save', { now: d1 }, T), false, 'tavan doldu');
  assert.equal(SA.list({ now: d1 }, T).find(r => r.tool === 'note_save').usedToday, 2); assert.equal(SA.take('note_save', { now: d2 }, T), true, 'yeni gun');
  const locked = { ...T, note_save: { name: 'note_save', risk: 'read' } }; assert.equal(SA.take('note_save', { now: d2 }, locked), false, 'arac artik izne uygun degilse izin gecersiz');
  const stale = mem(); stale.put({ mail_send: { enabled: true, dailyLimit: 5, used: {} } }); SA.useStore(stale);
  assert.equal(SA.take('mail_send', { now: d1 }, T), false, 'eski geri alinmaz izin kaydi yeni kurali asamaz');
  assert.ok(s.log.includes('standing_approval:use note_save 2/2'));
});

test('ajan dongusu: guvenli browser izni taint sonrasi calisir; genel browser click tekil onayda kalir', async () => {
  SA.useStore(null); const Agent = require('../services/core/agent'); const Tools = require('../services/core/tools'); let runs = 0;
  Tools.byName.test_note_tool = { name: 'test_note_tool', risk: 'write', description: 't', parameters: { type: 'object', properties: {} }, run: async () => { runs++; return 'tamam'; } };
  Tools.byName.test_fetch_tool = { name: 'test_fetch_tool', risk: 'read', description: 't', parameters: { type: 'object', properties: {} }, run: async () => 'dis sayfa' };
  try {
    const script = calls => { let i = 0; return { describe: () => 'x', isCloud: () => false, chat: async () => (i < calls.length ? { text: '', toolCalls: [{ id: 'c' + i, name: calls[i++], args: {} }] } : { text: 'bitti', toolCalls: [] }) }; };
    const pend = () => db.prepare("SELECT COUNT(*) n FROM approvals WHERE tool='test_note_tool' AND status='pending'").get().n;
    let ag = new Agent({ eventBus: bus(), llm: script(['test_note_tool']), services: {} }); await ag.handle('not al', { channel: 'test', persist: false }); assert.equal(runs, 0); assert.equal(pend(), 1, 'izin yokken onay kuyrugu');
    SA.grant('test_note_tool', { dailyLimit: 1 });
    ag = new Agent({ eventBus: bus(), llm: script(['test_note_tool', 'test_note_tool']), services: {} }); await ag.handle('not al', { channel: 'test', persist: false });
    assert.equal(runs, 1, 'kalici izinle bir kez calisti'); assert.equal(pend(), 2, 'tavan dolunca ikinci cagri onaya gitti');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM audit WHERE action='standing_approval:use'").get().n, 1); assert.equal(db.prepare("SELECT COUNT(*) n FROM audit WHERE action='tool:test_note_tool'").get().n, 1);
    SA.grant('browser_safe_click', { dailyLimit: 2 }); SA.grant('test_note_tool', { dailyLimit: 3 });
    let opened = 0, safeClicked = 0;
    ag = new Agent({ eventBus: bus(), llm: script(['browser_open', 'browser_safe_click', 'test_note_tool', 'browser_click']), services: {
      llm: { isCloud: () => false },
      browser: { open: async () => { opened++; return 'sayfa'; }, safeClick: async () => { safeClicked++; return 'acilan sayfa'; }, click: async () => 'clicked' }
    } });
    const browserResult = await ag.handle('menuyu ac', { channel: 'test', persist: false });
    assert.equal(opened, 1); assert.equal(safeClicked, 1, 'taint altinda yalniz kapsamli ve izinli browser araci calisir');
    assert.equal(runs, 1, 'guvenli tiklamanin sayfa ciktisi da taint olarak kalir');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM approvals WHERE tool='test_note_tool' AND status='pending'").get().n, 3, 'guvenli tiklama taint korumasini sifirlamaz');
    assert.equal(browserResult.pending.length, 2, 'genel browser_click yine tekil onay ister');
  } finally { delete Tools.byName.test_note_tool; delete Tools.byName.test_fetch_tool; SA.revokeAll(); }
  const a = src('services/core/agent.js'); assert.ok(a.includes("!browserCloudApproval && !pol.escalate && APPROVAL_RISKS.has(risk) && require('./standing-approvals').take(call.name, { tainted, killed: guard.killed() })"));
});

test('HUD: verme ve geri alma yalniz yerel; ajana acik bir verme araci yok; sayfa onay cumlesini gosterir', () => {
  const routes = src('services/hud/routes-ops.js'); assert.ok(routes.includes(".add('GET', '/permissions'")); assert.ok(routes.includes(".add('GET', '/api/permissions'"));
  for (const p of ['/api/permissions/grant', '/api/permissions/revoke']) { const i = routes.indexOf(".add('POST', '" + p + "'"); assert.ok(i > 0, p); assert.ok(routes.slice(i, routes.indexOf('.add(', i + 10)).includes('{ local: true }'), p); }
  const names = Object.keys(require('../services/core/tools').byName); assert.equal(names.some(n => /standing|permission_grant|always_allow/.test(n)), false);
  const page = src('apps/hud/permissions.html'); assert.ok(page.includes('data-phrase')); assert.ok(page.includes('Tüm izinleri geri al')); assert.doesNotMatch(page, /localStorage|setInterval/);
});

test('yetki genisletme (2026-10-20): geri alinabilir listesi, yerel cikti araclari dis icerikten sonra da, guvenlik cizgisi ayni', () => {
  const real = require('../services/core/tools').byName;
  for (const n of ['self_improve', 'trade_mode', 'trade_configure', 'trade_reset']) if (real[n]) assert.deepEqual([SA.classify(n, real).grantable, SA.classify(n, real).irreversible], [true, false], n);
  for (const n of ['self_merge', 'skill_factory_draft', 'trade_paper_session', 'run_powershell', 'file_delete', 'youtube_publish', 'program_install', 'ui_session_start', 'trade_go_live'])
    if (real[n]) assert.equal(SA.classify(n, real).grantable, false, n + ' kalici izne kapali kalir');
  // arac tanimindaki bayrak para/dis riskini acamaz
  const T2 = { x_send: { name: 'x_send', risk: 'external', reversible: true }, y_reset: { name: 'y_reset', risk: 'write', reversible: true }, z_reset: { name: 'z_reset', risk: 'write' } };
  assert.equal(SA.classify('x_send', T2).grantable, false); assert.equal(SA.classify('y_reset', T2).grantable, true); assert.equal(SA.classify('z_reset', T2).grantable, false);
  // dis icerikten sonra: yalniz yerel cikti araclari; ag kullanan ve gonderen araclar degil
  for (const n of ['image_generate', 'image_edit', 'video_edit', 'office_create']) assert.ok(SA.TAINT_SAFE.has(n), n);
  for (const n of ['social_visual_create', 'video_studio_render', 'file_change', 'self_improve', 'browser_click']) assert.equal(SA.TAINT_SAFE.has(n), false, n);
  const s = mem(); SA.useStore(s); const T3 = { image_generate: { name: 'image_generate', risk: 'write' }, file_change: { name: 'file_change', risk: 'write' } };
  SA.grant('image_generate', {}, T3); SA.grant('file_change', {}, T3);
  assert.equal(SA.take('image_generate', { tainted: true }, T3), true); assert.equal(SA.take('file_change', { tainted: true }, T3), false);
  assert.equal(SA.take('image_generate', { tainted: true, killed: true }, T3), false, 'kill switch her zaman ustte');
  SA.useStore(null);
});
