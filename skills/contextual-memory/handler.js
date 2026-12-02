// Skill: contextual-memory (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const mind = ctx => ctx.services.mind || new (require('../../services/core/contextual-mind'))({});
module.exports = { sample: { query: 'tercih' }, run(input = {}, ctx) { return { items: mind(ctx).recall(String(input.query || ''), { limit: Math.min(20, Number(input.limit) || 8) }) }; } };
