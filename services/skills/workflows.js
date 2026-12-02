// Mergen OS - Hazir workflow'lar (workflows/0; kullanici istegi 2026-10-24 "hazir workflowlar uzerine calisalim").
// Workflow = ONAYLI (canli) bir tarif skill'i + zaman. Ikinci bir zamanlayici kurmaz: mevcut schedules tablosuna satir yazar;
// zamani gelince Mergen skill_use ile o skill'i calistirir (gunluk tavan, kalici izne acik olmayan araclar yine onaya duser).
//   - Yalniz yerel HUD'dan, kullanicinin tiklamasiyla kurulur (ajan araci degil); skill canli degilse kurulmaz.
//   - Zaman: "SS:DD" (her gun), "fri 17:00", "mon,wed 09:00", "weekdays 08:30", "weekend 10:00", aylik "day 1 09:00" ya da "every 60" (dakika, en az 30).
//   - Paketler onerilen zamani SKILL.md'de "mergen-schedule" ile verir; oneri magaza ice aktarimda saklanir, kullanici degistirebilir.
//   - Satirlar istemdeki [skill:<ad>] isaretiyle taninir; durdurma yalniz bu modulun kurdugu satirlari kapatir (silmez).
'use strict';
const VERSION = 'workflows/0';
const KEY = 'skills.workflow_hints';
const LIMITS = Object.freeze({ minEvery: 30, maxEvery: 7 * 24 * 60, perSkill: 1 });
const REASONS = Object.freeze({
  WF_SKILL_NOT_LIVE: 'Approve the skill first; only live skills can be scheduled.',
  WF_WHEN_INVALID: 'Time: "08:30" (every day), "fri 17:00", "mon,wed 09:00", "weekdays 08:30", "weekend 10:00", monthly "day 1 09:00" (day 1-28) or "every 60" (minutes, at least 30).',
  WF_EXISTS: 'This skill already has an active schedule. Stop it first.',
  WF_UNKNOWN: 'No such workflow.',
  WF_QUEUE_UNAVAILABLE: 'The approval queue is not available.',
  WF_EVENT_INVALID: 'The trigger is not valid (folder must exist; an email trigger needs a Gmail search).',
  KILL_SWITCH_ACTIVE: 'Paused: kill switch is on.',
  WF_TEST_MODE: 'Test mode: scheduling is off.',
});
const fail = (code, extra = {}) => Object.assign(new Error(code + ': ' + (REASONS[code] || code)), { code, ...extra });
const U = () => require('../core/schedule-utils');
const D = () => require('../core/db').db;
const marker = name => '[skill:' + name + ']';
const isKilled = deps => { try { return deps.killed ? deps.killed() : require('../core/guard').killed(); } catch (e) { return true; } };

function parse(when) {
  const s = String(when || '').trim().toLowerCase(); const ev = /^every\s+(\d{1,5})$/.exec(s);
  if (ev) { const n = Number(ev[1]); if (n < LIMITS.minEvery || n > LIMITS.maxEvery) throw fail('WF_WHEN_INVALID'); return { every_minutes: n, daily_at: null, label: 'every ' + n + ' min' }; }
  if (!U().parseWhen(s)) throw fail('WF_WHEN_INVALID'); return { daily_at: s.replace(/\s+/g, ' '), every_minutes: null, label: s };
}
function hints() { try { const r = D().prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } }
function setHint(name, when) {
  try { parse(when); } catch (e) { return false; }
  const h = hints(); h[String(name)] = String(when).trim().toLowerCase().slice(0, 40);
  D().exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  D().prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(h)); return true;
}
const rowsFor = name => D().prepare("SELECT id,name,daily_at,every_minutes,enabled,last_run,next_run FROM schedules WHERE instr(prompt, ?) > 0 ORDER BY id").all(marker(name));
function promptFor(s) { return `${marker(s.name)} Run the approved skill "${s.title || s.name}" now with skill_use (name: ${s.name}). Then tell the user the result in a few lines.`; }

// Kur: canli skill + gecerli zaman -> schedules satiri. Ayni skill icin tek etkin workflow.
function schedule(name, when, deps = {}) {
  if (isKilled(deps)) throw fail('KILL_SWITCH_ACTIVE'); if (deps.testMode !== undefined ? deps.testMode : require('../core/safety').TEST_MODE) throw fail('WF_TEST_MODE');
  const s = require('./live').get(String(name || '')); if (!s || s.status !== 'live') throw fail('WF_SKILL_NOT_LIVE');
  const w = parse(when); if (rowsFor(s.name).some(r => r.enabled === 1)) throw fail('WF_EXISTS');
  const next = U().computeNextRun({ daily_at: w.daily_at, every_minutes: w.every_minutes }, deps.now || new Date());
  const r = D().prepare('INSERT INTO schedules(name,prompt,daily_at,every_minutes,next_run) VALUES (?,?,?,?,?)').run(('Skill: ' + (s.title || s.name)).slice(0, 80), promptFor(s), w.daily_at, w.every_minutes, next);
  try { require('../core/db').audit('user', 'workflow:schedule', `#${r.lastInsertRowid} skill=${s.name} when=${w.label}`); } catch (e) {}
  return { id: Number(r.lastInsertRowid), skill: s.name, when: w.label, nextRun: next };
}
// Durdur: yalniz bu modulun kurdugu satir; enabled=0 (silinmez, gecmis kalir).
function unschedule(id) {
  const r = D().prepare('SELECT id,prompt,enabled FROM schedules WHERE id=?').get(Number(id)); if (!r || !/^\[skill:[a-z0-9-]+\]/.test(String(r.prompt || ''))) throw fail('WF_UNKNOWN');
  D().prepare('UPDATE schedules SET enabled=0 WHERE id=?').run(r.id); try { require('../core/db').audit('user', 'workflow:unschedule', `#${r.id}`); } catch (e) {}
  return { id: r.id, stopped: true };
}
// Olay tetikli workflow: mevcut olay kurallari (operator/event-rules) uzerinden. Kural KURMAK onaylidir: burada yalniz onay istegi
// acilir; onaylaninca event_rule kurali olusturur. Eylem: skill_use (skill'e tetikleyen dosya/e-posta bilgisi metin olarak gider).
// E-posta dis icerik: kural motoru skill_use'u her tetiklemede ayrica onaya dusurur (TAINT_SAFE degil).
const eventName = name => ('Skill event: ' + name).slice(0, 80);
function requestEvent(name, { type, folder, match, query } = {}, deps = {}) {
  if (isKilled(deps)) throw fail('KILL_SWITCH_ACTIVE'); if (deps.testMode !== undefined ? deps.testMode : require('../core/safety').TEST_MODE) throw fail('WF_TEST_MODE');
  if (typeof deps.requestApproval !== 'function') throw fail('WF_QUEUE_UNAVAILABLE');
  const s = require('./live').get(String(name || '')); if (!s || s.status !== 'live') throw fail('WF_SKILL_NOT_LIVE');
  const ER = require('../operator/event-rules'); if (ER.list().some(r => r.name === eventName(s.name) && r.enabled)) throw fail('WF_EXISTS');
  const input = type === 'mail' ? 'Triggered by a new email from {from}: {subject}' : 'Triggered by a new file: {file}';
  const args = { action: 'create', name: eventName(s.name), trigger: type === 'mail' ? { type: 'mail', query: String(query || '').trim() } : { type: 'file', folder: String(folder || '').trim() || undefined, match: String(match || '').trim() }, actions: [{ tool: 'skill_use', args: { name: s.name, input } }] };
  let v; try { v = ER.validate(args); } catch (e) { throw fail('WF_EVENT_INVALID', { detail: e.message }); }
  const a = deps.requestApproval('event_rule', { ...args, trigger: v.trigger, reason: ER.describe(args) });
  try { require('../core/db').audit('user', 'workflow:event_request', `skill=${s.name} type=${v.trigger.type}`); } catch (e) {}
  return { skill: s.name, approvalId: a && a.id, trigger: v.trigger, state: 'awaiting_approval' };
}
function eventsFor(name) { try { return require('../operator/event-rules').list().filter(r => r.name === eventName(name)); } catch (e) { return []; } }
// Liste: her tarif skill'i icin onerilen zaman ve etkin workflow.
function list() {
  const h = hints(); let skills = []; try { skills = require('./live').list(); } catch (e) {}
  return skills.map(s => { const rows = rowsFor(s.name); const on = rows.find(r => r.enabled === 1) || null;
    return { name: s.name, title: s.title, status: s.status, suggested: h[s.name] || null, workflow: on ? { id: on.id, when: on.daily_at || ('every ' + on.every_minutes + ' min'), nextRun: on.next_run, lastRun: on.last_run } : null, events: eventsFor(s.name).map(r => ({ id: r.id, type: r.trigger.type, on: r.trigger.type === 'mail' ? r.trigger.query : r.trigger.folder + (r.trigger.match ? ' *' + r.trigger.match + '*' : ''), enabled: r.enabled, runs: r.runs })) }; });
}
module.exports = { VERSION, KEY, LIMITS, REASONS, parse, hints, setHint, schedule, unschedule, requestEvent, list, promptFor };
