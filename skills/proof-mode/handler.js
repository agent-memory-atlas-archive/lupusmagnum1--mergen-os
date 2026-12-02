// Skill: proof-mode (Faz 7). Varsayilan aktif; internal riskli. Dogrudan ag, kabuk veya yayin yok.
const P = require('../../services/core/proof-pack');
module.exports = {
  sample: { action: 'list' },
  run(input = {}) { const a = input.action || 'list'; if (a === 'list') return { items: P.list() }; if (a === 'verify') return P.verify(String(input.name || '')); if (a === 'create') return P.create({ approvalId: input.approvalId || null, from: input.from || null, to: input.to || null }); throw new Error('Gecersiz action'); },
  dryRun(input = {}) { const p = P.collect({ approvalId: input.approvalId || null, from: input.from || null, to: input.to || null }); return { wouldWrite: true, items: p.items, leaks: p.leaks.length }; },
};
