// Mercury 3+4 (kullanici karari 2026-11-05): HUD, telefon ve Telegram tek konusma; push gitmezse istenen bildirim Telegram'a duser.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('tek konusma: hud ve telegram ayni gecmisi okur, diger kanallar ayri kalir', () => {
  const { db } = require('../services/core/db');
  const Agent = require('../services/core/agent');
  assert.deepEqual(Agent.conversation('telegram'), ['hud', 'telegram']);
  assert.deepEqual(Agent.conversation('workflow'), ['workflow']);
  const ins = db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)');
  ins.run('hud', 'user', 'tek-konusma-hud-soru'); ins.run('hud', 'assistant', 'tek-konusma-hud-yanit');
  ins.run('telegram', 'user', 'tek-konusma-tg-soru'); ins.run('telegram', 'assistant', 'tek-konusma-tg-yanit');
  ins.run('workflow', 'assistant', 'tek-konusma-akis');
  const h = Agent.prototype.history.call({}, 'hud', 50).map(m => m.content);
  assert.ok(h.includes('tek-konusma-hud-soru') && h.includes('tek-konusma-tg-yanit'));
  assert.ok(!h.includes('tek-konusma-akis'));
  assert.ok(h.indexOf('tek-konusma-hud-yanit') < h.indexOf('tek-konusma-tg-soru'));   // sira korunur
  const w = Agent.prototype.history.call({}, 'workflow', 50).map(m => m.content);
  assert.ok(w.includes('tek-konusma-akis') && !w.includes('tek-konusma-tg-soru'));
});

test('tek konusma: HUD sohbet ucu ve canli olay Telegram mesajlarini da gosterir', () => {
  assert.match(src('services/hud-server.js'), /require\('\.\/core\/agent'\)\.conversation\(ch\)/);
  assert.match(src('apps/hud/index.html'), /data\.channel==='hud'\|\|data\.channel==='telegram'/);
});

test('bildirim yedegi: push gitmezse yalniz fallback isteyen bildirim Telegram yedegine gider', async () => {
  const push = require('../services/core/push');
  const got = []; push.setFallback((t, b) => { got.push([t, b]); });
  try {
    assert.equal(await push.send('Mergen', 'yedeksiz'), 0);
    assert.equal(got.length, 0);   // onay/genel bildirim zaten Telegram'a gidiyor: cift mesaj yok
    assert.equal(await push.send('Video hazır', 'konu', '/', { fallback: true }), 0);
    assert.deepEqual(got, [['Video hazır', 'konu']]);
    assert.ok(push.lastFallback);
    push.setFallback(() => { throw new Error('telegram bagli degil'); });
    await push.send('x', 'y', '/', { fallback: true });   // yedek hata verirse sessiz
  } finally { push.setFallback(null); }
  const app = src('app.js');
  assert.match(app, /push\.setFallback\(/);
  assert.match(app, /video:done'[^\n]*fallback: true/);
  assert.doesNotMatch(app, /approval:new'[^\n]*fallback: true/);
});
