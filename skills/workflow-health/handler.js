// Skill: workflow-health (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const W = require('../../services/operator/workflow-health');
module.exports = { sample: {}, run() { return W.report({ record: false }); } };
