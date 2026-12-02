// Skill: revenue-attribution (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const A = require('../../services/creator/revenue-attribution');
module.exports = { sample: { days: 30 }, run(input = {}) { return A.report({ days: Number(input.days) || 30 }); } };
