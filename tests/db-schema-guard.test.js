// Mergen OS - DB yapi korumasi: eklenti kapisi kapali, sutun ekleme yalniz yedekten sonra (db-schema-guard.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db, ensureColumn } = require('../services/core/db');

test('eklenti yukleme kapisi acilista kapanir: SQL ile kutuphane yuklenemez', () => {
  // Gecerli bir eklenti yolu bile reddedilir (dosya yok hatasi degil, kapi kapali hatasi)
  let p = null; try { p = require('sqlite-vec').getLoadablePath(); } catch (e) {}
  if (!p) return;
  assert.throws(() => db.loadExtension(p), /not allowed|disabled|yetki|enable/i);
});

test('ensureColumn: eksik sutun once VACUUM INTO yedegi alinip eklenir; varsa dokunulmaz', () => {
  db.exec('CREATE TABLE IF NOT EXISTS guard_t (id INTEGER PRIMARY KEY)');
  const dir = path.join(process.env.MERGEN_BACKUP_DIR, 'schema');
  assert.equal(ensureColumn('guard_t', 'note', 'TEXT'), 'added');
  assert.ok(db.prepare('PRAGMA table_info(guard_t)').all().some(c => c.name === 'note'));
  assert.ok(fs.readdirSync(dir).some(f => /before-guard_t-note\.db$/.test(f)), 'yedek dosyasi var');
  assert.equal(ensureColumn('guard_t', 'note', 'TEXT'), 'exists');
  assert.equal(ensureColumn('messages', 'provider', 'TEXT'), 'exists');
  assert.throws(() => ensureColumn('guard_t; DROP', 'x', 'TEXT'));
});
