// Ilk 5 dakika (first-steps/1): saf liste kurulumu, uyandirma gunlugu okumasi, kapatma bayragi, yerel rotalar ve HUD baglantisi.
// Gecici DB ve bellek deposu; LLM, ag, arac veya onay YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const F = require('../services/operator/first-steps');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('liste: bes adim; tamamlanma yoklamadan; kurulum bitmeden ya da kapatilinca gosterilmez; hepsi bitince gizlenir', () => {
  const none = F.build({ onboardingDone: true });
  assert.deepEqual(none.steps.map(s => s.id), ['model', 'chat', 'note', 'approval', 'voice']); assert.equal(none.total, 5); assert.equal(none.done, 0); assert.equal(none.show, true);
  for (const s of none.steps) { assert.ok(s.label.tr && s.label.en, s.id); assert.ok(s.try || s.go || s.hint, s.id + ': ne yapilacagi soylenir'); }
  assert.equal(none.steps.find(s => s.id === 'model').go, '/llm'); assert.equal(none.readOnly, true);
  assert.equal(F.build({ onboardingDone: false }).show, false, 'kurulum sihirbazi once gelir'); assert.equal(F.build({ onboardingDone: true }, true).show, false, 'kapatildi');
  const some = F.build({ onboardingDone: true, llmReady: true, userMessages: 3, dailyItems: 0, approvalsSeen: 1, wake: false });
  assert.deepEqual(some.steps.filter(s => s.done).map(s => s.id), ['model', 'chat', 'approval']); assert.equal(some.done, 3); assert.equal(some.show, true);
  const all = F.build({ onboardingDone: true, llmReady: true, userMessages: 1, dailyItems: 2, approvalsSeen: 1, wake: true }); assert.equal(all.done, 5); assert.equal(all.show, false);
  assert.equal(F.build({ onboardingDone: true, llmReady: 'evet', userMessages: -1, wake: 'x' }).done, 0, 'olculemeyen deger yapildi sayilmaz');
});

test('uyandirma gunlugu: yalniz son bolum okunur; satir yoksa veya dosya yoksa false', () => {
  const f = path.join(tmp, 'wake-fs.log'); assert.equal(F.wakeSeen(f), false);
  fs.writeFileSync(f, 'Yerel STT hazir\n'); assert.equal(F.wakeSeen(f), false);
  fs.appendFileSync(f, 'x'.repeat(300 * 1024) + '\nUyandirma algilandi (kws)\n'); assert.equal(F.wakeSeen(f), true);
  fs.writeFileSync(f, 'Uyandirma algilandi (vosk)\n' + 'y'.repeat(300 * 1024)); assert.equal(F.wakeSeen(f), false, 'yalniz son 256 KB');
});

test('kapatma: yalniz bayrak yazar; durum kapatildi doner', () => {
  const mem = {}; F.useStore({ get: k => (k in mem ? JSON.parse(mem[k]) : null), put: (k, v) => { mem[k] = JSON.stringify(v); } });
  try { assert.equal(F.status().dismissed, false); const d = F.dismiss(); assert.equal(d.dismissed, true); assert.equal(d.show, false); assert.deepEqual(Object.keys(mem), [F.KEY]); assert.match(JSON.parse(mem[F.KEY]).at, /^\d{4}-/); }
  finally { F.useStore(null); }
});

test('baglanti: yerel rotalar; HUD sohbette gosterir, ornek cumleyi gondermez; modul arac/LLM/ag kullanmaz', () => {
  const routes = []; const router = { hud: { file() {} }, add(m, p, h, o = {}) { routes.push({ m, p, local: !!o.local }); return this; } }; require('../services/hud/routes-operator')(router);
  const r = p => routes.find(x => x.p === p); assert.deepEqual([r('/api/first-steps').m, r('/api/first-steps').local], ['GET', true]); assert.deepEqual([r('/api/first-steps/dismiss').m, r('/api/first-steps/dismiss').local], ['POST', true]);
  const js = src('services/operator/first-steps.js').replace(/^\s*\/\/.*$/gm, ''); for (const bad of ['fetch(', 'child_process', 'requestApproval', "require('../core/llm')", '.run(a']) assert.ok(!js.includes(bad), bad);
  const idx = src('apps/hud/index.html'); const fn = idx.slice(idx.indexOf('async function firstSteps()'), idx.indexOf('}catch(e){} }', idx.indexOf('async function firstSteps()')));
  assert.ok(fn.length > 100); assert.match(idx, /async function loadHistory\(\)\{\n  await syncMessages\(true\);\n  firstSteps\(\);/);   // 2026-10-23: gecmis syncMessages ile
  assert.match(fn, /input\.value=a\.dataset\.fsTry; input\.focus\(\);/); assert.doesNotMatch(fn, /send\(|\/command/, 'ornek cumle kendiliginden gonderilmez');
  assert.match(fn, /class="pend"/, 'mevcut baglanti stili; yeni renk yok');
});
