// Skill: runbook-library (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const RB = require('../../services/devops/runbooks');
module.exports = { sample: {}, run(input = {}) { return input.name ? RB.get(String(input.name)) : { items: RB.list() }; } };
