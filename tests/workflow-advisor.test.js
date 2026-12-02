// Workflow danismani (advisor/0): tekrar eden Turkce istek -> hazir sablon, gelir hedefi gerideyken gelire hizmet eden sablonlar,
// kurulu olanlar onerilmez, oneri karti, magaza ucu. LLM yok, ag yok, hicbir sey kurulmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../services/operator/workflow-advisor');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const items = A.catalogItems(path.join(__dirname, '..'));

test('esleme: Turkce tekrarlar dogru sablona; kurulu olan onerilmez; hedef gerideyken gelir sablonlari; veri yoksa bos', () => {
  assert.ok(items.length >= 39 && Object.keys(A.KEYS).every(k => items.some(i => i.name === k)), 'her anahtar listesinin sablonu var');
  assert.equal(A.fold('Toplantıdan SONRA e-posta'), 'toplantidan sonra e posta');
  const repeats = [{ request: 'Bana her sabah e-postalarımı özetler misin', times: 4 }, { request: 'Rakiplerim bu hafta ne yaptı bak', times: 3 }];
  const p = A.advise({ repeats, items }); const names = p.map(x => x.name);
  assert.ok(names.includes('inbox-triage') && names.includes('morning-inbox-brief') && names.includes('competitor-watch'), names.join(','));
  assert.match(p.find(x => x.name === 'inbox-triage').why[0], /4 kez benzer bir istek/); assert.ok(p.length <= A.LIMITS.max);
  assert.ok(!A.advise({ repeats, items, installed: new Set(['inbox-triage']) }).some(x => x.name === 'inbox-triage'), 'kurulu olan cikmaz');
  const g = A.advise({ goal: { goalSet: true, behind: true, pct: 20, expectedPct: 77 }, items });
  assert.ok(g.length && g.every(x => A.REVENUE.includes(x.name))); assert.match(g[0].why[0], /%20 gerçekleşti/);
  assert.deepEqual(A.advise({ goal: { goalSet: true, behind: false }, items }), []); assert.deepEqual(A.advise({ items }), []);
  const both = A.advise({ repeats: [{ request: 'yeni sponsor bul bana lütfen', times: 3 }], goal: { goalSet: true, behind: true, pct: 10, expectedPct: 80 }, items });
  assert.equal(both[0].name, 'lead-finder', 'tekrar + hedef en ustte'); assert.equal(both[0].why.length, 2);
  const r = A.report(); assert.deepEqual([r.readOnly, r.usesLLM, Array.isArray(r.proposals)], [true, false, true]);
});

test('oneri karti ve magaza: kart yalniz magazaya baglanti; uc salt-okunur ve yerel; modul hicbir sey kurmaz', () => {
  const S = require('../services/operator/suggestions'); assert.ok(S.KINDS.includes('workflow_suggest'));
  const cards = S.rules({ advice: [{ name: 'inbox-triage', title: 'Inbox triage', why: ['Son iki haftada 4 kez benzer bir istek'] }] }, new Date());
  const c = cards.find(x => x.kind === 'workflow_suggest'); assert.ok(c); assert.deepEqual([c.action.type, c.action.href], ['open', '/store']); assert.match(c.title, /Inbox triage/);
  assert.match(src('services/hud/routes-skills.js'), /'\/api\/store\/advice'[^\n]*\{ local: true \}/); assert.match(src('apps/hud/store.html'), /Size önerilenler/);
  const mod = src('services/operator/workflow-advisor.js'); for (const bad of ['requestEnable', 'schedule(', 'importSkillMd', 'fetch(', 'llm', 'writeFile', '.put(']) assert.ok(!mod.includes(bad), bad);
});
