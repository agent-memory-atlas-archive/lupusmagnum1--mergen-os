'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..');

test('unified-memory: FTS5 + sqlite-vec hybrid RRF search and secret filtering', () => {
  const UM = require('../services/core/unified-memory');
  const memDb = new DatabaseSync(':memory:', { allowExtension: true });
  let vecOk = false;
  try {
    const sqliteVec = require('sqlite-vec');
    memDb.enableLoadExtension(true);
    memDb.loadExtension(sqliteVec.getLoadablePath());
    memDb.enableLoadExtension(false);
    vecOk = true;
  } catch (_) {}

  const schema = UM.ensureSchema(memDb, vecOk);
  assert.equal(schema.ftsReady, true, 'FTS5 should initialize');
  assert.equal(schema.vecReady, vecOk, 'sqlite-vec virtual table should match vecOk');

  // Insert diverse source types
  const r1 = UM.upsert({
    sourceType: 'meeting',
    sourceKey: 'meeting:demo-1',
    title: 'Hospital Export Review',
    content: 'Discussed EN 54 certification requirements for Baghdad hospital tenders and delivery lead time.',
    tags: 'meeting,hospital,export',
    companyId: 1,
  }, { db: memDb, vecLoaded: vecOk });
  assert.equal(r1.ok, true);

  const r2 = UM.upsert({
    sourceType: 'biz_account',
    sourceKey: 'biz_account:99',
    title: 'Demo Engineering (IQ)',
    content: 'Account: Demo Engineering | Country: IQ | Notes: 16 hospital projects requiring fire-free catalog.',
    tags: 'account,IQ',
    companyId: 1,
  }, { db: memDb, vecLoaded: vecOk });
  assert.equal(r2.ok, true);

  // Secret entry must never be indexed
  const rSecret = UM.upsert({
    sourceType: 'memory',
    sourceKey: 'mem:secret',
    title: 'Secret',
    content: 'Super secret password 12345',
    sensitivity: 'secret',
  }, { db: memDb, vecLoaded: vecOk });
  assert.equal(rSecret.skipped, true);

  const hits = UM.search('hospital Baghdad certification', { db: memDb, vecLoaded: vecOk, skipAutoSync: true, limit: 5 });
  assert.ok(hits.length >= 1, 'Should return at least 1 hybrid hit');
  assert.equal(hits[0].sourceKey, 'meeting:demo-1');
  assert.ok(hits[0].matchedBy.includes('fts5'), 'Top hit should match via FTS5');
  if (vecOk) assert.ok(hits[0].matchedBy.includes('vec'), 'Top hit should also match via sqlite-vec');

  const promptBlock = UM.formatForPrompt(hits, 400);
  assert.ok(promptBlock.includes('[Toplantı]'), 'Formatted prompt should label source type');

  const st = UM.status({ db: memDb, vecLoaded: vecOk });
  assert.equal(st.total, 2);
  assert.equal(st.byType.meeting, 1);
  assert.equal(st.byType.biz_account, 1);
  memDb.close();
});

test('hud-i18n: lazy-loaded JSON packs reduce bundle >95% and preserve API', async () => {
  const jsPath = path.join(ROOT, 'apps', 'hud', 'assets', 'hud-i18n.js');
  const sz = fs.statSync(jsPath).size;
  assert.ok(sz < 30 * 1024, `Expected hud-i18n.js < 30 KB, got ${sz} bytes`);

  const i18nDir = path.join(ROOT, 'apps', 'hud', 'assets', 'i18n');
  const I = require('../apps/hud/assets/hud-i18n');
  for (const lang of I.LANGS) {
    const f = path.join(i18nDir, `${lang}.json`);
    assert.ok(fs.existsSync(f), `Missing i18n pack: ${lang}.json`);
    const parsed = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(parsed.lang, lang);
  }

  assert.equal(I.t('Daily Briefing', 'tr'), 'Günlük Brifing');
  assert.equal(I.t('Daily Briefing', 'ar'), 'الموجز اليومي');
  assert.equal(I.t('Daily Briefing', 'en'), 'Daily Briefing');
  assert.equal(await I.loadLang('de'), 'de');
  assert.equal(I.t('Daily Briefing', 'de'), 'Tagesbriefing');
  assert.ok(Array.isArray(I.ROWS) && I.ROWS.length > 500);
  assert.ok(Array.isArray(I.TEMPLATES) && I.TEMPLATES.length > 5);
});

test('CI workflow and README showcase files exist with required sections', () => {
  const ci = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.ok(ci.includes('node --test'));
  assert.ok(ci.includes('PRIVACY / SECRET LEAK DETECTED'));
  assert.ok(ci.includes('Validate i18n JSON packs'));

  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(readme.includes('```mermaid'));
  assert.ok(readme.includes('3-Minute Quick Start'));
  assert.ok(readme.includes('FTS5 + sqlite-vec'));
  assert.ok(readme.includes('docs/media/nixy-live-meeting.gif'));

  const readmeTr = fs.readFileSync(path.join(ROOT, 'README.tr.md'), 'utf8');
  assert.ok(readmeTr.includes('```mermaid'));
  assert.ok(readmeTr.includes('3 Dakikada Kurulum'));
  assert.ok(readmeTr.includes('FTS5 + sqlite-vec'));
});
