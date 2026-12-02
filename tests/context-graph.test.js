// Tests for Context Graph & Active Context Engine (context-graph.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const CG = require('../services/core/context-graph');

test('context-graph: node ekleme, okuma, guncelleme ve silme', () => {
  const db = new DatabaseSync(':memory:');
  CG.initSchema(db);

  // Ekleme
  const n1 = CG.addNode('proj:mergen', 'project', 'Mergen OS', { version: '3.0' }, db);
  assert.equal(n1.id, 'proj:mergen');
  assert.equal(n1.kind, 'project');
  assert.equal(n1.label, 'Mergen OS');
  assert.deepEqual(n1.meta, { version: '3.0' });

  // Okuma
  const readNode = CG.getNode('proj:mergen', db);
  assert.ok(readNode);
  assert.equal(readNode.label, 'Mergen OS');
  assert.deepEqual(readNode.meta, { version: '3.0' });

  // Guncelleme
  CG.addNode('proj:mergen', 'project', 'Mergen OS Evolution', { version: '3.1' }, db);
  const updated = CG.getNode('proj:mergen', db);
  assert.equal(updated.label, 'Mergen OS Evolution');
  assert.equal(updated.meta.version, '3.1');

  // Silme
  const deleted = CG.removeNode('proj:mergen', db);
  assert.equal(deleted, true);
  assert.equal(CG.getNode('proj:mergen', db), null);
});

test('context-graph: kenar (edge) baglama, agirlik artirma, komsuluk (neighbors) ve unlink', () => {
  const db = new DatabaseSync(':memory:');
  CG.initSchema(db);

  CG.addNode('proj:villa', 'project', 'Villa Revize Projesi', {}, db);
  CG.addNode('person:ahmet', 'person', 'Mimar Ahmet', {}, db);
  CG.addNode('file:plan.dwg', 'file', 'Zemin_Kat.dwg', {}, db);

  // Baglama
  CG.link('proj:villa', 'person:ahmet', 'works_on', { role: 'lead' }, 1.0, db);
  CG.link('proj:villa', 'file:plan.dwg', 'contains', {}, 1.0, db);

  // Agirlik artirma (ayni kenari tekrar baglama)
  CG.link('proj:villa', 'file:plan.dwg', 'contains', {}, 2.0, db);

  // Komsuluk outgoing
  const outNbs = CG.neighbors('proj:villa', { direction: 'outgoing' }, db);
  assert.equal(outNbs.length, 2);
  const fileEdge = outNbs.find(n => n.node.id === 'file:plan.dwg');
  assert.ok(fileEdge);
  assert.equal(fileEdge.weight, 3.0); // 1.0 + 2.0
  assert.equal(fileEdge.relation, 'contains');

  // Komsuluk incoming
  const inNbs = CG.neighbors('person:ahmet', { direction: 'incoming' }, db);
  assert.equal(inNbs.length, 1);
  assert.equal(inNbs[0].node.id, 'proj:villa');
  assert.equal(inNbs[0].direction, 'incoming');

  // Unlink
  const unlinked = CG.unlink('proj:villa', 'person:ahmet', 'works_on', db);
  assert.equal(unlinked, true);
  const afterUnlink = CG.neighbors('proj:villa', { direction: 'outgoing' }, db);
  assert.equal(afterUnlink.length, 1);
  assert.equal(afterUnlink[0].node.id, 'file:plan.dwg');
});

test('context-graph: activeContext ozeti ve aktivite entegrasyonu', () => {
  const db = new DatabaseSync(':memory:');
  CG.initSchema(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS activity (
      id INTEGER PRIMARY KEY,
      app TEXT,
      title TEXT,
      ts TEXT DEFAULT (datetime('now','localtime'))
    );
  `);

  // Bos durumda varsayilan donus
  const ctxEmpty = CG.activeContext({}, db);
  assert.equal(ctxEmpty.activeApp, null);
  assert.match(ctxEmpty.summary, /boşta/i);

  // Aktivite ekleme
  db.prepare("INSERT INTO activity (app, title) VALUES (?, ?)").run('AutoCAD', 'AutoCAD 2026 - Proje_Villa_Rev3.dwg');

  // Takvim tablosu ve etkinlik ekleme
  db.exec(`
    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY,
      title TEXT,
      start_time TEXT,
      end_time TEXT,
      source TEXT,
      ts TEXT DEFAULT (datetime('now','localtime'))
    );
  `);
  const today = new Date().toISOString().slice(0, 10);
  db.prepare("INSERT INTO calendar_events (title, start_time) VALUES (?, ?)").run('Mimar Sunumu', `${today} 15:30:00`);

  // Context graph'a dugumler ekleyelim
  CG.addNode('proj:Proje_Villa_Rev3', 'project', 'Proje Villa Rev3', {}, db);
  CG.addNode('file:Proje_Villa_Rev3.dwg', 'file', 'Proje_Villa_Rev3.dwg', {}, db);
  CG.link('proj:Proje_Villa_Rev3', 'file:Proje_Villa_Rev3.dwg', 'contains', 2.5, db);

  const ctxLive = CG.activeContext({}, db);
  assert.equal(ctxLive.activeApp, 'AutoCAD');
  assert.equal(ctxLive.activeFile, 'Proje_Villa_Rev3.dwg');
  assert.ok(ctxLive.calendarEvent);
  assert.equal(ctxLive.calendarEvent.title, 'Mimar Sunumu');
  assert.match(ctxLive.summary, /Proje_Villa_Rev3.*Proje_Villa_Rev3\.dwg/);
  assert.match(ctxLive.summary, /Mimar Sunumu/);
});
