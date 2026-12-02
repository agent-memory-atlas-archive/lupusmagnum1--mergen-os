// HUD durum metinleri: kill switch acikken planli isler "beklemede", dogrulanmamis yayinda "published / ready to publish / live" iddiasi yok.
// Yalnizca gosterim mantigi; scheduler/DB/onay/LLM/baglayiciya dokunulmaz. Tarayici gerekmez (saf fonksiyonlar + statik kontroller).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const H = require('../apps/hud/assets/hud-status.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const VERIFIED = { accountVerified: true, publishApproved: true };

test('kill switch: UP NEXT -> BLOCKED BY KILL SWITCH; planli isler beklemede / calistirilmadi', () => {
  assert.equal(H.upNextTitle(true), 'BLOCKED BY KILL SWITCH');
  assert.equal(H.upNextTitle(false), 'UP NEXT');
  assert.equal(H.upNextTitle(undefined), 'UP NEXT', 'bilinmeyen durumda engel iddiasi yok');
  assert.equal(H.upNextTitle('true'), 'UP NEXT', 'yalnizca boolean true');
  assert.deepEqual(H.jobStatus(true, 45), { text: 'held / not run', blocked: true });
  assert.deepEqual(H.jobStatus(false, 125), { text: 'in 2h 5m', blocked: false });
  assert.equal(H.dayProgress(true, 3, 9), 'KILL SWITCH · 9 HELD');
  assert.equal(H.dayProgress(false, 3, 9), '3/9 SLOTS PASSED', 'saat tabanli sayac calismayi iddia etmez');
  assert.equal(H.nextJobLine(true, 'Morning briefing', '09:00'), 'BLOCKED BY KILL SWITCH · Morning briefing · 09:00 — held / not run');
  assert.equal(H.nextJobLine(false, 'Morning briefing', '09:00'), 'Morning briefing · 09:00');
});

test('hazir icerik: dogrulama yoksa "ready for review"; yalnizca hesap + yayin onayi dogrulaninca "ready to publish"', () => {
  assert.equal(H.readinessText({ ready: 20, ideas: 3, pexels: true }), '20 videos ready for review');
  assert.equal(H.readinessText({ ready: 20, pexels: true, publish: { accountVerified: true } }), '20 videos ready for review', 'yalniz hesap yetmez');
  assert.equal(H.readinessText({ ready: 20, pexels: true, publish: { publishApproved: true } }), '20 videos ready for review', 'yalniz onay yetmez');
  assert.equal(H.readinessText({ ready: 20, pexels: true, publish: { accountVerified: 'true', publishApproved: 1 } }), '20 videos ready for review', 'yalniz boolean true');
  assert.equal(H.readinessText({ ready: 20, pexels: true, publish: VERIFIED }), '20 videos ready to publish');
  assert.equal(H.readinessText({ ready: 0, ideas: 4, pexels: true }), '4 ideas in queue');
  assert.equal(H.readinessText({ ready: 5, pexels: false }), 'Video engine: waiting for Pexels key');
});

test('onay kuyrugu ile inceleme bekleyen icerik karistirilmaz', () => {
  assert.equal(H.approvalsText(0), 'No pending approvals');
  assert.equal(H.approvalsText(2), '2 actions awaiting approval');
  assert.doesNotMatch(H.readinessText({ ready: 20, pexels: true }), /approval/i);
  assert.doesNotMatch(H.approvalsText(0), /review|ready/i);
  assert.match(read('index.html'), /Videos ready for review are not in the Approval Queue/);
});

test('icerik etiketleri ve YouTube/yayin ozetleri dogrulama olmadan yayin iddiasi tasimaz', () => {
  assert.equal(H.contentStatusLabel('ready'), 'READY FOR REVIEW');
  assert.equal(H.contentStatusLabel('published'), 'UPLOAD RECORD · UNVERIFIED');
  assert.equal(H.contentStatusLabel('ready', VERIFIED), 'READY TO PUBLISH');
  assert.equal(H.contentStatusLabel('published', VERIFIED), 'PUBLISHED');
  assert.deepEqual(H.youtubeLabel(true), { text: 'token saved · not verified', cls: 'r' });
  assert.deepEqual(H.youtubeLabel(false), { text: 'not connected', cls: 'r' });
  assert.deepEqual(H.youtubeLabel(true, VERIFIED), { text: 'connected', cls: 'g' });
  assert.equal(H.publishedText(7), '7 upload records (unverified)');
  assert.equal(H.publishedText(7, VERIFIED), '7 live');
  assert.equal(H.publishedText(0), '');
});

test('ornek ekran (mock): kill switch acik, 20 hazir video, onay kuyrugu 0 -> hicbir metinde yayin iddiasi yok', () => {
  const overview = { next: [{ name: 'Günlük Dikey Video Üretimi', next_run: '2026-10-02 07:00:00' }], pending: [], pexels: true, youtube: true, content: { ready: 20, idea: 2, published: 12 } };
  const guard = { killSwitch: true };
  const k = guard.killSwitch === true;
  const texts = [
    H.nextJobLine(k, overview.next[0].name, overview.next[0].next_run.slice(11, 16)),
    H.approvalsText(overview.pending.length),
    H.readinessText({ ready: overview.content.ready, ideas: overview.content.idea, pexels: overview.pexels, publish: overview.publish }),
    H.youtubeLabel(overview.youtube, overview.publish).text,
    H.publishedText(overview.content.published, overview.publish),
    ...['idea', 'rendering', 'ready', 'published', 'failed'].map(s => H.contentStatusLabel(s, overview.publish)),
    H.upNextTitle(k), H.jobStatus(k, 30).text, H.dayProgress(k, 4, 9),
  ];
  assert.ok(texts[0].startsWith('BLOCKED BY KILL SWITCH'));
  assert.equal(texts[2], '20 videos ready for review');
  assert.equal(texts[1], 'No pending approvals');
  for (const t of texts) assert.equal(H.hasPublishClaim(t), false, 'yayin iddiasi: ' + t);
  // Denetleyici gercek iddialari yakalar
  for (const t of ['20 videos ready to publish', '5 live', 'PUBLISHED', 'YAYINDA']) assert.equal(H.hasPublishClaim(t), true, t);
});

test('HUD sayfalari yardimciyi kullanir ve eski sabit iddialar kaldirildi', () => {
  const idx = read('index.html'); const mob = read('m.html'); const ops = read('operations.html');
  for (const [n, s] of [['index.html', idx], ['m.html', mob]]) assert.match(s, /<script src="\/assets\/hud-status\.js"><\/script>\s*<script src="\/assets\/hud-prefs\.js"><\/script>\s*<script src="\/assets\/hud-i18n\.js"><\/script>/, n);
  assert.doesNotMatch(idx, /videos ready to publish`/);
  assert.doesNotMatch(idx, /' LIVE · '/);
  assert.doesNotMatch(idx, /<\/b> live`/);
  assert.doesNotMatch(idx, /published:'YAYINDA'/);
  assert.doesNotMatch(idx, /'<span class="g">connected<\/span>'/);
  assert.doesNotMatch(ops, /\['Yayımlandı',p\.published\]/);
  assert.doesNotMatch(mob, /'HAZIR İÇERİK'/);
  // Kill switch ve zaman cizelgesi baglantilari
  assert.match(idx, /MSx\.upNextTitle\(killOn\)/); assert.match(idx, /MSx\.dayProgress\(killOn/); assert.match(idx, /MSx\.nextJobLine\(killOn/);
  assert.match(idx, /window\.MergenStatus\.HELD/); assert.match(mob, /MSx\.upNextTitle\(killOn\)/); assert.match(mob, /MSx\.jobStatus\(killOn/);
  // Inline scriptler gecerli JS
  const vm = require('vm');
  for (const [n, s] of [['index.html', idx], ['m.html', mob], ['operations.html', ops]]) for (const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(m[1]), n);
});

test('yalnizca gosterim: is mantigi dosyalari bu degisiklikte HUD yardimcisini kullanmaz', () => {
  for (const f of ['services/core/scheduler.js', 'services/core/guard.js', 'services/core/agent.js', 'services/hud-server.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /hud-status/, f);
  }
  assert.equal(H.upNextTitle.length, 1); // saf fonksiyon
});
