// Contextual Mind - guven puani. Kullanici onayi en ust; duzeltmeler kaynagin guvenini dusurur.
const { BASE_CONFIDENCE } = require('./memory-policy');

function base(sourceKind) { return BASE_CONFIDENCE[sourceKind] ?? 0.4; }
// Kaynak turunun gecmis basarisina gore kucuk ayar (+/- 0.15 siniri)
function adjusted(sourceKind, trustRows = []) {
  const t = trustRows.find(r => r.source_kind === sourceKind); let c = base(sourceKind);
  if (t) { const n = t.confirmations + t.corrections; if (n) c += Math.max(-0.15, Math.min(0.15, (t.confirmations - t.corrections) / n * 0.15)); }
  return Math.max(0.05, Math.min(1, +c.toFixed(3)));
}
// Iki hafizadan hangisi gecerli? (kullanici onayli > yuksek guven > yeni)
function wins(a, b) {
  if (!!a.user_confirmed !== !!b.user_confirmed) return a.user_confirmed ? a : b;
  if (Math.abs((a.confidence || 0) - (b.confidence || 0)) > 0.1) return (a.confidence || 0) > (b.confidence || 0) ? a : b;
  return String(a.created || '') >= String(b.created || '') ? a : b;
}
module.exports = { base, adjusted, wins };
