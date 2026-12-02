// HUD kart yogunlugu, Neural Link (tum kart, gercek sinyal durumu) ve sag kenar gezinme tepsisi. Yalnizca statik/saf testler;
// sahte zamanlayici kullanilir, DOM/ag/sunucu yok.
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
const IDX = read('index.html'), CSS = read('assets/hud-vnext.css'), VN = read('assets/hud-vnext.js');

// Sahte saat: setTimeout/clearTimeout yerine
function clock() {
  let now = 0, id = 0; const q = new Map();
  return {
    setTimeout: (fn, ms) => { q.set(++id, { fn, at: now + ms }); return id; },
    clearTimeout: t => { q.delete(t); },
    tick(ms) { const end = now + ms; for (;;) { let next = null; for (const [k, v] of q) if (v.at <= end && (!next || v.at < next[1].at)) next = [k, v]; if (!next) break; q.delete(next[0]); now = next[1].at; next[1].fn(); } now = end; },
  };
}
const tray = () => { const c = clock(); const log = []; const t = P.trayController({ setTimeout: c.setTimeout, clearTimeout: c.clearTimeout, onChange: s => log.push(s.state + (s.pinned ? '+pin' : '')) }); return { c, t, log }; };

test('kart yogunlugu: eski 30px ust bosluk kalkar, satirlar icerik kadar, sol/sag ciftler ortak satir (subgrid)', () => {
  assert.match(CSS, /\.stage\{grid-template-rows:minmax\(0,max-content\) minmax\(0,max-content\) minmax\(0,1fr\)!important\}/);
  assert.match(CSS, /\.stage>\.col\{grid-row:1\/4;grid-template-rows:subgrid!important/);
  assert.match(CSS, /\.col \.panel\{margin-top:0!important\}/);
  // uzun icerik yalnizca kart govdesinde kayar
  assert.match(CSS, /\.col \.panel>\.hx-scroll\{flex:1 1 auto;min-height:0;overflow-x:hidden;overflow-y:auto/);
  // kontrollu nefes alani korunur (bosluk tamamen sifirlanmaz)
  assert.match(CSS, /--hx-gap:16px/);
});

test('Neural Link: tum kart tek semantik dugme, mevcut detay penceresini acar; odak tuzagi ve Escape', () => {
  assert.match(VN, /hit\.type = 'button'; hit\.id = 'hxNlOpen'; hit\.className = 'hx-cardhit'/);
  assert.match(VN, /hit\.onclick = function \(e\) \{ e\.stopPropagation\(\); vm\.click\(\); \}/);
  assert.match(VN, /card\.setAttribute\('tabindex', '-1'\)/, 'kart ve dugme icin cift sekme duragi yok');
  assert.match(VN, /trap\(pop, function \(\) \{ pop\.classList\.remove\('on'\); \}, \$\('hxNlOpen'\)\)/);
  assert.match(CSS, /\.hx-cardhit\{position:absolute;inset:0;z-index:3/);
  assert.match(CSS, /\.hx-cardhit:focus-visible\{outline:2px solid var\(--hx-teal\)/);
  assert.match(IDX, /<div id="vmPop" role="dialog" aria-modal="true" aria-label="Value meter">/);
  assert.match(IDX, /<button id="vmClose">Close<\/button>/);
  assert.doesNotMatch(IDX, />RETURN</, 'deger penceresinde gelir iddiasi gibi okunan etiket yok');
  // Detay penceresi yeni uc/yazma eklemez: yalniz mevcut /api/value
  assert.doesNotMatch(strip(VN), /\/api\/value/);
});

test('Neural Link: kozmetik SYNCED yok; sinyal durumu gercek olay akisindan', () => {
  assert.doesNotMatch(IDX, /SYNCED/); assert.doesNotMatch(VN, /SYNCED/);
  assert.doesNotMatch(IDX, /NL\._t=setTimeout/, '8 sn kozmetik zamanlayici kaldirildi');
  const now = 1e9;
  assert.equal(S.signalState({}, now).label, 'SIGNAL UNAVAILABLE');
  assert.equal(S.signalState({ lastEventAt: now - 25000 }, now).key, 'unavailable', 'akis sustu');
  assert.equal(S.signalState({ lastEventAt: now - 1000 }, now).label, 'SIGNAL IDLE');
  assert.equal(S.signalState({ lastEventAt: now - 1000, lastSignalAt: now - 60000 }, now).label, 'SIGNAL ACTIVE');
  assert.equal(S.signalState({ lastEventAt: now - 1000, lastSignalAt: now - 130000 }, now).key, 'idle');
  for (const k of ['active', 'idle', 'unavailable']) { const x = S.SIGNAL[k]; assert.ok(x.icon && x.tone && x.label, k); assert.doesNotMatch(x.label, /SYNC|CONNECTED|LIVE|VERIFIED/); }
  assert.match(VN, /function trackSignal\(ev, data\)/); assert.match(VN, /trackSignal\(ev, data\);/);
});

test('Neural Link sinyal ozeti: dogrulanabilir degerler; veri yoksa — / Unavailable', () => {
  const now = 1e9;
  const empty = S.signalSummary({}, now);
  assert.deepEqual(empty.map(r => r.k), ['Tools', 'LLM', 'Session', 'Approvals', 'Hardware']);
  assert.deepEqual(empty.map(r => r.v), ['—', '—', '—', '—', 'Unavailable']);
  const full = S.signalSummary({ tools: 14, llm: 3, sessionStart: now - (102 * 60000), pending: 2, hardwareOk: true }, now);
  assert.deepEqual(full.map(r => r.v), ['14', '3', '01:42', '2', 'Available']);
  assert.equal(full[3].tone, 'amber');
  assert.equal(S.fmtSession(-5), '—'); assert.equal(S.fmtSession('x'), '—'); assert.equal(S.fmtSession(59 * 60000), '00:59');
  assert.match(VN, /pending: model\.pending/, 'onay sayisi gercek kuyruk durumundan');
});

test('kenar tepsisi: hover niyeti 180 ms, hizli gecis acmaz, dokunmatikte hover yok', () => {
  assert.ok(P.TRAY_OPEN_MS >= 150 && P.TRAY_OPEN_MS <= 220); assert.ok(P.TRAY_CLOSE_MS >= 400 && P.TRAY_CLOSE_MS <= 600);
  let { c, t } = tray();
  t.enter('mouse'); c.tick(100); t.leave(); c.tick(500); assert.equal(t.get().state, 'closed', 'hizli gecis');
  t.enter('touch'); c.tick(1000); assert.equal(t.get().state, 'closed', 'dokunmatik');
  t.leave(); t.enter('mouse'); c.tick(179); assert.equal(t.get().state, 'closed'); c.tick(2); assert.equal(t.get().state, 'rail');
});

test('kenar tepsisi: ayrilinca 500 ms sonra kapanir, geri donus kapanmayi iptal eder, odak icerdeyken kapanmaz', () => {
  const { c, t } = tray();
  t.enter('mouse'); c.tick(200); t.leave(); c.tick(300); assert.equal(t.get().state, 'rail');
  t.enter('mouse'); c.tick(1000); assert.equal(t.get().state, 'rail', 'geri donus iptal');
  t.leave(); c.tick(499); assert.equal(t.get().state, 'rail'); c.tick(2); assert.equal(t.get().state, 'closed');
  t.enter('mouse'); c.tick(200); t.focusIn(); t.leave(); c.tick(2000); assert.equal(t.get().state, 'rail', 'klavye odagi icerde');
  t.focusOut(); c.tick(501); assert.equal(t.get().state, 'closed');
});

test('kenar tepsisi: tik sabitler/coz, dis tik yalniz sabit degilse kapatir, Escape kapatir', () => {
  const { c, t, log } = tray();
  t.toggle(); assert.deepEqual(t.get(), { state: 'expanded', pinned: true });
  t.leave(); c.tick(5000); t.outside(); assert.equal(t.get().state, 'expanded', 'sabitken dis tik/ayrilma kapatmaz');
  t.toggle(); assert.deepEqual(t.get(), { state: 'closed', pinned: false });
  t.enter('mouse'); c.tick(200); t.outside(); assert.equal(t.get().state, 'closed', 'sabit degilse dis tik kapatir');
  t.toggle(); assert.equal(t.close(), true); assert.equal(t.get().state, 'closed'); assert.equal(t.close(), false);
  assert.deepEqual(log, ['expanded+pin', 'closed', 'rail', 'closed', 'expanded+pin', 'closed']);
});

test('kenar tepsisi isaretlemesi: 36 giris; 4 grup (HUD v2: Gelen Kutusu, Uretim, Para, Sistem), benzersiz ikon, kapaliyken inert, tutamak dogru etiket ve islev', () => {
  const nav = IDX.slice(IDX.indexOf('<div id="hxEdge"'), IDX.indexOf('<div id="hxTrayTip"'));
  const items = [...nav.matchAll(/<a href="(\/[a-z-]+)" data-sheet="([^"]+)" data-tray="(t-[a-z]+)">/g)];
  assert.equal(items.length, 37);   // +1 (2026-11-21): /business; +1 (U3, 2026-10-25): /settings; +5 (U1, 2026-10-24): /store, /accounts, /gallery, /receipt, /self-test; +1: /tour (tanitim turu), -2: Video Launch ve Video Quality (eski kisa video hatti, 2026-10-17)
  assert.deepEqual(items.map(m => m[1]).sort(), ['/accounts', '/activation', '/approvals', '/automation', '/backlog', '/business', '/capabilities', '/creator', '/devops', '/factory', '/gallery', '/integrations', '/llm', '/longform', '/mind', '/operations', '/operator', '/pcuse', '/performance', '/permissions', '/privacy', '/products', '/receipt', '/remote', '/review', '/safety', '/self-test', '/settings', '/skills', '/social', '/store', '/suggestions', '/tour', '/voice-packs', '/voice-tr', '/welcome', '/workflow-cost']);
  assert.equal(new Set(items.map(m => m[3])).size, 37, 'benzersiz ikon');
  for (const m of items) assert.match(IDX, new RegExp('<symbol id="' + m[3] + '" viewBox'), m[3]);
  assert.deepEqual([...nav.matchAll(/<h4 id="hxTg\w+">([A-Z]+)<\/h4>/g)].map(m => m[1]), ['INBOX', 'CREATE', 'MONEY', 'SYSTEM']);
  const grp = g => nav.slice(nav.indexOf('>' + g + '<'), nav.indexOf('</ul>', nav.indexOf('>' + g + '<'))).match(/data-sheet="([^"]+)"/g).map(x => x.slice(12, -1));
  assert.deepEqual(grp('INBOX'), ['Approvals', 'Activation Requests', 'Idea backlog', 'Suggestions', 'Daily receipt'], 'bekleyen her sey tek grupta');
  assert.deepEqual(grp('CREATE'), ['Long videos', 'Gallery', 'Social drafts', 'Product Factory']); assert.deepEqual(grp('MONEY'), ['Revenue &amp; Operations', 'Business', 'Creator &amp; Revenue', 'Performance', 'Workflow Cost']);
  // Sade sayfa adlari (2026-10-16, docs/SISTEM-MERKEZI-ENVANTER.md §1); adresler ayni
  assert.deepEqual(grp('SYSTEM'), ['Settings', 'AI model', 'Your permissions', 'Accounts &amp; connections', 'Accounts &amp; passwords', 'Security &amp; audit', 'Privacy &amp; my data', 'What Mergen remembers', 'Skill library', 'Skill workshop', 'Store', 'Developer tools', 'Daily operations', 'Summaries &amp; quiet hours', 'Automatable tasks', 'Phone access', 'Computer use', 'Voice &amp; conversation', 'Voice packs', 'Setup wizard', 'Mergen tour', 'What Mergen can do', 'Self-test']);
  // Her giris gercekten sunulan bir sayfaya gider (kirik baglanti yok)
  const served = read('../../services/hud-server.js') + fs.readdirSync(path.join(HUD, '..', '..', 'services', 'hud')).map(f => fs.readFileSync(path.join(HUD, '..', '..', 'services', 'hud', f), 'utf8')).join('\n'); for (const m of items) assert.ok(served.includes("'" + m[1] + "'"), m[1] + ' sunuluyor');
  assert.match(nav, /<nav id="hxTray" class="hx-tray" aria-label="Workspace navigation" data-state="closed" inert>/);
  assert.match(nav, /<button type="button" id="hxTrayHandle" class="hx-trayh" aria-expanded="false" aria-controls="hxTray" aria-label="Workspace navigation, collapsed" data-tip="Open workspace navigation">/);
  assert.match(nav, /<use href="#t-mark"\/>/); assert.match(IDX, /<symbol id="t-mark" viewBox="0 0 240 240"><g transform="rotate\(-136 120 120\)"/);
  assert.match(IDX, /<div id="hxTrayTip" class="hx-traytip" role="tooltip" hidden><\/div>/);
  // Eski More acilir menusu ve ust bar dugmesi yok; tutamak tarayici gecmisine dokunmaz
  assert.doesNotMatch(IDX, /id="hxMore"|id="hxMoreBtn"/); assert.doesNotMatch(VN, /hxMoreBtn|'hxMore'/);
  assert.doesNotMatch(strip(VN), /history\.(back|go)\(|location\.(href|assign|replace)\s*[=(]/);
  assert.match(VN, /if \(open\) nav\.removeAttribute\('inert'\); else nav\.setAttribute\('inert', ''\)/);
  assert.match(VN, /'Workspace navigation, expanded' : 'Workspace navigation, collapsed'/);
});

test('HUD panel placement: tray centers on the viewport; quick menu anchors safely; details drawer and inbox icon stay aligned', () => {
  assert.match(VN, /function placeMenu\(\)[\s\S]*r\.right - box\.width[\s\S]*r\.bottom \+ 8/);
  assert.match(VN, /var p = \$\('hx3Menu'\); if \(p && !p\.hidden\) placeMenu\(\)/, 'resize is safe before the quick menu exists');
  assert.match(CSS, /\.hx-tray\{position:fixed;left:0;top:50%;bottom:auto/);
  assert.match(CSS, /\.hx-tray\[data-state="rail"\],\.hx-tray\[data-state="expanded"\]\{transform:translateY\(-50%\)/);
  assert.match(CSS, /#hxSettings,#hxNotify\{box-sizing:border-box;max-width:calc\(100vw - 24px\)\}/, 'mobil popover viewport disina tasmaz');
  assert.match(CSS, /#side\{left:50%!important;top:50%!important;right:auto!important;bottom:auto!important/);
  assert.match(CSS, /#side\{left:8px!important;top:50%!important;right:auto!important;bottom:auto!important/);
  assert.match(VN, /\['t-inbox', 'Inbox'\]/);
  assert.match(IDX, /<symbol id="t-inbox" viewBox="0 0 24 24"><path d="M3 5h18v14H3z"\/><path d="M3 12h5l2 3h4l2-3h5"\/><\/symbol>/);
  assert.match(IDX, /<symbol id="t-approvals" viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="3"\/><path d="M7.5 12.5l3 3 6-7"\/><\/symbol>/);
  assert.match(IDX, /href="\/approvals" data-sheet="Approvals" data-tray="t-approvals"><svg class="i" aria-hidden="true"><use href="#t-approvals"\/>/);
});

test('kenar tepsisi + iframe sheet: secim mevcut sheet ile acilir, tepsi kapanir, odak tutamaga doner; Escape onceligi', () => {
  // index.html a[data-sheet] isleyicisi degismedi: tum girisler HUD ici iframe sheet ile (?embed=1), yeni sekme yok
  assert.match(IDX, /document\.querySelectorAll\('a\[data-sheet\]'\)\.forEach\(a=>a\.addEventListener\('click',e=>\{ e\.preventDefault\(\); open\(a\.getAttribute\('href'\),a\.dataset\.sheet\); \}\)\);/);
  assert.match(IDX, /\$\('shF'\)\.src=u\+\(u\.includes\('\?'\)\?'&':'\?'\)\+'embed=1'/);
  assert.doesNotMatch(IDX.slice(IDX.indexOf('<div id="hxEdge"'), IDX.indexOf('<div id="hxTrayTip"')), /target="_blank"/);
  assert.match(VN, /if \(e\.target\.closest\('a\[data-sheet\]'\)\) \{ trayReturn = h; tray\.close\(\); \}/);
  assert.match(VN, /var on = sh\.classList\.contains\('on'\); if \(on\) \{ tray\.close\(\); setTimeout\(function \(\) \{ var x = \$\('shX'\); if \(x && sh\.classList\.contains\('on'\)\) x\.focus\(\); \}, 0\); \} else if \(trayReturn\)/);
  // Escape: katmanlar (video/diyalog) > sheet > tepsi
  const k = VN.slice(VN.indexOf("if (e.key === 'Escape')"), VN.indexOf("if (e.key === 'Tab'"));
  assert.ok(k.indexOf('layers.length') < k.indexOf('trayEscape()'));
  assert.match(VN, /function trayEscape\(\) \{\s*var sh = \$\('sheet'\); if \(sh && sh\.classList\.contains\('on'\)\) return false;/);
  // z-index: tepsi (50) < studyo/palet/deger penceresi/sheet; bu katmanlar acikken tutamak gizli
  assert.match(CSS, /\.hx-edge\{position:fixed;top:0;left:0;bottom:0;width:0;z-index:50;/, 'tepsi sol kenarda'); assert.match(CSS, /\.hx-tray\{position:fixed;left:0;/); assert.match(CSS, /transform:translate\(-102%,-50%\)/);
  assert.match(CSS, /body:has\(#sheet\.on\) \.hx-edge/);
  assert.match(IDX, /#sheet\{position:fixed;inset:0;z-index:80;/);
  assert.match(CSS, /body\.hx-m-off \.hx-tray/); assert.match(CSS, /@media \(prefers-reduced-motion:reduce\)\{\.hx-tray/);
});

test('HUD v2 Adim 1b: arama ust ortada yari saydam kutu; ayni paleti acar; eski palet dugmesi gizli', () => {
  assert.match(IDX, /<div class="hx-tleft">\n<div class="clock">/); assert.match(IDX, /<button type="button" class="hx-search" id="hxSearch" aria-label="Search pages and commands \(Ctrl\+K\)" aria-haspopup="dialog">/);
  assert.match(IDX, /<button class="cbtn" id="hxPalBtn"/); assert.match(VN, /if \(\$\('hxSearch'\)\) \$\('hxSearch'\)\.onclick = function \(\) \{ openPalette\(\); \};/);
  assert.match(CSS, /\.hx-top\{grid-template-columns:minmax\(0,1fr\) minmax\(180px,340px\) minmax\(0,1fr\);grid-template-areas:"left search corner"\}/, 'esit yan sutunlar: arama tam ortada');
  const rule = CSS.slice(CSS.indexOf('.hx-top>.hx-search{'), CSS.indexOf('}', CSS.indexOf('.hx-top>.hx-search{'))); assert.match(rule, /backdrop-filter:blur\(10px\)/); assert.doesNotMatch(rule, /#[0-9a-fA-F]{3,6}\b|rgba?\(\d/, 'sabit renk yok (belirtec)');
  for (const k of ['Search pages, settings, actions…', 'Search pages and commands (Ctrl+K)']) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row, k); assert.equal(row.length, 12); }
});

test('yeni metinler katalogda (12 dil) ve Ingilizce varsayilan', () => {
  const keys = ['Workspace', 'Workspace navigation', 'Open workspace navigation', 'Close workspace navigation', 'Workspace navigation, collapsed', 'Workspace navigation, expanded', 'OPERATE', 'BUILD', 'CONNECT', 'SYSTEM', 'INBOX', 'CREATE', 'MONEY', 'Idea backlog', 'Suggestions', 'Turkish voice', 'Voice packs', 'Pin navigation', 'Unpin navigation', 'Permissions', 'Suggestions activate after the next Mergen restart.',
    'SIGNAL ACTIVE', 'SIGNAL IDLE', 'SIGNAL UNAVAILABLE', 'SIGNAL MONITOR', 'Since this HUD view opened', 'Tools', 'Session', 'Approvals', 'Hardware', 'Available', 'Open Neural Link details — value and impact', 'VALUE / COST'];
  for (const k of keys) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row, k); assert.equal(row.length, 12); assert.ok(row.every(Boolean), k); }
  assert.equal(I.t('SIGNAL IDLE', 'tr'), 'SİNYAL BEKLEMEDE'); assert.equal(I.t('SIGNAL IDLE', 'en'), 'SIGNAL IDLE');
});

test('kenar tepsisi: ayri kapatma (X) dugmesi yok; dokunmatik ve klavyede tutamak ve Escape ile kapanir', () => {
  for (const s of [IDX, VN, CSS]) { assert.doesNotMatch(s, /hxTrayClose/); assert.doesNotMatch(s, /hx-trayx/); } assert.doesNotMatch(IDX, /t-close/);
  // Igne dugmesi kaldirildi (kullanici, 2026-10-24: "cok gereksiz"); sabitleme tutamaga tiklayarak surer
  assert.match(IDX, /<div class="hx-trayhd"><b>Workspace<\/b><\/div>/); for (const s of [IDX, VN, CSS]) assert.doesNotMatch(s, /hxTrayPin|hx-traypin|t-pin/);
  // Palet sayfalari da arar: tepsideki girislerden uretilir; devre disi giris listelenmez; secim yalniz mevcut sheet'i acar
  assert.match(VN, /function pageCommands\(\) \{ var out = \[\]; document\.querySelectorAll\('#hxTray a\[data-sheet\]'\)\.forEach\(function \(a, i\) \{ if \(a\.getAttribute\('aria-disabled'\) === 'true'\) return;/); assert.match(VN, /run: function \(\) \{ a\.click\(\); \}/);
  assert.match(VN, /if \(sug\) getJSON\('\/api\/suggestions'\)\.then\(/, 'uc yoksa Oneriler girisi devre disi');
  assert.match(VN, /h\.onclick = function \(e\) \{ e\.stopPropagation\(\); tray\.toggle\(\);/, 'tutamak ac/kapat');
  assert.match(VN, /if \(tray && tray\.get\(\)\.state !== 'closed'\) \{ tray\.close\(\); \$\('hxTrayHandle'\)\.focus\(\); return true; \}/, 'Escape kapatir, odak tutamaga doner');
  // Dokunmatik: hover acmaz; tutamaga dokunmak acar (sabit), yeniden dokunmak kapatir
  const { t } = tray(); t.enter('touch'); assert.equal(t.get().state, 'closed'); t.toggle(); assert.deepEqual(t.get(), { state: 'expanded', pinned: true }); t.toggle(); assert.deepEqual(t.get(), { state: 'closed', pinned: false });
});

test('U1 yetim sayfa yok: HUD dosyasi sunan her sayfa tepside (ya da ust kosede); tepsi disi her sayfada HUD donus baglantisi; yeni etiketler 12 dilde', () => {
  const SV = path.join(HUD, '..', '..', 'services');
  const src = [fs.readFileSync(path.join(SV, 'hud-server.js'), 'utf8')].concat(fs.readdirSync(path.join(SV, 'hud')).map(f => fs.readFileSync(path.join(SV, 'hud', f), 'utf8'))).join('\n');
  const pages = new Map();
  for (const m of src.matchAll(/'GET', '(\/[a-z-]*)', \(\{ res \}\) => hud\.file\(res, path\.join\(HUD_DIR, '([a-z-]+)\.html'\)\)/g)) pages.set(m[1], m[2]);
  for (const m of src.matchAll(/url\.pathname === '(\/[a-z-]*)'\) return this\.file\(res, path\.join\(HUD_DIR, '([a-z-]+)\.html'\)\)/g)) pages.set(m[1], m[2]);
  assert.ok(pages.size >= 30, 'sayfa rotalari bulundu: ' + pages.size);
  const nav = IDX.slice(IDX.indexOf('<div id="hxEdge"'), IDX.indexOf('<div id="hxTrayTip"'));
  const tray = new Set([...nav.matchAll(/<a href="(\/[a-z-]+)" data-sheet=/g)].map(m => m[1]));
  const corner = new Set([...IDX.slice(IDX.indexOf('<div class="corner"'), IDX.indexOf('</header>')).matchAll(/href="(\/[a-z-]+)"/g)].map(m => m[1]));
  // Bilincli istisnalar: ana ekran, giris, duvar kagidi, telefon, uzamsal deneme, gelir lansmani (Para kartindan)
  const EXEMPT = new Set(['/', '/login', '/wallpaper', '/m', '/spatial', '/launch']);
  for (const [route, file] of pages) {
    if (EXEMPT.has(route) || file === 'index') continue;
    assert.ok(tray.has(route) || corner.has(route), route + ' tepside ya da ust kosede');
  }
  for (const f of fs.readdirSync(HUD).filter(f => f.endsWith('.html'))) {
    if (['index.html', 'login.html', 'wallpaper.html', 'm.html', 'spatial.html'].includes(f)) continue;
    assert.match(read(f), /href="\/"/, f + ' HUD donus baglantisi');
  }
  for (const k of ['Store', 'Accounts & passwords', 'Gallery', 'Daily receipt', 'Self-test']) {
    const rows = I.ROWS.filter(r => r[0] === k); assert.equal(rows.length, 1, k); assert.equal(rows[0].length, 12, k); assert.ok(rows[0].every(Boolean), k);
  }
});
