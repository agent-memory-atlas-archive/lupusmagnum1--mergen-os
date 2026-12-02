// Otomasyon adayini etkinlestirme (automation-promote/1, kullanici karari 2026-10-25): aday -> sabit adimli workflow (flows),
// onay karti kullanicinin HUD tiklamasiyla kapanir, duzenli saat varsa zamanlanir; aday 'promoted' olur. Gercek arac CALISMAZ.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../services/core/db');
db.exec("CREATE TABLE IF NOT EXISTS proofs (id INTEGER PRIMARY KEY, tool TEXT, args TEXT, result TEXT, ok INTEGER, origin TEXT, shadow INTEGER DEFAULT 0, ts TEXT DEFAULT (datetime('now','localtime')))");
db.exec("CREATE TABLE IF NOT EXISTS schedules (id INTEGER PRIMARY KEY, name TEXT, prompt TEXT, daily_at TEXT, every_minutes INTEGER, next_run TEXT, enabled INTEGER DEFAULT 1, last_run TEXT)");
const E = require('../services/automation/candidate-engine');
const P = require('../services/automation/promote');
const F = require('../services/operator/flows');
const shadow = require('../services/skills/shadow-observer');

test('aday -> sabit workflow: son kanittaki gercek argumanlar, onizleme ozeti, HUD onayi, zamanlama, promoted', async () => {
  db.exec(E.MIGRATION); db.exec('DELETE FROM automation_candidates'); db.exec('DELETE FROM proofs');
  shadow.setScopes(['tools'], { by: 'test' });
  const NOW = Date.parse('2026-10-25T12:00:00Z'); const at = d => new Date(NOW - d * 864e5 + 8 * 3600e3).toISOString().replace('T', ' ').slice(0, 19);
  for (let d = 1; d <= 5; d++) db.prepare("INSERT INTO proofs(tool,args,result,ok,origin,shadow,ts) VALUES ('cost_status',?,'ok',1,'hud',0,?)").run(JSON.stringify({ scope: 'day' }), at(d));
  E.scan({ now: NOW, by: 'test' }); const c = E.list({ status: 'new' }).find(x => x.pattern.startsWith('cost_status')); assert.ok(c, 'aday olustu');
  const pv = P.preview(c.id); assert.equal(pv.route, 'flow'); assert.match(pv.steps[0], /cost_status \{"scope":"day"\}/);
  const asked = []; let decided = null;
  const deps = { killed: () => false, testMode: false, requestApproval: (tool, args) => { asked.push({ tool, args }); return { id: 77 }; },
    agent: { decide: async (id, ok, o) => { decided = { id, ok, via: o.via }; return F.enableTool(asked[0].args, { approved: true }); } } };
  const r = await P.enable(c.id, { hash: pv.hash, when: '08:15' }, deps);
  assert.equal(asked[0].tool, 'flow_enable'); assert.deepEqual(decided, { id: 77, ok: true, via: 'hud' });
  assert.equal(r.route, 'flow'); assert.equal(r.schedule.when.includes('08:15'), true); assert.equal(E.get(c.id).status, 'promoted');
  const f = F.list().find(x => x.name === r.flow); assert.ok(f && f.approved, 'workflow acik');
  await assert.rejects(P.enable(c.id, { hash: pv.hash }, deps), e => e.code === 'AP_NOT_NEW', 'ikinci kez etkinlestirilmez');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM audit WHERE action='automation:promote'").get().n, 1);
});

test('istek adayi zamanli goreve doner; saat yoksa sorulur; dis/para adayi etkinlestirilemez', async () => {
  db.exec('DELETE FROM automation_candidates'); const NOW = Date.now();
  const mk = (id, kind, extra = {}) => db.prepare(`INSERT INTO automation_candidates (id,kind,scope,title,pattern,evidence,repetition_count,distinct_days,distinct_sessions,first_seen,last_seen,est_minutes_month,risk,proposed_trigger,proposed_actions,permissions,approval_required,automation_blocked,rollback_plan,expires_at,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?,5,5,5,'2026-10-20 08:00:00','2026-10-25 08:00:00',10,?,?,?,'[]',1,?,'x','2099-01-01 00:00:00','new','2026-10-25 08:00:00','2026-10-25 08:00:00')`)
    .run(id, kind, 'workflows', 'Similar request', 'gunluk ozet', JSON.stringify(extra.evidence || []), extra.risk || 'unclassified', JSON.stringify({ type: 'manual' }), JSON.stringify(extra.actions || []), extra.blocked ? 1 : 0);
  db.exec("CREATE TABLE IF NOT EXISTS commands (id INTEGER PRIMARY KEY, text TEXT, channel TEXT, ts TEXT)");
  const cid = db.prepare("INSERT INTO commands(text,channel,ts) VALUES ('Bugunun ozetini cikar ve kisaca anlat','hud','2026-10-25 08:00:00')").run().lastInsertRowid;
  mk('ac-00000000000000a1', 'repeated-command', { evidence: ['commands:' + cid] }); mk('ac-00000000000000b2', 'repeated-tool', { blocked: true, risk: 'external' });
  const pv = P.preview('ac-00000000000000a1'); assert.equal(pv.route, 'schedule'); assert.equal(pv.when, null);
  const deps = { killed: () => false, testMode: false };
  await assert.rejects(P.enable('ac-00000000000000a1', { hash: pv.hash }, deps), e => e.code === 'AP_WHEN_REQUIRED');
  const r = await P.enable('ac-00000000000000a1', { hash: pv.hash, when: 'weekdays 08:30' }, deps);
  const row = db.prepare('SELECT name, prompt, daily_at FROM schedules WHERE id=?').get(r.scheduleId);
  assert.equal(row.prompt, 'Bugunun ozetini cikar ve kisaca anlat'); assert.equal(row.daily_at, 'weekdays 08:30');
  assert.throws(() => P.preview('ac-00000000000000b2'), e => e.code === 'AP_BLOCKED');
});
