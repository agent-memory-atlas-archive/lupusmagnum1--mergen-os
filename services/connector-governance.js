// Mergen OS - Baglayici arac siniflandirmasi (connector-governance/1). SAF: ag, DB, surec yok.
// Google Workspace (gw_*) ve Composio (cx_*) araclarini integrations.js tek kaynak tablosuyla siniflandirir;
// eslemede olmayan dinamik araclarda ihtiyatli fiil kurallarina duser. Belirsiz her sey YAZMA sayilir (fail-closed).
'use strict';
const TN = require('./core/tool-names');
const I = require('./integrations');
const GOVERNANCE_VERSION = 'connector-governance/1';
const CLASSES = Object.freeze(['read', 'write', 'communication', 'destructive', 'financial', 'credential']);
const READ_WORDS = [...I.READ_VERBS].map(v => v.toLowerCase()).concat(['view', 'show', 'check', 'export_read']);
const WRITE_WORDS = [...I.APPROVAL_VERBS].map(v => v.toLowerCase()).concat(['write', 'modify', 'copy']);
const RX = Object.freeze({
  credential: /(token|secret|credential|password|api[_-]?key|oauth|permission|share|acl|collaborator|invite|member|role|webhook|deploy[_-]?key)/i,
  financial: /(payment|invoice|charge|refund|payout|checkout|billing|subscription|order|transfer|purchase)/i,
  destructive: /(delete|remove|trash|purge|archive|destroy|revoke|close|cancel|unpublish|empty|wipe|merge|force)/i,
  communication: /(send|reply|post|publish|comment|message|draft_send|notify|email|mail|chat|dm|tweet|announce)/i,
  read: new RegExp('^(?:[a-z0-9]+_)*(' + READ_WORDS.join('|') + ')(?:_|$)', 'i'),
  writeVerb: new RegExp('(' + WRITE_WORDS.join('|') + ')', 'i'),
});
// Sira onemlidir: once integrations.js tek kaynak eslemesi, sonra en riskli sinif.
function classify(name) {
  const n = String(name || ''); if (!TN.isDynamic(n) || !/^[A-Za-z0-9_]{4,120}$/.test(n)) return 'write';
  const p = TN.parse(n); const body = (p ? p.tool : n).toLowerCase();
  const mapped = !p ? null : p.provider === 'workspace' ? I.classifyWorkspace(p.tool) : p.provider === 'composio' ? I.classifyComposio(p.tool) : null;
  if (mapped) {
    if (mapped.cls === 'read') return 'read';
    return RX.communication.test(body) ? 'communication' : 'write';
  }
  if (RX.read.test(body) && !RX.destructive.test(body) && !RX.financial.test(body) && !RX.writeVerb.test(body)) return 'read';
  if (RX.financial.test(body)) return 'financial';
  if (RX.destructive.test(body)) return 'destructive';
  if (RX.credential.test(body)) return 'credential';
  if (RX.communication.test(body)) return 'communication';
  return 'write';
}
const POLICY = Object.freeze({ read: 'allowed_within_budget', write: 'exact_approval_single_use', communication: 'blocked_in_test_mode', destructive: 'blocked', financial: 'blocked', credential: 'blocked' });
// Durum gorunumu: yalniz sayilar ve arac ADLARI (sema veya deger yok).
function summarize(names) {
  const out = Object.fromEntries(CLASSES.map(c => [c, 0])); const list = [...new Set((names || []).filter(n => TN.isDynamic(n)))];
  for (const n of list) out[classify(n)]++;
  return { governanceVersion: GOVERNANCE_VERSION, total: list.length, classes: out, policy: POLICY, writeRule: 'exact target + exact content + single-use approval + daily limit + kill switch off + audit', realWritesInThisTask: 0 };
}
module.exports = { GOVERNANCE_VERSION, CLASSES, POLICY, classify, summarize };
