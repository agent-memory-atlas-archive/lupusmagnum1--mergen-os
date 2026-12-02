// Canli deneme motoru (live-trial/1, vizyon #9): puanlama, gerileme, deneme kanalinin hicbir sey yazmamasi, tur izi, oneri karti.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
require('../services/core/llm');
const Agent = require('../services/core/agent');
const T = require('../services/core/tools').byName;
const LT = require('../services/operator/live-trial');
const Sug = require('../services/operator/suggestions');

const memStore = () => { const m = new Map(); return { get: k => (m.has(k) ? JSON.parse(m.get(k)) : null), put: (k, v) => m.set(k, JSON.stringify(v)) }; };
const scripted = steps => { const calls = []; return { calls, last: 'test', isCloud: () => false, chat: async req => { calls.push(req); const s = steps[Math.min(calls.length - 1, steps.length - 1)]; return { text: s.text || '', toolCalls: s.toolCalls || [] }; } }; };

test('istek seti: 2026-11-05 elle denemenin 16 istegi, kimlikler tekil, her birinde beklenti var', () => {
  assert.equal(LT.TRIALS.length, 16);
  assert.equal(new Set(LT.TRIALS.map(t => t.id)).size, 16);
  for (const t of LT.TRIALS) assert.ok(t.q && t.expect && (t.expect.any || t.expect.lang), t.id);
  const known = new Set(Object.keys(T).concat(['research', 'studio', 'social', 'markets', 'revenue', 'sales', 'operator', 'system', 'review', 'mail', 'relay', 'verifier']));
  for (const t of LT.TRIALS) for (const n of t.expect.any || []) if (n !== 'fx_convert' && !/^cx_composio_/.test(n) && (n !== 'crypto_price' || require('../services/core/edition').tradeEnabled)) assert.ok(known.has(n), 'bilinmeyen arac/uzman: ' + n);
});

test('puanlama: dogru yol gecer; yanlis yol, dayanak, ham arac kodu, yavaslik, onay ve dil kalir', () => {
  const it = { id: 'x', q: 'q', expect: { any: ['weather'], maxSec: 30 } };
  assert.equal(LT.grade(it, { reply: 'Yarın yağmurlu.', trace: { tools: ['weather'] }, sec: 3 }).ok, true);
  assert.equal(LT.grade(it, { reply: 'ok', trace: { roles: ['research'], specialistTools: ['weather'] }, sec: 3 }).ok, true, 'uzmanin cagirdigi arac sayilir');
  const bad = LT.grade(it, { reply: 'delegate_to(role="x")', pending: [{ id: 1 }], trace: { tools: ['web_search'], claimFixed: true, groundingFlagged: true, specialistUngrounded: true }, sec: 99 });
  assert.equal(bad.ok, false);
  for (const re of [/yanlis yol/, /uydurulmus/, /kaynakta olmayan/, /uzman yaniti/, /ham arac/, /onay istegi/, /yavas/]) assert.ok(bad.fails.some(f => re.test(f)), re);
  assert.ok(LT.grade(it, { error: 'zaman asimi' }).fails[0].startsWith('calismadi'));
  assert.ok(LT.grade(it, { reply: '' }).fails.includes('bos yanit'));
  const en = { id: 'e', q: 'q', expect: { lang: 'en' } };
  assert.equal(LT.grade(en, { reply: 'I can help you with mail and the calendar.' }).ok, true);
  assert.equal(LT.grade(en, { reply: 'Size yardımcı olabilirim, takvim ve e-posta işlerini yaparım.' }).ok, false);
});

test('calistirma: sirali, kanal trial + persist yok; kayit, onceki tur ve gerileme', async () => {
  LT.useStore(memStore());
  const seen = []; let ok = true;
  const agent = { handle: async (q, o) => { seen.push(o); return { reply: 'tamam', pending: [], trace: { tools: ok ? ['weather'] : ['web_search'] } }; } };
  const items = [{ id: 'a', q: 'hava', expect: { any: ['weather'] } }];
  const r1 = await LT.run({ agent, items, skipChecks: true });
  assert.equal(r1.passed, 1); assert.deepEqual(r1.regressions, []);
  assert.equal(seen[0].channel, 'trial'); assert.equal(seen[0].persist, false);
  ok = false; const r2 = await LT.run({ agent, items, skipChecks: true });
  assert.equal(r2.passed, 0); assert.deepEqual(r2.regressions, ['a'], 'once gecen simdi kalan gerileme sayilir');
  const l = LT.last(); assert.equal(l.last.at, r2.at); assert.equal(l.prev.at, r1.at);
  const cd = LT.cardData(); assert.equal(cd.failed[0].id, 'a'); assert.deepEqual(cd.regressions, ['a']);
  assert.deepEqual(await LT.run({}), { skipped: 'no_agent' });
});

test('oneri karti: basarisiz deneme kart cikarir, gerileme oncelik 1; basarisiz yoksa kart yok', () => {
  const now = new Date('2026-11-06T10:00:00Z');
  const c = Sug.rules({ liveTrial: { at: 'x', total: 16, passed: 14, regressions: ['fx'], failed: [{ id: 'fx', why: 'yavas: 107 sn' }, { id: 'vault', why: 'yanlis yol' }] } }, now).find(k => k.kind === 'live_trial');
  assert.ok(c); assert.equal(c.priority, 1); assert.match(c.title, /geriledi/); assert.match(c.detail, /fx: yavas/); assert.equal(c.action.type, 'ask');
  const c2 = Sug.rules({ liveTrial: { at: 'x', total: 16, passed: 15, regressions: [], failed: [{ id: 'fx', why: 'w' }] } }, now).find(k => k.kind === 'live_trial');
  assert.equal(c2.priority, 2); assert.match(c2.title, /1\/16/);
  assert.equal(Sug.rules({ liveTrial: null }, now).some(k => k.kind === 'live_trial'), false);
});

test('deneme kanali: yan etkili arac calismaz, onay olusmaz, okuma calisir; tur izi doner', async () => {
  let writes = 0, reads = 0, approvals = 0;
  T.__lt_w = { name: '__lt_w', risk: 'internal', description: 'x', parameters: { type: 'object', properties: {} }, run: () => (++writes, 'yazildi') };
  T.__lt_e = { name: '__lt_e', risk: 'external', description: 'x', parameters: { type: 'object', properties: {} }, run: () => (++writes, 'gonderildi') };
  T.__lt_r = { name: '__lt_r', risk: 'read', description: 'x', parameters: { type: 'object', properties: {} }, run: () => (++reads, 'okundu') };
  try {
    const llm = scripted([{ toolCalls: [{ id: '1', name: '__lt_w', args: {} }, { id: '2', name: '__lt_e', args: {} }, { id: '3', name: '__lt_r', args: {} }] }, { text: 'Bitti.' }]);
    const a = new Agent({ llm, eventBus: bus(), services: {} }); a.requestApproval = () => { approvals++; return { id: 1 }; };
    const r = await a.handle('dene', { channel: 'trial', persist: false });
    assert.equal(writes, 0, 'yazma ve dis arac calismaz'); assert.equal(approvals, 0, 'onay istegi olusmaz'); assert.equal(reads, 1);
    assert.deepEqual(r.pending, []);
    assert.deepEqual(r.trace.tools, ['__lt_w', '__lt_e', '__lt_r']);
    const toolMsgs = llm.calls[1].messages.filter(m => m.role === 'tool').map(m => m.content);
    assert.equal(toolMsgs.filter(x => /DENEME KIPI/.test(x)).length, 2);
  } finally { delete T.__lt_w; delete T.__lt_e; delete T.__lt_r; }
});

test('uzman deneme kanalinda kum havuzunda calisir ve araclari izde gorunur', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'crew.js'), 'utf8');
  assert.match(src, /channel === 'trial'\) opts = \{ \.\.\.\(opts \|\| \{\}\), shadow: true \}/);
  assert.match(src, /this\.toolLog\.push\(\{ seq: \+\+this\.toolSeq, role, tool: c\.name \}\)/);
});

test('kayit: arac uzmanda, yetenek listesinde, agir is olarak arka planda; haftalik turda calisir', async () => {
  const Crew = require('../services/crew'); assert.ok(Crew.SPECIALISTS.verifier.tools.includes('live_trial'));
  assert.ok(require('../services/core/capabilities').GROUPS.find(g => g.id === 'health').tools.includes('live_trial'));
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'jobs.js'), 'utf8'); assert.match(src, /live_trial: \{ kind: 'trial'/);
  const HS = require('../services/operator/health-scan'); const put = []; HS.useStore({ get: () => null, put: (k, v) => put.push([k, v]), count: () => 0 });
  let called = null;
  const out = await HS.weekly({ services: { agent: { handle: async () => ({}) } }, deps: { scan: async () => ({ summary: 's' }), selfEval: async () => ({}), selfTest: async () => ({}), autoRun: async () => ({}), liveTrial: async o => (called = o, { total: 16, passed: 15 }) } });
  assert.ok(called && called.agent); assert.equal(out.trial.passed, 15);
  assert.equal(put.find(([k]) => k === 'health:weekly')[1].trial, '15/16');
});
