// Skill: workflow-canary-runner (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const C = require('../../services/operator/canary');
module.exports = { sample: { id: 1 }, run(input = {}, ctx) { return C.run(Number(input.id), { services: ctx.services, record: false }); } };
