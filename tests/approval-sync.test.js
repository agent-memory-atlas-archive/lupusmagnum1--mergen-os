// Onay her yerden kapanir (kullanici karari 2026-10-24): telefon push bildirimi onay kimligi etiketiyle gider; onay nereden verilirse
// verilsin ayni etiketle sessiz "kapandi" gider ve service worker bekleyen bildirimi kapatir. Telegram/Slack karti dugmesiz kalir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('telefon: onay bildirimi etiketli; karar verilince ayni etiketle kapatilir', () => {
  const app = src('app.js');
  assert.match(app, /approval:new'[^\n]*\{ tag: 'approval-' \+ a\.id[,}]/);   // 2026-11-01: yanina approvalId/quick (bildirim dugmeleri) eklendi
  assert.match(app, /approval:decided'[^\n]*tag: 'approval-' \+ d\.id, silent: true, close: true/);
  const sw = src('apps/hud/sw.js'); assert.match(sw, /d\.close \? self\.registration\.getNotifications\(\{ tag: d\.tag \}\)/); assert.match(sw, /n\.close\(\)/);
  assert.match(src('services/core/push.js'), /opts\.close \? \{ close: true \}/);
});

test('Telegram: baska yerden karar verilince kart dugmesiz kalir ve sonucu yazar', async () => {
  const T = require('../services/telegram-bridge'); const calls = []; const on = {};
  const b = new T({ eventBus: { on: (e, f) => { on[e] = f; }, emit: () => {} }, agent: {} });
  b.running = true; b.allowed = '1'; b.api = async (m, body) => { calls.push([m, body]); return m === 'sendMessage' ? { ok: true, result: { message_id: 77 } } : { ok: true }; };
  await b.sendCard(5, 'Onay #5', { inline_keyboard: [[{ text: 'x' }]] }); await b.closeCard(5, 'done');
  const e = calls.find(c => c[0] === 'editMessageText'); assert.ok(e); assert.equal(e[1].message_id, 77); assert.match(e[1].text, /onaylandı/); assert.deepEqual(e[1].reply_markup.inline_keyboard, []);
  assert.match(src('services/telegram-bridge.js'), /on\('approval:decided', d => this\.closeCard/); assert.match(src('services/slack-bridge.js'), /approval:decided'[\s\S]{0,400}chat\.update/);
});

test('onay geri alma: 3 dk icindeki onaylanmis is geri alinabilir ve status revoked olur', async () => {
  const { db } = require('../services/core/db');
  const AgentClass = require('../services/core/agent');
  const r = db.prepare("INSERT INTO approvals(tool,args,status,decided_ts) VALUES ('write_file','{}','done',datetime('now','localtime'))").run();
  const id = Number(r.lastInsertRowid);
  const a = new AgentClass({ eventBus: { emit: () => {} }, notify: () => {} });
  const out = await a.revokeApproval(id);
  assert.equal(out.status, 'revoked');
  const row = db.prepare('SELECT status, result FROM approvals WHERE id=?').get(id);
  assert.equal(row.status, 'revoked');
  assert.match(row.result, /iptal/);
});
