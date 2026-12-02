// HUD vNext arayuzu: komut paleti guvenligi, izinli uclar, bildirim izni, index.html yapisi ve acil durdurma rotasinin korunmasi.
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
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m }; };

test('bildirim izni yalnizca ayarlardaki acik eylemle istenir', () => {
  // Izin istegi yalnizca ayarlardaki butondan: kod Notification.requestPermission'i baska yerde cagirmaz
  const src = strip(read('assets/hud-vnext.js'));
  assert.equal((src.match(/requestPermission\(/g) || []).length, 1);
  assert.match(src, /function enableNotifications\(\)[\s\S]*canAskPermission[\s\S]*requestPermission/);
});

test('komut paleti ve etkilesim katmani: riskli islem yok; yalniz izinli uclar; onay politikasi atlanmaz', () => {
  const src = strip(read('assets/hud-vnext.js'));
  const ids = [...src.matchAll(/\{ id: '([a-z-]+)', label: '([^']+)'/g)].map(m => m[2]);
  assert.deepEqual(ids, ['Open Video Studio', 'Show Approval Queue', 'Focus Daily Briefing', 'Focus Revenue Hub', 'Focus Social Metrics', 'Focus Neural Link', 'Set HUD language', 'Toggle Developer Pro view', 'Set density', 'Set motion', 'Open Inbox', 'Open System hub', 'Choose home cards', 'Spending limit', 'Quiet hours', 'Voice replies', 'Summarize clipboard', 'Translate clipboard', 'Fix clipboard text', 'Code: ask about this project', 'Code: propose changes', 'Code: tests (approval)', 'Code: test-fix loop (approval)', 'Code: stop', 'Code: keyboard shortcuts', 'Open notification settings', 'Meeting Companion', 'Event feed']);
  for (const l of ids) assert.doesNotMatch(l, /trade|publish|upload|oauth|connect|run|render|delete|send/i, l);
  // Tek POST: mevcut onay karari ucu. Guard, ops, trade, sohbet/ajan, devops yazma yok.
  const posts = [...src.matchAll(/fetch\(([^;]*?)method: 'POST'/g)].map(m => m[1]);
  // Ikinci POST: Mergen Code yardimcisi (ccPost); yalniz /api/mergen-code/ uclarina gider (yalniz yerel; oneri diske yazmaz, uygulama onay ister).
  // 2026-10-17: toplu onay/red da onay karari ucudur (approval-bulk/1; kural ve render gunluk hakki sunucuda, onay penceresi ister)
  assert.equal(posts.length, 3); assert.match(posts[0], /'\/api\/approvals\/bulk'/); assert.match(posts[1], /'\/api\/approvals\/'/); assert.match(posts[2], /^url, \{ $/);
  assert.deepEqual([...new Set([...src.matchAll(/ccPost\('([^']+)'/g)].map(m => m[1]))].sort(), ['/api/external-agent/settings', '/api/external-agent/start', '/api/mergen-code/loop', '/api/mergen-code/loop/stop', '/api/mergen-code/request-apply', '/api/mergen-code/request-run', '/api/mergen-code/rollback'], 'test ve parca uygulama dugmeleri yalniz onay istegi olusturur; rollback yerel tek tik geri donus (K2)'); assert.match(src, /ccPost\(cc\.ext \? '\/api\/external-agent\/stop' : cc\.script \? '\/api\/mergen-code\/stop-run' : '\/api\/mergen-code\/stop'\)/);
  assert.deepEqual([...new Set([...src.matchAll(/'(\/api\/mergen-code\/[^']+)'/g)].map(m => m[1]))].sort(), ['/api/mergen-code/ask', '/api/mergen-code/change?id=', '/api/mergen-code/file?path=', '/api/mergen-code/loop', '/api/mergen-code/loop/stop', '/api/mergen-code/propose', '/api/mergen-code/request-apply', '/api/mergen-code/request-run', '/api/mergen-code/rollback', '/api/mergen-code/status', '/api/mergen-code/stop', '/api/mergen-code/stop-run', '/api/mergen-code/tree?path='] /* K2: request-apply yalniz onay istegi acar; rollback yerel tek tik geri donus; K3: loop yalniz siradaki onay istegini acar; K6: tree salt-okunur; file salt-okunur onizleme */, 'uygulama ve calistirma icin dogrudan uc cagrilmaz'); assert.deepEqual([...src.matchAll(/submit\('([^']+)'/g)].map(m => m[1]).sort(), ['/api/mergen-code/ask', '/api/mergen-code/propose']);
  assert.equal((src.match(/ccPost\(/g) || []).length, 11, 'ccPost: tanim + stop + test istegi + submit icindeki tek cagri + parca onay istegi + geri al (K2) + dongu baslat ve durdur (K3) + harici ajan ayari ve baslatma + diff gorunumunden parca onay istegi (K5)');
  for (const bad of [/\/api\/guard'[^)]*POST/, /\/api\/ops'/, /trade_configure/, /emergency-disable/, /\/api\/command/, /window\.__m\(/, /\bsend\(/, /\/api\/schedules\/[^']*run/]) assert.doesNotMatch(src, bad);
  const gets = [...src.matchAll(/getJSON\('([^']+)'\)/g)].map(m => m[1]).sort();
  assert.deepEqual([...new Set(gets)], ['/api/approvals', '/api/approvals/bulk', '/api/automation/status', '/api/content', '/api/content-preflight/status', '/api/crew/status', '/api/devops/repo', '/api/external-agent/status', '/api/guard', '/api/mergen-code/status', '/api/messages?channel=hud&limit=20', '/api/operator/cost', '/api/render-backlog', '/api/revenue-goals', '/api/review/weekly', '/api/schedules', '/api/skill-factory/status', '/api/studio', '/api/suggestions']);
  assert.match(src, /'\/api\/video\/' \+ encodeURIComponent\(id\) \+ '\/file'/, 'onizleme yalnizca yerel uc');
  assert.doesNotMatch(src, /https?:\/\//, 'dis URL yok');
  assert.match(src, /v\.muted = true/); assert.match(src, /if \(motion\(\) === 'on'\) v\.play\(\)/, 'otomatik oynatma yalniz hareket aciksa ve sessiz');
  const W = { MergenHUD: null }; void W;
});

test('index.html: ust bar izgarasi, kenar gezinme tepsisi, katmanlar, kancalar; Ingilizce varsayilan; eski riskli cipler gizli', () => {
  const idx = read('index.html'); const css = read('assets/hud-vnext.css');
  assert.match(idx, /<html lang="en">/);
  assert.match(idx, /<link rel="stylesheet" href="\/assets\/hud-vnext\.css">\n<\/head>/);
  assert.match(idx, /<script src="\/assets\/hud-vnext\.js"><\/script>\n<\/body>/);
  assert.match(idx, /<header class="hx-top"[\s\S]*class="clock"[\s\S]*class="strip"[\s\S]*class="corner"[\s\S]*<\/header>/);
  assert.equal((idx.match(/<a href="\/[a-z]+" data-sheet="[^"]+" data-tray="t-[a-z]+">/g) || []).length, 33);   // +1 (2026-11-21): /business; U3 (2026-10-25): +1 /settings; U1 (2026-10-24): +4 (/self-test tireli)   // HUD v2: 28 giris (+ /tour 2026-10-17); yolunda tire olan uc tanesi bu desene girmez
  for (const id of ['hxStudio', 'hxPalette', 'hxApprovals', 'hxSettings', 'hxEdge', 'hxTray', 'hxTrayHandle', 'hxDock', 'hxHealth', 'hxModes', 'hxLinks', 'hxDevLine', 'hxToast']) assert.match(idx, new RegExp('id="' + id + '"'), id);
  assert.match(idx, /id="hxStudio" role="dialog" aria-modal="true"/); assert.match(idx, /id="hxPalette" role="dialog" aria-modal="true"/);
  assert.match(idx, /window\.MergenHUD\.localCommand\(text\)/); assert.match(idx, /window\.MergenHUD\.onEvent\(ev,data\)/); assert.match(idx, /window\.__hxClock/);
  assert.doesNotMatch(idx, /\$\('sGpuL'\)\.textContent='CPU'/, 'CPU artik GPU olarak etiketlenmez');
  assert.match(css, /section\[aria-label="Daily briefing"\] \.chips\{display:none!important\}/);
  for (const tr of ['BAĞLANTI', 'GÜVENLİK', 'ZİHİN', 'OPERATÖR', 'EN ALTA', '>CANLI<', '>YAZ<', '>KOPYALA<', 'WORKFLOWLAR', 'SON KARARLAR', '>Fiyat<', 'title="Bildirimler"']) assert.ok(!idx.includes(tr), 'Turkce sabit metin kaldi: ' + tr);
  // Kritik HUD metinlerinin katalogda karsiligi var
  for (const k of ['Daily Briefing', 'Video Studio', 'Revenue Hub', 'Neural Link', 'Social Metrics', 'APPROVAL QUEUE', 'Hey Mergen, what should I focus on today?', 'Local Model', 'Cloud Fallback', 'Cost Limit', 'TEAM', 'All agents on standby'])
    assert.ok(I.ROWS.some(r => r[0] === k), 'katalogda yok: ' + k);
  // Hareket erisilebilirligi
  assert.match(css, /body\.hx-m-off \*[^{]*\{animation:none!important;transition:none!important\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(css, /\[dir="rtl"\]/);
  assert.doesNotMatch(css, /noise|grain/i);
});

test('acil trader durdurma rotasi bu degisiklikten etkilenmedi', require('./helpers/edition').needTrade, () => {
  const r = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-trade-safety.js'), 'utf8');
  assert.match(r, /router\.add\('POST', PATH,[\s\S]*\{ local: true \}\)/);
  assert.doesNotMatch(strip(read('assets/hud-vnext.js')), /trade\/emergency-disable/);
});

test('HUD v2 Adim 2: tek yerlesim (klasik yerlesim tercihi kaldirildi); bloklar tasinir, gelistirici gorunumunde ve dar ekranda geri konur; sabit renk yok', () => {
  assert.equal(P.SCHEMA.layout, undefined, 'yerlesim tercihi yok');
  const src = strip(read('assets/hud-vnext.js'));
  assert.match(src, /var want = prefs\.view !== 'developer' && innerWidth > 1020;/, 'gelistirici gorunumu ve dar ekran bloklari ilk yerinde tutar');
  assert.doesNotMatch(src, /prefs\.layout|'classic'|Classic layout|Switch home layout/, 'klasik yerlesim girisi kalmadi');
  assert.match(src, /v2\.homes = \['metrics', 'mtl', 'hxDock', 'chat', 'hxModes'\]\.map/); assert.match(src, /v2\.homes\.forEach\(function \(h\) \{ if \(h && h\.parent\) h\.parent\.insertBefore\(/, 'her blok ilk yerine');
  const fn = src.slice(src.indexOf('function v2Apply()'), src.indexOf('function applyDensity()'));
  assert.doesNotMatch(fn, /fetch\(|api\(|innerHTML/, 'yerlesim yalniz DOM tasir; uc cagirmaz');
  const css = read('assets/hud-vnext.css'); const a = css.indexOf('HUD v2 yerlesim'), b = css.indexOf('/* hud-tokens:light:begin'); assert.ok(a > 0 && b > a);
  const block = css.slice(a, b); assert.match(block, /@media \(min-width:1021px\)\{/); assert.match(block, /body\.hx2 #chat\{[^}]*background:transparent!important/); assert.match(block, /body\.hx2 #chat \.msg \.bub\{background:linear-gradient\(135deg, rgba\(var\(--t-red\),\.14\), rgba\(var\(--t-surf-41\),\.78\)\)/, 'balonlar yari saydam kizil degrade (2026-10-23)');
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b|rgba?\(\d/, 'sabit renk yok (belirtec)');
  for (const k of ['Switch home layout (classic / v2)', 'Classic layout']) assert.ok(!I.ROWS.some(r => r[0] === k), 'ceviri satiri kaldi: ' + k);
  for (const k of ['Security & system', 'Cloud model', 'Local model']) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row, k); assert.equal(row.length, 12); }
});

test('HUD v2 Adim 3, 5, 6, 7: sekiz karta yol; alt sayfalar dile bagli; kizil ayrintilar; acik tema yumusatma', () => {
  const src = strip(read('assets/hud-vnext.js'));
  assert.match(src, /if \(v2\.on\) \{ sel = \{\};[\s\S]*sel\.team = '#hxTeam'; sel\.sys = '#hxSys'; \}/, 'v2: sekiz kart');
  assert.match(src, /if \(r\.bottom < cr\.top \+ 24 \|\| r\.top > cr\.bottom - 24\) return;/, 'kaydirilip gorunmeyen karta yol cizilmez');
  // Dil: Turkce yazilmis sayfa metni katalogdan bulunur; bilinmeyen metin aynen kalir; mevcut Ingilizce anahtarlar etkilenmez
  assert.equal(I.t('Kalıcı İzinler', 'en'), 'Standing Permissions'); assert.equal(I.t('Kalıcı İzinler', 'tr'), 'Kalıcı İzinler'); assert.equal(I.t('GÜVENLİK MERKEZİ', 'de'), 'SICHERHEITSZENTRUM');
  assert.equal(I.t('Approvals', 'tr'), 'Onaylar'); assert.equal(I.t('Approvals', 'en'), 'Approvals'); assert.equal(I.t('bilinmeyen metin', 'en'), 'bilinmeyen metin');
  const sf = read('assets/hud-surface.js');
  assert.match(sf, /function bindLang\(\)[\s\S]*load\('\/assets\/hud-i18n\.js', pages\);[\s\S]*bindLang\(\);\s*if \(!isEmbed\(/, 'dil baglama gomulu olmayan sayfada da calisir; katalog ayni kaynaktan');
  assert.doesNotMatch(sf, /fetch\(|XMLHttpRequest|https?:\/\//, 'dis kaynak yok');
  const sc = require('./helpers/hud-colors').dark(read('assets/hud-surface.css')); assert.match(sc, /html\.hx-embed \.card::after\{[^}]*background:#ff3056/); assert.match(sc, /html\.hx-embed h2::before\{[^}]*background:#ff3056/); assert.match(sc, /html\.hx-embed \.card\{position:relative;border-radius:14px\}/);
  const css = read('assets/hud-vnext.css'); assert.match(css, /html\[data-theme="light"\] \.bg\{filter:brightness\(\.87\) saturate\(\.85\)\}/); assert.match(css, /html\[data-theme="light"\] #bgfx\{opacity:\.32\}/, 'parcaciklar geri planda');
});

test('HUD v2 tamamlama: Gelen Kutusu, Sistem merkezi ve kart secici yalniz okur ve sayfa acar; kart tercihi guvenli; sayfa ciftleri', () => {
  const vn = read('assets/hud-vnext.js'); const a = vn.indexOf('// ---------------- HUD v2 panelleri'), b = vn.indexOf('// ---------------- Yerel sohbet komutlari'); assert.ok(a > 0 && b > a);
  const sec = strip(vn.slice(a, b));
  assert.deepEqual([...new Set([...sec.matchAll(/'(\/api\/[^']+)'/g)].map(m => m[1]))].sort(), ['/api/crew/status', '/api/render-backlog', '/api/revenue-goals', '/api/studio', '/api/suggestions'], 'yalniz bes okuma ucu (studio: render ilerlemesi, salt-okunur)');
  assert.doesNotMatch(sec, /method:|fetch\(|\/approve|\/reject|resubmit|ccPost\(|window\.__m\(/, 'yazma, onay veya istek yok');
  // 2026-10-17: "#hedef" eki ayara kaydirmak icin iframe adresine eklenir; sayfa yine yalniz tepsideki mevcut giris uzerinden acilir
  assert.ok(sec.includes(`function openPage(href) { var parts = String(href).split('#'), a = q('#hxTray a[data-sheet][href="' + parts[0] + '"]'); closePanel(); if (!a) return; a.click();`), 'sayfalar yalniz tepsideki mevcut giris uzerinden acilir');
  // Dis kaynakli metin (onay araci adi, fikir basligi, oneri) her yerde kacislanir
  assert.match(sec, /esc\(r\[0\]\)/); assert.match(sec, /esc\(r\[1\] \|\| ''\)/);
  // Kart tercihi: bilinmeyen kimlik atilir, dizi olmayan deger reddedilir, bozuk kayit tum kartlara doner
  const st = mem(); assert.equal(P.load(st).cards.length, 8); assert.deepEqual(P.set('cards', ['sys', 'yok', 'briefing'], st).cards, ['sys', 'briefing'], 'kullanicinin sirasi korunur'); assert.throws(() => P.set('cards', 'sys', st));
  st.setItem(P.KEY, JSON.stringify({ cards: 'x' })); assert.equal(P.load(st).cards.length, 8);
  const css = read('assets/hud-vnext.css'); const pa = css.indexOf('HUD v2 panelleri'), pb = css.indexOf('HUD v2 yerlesim'); assert.ok(pa > 0 && pb > pa); assert.doesNotMatch(css.slice(pa, pb), /#[0-9a-fA-F]{3,8}\b|rgba?\(\d/, 'sabit renk yok (belirtec)');
  // Sayfa ciftleri: tekrar yok; Turkce arayuzde degismez; tek sozcuk yalniz tam eslesir; diger dillerde Ingilizce gosterilir
  const pairs = require('../apps/hud/assets/hud-i18n-pages.js'); assert.ok(pairs.length > 400); assert.equal(new Set(pairs.map(p => p[0])).size, pairs.length); for (const p of pairs) assert.ok(p.length >= 2 && p.length <= 3 && p[0] && p[1], String(p[0]));
  assert.equal(I.t('Bekleyen onay yok.', 'en'), 'Bekleyen onay yok.', 'ciftler eklenmeden ana HUD etkilenmez');
  I.addPairs(pairs);
  assert.equal(I.t('Bekleyen onay yok.', 'en'), 'No pending approvals.'); assert.equal(I.t('Bekleyen onay yok.', 'tr'), 'Bekleyen onay yok.'); assert.equal(I.t('Bekleyen onay yok.', 'de'), 'No pending approvals.');
  assert.equal(I.t('x · son commit: abc', 'en'), 'x · last commit: abc', 'degisken iceren metinde bilinen ifade');
  assert.equal(I.t('Mergen proje dosyası', 'en'), 'Mergen proje dosyası', 'tek sozcuk metin icinde cevrilmez'); assert.equal(I.t('proje', 'en'), 'project'); assert.equal(I.t('Approvals', 'tr'), 'Onaylar');
  // Sablon ciftleri ({0}): sayiyla birlesen metin tam eslesir; yer tutucu sirasi dilde degisebilir; Turkcede aynen kalir
  assert.equal(I.t('15/16 istek geçti · 1 gerileme', 'en'), '15/16 requests passed · 1 regressions'); assert.equal(I.t('15/16 istek geçti', 'en'), '15/16 requests passed');
  assert.equal(I.t('7 etkin isin 2\'i hesap bekledigi icin atlaniyor (ornek: a, b)', 'en'), '2 of 7 active jobs are skipped because they wait for an account (e.g. a, b)');
  assert.equal(I.t('15/16 istek geçti', 'tr'), '15/16 istek geçti'); assert.ok(!pairs.some(p => /\{\d\}/.test(p[0]) && !/\{\d\}/.test(p[1])), 'sablonun Ingilizcesinde de yer tutucu var');
  const sc = read('assets/hud-surface.css'); assert.match(sc, /html\.hx-embed\[data-theme="light"\]\{[^}]*color-scheme:light/);
  assert.match(read('assets/hud-surface.js'), /if \(html\.getAttribute\('lang'\) === 'tr' && !root\.MergenI18nPages\) load\('\/assets\/hud-i18n-pages\.js', extra\); else extra\(\);/);
});

test('HUD v3: kill switch gorunur ve mevcut acil durdurmaya basar; hizli menu yalniz mevcut ogeleri acar; Ekip karti salt-okunur; sekiz baslikli tepsi', () => {
  const vn = read('assets/hud-vnext.js'); const a = vn.indexOf('// ---------------- HUD v3: saydam ust'), b = vn.indexOf('// ---------------- Yerel sohbet komutlari'); assert.ok(a > 0 && b > a);
  const sec = strip(vn.slice(a, b));
  // Kill switch: yeni uc yok; onay penceresi ve POST index.html'deki mevcut dugmede kalir
  assert.match(sec, /k\.onclick = function \(\) \{ var g = \$\('gKill'\); if \(g\) g\.click\(\); \};/); assert.doesNotMatch(sec, /\/api\/guard|killSwitch:|method:|fetch\(/);
  assert.deepEqual([...new Set([...sec.matchAll(/'(\/api\/[^']+)'/g)].map(m => m[1]))], ['/api/studio', '/api/crew/status'], 'iki salt-okunur uc: render ilerlemesi ve ekip ozeti');
  // Hizli menu: yalniz mevcut dugmeler, paneller ve gorunum tercihi
  const qa = sec.slice(sec.indexOf('function quickAction'), sec.indexOf('function v3Build')); for (const id of ['scrBtn', 'logBtn', 'setupBtn']) assert.match(qa, new RegExp("press\\('" + id + "'\\)"));
  assert.doesNotMatch(qa, /setPref\(|getJSON|approve|send\(/, 'hizli menu tercih yazmaz');
  // Ekip: uzman secmek yalniz mesaj kutusunu doldurur (gondermez); dis kaynakli metin kacislanir
  const ot = sec.slice(sec.indexOf('function openTeam')); assert.match(ot, /i\.value = x\.getAttribute\('data-n'\) \+ ' \(' \+ x\.getAttribute\('data-r'\) \+ '\): '; i\.focus\(\);/); assert.doesNotMatch(ot, /\.submit\(|\$\('send'\)|\.click\(\)/);
  assert.match(sec, /esc\(live\[first\]\)/); assert.match(sec, /esc\(st\.recent\[0\]\.task\)/); assert.match(ot, /esc\(r\.task\)/);
  // Ekip sinyali: olay akisindaki [EKIP] satiri; gorev bitince canli kayit silinir
  const sig = /\[EKIP\] (\S+) · (.+?)(?:: ([\s\S]*)| bitirdi\.?)$/; const s1 = sig.exec('[EKIP] Nova · Video Studio: Bir video hazirla'), s2 = sig.exec('[EKIP] Core · System & Security bitirdi.');
  assert.deepEqual([s1[1], s1[3]], ['Nova', 'Bir video hazirla']); assert.deepEqual([s2[1], s2[3]], ['Core', undefined]); assert.ok(vn.includes(String(sig).slice(1, -1).replace(/\\/g, '\\')) || /teamSignal/.test(vn));
  // Tepsi: 28 girisin tamami sekiz basliga dagitilir; girisler yeniden yazilmaz, tasinir
  const tg = vn.slice(vn.indexOf('var TGROUPS = '), vn.indexOf('var trayCloseGroups')); const own = [...tg.matchAll(/'(\/[a-z-]+)'/g)].map(m => m[1]); const hub = [...vn.slice(vn.indexOf('var HUB = '), vn.indexOf('function openHub')).matchAll(/'(\/[a-z-]+)'/g)].map(m => m[1]);
  const all = own.concat(hub); const idx = read('index.html'); const tray = [...idx.slice(idx.indexOf('id="hxTray"'), idx.indexOf('id="hxTrayTip"')).matchAll(/<a href="(\/[a-z-]+)" data-sheet=/g)].map(m => m[1]);
  assert.equal(tray.length, 37); assert.deepEqual(all.slice().sort(), tray.slice().sort(), 'her sayfa tam bir baslik altinda'); assert.equal(new Set(all).size, all.length);
  assert.ok(vn.includes('AREAS.forEach(function (ar) {'), 'U4: tepsi bes baslik; mevcut baglantilar gizli kalir');
  // Kaydirmasiz sekiz kart ve sabit renk yok
  const css = read('assets/hud-vnext.css'); assert.match(css, /body\.hx2 \.stage>\.col\{display:grid!important;grid-template-rows:none!important;grid-auto-rows:minmax\(0,1fr\)/);
  const pa = css.indexOf('HUD v3: saydam ust'), pb = css.indexOf('HUD v2 yerlesim'); assert.ok(pa > 0 && pb > pa); assert.doesNotMatch(css.slice(pa, pb), /#[0-9a-fA-F]{3,8}\b|rgba?\(\d/, 'sabit renk yok (belirtec)');
  assert.deepEqual(P.SCHEMA.cards.list, ['briefing', 'studio', 'timeline', 'team', 'metrics', 'revenue', 'neural', 'sys']);
  for (const k of ['Team', 'KILL SWITCH', 'RESUME', 'MENU', 'Quick access', 'specialists', 'WORKING', 'STANDBY', 'Social & products']) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row, k); assert.equal(row.length, 12); }
});

test('kisa ekran: icerik sigmazsa otomatik kaydirma kipi; relayout ust kapsamda tanimli (palet ve hizli menu cagirabilir)', () => {
  const src = strip(read('assets/hud-vnext.js'));
  assert.match(src, /function relayout\(\) \{ v2Apply\(\); if \(relayoutFn\) relayoutFn\(\); \}/); assert.doesNotMatch(src, /var relayout = function/, 'yerel tanim kalmadi: disaridan cagri hata veriyordu');
  assert.match(src, /relayoutFn = function \(\) \{ applyDensity\(\); fitTop\(\);/); assert.match(src, /window\.addEventListener\('resize', relayout\)/);
  const fit = src.slice(src.indexOf('function v2Fit()'), src.indexOf('function applyDensity()'));
  assert.match(fit, /s\.scrollHeight > s\.clientHeight \+ 6/); assert.match(fit, /if \(b\.classList\.contains\('hx2-scroll'\)\) \{ if \(key === v2\.fitKey\) return;/, 'kaydirma kipinde gereksiz yeniden olcum yok');
  assert.match(fit, /if \(!v2\.on\) \{ b\.classList\.remove\('hx2-scroll'\)/); assert.doesNotMatch(fit, /fetch\(|getJSON|innerHTML/);
  const css = read('assets/hud-vnext.css'); assert.match(css, /body\.hx2\.hx2-scroll \.stage>\.col\{display:flex!important;flex-direction:column;overflow-y:auto/);
});

test('alt sayfa govde metinleri: dil dosyalari cift sirasina gore eslesir; eksik sira Ingilizce kalir; Turkce arayuz degismez', () => {
  const pairs = require('../apps/hud/assets/hud-i18n-pages.js'); const sf = read('assets/hud-surface.js');
  const langs = (/var L10N = \[([^\]]+)\]/.exec(sf) || [])[1].split(',').map(s => s.trim().replace(/'/g, '')); assert.ok(langs.length >= 1);
  assert.match(sf, /if \(L10N\.indexOf\(lang\) >= 0 && root\.MergenI18nPages && !\(root\.MergenI18nPagesL10n && root\.MergenI18nPagesL10n\[lang\]\)\) load\('\/assets\/hud-i18n-pages-' \+ lang \+ '\.js', ready\); else ready\(\);/, 'dosya adi sabit listeden');
  const have = langs.filter(l => fs.existsSync(path.join(HUD, 'assets', 'hud-i18n-pages-' + l + '.js'))); assert.ok(have.includes('es'), 'en az Ispanyolca');
  I.addPairs(pairs);
  for (const l of have) {
    const L = require('../apps/hud/assets/hud-i18n-pages-' + l + '.js'); const keys = Object.keys(L).map(Number);
    assert.ok(keys.length >= pairs.length - 12, l + ': neredeyse tum metinler cevrili (' + keys.length + '/' + pairs.length + ')');
    for (const k of keys) { assert.ok(Number.isInteger(k) && k >= 0 && k < pairs.length, l + ' sira ' + k); assert.ok(typeof L[k] === 'string' && L[k].trim(), l + ' bos ' + k); }
    // Yapisal tutarlilik: cift basindaki / sonundaki noktalama ve sayi isaretleri korunur (parcali cumleler dogru yere oturur)
    for (const k of keys) { const en = pairs[k][1]; for (const ch of ['·', '(', ')']) { if (en.startsWith(ch)) assert.ok(L[k].startsWith(ch) || (ch === '(' && /^[（(]/.test(L[k])), l + ' #' + k + ' basta ' + ch); } }
    I.addPairs(pairs, l, L);
    assert.equal(I.t('Bekleyen onay yok.', l), L[32]); assert.notEqual(I.t('Bekleyen onay yok.', l), 'No pending approvals.');
  }
  assert.equal(I.t('Bekleyen onay yok.', 'tr'), 'Bekleyen onay yok.'); assert.equal(I.t('Bekleyen onay yok.', 'en'), 'No pending approvals.');
  I.addPairs(pairs, 'xx', { 32: 'x' }); I.addPairs(pairs, 'tr', { 32: 'x' }); I.addPairs(pairs, 'en', { 32: 'x' });
  assert.equal(I.t('Bekleyen onay yok.', 'tr'), 'Bekleyen onay yok.', 'Turkce ve Ingilizce sutunlar dil dosyasiyla degistirilemez'); assert.equal(I.t('Bekleyen onay yok.', 'en'), 'No pending approvals.');
});

// Kod modu K1 (docs/KOD-MODU-PLANI.md §3, karar §6): klavye once; Enter = Sor, Ctrl+Enter = Oner; kisayollar yalniz mevcut dugmelere basar (yeni uc yok).
test('kod modu K1: klavye kisayollari, kip, gecmis ve bos kutu uyarisi', () => {
  const v = read('assets/hud-vnext.js'), tr = read('assets/hud-i18n-tr.js');
  assert.match(v, /\$\('hxCcPrompt'\)\.onkeydown = ccKey;/);
  assert.match(v, /e\.key === 'Enter' && \(e\.ctrlKey \|\| e\.metaKey\)\) \{ e\.preventDefault\(\); \$\('hxCcEdit'\)\.click\(\)/, 'Ctrl+Enter = Oner');
  assert.match(v, /e\.key === 'Enter' && plainKey && !e\.shiftKey\)/, 'Shift+Enter yeni satir kalir');
  assert.match(v, /if \(cc\.running \|\| ccLoopOn\(\)\) \{[^}]*\$\('hxCcStop'\)\.click\(\)/, 'Esc durdurur');
  assert.match(v, /if \(cc\.tabOut\) \{ cc\.tabOut = false; return; \}/, 'Esc sonrasi Tab kutudan cikar (odak tuzagi yok)');
  assert.match(v, /if \(!p\) \{ ccEmpty\(\); return; \}/, 'bos kutu sessizce donmez');
  assert.match(v, /window\.MergenA11y\.say\(msg\)/, 'hata kodu sade cumle');
  const ccCmds = [...v.matchAll(/\{ id: 'cc-[a-z]+', label: '([^']+)', run: function \(\) \{ ccGo\(([^)]*)\); \} \}/g)];
  assert.equal(ccCmds.length, 6); for (const [, label] of ccCmds) assert.ok(tr.includes("['" + label + "', "), label + ' Turkce');
  const ccGo = v.slice(v.indexOf('function ccGo('), v.indexOf('var RISKY')); assert.doesNotMatch(ccGo, /fetch|ccPost|\/api\//, 'palet yalniz dugmeye basar');
});

// Kod modu K2: kip seridi (Sor | Oner | Uygula) ve / komutlari. Uygula yazmaz, onay kuyrugunu acar; komutlar yalniz mevcut dugmelere basar.
test('kod modu K2: kip seridi ve / komutlari yeni uc acmaz, onayi atlamaz', () => {
  const v = read('assets/hud-vnext.js'), tr = read('assets/hud-i18n-tr.js');
  assert.match(v, /id="hxCcModes" class="hx-ccmodes" role="radiogroup"/); assert.match(v, /data-m="ask" aria-checked="true"/);
  assert.match(v, /\$\('hxCcApplyGo'\)\.onclick = function \(\) \{ toggleApprovals\(true\); \};/, 'Uygula yalniz onay kuyrugunu acar');
  const sl = v.slice(v.indexOf('function ccSlash('), v.indexOf('function ccKey('));
  assert.doesNotMatch(sl, /ccPost|fetch|\/api\/|submit\(/, '/ komutlari yalniz dugmeye basar');
  for (const id of ['hxCcStop', 'hxCcRun', 'hxCcLoop', 'hxCcEdit', 'hxCcExtRun']) assert.ok(sl.includes(id), id);
  const cmdSrc = v.slice(v.indexOf('var CC_CMDS'), v.indexOf('function ccSlashList')); const cmds = [...cmdSrc.matchAll(/\['(\/[a-z]+)', '([^']+)'\]/g)].map(m => m[1]); assert.deepEqual(cmds, ['/ask', '/test', '/fix', '/propose', '/claude', '/codex', '/stop', '/help']);
  for (const [, en] of cmdSrc.matchAll(/\['\/[a-z]+', '([^']+)'\]/g)) assert.ok(tr.includes("['" + en + "', "), en + ' Turkce');
  assert.ok(v.includes('if (/^\\//.test(t.value.trim())) ccSlash(t.value);'), 'Enter / ile baslayan metni komut sayar');
});

// Kod modu K3: karma soru. Genel soru normal Mergen sohbetine yalniz metin olarak gider (kod baglami yok); supheli istek Mergen Code'da kalir.
test('kod modu K3: genel soru sinyali temkinli; yonlendirme yalniz metni ana sohbete verir', () => {
  for (const s of ['yarın hava nasıl', 'what is the weather tomorrow', 'saat kaç', 'bana bir şarkı çal', 'yarın toplantım var mı', 'how are you']) assert.equal(P.generalSignal(s), true, s);
  for (const s of ['bu fonksiyon ne yapıyor', 'testler neden başarısız', 'hava durumu dosyası nerede', 'agent.js nasıl çalışıyor', 'bu projede hangi dosyalar değişti', 'mail modülünü düzelt', 'const x = 1;', '', 'kod']) assert.equal(P.generalSignal(s), false, s);
  const v = read('assets/hud-vnext.js');
  assert.ok(v.includes("else if (cc.mode !== 'propose' && P.generalSignal(t.value)) ccGeneral(t.value);"), 'yalniz Sor kipinde; Oner hep kod');
  assert.ok(v.includes("if (!hudChat(v))"), 'yalniz metin gider');
  const hc = v.slice(v.indexOf('function hudChat('), v.indexOf('function ccGo(')); assert.match(hc, /inp\.value = text;/); assert.match(hc, /inp\.focus\(\)/);
  assert.doesNotMatch(hc, /send|fetch|submit|click|dispatchEvent\(new (Keyboard|Submit)/, 'yalniz ana kutuya tasir; gondermez (kullanici Enter basar)');
  assert.ok(v.includes("if (cmd === 'ask' || cmd === 'genel')"));
});

// Kod modu K7: baglam cubugu salt-okunur; yalniz sayfa/bolme acar; acil durdurma HUD'un kendi onayli dugmesine basar.
test('kod modu K7: baglam cubugu yalniz okur ve yonlendirir', () => {
  const v = read('assets/hud-vnext.js'), css = read('assets/hud-vnext.css');
  assert.ok(v.includes('id="hxCtxBar" role="toolbar"'));
  const sec = v.slice(v.indexOf('function deckCost('), v.indexOf('function renderDeck('));
  assert.deepEqual([...sec.matchAll(/'(\/api\/[^']+)'/g)].map(m => m[1]), ['/api/operator/cost'], 'yalniz salt-okunur harcama ozeti');
  assert.doesNotMatch(sec, /ccPost|fetch\(|method:|setPref\(/, 'ayar degistirmez, istek gondermez');
  assert.ok(sec.includes("if (id === 'kill') { var k = $('gKill'); if (k) k.click(); }"), 'acil durdurma mevcut onayli dugmeden');
  for (const p of ['/permissions', '/llm', '/llm#set-cost']) assert.ok(sec.includes("openPage('" + p + "')"), p);
  assert.match(css, /\.hx-ctxbar\{grid-column:1 \/ -1;/); assert.doesNotMatch(css.slice(css.indexOf('.hx-ctxbar{'), css.indexOf('@media (max-width:1366px){.hx-ctx.opt')), /#[0-9a-f]{3,6}\b/i, 'sabit renk yok; belirtec');
  assert.ok(v.includes("if (ev === 'approval:decided') { pollState(); if (cc.awaiting) { cc.awaiting = false; ctxPaint(); } }"));
});

// Kod modu K6: dosya agaci ve @dosya. Yalniz salt-okunur agac ucu; agac ve tamamlama yalniz komut kutusuna "@yol" yazar.
test('kod modu K6: agac salt-okunur; @dosya yalniz metne eklenir; korunan yol istemcide de listelenmez', () => {
  const v = read('assets/hud-vnext.js'), tr = read('assets/hud-i18n-tr.js');
  const sec = v.slice(v.indexOf('function ccChanged('), v.indexOf('function ccSlash('));
  assert.deepEqual([...sec.matchAll(/'(\/api\/[^']+)'/g)].map(m => m[1]), ['/api/mergen-code/tree?path=']); assert.doesNotMatch(sec, /ccPost|fetch\(|method:/);
  assert.ok(sec.includes("? v + ' ' : v) + '@' + p + ' '"), 'agacta dosya = komut kutusuna @yol');
  assert.match(sec, /esc\(e\.name\)/); assert.match(sec, /esc\(p\)/);
  assert.ok(v.includes('if (cc.atq && ccAtComplete(t)) return;'), 'Tab @ tamamlar'); assert.ok(v.includes('if (!ccAtList(this)) ccSlashList(this.value); ccHint();'));
  for (const s of ['Project files', 'Add to context', 'Added to context', 'Context files', 'File tree activates after the next Mergen restart.']) assert.ok(tr.includes("['" + s + "', "), s);
});
