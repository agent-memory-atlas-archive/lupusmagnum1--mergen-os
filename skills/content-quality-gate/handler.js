// Skill: content-quality-gate (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const Q = require('../../services/creator/quality-gate');
module.exports = { sample: { title: 'Ornek', script: 'x', sources: [] }, run(input = {}, ctx) { if (input.pipelineJobId) { const P = ctx.services.longformPipeline; if (!P) throw new Error('Uzun video hatti yok'); return Q.forPipelineJob(P.get(Number(input.pipelineJobId))); } return Q.evaluate(input); } };
