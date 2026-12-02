// Centik formlari icin yerel kisa yol (kullanici paketi 2026-10-16, madde 1): dil modeli yok; yalniz uc gunluk arac;
// kill switch ve test modu kapisi; zaman sunucuda. Sahte arac listesi; DB ve ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../services/hud/routes-companion');

const fake = () => { const calls = []; const mk = n => ({ name: n, run: a => (calls.push([n, a]), { id: 5, at: a.at || null }) }); return { calls, tools: { TOOLS: ['note_add', 'reminder_set', 'todo_add'].map(mk) } }; };
const ok = { killed: () => false }, free = { blocked: () => false };

test('uc tur dogrudan araca gider; zaman sunucuda', () => {
  const f = fake(); const now = new Date(2026, 9, 16, 15, 0);
  assert.equal(C.quick({ kind: 'note', text: 'süt al' }, { tools: f.tools, guard: ok, safety: free, now, lang: 'tr' }).json.message, 'Kaydedildi.');
  C.quick({ kind: 'todo', text: 'faturayı öde' }, { tools: f.tools, guard: ok, safety: free, now });
  C.quick({ kind: 'remind', text: 'ara', when: 'w_tom' }, { tools: f.tools, guard: ok, safety: free, now });
  C.quick({ kind: 'remind', text: 'ara', when: 'w_eve' }, { tools: f.tools, guard: ok, safety: free, now });
  C.quick({ kind: 'remind', text: 'ara', when: 'bilinmez' }, { tools: f.tools, guard: ok, safety: free, now });
  assert.deepEqual(f.calls, [['note_add', { text: 'süt al' }], ['todo_add', { text: 'faturayı öde' }], ['reminder_set', { text: 'ara', at: '2026-10-17 09:00' }], ['reminder_set', { text: 'ara', at: '20:00' }], ['reminder_set', { text: 'ara', inMinutes: 60 }]]);
});

test('reddedilenler: bilinmeyen tur, bos metin, kill switch, test modu; arac calismaz', () => {
  const f = fake();
  assert.equal(C.quick({ kind: 'mail', text: 'x y' }, { tools: f.tools, guard: ok, safety: free }).status, 400);
  assert.equal(C.quick({ kind: 'note', text: ' ' }, { tools: f.tools, guard: ok, safety: free }).status, 400);
  assert.equal(C.quick({ kind: 'note', text: 'not' }, { tools: f.tools, guard: { killed: () => true }, safety: free }).status, 423);
  assert.equal(C.quick({ kind: 'note', text: 'not' }, { tools: f.tools, guard: ok, safety: { blocked: () => true } }).status, 403);
  assert.equal(f.calls.length, 0);
  assert.equal(C.quick({ kind: 'note', text: 'x'.repeat(5000) }, { tools: f.tools, guard: ok, safety: free }).status, 200); assert.equal(f.calls[0][1].text.length, 1000);
});

test('todo_toggle ve gozatma (glance) checkbox listesi: isaretlenen madde sure icinde gorunur, X sure sonra silinir', async () => {
  const toggled = [];
  const tools = {
    TOOLS: [],
    todoToggle: (ref) => { toggled.push(ref); return { id: Number(ref) || 1, text: 'ekmek al', done: true, purgeInSec: 300 }; },
  };
  const r = C.quick({ kind: 'todo_toggle', id: 1, text: '1' }, { tools, guard: ok, safety: free, lang: 'tr' });
  assert.equal(r.status, 200);
  assert.equal(r.json.done, true);
  assert.equal(r.json.purgeInSec, 300);
  assert.deepEqual(toggled, [1]);

  const now = new Date(2026, 9, 20, 12, 0, 0);
  const g = await C.glance({
    media: async () => null,
    schedules: () => null,
    now,
    daily: () => ({
      TODO_PURGE_MS: 300000,
      reminderList: () => [],
      todoList: () => ({
        open: [{ id: 1, text: 'Süt al' }],
        done: [
          { id: 2, text: 'Ekmek al', doneAt: new Date(now.getTime() - 120000).toISOString() },
          { id: 3, text: 'Eski tamamlanan', doneAt: new Date(now.getTime() - 400000).toISOString() },
        ],
      }),
    }),
  });
  assert.equal(g.json.todoItems.length, 2, 'acik + suresi dolmamis tamamlanan');
  assert.deepEqual(g.json.todoItems.map(x => [x.id, x.done]), [[1, false], [2, true]]);
  assert.equal(g.json.todoItems[1].purgeInSec, 180);
});
