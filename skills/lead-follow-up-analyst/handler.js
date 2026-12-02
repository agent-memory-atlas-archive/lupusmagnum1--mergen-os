// Skill: lead-follow-up-analyst (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
module.exports = { sample: { leads: [{ name: 'A', lastContact: '2026-01-01', status: 'open' }] }, run(input = {}) {
  const now = Date.now(); const leads = (Array.isArray(input.leads) ? input.leads : []).slice(0, 200);
  const items = leads.filter(l => l && l.status !== 'closed').map(l => { const d = Date.parse(l.lastContact); const age = isNaN(d) ? null : Math.floor((now - d) / 864e5);
    return { name: String(l.name || '?').slice(0, 80), daysSince: age, priority: age == null ? 'unknown' : age > 21 ? 'high' : age > 7 ? 'medium' : 'low', draft: 'Merhaba ' + String(l.name || '').slice(0, 40) + ', gecen gorusmemizin devami olarak kisa bir guncelleme paylasmak istedim. Uygun bir zaman var mi?' }; })
    .sort((a, b) => (b.daysSince ?? -1) - (a.daysSince ?? -1));
  return { draft: true, sent: 0, items };
} };
