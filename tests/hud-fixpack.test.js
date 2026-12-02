// HUD vNext duzeltme paketi: Baglantilar tasmasi, gorunum modlari, orb guvenli alani, video galerisi, ikon butonlari,
// istemci tarafi bildirim paneli (sunucu push yok), imlec egimi ve Developer Pro paneli. Yalnizca statik/saf testler.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const I = require('../apps/hud/assets/hud-i18n.js');
const P = require('../apps/hud/assets/hud-prefs.js');
const S = require('../apps/hud/assets/hud-status.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// hud-vnext.js tarayici IIFE'si; saf yardimcilari kaynak dilimi olarak alip izole degerlendir
function slice(src, from, to) { const a = src.indexOf(from), b = src.indexOf(to, a); assert.ok(a >= 0 && b > a, 'dilim yok: ' + from); return src.slice(a, b); }
const VN = read('assets/hud-vnext.js');
const galleryRows = new Function(slice(VN, 'var VIDEO_STATUSES', 'function tileHtml') + 'return galleryRows;')();
const devPanelHtml = new Function('esc', 'T', slice(VN, 'function devRow', 'function placeDev') + 'return devPanelHtml;')(esc, s => s);

test('Baglantilar: amber durum etiketi ve uyarilar kart icinde sarilir, yatay tasma yok', () => {
  const h = read('integrations.html');
  assert.match(h, /\.card\{[^}]*min-width:0[^}]*overflow:hidden[^}]*overflow-wrap:anywhere/);
  assert.match(h, /\.ch\{[^}]*flex-wrap:wrap/);
  assert.match(h, /\.st\{[^}]*white-space:normal[^}]*max-width:100%/);
  assert.doesNotMatch(h.match(/\.st\{[^}]*\}/)[0], /nowrap/);
  assert.match(h, /\.warn\{[^}]*overflow-wrap:anywhere/);
  assert.match(h, /minmax\(min\(300px,100%\),1fr\)/);
});

test('gorunum modlari gorsel olarak ayrisir ve yalnizca HUD sinifidir', () => {
  const css = read('assets/hud-vnext.css');
  for (const v of ['focus', 'quiet', 'review']) assert.match(css, new RegExp('body\\.hx-v-' + v + ' \\.hx-viewtag'), v);
  assert.match(css, /body\.hx-v-focus section\[aria-label="Daily briefing"\]\{box-shadow/);
  assert.match(css, /body\.hx-v-quiet \.ticker\{display:none\}/);
  assert.match(css, /body\.hx-v-review section\[aria-label="Video studio"\]/);
  assert.match(P.DISPLAY_ONLY, /does not change scheduler, agents, trading or notifications/);
  // mod secimi sunucuya gitmez
  assert.doesNotMatch(strip(slice(VN, 'function renderModes', '\n  }\n')), /fetch\(/);
});

test('orb guvenli alani: cekirdek ust kenarda kirpilir ve ust bosluk birakir', () => {
  const css = read('assets/hud-vnext.css');
  assert.match(css, /\.core\{padding-top:var\(--hx-orb-gap,14px\)!important;clip-path:inset\(0 -60vw -60vh -60vw\)\}/);
  assert.match(css, /calc\(var\(--hx-orb-base,290px\) \* \(var\(--hx-orb-s\) - 1\)\)/);
  assert.match(VN, /function fitCore\(\)/);
});

test('video galerisi 6 kayitla sinirli degil; yalnizca oynatilabilir durumlar, yeni kayit once', () => {
  const content = [];
  for (let i = 1; i <= 30; i++) content.push({ id: i, title: 'Video ' + i, status: i % 5 === 0 ? 'failed' : i % 7 === 0 ? 'archived' : 'ready', ts: '2026-10-01 10:00' });
  content.push({ id: 31, title: 'Taslak', status: 'draft' });
  const g = galleryRows(content, { recent: [{ id: 29, qc: 88 }] });
  assert.equal(g.rows.length, 24); assert.equal(g.failed, 6);
  assert.equal(g.rows[0].id, 29); assert.equal(g.rows[0].qc, 88); assert.equal(g.rows[1].qc, null);
  assert.ok(!g.rows.some(r => r.status === 'failed' || r.status === 'draft'));
  assert.deepEqual(galleryRows(null, null), { rows: [], failed: 0 });
  // sayfalama + tembel kucuk resim; yalniz yerel thumb/file uclari
  assert.match(VN, /PAGE = 12/); assert.match(VN, /IntersectionObserver/); assert.match(VN, /'Load more'/);
  assert.match(VN, /loading="lazy"/); assert.match(VN, /src="\/api\/video\/' \+ encodeURIComponent\(r\.id\) \+ '\/thumb"/);
  assert.equal(S.contentStatus('archived').key, 'PAUSED'); assert.equal(S.contentStatusLabel('archived'), 'ARCHIVED');
});

test('video kontrolleri ikon butonu: aria-label + title + i18n', () => {
  assert.match(VN, /class="hx-ibtn"[^;]*title="' \+ esc\(T\(label\)\) \+ '" aria-label="' \+ esc\(T\(label\)\)/);
  assert.match(VN, /aria-hidden="true" focusable="false"/);
  for (const k of ['Play', 'Pause', 'Mute', 'Unmute', 'Close', 'Fullscreen', 'Load more']) {
    const row = I.ROWS.find(r => r[0] === k); assert.ok(row, 'katalogda yok: ' + k);
    assert.ok(row.every(Boolean), 'bos ceviri: ' + k);
  }
  assert.match(VN, /document\.fullscreenEnabled/);
});

test('zil: masaustu HUD sunucu push kullanmaz, tiklama yalnizca istemci panelini acar; telefonda push yalniz izin verilmisse', () => {
  for (const f of ['index.html', 'assets/hud-vnext.js']) {
    const s = read(f);
    assert.doesNotMatch(s, /\/api\/push/, f); assert.doesNotMatch(s, /Push module missing/i, f); assert.doesNotMatch(s, /pushManager/, f);
  }
  // m.html: telefona sunucu bildirimi (web-push; kullanici karari 2026-10-23). Abonelik yalniz tarayici izni verilmisken.
  const mp = read('m.html'); assert.doesNotMatch(mp, /Push module missing/i);
  for (const m of mp.matchAll(/subscribePush\(\);/g)) { const before = mp.slice(Math.max(0, m.index - 300), m.index); assert.ok(/granted|next === 'on'/.test(before), 'abonelik izin kosulunda'); }
  assert.match(VN, /\$\('pushBtn'\)\.onclick = function \(e\) \{ e\.stopPropagation\(\); togglePop\('hxNotify', this\); \}/);
  assert.match(read('index.html'), /id="pushBtn"[^>]*aria-label="Notifications"[^>]*aria-haspopup="dialog"/);
  // izin istegi yalniz acik butonda; m.html'de de tek cagri, canAskPermission korumasiyla
  const m = strip(read('m.html'));
  assert.equal((m.match(/requestPermission\(/g) || []).length, 1);
  // 2026-11-05 (telefon d): dugmeye basmak kullanici hareketi; 'bir kez soruldu' bayragi dugmeyi islevsiz birakiyordu. Izin yalniz dugme isleyicisinde sorulur.
  assert.match(m, /async function togglePushAction\(\) \{[\s\S]*?requestPermission/);
  for (const k of ['Not enabled', 'Enabled', 'Blocked by browser', 'Browser notifications unavailable', 'Enable browser notifications']) assert.ok(I.ROWS.some(r => r[0] === k), k);
});

test('bildirim izin durumlari: varsayilan / izinli / engelli / desteklenmiyor', () => {
  const off = P.sanitize({}), on = P.sanitize({ notify: 'on' });
  assert.equal(P.notifyState(off, 'default'), 'off');
  assert.equal(P.notifyState(on, 'granted'), 'on');
  assert.equal(P.notifyState(on, 'default'), 'pending');
  assert.equal(P.notifyState(on, 'denied'), 'blocked');
  assert.equal(P.notifyState(off, 'unsupported'), 'unsupported');
  assert.equal(P.canAskPermission(off, 'default'), true);
  assert.equal(P.canAskPermission(P.sanitize({ notifyAsked: true }), 'default'), false);
  assert.equal(P.canAskPermission(off, 'denied'), false);
  assert.equal(P.canAskPermission(off, 'granted'), false);
});

test('imlec egimi: en fazla ~11 derece, etki alani disinda notr, hareket kapaliyken devre disi', () => {
  const n = P.tiltFor(0, 0); assert.equal(n.active, true); assert.equal(n.rx, 0); assert.equal(n.ry, 0);
  for (const [x, y] of [[1, 0], [0, 1], [-1, -1], [2, 0.5], [0.3, -0.7]]) {
    const t = P.tiltFor(x, y); assert.ok(Math.abs(t.rx) <= 11 && Math.abs(t.ry) <= 11, JSON.stringify(t));
  }
  assert.equal(P.tiltFor(1, 0).ry, 11); assert.equal(P.tiltFor(0, 1).rx, -11);
  assert.deepEqual(P.tiltFor(3, 0), { active: false, rx: 0, ry: 0, lx: 0, ly: 0, ox: 0, oy: 0, gx: 50, gy: 35, go: 0 });
  assert.equal(P.tiltFor('x', NaN).rx, 0);
  assert.match(VN, /requestAnimationFrame/);
  assert.match(VN, /pointerType !== 'mouse'|pointerType === 'mouse'/);
  const css = read('assets/hud-vnext.css');
  assert.match(css, /#orb\{perspective:760px\}/);
  assert.match(css, /transition:transform \.42s/);
});

test('Developer Pro paneli: dogrulanabilir repo metadatasi veya durust yedek metin', () => {
  assert.match(devPanelHtml(null), /Developer metadata unavailable/);
  assert.match(devPanelHtml({}), /Developer metadata unavailable/);
  const h = devPanelHtml({ git: { branch: 'main', uncommitted: 3, head: 'abc1234', subject: 'fix: x' }, tests: { tests: 10, pass: 10, fail: 0 }, secrets: { repo: 0, scanned: 120 } });
  for (const s of ['Branch', 'main', 'dirty', '>3<', '10/10', '0 / 120', 'abc1234', 'No live coding signal']) assert.ok(h.includes(s), s);
  assert.doesNotMatch(h, /Editing code|is coding|writing code/i);
  const clean = devPanelHtml({ git: { branch: 'main', uncommitted: 0 } });
  assert.match(clean, /clean/); assert.match(clean, /Unavailable/);
  assert.match(devPanelHtml({ git: { branch: '<b>x' } }), /&lt;b&gt;x/);
  const css = read('assets/hud-vnext.css');
  for (const c of ['.hx-devgrid', '.hx-devring', '.cbtn.hx-dev-pill', '.hx-devpanel.hx-compact']) assert.ok(css.includes(c), c);
});
