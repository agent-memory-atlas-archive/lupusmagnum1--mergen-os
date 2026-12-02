// Skill: skills-compiler (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const C = require('../../services/skills/compiler');
module.exports = { sample: { name: 'ornek-taslak', description: 'Ornek taslak skill aciklamasi' }, run(input = {}) { return C.compile(input); }, dryRun(input = {}) { return C.compile(input, { dryRun: true }); } };
