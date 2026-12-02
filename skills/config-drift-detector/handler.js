// Skill: config-drift-detector (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const D = require('../../services/core/config-drift');
module.exports = { sample: {}, run(input, ctx) { return { findings: D.check({ services: ctx.services }) }; } };
