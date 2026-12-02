// Skill: automation-opportunity-miner (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const O = require('../../services/skills/shadow-observer');
module.exports = { sample: {}, run(input = {}) { return O.suggest({ days: Number(input.days) || 14 }); } };
