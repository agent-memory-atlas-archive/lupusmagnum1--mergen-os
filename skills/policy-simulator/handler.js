// Skill: policy-simulator (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const P = require('../../services/core/policy-simulator');
module.exports = { sample: { tool: 'youtube_publish' }, run(input = {}, ctx) { if (!input.tool) return { matrix: P.matrix(ctx.services) }; return P.simulate({ tool: String(input.tool), args: input.args || {}, channel: input.channel || 'hud', tainted: !!input.tainted, services: ctx.services, record: false }); } };
