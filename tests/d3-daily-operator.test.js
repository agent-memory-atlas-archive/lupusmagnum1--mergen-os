// Master direktif Faz 3 — Daily Operator ve dayaniklilik. Gercek LLM/ag/komut yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');

const { db } = require('../services/core/db');
require('../services/core/agent'); require('../services/core/guard'); require('../services/core/llm'); require('../services/core/scheduler');
db.exec("CREATE TABLE IF NOT EXISTS schedules (id INTEGER PRIMARY KEY, name TEXT, prompt TEXT, every_minutes INTEGER, daily_at TEXT, enabled INTEGER DEFAULT 1, last_run TEXT, next_run TEXT, ts TEXT)");
const WH = require('../services/operator/workflow-health');
const CG = require('../services/operator/cost-guard');

test('workflow sagligi: ardisik hata, gecikme, kopya ve siklik puanlanir', () => {
  const s = { enabled: 1, every_minutes: 10, next_run: '2020-01-01 00:00:00' };
  const r = WH.assess(s, [{ ok: 0 }, { ok: 0 }, { ok: 0 }, { ok: 1 }], { dupCount: 2 });
  assert.equal(r.status, 'failing'); assert.ok(r.issues.some(i => /Ust uste 3/.test(i))); assert.ok(r.issues.some(i => /Gecikmis/.test(i))); assert.ok(r.issues.some(i => /kopya/.test(i))); assert.ok(r.issues.some(i => /Cok sik/.test(i)));
  assert.equal(WH.assess({ enabled: 1, daily_at: '09:00', next_run: '2999-01-01 00:00:00' }, [{ ok: 1 }]).status, 'healthy');
  assert.equal(WH.assess({ enabled: 0 }).status, 'disabled');
  const id = Number(db.prepare("INSERT INTO schedules(name,prompt,daily_at,enabled,next_run) VALUES ('Sabah','x','09:00',1,'2999-01-01 09:00:00')").run().lastInsertRowid);
  db.prepare("INSERT INTO audit(actor,action,detail,ok) VALUES ('scheduler','run',?,0)").run(`#${id} hata`);
  const rep = WH.report(); const row = rep.rows.find(x => x.id === id); assert.equal(row.fails14d, 1); assert.equal(rep.summary.enabled >= 1, true);
});

test('maliyet korumasi: butce yokken engel yok; %80 uyari, %100 engel; LLM cagrisi fail-closed', async () => {
  assert.equal(CG.check().allow, true); assert.ok(CG.status().every(s => s.state === 'no-budget'));
  db.prepare("INSERT INTO llm_usage(day,provider,model,calls,tin,tout,ms) VALUES (date('now','localtime'),'gemini','gemini-2.5-flash',5,1000000,100000,0)").run(); // ~0.55 USD
  CG.setBudget('llm-daily', 0.6); assert.equal(CG.status().find(s => s.scope === 'llm-daily').state, 'warning'); assert.ok(CG.check().warning);
  CG.setBudget('llm-daily', 0.5); assert.equal(CG.check().allow, false);
  process.env.GEMINI_API_KEY = 'test-degil-gercek'; const LLM = require('../services/core/llm'); const llm = new LLM(bus());
  await assert.rejects(llm.chat({ messages: [{ role: 'user', content: 'x' }] }), /butcesi doldu/); delete process.env.GEMINI_API_KEY;
  CG.setBudget('llm-daily', null); assert.equal(CG.check().allow, true);
  assert.throws(() => CG.setBudget('llm-daily', -1), /pozitif/); assert.throws(() => CG.setBudget('x', 1), /Kapsam/);
});

test('onay aciklayicisi: risk, etki, geri alma; argumanlar redakte', () => {
  const key = 'AIza' + 'W'.repeat(35);
  const id = Number(db.prepare("INSERT INTO approvals(tool,args,reason,channel) VALUES ('gw_send_gmail_message',?,'Mail gonder','hud')").run(JSON.stringify({ to: 'x', body: 'anahtar ' + key })).lastInsertRowid);
  const e = require('../services/operator/approval-explainer').explain(id);
  assert.match(e.rollback, /geri alinamayabilir/); assert.ok(!JSON.stringify(e).includes(key)); assert.match(e.whatItDoes, /Bilinmeyen arac|Gmail|gonder/i);
  const id2 = Number(db.prepare("INSERT INTO approvals(tool,args,reason,channel) VALUES ('file_write','{}','x','hud')").run().lastInsertRowid);
  const e2 = require('../services/operator/approval-explainer').explain(id2); assert.equal(e2.risk, 'write'); assert.match(e2.whyApproval, /onayi ister/);
});

test('kurtarma beyni salt-okunur: komut calistirmaz, plan uretir', async () => {
  const RB = require('../services/operator/recovery-brain');
  const f = RB.analyze({ ports: [{ port: 3000, listening: false }], logTail: ['EADDRINUSE 3000', 'KRITIK uncaught x'], git: { dirty: 2, head: 'abc' }, backups: [], integrations: [{ id: 'gmail', lastError: 'invalid_grant' }], wfErrors: [{}, {}, {}].map((_, i) => ({ ts: 't', detail: '#' + i })) });
  const codes = f.map(x => x.code); for (const c of ['hud-down', 'port-conflict', 'git-dirty', 'no-backup', 'integration-error', 'workflow-errors', 'crash']) assert.ok(codes.includes(c), c);
  assert.ok(f.every(x => Array.isArray(x.fixPlan) && 'rollback' in x)); assert.equal(f[0].severity, 'high');
  const r = await RB.run({}, { record: false }); assert.equal(r.readOnly, true); assert.equal(r.commandsExecuted, 0); assert.ok(r.evidence.ports.length >= 5);
});

test('baglayici izin denetimi: risk uyumsuzlugu ve eslemesiz kayit yakalanir', () => {
  const { tools, byName } = require('../services/core/tools');
  const add = (name, risk) => { const t = { name, risk, description: 'test', parameters: {}, run: () => '' }; tools.push(t); byName[name] = t; };
  add('gw_send_gmail_message', 'read'); add('cx_composio_github_delete_a_repository', 'external'); add('gw_search_gmail_messages', 'read');
  const a = require('../services/operator/connector-auditor').audit();
  assert.ok(a.problems.some(p => p.tool === 'gw_send_gmail_message' && p.verdict === 'risk-mismatch'));
  assert.ok(a.problems.some(p => p.tool === 'cx_composio_github_delete_a_repository' && p.verdict === 'unmapped-registered'));
  assert.ok(!a.problems.some(p => p.tool === 'gw_search_gmail_messages')); assert.equal(a.matrix.length, 18);   // 2026-10-18: + Gmail (Composio); 2026-10-20: + 9 Composio uygulamasi; 2026-10-23: + Takvim, Drive (Composio)
  for (const n of ['gw_send_gmail_message', 'cx_composio_github_delete_a_repository', 'gw_search_gmail_messages']) { tools.splice(tools.indexOf(byName[n]), 1); delete byName[n]; }
});

test('canary sentetik: LLM/arac cagrisi yok; kendini kopyalama ve onay adimlari raporlanir', () => {
  const id = Number(db.prepare("INSERT INTO schedules(name,prompt,every_minutes,enabled) VALUES ('Riskli','schedule_create ile yeni workflow yap ve file_write kullan',10,1)").run().lastInsertRowid);
  const r = require('../services/operator/canary').run(id, { record: false });
  assert.equal(r.llmCalls, 0); assert.equal(r.toolExecutions, 0); assert.equal(r.verdict, 'fail');
  assert.ok(r.mentionedTools.some(t => t.tool === 'schedule_create' && t.decision === 'blocked')); assert.ok(r.mentionedTools.some(t => t.tool === 'file_write' && t.decision === 'approval'));
  assert.equal(r.runsPerDay, 144);
});

test('ariza provasi: tum senaryolar gercek etki olmadan gecer', async () => {
  const g = require('../services/core/guard'); const killedBefore = g.killed();
  const r = await require('../services/operator/failure-rehearsal').rehearseAll();
  for (const x of r) { assert.equal(x.passed, true, x.scenario + ': ' + x.detail); assert.equal(x.realEffects, 0); }
  assert.equal(g.killed(), killedBefore, 'gercek kill switch degismedi');
});

test('brifing: veri eksikken uydurmaz; oncelikler kural tabanli', () => {
  const b = require('../services/operator/briefing').build({});
  assert.ok(Array.isArray(b.topPriorities) && b.topPriorities.length >= 1);
  assert.equal(b.systemHealth.integrations.data, 'veri bagli degil');
  assert.ok('approvals' in b && 'workflows' in b && 'contentPipeline' in b && 'cost' in b && 'deferredRisky' in b);
});

test('hatirlatici: yanit gunu acik soyler (bugun/yarin) — "yarin 10:00" bugune kurulduysa fark edilir', () => {
  const D = require('../services/operator/daily-tools');
  const now = new Date(2026, 10, 12, 8, 0, 0);
  const a = D.reminderSet({ text: 'deneme hatirlaticisi', at: '10:00' }, { now });
  assert.equal(a.when, 'bugün 10:00');
  const b = D.reminderSet({ text: 'ikinci hatirlatici', at: '07:30' }, { now });
  assert.equal(b.when, 'yarın 07:30');
});
