// Skill: opportunity-radar (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const O = require('../../services/creator/opportunity-radar');
module.exports = { sample: {}, run() { return O.scan(); } };
