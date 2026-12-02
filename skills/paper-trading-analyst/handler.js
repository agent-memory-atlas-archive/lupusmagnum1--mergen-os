// Skill: paper-trading-analyst (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const T = require('../../services/creator/paper-trading-analyst');
module.exports = { sample: {}, run() { return { report: T.report(), whatIf: T.whatIf() }; } };
