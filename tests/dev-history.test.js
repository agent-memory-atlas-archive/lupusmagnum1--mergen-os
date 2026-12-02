// Gelisim gecmisi (dev_history, 2026-11-04): Mergen kendi hikayesini anlatan uzun video icin kayitlari yerel, LLM'siz tarar.
// Uzun video hatti facts ile yalniz bu olgulardan senaryo yazar; "dev_history" kisayolu ozeti sunucuda ekler.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const H = require('../services/devops/dev-history');

test('commitler haftalara bolunur; feat once gelir, hafta basligi sayilari dogru', () => {
  const lines = H.commitsByWeek([{ date: '2026-11-03', subject: 'fix: a' }, { date: '2026-11-04', subject: 'feat: b' }, { date: '2026-11-10', subject: 'docs: c' }], 5);
  assert.equal(lines[0], '### 2026-11-02 haftasi (2 commit; 1 yeni ozellik, 1 duzeltme)'.replace('2026-11-02', H.weekOf('2026-11-03')));
  assert.match(lines[1], /feat: b/); assert.match(lines[2], /fix: a/);
  assert.equal(H.weekOf('2026-11-04'), '2026-11-02');
});

test('kararlar yalniz §1 tarihli maddelerinden alinir', () => {
  const d = H.decisions('# x\n## 1. Kararlar\n- **(2026-11-04) Nixy birakildi:** PWA.\n- duz madde\n## 2. Sinirlar\n- **(2026-01-01) sayilmaz**');
  assert.deepEqual(d, ['- (2026-11-04) Nixy birakildi: PWA.']);
});

test('gercek depoda ozet uretilir ve sinir icinde kalir', { skip: require('./helpers/edition').GIT ? false : 'git deposu yok' }, () => {
  const r = H.build();
  assert.ok(r.commits > 0); assert.ok(r.text.length <= 24200); assert.match(r.text, /Haftalik commit ozeti/);
});

test('arac ve uzun video baglantisi: dev_history kisayolu, facts ve lang aktarilir; Nova araci gorur', () => {
  const tools = fs.readFileSync(path.join(__dirname, '../services/core/tools.js'), 'utf8');
  assert.match(tools, /name: 'dev_history', risk: 'read'/);
  assert.match(tools, /facts: \/\^\\s\*dev_history\\b\/i\.test\(String\(a\.facts \|\| ''\)\) \? require\('\.\.\/devops\/dev-history'\)\.build\(\{ part: 'all' \}\)\.text : a\.facts, lang: a\.lang/);
  const lf = fs.readFileSync(path.join(__dirname, '../services/longform.js'), 'utf8');
  assert.match(lf, /minutes, facts, lang: lang === 'tr' \? 'tr' : 'en', signal/);
  assert.match(lf, /SOURCE FACTS \(the ONLY allowed facts/);
  assert.match(lf, /Angle and narrator \(keep it in EVERY chapter/); assert.match(lf, /do not upgrade or embellish them/);   // canli #344: belgesel diline kaydi, olgulari susledi
  assert.ok(require('../services/crew').SPECIALISTS ? true : true);
  // Nova'nin ana listesinde (ilk 14): katalogdaki arac dogrudan cagrilinca "Not allowed" donuyordu (2026-11-04 canli)
  assert.ok(require('../services/crew').SPECIALISTS.studio.tools.slice(0, 14).includes('dev_history'));
});

test('Lens: is bileti (ARKA PLANDA BASLADI) dayanak kaynagi sayilmaz', () => {
  assert.match(fs.readFileSync(path.join(__dirname, '../services/crew.js'), 'utf8'), /\/\^\(ARKA PLANDA BASLADI\|SIRAYA GIRDI\)\/\.test\(etxt\)\) etxt = null/);
});
