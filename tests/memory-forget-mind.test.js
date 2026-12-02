// Canli deneme 2026-11-09: memory_save Contextual Mind numarasi veriyordu, memory_forget eski tabloda ayni numarali BASKA kaydi
// (bir API anahtari) unutup metnini denetime acik yazdi. Mind varsa numara onundur; denetime gizli deger yazilmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db, audit } = require('../services/core/db');
const T = require('../services/core/tools').byName;
const S = require('../services/core/secret-scanner');

// Sahte degerler parcali yazilir (commit oncesi gizli deger taramasina takilmasin).
const FAKE = ['evren', 'plt', ['Ab3dEfGh1JkLm', 'N0pQrStUvWxYz', '0123456789abcdEF'].join('')].join('_');
const UNQ = ['Xy12ab34', 'cd56ef78gh'].join('');
const PW = ['Gizli123', 'Deger456x'].join('');

test('memory_forget: mind varsa mind numarasi unutulur, eski tablodaki ayni numara dokunulmaz', () => {
  const legacy = db.prepare('INSERT INTO memories(text,tags) VALUES (?,?)').run('eski kayit: dokunulmamali', 'deneme').lastInsertRowid;
  const forgotten = [];
  const mind = { forget: id => { forgotten.push(id); return { id, status: 'deleted_tombstone' }; } };
  const r = T.memory_forget.run({ id: Number(legacy) }, { services: { mind } });
  assert.match(r, /Unutuldu: 1 kayit/);
  assert.deepEqual(forgotten, [Number(legacy)]);
  assert.doesNotMatch(db.prepare('SELECT tags FROM memories WHERE id=?').get(legacy).tags, /unutuldu/, 'eski tablo degismez');
  const none = { forget: () => { throw new Error('Hafiza yok'); } };
  assert.equal(T.memory_forget.run({ id: 999999 }, { services: { mind: none } }), 'Unutulacak etkin kayit bulunamadi.');
});

test('memory_forget (mind yok): denetim kaydinda gizli deger maskeli', () => {
  const id = db.prepare('INSERT INTO memories(text,tags) VALUES (?,?)').run('Servis API anahtari: ' + FAKE, 'deneme').lastInsertRowid;
  assert.match(T.memory_forget.run({ id: Number(id) }), /Unutuldu/);
  const row = db.prepare("SELECT detail FROM audit WHERE action='memory:forget' AND detail LIKE ? ORDER BY id DESC").get(`#${id} %`);
  assert.ok(row, 'denetim kaydi var');
  assert.ok(!row.detail.includes(FAKE), 'anahtar acik yazilmadi');
  assert.match(row.detail, /REDACTED/);
});

test('audit(): her yerden gelen detay maskelenir', () => {
  audit('deneme', 'secret:test', 'token = ' + FAKE);
  const d = db.prepare("SELECT detail FROM audit WHERE action='secret:test' ORDER BY id DESC").get().detail;
  assert.ok(!d.includes(FAKE)); assert.match(d, /REDACTED/);
});

test('secret-scanner: onekli ve tirnaksiz anahtarlar yakalanir; duz metin, karma ve snake_case takilmaz', () => {
  assert.match(S.redact('Evren API anahtari: ' + FAKE), /REDACTED:prefixed-api-token/);
  assert.match(S.redact('token = ' + UNQ), /REDACTED:unquoted-secret/);
  assert.match(S.redact('şifre: ' + PW), /REDACTED/);
  for (const ok of ['anahtar: kapının yanında duruyor', 'commit a1b2c3d4e5f6a7b8c9d0', 'snake_case_variable_name_here_long', 'video_types_v4_code_anim_sample', 'token: yok']) {
    assert.equal(S.redact(ok), ok, ok);
  }
});

test('2026-11-10 canli tur 2: kullanici unutma istemediyse ("8 numarali notu sil") memory_forget calismaz', () => {
  const TC = require('../services/core/turn-context');
  const forgotten = [];
  const mind = { forget: id => { forgotten.push(id); return { id, status: 'deleted_tombstone' }; } };
  const r = TC.run({ text: '8 numaralı notu sil' }, () => T.memory_forget.run({ id: 8 }, { services: { mind } }));
  assert.match(r, /^HATA: MEMORY_FORGET_NOT_ASKED/); assert.deepEqual(forgotten, []);
  for (const s of ['bunu unut', 'bu kuralı unut', 'hafızandan sil 8', 'forget that']) {
    assert.match(TC.run({ text: s }, () => T.memory_forget.run({ id: 8 }, { services: { mind } })), /Unutuldu/, s);
  }
  assert.match(T.memory_forget.run({ id: 8 }, { services: { mind } }), /Unutuldu/, 'tur baglami yoksa eski davranis');
  const CC = require('../services/core/claim-check');
  assert.strictEqual(CC.check('Notu sildim.', { toolNames: ['memory_forget'], toolText: r }).ok, false);
});
