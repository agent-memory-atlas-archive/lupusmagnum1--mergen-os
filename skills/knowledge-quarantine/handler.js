// Skill: knowledge-quarantine (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const mind = ctx => ctx.services.mind || new (require('../../services/core/contextual-mind'))({});
const S = require('../../services/core/secret-scanner');
module.exports = { sample: {}, run(input, ctx) { const m = mind(ctx); const items = m.quarantine.list({ workspace: m.workspace }) || []; return { count: items.length, items: items.slice(0, 50).map(i => ({ id: i.id, source: i.source_kind || i.sourceKind, excerpt: S.redact(String(i.content || '')).slice(0, 160), status: i.status })) }; } };
