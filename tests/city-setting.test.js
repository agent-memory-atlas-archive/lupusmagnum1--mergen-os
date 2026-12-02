// Mergen OS - Yasadigin sehir ayari: koda sehir yazilmaz, profil uzerinden kaydedilir (city-setting.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Cat = require('../services/core/settings-catalog');

test('kisa cumleden sehir yerelde yakalanir ve profil + ops_state ile kaydedilir', () => {
  const m = Cat.match('şehrim İzmir');
  assert.equal(m.id, 'profile.city'); assert.equal(m.value, 'İzmir');
  assert.equal(Cat.match('şehrimi muğla yap').value, 'Muğla');
  assert.equal(Cat.match('şehrim ne?').question, true);
  const r = Cat.apply('profile.city', 'İzmir', { via: 'hud' });
  assert.equal(r.ok, true);
  assert.equal(Cat.current(Cat.byId('profile.city')), 'İzmir');
  assert.equal(require('../services/operator/profile').get().city, 'İzmir');
  assert.equal(Cat.apply('profile.city', '<script>', { via: 'tool' }).error, 'INVALID_VALUE');
  assert.equal(Cat.apply('profile.city', 'x', { via: 'tool' }).error, 'INVALID_VALUE');
  const d = Cat.describe(Cat.byId('profile.city')); assert.deepEqual(d.text, { max: 60 });
});

test('kodda varsayilan sehir yok: ajan talimati ve acilis brifingi', () => {
  for (const f of ['services/core/agent.js', 'services/operator/welcome-briefing.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /'Denizli'/, f);
  }
  const { composeBriefing } = require('../services/operator/welcome-briefing');
  const t = composeBriefing({ city: null, weather: null, emails: null, calendar: null, schedules: [], pendingApprovals: 0 });
  assert.match(t, /şehri söylerseniz/); assert.doesNotMatch(t, /senkronize|operasyona hazır|toplantı görünmüyor/);
  const t2 = composeBriefing({ city: 'Bursa', weather: null, emails: { connected: true, unread: 3 }, calendar: { connected: true, events: 0, conflicts: 1 }, schedules: [], pendingApprovals: 0 });
  assert.match(t2, /3 okunmamış/); assert.match(t2, /etkinlik görünmüyor/); assert.match(t2, /1 etkinlik aynı saate/);
});
