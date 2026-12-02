// Risk siniflari tek kaynak (borc haritasi 2, 2026-10-18): onay kumesi ve serbest liste yalniz core/risk.js'te.
require('./helpers/env');
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const Risk = require('../services/core/risk');

test('onay kumesi ve serbest siniflar tutarli; her risk ya serbest ya onayli', () => {
  for (const r of Risk.RISKS) assert.notEqual(Risk.isFree(r), Risk.needsApproval(r), r);
  assert.deepEqual([...Risk.APPROVAL_RISKS].sort(), ['external', 'money', 'write']);
  assert.equal(require('../services/core/capabilities').APPROVAL, Risk.APPROVAL_RISKS);
});

test('servis kodunda elle yazilmis onay kumesi / serbest liste kalmadi; olu Workspace.ALLOW yok', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
  for (const f of walk(path.join(__dirname, '..', 'services'))) { if (f.endsWith(path.join('core', 'risk.js'))) continue; const src = fs.readFileSync(f, 'utf8');
    assert.ok(!/\['write', 'external', 'money'\]|\['read', 'internal'\]\.includes/.test(src), path.relative(process.cwd(), f)); }
  assert.equal(require('../services/workspace').ALLOW, undefined);
});

test('yerel Google araclari: kayit riski integrations.WORKSPACE_MAP sinifindan gelir', () => {
  const I = require('../services/integrations'); const CLS = { read: 'read', draft: 'internal', approval: 'external' };
  for (const n of ['search_gmail_messages', 'draft_gmail_message', 'send_gmail_message', 'modify_gmail_message_labels', 'manage_task', 'create_drive_file']) { const c = I.classifyWorkspace(n); assert.ok(c, n); assert.equal(c.risk, CLS[c.cls], n); }
  assert.equal(I.classifyWorkspace('start_google_auth'), null, 'izin baslatma araci kayda girmez');
});
