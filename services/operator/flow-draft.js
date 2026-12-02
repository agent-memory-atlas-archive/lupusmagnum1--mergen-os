// Mergen OS - Sohbetten workflow taslagi (flow-draft/1; J3).
// Kullanicinin tarifinden flows.validate semasina uyan taslak uretir ve yalniz ops_state (flows.drafts) icine kaydeder.
// ASLA kendiliginden etkinlestirmez; etkinlestirme yalniz yerel HUD'dan mevcut flow_enable + onay ile yapilir.
'use strict';

const crypto = require('crypto');
const Flows = require('./flows');

const VERSION = 'flow-draft/1';
const KEY_DRAFTS = 'flows.drafts';
const MAX_DRAFTS = 30;

let customStore = null;

function dbStore() {
  const { db, audit } = require('../core/db');
  db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return {
    get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r && r.v ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: (k, v) => { db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)); },
    audit: (actor, action, detail) => { try { audit(actor, action, detail, true); } catch (e) {} },
  };
}
const S = () => customStore || dbStore();
function useStore(st) { customStore = st; }

function listDrafts() {
  const arr = S().get(KEY_DRAFTS);
  return Array.isArray(arr) ? arr : [];
}

function saveDrafts(arr) {
  S().put(KEY_DRAFTS, arr.slice(-MAX_DRAFTS));
}

function removeDraft(id) {
  const cur = listDrafts();
  const next = cur.filter(d => d.id !== String(id || ''));
  if (next.length === cur.length) throw new Error('DRAFT_NOT_FOUND');
  saveDrafts(next);
  return { ok: true, id };
}

// Gonderme/yayin/dis yazma iceren her adimin onune onay duragi yoksa otomatik ekler
function ensureApprovalGates(def, byName) {
  if (!def || !Array.isArray(def.steps)) return def;
  const out = [];
  let hasGateBefore = false;
  let gateSeq = 1;
  for (const s of def.steps) {
    if (s && s.approve !== undefined) {
      hasGateBefore = true;
      out.push(s);
      continue;
    }
    if (s && s.tool) {
      const t = byName && byName[s.tool];
      const risk = t ? (typeof t.risk === 'function' ? 'dynamic' : t.risk) : null;
      if ((risk === 'external' || risk === 'write') && !hasGateBefore) {
        out.push({ id: `auto_gate_${gateSeq++}`, approve: `Onay durağı: "${s.tool}" adımını çalıştırmadan önce inceleyin.` });
        hasGateBefore = true;
      }
    }
    out.push(s);
  }
  return { ...def, steps: out };
}

async function draftFromPrompt(a = {}, { llm = null, byName = null, now = new Date() } = {}) {
  const desc = String((a && (a.description || a.prompt || a.text)) || '').trim();
  if (desc.length < 5) return { ok: false, error: 'FLOW_DRAFT_DESCRIPTION_REQUIRED', note: 'En az 5 karakterlik bir iş tarifi gerekli.' };
  if (!llm || typeof llm.chat !== 'function') return { ok: false, error: 'LLM_UNAVAILABLE', note: 'Dil modeli hazır değil.' };

  const toolsMap = byName || require('../core/tools').byName;
  const allowedTools = Object.keys(toolsMap).filter(n => {
    const t = toolsMap[n];
    return t && !t.internalOnly && (t.risk === 'read' || t.risk === 'internal' || t.risk === 'external');
  }).slice(0, 60);

  const sys = [
    'You generate Mergen OS fixed workflow JSON definitions matching flows.validate.',
    'Output ONE valid JSON object ONLY, no markdown fences.',
    'Schema: {"name":"lowercase-dashes-3-40","title":"...","description":"...","trigger":{"type":"manual"},"steps":[{"id":"s1","tool":"...","args":{}},{"id":"s2","ai":"..."},{"id":"g1","approve":"..."}]}.',
    'Use ONLY tools from the allowed list. Put an approve step before any external/sending tool. Max 10 steps, max 3 ai steps.',
  ].join(' ');

  const resp = await llm.chat({
    system: sys,
    messages: [{ role: 'user', content: `User request: ${desc}\nOptional name: ${a.name || ''}\nAllowed tools: ${allowedTools.join(', ')}` }],
  });

  const rawText = String((resp && resp.text) || '').trim();
  let parsed = null;
  try {
    const m = rawText.match(/\{[\s\S]*\}/);
    if (m) parsed = JSON.parse(m[0]);
  } catch (e) {}
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'FLOW_DRAFT_INVALID_JSON', note: 'Model geçerli bir workflow JSON tanımı üretemedi; hiçbir şey kaydedilmedi.' };
  }

  const gated = ensureApprovalGates(parsed, toolsMap);
  let validated;
  try {
    validated = Flows.validate(gated, { byName: toolsMap });
  } catch (e) {
    return {
      ok: false,
      error: e.code || 'FLOW_VALIDATE_FAILED',
      detail: e.message,
      note: 'Üretilen workflow taslağı doğrulamadan geçemedi; kaydedilmedi ve etkinleştirilmedi.',
    };
  }

  const draft = {
    id: 'fd-' + crypto.randomBytes(4).toString('hex'),
    name: validated.name,
    title: validated.title,
    description: validated.description,
    hash: validated.hash,
    scheduleHint: a.schedule ? String(a.schedule).slice(0, 80) : null,
    def: gated,
    enabled: false,
    createdAt: (now instanceof Date ? now : new Date(now)).toISOString(),
  };

  const all = listDrafts();
  all.push(draft);
  saveDrafts(all);
  S().audit('mergen', 'flow:draft', `${draft.name} (${draft.id})`);

  return {
    ok: true,
    draft,
    note: 'Workflow taslağı kaydedildi (ETKİNLEŞTİRİLMEDİ). Etkinleştirmek için yerel HUD (/store) üzerinden önizleyip onaylayın.',
  };
}

const TOOLS = [
  {
    name: 'flow_draft',
    risk: 'internal',
    description: 'Kullanicinin sohbette tarif ettigi tekrarlayan isten sabit adimli workflow TASLAGI uretir ve flows.validate ile dogrular. Taslagi yalniz yerel taslak listesine kaydeder; ASLA kendiliginden etkinlestirmez (etkinlestirme yalniz yerel HUD ve onayla).',
    parameters: {
      type: 'object',
      required: ['description'],
      properties: {
        description: { type: 'string', description: 'Workflow tarifi' },
        name: { type: 'string', description: 'Opsiyonel kisa ad (kucuk harf ve tire)' },
        schedule: { type: 'string', description: 'Opsiyonel zamanlama notu' },
      },
    },
    run: (a, c) => draftFromPrompt(a || {}, { llm: c && c.services && c.services.llm }),
  },
];

module.exports = {
  VERSION,
  KEY_DRAFTS,
  useStore,
  listDrafts,
  removeDraft,
  ensureApprovalGates,
  draftFromPrompt,
  TOOLS,
};
