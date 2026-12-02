// Skill: recovery-brain (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const RB = require('../../services/operator/recovery-brain');
module.exports = { sample: {}, run(input, ctx) { return RB.run(ctx.services); } };
