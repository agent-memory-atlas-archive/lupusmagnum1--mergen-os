// Mergen OS - Daily / Personal Briefing (Faz 3). LLM KULLANMAZ: mevcut veriden deterministik ozet uretir. Veri yoksa "veri bagli degil".
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS briefings (id INTEGER PRIMARY KEY, day TEXT, payload TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);
const NO = 'veri bagli degil';
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return null; } };
const one = (sql, ...a) => { try { return db.prepare(sql).get(...a); } catch (e) { return null; } };

function build(services = {}, { record = false } = {}) {
  const pending = all("SELECT id, tool, reason, ts FROM approvals WHERE status='pending' ORDER BY id") || [];
  const stale = pending.filter(p => Date.now() - Date.parse(String(p.ts).replace(' ', 'T')) > 24 * 3600e3);
  const wf = (() => { try { return require('./workflow-health').report(); } catch (e) { return null; } })();
  const failing = wf ? wf.rows.filter(r => r.enabled && r.status !== 'healthy') : null;
  const content = all('SELECT status, COUNT(*) n FROM content GROUP BY status');
  const pipeline = all("SELECT id, title, status, stage FROM pipeline_jobs WHERE status IN ('awaiting_approval','failed','rendering') ORDER BY id DESC LIMIT 5");
  let drift = []; try { drift = require('../core/config-drift').check({ services }).filter(f => f.severity === 'high'); } catch (e) {}
  let integ = null; try { integ = services.integrations ? services.integrations.list().map(s => ({ id: s.id, state: s.state, lastError: s.lastError })) : null; } catch (e) {}
  let cost = null; try { cost = require('./cost-guard').status(); } catch (e) {}
  const killed = (() => { try { return require('../core/guard').killed(); } catch (e) { return null; } })();

  // Ilk uc oncelik: kural tabanli
  const pri = [];
  if (killed) pri.push('Kill switch aktif: tum otomasyon durmus durumda. Bilincliyse sorun yok; degilse HUD\'den kapatin.');
  for (const d of drift) pri.push(`Guvenlik: ${d.actual} — ${d.fix || d.expected}`);
  if (stale.length) pri.push(`${stale.length} onay istegi 24 saatten uzun suredir bekliyor.`);
  if (failing && failing.length) pri.push(`${failing.length} workflow sagliksiz (${failing.slice(0, 2).map(f => f.name).join(', ')}).`);
  if (pipeline && pipeline.some(p => p.status === 'awaiting_approval')) pri.push('Uzun video hattinda render onayi bekleyen is var.');
  if (pending.length && !stale.length) pri.push(`${pending.length} onay istegi bekliyor.`);
  if (cost && cost.some(c => c.state !== 'ok' && c.state !== 'no-budget')) pri.push('LLM maliyet butcesi uyari/engel seviyesinde.');

  const b = { day: new Date().toISOString().slice(0, 10), generated: new Date().toISOString(),
    topPriorities: pri.slice(0, 3).length ? pri.slice(0, 3) : ['Acil bir is yok.'],
    approvals: { pending: pending.length, olderThan24h: stale.length, items: pending.slice(0, 8).map(p => ({ id: p.id, tool: p.tool, reason: p.reason })) },
    workflows: failing === null ? { data: NO } : { failing: failing.map(f => ({ id: f.id, name: f.name, status: f.status, issues: f.issues })), summary: wf.summary },
    contentPipeline: content === null ? { data: NO } : { byStatus: Object.fromEntries(content.map(r => [r.status, r.n])), longform: pipeline || [] },
    systemHealth: { killSwitch: killed, highDrift: drift.map(d => d.id), integrations: integ || { data: NO } },
    revenueOps: (() => { const inc = one("SELECT COUNT(*) n FROM ledger WHERE kind='income' AND ts > datetime('now','localtime','-7 days')"); return inc ? { incomeRecords7d: inc.n, note: inc.n ? '' : NO } : { data: NO }; })(),
    cost: cost || { data: NO },
    deferredRisky: stale.filter(p => /publish|send|trade|delete|connect|upload/.test(p.tool)).map(p => ({ id: p.id, tool: p.tool })) };
  try { b.suggestions = require('./suggestions').build(services).cards.slice(0, 3).map(c => ({ id: c.id, title: c.title, where: c.action.type === 'open' ? c.action.href : null })); } catch (e) { b.suggestions = { data: NO }; }
  if (record) { try { db.prepare('INSERT INTO briefings(day,payload) VALUES (?,?)').run(b.day, JSON.stringify(b)); } catch (e) {} }
  return b;
}
module.exports = { build };
