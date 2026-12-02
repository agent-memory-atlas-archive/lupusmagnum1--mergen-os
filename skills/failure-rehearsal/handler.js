// Skill: failure-rehearsal (Faz 7). Varsayilan aktif; internal riskli. Dogrudan ag, kabuk veya yayin yok.
const F = require('../../services/operator/failure-rehearsal');
module.exports = { sample: {}, run(input = {}) { return input.id ? F.rehearse(String(input.id)) : F.rehearseAll(); }, dryRun() { return { scenarios: Object.keys(F.SCENARIOS) }; } };
