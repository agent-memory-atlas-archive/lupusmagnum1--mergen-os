// Deneme motoru (self-test/1, kullanici karari 2026-10-16): denemeleri sirayla calistirir, hatayi ve zaman asimini satira cevirir,
// kill switch'te denemez; kullanici isaretleri dogrulanir ve saklanir; haftalik tura ve acilisa bagli. Sahte depo; ag ve model yok.
require('./helpers/env');
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const H = require('../services/operator/health-scan');
const mem = () => { const m = {}; return { get: k => m[k] || null, put: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, count: () => 0 }; };
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('denemeler: sonuc satirlari, hata satira donusur, ozet kullanici maddelerini sayar', async () => {
  H.useStore(mem());
  const checks = [{ id: 'a', label: 'A', run: async () => ({ id: 'a', label: 'A', state: 'ok', detail: 'x' }) }, { id: 'b', label: 'B', run: async () => { throw Object.assign(new Error('boom'), { code: 'BOOM' }); } }, { id: 'c', label: 'C', run: async () => ({ id: 'c', label: 'C', state: 'user', detail: 'siz' }) }];
  const r = await H.selfTest({ checks }); assert.equal(r.ok, 1); assert.equal(r.bad, 1); assert.equal(r.rows[1].detail, 'hata: BOOM');
  assert.equal(r.user, 1 + H.USER_CHECKS.length); assert.match(r.summary, /^1\/3 otomatik deneme gecti, 1 hata; sizin denemeniz gereken \d+ madde$/);
  assert.equal(H.selfTestReport().last.at, r.at); assert.equal(H.selfTestDue(Date.parse(r.at) + 1000), false); assert.equal(H.selfTestDue(Date.parse(r.at) + 864e5 + 1), true);
});

test('kullanici isaretleri: yalniz bilinen madde ve sonuc; not kisaltilir; calismadi isaretleri sayimda kalir', async () => {
  H.useStore(mem()); const id = H.USER_CHECKS[0].id;
  assert.throws(() => H.markUser('yok', 'ok'), e => e.code === 'SELFTEST_UNKNOWN'); assert.throws(() => H.markUser(id, 'belki'), e => e.code === 'SELFTEST_RESULT');
  assert.equal(H.markUser(id, 'ok', 'x'.repeat(500)).note.length, 300); H.markUser(H.USER_CHECKS[1].id, 'fail', 'ses yok');
  const rep = H.selfTestReport(); assert.equal(rep.manual.find(u => u.id === id).mark.result, 'ok');
  const r = await H.selfTest({ checks: [] }); assert.equal(r.user, H.USER_CHECKS.length - 1, 'calisti isaretlenen dusulur, calismadi kalir');
});

test('varsayilan denemeler: yazan deneme yalniz write=true iken; her denemenin kimligi benzersiz; kullanici listesi dolu', () => {
  const a = H.defaultChecks({}, { write: true }).map(c => c.id), b = H.defaultChecks({}, { write: false }).map(c => c.id);
  assert.ok(a.includes('notes') && !b.includes('notes')); assert.equal(new Set(a).size, a.length);
  for (const k of ['voice_tr', 'voice_en', 'lang', 'llm', 'prompt', 'schedules', 'pc', 'wake']) assert.ok(b.includes(k), k);
  assert.ok(H.USER_CHECKS.length >= 10); for (const u of H.USER_CHECKS) assert.ok(u.how && u.expect, u.id);
});

test('baglanti: haftalik tur ve acilis, araç eylemi, uclar yalniz yerel, sayfa, betik canli kayda yazmaz', () => {
  const h = src('services/operator/health-scan.js'); assert.match(h, /out\.selftest = await \(deps\.selfTest \|\| selfTest\)/); assert.match(h, /else if \(selfTestDue\(\)\) selfTest\(/);
  assert.ok(H.TOOLS[0].parameters.properties.action.enum.includes('selftest'));
  const r = src('services/hud/routes-operator.js'); assert.match(r, /'\/api\/self-test\/run'[^\n]+\{ local: true \}/); assert.match(r, /'\/api\/self-test\/mark'[\s\S]+?\{ local: true \}/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'apps/hud/self-test.html')));
  const s = src('scripts/self-test.js'); assert.match(s, /selfTest\(\{ write: false \}\)/); assert.match(s, /H\.useStore\(/);
});
