// Mergen OS — model/lisans kaydi yardimcilari (P0). SAF: ag yok, alt surec yok, yazma yok.
// Hicbir canli TTS/video/gorsel hatti bu modulu cagirmaz (ENFORCEMENT=false). Zorlama Faz 1'de ayri acik onay ister.
// Sema dogrulayici bagimliliksizdir (yeni npm paketi yok) ve yalnizca config/model-registry.schema.json'da
// kullanilan anahtar kelimeleri destekler: type, const, enum, pattern, minLength, required, additionalProperties, items.
'use strict';
const fs = require('fs');
const path = require('path');

const ENFORCEMENT = false;
const CONFIG = path.join(__dirname, '..', '..', 'config');
const REGISTRY_FILE = path.join(CONFIG, 'model-registry.json');
const SCHEMA_FILE = path.join(CONFIG, 'model-registry.schema.json');
const PURPOSES = ['local-dev', 'local-production', 'publish', 'distribute'];

function load(file = REGISTRY_FILE) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function loadSchema(file = SCHEMA_FILE) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

const typeOf = v => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? 'number' : typeof v);
// Genel sema dogrulama: hata listesi doner (bos = gecerli)
function check(value, schema, at = '$', errs = []) {
  if (schema.type) { const types = [].concat(schema.type); if (!types.includes(typeOf(value))) { errs.push(`${at}: tip ${typeOf(value)}, beklenen ${types.join('|')}`); return errs; } }
  if ('const' in schema && value !== schema.const) errs.push(`${at}: sabit ${JSON.stringify(schema.const)} olmali`);
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${at}: '${value}' izinli degil (${schema.enum.join('|')})`);
  if (typeof value === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${at}: desen uyusmadi (${schema.pattern})`);
    if (schema.minLength != null && value.length < schema.minLength) errs.push(`${at}: en az ${schema.minLength} karakter`);
  }
  if (typeOf(value) === 'object') {
    for (const k of schema.required || []) if (!(k in value)) errs.push(`${at}: zorunlu alan eksik: ${k}`);
    const props = schema.properties || {};
    for (const k of Object.keys(value)) {
      if (props[k]) check(value[k], props[k], `${at}.${k}`, errs);
      else if (schema.additionalProperties === false) errs.push(`${at}: bilinmeyen alan: ${k}`);
    }
  }
  if (typeOf(value) === 'array' && schema.items) value.forEach((v, i) => check(v, schema.items, `${at}[${i}]`, errs));
  return errs;
}

// Sema + anlamsal kurallar
function validate(reg, schema = loadSchema()) {
  const errs = check(reg, schema);
  if (errs.length) return errs;
  if (reg.enforcement !== false) errs.push('enforcement P0\'da false olmali');
  const seen = new Set();
  reg.entries.forEach((e, i) => {
    const at = `$.entries[${i}](${e.name})`;
    if (seen.has(e.name)) errs.push(`${at}: yinelenen ad`); seen.add(e.name);
    if (e.status === 'approved') {
      if (!e.accepted_at || !e.accepted_by) errs.push(`${at}: approved icin accepted_at/accepted_by zorunlu`);
      if (e.commercial_use === 'no' || e.commercial_use === 'unverified') errs.push(`${at}: approved giris ticari kullanimi 'no'/'unverified' olamaz`);
    } else if (e.accepted_at || e.accepted_by) errs.push(`${at}: yalniz approved girislerin kabul bilgisi olur`);
    if (e.status === 'prohibited' && e.commercial_use === 'yes') errs.push(`${at}: prohibited giris ticari 'yes' olamaz`);
    if (e.status === 'unverified' && e.commercial_use === 'yes') errs.push(`${at}: unverified giris ticari 'yes' iddia edemez`);
  });
  return errs;
}

function find(reg, name) { return (reg.entries || []).find(e => e.name === name) || null; }

// Politika SIMULASYONU: kullanim amaci icin karar onerir; hicbir sey engellemez veya yonlendirmez.
// decision: allow | allow-with-warning | review | block
function simulateUse(reg, name, purpose) {
  const out = (decision, reason) => ({ name, purpose, decision, reason, enforced: ENFORCEMENT });
  if (!PURPOSES.includes(purpose)) return out('block', 'bilinmeyen-amac');
  const e = find(reg, name);
  if (!e) return out('block', 'kayitta-yok');
  if (e.status === 'prohibited') return out('block', 'yasakli-lisans');
  if (e.status === 'evaluate') return out('block', 'degerlendirme-adayi-kurulmadi');
  if (e.status === 'unverified') return purpose === 'local-dev' ? out('allow-with-warning', 'lisans-dogrulanmadi') : out('block', 'lisans-dogrulanmadi');
  // approved
  if (purpose === 'local-dev' || purpose === 'local-production') return out('allow', 'onayli');
  if (e.commercial_use === 'yes') return purpose === 'distribute' && /^(Hay|Kısıtlı|Kisitli)/.test(e.redistribution) ? out('block', 'dagitim-kisitli') : out('allow', 'onayli-ticari');
  return out('review', 'kosullu-lisans');
}

function summary(reg) { const c = { approved: 0, unverified: 0, evaluate: 0, prohibited: 0 }; for (const e of reg.entries) c[e.status]++; return c; }

module.exports = { ENFORCEMENT, PURPOSES, REGISTRY_FILE, SCHEMA_FILE, load, loadSchema, check, validate, find, simulateUse, summary };
