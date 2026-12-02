// Skill: offline-survival-mode (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const O = require('../../services/privacy/offline-survival');
module.exports = { sample: {}, run(input, ctx) { return { ...O.status(ctx.services), deferredItems: O.deferred().slice(-50) }; } };
