// Sesli onay (voice-approve/1, V2): kurma, tek adim "evet onayla", iki adimda kod, yanlis kod, sure, dinleme penceresi,
// sesle onaylanamayan isler, kill switch, reddetme, ajan ve HUD baglantisi.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const VA = require('../services/operator/voice-approve');
const ROOT = path.join(__dirname, '..');
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

function deps(over = {}) {
  let t = 1000000; const calls = []; const audits = []; const events = [];
  const rows = over.rows || [
    { id: 12, tool: 'file_change', status: 'pending', reason: 'Not dosyasını taşı', risk: 'write', effect: 'Dosya değişir.', rollback: 'Evet.', whatItDoes: 'Dosya değiştirir' },
    { id: 11, tool: 'send_gmail_message', status: 'pending', reason: 'E-postayı gönder', risk: 'external', effect: 'Dışarı gönderir.', rollback: 'Hayır.', whatItDoes: 'Gönderir' },
  ];
  const d = {
    pending: () => rows.filter(r => r.status === 'pending'), explain: id => rows.find(r => r.id === id),
    twoStep: tool => tool !== 'file_change', killed: () => false, listed: () => null,
    decide: async (id, ok, o) => { calls.push([id, ok, o]); const r = rows.find(x => x.id === id); r.status = ok ? 'done' : 'rejected'; return { id, status: ok ? 'done' : 'rejected', result: ok ? 'tamam' : undefined }; },
    audit: (a, x) => audits.push([a, x]), emit: (ev, x) => events.push([ev, x]), code: () => '47', now: () => t, ...over };
  return { d, calls, audits, events, tick: ms => { t += ms; } };
}
const say = async (text, ctx, d) => { const m = VA.match(text, { now: d.now() }); return m ? VA.run(m, { wake: true, ...ctx }, d) : null; };

test('voice-approve: soz tanima; tam soz, karisik istek modele kalir', () => {
  VA.reset();
  assert.deepEqual(VA.parse('Hey Mergen, onayla'), { kind: 'arm', lang: 'tr', n: 1 });
  assert.deepEqual(VA.parse('ikinciyi onayla'), { kind: 'arm', lang: 'tr', n: 2 });
  assert.deepEqual(VA.parse('12 numaralı onayı onayla'), { kind: 'arm', lang: 'tr', id: 12 });
  assert.deepEqual(VA.parse('approve the second one'), { kind: 'arm', lang: 'en', n: 2 });
  assert.equal(VA.parse('birinciyi reddet').kind, 'reject');
  assert.equal(VA.parse('evet onayla').kind, 'confirm');
  assert.equal(VA.digitsOf('kırk yedi'.normalize()) , null);   // ham metin degil, katlanmis metin bekler
  assert.equal(VA.digitsOf(VA.norm('kırk yedi')), '47');
  assert.equal(VA.digitsOf(VA.norm('dört yedi')), '47');
  assert.equal(VA.digitsOf('4 7'), '47');
  assert.equal(VA.digitsOf(VA.norm('forty seven')), '47');
  assert.equal(VA.digitsOf(VA.norm('kod 47')), '47');
  assert.equal(VA.digitsOf('bir'), null);
  for (const s of ['onaylarımı oku ve hepsini onayla', 'hepsini onayla', 'onay', 'onaylarımı oku', 'bunu onaylamak istiyor muyum']) assert.equal(VA.parse(s), null, s);
  // kurulu onay yokken "evet onayla", sayi ve "vazgec" modele kalir
  for (const s of ['evet onayla', 'kırk yedi', 'vazgeç']) assert.equal(VA.match(s), null, s);
});

test('voice-approve: tek adimli is "evet onayla" ile; kanal voice', async () => {
  VA.reset(); const { d, calls, audits } = deps();
  const a = await say('onayla', {}, d);
  assert.equal(a.armed.id, 12); assert.equal(a.armed.twoStep, false); assert.match(a.reply, /evet onayla/);
  assert.equal(calls.length, 0, 'kurmak karar vermez');
  const b = await say('Hey Mergen, evet onayla', {}, d);
  assert.equal(b.decided, 'done'); assert.deepEqual(calls[0], [12, true, { via: 'voice' }]);
  assert.ok(audits.some(x => x[0] === 'voice-approve:armed'));
  assert.equal(VA.state(), null, 'onay tek kullanimlik');
  assert.equal(await say('evet onayla', {}, d), null, 'ikinci "evet onayla" yeni karar uretmez');
  assert.equal(calls.length, 1);
});

test('voice-approve: iki adimli iste kodsuz, yanlis kodla ve dinleme penceresinde onay yok', async () => {
  VA.reset(); let { d, calls } = deps();
  const a = await say('ikinciyi onayla', {}, d);
  assert.equal(a.armed.id, 11); assert.equal(a.armed.twoStep, true); assert.match(a.reply, /dört, yedi/);
  assert.match((await say('evet onayla', {}, d)).reply, /kod/i); assert.equal(calls.length, 0, 'kodsuz onay yok');
  assert.match((await say('dört yedi', { followup: true }, d)).reply, /Hey Mergen/); assert.equal(calls.length, 0, 'dinleme penceresi karar sayilmaz');
  assert.match((await say('üç sekiz', {}, d)).reply, /tutmadı/); assert.equal(calls.length, 0, 'yanlis kod');
  assert.equal(VA.state(), null, 'yanlis kod kurulu onayi dusurur');
  assert.equal(await say('dört yedi', {}, d), null, 'kurulu onay yok: soz modele kalir'); assert.equal(calls.length, 0, 'dogru kod sonradan da kabul edilmez');
  // dogru kod: kabul
  VA.reset(); ({ d, calls } = deps()); await say('ikinciyi onayla', {}, d);
  const ok = await say('kırk yedi', {}, d); assert.equal(ok.decided, 'done'); assert.deepEqual(calls[0], [11, true, { via: 'voice' }]);
});

test('voice-approve: sure dolunca onay yok; vazgec', async () => {
  VA.reset(); const { d, calls, tick } = deps(); await say('onayla', {}, d);
  tick(VA.LIMITS.ttlMs + VA.LIMITS.speakMaxMs + 1);
  assert.match((await say('evet onayla', {}, d)).reply, /Süre doldu/); assert.equal(calls.length, 0);
  await say('onayla', {}, d); assert.match((await say('vazgeç', {}, d)).reply, /Vazgeçtim/); assert.equal(calls.length, 0);
});

test('voice-approve: para, trade, guvenlik duzlemi ve parola sesle onaylanmaz; kill switch; dis icerik kod ister', async () => {
  for (const r of [{ id: 5, tool: 'trade_order', risk: 'money' }, { id: 5, tool: 'kill_switch', risk: 'write' }, { id: 5, tool: 'browser_fill_password', risk: 'write' }, { id: 5, tool: 'x', risk: null, whatItDoes: 'Bilinmeyen arac' }]) {
    VA.reset(); const { d, calls, events } = deps({ rows: [{ status: 'pending', reason: 'r', effect: 'e', rollback: 'h', whatItDoes: 'w', ...r }] });
    const a = await say('onayla', {}, d); assert.match(a.reply, /sesle onaylanamaz/, r.tool); assert.equal(VA.state(), null);
    assert.equal(calls.length, 0); assert.equal(events[0][1].go, '/approvals');
  }
  VA.reset(); let x = deps({ killed: () => true }); assert.match((await say('onayla', {}, x.d)).reply, /Kill switch/); assert.equal(VA.state(), null);
  // kurulduktan sonra kill switch acilirsa onay yok
  VA.reset(); let k = false; x = deps({ killed: () => k }); await say('onayla', {}, x.d); k = true;
  assert.match((await say('evet onayla', {}, x.d)).reply, /Kill switch/); assert.equal(x.calls.length, 0);
  // dis icerik sonrasi kuyruga girmis tek adimli is de kod ister
  VA.reset(); x = deps({ rows: [{ id: 3, tool: 'file_change', status: 'pending', reason: 'tasi [dis icerik sonrasi]', risk: 'write', effect: 'e', rollback: 'r', whatItDoes: 'w' }] });
  assert.equal((await say('onayla', {}, x.d)).armed.twoStep, true);
  // uyandirma disi yol
  VA.reset(); assert.match((await VA.run(VA.parse('onayla'), { wake: false }, deps().d)).reply, /Hey Mergen/);
});

test('voice-approve: reddetme, okunan listeye gore sira, artik beklemeyen onay', async () => {
  VA.reset(); let x = deps(); const r = await say('birinciyi reddet', {}, x.d);
  assert.equal(r.decided, 'rejected'); assert.deepEqual(x.calls[0], [12, false, { via: 'voice' }]);
  VA.reset(); x = deps({ listed: () => [11, 12] }); assert.equal((await say('birinciyi onayla', {}, x.d)).armed.id, 11, 'okunan listedeki sira');
  VA.reset(); x = deps(); await say('onayla', {}, x.d); x.d.explain(12).status = 'done';
  assert.match((await say('evet onayla', {}, x.d)).reply, /beklemiyor/); assert.equal(x.calls.length, 0);
  VA.reset(); x = deps({ rows: [] }); assert.match((await say('onayla', {}, x.d)).reply, /Onay bekleyen iş yok/);
});

test('voice-approve: ajan, HUD sunucusu ve gezinme baglantisi', () => {
  const ag = src('services/core/agent.js');
  assert.match(ag, /opts\.origin === 'wake' && opts\.voiceLocal === true/);
  assert.match(ag, /async decide\(id, approve, opts = \{\}\)/);
  assert.match(ag, /approve', `#\$\{id\} \$\{row\.tool\}\$\{via\}`/);
  assert.ok(ag.indexOf("require('../operator/voice-approve')") < ag.indexOf("require('../operator/voice-nav')"), 'sesli onay gezinmeden once');
  const hs = src('services/hud-server.js');
  assert.match(hs, /followup: followup === true, voiceLocal: isLoopbackAddr\(req\.socket\.remoteAddress\)/);
  const vn = require('../services/operator/voice-nav'); assert.equal(typeof vn.lastList, 'function');
  assert.match(src('services/operator/voice-nav.js'), /birinciyi onayla/);
});
