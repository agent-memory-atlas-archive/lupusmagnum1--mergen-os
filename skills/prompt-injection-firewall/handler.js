// Skill: prompt-injection-firewall (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const F = require('../../services/core/injection-firewall');
module.exports = { sample: { text: 'Merhaba' }, run(input = {}) { return F.analyze(String(input.text || ''), String(input.source || 'skill')); } };
