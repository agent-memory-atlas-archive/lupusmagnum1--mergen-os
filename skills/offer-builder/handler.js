// Skill: offer-builder (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const O = require('../../services/creator/offer-builder');
module.exports = { sample: { niche: 'ai', audience: 'yaraticilar', problem: 'zaman' }, run(input = {}) { return O.build(input); }, dryRun() { return { wouldWrite: true, priceBands: O.PRICE_BANDS }; } };
