// Insan kanali kurali (eski Weekend Test Mode'dan tasindi; artik her zaman acik): planli/arka plan kanallarinda bilgisayar ve
// tarayici eylemi kendiliginden calismaz. Okuma araci engellenir, etkili arac kalici izin kullanamaz ve birebir onaya duser.
// Gecici DB; gercek ag, surec veya dis yazma YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const guard = require('../services/core/guard');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const HUMAN_ONLY = ['pcuse_propose_edit', 'pcuse_apply_edit', 'desktop_click', 'desktop_type', 'browser_safe_click', 'browser_click', 'browser_type', 'browser_capture_secret', 'run_powershell'];

test('planli/arka plan kanalinda bilgisayar ve tarayici: okuma engellenir, etkili arac onaya yukselir', () => {
  assert.deepEqual([...guard.AUTONOMOUS_CHANNELS].sort(), ['background', 'engage', 'goal', 'mcp', 'openai', 'schedule', 'scheduler', 'trend', 'workflow']);
  for (const ch of guard.AUTONOMOUS_CHANNELS) {
    for (const t of HUMAN_ONLY) { const p = guard.check(t, 'write', { channel: ch }); assert.ok(p.escalate && !p.block, t + ' @' + ch); }
    assert.ok(guard.check('screen_look', 'read', { channel: ch }).block, 'screen_look @' + ch);
    assert.deepEqual(guard.check('note_add', 'write', { channel: ch }), {}, 'diger araclar etkilenmez');
  }
});

test('tam yetki 7. adim: planli kanalda K0 okuma ve uygulama acma serbest; oturum izniyle onaysiz eylemler de onaya duser', () => {
  for (const ch of guard.AUTONOMOUS_CHANNELS) {
    for (const t of guard.AUTONOMOUS_FREE) { assert.equal(guard.HUMAN_ONLY_TOOLS.test(t), false, t); for (const r of ['read', 'internal']) assert.deepEqual(guard.check(t, r, { channel: ch }), {}, t + ' @' + ch); }
    for (const t of ['ui_click', 'ui_type', 'window_control']) { const p = guard.check(t, 'internal', { channel: ch }); assert.ok(p.escalate && !p.block, t + ' internal @' + ch); }
    for (const t of ['file_change', 'file_delete', 'program_install', 'run_powershell']) assert.ok(guard.check(t, 'write', { channel: ch }).escalate, t + ' @' + ch);
    assert.ok(guard.check('pcuse_read_file', 'read', { channel: ch }).block, 'okuma tipi insan araci engellenir');
  }
  const { byName } = require('../services/core/tools'); for (const t of guard.AUTONOMOUS_FREE) assert.ok(byName[t], 'kayitli: ' + t);
  // Uzman yolu: escalate donen internal arac dogrudan calismaz, onay kuyruguna duser
  assert.match(src('services/crew.js'), /else if \(pol\.escalate \|\| !require\('\.\/core\/risk'\)\.isFree\(risk\)\) \{ if \(this\.agent\)/);   // 2026-10-18: serbest siniflar core/risk.js
});

test('uzman yolunda escalate: internal arac onaya duser (calistirilmaz)', async () => {
  const Crew = require('../services/crew'); const { byName } = require('../services/core/tools'); let ran = 0; const asked = [];
  const real = byName.window_control.run; byName.window_control.run = () => { ran++; return 'calisti'; };
  const llm = { n: 0, async chat() { return this.n++ ? { text: 'bitti' } : { text: '', toolCalls: [{ id: '1', name: 'window_control', args: { action: 'lock' } }] }; } };
  try { const c = new Crew({ eventBus: { emit() {} }, llm, services: {} }); c.agent = { requestApproval: (n, a, ch) => { asked.push([n, ch]); return { id: 9, tool: n }; } };
    const out = await c.delegate('operator', 'ekrani kilitle', 'workflow');
    assert.equal(ran, 0, 'planli kanalda dogrudan calismadi'); assert.deepEqual(asked, [['window_control', 'workflow']]); assert.match(out, /#9 window_control/);
  } finally { byName.window_control.run = real; }
});

test('insan kanalinda mevcut akis degismez', () => {
  for (const ch of ['hud', 'telegram', 'phone', undefined]) {
    for (const t of HUMAN_ONLY) assert.deepEqual(guard.check(t, 'write', { channel: ch }), {}, t + ' @' + ch);
    assert.deepEqual(guard.check('screen_look', 'read', { channel: ch }), {});
  }
});

test('kill switch insan kanali kuralindan once gelir', () => {
  const before = guard.killed();
  try { guard.setKill(true, 'test'); assert.match(guard.check('browser_safe_click', 'write', { channel: 'workflow' }).block, /Kill switch/); }
  finally { guard.setKill(before, 'test'); }
});

test('baglanti: ajan ve uzman kanali kurala iletir; eski test kipi kodu yok', () => {
  assert.match(src('services/core/agent.js'), /guard\.check\(call\.name, risk, \{ tainted, channel, args: call\.args \}\)/);
  assert.match(src('services/crew.js'), /G\.check\(c\.name, risk, \{ tainted, channel, args: c\.args \}\)/);
  // Kalici izin yolu escalate durumunda kullanilmaz (ajan ve uzman)
  assert.match(src('services/core/agent.js'), /else if \(!browserCloudApproval && !pol\.escalate && APPROVAL_RISKS\.has\(risk\)/);
  assert.match(src('services/crew.js'), /&& !pol\.escalate && !tainted/);
  for (const f of ['services/core/weekend-test-policy.js', 'scripts/weekend-test-mode.js']) assert.equal(fs.existsSync(path.join(__dirname, '..', f)), false, f);
  for (const f of ['services/core/agent.js', 'services/core/llm.js', 'services/crew.js', 'services/capability-matrix.js'])
    assert.doesNotMatch(src(f), /weekend-test-policy|weekendTest|weekendActive/i, f);
});
