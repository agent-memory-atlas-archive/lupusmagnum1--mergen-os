// Faz 1A / dilim 2 HUD: Ayarlar panelinde gercek, yalniz-acik-tiklamali Voice Preview satiri.
// Tarayici yok: sahte window (fetch/Audio/URL) ile; gercek ag, ses veya saglayici cagrisi yapilmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const SRC = read('assets/hud-voice-preview.js'); const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
const V = require('../apps/hud/assets/hud-voice-preview.js');
const I = require('../apps/hud/assets/hud-i18n.js');
const P = require('../services/voice/policy');
const tick = () => new Promise(r => setImmediate(r));

// DOM'suz kucuk taklit
const stubEl = () => { const attrs = {}; const kids = { '#hxVoiceBtn': { textContent: '', onclick: null, disabled: false, setAttribute: (k, v) => { attrs[k] = v; } }, '#hxVoiceState': { textContent: '' } }; return { innerHTML: '', kids, attrs, querySelector: s => kids[s] }; };
// Sahte tarayici ortami: istekler ve ses nesneleri kaydedilir
function fakeWin(o = {}) {
  const log = { fetch: [], audio: [], urls: [], revoked: [] };
  class FakeAudio { constructor(src) { this.src = src; this.paused = true; log.audio.push(this); } play() { this.paused = false; if (o.playFails) return Promise.reject(new Error('blocked')); if (o.autoEnd !== false) setTimeout(() => this.onended && this.onended(), o.playMs || 0); return Promise.resolve(); } pause() { this.paused = true; } }
  const win = { log, AbortController, Audio: FakeAudio, URL: { createObjectURL: () => { const u = 'blob:fake-' + log.urls.length; log.urls.push(u); return u; }, revokeObjectURL: u => log.revoked.push(u) },
    fetch: async (url, init = {}) => { log.fetch.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
      if (o.netDown) throw new TypeError('failed');
      if (url === '/api/voice-preview/status') return { ok: o.statusCode ? false : true, status: o.statusCode || 200, json: async () => (o.status || { available: true, code: 'VOICE_PROVIDER_AVAILABLE' }) };
      if (o.delay) await new Promise((res, rej) => { const t = setTimeout(res, o.delay); init.signal.addEventListener('abort', () => { clearTimeout(t); rej(new Error('aborted')); }, { once: true }); });
      if (o.tts) return { ok: false, status: o.tts.status, json: async () => o.tts.body };
      return { ok: true, status: 200, blob: async () => ({ size: 100 }) }; } };
  vm.runInNewContext(SRC, { window: win, setTimeout, Promise, AbortController, Error, JSON, String, module: undefined });
  return win;
}

test('kaynak: yalniz Mergen in kendi iki ucu; dis adres, tarayici sesi, indirme veya riskli kontrol yok', () => {
  assert.deepEqual([...new Set([...CODE.matchAll(/fetch\(([A-Z_]+)/g)].map(m => m[1]))].sort(), ['STATUS_URL', 'TTS_URL']);
  assert.equal(V.TTS_URL, '/api/tts'); assert.equal(V.STATUS_URL, '/api/voice-preview/status');
  assert.doesNotMatch(CODE, /https?:\/\/|speechSynthesis|XMLHttpRequest|sendBeacon|WebSocket|bing|microsoft|speech.platform|download|localStorage|indexedDB|a\.href|\.click\(\)/i, 'dis adres/tarayici sesi/indirme/kalici saklama yok');
  assert.equal((CODE.match(/<button/g) || []).length, 1, 'tek kontrol: Preview');
  assert.equal(V.NOTICE, 'Preview only — not available for export, publishing, workflows, or automation.'); assert.equal(V.UNAVAILABLE, 'Voice provider unavailable.');
  assert.ok(V.SAMPLE.length < 120 && /^[\x20-\x7e]+$/.test(V.SAMPLE), 'kisa, sabit Ingilizce ornek metin');
});

test('ortam yoksa (fetch/Audio yok) dugme devre disi ve aciklamali; tek dugme Preview', () => {
  const el = stubEl(); const r = V.render(el, {});
  assert.deepEqual(r, { enabled: false, controller: null, real: false });
  assert.match(el.innerHTML, /<button type="button" class="hx-btn" id="hxVoiceBtn" disabled aria-disabled="true" title="No approved voice provider is connected\. Preview is disabled\.">Preview<\/button>/);
  assert.match(el.innerHTML, /id="hxVoiceNote" style="width:0;min-width:100%">Preview only — not available for export, publishing, workflows, or automation\.<\/div>/);
  assert.deepEqual([...el.innerHTML.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(m => m[1]), ['Preview'], 'export/publish/schedule/batch/promote yok');
  const x = stubEl(); V.render(x, { T: s => s + '<b>' }); assert.doesNotMatch(x.innerHTML, /<b>/); assert.match(x.innerHTML, /&lt;b&gt;/);
});

test('gercek mod: panel acilinca yalniz durum GET i; sentez YALNIZCA tiklamayla; ses gecici ve oynatma bitince temizlenir', async () => {
  const w = fakeWin(); const el = stubEl(); const r = w.MergenVoicePreview.render(el, {});
  assert.equal(r.enabled, true); assert.equal(r.real, true); assert.doesNotMatch(el.innerHTML, /disabled/); assert.match(el.innerHTML, /Checking voice provider…/);
  await r.status; assert.deepEqual(w.log.fetch.map(f => f.method + ' ' + f.url), ['GET /api/voice-preview/status'], 'acilista sentez/ses istegi yok'); assert.equal(w.log.audio.length, 0);
  assert.equal(el.kids['#hxVoiceState'].textContent, 'Voice provider ready.');
  el.kids['#hxVoiceBtn'].onclick(); while (r.controller.busy()) await tick(); await tick();
  assert.deepEqual(w.log.fetch.map(f => f.method + ' ' + f.url), ['GET /api/voice-preview/status', 'POST /api/tts']);
  assert.deepEqual(w.log.fetch[1].body, { text: V.SAMPLE, locale: 'en-US', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true }, 'acik niyet + onizleme baglami; saglayici/oturum istemciden gonderilmez');
  assert.equal(w.log.audio.length, 1); assert.equal(w.log.audio[0].src, 'blob:fake-0'); assert.deepEqual(w.log.revoked, ['blob:fake-0'], 'oynatma bitince blob URL iptal edildi');
  assert.equal(r.controller.state(), 'completed'); assert.equal(el.kids['#hxVoiceState'].textContent, 'Completed'); assert.equal(el.kids['#hxVoiceBtn'].textContent, 'Preview');
});

test('saglayici kapali / politika reddi / eski sunucu: fail-closed mesaj; yedek istek yok', async () => {
  // Durum: kapali -> "Voice provider unavailable."; tiklama -> 503 -> ayni mesaj; baska adrese istek yok
  let w = fakeWin({ status: { available: false, code: 'VOICE_TRANSPORT_NOT_CONNECTED' }, tts: { status: 503, body: { code: 'VOICE_TRANSPORT_NOT_CONNECTED', error: 'Voice provider unavailable.' } } }); let el = stubEl(); let r = w.MergenVoicePreview.render(el, {}); await r.status;
  assert.equal(el.kids['#hxVoiceState'].textContent, 'Voice provider unavailable.');
  el.kids['#hxVoiceBtn'].onclick(); while (r.controller.busy()) await tick();
  assert.equal(r.controller.state(), 'failed'); assert.equal(el.kids['#hxVoiceState'].textContent, 'Voice provider unavailable.'); assert.equal(w.log.audio.length, 0);
  assert.deepEqual([...new Set(w.log.fetch.map(f => f.url))].sort(), ['/api/tts', '/api/voice-preview/status'], 'edge/tarayici yedegine istek yok'); assert.equal(w.log.fetch.filter(f => f.url === '/api/tts').length, 1, 'yeniden deneme yok');
  // Politika reddi kodu kullaniciya cevrilir
  for (const [code, msg] of [['EDGE_TTS_PREVIEW_NOT_ENABLED', 'This voice is not enabled for preview.'], ['VOICE_LOCALE_NOT_SUPPORTED', 'Voice preview is not available for this language yet.'], ['VOICE_PREVIEW_TIMEOUT', 'The voice preview timed out.'], ['VOICE_MODEL_UNVERIFIED', 'The local voice model could not be verified.'], ['VOICE_CONTEXT_REQUIRED', 'A known usage context is required.']]) {
    w = fakeWin({ tts: { status: 403, body: { code } } }); el = stubEl(); r = w.MergenVoicePreview.render(el, { status: false }); el.kids['#hxVoiceBtn'].onclick(); while (r.controller.busy()) await tick(); assert.equal(el.kids['#hxVoiceState'].textContent, msg, code); }
  // Ag hatasi
  w = fakeWin({ netDown: true }); el = stubEl(); r = w.MergenVoicePreview.render(el, {}); await r.status; assert.equal(el.kids['#hxVoiceState'].textContent, 'Voice provider unavailable.');
  el.kids['#hxVoiceBtn'].onclick(); while (r.controller.busy()) await tick(); assert.equal(el.kids['#hxVoiceState'].textContent, 'Voice provider unavailable.');
  // Yeniden baslatilmamis sunucu (durum ucu 404): dugme devre disi + durust aciklama
  w = fakeWin({ statusCode: 404 }); el = stubEl(); r = w.MergenVoicePreview.render(el, {}); await r.status;
  assert.equal(el.kids['#hxVoiceBtn'].disabled, true); assert.equal(el.attrs['aria-disabled'], 'true'); assert.equal(el.kids['#hxVoiceState'].textContent, 'Voice preview activates after the next Mergen restart.');
});

test('iptal: transporttan once istek yok; hazirlikta fetch kesilir; oynatmada ses durur ve blob temizlenir; niyet yoksa baslamaz', async () => {
  let w = fakeWin(); let c = w.MergenVoicePreview.createController(w.MergenVoicePreview.httpAdapter(w), () => {});
  assert.equal(await c.start(), 'blocked'); assert.equal(await c.start(false), 'blocked'); assert.equal(w.log.fetch.length, 0, 'acik niyet olmadan istek yok');
  const p0 = c.start(true); assert.equal(c.cancel(), true); assert.equal(await p0, 'cancelled'); assert.equal(w.log.fetch.length, 0, 'transporttan once iptal: istek yok');
  w = fakeWin({ delay: 300 }); c = w.MergenVoicePreview.createController(w.MergenVoicePreview.httpAdapter(w), () => {}); const p1 = c.start(true); while (c.state() !== 'preparing' || !w.log.fetch.length) await tick(); const t0 = Date.now(); c.cancel();
  assert.equal(await p1, 'cancelled'); assert.ok(Date.now() - t0 < 200); assert.equal(w.log.audio.length, 0);
  w = fakeWin({ autoEnd: false }); c = w.MergenVoicePreview.createController(w.MergenVoicePreview.httpAdapter(w), () => {}); const p2 = c.start(true); while (c.state() !== 'playing' || !w.log.audio.length) await tick(); c.cancel();
  assert.equal(await p2, 'cancelled'); assert.equal(w.log.audio[0].paused, true); assert.deepEqual(w.log.revoked, ['blob:fake-0'], 'iptalde gecici ses temizlendi');
  // Oynatma hatasi -> failed + temizlik; sonra yeniden baslatilabilir
  w = fakeWin({ playFails: true }); c = w.MergenVoicePreview.createController(w.MergenVoicePreview.httpAdapter(w), () => {}); assert.equal(await c.start(true), 'failed'); assert.deepEqual(w.log.revoked, ['blob:fake-0']); assert.equal(c.busy(), false);
  // Yeni tiklama oncekini iptal eder
  w = fakeWin({ delay: 60 }); c = w.MergenVoicePreview.createController(w.MergenVoicePreview.httpAdapter(w), () => {}); const a = c.start(true); await tick(); const b = c.start(true); assert.equal(await a, 'cancelled'); assert.equal(await b, 'completed');
});

test('test adaptoru enjekte edilirse (yalniz harness) sahte akis; uretim kodu bunu kendisi kurmaz', async () => {
  const calls = []; const ad = { prepare: async () => { calls.push('prepare'); }, play: async () => { calls.push('play'); } };
  const el = stubEl(); const r = V.render(el, { adapter: ad }); assert.equal(r.enabled, true); assert.equal(r.real, false); assert.match(el.innerHTML, /Test adapter — no audio, no network\./);
  el.kids['#hxVoiceBtn'].onclick(); while (r.controller.busy()) await tick(); assert.deepEqual(calls, ['prepare', 'play']); assert.match(el.kids['#hxVoiceState'].textContent, /^Completed · Test adapter/);
  const IDX = read('index.html'), VN = read('assets/hud-vnext.js');
  assert.doesNotMatch(VN, /__MERGEN_VOICE_TEST_ADAPTER__/); assert.doesNotMatch(IDX, /__MERGEN_VOICE_TEST_ADAPTER__/);
});

test('baglanti ve metinler: betik yuklenir, Ayarlar satiri cizilir; i18n tam; istemci metinleri sunucu politika mesajlariyla ayni', () => {
  const IDX = read('index.html'), VN = read('assets/hud-vnext.js');
  assert.match(IDX, /<script src="\/assets\/hud-voice-preview\.js"><\/script>\n<script src="\/assets\/hud-vnext\.js"><\/script>\n<\/body>/);
  assert.match(VN, /<div id="hxVoiceRepliesRow"><\/div><div id="hxVoiceRow"><\/div><\/div><\/details>' \+/); assert.match(VN, /if \(window\.MergenVoicePreview\) window\.MergenVoicePreview\.render\(\$\('hxVoiceRow'\), \{ T: T, esc: esc \}\);/);
  assert.match(VN.slice(VN.indexOf('function renderSettings()'), VN.indexOf('function togglePop(')), /MergenVoicePreview\.render/, 'yalniz Ayarlar paneli acildiginda cizilir (sayfa acilisinda degil)');
  for (const k of [V.NOTICE, V.DISABLED, V.UNAVAILABLE, V.READY, V.CHECKING, V.RESTART, V.TEST_NOTE, 'Voice preview', 'Preview', 'Cancel', 'Voice request blocked.', 'Automatic voice replies are off. Use Read aloud for a short preview.', ...Object.values(V.STATE_LABEL), ...Object.values(V.REASONS)]) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row && row.length === 12 && row.every(Boolean), k); }
  for (const [code, msg] of Object.entries(V.REASONS)) assert.equal(P.REASON_MESSAGES[code], msg, code);
  for (const code of ['VOICE_CONTEXT_REQUIRED', 'VOICE_EXPLICIT_USER_INTENT_REQUIRED', 'VOICE_INTERACTIVE_SESSION_REQUIRED', 'EDGE_TTS_PREVIEW_ONLY', 'EDGE_TTS_EXPORT_BLOCKED', 'EDGE_TTS_PUBLISH_BLOCKED', 'EDGE_TTS_WORKFLOW_BLOCKED', 'EDGE_TTS_BACKGROUND_BLOCKED', 'EDGE_TTS_BATCH_BLOCKED', 'EDGE_TTS_PERSISTENCE_BLOCKED', 'EDGE_TTS_PREVIEW_NOT_ENABLED', 'VOICE_PROVIDER_NOT_APPROVED', 'VOICE_TRANSPORT_NOT_CONNECTED', 'VOICE_PREVIEW_TIMEOUT']) { assert.ok(V.REASONS[code], code); assert.ok(P.REASON_MESSAGES[code], code); }
  for (const v of Object.values(V.REASONS)) assert.doesNotMatch(v, /127\.0\.0\.1|8769|kokoro|edge|https?:|token|key/i, 'mesajlar uc nokta/saglayici ayrintisi icermez');
  assert.equal(V.reasonText('UNKNOWN'), 'Voice request blocked.'); assert.equal(I.dir('ar'), 'rtl'); assert.equal(I.t('Voice provider unavailable.', 'ar'), 'مزوّد الصوت غير متاح.');
});
