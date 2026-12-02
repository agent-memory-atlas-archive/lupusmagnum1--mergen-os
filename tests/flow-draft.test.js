// J3: Sohbetten workflow taslagi (flow_draft) testleri (sahte LLM)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const FlowDraft = require('../services/operator/flow-draft');
const Flows = require('../services/operator/flows');

test('J3: sahte LLM ile gecerli taslak kaydedilir ama kendiliginden etkinlesmez', async () => {
  const validDef = {
    name: 'weekly-biz-check',
    title: 'Haftalık İş Kontrolü',
    description: 'Pazartesi sabahı brifingi okur ve özetler.',
    trigger: { type: 'manual' },
    steps: [
      { id: 's1', tool: 'biz_brief', args: {} },
      { id: 's2', ai: 'Summarize the briefing concisely: {{s1}}' },
    ],
  };
  const llm = { chat: async () => ({ text: JSON.stringify(validDef) }) };

  const res = await FlowDraft.draftFromPrompt({ description: 'Her pazartesi brifingi oku ve özetle' }, { llm });
  assert.equal(res.ok, true);
  assert.equal(res.draft.name, 'weekly-biz-check');
  assert.equal(res.draft.enabled, false);
  assert.ok(FlowDraft.listDrafts().some(d => d.id === res.draft.id));
  // Etkin workflow listesinde OLMAMALI
  assert.ok(!Flows.list().some(f => f.name === 'weekly-biz-check'), 'taslak kendiliginden etkinlesmemeli');
});

test('J3: dis etkili adim oncesi onay duragi otomatik eklenir; gecersiz tanim reddedilir', async () => {
  const extDef = {
    name: 'send-with-gate',
    title: 'Onaylı Gönderim',
    description: 'Taslak hazırlar ve gönderir.',
    trigger: { type: 'manual' },
    steps: [
      { id: 's1', tool: 'biz_brief', args: {} },
      { id: 's2', tool: 'mail_send_draft', args: { draftId: '1' } },
    ],
  };
  const fakeByName = {
    biz_brief: { name: 'biz_brief', risk: 'read' },
    mail_send_draft: { name: 'mail_send_draft', risk: 'external' },
  };
  const gated = FlowDraft.ensureApprovalGates(extDef, fakeByName);
  const gateIdx = gated.steps.findIndex(s => s.approve !== undefined);
  const sendIdx = gated.steps.findIndex(s => s.tool === 'mail_send_draft');
  assert.ok(gateIdx >= 0 && gateIdx < sendIdx, 'dis adimdan once onay duragi eklenmeli');

  // Gecersiz tanim (bilinmeyen arac) reddedilir ve kaydedilmez
  const beforeCount = FlowDraft.listDrafts().length;
  const badLlm = { chat: async () => ({ text: JSON.stringify({ name: 'bad-flow', steps: [{ id: 's1', tool: 'nonexistent_tool_xyz', args: {} }] }) }) };
  const badRes = await FlowDraft.draftFromPrompt({ description: 'Bilinmeyen araçla çalış' }, { llm: badLlm });
  assert.equal(badRes.ok, false);
  assert.equal(FlowDraft.listDrafts().length, beforeCount);
});
