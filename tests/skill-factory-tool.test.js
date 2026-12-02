// Faz 4 / 5: onay kapili `skill_factory_draft` araci. Gecici DB + gecici calisma alani; ag yok, gercek LLM yok.
const { tmp, bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db } = require('../services/core/db'); require('../services/skills/registry');
const Agent = require('../services/core/agent');
const { byName } = require('../services/core/tools');
const G = require('../services/skills/factory/gap');
const L = require('../services/skills/factory/lifecycle');
const T = require('../services/skills/factory/tool');
const ROOT = path.join(__dirname, '..');
const drafts = () => L.draftsRoot();
const listDrafts = () => (fs.existsSync(drafts()) ? fs.readdirSync(drafts()) : []);
const count = t => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;

// LLM taklidi: ilk turda arac cagrisi, sonra metin
const fakeLlm = (call) => { let n = 0; return { isCloud: () => true, chat: async () => (n++ === 0 ? { text: '', toolCalls: [{ id: 'c1', name: call.name, args: call.args }] } : { text: 'Queued for approval.', toolCalls: [] }) }; };

test('arac kaydi: risk write (mevcut onay mekanizmasi), orkestratorde gorunur, internalOnly degil; aciklama yanlis iddia icermez', () => {
  const t = byName.skill_factory_draft; assert.ok(t); assert.equal(t.risk, 'write'); assert.ok(!t.internalOnly);
  assert.ok(require('../services/crew').ORCHESTRATOR_TOOLS.includes('skill_factory_draft'));
  const a = new Agent({ llm: fakeLlm({}), eventBus: bus(), services: {} });
  // Tam semayla ya da katalog satirinda (core/tool-catalog.js) onay isareti gorunur
  const own = a.toolSpecs.find(s => s.name === 'skill_factory_draft'); const cat = a.toolSpecs.find(s => s.name === 'tool_call');
  assert.match(own ? own.description : cat.description.split('\n').find(l => l.startsWith('skill_factory_draft(')), /\[ONAY GEREKIR\]/);
  assert.equal(G.hasForbiddenClaim(t.description.replace(/"[^"]*"/g, '')), false);
});

test('onaysiz dogrudan calistirma reddedilir ve hicbir dosya yazilmaz', async () => {
  const before = listDrafts();
  await assert.rejects(T.run({ intent: 'Create a draft skill for analyzing weekly CSV performance reports.' }), /Onay gerekli/);
  await assert.rejects(byName.skill_factory_draft.run({ intent: 'Create a draft skill for analyzing weekly CSV performance reports.' }), /Onay gerekli/);
  assert.deepEqual(listDrafts(), before);
});

test('ajan: istek onay kuyruguna duser, onaydan once yazma yok; onayla yalniz taslak koku; uc satirlik durum mesaji', async () => {
  const args = { intent: 'Create a draft skill for analyzing weekly CSV performance reports.' };
  const wfBefore = count('schedules'); const skillsBefore = count('skills');
  const a = new Agent({ llm: fakeLlm({ name: 'skill_factory_draft', args }), eventBus: bus(), services: {} });
  const r = await a.handle('Create a draft skill for analyzing weekly CSV performance reports.', { channel: 'hud' });
  assert.equal(r.pending.length, 1); assert.equal(r.pending[0].tool, 'skill_factory_draft');
  assert.deepEqual(listDrafts(), [], 'onaydan once taslak yok');
  const d = await a.decide(r.pending[0].id, true);
  assert.equal(d.status, 'done', String(d.result));
  const out = JSON.parse(d.result);
  assert.equal(out.message, G.STATUS_MESSAGE.join('\n')); assert.equal(G.hasForbiddenClaim(d.result), false);
  assert.equal(out.state, 'awaiting_approval'); assert.equal(out.active, false); assert.equal(out.registered, false); assert.equal(out.approval, r.pending[0].id);
  assert.deepEqual(listDrafts(), [out.draft]); assert.ok(path.join(drafts(), out.draft).startsWith(tmp), 'gecici kok');
  assert.equal(L.read(path.join(drafts(), out.draft)).approval_ref, 'approval:' + r.pending[0].id);
  assert.equal(count('schedules'), wfBefore); assert.equal(count('skills'), skillsBefore);
  // Ayni onay ikinci kez calistirilamaz (artik pending degil)
  await assert.rejects(T.run(args), /Onay gerekli/);
});

test('ret: hicbir sey yazilmaz; kill switch aktifken onay bekletilir', async () => {
  const before = listDrafts(); const args = { intent: 'Create a skill draft that summarizes local PDF files.' };
  const a = new Agent({ llm: fakeLlm({ name: 'skill_factory_draft', args }), eventBus: bus(), services: {} });
  const r = await a.handle('Create a skill draft that summarizes local PDF files.', { channel: 'hud' });
  const d = await a.decide(r.pending[0].id, false); assert.equal(d.status, 'rejected'); assert.deepEqual(listDrafts(), before);
  const guard = require('../services/core/guard'); const orig = guard.killed; guard.killed = () => true;
  try {
    const r2 = await new Agent({ llm: fakeLlm({ name: 'skill_factory_draft', args: { ...args, name: 'draft-killed' } }), eventBus: bus(), services: {} }).handle('x', { channel: 'hud' });
    assert.equal(r2.pending.length, 0);
    const id = Number(db.prepare('INSERT INTO approvals(tool,args,reason,channel) VALUES (?,?,?,?)').run('skill_factory_draft', JSON.stringify({ ...args, name: 'draft-killed' }), '', 'hud').lastInsertRowid);
    const d2 = await a.decide(id, true); assert.equal(d2.status, 'pending'); assert.deepEqual(listDrafts(), before);
  } finally { guard.killed = orig; }
});

test('istenen yazma/dis/para yetenegi izin olarak verilmez; yalniz risk notu', async () => {
  const args = { intent: 'Create a draft skill that emails the weekly report and posts it', name: 'draft-mail-report' };
  const id = Number(db.prepare('INSERT INTO approvals(tool,args,reason,channel) VALUES (?,?,?,?)').run('skill_factory_draft', JSON.stringify(args), '', 'hud').lastInsertRowid);
  const out = await T.run(args); assert.equal(out.approval, id); assert.ok(out.requestedRisksNotGranted.includes('external'));
  const dir = path.join(drafts(), 'draft-mail-report'); const m = JSON.parse(fs.readFileSync(path.join(dir, 'skill.json'), 'utf8'));
  assert.equal(m.risk, 'read'); assert.deepEqual(m.allowedTools, []); assert.equal(m.externalEffects, false);
  assert.match(fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'), /external action/);
});

test('arac modulu skills/, kayit, workflow, paket, ag veya surece dokunmaz', () => {
  const src = fs.readFileSync(path.join(ROOT, 'services/skills/factory/tool.js'), 'utf8');
  const reqs = [...src.matchAll(/require\(\s*('[^']*')\s*\)/g)].map(m => m[1]);
  assert.deepEqual(reqs.filter(s => !["'./lifecycle'", "'./gap'", "'../../core/db'", "'../../core/guard'", "'./draft-v2'", "'./evaluator'", "'../release-gate'"].includes(s)), []);
  assert.doesNotMatch(src.replace(/^\/\/.*$/gm, ''), /setMode|released_version|ROUTE_MODULES|scheduler|INSERT|UPDATE|child_process|fetch\(/);
});
