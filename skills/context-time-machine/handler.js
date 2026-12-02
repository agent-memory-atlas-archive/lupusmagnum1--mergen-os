// Skill: context-time-machine (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const mind = ctx => ctx.services.mind || new (require('../../services/core/contextual-mind'))({});
module.exports = { sample: { from: '2026-01-01', to: '2026-12-31' }, run(input = {}, ctx) { return mind(ctx).timeline({ from: input.from || '0000', to: input.to || '9999', asOf: input.asOf || null }); } };
