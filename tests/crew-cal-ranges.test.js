// Iris takvim araliklari (2026-11-06 canli deneme: "bu hafta takvimim" 118 sn, takvim araci 3-4 kez cagrildi): hazir RFC3339 aralik + tek cagri.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Crew = require('../services/crew');

test('hafta pazartesi-pazar, Istanbul saatiyle (+03:00); gece yarisi ve pazar sinirlari', () => {
  const fri = Crew.calRanges(new Date('2026-11-06T02:30:00Z'));
  assert.match(fri, /this week 2026-11-02T00:00:00\+03:00 to 2026-11-08T23:59:59\+03:00/);
  assert.match(fri, /today 2026-11-06T00:00:00\+03:00 to 2026-11-06T23:59:59\+03:00/);
  assert.match(fri, /tomorrow 2026-11-07T00:00:00\+03:00/);
  // UTC 22:30 pazar = Istanbul pazartesi 01:30 -> yeni hafta
  assert.match(Crew.calRanges(new Date('2026-11-08T22:30:00Z')), /this week 2026-11-09T00:00:00\+03:00 to 2026-11-15T23:59:59\+03:00/);
  // pazar ogle: hafta bugun biter
  assert.match(Crew.calRanges(new Date('2026-11-08T09:00:00Z')), /this week 2026-11-02T00:00:00\+03:00 to 2026-11-08T23:59:59\+03:00/);
  // ay ve yil gecisi
  assert.match(Crew.calRanges(new Date('2026-12-31T10:00:00Z')), /next 7 days 2026-12-31T00:00:00\+03:00 to 2027-01-06T23:59:59\+03:00/);
  assert.match(fri, /GOOGLECALENDAR_EVENTS_LIST ONCE/); assert.match(fri, /Do not list calendars first/);
});

test('aralik yalniz Iris (mail) talimatinda', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'crew.js'), 'utf8');
  assert.match(src, /\+ \(role === 'mail' \? calRanges\(\) : ''\)/);
});
