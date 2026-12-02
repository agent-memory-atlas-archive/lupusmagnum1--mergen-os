// Skill: personal-briefing (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const B = require('../../services/operator/briefing');
module.exports = { sample: {}, run(input, ctx) { return B.build(ctx.services, { record: false }); } };
