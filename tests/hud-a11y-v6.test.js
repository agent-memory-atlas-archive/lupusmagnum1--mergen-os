// V6: sade dil (ham hata kodu yerine cumle) ve Erisilebilirlik anahtarlari (varsayilan kapali; hepsi birden; katalog ve sesle).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../apps/hud/assets/hud-a11y.js');
const P = require('../apps/hud/assets/hud-prefs.js');
const C = require('../services/core/settings-catalog');
const ROOT = path.join(__dirname, '..');
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const CODE = /\b[A-Z][A-Z0-9]+(_[A-Z0-9]+)+\b/;

test('sade dil: kod yerine ne oldu + ne yapabilirsiniz; kodsuz metin aynen', () => {
  assert.equal(A.plain('KILL_SWITCH_ACTIVE', 'tr'), 'Acil durdurma açık; Mergen şu an hiçbir iş yapmıyor. Güvenlik sayfasından kapatabilirsiniz.');
  assert.match(A.plain('HATA: GUIDE_UNKNOWN', 'en'), /^That guide was not found\./);
  assert.equal(A.plain('SUGGESTION_NOT_FOUND: Bu öneri artık yok.', 'tr'), 'Bu öneri artık yok. Listeyi yenileyip yeniden deneyin.', 'koddan sonraki Turkce aciklama korunur');
  assert.match(A.plain('HTTP 503', 'tr'), /sorun yaşadı/); assert.match(A.plain('Failed to fetch', 'en'), /^Could not reach Mergen\./);
  assert.match(A.plain('THEME_INVALID', 'en'), /not valid/); assert.match(A.plain('STT_FIX_FULL', 'tr'), /sınır/);
  assert.equal(A.plain('Approved', 'tr'), 'Approved'); assert.equal(A.plain('', 'tr'), '');
  for (const l of ['de', 'ja', 'zh-CN']) assert.match(A.plain('JOB_CANCELLED', l), /^The job was cancelled\./, 'diger diller Ingilizceye duser');
  // gercek kodlarin hicbiri cumlede ham kalmaz
  for (const c of ['KILL_SWITCH_ACTIVE', 'TEST_MODE', 'JOBS_QUEUE_FULL', 'VOICE_STYLE_NOT_INSTALLED', 'YOUTUBE_PUBLIC_PUBLISH_BLOCKED', 'WATCH_NOT_ACTIVE', 'STUDIO_RENDER_FAILED', 'VOICE_CACHE_EXPIRED'])
    for (const l of ['tr', 'en']) assert.doesNotMatch(A.plain(c, l), CODE, c + ' ' + l);
});

test('erisilebilirlik: varsayilan kapali, hepsi birden acilir/kapanir, sure uc kat', () => {
  const mem = { d: {}, getItem(k) { return this.d[k] || null; }, setItem(k, v) { this.d[k] = v; } };
  const p0 = P.load(mem); for (const k of ['a11yResults', 'a11yNarrate', 'a11yLonger', 'a11yAll']) assert.equal(p0[k], false, k);
  let p = P.set('a11yAll', true, mem); assert.deepEqual([p.a11yResults, p.a11yNarrate, p.a11yLonger, p.motion], [true, true, true, 'reduced']);
  p = P.set('a11yAll', false, mem); assert.deepEqual([p.a11yResults, p.a11yNarrate, p.a11yLonger, p.motion], [false, false, false, null]);
  P.set('motion', 'off', mem); p = P.set('a11yAll', false, mem); assert.equal(p.motion, 'off', 'kullanicinin kendi hareket secimi korunur');
  assert.equal(A.msFor(2600, { a11yLonger: true }), 7800); assert.equal(A.msFor(2600, {}), 2600);
  assert.equal(A.resultLine({ status: 'ok', text: '#12 image_generate · 3 dk' }, 'tr'), 'İş bitti: image generate, 3 dk.');
  assert.equal(A.resultLine({ status: 'fail', text: '' }, 'en'), 'Job failed.');
});

test('erisilebilirlik: katalogda ayri grup, sesle/yaziyla tanınir', () => {
  const g = C.catalog({}, 'tr').find(x => x.group === 'a11y'); assert.ok(g); assert.equal(g.label, 'Erişilebilirlik');
  assert.deepEqual(g.items.map(i => i.id).sort(), ['hud.a11y.all', 'hud.a11y.easy', 'hud.a11y.longer', 'hud.a11y.narrate', 'hud.a11y.results', 'hud.motion']);
  assert.deepEqual(C.match('erişilebilirliği aç'), { id: 'hud.a11y.all', value: true, question: false });
  assert.equal(C.match('sesli sonuçları aç').id, 'hud.a11y.results'); assert.equal(C.match('ekranı sesli anlatmayı kapat').value, false);
  assert.equal(C.match('accessibility on').id, 'hud.a11y.all'); assert.equal(C.match('sesi aç'), null);
  const r = C.apply('hud.a11y.narrate', true, { via: 'hud' }); assert.equal(r.ok, true); assert.deepEqual(r.client, { pref: 'a11yNarrate', value: true });
  assert.equal(C.apply('hud.a11y.narrate', 'evet', { via: 'hud' }).ok, false);
});

test('baglanti: HUD kancalari ve alt sayfalar', () => {
  const h = src('apps/hud/index.html');
  assert.match(h, /<script src="\/assets\/hud-settings\.js"><\/script>\n<script src="\/assets\/hud-a11y\.js"><\/script>\n<script src="\/assets\/hud-keys\.js">/);
  assert.match(h, /MergenA11y\.say\(t\)/); assert.match(h, /a11yMs\(90000\)/); assert.match(h, /MergenA11y\.page\(t\)/);
  assert.match(src('apps/hud/assets/hud-jobs.js'), /MergenA11y\.result\(m\)/);
  assert.match(src('apps/hud/assets/hud-vnext.js'), /MergenA11y\.onEvent\(ev, data\)/);
  assert.match(src('apps/hud/assets/hud-surface.js'), /'\/assets\/hud-a11y\.js'/);
  assert.match(src('apps/hud/settings.html'), /ORDER=\['connections','models','safety','look','a11y','work'\]/);
  const a = src('apps/hud/assets/hud-a11y.js'); assert.match(a, /\/api\/quiet-hours/, 'sesli sonuc sessiz saatlere uyar'); assert.doesNotMatch(a, /\/api\/approvals/, 'onay vermez');
});

test('V5 kolay okuma: varsayilan kapali, hepsi birden acar, her sayfada data-easy, renk yazilmaz, sesle acilir', () => {
  const P = require('../apps/hud/assets/hud-prefs.js'); const mem = (() => { let v = null; return { getItem: () => v, setItem: (k, x) => { v = x; } }; })();
  assert.equal(P.load(mem).a11yEasy, false); assert.equal(P.set('a11yAll', true, mem).a11yEasy, true); assert.equal(P.set('a11yAll', false, mem).a11yEasy, false);
  const fs = require('fs'), path = require('path'), R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(R('apps/hud/assets/hud-theme.js'), /p\.a11yEasy === true\) html\.setAttribute\('data-easy', '1'\); else html\.removeAttribute\('data-easy'\)/);
  for (const f of ['apps/hud/assets/hud-theme.css', 'apps/hud/assets/hud-vnext.css']) { const c = R(f), i = c.indexOf('V5 kolay okuma'); assert.ok(i > 0, f); assert.doesNotMatch(c.slice(i), /#[0-9a-fA-F]{3,8}\b|rgba?\(\d/, f + ': sabit renk yok'); }
  const C = require('../services/core/settings-catalog');
  for (const [t, v] of [['yazıları büyüt', true], ['kolay okumayı kapat', false], ['yazıları küçült', false], ['turn on easy reading', true]]) { const m = C.match(t); assert.equal(m.id, 'hud.a11y.easy', t); assert.equal(m.value, v, t); }
});
