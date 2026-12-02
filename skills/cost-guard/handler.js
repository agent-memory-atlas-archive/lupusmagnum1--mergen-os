// Skill: cost-guard (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const C = require('../../services/operator/cost-guard');
module.exports = { sample: {}, run() { return { scopes: C.status() }; } };
