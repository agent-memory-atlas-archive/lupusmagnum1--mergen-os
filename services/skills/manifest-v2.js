// Mergen OS - Skill Factory v2 taslak dogrulayicisi (Faz 4). YALNIZCA factory taslaklarinda devreye girer:
// klasorde `SKILL.md` ve `.factory-state.json` BIRLIKTE varsa. Uretim skill'lerinin (skills/) v1 davranisi DEGISMEZ:
// v1 `skill.json`/`policy.json` mevcut manifest.validate ile (bilinmeyen alan = gecersiz) dogrulanir; v2 metadata
// ayri yardimci dosyalarda (provenance.json, deps.json, .factory-state.json, fixtures/, evals/) tutulur.
'use strict';
const fs = require('fs');
const path = require('path');
const M = require('./manifest');
// Kucuk, bagimliliksiz sema denetleyicisi (type, const, enum, pattern, minLength, required, additionalProperties, items).
// P0 ilkesi geregi calisma zamani modulleri yonetisim (lisans kaydi) yardimcilarini cagirmaz; bu yuzden burada ayri tutulur.
const typeOf = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? 'number' : typeof v);
function check(value, schema, at = '$', errs = []) {
  if (schema.type) { const types = [].concat(schema.type); if (!types.includes(typeOf(value))) { errs.push(`${at}: tip ${typeOf(value)}, beklenen ${types.join('|')}`); return errs; } }
  if ('const' in schema && value !== schema.const) errs.push(`${at}: sabit ${JSON.stringify(schema.const)} olmali`);
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${at}: '${value}' izinli degil`);
  if (typeof value === 'string') { if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${at}: desen uyusmadi`); if (schema.minLength != null && value.length < schema.minLength) errs.push(`${at}: en az ${schema.minLength} karakter`); }
  if (typeOf(value) === 'object') {
    for (const k of schema.required || []) if (!(k in value)) errs.push(`${at}: zorunlu alan eksik: ${k}`);
    const props = schema.properties || {};
    for (const k of Object.keys(value)) { if (props[k]) check(value[k], props[k], `${at}.${k}`, errs); else if (schema.additionalProperties === false) errs.push(`${at}: bilinmeyen alan: ${k}`); }
  }
  if (typeOf(value) === 'array' && schema.items) value.forEach((v, i) => check(v, schema.items, `${at}[${i}]`, errs));
  return errs;
}

const SCHEMA_FILE = path.join(__dirname, '..', '..', 'config', 'skill-factory.schema.json');
const SCHEMAS = JSON.parse(fs.readFileSync(SCHEMA_FILE, 'utf8')).schemas;
const REQUIRED_FILES = ['.factory-state.json', 'SKILL.md', 'skill.json', 'policy.json', 'provenance.json', 'deps.json', 'CHANGELOG.md', 'handler.js'];
const REQUIRED_DIRS = ['fixtures', 'evals', 'evidence'];
// Taslakta bulunamayacak dosya turleri (calistirilabilir, paket, Python, kabuk)
const FORBIDDEN_FILES = /\.(py|pyc|pyw|exe|dll|so|dylib|node|bin|sh|ps1|psm1|bat|cmd|vbs|jar|msi)$|^(package\.json|package-lock\.json|requirements\.txt|pyproject\.toml|setup\.py|Pipfile)$/i;
const SKILL_MD_MARKERS = ['Draft only', 'Sandbox evaluation required', 'Human promotion required'];

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
function isFactoryDraft(dir) { return fs.existsSync(path.join(dir, 'SKILL.md')) && fs.existsSync(path.join(dir, '.factory-state.json')); }
function validateAgainst(kind, value, at) { return check(value, SCHEMAS[kind], at); }

// Taslak klasoru dogrulamasi. { applies:false } -> factory taslagi degil, v2 kurallari uygulanmaz.
function validateDraft(dir, { toolRisk = null } = {}) {
  if (!isFactoryDraft(dir)) return { applies: false, ok: true, errors: [] };
  const errors = []; const at = f => path.basename(dir) + '/' + f;
  for (const f of REQUIRED_FILES) if (!fs.existsSync(path.join(dir, f))) errors.push('eksik dosya: ' + f);
  for (const d of REQUIRED_DIRS) if (!fs.existsSync(path.join(dir, d)) || !fs.statSync(path.join(dir, d)).isDirectory()) errors.push('eksik klasor: ' + d);
  if (errors.length) return { applies: true, ok: false, errors };
  // Yasak dosya turleri (her duzeyde)
  const walk = (d, rel = '') => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const r = rel ? rel + '/' + e.name : e.name; if (e.isSymbolicLink()) errors.push('sembolik baglanti yasak: ' + r); else if (e.isDirectory()) walk(path.join(d, e.name), r); else if (FORBIDDEN_FILES.test(e.name)) errors.push('yasak dosya turu: ' + r); } };
  walk(dir);
  let manifest, policy, state, prov, deps;
  try { manifest = readJson(path.join(dir, 'skill.json')); policy = readJson(path.join(dir, 'policy.json')); } catch (e) { return { applies: true, ok: false, errors: ['skill.json/policy.json okunamadi'] }; }
  // v1 kurallari aynen (bilinmeyen alan reddi dahil)
  const v1 = M.validate(manifest, policy); errors.push(...v1.errors.map(e => 'v1: ' + e));
  if (manifest.name !== path.basename(dir)) errors.push('skill.json name klasor adi ile ayni olmali');
  // Factory taslagi ek kisitlari: devre disi, read/internal, dis etkisiz, onay gerektirmeyen dusuk risk, dosya yazma yok
  if (manifest.defaultMode !== 'disabled') errors.push('factory taslagi defaultMode=disabled olmali');
  if (!require('../core/risk').isFree(manifest.risk)) errors.push('factory taslagi risk read/internal olmali');
  if (manifest.externalEffects !== false) errors.push('factory taslagi externalEffects=false olmali');
  if (manifest.testModeBehavior !== 'block') errors.push('factory taslagi testModeBehavior=block olmali');
  if (policy.fsWrite !== false) errors.push('factory taslagi policy.fsWrite=false olmali');
  if ((policy.allowedModules || []).length) errors.push('factory taslagi policy.allowedModules bos olmali');
  if (toolRisk) for (const t of manifest.allowedTools || []) { const r = toolRisk(t); if (!require('../core/risk').isFree(r)) errors.push(`izin genisletme: ${t} (${r || 'bilinmeyen'})`); }
  // Yardimci dosyalar
  try { state = readJson(path.join(dir, '.factory-state.json')); errors.push(...validateAgainst('state', state, at('.factory-state.json'))); } catch (e) { errors.push('.factory-state.json okunamadi'); }
  try { prov = readJson(path.join(dir, 'provenance.json')); errors.push(...validateAgainst('provenance', prov, at('provenance.json'))); } catch (e) { errors.push('provenance.json okunamadi'); }
  try { deps = readJson(path.join(dir, 'deps.json')); errors.push(...validateAgainst('deps', deps, at('deps.json'))); if (deps.packages && deps.packages.length) errors.push('deps.packages bos olmali (paket kurulumu yok)'); } catch (e) { errors.push('deps.json okunamadi'); }
  if (state && state.name !== manifest.name) errors.push('.factory-state.json name uyusmuyor');
  if (prov && prov.name !== manifest.name) errors.push('provenance.json name uyusmuyor');
  // Fixture ve eval: en az bir tane, sema gecerli, eval fixture'a bagli
  const listJson = d => fs.readdirSync(path.join(dir, d)).filter(f => f.endsWith('.json'));
  const fixtures = {}; for (const f of listJson('fixtures')) { try { const x = readJson(path.join(dir, 'fixtures', f)); errors.push(...validateAgainst('fixture', x, at('fixtures/' + f))); fixtures[x.id] = true; } catch (e) { errors.push('fixture okunamadi: ' + f); } }
  const evals = listJson('evals'); if (!Object.keys(fixtures).length) errors.push('en az bir sentetik fixture gerekli'); if (!evals.length) errors.push('en az bir eval gerekli');
  for (const f of evals) { try { const x = readJson(path.join(dir, 'evals', f)); errors.push(...validateAgainst('eval', x, at('evals/' + f))); if (!fixtures[x.fixture]) errors.push(`eval ${f}: bilinmeyen fixture ${x.fixture}`); } catch (e) { errors.push('eval okunamadi: ' + f); } }
  const md = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'); for (const k of SKILL_MD_MARKERS) if (!md.includes(k)) errors.push('SKILL.md eksik ibare: ' + k);
  return { applies: true, ok: errors.length === 0, errors };
}

module.exports = { check, SCHEMAS, SCHEMA_FILE, REQUIRED_FILES, REQUIRED_DIRS, FORBIDDEN_FILES, SKILL_MD_MARKERS, isFactoryDraft, validateAgainst, validateDraft };
