// Skill: attention-firewall (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const F = require('../../services/core/injection-firewall');
const URGENT = /(acil|urgent|hemen|bugun|today|deadline|son gun|outage|kesinti|guvenlik|security)/i;
module.exports = { sample: { items: [{ from: 'x', text: 'Acil: sunucu kesintisi' }] }, run(input = {}) {
  const items = (Array.isArray(input.items) ? input.items : []).slice(0, 500).map(i => { const t = String((i && i.text) || ''); const fw = F.analyze(t, 'attention');
    const cls = fw.verdict !== 'clean' ? 'suspicious' : URGENT.test(t) ? 'urgent' : t.length < 20 ? 'hold' : 'normal';
    return { from: String((i && i.from) || '').slice(0, 80), class: cls, preview: t.slice(0, 120) }; });
  return { draft: true, delivered: 0, counts: items.reduce((m, x) => (m[x.class] = (m[x.class] || 0) + 1, m), {}), items };
} };
