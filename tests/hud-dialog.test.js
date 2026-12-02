// HUD temali pencere bileseni (hud-dialog.js): tarayicinin yerlesik confirm/alert/prompt pencerelerinin yerini alir.
// Yalniz saf yardimcilar ve kaynak denetimi; tarayici, ag veya DOM yok.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const D = require('../apps/hud/assets/hud-dialog.js');
const I = require('../apps/hud/assets/hud-i18n.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const SRC = read('assets/hud-dialog.js');
// wallpaper.html: Lively masaustu duvar kagidi; HUD sayfasi degil, diyalog acmaz (2026-10-23)
const PAGES = fs.readdirSync(HUD).filter(f => f.endsWith('.html') && f !== 'wallpaper.html');

test('duzen: onayda ilk odak vazgec dugmesinde, Escape vazgec sayilir; uyari tek dugme; girdi penceresi metin doner', () => {
  const c = D.plan('confirm'); assert.deepEqual([c.role, c.buttons.map(b => b.id), c.focus, c.escape, c.input], ['alertdialog', ['cancel', 'ok'], 'cancel', false, false]);
  assert.deepEqual(D.plan('confirm', { danger: true, okLabel: 'Revoke' }).buttons[1], { id: 'ok', label: 'Revoke', danger: true });
  const a = D.plan('alert'); assert.deepEqual([a.buttons.map(b => b.id), a.focus, a.escape], [['ok'], 'ok', undefined]);
  const p = D.plan('prompt'); assert.deepEqual([p.role, p.buttons.map(b => b.id), p.focus, p.escape, p.input], ['dialog', ['cancel', 'ok'], 'input', null, true]);
  assert.equal(D.plan('bilinmeyen').kind, 'alert', 'bilinmeyen tur guvenli varsayilana duser');
  assert.deepEqual([D.result('confirm', 'ok'), D.result('confirm', 'cancel'), D.result('prompt', 'ok', 'x'), D.result('prompt', 'ok', null), D.result('prompt', 'cancel', 'x'), D.result('alert', 'ok')], [true, false, 'x', '', null, undefined]);
});

test('bilesen: yalniz gorunum; metin HTML olarak yorumlanmaz; odak tuzagi, Escape, odagin geri donmesi; tema degiskenleri', () => {
  const code = SRC.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const bad of ['fetch(', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'innerHTML', 'insertAdjacentHTML', 'eval(', 'document.write']) assert.ok(!code.includes(bad), bad);
  assert.match(code, /msg\.textContent = String\(message == null \? '' : message\)/);
  assert.match(code, /setAttribute\('aria-modal', 'true'\)/); assert.match(code, /e\.key === 'Escape'/); assert.match(code, /e\.key !== 'Tab'/); assert.match(code, /prev\.focus\(\)/);
  for (const v of ['--hx-text', '--tx', '--hx-line', '--ln', '--hx-teal', '--cy', '--hx-crimson', '--rd', '--p']) assert.ok(D.CSS.includes('var(' + v), v);
  assert.match(D.CSS, /prefers-reduced-motion:no-preference/, 'hareket azaltma tercihine uyar');
  for (const k of ['Confirm', 'OK', 'Cancel']) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row, k); assert.equal(row.length, 12); assert.ok(row.every(Boolean), k); }
});

test('sayfalar: her HUD sayfasi bileseni yukler; yerlesik confirm/alert/prompt cagrisi kalmadi (yalniz iki belgeli yedek)', () => {
  for (const f of PAGES) assert.equal(read(f).split('<script src="/assets/hud-dialog.js"></script>').length, 2, f + ': bilesen tam bir kez yuklenir');
  const native = /(?<![.\w])(confirm|alert|prompt)\(/;
  for (const f of [...PAGES, ...fs.readdirSync(path.join(HUD, 'assets')).filter(x => x.endsWith('.js') && x !== 'hud-dialog.js').map(x => 'assets/' + x)]) assert.doesNotMatch(read(f), native, f);
  const fallbacks = [...PAGES, 'assets/mergen-session.js'].filter(f => /window\.(confirm|alert|prompt)\(/.test(read(f)));
  assert.deepEqual(fallbacks.sort(), ['assets/mergen-session.js', 'index.html'], 'yedek yalniz kill switch ve oturum onayinda (bilesen yuklenemezse)');
  assert.match(read('index.html'), /getElementById\('gKill'\)\.onclick=async\(\)=>\{[^\n]*window\.MergenDialog\?MergenDialog\.confirm\(q,\{danger:true\}\):Promise\.resolve\(window\.confirm\(q\)\)/);
  { const h = read('index.html'); const line = h.slice(h.indexOf("getElementById('gKill').onclick"), h.indexOf('\n', h.indexOf("getElementById('gKill').onclick")));
    assert.match(line, /const tr=s=>\{ try\{ return window\.MergenI18n\.t\(/); assert.match(line, /const q=tr\('Stop all Mergen agents/); assert.doesNotMatch(line, /[^.\w]vT\(/, 'acil durdurma, kapsam disi bir yardimciya (vT) dayanmaz: tiklama hata verip onay penceresi acilmiyordu'); } assert.match(read('index.html'), /\nconst vT=s=>/);
  assert.match(read('assets/mergen-session.js'), /window\.MergenDialog \? window\.MergenDialog\.confirm\(msg\) : Promise\.resolve\(window\.confirm\(msg\)\)/);
  assert.match(read('permissions.html'), /if\(await MergenDialog\.confirm\('Tüm kalıcı izinler geri alınsın mı\?',\{danger:true\}\)\)/);
  // Tanimsiz yardimci cagrisi isleyiciyi bozar: T( kullanan sayfada T tanimli olmali
  for (const f of PAGES) { const h = read(f); if (/(?<![.\w$])T\(/.test(h)) assert.match(h, /(const|let|var|function) T\b|[,;{ ]T=/, f + ': T tanimli olmali'); }
  // await yalniz async islev icinde: satir ici betikler ayristirilabilmeli
  for (const f of PAGES) { const h = read(f); const rx = /<script>([\s\S]*?)<\/script>/g; let m; while ((m = rx.exec(h))) assert.doesNotThrow(() => new (require('vm').Script)(m[1]), f); }
});

test('onay penceresi uc satiri gosterir (Sistem merkezi plani 3.3): tiklanan dugmenin kartindaki hx-ex; opts.lines ve false', () => {
  const D = require('../apps/hud/assets/hud-dialog.js');
  const el = (name, text) => ({ nodeName: name, textContent: text });
  const dl = { children: [el('DT', 'Ne yapar'), el('DD', ' Ekrani gorur. '), el('DT', 'Acinca'), el('DD', 'Yerel islenir.'), el('DT', 'Geri almak icin'), el('DD', 'Kapatin.'), el('DT', 'Fazla'), el('DD', 'x')] };
  assert.deepEqual(D.linesFrom(dl), [['Ne yapar', 'Ekrani gorur.'], ['Acinca', 'Yerel islenir.'], ['Geri almak icin', 'Kapatin.']], 'en cok uc satir');
  const btn = { closest: () => ({ querySelector: q => (q === 'dl.hx-ex' ? dl : null) }) }; assert.equal(D.linesNear(btn).length, 3); assert.deepEqual(D.linesNear(null), []); assert.deepEqual(D.linesNear({ closest: () => null }), []);
  const src = fs.readFileSync(path.join(__dirname, '..', 'apps/hud/assets/hud-dialog.js'), 'utf8');
  assert.ok(src.includes("kind !== 'confirm' || (opts && opts.lines === false) ? []") && src.includes('linesNear(prev)'), 'yalniz onay penceresinde; kapatilabilir');
  assert.ok(src.includes('t.textContent = String(l[0]); d.textContent = String(l[1])') && !/innerHTML/.test(src), 'metin textContent ile yazilir');
  assert.match(D.CSS, /\.mg-dlg-ex\{/);
});
