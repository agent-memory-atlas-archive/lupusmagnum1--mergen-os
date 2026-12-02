// Faz 3: kanita dayali otomasyon aday motoru. Gecici DB, sentetik kayitlar; ag yok, gercek workflow/arac/onay yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');

const { db } = require('../services/core/db');
// Kaynak tablolari (mevcut DDL'lerin kopyasi; services/ops.js, skills/registry.js, skills/trust-ledger.js)
db.exec(`CREATE TABLE IF NOT EXISTS proofs (id INTEGER PRIMARY KEY, tool TEXT, args TEXT, result TEXT, ok INTEGER, origin TEXT, shadow INTEGER DEFAULT 0, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, channel TEXT, role TEXT, content TEXT, ts TEXT);
CREATE TABLE IF NOT EXISTS skill_runs (id INTEGER PRIMARY KEY, skill TEXT, version TEXT, mode TEXT, status TEXT, ms INTEGER, channel TEXT, input_summary TEXT, output_summary TEXT, error TEXT, tool_calls TEXT, workspace TEXT, ts TEXT);`);
const guard = require('../services/core/guard');
const shadow = require('../services/skills/shadow-observer');
const E = require('../services/automation/candidate-engine');
const RISK = { read_report: 'read', note_save: 'internal', file_write: 'write', mail_send: 'external', trade_order: 'money', step_a: 'read', step_b: 'internal' };
E.setToolRiskResolver(n => RISK[n] || 'unclassified');

const NOW = Date.parse('2026-10-20T12:00:00');
const at = (daysAgo, hh = 9, mm = 0) => { const d = new Date(NOW - daysAgo * 864e5); d.setHours(hh, mm, 0, 0); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(hh)}:${p(mm)}:00`; };
const proof = (tool, ts, args = {}, origin = 'hud') => db.prepare('INSERT INTO proofs(tool,args,result,ok,origin,shadow,ts) VALUES (?,?,?,?,?,0,?)').run(tool, JSON.stringify(args), 'r', 1, origin, ts).lastInsertRowid;
const cmd = (text, ts, channel = 'hud') => db.prepare('INSERT INTO commands(channel,text,ts) VALUES (?,?,?)').run(channel, text, ts).lastInsertRowid;
const reset = () => { for (const t of ['proofs', 'commands', 'messages', 'skill_runs', 'schedules', 'automation_candidates']) db.exec('DELETE FROM ' + t); db.exec("DELETE FROM ops_state WHERE k='shadowScopes'"); guard.setKill(false, 'test'); };
const counts = () => Object.fromEntries(['schedules', 'approvals', 'skill_runs'].map(t => [t, db.prepare('SELECT COUNT(*) n FROM ' + t).get().n]));

test('goc (migration): tablo, kisitlar, tekrar calistirilabilir; geri alma SQL', () => {
  const cols = db.prepare('PRAGMA table_info(automation_candidates)').all().map(c => c.name);
  for (const c of ['id', 'title', 'evidence', 'repetition_count', 'first_seen', 'last_seen', 'est_minutes_month', 'risk', 'proposed_trigger', 'proposed_actions', 'permissions', 'approval_required', 'rollback_plan', 'expires_at', 'status']) assert.ok(cols.includes(c), c);
  db.exec(E.MIGRATION); // idempotent
  assert.throws(() => db.prepare("INSERT INTO automation_candidates (id,kind,scope,title,pattern,evidence,repetition_count,distinct_days,distinct_sessions,first_seen,last_seen,est_minutes_month,risk,proposed_trigger,proposed_actions,permissions,approval_required,rollback_plan,expires_at,status,created_at,updated_at) VALUES ('x','k','s','t','p','[]',1,1,1,'a','b',0,'read','{}','[]','[]',0,'r','e','live','c','u')").run(), /CHECK/);
  assert.equal(E.ROLLBACK_SQL, 'DROP TABLE IF EXISTS automation_candidates');
  db.exec(E.ROLLBACK_SQL); assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='automation_candidates'").get().n, 0);
  db.exec(E.MIGRATION); assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='automation_candidates'").get().n, 1);
});

test('gozlem kapsami varsayilan bos: analiz kapali, tarama hicbir sey yazmaz', () => {
  reset(); for (let d = 0; d < 6; d++) proof('read_report', at(d));
  assert.deepEqual(shadow.scopes(), []);
  const a = E.analyze({ now: NOW }); assert.equal(a.enabled, false); assert.deepEqual(a.candidates, []);
  const s = E.scan({ now: NOW }); assert.equal(s.created, 0); assert.equal(E.list().length, 0);
});

test('maskeleme: gizli deger, e-posta, yol, tarih, saat, sayi, kimlik; hassas arguman anahtarlari', () => {
  const m = E.maskText('Send 3 invoices to bob@example.com from C:\\Users\\me\\docs\\a.pdf on 2026-10-02 at 09:30, key sk-testvalue1234567890abcdefgh, id 9f8e7d6c5b4a3210, see https://x.example/p?q=1 and ./data/out/file.txt');
  for (const bad of ['bob@', 'users\\me', '2026-10-02', '09:30', 'sk-testvalue1234567890abcdefgh', '9f8e7d6c5b4a3210', 'https://', 'data/out']) assert.ok(!m.includes(bad.toLowerCase()), bad + ' -> ' + m);
  for (const ok of ['<email>', '<path>', '<date>', '<time>', '#', '<id>', '<url>']) assert.ok(m.includes(ok), ok + ' -> ' + m);
  const s = E.argSignature({ to: 'bob@example.com', password: 'hunter2', apiKey: 'abc', count: 3, path: '/home/u/x.txt', mode: 'fast', note: 'a very long free text that should not be kept' });
  assert.ok(!/hunter2|abc\b|bob@|home\/u|free text/.test(s), s);
  assert.match(s, /password:\[REDACTED\]/); assert.match(s, /apiKey:\[REDACTED\]/); assert.match(s, /note:<text>/); assert.match(s, /mode:fast/);
});

test('esik alti aday yok; esik ustu yalniz yeterli kanitla', () => {
  reset(); shadow.setScopes(['tools'], { by: 'test' });
  for (let d = 0; d < 4; d++) proof('read_report', at(d));                       // 4 tekrar -> yok
  for (let i = 0; i < 6; i++) proof('note_save', at(1, 10, i * 5));              // 6 tekrar ama tek gun, tek oturum -> yok
  let a = E.analyze({ now: NOW }); assert.deepEqual(a.candidates.map(c => c.pattern), []);
  proof('read_report', at(5)); // 5 tekrar, 5 gun -> var
  a = E.analyze({ now: NOW }); const c = a.candidates.find(x => x.kind === 'repeated-tool');
  assert.ok(c); assert.equal(c.repetition_count, 5); assert.equal(c.distinct_days, 5);
  assert.equal(c.evidence.length, 5); assert.ok(c.evidence.every(e => /^proofs:\d+$/.test(e)));
  for (const k of ['id', 'title', 'evidence', 'repetition_count', 'first_seen', 'last_seen', 'est_minutes_month', 'risk', 'proposed_trigger', 'proposed_actions', 'permissions', 'approval_required', 'rollback_plan', 'expires_at', 'status']) assert.ok(k in c, k);
  assert.equal(c.status, 'new'); assert.equal(c.risk, 'read'); assert.equal(c.approval_required, false);
  assert.equal(c.proposed_trigger.type, 'daily'); assert.equal(c.proposed_trigger.at, '09:00');
});

test('workflow ve ajan alt-ekip kayitlari otomatik sayilir; manuel degildir', () => {
  reset(); shadow.setScopes(['tools'], { by: 'test' });
  for (let d = 0; d < 6; d++) { proof('read_report', at(d), {}, 'workflow'); proof('note_save', at(d, 14), {}, 'crew:studio'); }
  assert.deepEqual(E.analyze({ now: NOW }).candidates, []);
});

test('mevcut workflow ile ayni oneri bastirilir', () => {
  reset(); shadow.setScopes(['tools', 'workflows'], { by: 'test' });
  for (let d = 0; d < 6; d++) { proof('read_report', at(d)); cmd('Summarise unread inbox for ' + d + ' items', at(d, 8)); }
  db.prepare("INSERT INTO schedules(name,prompt,daily_at,enabled,next_run) VALUES ('Report','Every morning run read_report and summarise unread inbox items','09:00',1,'2026-10-21 09:00:00')").run();
  const a = E.analyze({ now: NOW });
  assert.deepEqual(a.candidates, []); assert.equal(a.suppressed.length, 2);
});

test('dis/para araclari: onay gerekli, otomasyon aksiyonu onerilmez; yazma araci onay gerekli', () => {
  reset(); shadow.setScopes(['tools'], { by: 'test' });
  for (let d = 0; d < 5; d++) { proof('mail_send', at(d, 11)); proof('trade_order', at(d, 15)); proof('file_write', at(d, 17)); }
  const a = E.analyze({ now: NOW }); const by = t => a.candidates.find(c => c.kind === 'repeated-tool' && c.pattern.startsWith(t));
  for (const t of ['mail_send', 'trade_order']) { const c = by(t); assert.equal(c.approval_required, true); assert.equal(c.automation_blocked, true); assert.deepEqual(c.proposed_actions, []); }
  assert.equal(by('trade_order').risk, 'money'); assert.equal(by('mail_send').risk, 'external');
  const w = by('file_write'); assert.equal(w.approval_required, true); assert.equal(w.automation_blocked, false); assert.equal(w.proposed_actions.length, 1);
});

test('ayni oturum arac dizisi ve benzer komut kumelemesi; workflow kanali komutlari haric', () => {
  reset(); shadow.setScopes(['tools', 'workflows'], { by: 'test' });
  for (let d = 0; d < 5; d++) { proof('step_a', at(d, 13, 0)); proof('step_b', at(d, 13, 4)); }
  for (let d = 0; d < 5; d++) cmd(`Prepare a ${d + 2} line status note for project ${100 + d}`, at(d, 16));
  for (let d = 0; d < 9; d++) cmd('Daily markets video script', at(d, 7), 'workflow');
  const a = E.analyze({ now: NOW });
  const seq = a.candidates.find(c => c.kind === 'tool-sequence'); assert.ok(seq); assert.equal(seq.pattern, 'step_a > step_b'); assert.equal(seq.distinct_sessions, 5);
  const cl = a.candidates.filter(c => c.kind === 'repeated-command'); assert.equal(cl.length, 1);
  assert.equal(cl[0].repetition_count, 5); assert.ok(!/\d/.test(cl[0].pattern.replace(/#/g, '')), cl[0].pattern);
  assert.equal(cl[0].risk, 'unclassified'); assert.equal(cl[0].approval_required, true);
  assert.ok(!a.candidates.some(c => /markets video/.test(c.pattern)));
});

test('ham mesaj icerigi asla okunmaz; gizli degerler aday verisine girmez', () => {
  reset(); shadow.setScopes(['tools', 'workflows', 'skills'], { by: 'test' });
  db.prepare("INSERT INTO messages(channel,role,content,ts) VALUES ('hud','user','my secret ghp_testvalue0123456789abcdefghijklmnopqrstu and password hunter2',?)").run(at(0));
  for (let d = 0; d < 5; d++) { proof('read_report', at(d), { token: 'ghp_testvalue0123456789abcdefghijklmnopqrstu', q: 'x' }); cmd('use key sk-testvalue1234567890abcdefgh to fetch report ' + d, at(d, 10)); }
  E.scan({ now: NOW, by: 'test' });
  const dump = JSON.stringify(db.prepare('SELECT * FROM automation_candidates').all());
  assert.ok(E.list().length >= 2);
  for (const bad of ['ghp_testvalue', 'hunter2', 'sk-testvalue', 'my secret']) assert.ok(!dump.includes(bad), bad);
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'automation', 'candidate-engine.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(src, /FROM messages|messages\b.*SELECT/i);
});

test('tarama: islem icinde yazar, tekrar taramada cogaltmaz; hata olursa geri alir', () => {
  reset(); shadow.setScopes(['tools'], { by: 'test' });
  for (let d = 0; d < 5; d++) { proof('read_report', at(d)); proof('note_save', at(d, 18)); }
  const r1 = E.scan({ now: NOW, by: 'test' }); assert.equal(r1.created, 2);
  const r2 = E.scan({ now: NOW, by: 'test' }); assert.equal(r2.created, 0); assert.equal(r2.updated, 2); assert.equal(E.list().length, 2);
  db.exec('DELETE FROM automation_candidates');
  db.exec("CREATE TRIGGER t_fail BEFORE INSERT ON automation_candidates WHEN (SELECT COUNT(*) FROM automation_candidates) >= 1 BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;");
  try { assert.throws(() => E.scan({ now: NOW, by: 'test' }), /simulated failure/); assert.equal(E.list().length, 0, 'yarim yazma yok'); }
  finally { db.exec('DROP TRIGGER t_fail'); }
  assert.ok(db.prepare("SELECT COUNT(*) n FROM audit WHERE action='automation:scan'").get().n >= 2);
});

test('sure dolumu (30 gun), geri alinabilir dismiss/restore, etkinlestirme onizlemesi ve kapilari', async () => {
  reset(); shadow.setScopes(['tools'], { by: 'test' });
  for (let d = 0; d < 5; d++) proof('read_report', at(d));
  E.scan({ now: NOW, by: 'test' }); const c = E.list()[0];
  assert.equal(E.list({ now: NOW + 31 * 864e5 })[0].status, 'expired', 'listede etkin durum');
  const d = E.dismiss(c.id, { by: 'test', now: NOW }); assert.equal(d.status, 'dismissed'); assert.ok(d.dismissed_at);
  assert.throws(() => E.dismiss(c.id, { now: NOW }), /Only new/);
  const r = E.restore(c.id, { by: 'test', now: NOW }); assert.equal(r.status, 'new'); assert.equal(r.dismissed_at, null);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM audit WHERE action IN ('automation:dismiss','automation:restore') AND detail=?").get(c.id).n, 2);
  // Etkinlestirme (kullanici karari 2026-10-25): once tam adimlar + ozet; ozet degisirse, test modunda ve kill switch acikken reddedilir
  const P = require('../services/automation/promote'); const pv = P.preview(c.id); assert.equal(pv.route, 'flow'); assert.match(pv.steps[0], /^1\) read_report /); assert.match(pv.hash, /^[0-9a-f]{16}$/);
  await assert.rejects(P.enable(c.id, { hash: 'x' }, { killed: () => false, testMode: false }), e => e.code === 'AP_CHANGED');
  await assert.rejects(P.enable(c.id, { hash: pv.hash }, { killed: () => false, testMode: true }), e => e.code === 'AP_TEST_MODE');
  await assert.rejects(P.enable(c.id, { hash: pv.hash }, { killed: () => true }), e => e.code === 'KILL_SWITCH_ACTIVE');
  assert.equal(E.get(c.id).status, 'new', 'reddedilen etkinlestirme durumu degistirmez');
  // Yeni kanit yokken 31 gun sonra tarama: aday 'expired' yazilir
  const s = E.scan({ now: NOW + 31 * 864e5, by: 'test' }); assert.equal(s.expired, 1); assert.equal(E.get(c.id).status, 'expired');
});

test('kill switch: tarama ve durum degisikligi fail-closed; listeleme salt-okunur calisir', () => {
  reset(); shadow.setScopes(['tools'], { by: 'test' });
  for (let d = 0; d < 5; d++) proof('read_report', at(d));
  E.scan({ now: NOW, by: 'test' }); const c = E.list()[0];
  guard.setKill(true, 'test');
  try {
    const s = E.scan({ now: NOW, by: 'test' }); assert.equal(s.ok, false); assert.equal(s.blocked, 'kill-switch');
    assert.throws(() => E.dismiss(c.id, { now: NOW }), /Kill switch/);
    assert.equal(E.list().length, 1); assert.equal(E.status().killSwitch, true);
  } finally { guard.setKill(false, 'test'); }
});

test('otomatik workflow/skill/onay olusmaz; schedule ve next_run degismez', () => {
  reset(); shadow.setScopes(['tools', 'workflows', 'skills'], { by: 'test' });
  db.prepare("INSERT INTO schedules(name,prompt,daily_at,enabled,next_run) VALUES ('Other','unrelated thing','07:00',1,'2026-10-21 07:00:00')").run();
  for (let d = 0; d < 5; d++) { proof('read_report', at(d)); db.prepare("INSERT INTO skill_runs(skill,status,channel,ts) VALUES ('personal-briefing','ok','hud',?)").run(at(d, 12)); }
  const before = counts(); const sched = JSON.stringify(db.prepare('SELECT * FROM schedules').all());
  const r = E.scan({ now: NOW, by: 'test' }); assert.ok(r.created >= 2);
  for (const c of E.list()) E.dismiss(c.id, { by: 'test', now: NOW });
  assert.deepEqual(counts(), before); assert.equal(JSON.stringify(db.prepare('SELECT * FROM schedules').all()), sched);
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'automation', 'candidate-engine.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(src, /(INSERT INTO|UPDATE|DELETE FROM)\s+(schedules|approvals|skills|skill_runs|proofs|commands|trust_ledger|ops_state)\b/i);
  assert.doesNotMatch(src, /require\(['"][^'"]*(scheduler|agent|llm|composio|integrations|connectors|trader|studio|pcuse)['"]\)|child_process|\bfetch\(|requestApproval|setScopes|setKill/);
});

test('HUD uclari: GET salt-okunur, POST yerel; etkinlestirme ozetsiz calismaz; eylem ucu cagrilmaz', async () => {
  reset(); shadow.setScopes(['tools'], { by: 'test' });
  // HUD ucu sunucunun gercek saatini kullanir; sabit NOW ile uretilen kayitlar 30 gunluk pencereden cikinca test dusuyordu (2026-11-15). Kayitlar gercek simdiye gore.
  const atNow = daysAgo => { const d = new Date(Date.now() - daysAgo * 864e5), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 09:00:00`; };
  for (let d = 0; d < 5; d++) proof('read_report', atNow(d + 1));
  const HUDServer = require('../services/hud-server');
  const approvals = []; const hud = new HUDServer({ eventBus: bus(), agent: { requestApproval(x) { approvals.push(x); throw new Error('onay olmamali'); } }, services: {}, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const call = (method, p) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { host: '127.0.0.1:' + port, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (e) {} res({ code: x.statusCode, j, d }); }); }); r.end(method === 'POST' ? '{}' : undefined); });
  try {
    const st = await call('GET', '/api/automation/status'); assert.equal(st.code, 200); assert.equal(st.j.proposalOnly, true); assert.deepEqual(st.j.scopes, ['tools']);
    assert.equal((await call('GET', '/api/automation/candidates')).j.items.length, 0, 'GET tarama baslatmaz');
    const sc = await call('POST', '/api/automation/scan'); assert.equal(sc.code, 200); assert.equal(sc.j.created, 1);
    const list = await call('GET', '/api/automation/candidates?status=new'); assert.equal(list.j.items.length, 1); assert.equal(list.j.proposalOnly, true);
    const id = list.j.items[0].id;
    assert.equal((await call('POST', `/api/automation/candidates/${id}/dismiss`)).j.status, 'dismissed');
    assert.equal((await call('POST', `/api/automation/candidates/${id}/restore`)).j.status, 'new');
    assert.equal((await call('POST', `/api/automation/candidates/${id}/promote`)).code, 404, 'eski uc yok');
    const pv = await call('POST', `/api/automation/candidates/${id}/preview`); assert.equal(pv.code, 200); assert.equal(pv.j.route, 'flow');
    const en = await call('POST', `/api/automation/candidates/${id}/enable`); assert.equal(en.code, 400); assert.equal(en.j.code, 'AP_CHANGED', 'ozet olmadan etkinlestirilmez');
    assert.equal((await call('POST', '/api/automation/candidates/ac-0000000000000000/dismiss')).code, 400);
    guard.setKill(true, 'test'); assert.equal((await call('POST', '/api/automation/scan')).code, 423); guard.setKill(false, 'test');
    assert.equal(approvals.length, 0);
  } finally { hud.server.close(); guard.setKill(false, 'test'); }
  const r = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-automation.js'), 'utf8');
  assert.match(r, /\(preview\|enable\)/, 'etkinlestirme yalniz onizleme + etkinlestir uclarindan');
  for (const m of r.matchAll(/\.add\('POST'[^\n]*/g)) assert.match(m[0] + r.slice(r.indexOf(m[0]) + m[0].length, r.indexOf(m[0]) + m[0].length + 200), /\{ local: true \}/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8'), /'trade-safety', 'automation'(, '[a-z-]+')*\]/);
});
