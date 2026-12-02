// Toplanti sayfasi canli dokum (2026-11-06 denetim): olaylar /events uzerinden { event, data } gelir; '/api/stream' diye uc yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
test('toplanti sayfasi /events dinler; dinledigi olaylar sunucunun yayin listesinde', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'apps', 'hud', 'meeting.html'), 'utf8');
  const srv = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.doesNotMatch(h, /\/api\/stream/); assert.match(h, /new EventSource\('\/events'\)/); assert.match(srv, /url\.pathname === '\/events'/);
  for (const ev of ['meeting:transcript', 'meeting:action', 'meeting:whisper']) { assert.match(h, new RegExp("m\.event === '" + ev + "'")); assert.match(srv.match(/const STREAM_EVENTS = \[[^\]]+\]/)[0], new RegExp("'" + ev + "'")); }
});
