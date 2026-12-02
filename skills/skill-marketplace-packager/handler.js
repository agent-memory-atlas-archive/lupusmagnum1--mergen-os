// Skill: skill-marketplace-packager (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const P = require('../../services/privacy/packager');
module.exports = { sample: { name: 'cost-guard' }, run(input = {}) { return P.pack(String(input.name || '')); }, dryRun(input = {}) { return P.pack(String(input.name || 'cost-guard'), { dryRun: true }); } };
