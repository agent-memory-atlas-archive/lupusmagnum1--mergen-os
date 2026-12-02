// Skill: connector-permission-auditor (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const A = require('../../services/operator/connector-auditor');
module.exports = { sample: {}, run() { return A.audit({ record: false }); } };
