// Skill: controlled-pc-use (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const pc = ctx => { const p = ctx.services.pcuse; if (!p) throw new Error('PC Use servisi yok'); return p; };
module.exports = {
  sample: { action: 'status' },
  run(input = {}, ctx) { const p = pc(ctx); const a = input.action || 'status';
    if (a === 'status') return p.status();
    if (!p.enabled()) throw new Error('PC Use kapali (varsayilan). HUD > PC Use uzerinden acilmali.');
    if (a === 'propose_edit') return p.proposeEdit(String(input.path || ''), String(input.content || ''), String(input.reason || 'skill'));
    if (a === 'propose_browser') return p.proposeBrowser(String(input.url || ''), Array.isArray(input.steps) ? input.steps : [], String(input.reason || 'skill'));
    if (a === 'propose_screenshot') return p.proposeScreenshot(String(input.reason || 'skill'));
    throw new Error('Izin listesinde olmayan eylem: ' + String(a).slice(0, 40)); },
  dryRun(input = {}, ctx) { const p = ctx.services.pcuse; return { enabled: p ? p.enabled() : false, action: input.action || 'status', executed: false }; },
};
