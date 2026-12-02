// Canli deneme 2026-11-09 (3. tur): modelsiz hizli yol ("hatirlaticilarimi goster") mesaji DB'ye yazar ama numarasini
// donmezdi; HUD eslestirmesi ayni mesaji ikinci kez basiyor, rozet bir onceki modeli gosteriyordu.
// Agent.handle artik hizli yolun yazdigi satirlarin numarasini doner ve yaniti 'local' isaretler.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Agent = require('../services/core/agent');
const { db } = require('../services/core/db');

const maxId = () => Number((db.prepare('SELECT MAX(id) AS m FROM messages').get() || {}).m || 0);

test('hizli yol yanitina mesaj numaralari eklenir, asistan satiri local isaretlenir', () => {
  const ch = 'quick-ids-a', before = maxId();
  const u = db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)').run(ch, 'user', 'hatirlaticilarimi goster').lastInsertRowid;
  const a = db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)').run(ch, 'assistant', 'Liste').lastInsertRowid;
  db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)').run('baska-kanal', 'assistant', 'karisma');
  const r = Agent.attachQuickIds({ reply: 'Liste', pending: [], provider: null, fast: 'list' }, ch, before);
  assert.equal(r.userMsgId, Number(u));
  assert.equal(r.msgId, Number(a));
  assert.equal(r.reply, 'Liste');
  assert.equal(db.prepare('SELECT provider FROM messages WHERE id = ?').get(a).provider, 'local');
});

test('model yaniti ve numarasi olan yanit degismez', () => {
  const ch = 'quick-ids-b', before = maxId();
  db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)').run(ch, 'assistant', 'x');
  const model = { reply: 'x', provider: 'gemini:gemini-2.5-flash' };
  assert.equal(Agent.attachQuickIds(model, ch, before), model);
  const withId = { reply: 'x', provider: null, fast: 'fx', msgId: 7 };
  assert.equal(Agent.attachQuickIds(withId, ch, before), withId);
  const notFast = { reply: 'x', provider: null };
  assert.equal(Agent.attachQuickIds(notFast, ch, before), notFast);
});

test('kalici yazmayan hizli yol (persist:false) numara almaz', () => {
  const r = { reply: 'y', provider: null, fast: 'media' };
  assert.deepEqual(Agent.attachQuickIds(r, 'quick-ids-bos', maxId()), r);
});

test('HUD: local rozetsiz; COPY/READ/AGAIN cevrilir; gecmisteki modelsiz yanit Gemini diye etiketlenmez', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'apps', 'hud', 'index.html'), 'utf8');
  assert.match(html, /if\(p === 'local'\) return '';/);
  assert.match(html, /\$\{T\('COPY'\)\}/);
  assert.match(html, /\$\{T\('READ'\)\}/);
  assert.match(html, /\$\{T\('AGAIN'\)\}/);
  assert.doesNotMatch(html, /m\.role==='ai' \? 'gemini:gemini-2\.5-flash'/);
  assert.match(html, /\(j\.command \|\| j\.fast \|\| j\.provider === null\) \? 'local'/);
  const I = require('../apps/hud/assets/hud-i18n.js');
  assert.equal(I.t('READ', 'tr'), 'OKU');
  assert.equal(I.t('AGAIN', 'tr'), 'TEKRAR');
  assert.equal(I.t('COPY', 'tr'), 'KOPYALA');
});
