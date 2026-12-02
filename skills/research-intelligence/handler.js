// Skill: research-intelligence (Faz 7). Varsayilan aktif; internal riskli. Dogrudan ag, kabuk veya yayin yok.
const R = require('../../services/creator/research');
module.exports = {
  sample: { question: 'Yerel AI araclari', sources: ['https://example.com/a'] },
  run(input = {}) { if (!input.question) return { items: R.list() }; return R.create({ question: String(input.question), sources: input.sources || [], notes: input.notes || '' }); },
  dryRun(input = {}) { return { wouldWrite: !!input.question, sources: R.normalizeSources(input.sources || []).length }; },
};
