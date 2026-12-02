// Mergen OS - Policy Simulator (Faz 1). Bir arac cagrisinin karar yolunu CALISTIRMADAN gosterir.
// agent.handle / crew / guard / safety mantigini okuyarak ayni sirayla uygular; hicbir araci calistirmaz.
// Karar: blocked | approval | simulated (shadow) | allowed
const { db } = require('./db');

db.exec(`CREATE TABLE IF NOT EXISTS policy_simulations (id INTEGER PRIMARY KEY, tool TEXT, channel TEXT, decision TEXT, reasons TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);
const Risk = require('./risk'); const { APPROVAL_RISKS } = Risk;   // tek kaynak (borc haritasi 2)

function simulate({ tool, args = {}, channel = 'hud', tainted = false, via = 'agent', services = {}, record = true } = {}) {
  const reasons = []; const { byName } = require('./tools'); const guard = require('./guard'); const safety = require('./safety');
  const t = byName[tool];
  const done = (decision, risk = null) => {
    const r = { tool, channel, via, risk, decision, reasons, executed: false };
    if (record) try { db.prepare('INSERT INTO policy_simulations(tool,channel,decision,reasons) VALUES (?,?,?,?)').run(String(tool).slice(0, 80), channel, decision, JSON.stringify(reasons).slice(0, 2000)); } catch (e) {}
    return r;
  };
  if (!t) { reasons.push('Bilinmeyen arac (kayitli degil veya politika geregi engellenmis) -> fail-closed.'); return done('blocked'); }
  if (t.internalOnly && via === 'agent') { reasons.push('Bu arac LLM/ajana kapali; yalnizca HUD onay istekleriyle calisir.'); return done('blocked'); }
  const risk = typeof t.risk === 'function' ? t.risk(services) : t.risk;
  if (safety.TEST_MODE) { reasons.push('Guvenli test modu acik: arac calistirma engellenir.'); return done('blocked', risk); }
  if (guard.killed()) { reasons.push('Kill switch aktif.'); return done('blocked', risk); }
  if (tool === 'schedule_create' && channel === 'workflow') { reasons.push('Zamanlanmis workflow icinden yeni workflow olusturulamaz.'); return done('blocked', risk); }
  const pol = guard.check(tool, risk, { tainted });
  if (pol.block) { reasons.push('Anayasa/guard: ' + pol.block); return done('blocked', risk); }
  if (via === 'crew') {
    if (!Risk.isFree(risk)) { reasons.push(`Uzman ajanda risk "${risk}" -> onay kuyrugu.`); return done('approval', risk); }
  } else if (pol.escalate || APPROVAL_RISKS.has(risk)) {
    reasons.push(pol.escalate ? 'Ayni turda guvenilmeyen dis icerik okundu -> onaya yukseltildi.' : `Risk "${risk}" her zaman kullanici onayi ister.`);
    return done('approval', risk);
  }
  const ops = services.ops; const effect = risk !== 'read';
  if (ops && ops.shadow && ops.shadow() && effect) { reasons.push('Shadow Mode: etkili arac yalnizca simule edilir.'); return done('simulated', risk); }
  reasons.push(risk === 'read' ? 'Okuma araci: onaysiz calisir (cikti guvenilmeyen veri olarak isaretlenebilir).' : 'Ic (internal) arac: Mergen\'in kendi verisini degistirir, onaysiz calisir, denetim kaydi tutulur.');
  return done('allowed', risk);
}

// Tum kayitli araclarin karar matrisi (HUD/denetim icin)
function matrix(services = {}) {
  const { tools } = require('./tools');
  return tools.map(t => { const r = simulate({ tool: t.name, services, via: t.internalOnly ? 'hud' : 'agent', record: false }); return { tool: t.name, risk: r.risk, decision: r.decision, internalOnly: !!t.internalOnly }; });
}
function recent(limit = 30) { try { return db.prepare('SELECT * FROM policy_simulations ORDER BY id DESC LIMIT ?').all(Math.min(200, limit)); } catch (e) { return []; } }

module.exports = { simulate, matrix, recent };
