// Mergen OS - Konsey: seytanin avukati, eylem plani ve otomatik gorev devri (crew-council.test.js). Dil modeli sahtedir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Crew = require('../services/crew');

function crewWith(planJson, seen) {
  return new Crew({
    eventBus: { emit() {} },
    llm: {
      chat: async ({ system, messages }) => {
        const u = String(messages[messages.length - 1].content || '');
        if (/turn a council decision/.test(system)) return { text: planJson, toolCalls: [] };
        if (/KONSEY KARARI SONRASI/.test(u)) { seen.push({ system: system.slice(0, 40), task: u }); return { text: 'Taslak hazırlandı.', toolCalls: [] }; }
        if (/ŞEYTANIN AVUKATI/.test(u)) return { text: 'DURUŞ: KARŞI\nBULGULAR: Pazar doygun.\nRİSK: Bütçe aşımı.', toolCalls: [] };
        return { text: 'DURUŞ: DESTEK\nBULGULAR: Talep var.\nRİSK: Zaman.', toolCalls: [] };
      },
    },
    services: {},
  });
}

test('seytanin avukati bilerek karsi gorus yazar ama karari tek basina dusurmez (sartli sayilir)', async () => {
  const c = crewWith('[]', []);
  const card = await c.deliberate('Yeni ürün çıkaralım mı?', ['research', 'revenue', 'verifier'], 'hud', { structured: true });
  assert.equal(card.advocate, 'verifier');
  assert.ok(card.members.find(m => m.role === 'verifier').advocate);
  assert.match(card.consensus, /2 Destek · 1 Şartlı · 0 Karşı/);
  assert.deepEqual(card.actions, []);
});

test('karar sonrasi isler ilgili uzmana otomatik devredilir; bilgisayar/sistem uzmanina devir yapilmaz', async () => {
  const seen = [];
  const plan = JSON.stringify([{ role: 'research', task: 'Rakip fiyatlarını listele' }, { role: 'operator', task: 'Masaüstünde klasör aç' }, { role: 'yok', task: 'x' }]);
  const c = crewWith(plan, seen);
  const card = await c.deliberate('Yeni ürün çıkaralım mı?', ['research', 'revenue', 'review'], 'hud', { structured: true });
  assert.equal(card.actions.length, 2, 'gecersiz rol ayiklandi');
  assert.equal(card.handoffs.find(h => h.role === 'research').status, 'done');
  assert.equal(card.handoffs.find(h => h.role === 'operator').status, 'manual');
  assert.equal(seen.length, 1); assert.match(seen[0].task, /Rakip fiyatlarını listele/);
});

test('execute=false yalniz onerir; cogunluk karsiysa is devredilmez', async () => {
  const seen = [];
  const c = crewWith(JSON.stringify([{ role: 'research', task: 'Araştır' }]), seen);
  const card = await c.deliberate('Konu', ['research', 'revenue'], 'hud', { structured: true, execute: false });
  assert.equal(card.actions.length, 1); assert.equal(card.handoffs.length, 0); assert.equal(seen.length, 0);
  const text = await c.deliberate('Konu', ['research', 'revenue'], 'hud', { execute: false });
  assert.match(text, /Önerilen adımlar/);
});
