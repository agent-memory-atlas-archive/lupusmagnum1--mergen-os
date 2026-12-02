// Mergen OS - Otomasyon adayini etkinlestirme (automation-promote/1). Kullanici karari 2026-10-25: "baglayalim, hatta direkt etkinlestir".
// Aday motoru (candidate-engine) yalniz oneri uretir; bu modul, kullanici YEREL HUD'da adimlari gorup "Etkinlestir"e bastiginda o oneriyi
// MEVCUT otomasyon yollarindan birine cevirir (yeni zamanlayici, yeni onay sistemi yok):
//   repeated-tool / tool-sequence -> sabit adimli workflow (operator/flows): adimlar son kanittaki (proofs) gercek argumanlarla.
//       flows.validate kurallari aynen gecerli (para/guvenlik yok; gonderme yalniz onay duragindan sonra). Acma flow_enable onayi;
//       kullanicinin HUD'daki tiklamasi o onayin karari olarak kayda gecer (agent.decide, via 'hud'). Duzenli saat varsa zamanlanir.
//   repeated-skill   -> hazir workflow (skills/workflows.schedule): skill canli olmali; saat gerekir.
//   repeated-command -> zamanlanmis gorev (schedules): istem = kullanicinin son yazdigi istek; calisirken ajanin onay kurallari aynen gecerli.
// Gonderme/para iceren aday (automation_blocked) etkinlestirilemez. Kill switch ve test modunda reddedilir. Metin secret tarayicidan gecer.
'use strict';
const crypto = require('crypto');

const VERSION = 'automation-promote/1';
const REASONS = Object.freeze({
  AP_NOT_FOUND: 'This suggestion no longer exists.',
  AP_NOT_NEW: 'Only new suggestions can be turned on.',
  AP_BLOCKED: 'This pattern sends something out or moves money, so it cannot run on its own. Do it by hand with approval.',
  AP_NO_EVIDENCE: 'The original runs could not be read, so the steps cannot be rebuilt.',
  AP_WHEN_REQUIRED: 'Choose when it should run (for example 09:00 or "weekdays 08:30").',
  AP_CHANGED: 'The suggestion changed since you looked at it. Open it again.',
  AP_SKILL_NOT_LIVE: 'Approve this skill first; only live skills can be scheduled.',
  KILL_SWITCH_ACTIVE: 'Kill switch is on; nothing was turned on.',
  AP_TEST_MODE: 'Automations are not turned on in test mode.',
});
const fail = (code, extra = {}) => Object.assign(new Error(REASONS[code] || code), { code, ...extra });
const E = () => require('./candidate-engine');
const dbOf = deps => deps.db || require('../core/db').db;
const clean = s => { try { return require('../core/secret-scanner').redact(String(s)); } catch (e) { return String(s); } };
const hash = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const evIds = (c, table) => (c.evidence || []).filter(e => e.startsWith(table + ':')).map(e => Number(e.split(':')[1])).filter(Number.isInteger);
const slug = (c, kind) => (kind + '-' + String(c.id).replace(/^ac-/, '').slice(0, 8)).toLowerCase();
const whenOf = c => (c.proposed_trigger && c.proposed_trigger.type === 'daily' && c.proposed_trigger.at ? c.proposed_trigger.at : null);

// Onizleme: kullaniciya gosterilecek tam plan + degismezlik ozeti (confirm bu ozetle gelir)
function plan(id, deps = {}) {
  const c = E().get(id); if (!c) throw fail('AP_NOT_FOUND'); if (c.status !== 'new') throw fail('AP_NOT_NEW'); if (c.automation_blocked) throw fail('AP_BLOCKED');
  const db = dbOf(deps), when = whenOf(c); let out;
  if (c.kind === 'repeated-tool' || c.kind === 'tool-sequence') {
    const ids = evIds(c, 'proofs'); if (!ids.length) throw fail('AP_NO_EVIDENCE');
    const rows = db.prepare(`SELECT id, tool, args FROM proofs WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id DESC`).all(...ids);
    const tools = c.proposed_actions.map(a => a.target); const steps = [];
    for (const [i, t] of tools.entries()) {   // her adim icin o aracin en son gercek argumanlari
      const r = rows.find(x => x.tool === t); if (!r) throw fail('AP_NO_EVIDENCE');
      let args = {}; try { args = JSON.parse(clean(r.args || '{}')); } catch (e) { args = {}; }
      steps.push({ id: 's' + (i + 1), tool: t, args });
    }
    const def = { name: slug(c, 'auto'), title: String(c.title).slice(0, 60), description: 'Turned on from an automation suggestion (' + c.id + ').', steps, trigger: { type: 'manual' } };
    out = { route: 'flow', def, when, steps: steps.map((s, i) => `${i + 1}) ${s.tool} ${JSON.stringify(s.args).slice(0, 160)}`) };
  } else if (c.kind === 'repeated-skill') {
    const name = String(c.pattern).replace(/^skill\s+/, '').trim(); out = { route: 'skill', skill: name, when, steps: [`1) skill ${name}`] };
  } else if (c.kind === 'repeated-command') {
    const ids = evIds(c, 'commands'); if (!ids.length) throw fail('AP_NO_EVIDENCE');
    const r = db.prepare(`SELECT text FROM commands WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id DESC LIMIT 1`).get(...ids); if (!r || !String(r.text || '').trim()) throw fail('AP_NO_EVIDENCE');
    const prompt = clean(r.text).replace(/\s+/g, ' ').trim().slice(0, 600);
    out = { route: 'schedule', prompt, when, steps: [`1) ${prompt}`] };
  } else throw fail('AP_NOT_FOUND');
  const view = { id: c.id, kind: c.kind, title: c.title, route: out.route, when: out.when, steps: out.steps, approvalNote: c.approval_required ? 'Steps that write or send still ask for your approval each time.' : 'Read-only steps run on their own.' };
  return { ...view, hash: hash({ view, def: out.def || null, prompt: out.prompt || null, skill: out.skill || null }), _out: out };
}
function preview(id, deps = {}) { const p = plan(id, deps); delete p._out; return p; }

// Etkinlestir (yalniz yerel HUD; kullanici onizlemeyi gordu, ozet ayni olmali). deps: { agent, requestApproval, killed, testMode, db }
async function enable(id, { hash: seen, when } = {}, deps = {}) {
  const killed = (() => { try { return deps.killed ? !!deps.killed() : require('../core/guard').killed(); } catch (e) { return true; } })(); if (killed) throw fail('KILL_SWITCH_ACTIVE');
  if (deps.testMode !== undefined ? deps.testMode : require('../core/safety').TEST_MODE) throw fail('AP_TEST_MODE');
  const p = plan(id, deps); if (!seen || seen !== p.hash) throw fail('AP_CHANGED'); const o = p._out;
  const at = String(when || o.when || '').trim() || null; let result;
  if (o.route === 'flow') {
    const F = require('../operator/flows'); const req = F.requestEnable(o.def, { requestApproval: deps.requestApproval });
    if (deps.agent && typeof deps.agent.decide === 'function' && req.approvalId) await deps.agent.decide(req.approvalId, true, { via: 'hud' });
    let sched = null; if (at) { try { sched = F.schedule(o.def.name, at); } catch (e) { sched = { error: e.message }; } }
    result = { route: 'flow', flow: o.def.name, approvalId: req.approvalId || null, schedule: sched };
  } else if (o.route === 'skill') {
    if (!at) throw fail('AP_WHEN_REQUIRED');
    try { result = { route: 'skill', ...require('../skills/workflows').schedule(o.skill, at) }; } catch (e) { throw e.code === 'WF_SKILL_NOT_LIVE' ? fail('AP_SKILL_NOT_LIVE') : e; }
  } else {
    if (!at) throw fail('AP_WHEN_REQUIRED');
    const sc = require('../core/schedule-utils'); if (!/^every\s+\d+$/i.test(at) && !sc.parseWhen(at)) throw fail('AP_WHEN_REQUIRED');
    const every = /^every\s+(\d+)$/i.exec(at); const daily = every ? null : at, mins = every ? Math.max(30, Number(every[1])) : null;
    const next = sc.computeNextRun({ daily_at: daily, every_minutes: mins }); const db = dbOf(deps);
    const r = db.prepare('INSERT INTO schedules(name,prompt,daily_at,every_minutes,next_run) VALUES (?,?,?,?,?)').run(('Auto: ' + p.title).slice(0, 80), o.prompt, daily, mins, next);
    result = { route: 'schedule', scheduleId: Number(r.lastInsertRowid), nextRun: next };
  }
  E().markPromoted(p.id, { by: 'user', detail: result.route });
  return { state: 'enabled', id: p.id, when: at, ...result };
}

module.exports = { VERSION, REASONS, preview, enable, plan };
