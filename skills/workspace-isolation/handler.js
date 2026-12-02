// Skill: workspace-isolation (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const W = require('../../services/privacy/workspaces');
module.exports = { sample: {}, run() { return { active: W.active(), ...W.isolation() }; } };
