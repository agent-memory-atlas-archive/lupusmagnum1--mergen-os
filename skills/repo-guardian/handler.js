// Skill: repo-guardian (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const G = require('../../services/devops/repo-guardian');
module.exports = { sample: {}, run() { return G.report(); } };
