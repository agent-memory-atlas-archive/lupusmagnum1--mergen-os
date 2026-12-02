// Skill: entitlement-manager (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const E = require('../../services/privacy/entitlements');
module.exports = { sample: {}, run(input = {}) { return input.edition ? E.check(String(input.edition), String(input.capability || '')) : { editions: E.editions(), matrix: E.matrix() }; } };
