// Vizyon #4 (2026-11-05): en iyi yayin saati icerik takvimine baglanir; veri yoksa saat uydurulmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../services/video/growth-signals');

test('takvim onerisi: kanal verisi varsa en iyi dilim, yoksa durust not', () => {
  const items = [{ id: 1, platform: 'instagram', topic: 'x', scheduled_for: '2026-11-07 10:00' }];
  const r = G.calendarAdvice(items, { ai: { best: { from: 18, to: 21, videos: 3 }, videos: 8 } });
  assert.deepEqual(r.items, items);
  assert.deepEqual(r.bestPostTimes, [{ channel: 'ai', window: '18:00-21:00', videos: 8, windowVideos: 3 }]);
  assert.match(r.note, /onayiyla/);
  const e = G.calendarAdvice([], {}); assert.deepEqual(e.bestPostTimes, []); assert.match(e.note, /uydurma/);
  const rows = Array.from({ length: 8 }, (_, i) => ({ views: i < 4 ? 1000 : 100, likes: 1, comments: 0, published_at: new Date(2026, 9, i + 1, i < 4 ? 19 : 9).toISOString() }));
  const pt = G.postTimes(rows); assert.equal(pt.best.from, 18, 'cok izlenen 19:00 yayinlari 18-21 dilimi');
});

test('arac baglantisi: social_calendar onerili sonuc doner, Echo ve yetenek listesinde', () => {
  const { byName } = require('../services/core/tools');
  const out = byName.social_calendar.run({}, { services: { socialDrafts: { calendar: () => [] } } });
  assert.ok(Array.isArray(out.items) && Array.isArray(out.bestPostTimes) && typeof out.note === 'string');
  assert.match(byName.social_calendar.description, /en iyi yayin saati/);
  assert.ok(require('../services/crew').SPECIALISTS.social.tools.includes('social_calendar'));
  assert.ok(require('../services/core/capabilities').GROUPS.find(g => g.id === 'social').tools.includes('social_calendar'));
});
