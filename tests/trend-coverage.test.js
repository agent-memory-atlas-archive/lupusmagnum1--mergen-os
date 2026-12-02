// Trend kapsamasi (2026-11-04, kullanici: "cok az kaynak tariyor, daha fazla kaynaga bakmali"): kaynaklar 4/3'ten 11/11'e cikti;
// ayni haberin kac farkli kaynakta gectigi (kapsama) yerel puana eklenir ve puanlayan modele soylenir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Trend = require('../services/trend');

test('ayni hikaye farkli kaynaklarda sayilir; ayni kaynak ve ilgisiz baslik sayilmaz', () => {
  const items = [
    { title: 'Binance faces $3.6 billion outflows after regulator probe', source: 'coindesk.com' },
    { title: 'Binance outflows hit $3.6 billion as regulator probe widens', source: 'cointelegraph.com' },
    { title: 'Regulator probe triggers Binance outflows of $3.6 billion', source: 'decrypt.co' },
    { title: 'Binance outflows billion regulator probe deepens', source: 'coindesk.com' },
    { title: 'Ethereum developers schedule next network upgrade', source: 'theblock.co' },
  ];
  const c = Trend.coverage(items);
  assert.deepEqual(c, [3, 3, 3, 3, 1]);
});

test('kapsama yerel puani artirir (en cok +3)', () => {
  const one = Trend.localScore('Ethereum developers schedule upgrade meeting', 'crypto', 1).score;
  assert.equal(Trend.localScore('Ethereum developers schedule upgrade meeting', 'crypto', 3).score, one + 2);
  assert.equal(Trend.localScore('Ethereum developers schedule upgrade meeting', 'crypto', 9).score, one + 3);
});

test('kaynak listesi genisletildi: her kanalda en az 10 kaynak', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../services/studio.js'), 'utf8');
  const block = src.slice(src.indexOf('const FEEDS'), src.indexOf('tr: ['));
  const count = ch => ((block.split(ch + ': [')[1] || '').split(']')[0].match(/https:\/\//g) || []).length;
  assert.ok(count('ai') >= 10, 'ai'); assert.ok(count('crypto') >= 10, 'crypto');
});
