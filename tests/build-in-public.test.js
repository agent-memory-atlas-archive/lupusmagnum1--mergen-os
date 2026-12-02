// Mergen OS - Build-in-Public (services/operator/build-in-public.js) birim testleri.
// Geçici DB ve sahte execFileSync ile mutlu yol, bozuk girdi ve MERGEN_TEST_MODE=1 yan etki kapısı doğrulaması.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('child_process');
const path = require('path');

// execFileSync'i build-in-public yüklenmeden önce sarmalayarak gerçek git çağrılarını engelle
const origExecFileSync = cp.execFileSync;
let fakeGitCommits = ['a1b2c3d feat(core): test commit 1', 'e4f5a6b fix(hud): test commit 2'];
let gitThrow = false;
cp.execFileSync = function (cmd, args, opts) {
  if (cmd === 'git') {
    if (gitThrow) throw new Error('git failed');
    return fakeGitCommits.join('\n') + '\n';
  }
  return origExecFileSync.apply(this, arguments);
};

const { db } = require('../services/core/db');
// social_drafts ve proofs tablolarını hazırla
db.exec(`
  CREATE TABLE IF NOT EXISTS social_drafts (
    id INTEGER PRIMARY KEY,
    platform TEXT,
    content_id INTEGER,
    topic TEXT,
    caption TEXT,
    hashtags TEXT,
    thumb_brief TEXT,
    scheduled_for TEXT,
    status TEXT DEFAULT 'draft',
    created TEXT DEFAULT (datetime('now','localtime')),
    updated TEXT DEFAULT (datetime('now','localtime'))
  );
  CREATE TABLE IF NOT EXISTS proofs (
    id INTEGER PRIMARY KEY,
    action TEXT,
    ts TEXT DEFAULT (datetime('now','localtime'))
  );
`);

const BIP = require('../services/operator/build-in-public');

test('mutlu yol: getWeeklyMetrics ve generatePosts metrikleri hesaplar ve X/LinkedIn taslakları üretir', () => {
  db.prepare("INSERT INTO audit (actor, action, detail, ok, ts) VALUES ('mergen', 'web_search', 'q', 1, datetime('now','localtime'))").run();
  db.prepare("INSERT INTO audit (actor, action, detail, ok, ts) VALUES ('mergen', 'web_search', 'q2', 0, datetime('now','localtime'))").run();
  db.prepare("INSERT INTO approvals (tool, status, ts) VALUES ('video_studio_render', 'done', datetime('now','localtime'))").run();

  const m = BIP.getWeeklyMetrics();
  assert.equal(m.period, 'Son 7 Gün');
  assert.equal(m.totalAudit, 2);
  assert.equal(m.successfulAudit, 1);
  assert.equal(m.successRate, 50);
  assert.equal(m.totalApprovals, 1);
  assert.equal(m.approvedCount, 1);
  assert.equal(m.videosRendered, 1);
  assert.ok(m.topTools.some(t => t.action === 'web_search' && t.count === 2));

  const posts = BIP.generatePosts(m);
  assert.equal(posts.xThread.length, 4);
  assert.match(posts.xThread[1], /2 sistem eylemi \(%50 başarı oranı\)/);
  assert.match(posts.linkedInPost, /Toplam 2 otonom eylem/);
});

test('mutlu yol: getAllTime5DayPeriods, saveDraft, savePeriodDraft ve saveAllPeriodsDrafts sahte git ile çalışır', () => {
  const periods = BIP.getAllTime5DayPeriods();
  assert.ok(periods.length >= 9, 'en az 9 adet 5 günlük dönem olmalı');
  assert.equal(periods[0].index, 1);
  assert.equal(periods[0].commitCount, 2);
  assert.deepEqual(periods[0].sampleCommits, ['feat(core): test commit 1', 'fix(hud): test commit 2']);

  const d1 = BIP.saveDraft('Örnek Başlık', 'İçerik metni', 'x');
  assert.equal(d1.ok, true);
  assert.ok(Number(d1.draftId) > 0);

  const d2 = BIP.savePeriodDraft(1, 'linkedin');
  assert.equal(d2.ok, true);

  const allRes = BIP.saveAllPeriodsDrafts('x');
  assert.equal(allRes.ok, true);
  assert.equal(allRes.total, periods.length);
  assert.equal(allRes.results.length, periods.length);
});

test('bozuk girdi ve hata durumu: geçersiz dönem numarası reddedilir; git hatasında dönemler yine üretilir', () => {
  assert.throws(() => BIP.savePeriodDraft(999999, 'x'), /Bölüm #999999 bulunamadı/);
  assert.throws(() => BIP.savePeriodDraft('gecersiz', 'x'), /bulunamadı/);

  gitThrow = true;
  try {
    const periods = BIP.getAllTime5DayPeriods();
    assert.ok(periods.length >= 9);
    assert.equal(periods[0].commitCount, 0);
  } finally {
    gitThrow = false;
  }
});

test('MERGEN_TEST_MODE=1: yan etki kapısı DB yazımını engeller (NOOP)', () => {
  const before = db.prepare('SELECT count(*) as c FROM social_drafts').get().c;
  const sub = origExecFileSync(process.execPath, [
    '-e',
    `
    process.env.MERGEN_TEST_MODE = '1';
    const BIP = require('./services/operator/build-in-public');
    const r = BIP.saveDraft('Test Modu Taslak', 'Metin', 'x');
    console.log(JSON.stringify(r));
    `
  ], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, MERGEN_TEST_MODE: '1' },
    encoding: 'utf8'
  });
  const parsed = JSON.parse(sub.trim().split('\n').pop());
  assert.equal(parsed.ok, true);
  assert.equal(parsed.draftId, 0, 'test modunda NOOP lastInsertRowid=0 döner');
  const after = db.prepare('SELECT count(*) as c FROM social_drafts').get().c;
  assert.equal(after, before, 'test modunda social_drafts tablosuna kayıt eklenmez');
});
