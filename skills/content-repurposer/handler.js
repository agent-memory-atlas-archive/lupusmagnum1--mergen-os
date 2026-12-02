// Skill: content-repurposer (Faz 7). Varsayilan aktif; internal riskli. Dogrudan ag, kabuk veya yayin yok.
const R = require('../../services/creator/repurposer');
module.exports = { sample: { contentId: 1 }, run(input = {}) { return R.create(input); }, dryRun(input = {}) { try { return { items: R.plan(R.sourceOf(input)).map(i => ({ kind: i.kind, title: i.title })) }; } catch (e) { return { items: [], note: e.message }; } } };
