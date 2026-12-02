// Mergen OS - Faz 4 route'lari: Skill Factory v2 (yalniz TASLAK). GET'ler salt-okunur (taslak ve kabul klasorlerini okur).
// Tek POST: yerel HUD'den taslak ISTEGI -> mevcut onay kuyruguna (agent.requestApproval) 'skill_factory_draft' kaydi.
// Bu route dosya YAZMAZ; taslak yalniz kullanici onayladiginda arac tarafindan yazilir. Kill switch aktifken istek reddedilir.
// Terfi / yayin / etkinlestirme / workflow ucu YOKTUR.
const fs = require('fs');
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const F = () => ({ L: require('../skills/factory/lifecycle'), D: require('../skills/factory/draft-v2'), I: require('../skills/factory/intake'), G: require('../skills/factory/gap') });
const DETAIL = /^\/api\/skill-factory\/drafts\/([a-z][a-z0-9-]{1,48})$/;
const killed = () => { try { return require('../core/guard').killed(); } catch (e) { return true; } };

function status() {
  const { L, D, I, G } = F(); const drafts = D.listDrafts(); const counts = {};
  for (const d of drafts) counts[d.state] = (counts[d.state] || 0) + 1;
  let toolRegistered = false; try { toolRegistered = !!require('../core/tools').byName.skill_factory_draft; } catch (e) {}
  return { draftOnly: true, promotionAvailable: false, killSwitch: killed(), drafts: drafts.length, counts, intake: I.listIntake().length, toolRegistered,
    factoryVersion: L.FACTORY_VERSION, message: G.STATUS_MESSAGE, promotionPath: 'explicit user approval → controlled human review → git commit → Release Gate → separate promotion phase' };
}

function detail(name) {
  const { L, D } = F(); const dir = L.draftDir(name); if (!fs.existsSync(dir)) return null;
  const rj = f => { try { return JSON.parse(fs.readFileSync(L.inDraft(dir, f), 'utf8')); } catch (e) { return null; } };
  const st = rj('.factory-state.json'); if (!st) return null;
  const prov = rj('provenance.json') || {}; const ev = rj('evidence/evaluation-result.json'); const gate = rj('evidence/gate-result.json');
  let md = ''; try { md = fs.readFileSync(L.inDraft(dir, 'SKILL.md'), 'utf8').slice(0, 6000); } catch (e) {}
  return { name, state: st.state, flags: st.flags, history: st.history, created_at: st.created_at, approval_ref: st.approval_ref, next_step: D.nextStep(st.state),
    provenance: { source: prov.source, declared_risk: prov.declared_risk, requested_risk_notes: prov.requested_risk_notes || [], required_approvals: prov.required_approvals || [], rollback: prov.rollback, revocation: prov.revocation, files: Object.keys(prov.files || {}) },
    evaluation: ev ? { pass: ev.pass, timeout: ev.timeout, timestamp: ev.timestamp, violations: ev.violations, evals: ev.evals, assertions: ev.assertions } : null,
    gate: gate ? { pass: gate.pass, timestamp: gate.timestamp, checks: gate.checks, grants: gate.grants } : null, skillMd: md };
}

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  router
    .add('GET', '/factory', ({ res }) => hud.file(res, path.join(HUD_DIR, 'skill-factory.html')))
    .add('GET', '/api/skill-factory/status', safe(({ json }) => json(200, status())))
    .add('GET', '/api/skill-factory/drafts', safe(({ json }) => json(200, { draftOnly: true, items: F().D.listDrafts() })))
    .add('GET', DETAIL, safe(({ m, json }) => { const d = detail(m[1]); d ? json(200, d) : json(404, { error: 'Draft not found' }); }))
    .add('GET', '/api/skill-factory/intake', safe(({ json }) => json(200, { metadataOnly: true, items: F().I.listIntake() })))
    // Taslak ISTEGI: yalnizca onay kuyruguna kayit; dosya yazilmaz
    .add('POST', '/api/skill-factory/request', safe(async ({ body, json }) => {
      if (killed()) return json(423, { error: 'Kill switch is on: draft requests are paused.' });
      const b = (await body()) || {}; const intent = String(b.intent || '').trim().slice(0, 600);
      if (intent.length < 8) return json(400, { error: 'Describe the skill in at least 8 characters.' });
      const args = { intent }; if (b.name) { if (!F().L.NAME.test(String(b.name))) return json(400, { error: 'Invalid draft name (lowercase letters, digits, dashes).' }); args.name = String(b.name); }
      args.reason = 'Skill Factory draft request (draft only; human promotion required)';
      if (!hud.agent || typeof hud.agent.requestApproval !== 'function') return json(503, { error: 'Approval queue unavailable' });
      const a = hud.agent.requestApproval('skill_factory_draft', args, 'hud');
      json(200, { queued: true, approvalId: a.id, written: false, note: 'No draft is written until you approve the request in Approvals.' });
    }), { local: true });
};
module.exports.status = status; module.exports.detail = detail;
