// "Beni tani" profili (profile/1) ve kurulum sihirbazi denetimi. Sahte depo; gercek veritabani ve model kullanilmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../services/operator/profile');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
const mem = () => { let p = {}; const m = { memories: {}, cityV: null }; return { get: () => JSON.parse(JSON.stringify(p)), put: v => { p = JSON.parse(JSON.stringify(v)); }, remember: (tag, text) => { m.memories[tag] = text; }, city: v => { m.cityV = v; }, m }; };

test('gorusme: her seferinde tek soru; yanit kaydedilir, siradaki soru doner; bitince tamamlandi', () => {
  const s = mem(); P.useStore(s); try {
    const n = P.next(); assert.deepEqual([n.done, n.field, n.answered, n.total], [false, 'name', 0, P.FIELDS.length]); assert.match(n.note, /one question/);
    const r = P.set('name', '  Yasin  '); assert.deepEqual([r.saved, r.value, r.field], ['name', 'Yasin', 'address']); assert.deepEqual(r.choices, ['sen', 'siz']);
    assert.equal(P.set('address', 'Sen diye konus').value, 'sen'); assert.equal(P.set('city', 'Denizli').field, 'role'); assert.equal(s.m.cityV, 'Denizli', 'sehir gunluk ozetin kullandigi kayda da yazilir');
    assert.equal(s.m.memories['profile:city'], 'Kullanici Denizli sehrinde yasiyor.'); P.set('city', 'İzmir'); assert.equal(s.m.memories['profile:city'], 'Kullanici İzmir sehrinde yasiyor.', 'duzeltme eski satirin yerine gecer');
    assert.equal(P.set('hoursStart', '9').value, '09:00'); assert.equal(P.set('hoursEnd', '19.30').value, '19:30'); assert.match(s.m.memories['profile:hoursEnd'], /09:00-19:30/); assert.equal(P.set('style', 'detayli olsun').value, 'ayrintili');
    P.set('role', 'isletme sahibi'); P.set('interests', 'yapay zeka, ihracat'); const last = P.set('priorities', 'katalog ve yeni site'); assert.equal(last.done, true); assert.deepEqual(P.missing(), []);
    assert.equal(P.TOOL.run({ action: 'show' }).profile.city, 'İzmir'); assert.equal(P.TOOL.run({ action: 'next' }).done, true);
  } finally { P.useStore(null); }
});

test('dogrulama: bilinmeyen alan, gecersiz saat ve secenek, bos ve gizli deger reddedilir', () => {
  const s = mem(); P.useStore(s); try {
    assert.equal(code(() => P.set('parola', 'x')), 'PROFILE_FIELD_UNKNOWN'); assert.equal(code(() => P.set('hoursStart', '25:00')), 'PROFILE_TIME_INVALID'); assert.equal(code(() => P.set('hoursEnd', 'aksam')), 'PROFILE_TIME_INVALID');
    assert.equal(code(() => P.set('address', 'efendim')), 'PROFILE_CHOICE_INVALID'); assert.equal(code(() => P.set('name', ' ')), 'PROFILE_VALUE_REQUIRED');
    assert.equal(code(() => P.set('role', 'anahtarim ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8')), 'PROFILE_SECRET_REJECTED'); assert.deepEqual(P.get(), {}, 'reddedilen yanit kaydedilmez'); assert.deepEqual(s.m.memories, {});
    assert.equal(P.normalize('name', 'A'.repeat(200)).length, 40); assert.equal(P.normalize('city', 'Denizli\n\u0000 Merkez'), 'Denizli Merkez');
  } finally { P.useStore(null); }
});

test('baglanti: arac ana listede; sihirbazda trade yok, sehir, klasor ve ekran yardimcisi var', () => {
  const T = require('../services/core/tools').byName; const Crew = require('../services/crew');
  assert.equal(T.know_me.risk, 'internal'); assert.ok(Crew.ORCHESTRATOR_TOOLS.includes('know_me')); assert.ok(Crew.SPECIALISTS.research.tools.includes('attachment_list'), 'ana listeden cikan arac bir uzmanda kalir');
  const w = src('apps/hud/welcome.html'); for (const bad of ['data-single="trade"', 'Trading lab', 'Binance', 'trading:']) assert.ok(!w.includes(bad), 'sihirbazda ' + bad + ' olmamali');
  for (const need of ['id="city"', 'id="folders"', 'data-single="companionOn"', '/api/files-index', 'Standing permissions']) assert.ok(w.includes(need), 'sihirbazda ' + need + ' olmali');
  assert.equal((w.match(/<section class="step/g) || []).length, 10);   // +1: Mergen'in sesi (2026-10-17)
  assert.ok(w.includes('data-s="5v"') && w.includes("fetch('/api/voice/style'"), 'sihirbazda ses secimi');
  const o = src('services/onboarding.js'); assert.ok(!/trader\.configure/.test(o), 'sihirbaz islem laboratuvarini acip kapatmaz'); assert.match(o, /setFolders\(p\.indexFolders\)/); assert.match(o, /delete prof\.trade/);
  const st = src('apps/hud/setup.html'); assert.match(st, /<div class="card" id="c3" data-mergen-feature="trade" hidden>/, 'kurulum merkezinde trade karti gizli ve edition policy ile isaretli');
});
