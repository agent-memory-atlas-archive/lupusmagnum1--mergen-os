// Mergen OS - Skills Compiler (Faz 7). Yalnizca TASLAK uretir: `workspace/skill-drafts/<ad>/` altina yazar, `skills/` klasorune ASLA yazmaz.
// Uretilen handler calismaz (taslak hatasi firlatir); manifest varsayilan 'disabled'. Etkinlestirme: insan incelemesi + repoya elle tasima + Release Gate.
const fs = require('fs');
const path = require('path');
const M = require('./manifest');

const draftsDir = () => path.join(path.resolve(process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace')), 'skill-drafts');

function compile({ name, description = '', risk = 'read', tools = [], inputs = [], outputs = [] } = {}, { dryRun = false } = {}) {
  name = String(name || '').trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{1,48}$/.test(name)) throw new Error('Gecersiz skill adi (kucuk harf, rakam, tire)');
  if (!M.RISKS.includes(risk)) throw new Error('Gecersiz risk');
  try { require('./registry').get(name); throw new Error('Bu adla bir skill zaten var'); } catch (e) { if (!/Bilinmeyen skill/.test(e.message)) throw e; }
  const desc = require('../core/secret-scanner').redact(String(description)).slice(0, 400);
  const fw = require('../core/injection-firewall').analyze(desc);
  if (fw.verdict === 'quarantine') throw new Error('Aciklama talimat enjeksiyonu iceriyor; taslak uretilmedi');
  const high = M.RANK[risk] >= M.RANK.write;
  const manifest = { name, version: '0.1.0', description: desc.length >= 10 ? desc : `Taslak skill: ${name}`, risk, defaultMode: 'disabled', requiresApproval: high, externalEffects: M.RANK[risk] >= M.RANK.external,
    allowedTools: (Array.isArray(tools) ? tools : []).map(String).filter(t => !M.FORBIDDEN_TOOLS.test(t)), blockedTools: [], inputs: Array.isArray(inputs) ? inputs.map(String) : [], outputs: Array.isArray(outputs) ? outputs.map(String) : [],
    evidence: ['skill_runs'], rollback: 'Taslak; geri alma adimi insan tarafindan yazilmali.', testModeBehavior: 'block' };
  const policy = { allowedModules: [], network: false, fsWrite: false, cloudLLM: false, budgetUSD: 0, maxRunMs: 5000, scopes: [] };
  const v = M.validate(manifest, policy);
  const files = {
    'skill.json': JSON.stringify(manifest, null, 2) + '\n',
    'policy.json': JSON.stringify(policy, null, 2) + '\n',
    'handler.js': `// TASLAK - Skills Compiler tarafindan uretildi. Insan tarafindan yazilip incelenmeden calistirilmaz.\nmodule.exports = {\n  async run() { throw new Error('Taslak skill: handler henuz yazilmadi'); },\n};\n`,
    'README.md': `# ${name} (TASLAK)\n\n${manifest.description}\n\nRisk: ${risk}. Durum: taslak, varsayilan devre disi.\n\nEtkinlestirmek icin: handler'i yazin, \`tests/${name}.test.js\` ekleyin, klasoru \`skills/\` altina elle tasiyin ve HUD > Skill'ler > Release Gate calistirin.\n`,
  };
  const dir = path.join(draftsDir(), name);
  if (!dryRun) { if (fs.existsSync(dir)) throw new Error('Bu adla taslak zaten var'); fs.mkdirSync(dir, { recursive: true }); for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), c); }
  return { draft: true, name, dir: dryRun ? null : dir, valid: v.ok, errors: v.errors, files: Object.keys(files), manifest, note: 'Yalnizca taslak; skills/ klasorune yazilmadi, calistirilmaz.' };
}
function drafts() { const d = draftsDir(); if (!fs.existsSync(d)) return []; return fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name); }
module.exports = { compile, drafts, draftsDir };
