// Dinamik arac adlari tek kaynak (borc haritasi 3, 2026-10-18): uretim ve ters cozumleme simetrik; elle onek kalmadi.
require('./helpers/env');
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const TN = require('../services/core/tool-names'); const I = require('../services/integrations');

test('uretim ve ters cozumleme simetrik; Composio adi katalog adina geri doner', () => {
  assert.equal(TN.workspaceName('search_gmail_messages'), 'gw_search_gmail_messages');
  assert.deepEqual(TN.parse('gw_search_gmail_messages'), { provider: 'workspace', tool: 'search_gmail_messages' });
  for (const slug of Object.values(I.COMPOSIO_ALLOWLIST).flat()) {
    const n = TN.connectorName(TN.COMPOSIO, slug); const p = TN.parse(n);
    assert.equal(p.provider, 'composio'); assert.equal(p.tool, slug, n); assert.ok(I.classifyComposio(p.tool), slug);
  }
  assert.equal(TN.composioPrefix('GMAIL'), 'cx_composio_gmail_'); assert.ok(TN.connectorName('composio', 'GMAIL_SEND_EMAIL').startsWith(TN.composioPrefix('GMAIL')));
  assert.deepEqual(TN.parse('cx_linear_list_issues'), { provider: 'connector', connector: 'linear', tool: 'list_issues' });
  assert.equal(TN.parse('web_search'), null); assert.equal(TN.isDynamic('cx_a_b'), true); assert.equal(TN.isDynamic('memory_search'), false);
});

test('servis kodunda elle yazilmis gw_/cx_composio_ oneki kalmadi', () => {
  const files = ['connectors.js', 'composio.js', 'workspace.js', 'integrations.js', 'crew.js', 'connector-governance.js', 'operator/connector-auditor.js', 'core/capabilities.js'];
  for (const f of files) { const src = fs.readFileSync(path.join(__dirname, '..', 'services', f), 'utf8');
    assert.ok(!/startsWith\('(gw_|cx_composio_)'\)|'gw_' \+|`cx_\$\{|\/\^\(gw_\|cx_\)\//.test(src), f); }
});
