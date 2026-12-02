// Mergen OS - Deneyim Bankası (services/core/experience-bank.js) birim testleri.
// Geçici DB ile mutlu yol, bozuk girdi ve MERGEN_TEST_MODE=1 yan etki kapısı doğrulaması.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const EB = require('../services/core/experience-bank');
const { db } = require('../services/core/db');

test('mutlu yol: başlangıç dersleri (seed) yüklenir, yeni ders kaydedilir, pekiştirilir ve recall/promptBlock döner', () => {
  const initial = EB.list();
  assert.ok(initial.length >= 4, 'en az 4 temel ders tohumlanmış olmalı');

  const ok1 = EB.record({
    pattern: 'Test_Ozel_Kalip',
    lesson: 'Özel test dersi açıklaması burada yer alır.',
    domain: 'testing',
    source: 'unit_test',
    confidence: 0.8
  });
  assert.equal(ok1, true);

  const row1 = db.prepare('SELECT * FROM experience_bank WHERE pattern = ?').get('test_ozel_kalip');
  assert.ok(row1);
  assert.equal(row1.hit_count, 0);
  assert.equal(row1.confidence, 0.8);

  // Aynı kalıbı tekrar kaydetmek güveni ve hit_count'ı artırır
  const ok2 = EB.record({
    pattern: 'TEST_OZEL_KALIP',
    lesson: 'Güncellenmiş özel test dersi açıklaması.',
    domain: 'testing'
  });
  assert.equal(ok2, true);
  const row2 = db.prepare('SELECT * FROM experience_bank WHERE pattern = ?').get('test_ozel_kalip');
  assert.equal(row2.hit_count, 1);
  assert.ok(Math.abs(row2.confidence - 0.9) < 1e-6);

  // recall ve promptBlock
  const hits = EB.recall('ozel kalip hakkinda bilgi', { domain: 'testing' });
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].pattern, 'test_ozel_kalip');

  const block = EB.promptBlock('ozel kalip', 'testing');
  assert.match(block, /KAZANILMIŞ DENEYİMLER/);
  assert.match(block, /Güncellenmiş özel test dersi açıklaması/);

  const expFile = path.join(process.env.MERGEN_DATA_DIR, 'EXPERIENCE.md');
  assert.ok(fs.existsSync(expFile), 'EXPERIENCE.md senkronize edilmeli');
});

test('bozuk girdi: eksik pattern/lesson reddedilir; boş veya geçersiz sorguda recall boş dizi döner', () => {
  assert.equal(EB.record({ pattern: '', lesson: 'ders' }), false);
  assert.equal(EB.record({ pattern: 'kalip', lesson: '' }), false);
  assert.equal(EB.record({}), false);

  assert.deepEqual(EB.recall(null), []);
  assert.deepEqual(EB.recall(12345), []);
  assert.deepEqual(EB.recall('a b'), []);
  assert.equal(EB.promptBlock(''), '');
});

test('MERGEN_TEST_MODE=1: yan etki kapısı DB ve EXPERIENCE.md yazımını engeller', () => {
  const tmpTestDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'mergen-eb-testmode-'));
  const expPath = path.join(tmpTestDir, 'EXPERIENCE.md');

  execFileSync(process.execPath, [
    '-e',
    `
    process.env.MERGEN_TEST_MODE = '1';
    process.env.MERGEN_DATA_DIR = ${JSON.stringify(tmpTestDir)};
    const EB = require('./services/core/experience-bank');
    EB.record({ pattern: 'test_mode_pattern', lesson: 'test mode lesson' });
    `
  ], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, MERGEN_TEST_MODE: '1', MERGEN_DATA_DIR: tmpTestDir },
    encoding: 'utf8'
  });

  assert.equal(fs.existsSync(expPath), false, 'test modunda EXPERIENCE.md diske yazılmaz');
});
