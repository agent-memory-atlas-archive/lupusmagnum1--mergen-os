// Tests for Routine Hunter (routine-hunter.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const RH = require('../services/operator/routine-hunter');

test('routine-hunter: n-gram eylem madenciligi ve flow sentezi', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, actor TEXT, action TEXT, detail TEXT, ok INTEGER, ts TEXT DEFAULT (datetime('now','localtime')));
    CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY, app TEXT, title TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
  `);

  // Eylemleri ekleyelim: 'file_find' ardından 'file_read' ardından 'file_edit' 4 kez tekrarlansın
  for (let i = 0; i < 4; i++) {
    db.prepare("INSERT INTO audit (actor, action, detail, ok) VALUES (?, ?, ?, ?)").run('user', 'file_find', 'dosya arandi', 1);
    db.prepare("INSERT INTO audit (actor, action, detail, ok) VALUES (?, ?, ?, ?)").run('user', 'file_read', 'dosya okundu', 1);
    db.prepare("INSERT INTO audit (actor, action, detail, ok) VALUES (?, ?, ?, ?)").run('user', 'file_edit', 'dosya duzenlendi', 1);
    // Araya rastgele bir eylem ve aktivite koyalım
    db.prepare("INSERT INTO audit (actor, action, detail, ok) VALUES (?, ?, ?, ?)").run('user', 'screen_look', 'ekrana bakildi', 1);
    db.prepare("INSERT INTO activity (app, title) VALUES (?, ?)").run('code', 'workspace');
  }

  const candidates = RH.mineRoutines({ minCount: 3, minLength: 2, maxLength: 3 }, db);
  assert.ok(candidates.length > 0);

  const top = candidates[0];
  assert.ok(top.occurrences >= 3);
  assert.ok(top.sequence.length >= 2);
  assert.ok(top.flowDraft);
  assert.equal(top.flowDraft.steps.length, top.sequence.length);
  assert.match(top.flowDraft.name, /Otomatik/);
});
