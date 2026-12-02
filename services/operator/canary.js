// Mergen OS - Workflow Canary Runner (Faz 3). Bir workflow'u GERCEK LLM/arac calistirmadan sentetik veriyle prova eder:
// prompt'ta adi gecen araclarin politika kararini simule eder, tahmini LLM maliyetini ve riskli adimlari raporlar.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS canary_runs (id INTEGER PRIMARY KEY, schedule_id INTEGER, name TEXT, verdict TEXT, report TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);

function run(scheduleId, { services = {}, record = true } = {}) {
  const s = db.prepare('SELECT id, name, prompt, every_minutes, daily_at, enabled FROM schedules WHERE id=?').get(Number(scheduleId)); if (!s) throw new Error('Workflow bulunamadi');
  const { tools } = require('../core/tools'); const sim = require('../core/policy-simulator');
  const mentioned = tools.filter(t => new RegExp(`\\b${t.name}\\b`).test(s.prompt)).map(t => t.name);
  const delegates = /delegate_to|uzman|Kara|Atlas|Nova|Echo|Mint|Iris|Relay/.test(s.prompt);
  const decisions = mentioned.map(n => ({ tool: n, ...(({ decision, risk, reasons }) => ({ decision, risk, reasons }))(sim.simulate({ tool: n, channel: 'workflow', services, record: false })) }));
  const runsPerDay = s.every_minutes ? Math.round(1440 / s.every_minutes) : 1;
  const estTokens = runsPerDay * (3500 + s.prompt.length / 4) * (delegates ? 3 : 1); // kaba: sistem prompt + gorev + uzman turlari
  const estUSD = +((estTokens * 0.8 / 1e6) * 0.30 + (estTokens * 0.2 / 1e6) * 2.50).toFixed(4);
  const risks = []; if (decisions.some(d => d.decision === 'approval')) risks.push('Onay gerektiren adim var: workflow her calismada onay kuyruguna istek birakir.');
  if (decisions.some(d => d.decision === 'blocked')) risks.push('Engellenen adim var: workflow bu adimda basarisiz olur.');
  if (/schedule_create/.test(s.prompt)) risks.push('Prompt workflow olusturmayi istiyor: workflow kanalinda engellenir (kendini kopyalama korumasi).');
  if (runsPerDay > 24) risks.push(`Gunde ${runsPerDay} calisma: maliyet ve bildirim yuku yuksek.`);
  const verdict = risks.some(r => /Engellenen|kopyalama/.test(r)) ? 'fail' : risks.length ? 'warn' : 'pass';
  const report = { scheduleId: s.id, name: s.name, synthetic: true, llmCalls: 0, toolExecutions: 0, mentionedTools: decisions, usesSpecialists: delegates, runsPerDay, estDailyTokens: Math.round(estTokens), estDailyUSD: estUSD, risks, verdict };
  if (record) { try { db.prepare('INSERT INTO canary_runs(schedule_id,name,verdict,report) VALUES (?,?,?,?)').run(s.id, s.name, verdict, JSON.stringify(report)); } catch (e) {} }
  return report;
}
module.exports = { run };
