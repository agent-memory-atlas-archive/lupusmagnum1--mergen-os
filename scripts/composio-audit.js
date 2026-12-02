#!/usr/bin/env node
// Mergen OS - Composio & Workspace katalog denetim betigi (teknik borc #2 ve #5).
// COMPOSIO_ALLOWLIST ve WORKSPACE_MAP icindeki tum arac adlarini tek kaynak siniflandirmasi,
// 60 karakter slug siniri, connector-governance uyumu ve uzman (Iris/Relay) rotasi acisindan denetler.
// Test modunda veya --live verilmediginde ag cagrisi YAPMAZ.
'use strict';
const I = require('../services/integrations');
const TN = require('../services/core/tool-names');
const CG = require('../services/connector-governance');
const Crew = require('../services/crew');

function specialistCovers(spec, toolName) {
  const dyn = [].concat(spec.dynamic || []);
  const exc = [].concat(spec.exclude || []);
  return dyn.some(p => toolName.startsWith(p)) && !exc.some(p => toolName.startsWith(p));
}

function auditCatalog() {
  const problems = [];
  const seen = new Set();
  const byService = {};
  let totalComposio = 0;

  for (const [svc, list] of Object.entries(I.COMPOSIO_ALLOWLIST)) {
    const def = I.SERVICES[svc];
    if (!def || def.provider !== 'composio') { problems.push({ service: svc, issue: 'UNKNOWN_SERVICE' }); continue; }
    byService[svc] = { toolkit: def.toolkit, count: list.length, read: 0, approval: 0 };
    for (const slug of list) {
      totalComposio++;
      if (seen.has(slug)) problems.push({ service: svc, slug, issue: 'DUPLICATE_SLUG' });
      seen.add(slug);
      if (!slug.startsWith(def.toolkit + '_')) problems.push({ service: svc, slug, issue: 'TOOLKIT_PREFIX_MISMATCH' });
      const c = I.classifyComposio(slug);
      if (!c || c.service !== svc) { problems.push({ service: svc, slug, issue: 'UNCLASSIFIED_SLUG' }); continue; }
      byService[svc][c.cls] = (byService[svc][c.cls] || 0) + 1;
      const dynName = TN.connectorName(TN.COMPOSIO, slug);
      const parsed = TN.parse(dynName);
      if (!parsed || parsed.tool !== slug) problems.push({ service: svc, slug, dynName, issue: 'SLUG_TRUNCATED_OR_ASYMMETRIC' });
      const gov = CG.classify(dynName);
      if (c.cls === 'read' && gov !== 'read') problems.push({ service: svc, slug, dynName, issue: `GOVERNANCE_MISMATCH(expected=read,got=${gov})` });
      if (c.cls !== 'read' && gov === 'read') problems.push({ service: svc, slug, dynName, issue: 'GOVERNANCE_READ_LEAK' });
      const targetSpec = ['gmailcx', 'gcalcx', 'gdrivecx'].includes(svc) ? Crew.SPECIALISTS.mail : Crew.SPECIALISTS.relay;   // Google (Composio) -> Iris
      if (!specialistCovers(targetSpec, dynName)) problems.push({ service: svc, slug, dynName, issue: 'NO_SPECIALIST_ROUTE' });
    }
  }

  for (const [tool, [svc, cls]] of Object.entries(I.WORKSPACE_MAP)) {
    const dynName = TN.workspaceName(tool);
    const gov = CG.classify(dynName);
    if (cls === 'read' && gov !== 'read') problems.push({ service: svc, slug: tool, dynName, issue: `WORKSPACE_GOV_MISMATCH(expected=read,got=${gov})` });
    if (cls !== 'read' && gov === 'read') problems.push({ service: svc, slug: tool, dynName, issue: 'WORKSPACE_GOV_READ_LEAK' });
  }

  if (totalComposio > I.COMPOSIO_MAX_TOOLS) {
    problems.push({ service: '*', issue: `MAX_TOOLS_EXCEEDED(${totalComposio}>${I.COMPOSIO_MAX_TOOLS})` });
  }

  return {
    ok: problems.length === 0,
    totalComposio,
    maxTools: I.COMPOSIO_MAX_TOOLS,
    workspaceTools: Object.keys(I.WORKSPACE_MAP).length,
    services: byService,
    problems,
  };
}

if (require.main === module) {
  const r = auditCatalog();
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

module.exports = { auditCatalog };
