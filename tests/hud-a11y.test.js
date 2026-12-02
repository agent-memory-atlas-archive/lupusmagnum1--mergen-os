// Ekran okuyucu ve klavye (V4, docs/ARAYUZ-SADELESTIRME-PLANI.md §10) ve sayfa iskeleti kiti (U2 §6).
// Statik denetim: adsiz dugme, etiketsiz alan, basliksiz/bolgesiz sayfa kalmaz. Saf yardimcilar Node'da denenir; ag ve DOM yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SF = require('../apps/hud/assets/hud-surface.js');
const I = require('../apps/hud/assets/hud-i18n.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const PAGES = fs.readdirSync(HUD).filter(f => f.endsWith('.html'));
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
// Tam ekran/ozel yuzeyler: gorsel baslik yerine kendi duzeni (duvar kagidi, telefon, uzamsal gorunum, ana HUD)
const NO_H1 = ['index.html', 'm.html', 'spatial.html', 'wallpaper.html'];
const NO_MAIN = ['m.html', 'spatial.html'];
const named = a => /\baria-label=|\baria-labelledby=|\btitle=/.test(a);

test('her HUD sayfasi: dil, baslik, ana bolge ve h1', () => {
  assert.ok(PAGES.length >= 40);
  for (const f of PAGES) {
    const s = read(f);
    assert.match(s, /<html[^>]*\blang="/, f + ': lang');
    assert.match(s, /<title>[^<]+<\/title>/, f + ': title');
    if (!NO_MAIN.includes(f)) assert.match(s, /<main[\s>]|role="main"/, f + ': ana bolge (main)');
    if (!NO_H1.includes(f)) assert.match(s, /<h1[\s>]/, f + ': h1');
  }
});

test('adsiz dugme kalmaz: yalniz simgeli dugmenin adi var; bos dugmeyi sayfa betigi doldurur', () => {
  for (const f of PAGES) {
    const s = read(f), runtime = s.includes('/assets/hud-surface.js');
    for (const m of s.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
      const a = m[1], inner = m[2].replace(/<[^>]+>/g, '').trim();
      if (named(a) || /\$\{|'\+/.test(m[0])) continue;
      if (!inner) { const id = (a.match(/\bid="([^"]+)"/) || [])[1]; assert.ok(id && s.split(id).length > 2, f + ': bos dugme ve betik doldurmuyor: ' + m[0].slice(0, 80)); continue; }
      if (/^[^\p{L}\p{N}]{1,3}$/u.test(inner)) assert.ok(runtime && SF.iconName(inner), f + ': simgeli dugmenin adi yok: ' + m[0].slice(0, 80));
    }
  }
});

test('etiketsiz alan kalmaz: label, aria adi, title ya da yer tutucu', () => {
  for (const f of PAGES) {
    const s = read(f), fors = new Set([...s.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map(m => m[1]));
    for (const m of s.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
      const a = m[2]; if (/type="(hidden|submit|button)"/.test(a) || named(a) || /\bplaceholder=/.test(a)) continue;
      const id = (a.match(/\bid="([^"]+)"/) || [])[1]; if (id && fors.has(id)) continue;
      const before = s.slice(Math.max(0, m.index - 400), m.index); if (before.lastIndexOf('<label') > before.lastIndexOf('</label>')) continue;
      assert.fail(f + ': etiketsiz alan: ' + m[0].slice(0, 90));
    }
  }
  const w = read('welcome.html'); assert.match(w, /<label for="name">What should Mergen call you\?<\/label><input id="name"/);
  const h = read('index.html');
  assert.match(h, /id="gLocal" role="switch" aria-checked="false" aria-labelledby="gLocalL"/);
  assert.match(h, /setAttribute\('aria-checked',g\.localOnly\?'true':'false'\)/, 'anahtar durumu okunur');
  assert.match(h, /<input\b[^>]*\bid="scrText"[^>]*\baria-label="Active window input text"/, 'scrText aria-label var');
  assert.match(h, /<input\b[^>]*\bid="hxPalIn"[^>]*\baria-label="Command palette input"/, 'hxPalIn aria-label var');
});

test('saf yardimcilar: simge adi, alan adi, sonuc karti modeli (yalniz yerel adres)', () => {
  assert.equal(SF.iconName('✕'), 'Close'); assert.equal(SF.iconName(' ⌫ '), 'Delete last character'); assert.equal(SF.iconName('Save'), ''); assert.equal(SF.iconName(''), '');
  assert.equal(SF.fieldName({ placeholder: ' Konu ' }), 'Konu'); assert.equal(SF.fieldName({ near: ' Work\n starts ' }), 'Work starts');
  assert.equal(SF.fieldName({ near: 'x'.repeat(61) }), '', 'uzun metin ad olmaz'); assert.equal(SF.fieldName({}), '');
  assert.deepEqual(SF.resultModel({ title: 'T', ok: false, href: '/store#x' }), { status: 'fail', title: 'T', text: '', href: '/store#x', link: 'Open' });
  assert.equal(SF.resultModel({ status: 'waiting' }).status, 'wait'); assert.equal(SF.resultModel({}).status, 'ok');
  for (const bad of ['https://x.example/', '//x.example', 'javascript:alert(1)', '/a b', '/../x']) assert.equal(SF.resultModel({ href: bad }).href, null, bad);
  // Simge adlari 12 dilde katalogda
  for (const k of new Set(Object.values(SF.SYMBOLS))) for (const l of I.LANGS) if (l !== 'en') assert.notEqual(I.t(k, l), k, k + ' ' + l);
});

test('ekran okuyucu katmani: yalniz aria adi ekler, var olan adi degistirmez, ag yok; kit siniflari tanimli', () => {
  const js = read('assets/hud-surface.js');
  const layer = js.slice(js.indexOf('// Ekran okuyucu katmani'), js.indexOf("if (!isEmbed(root.location && root.location.search)) return;"));
  assert.ok(layer.length > 500, 'katman bagimsiz sayfada da calisir (embed denetiminden once)');
  assert.match(layer, /if \(hasName\(f\)\) continue;/); assert.match(layer, /if \(hasName\(b\)\) continue;/);
  const sets = [...layer.matchAll(/setAttribute\('([\w-]+)'/g)].map(m => m[1]);
  assert.deepEqual([...new Set(sets)].sort(), ['aria-label', 'aria-live', 'role']);
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
  assert.match(layer, /r\.setAttribute\('role', urgent \? 'alert' : 'status'\)/);
  const css = read('assets/hud-surface.css');
  for (const c of ['hx-sr', 'hx-list', 'hx-list-h', 'hx-row', 'hx-toggle', 'hx-empty', 'hx-result']) assert.match(css, new RegExp('\\.' + c + '\\{'), c);
  assert.match(css, /\.hx-toggle\[aria-checked="true"\]/, 'anahtar durumu aria-checked ile');
  assert.match(css, /:where\(\.hx-row,\.hx-toggle,\.hx-rx\):focus-visible\{outline:2px solid var\(--cy\)/, 'odak halkasi belirtec renginde');
});

test('B8/B9 sonuc karti: biten is, test-duzelt dongusu ve skill uyarlama gorunur sonuc birakir', () => {
  const J = require('../apps/hud/assets/hud-jobs.js');
  const seen = J.idsOf({ running: [{ id: 4 }], queued: [{ id: 5 }] }); assert.deepEqual(seen, { 4: 1, 5: 1 });
  const st = { recent: [{ id: 4, tool: 'video_studio_render', status: 'done', sec: 75 }, { id: 2, tool: 'x', status: 'failed', sec: 1 }, { id: 5, tool: 'image_generate', status: 'cancelled', sec: 3 }] };
  assert.deepEqual(J.finished(seen, st).map(r => r.id), [4, 5], 'sayfa acilmadan once biten eski is kart olmaz');
  assert.deepEqual(J.finished({}, st), []);
  assert.deepEqual(J.resultFor(st.recent[0]), { status: 'ok', title: 'Job finished', text: '#4 video_studio_render · 1m 15s' });
  assert.equal(J.resultFor(st.recent[1]).status, 'fail'); assert.equal(J.resultFor(st.recent[2]).title, 'Job cancelled');
  const jobs = read('assets/hud-jobs.js');
  assert.match(jobs, /c\.setAttribute\('role', m\.status === 'fail' \? 'alert' : 'status'\)/); assert.match(jobs, /x\.setAttribute\('aria-label', T\('Close'\)\)/);
  assert.match(jobs, /finished\(seen, st\)\.forEach\(function \(r\) \{ result\(resultFor\(r, T\)\); \}\); seen = idsOf\(st\);/);
  const vn = read('assets/hud-vnext.js');
  assert.match(vn, /if \(LT && window\.MergenJobs && window\.MergenJobs\.result\) window\.MergenJobs\.result\(/, 'dongu bitince kart');
  for (const s of ['passed', 'gave_up', 'no_fix', 'error', 'stopped']) assert.match(vn, new RegExp(s + ": \\['(ok|fail|wait)'"), s);
  const store = read('store.html');
  assert.match(store, /MergenSurface\.result\(\{status:r\.sent\?'ok':'failed',title:'Sonuç'/);
  assert.match(store, /busy\(true\); const iv=setInterval/); assert.match(store, /finally\{ clearInterval\(iv\); \$\('lsAd'\)\.disabled=false; busy\(false\); \}/);
  for (const k of ['Result', 'Job finished', 'Job failed', 'Job cancelled', 'Test-fix loop: tests pass', 'Test-fix loop stopped', 'Details are in the Developer view.']) assert.notEqual(I.t(k, 'tr'), k, k);
});

test('U2 /llm: kalici secim ve saglayicilar kit satirlarinda; kimlikler ve isleyiciler ayni', () => {
  const h = read('llm.html');
  assert.match(h, /\$\('cfg'\)\.innerHTML=`<ul class="hx-list">/); assert.match(h, /\$\('sel'\)\.innerHTML=PV\.length\?`<ul class="hx-list">/);
  for (const id of ['cDef', 'cHr', 'cSe', 'cFb']) assert.match(h, new RegExp('<label for="' + id + '">'), id);
  for (const a of ['data-m=', 'data-p=', 'data-t=', 'id="cHrModel"', 'id="cSave"', 'id="cReset"']) assert.ok(h.includes(a), a);
  assert.match(h, /<span class="hx-ic" aria-hidden="true">/, 'durum isareti okunmaz; durum metin olarak okunur');
  assert.doesNotMatch(h, /<th>Sağlayıcı<\/th><th>Tür<\/th>/, 'eski bes sutunlu tablo yok');
  I.addPairs(require('../apps/hud/assets/hud-i18n-pages.js'));
  for (const k of ['Zor görev', 'Hassas içerik (yalnız yerel)', 'Dene', 'eksik']) assert.notEqual(I.t(k, 'en'), k, k);
});

test('U3 /settings: tek Ayarlar sayfasi katalogdan cizer, yalniz mevcut uclari kullanir; tepside ve aramada', () => {
  const h = read('settings.html'); const js = h.slice(h.indexOf('<script>\n// U3'), h.indexOf('</script><script src="/assets/hud-guide.js">'));
  const urls = [...js.matchAll(/fetch\('([^'?]+)/g)].map(m => m[1]).sort();
  assert.deepEqual([...new Set(urls)], ['/api/settings/catalog', '/api/settings/set', '/api/setup/overview'], 'yeni uc yok');
  assert.match(js, /r&&r\.error==='NEEDS_CONFIRM'/, 'riskli ayar onay penceresi ister'); assert.match(js, /MergenDialog\.confirm\(/);
  assert.match(js, /p\.setPref\(r\.client\.pref,r\.client\.value\)/, 'gorunum tercihi ana HUD uzerinden'); assert.match(js, /MergenPrefs\.set\(r\.client\.pref,r\.client\.value\)/, 'gomulu degilse set (V6: a11yAll hepsini birden)');
  assert.doesNotMatch(js, /localStorage\.setItem|innerHTML=[^;]*\$\{i\.label\}/, 'ikinci tercih kaydi yok; etiketler kacisli');
  assert.match(js, /role="switch" aria-checked="\$\{on\}" aria-labelledby="\$\{id\}"/, 'anahtar ekran okuyucuda adli ve durumlu');
  assert.match(h, /<script src="\/assets\/hud-prefs\.js"><\/script>/);
  assert.match(read('../../services/hud/routes-settings.js'), /\.add\('GET', '\/settings', \(\{ res \}\) => hud\.file\(res, path\.join\(HUD_DIR, 'settings\.html'\)\)\)/);
  const idx = read('index.html'); assert.match(idx, /<a href="\/settings" data-sheet="Settings" data-tray="t-settings">/); assert.match(idx, /<symbol id="t-settings" viewBox/);
  assert.match(read('assets/hud-vnext.js'), /\['Everyday settings', \['\/settings', '\/llm',/);
  assert.equal(require('../services/core/settings-catalog').byId('settings.index').go, '/settings', '"ayarlar" deyince bu sayfa acilir');
  for (const k of ['Is Mergen ready?', 'Search settings', 'Guide me', 'Follow system', 'Model and cost', 'This change affects spending or where your data goes. Do you confirm?']) for (const l of ['tr', 'de', 'ja']) assert.notEqual(I.t(k, l), k, k + ' ' + l);
});
