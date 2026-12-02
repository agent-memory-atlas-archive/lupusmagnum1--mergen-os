// Skill: digital-twin-sandbox (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const P = require('../../services/core/policy-simulator');
module.exports = { sample: { plan: [{ tool: 'youtube_publish' }] }, run(input = {}, ctx) {
  const plan = (Array.isArray(input.plan) ? input.plan : []).slice(0, 50); let tainted = false;
  const steps = plan.map((s, i) => { const r = P.simulate({ tool: String((s && s.tool) || ''), args: (s && s.args) || {}, channel: (s && s.channel) || 'hud', tainted, services: ctx.services, record: false }); if (s && s.untrusted) tainted = true; return { step: i + 1, tool: s && s.tool, prediction: r }; });
  return { draft: true, executed: 0, steps };
} };
