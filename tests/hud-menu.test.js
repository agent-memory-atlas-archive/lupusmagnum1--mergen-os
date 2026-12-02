// Bölüm 6: Event feed ve Meeting Companion tek yerde dursun (menü ve Ctrl+K paleti).
// Ana HUD üst sırasından meetingBtn ve logBtn kaldırılmış olmalı, menü ve Ctrl+K paletinden açılabilmeli,
// DOM erişimleri null-safe olmalı ve sayfa/betik yüklenirken null reference hatası vermemelidir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');

test('Bölüm 6: index.html üst sırasında meetingBtn ve logBtn düğmeleri bulunmaz', () => {
  const idx = read('index.html');
  const cornerMatch = idx.match(/<div class="corner" role="toolbar" aria-label="Mergen controls">([\s\S]*?)<\/div>/);
  assert.ok(cornerMatch, 'corner toolbar bulunmalı');
  const corner = cornerMatch[1];

  // meetingBtn ve logBtn .corner toolbar içinde bulunmamalı
  assert.ok(!corner.includes('id="meetingBtn"'), 'corner toolbar içinde meetingBtn olmamalı');
  assert.ok(!corner.includes('id="logBtn"'), 'corner toolbar içinde logBtn olmamalı');

  // Sayfanın genelinde de üst sıradan kaldırılmış olmalı
  assert.ok(!idx.includes('<a class="cbtn" id="meetingBtn"'), 'üst sıra meetingBtn kaldırılmış olmalı');
  assert.ok(!idx.includes('<button class="cbtn" id="logBtn"'), 'üst sıra logBtn kaldırılmış olmalı');
});

test('Bölüm 6: DOM null-safety — betikler meetingBtn ve logBtn olmadan null reference hatası fırlatmaz', () => {
  const idx = read('index.html');
  const vn = read('assets/hud-vnext.js');

  // index.html içindeki inline kodda direct $('logBtn').onclick olmamalı; null-check ile bağlanmalı
  assert.doesNotMatch(idx, /\$\('logBtn'\)\.onclick\s*=/, "direct $('logBtn').onclick bulunmamalı");
  assert.doesNotMatch(idx, /\$\('meetingBtn'\)\.onclick\s*=/, "direct $('meetingBtn').onclick bulunmamalı");

  // window.openEventFeed ve window.openMeetingCompanion genel yardımcı işlevleri açık bırakılmış olmalı
  assert.match(idx, /window\.openEventFeed\s*=\s*openEventFeed/);
  assert.match(idx, /window\.openMeetingCompanion\s*=\s*openMeetingCompanion/);

  // Sahte DOM ortamında index.html script bloğu ve hud-vnext.js null hatası vermeden yüklenir
  const listeners = {};
  const mockDoc = {
    getElementById: (id) => {
      // meetingBtn ve logBtn DOM'da yok
      if (id === 'logBtn' || id === 'meetingBtn') return null;
      return {
        id,
        onclick: null,
        addEventListener: () => {},
        setAttribute: () => {},
        getAttribute: () => null,
        appendChild: () => {},
        classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
        style: {},
      };
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    body: {
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
      appendChild: () => {},
      addEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    documentElement: {
      setAttribute: () => {},
    },
  };

  const sandbox = {
    window: {
      document: mockDoc,
      location: { href: 'http://localhost:3000/', search: '' },
      addEventListener: () => {},
      matchMedia: () => ({ matches: false }),
      localStorage: { getItem: () => null, setItem: () => {} },
    },
    document: mockDoc,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    state: { logs: [] },
    side: () => {},
    icon: () => '',
    esc: s => s,
    $: mockDoc.getElementById,
    q: mockDoc.querySelector,
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);

  // index.html'deki ilgili olay akışı tanım parçası çalıştırıldığında null reference hatası fırlatmamalı
  const snippet = idx.slice(idx.indexOf('/* ---- olay akisi ---- */'), idx.indexOf('let voxT=null;'));
  assert.doesNotThrow(() => {
    vm.runInContext(snippet, sandbox);
  }, 'olay akisi ve meeting companion kod parcasi null reference hatasi vermemeli');

  assert.equal(typeof sandbox.window.openEventFeed, 'function', 'window.openEventFeed tanimli olmali');
  assert.equal(typeof sandbox.window.openMeetingCompanion, 'function', 'window.openMeetingCompanion tanimli olmali');
});

test('Bölüm 6: Menü (quick menu) ve Ctrl+K komut paletinden Meeting Companion ve Event feed açılabilir', () => {
  const vn = read('assets/hud-vnext.js');

  // Hızlı menü QM listesinde ikisi de bulunmalı
  assert.match(vn, /\['log',\s*'Event feed'\]/);
  assert.match(vn, /\['meeting',\s*'Meeting Companion'\]/);

  // quickAction('log') ve quickAction('meeting') null-safe yardimcilari cagirmali
  const qaSection = vn.slice(vn.indexOf('function quickAction'), vn.indexOf('function v3Build'));
  assert.match(qaSection, /press\('logBtn'\)/);
  assert.match(qaSection, /window\.openEventFeed/);
  assert.match(qaSection, /window\.openMeetingCompanion/);

  // COMMANDS içinde ikisi de kayıtlı olmalı (Ctrl+K paleti için)
  assert.match(vn, /\{ id: 'meeting', label: 'Meeting Companion'/);
  assert.match(vn, /\{ id: 'event-feed', label: 'Event feed'/);

  // Ctrl+K paletinde arama testi (İngilizce ve Türkçe çok dilli eşleşme)
  const I = require('../apps/hud/assets/hud-i18n.js');
  function fold(s) { return String(s == null ? '' : s).toLowerCase().replace(/\u0307/g, '').replace(/\u0131/g, 'i'); }
  function anyLang(label) {
    let row = null;
    for (let i = 0; i < I.ROWS.length; i++) {
      if (I.ROWS[i][0] === label) { row = I.ROWS[i]; break; }
    }
    return fold((row || [label]).join('\n'));
  }

  // Meeting Companion: hem İngilizce hem Türkçe aranabilmeli
  const meetingRow = anyLang('Meeting Companion');
  assert.ok(meetingRow.includes('meeting'), 'meeting aramasi eslesmeli');
  assert.ok(meetingRow.includes('companion'), 'companion aramasi eslesmeli');
  assert.ok(meetingRow.includes('toplanti'), 'toplanti aramasi eslesmeli');
  assert.ok(meetingRow.includes('eşlikçi') || meetingRow.includes('eslikci'), 'eşlikçi aramasi eslesmeli');

  // Event feed: hem İngilizce hem Türkçe aranabilmeli
  const eventRow = anyLang('Event feed');
  assert.ok(eventRow.includes('event'), 'event aramasi eslesmeli');
  assert.ok(eventRow.includes('feed'), 'feed aramasi eslesmeli');
  assert.ok(eventRow.includes('olay'), 'olay aramasi eslesmeli');
  assert.ok(eventRow.includes('akış') || eventRow.includes('akiş'), 'akış aramasi eslesmeli');
});

test('Bölüm 6: quickAction ve COMMANDS tetiklendiğinde modal/yardımcı işlevleri çağırır', () => {
  const vn = read('assets/hud-vnext.js');

  // qa parçasını ve COMMANDS'ı simüle edip çalıştıralım
  let feedOpened = false;
  let meetingOpened = false;
  let sheetOpened = null;

  const mockWin = {
    openEventFeed: () => { feedOpened = true; },
    openMeetingCompanion: () => { meetingOpened = true; },
    openSheet: (url, title) => { sheetOpened = { url, title }; },
    location: { href: '' },
  };

  const qaCode = vn.slice(vn.indexOf('function quickAction'), vn.indexOf('function v3Build'));
  const fn = new Function('$', 'window', 'toggleMenu', 'togglePop', 'openInbox', 'openHub', 'openCardPicker', 'q',
    qaCode + '\nreturn quickAction;');

  const $ = (id) => null; // logBtn ve meetingBtn DOM'da yok
  const q = () => null;
  const quickAction = fn($, mockWin, () => {}, () => {}, () => {}, () => {}, () => {}, q);

  // quickAction('log') logBtn null olduğunda window.openEventFeed çağırmalı
  quickAction('log');
  assert.equal(feedOpened, true, "quickAction('log') openEventFeed() cagirmali");

  // quickAction('meeting') meetingBtn null olduğunda window.openMeetingCompanion çağırmalı
  quickAction('meeting');
  assert.equal(meetingOpened, true, "quickAction('meeting') openMeetingCompanion() cagirmali");

  // COMMANDS dizisindeki run fonksiyonları
  const cmdsMatch = vn.match(/var COMMANDS = \[([\s\S]*?)\];/);
  assert.ok(cmdsMatch);
  const cmdsCode = 'return [' + cmdsMatch[1] + '];';
  const getCommands = new Function('window', '$', 'openStudio', 'toggleApprovals', 'focusCard', 'q', 'CARDS', 'togglePop', 'setPref', 'prefs', 'openInbox', 'openHub', 'openCardPicker', 'openPage', 'clipboardTo', 'ccGo',
    cmdsCode);

  let cmdFeed = false, cmdMeeting = false;
  const winForCmds = {
    openEventFeed: () => { cmdFeed = true; },
    openMeetingCompanion: () => { cmdMeeting = true; },
    openSheet: () => {},
    location: { href: '' },
  };
  const cmds = getCommands(winForCmds, $, () => {}, () => {}, () => {}, q, {}, () => {}, () => {}, {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => {});

  const meetingCmd = cmds.find(c => c.id === 'meeting');
  const feedCmd = cmds.find(c => c.id === 'event-feed');
  assert.ok(meetingCmd, 'meeting komutu olmali');
  assert.ok(feedCmd, 'event-feed komutu olmali');

  meetingCmd.run();
  assert.equal(cmdMeeting, true, 'COMMANDS meeting run() calismali');

  feedCmd.run();
  assert.equal(cmdFeed, true, 'COMMANDS event-feed run() calismali');
});

test('Bölüm 8: Ana HUD üst sırası en çok 7 görünür düğme içerir ve rozetli onay düğmesi bulunur', () => {
  const idx = read('index.html');
  const vn = read('assets/hud-vnext.js');

  const cornerMatch = idx.match(/<div class="corner" role="toolbar" aria-label="Mergen controls">([\s\S]*?)<\/div>/);
  assert.ok(cornerMatch, 'corner toolbar bulunmalı');
  const cornerHtml = cornerMatch[1];

  // HTML'deki öğelerden hidden olmayanları say
  const itemMatches = [...cornerHtml.matchAll(/<(?:a|button)\s+[^>]*id="([^"]+)"[^>]*>/g)];
  assert.ok(itemMatches.length > 0, 'corner öğeleri bulunmalı');

  const visibleInHtml = [];
  for (const match of itemMatches) {
    const fullTag = match[0];
    const id = match[1];
    if (!fullTag.includes('hidden')) {
      visibleInHtml.push(id);
    }
  }

  // HTML'de görünür olanlar: chatBtn, topApprBtn, companionBtn, pushBtn, hxPalBtn, hxSetBtn
  assert.deepEqual(visibleInHtml, ['chatBtn', 'topApprBtn', 'companionBtn', 'pushBtn', 'hxPalBtn', 'hxSetBtn']);

  // hud-vnext.js içinde v3Build fonksiyonunda dinamik eklenen düğmeler:
  // hx3Kill görünür, hx3MenuBtn ise hidden = true olarak eklenir.
  // Toplam görünür düğme sayısı = 6 + 1 (hx3Kill) = 7 (en çok 7 kuralına uygun).
  assert.match(vn, /mk\('button',\s*'hx3Kill'/);
  assert.match(vn, /mk\('button',\s*'hx3MenuBtn'[\s\S]*?m\.hidden\s*=\s*true/);

  const totalVisibleCount = visibleInHtml.length + 1; // 6 HTML + 1 hx3Kill
  assert.ok(totalVisibleCount <= 7, `Görünür düğme sayısı (${totalVisibleCount}) en çok 7 olmalı`);

  // topApprBtn onaylar rozeti (#topApprN) içermeli
  assert.match(cornerHtml, /id="topApprBtn"/);
  assert.match(cornerHtml, /id="topApprN"/);

  // Kaldırılan / taşınan düğmeler hidden aria-hidden="true" olmalı
  for (const removedId of ['mobLinkBtn', 'scrBtn', 'setupBtn', 'timelineBtn', 'shieldBtn', 'devBtn']) {
    const regex = new RegExp(`<(?:a|button)[^>]*id="${removedId}"[^>]*hidden`);
    assert.match(cornerHtml, regex, `${removedId} hidden olmalı`);
  }
});

test('Bölüm 8: Çekmece (menü) 5 alan, her alanda en çok 5 giriş ve toplam <= 22 giriş içerir', () => {
  const vn = read('assets/hud-vnext.js');

  const areasMatch = vn.match(/var AREAS = \[([\s\S]*?)\n  \];/);
  assert.ok(areasMatch, 'AREAS dizisi bulunmalı');

  const areasCode = 'return [' + areasMatch[1] + '];';
  const getAreas = new Function(areasCode);
  const areas = getAreas();

  assert.equal(areas.length, 5, 'Tam olarak 5 alan olmalı (Today, Create, Automation, Settings, Help)');

  const areaNames = areas.map(a => a[0]);
  assert.deepEqual(areaNames, ['Today', 'Create', 'Automation', 'Settings', 'Help']);

  let totalEntries = 0;
  for (const area of areas) {
    const [name, list] = area;
    assert.ok(Array.isArray(list), `${name} alanı sayfalar dizisi içermeli`);
    assert.ok(list.length <= 5, `${name} alanında en çok 5 giriş olmalı (şu an: ${list.length})`);
    totalEntries += list.length;
  }

  assert.ok(totalEntries <= 22, `Toplam çekmece girişi <= 22 olmalı (şu an: ${totalEntries})`);
  assert.equal(totalEntries, 17, 'Hedef yapı doğrultusunda tam olarak 17 çekmece girişi bulunmalı');

  // Her alandaki girişlerin doğrulanması
  // Bugün (3): Onaylar, Öneriler, Günün özeti
  assert.deepEqual(areas[0][1], ['/approvals', '/suggestions', '/receipt']);

  // Üret (4): Video, Sosyal, Ürünler ve gelir, Galeri
  assert.deepEqual(areas[1][1], ['/longform', '/social', '/operations', '/gallery']);

  // Otomasyon (2): Beceriler, Otomasyonlar
  assert.deepEqual(areas[2][1], ['/skills', '/automation']);

  // Ayarlar (5): Genel, Mergen\'in beyni, İzinler, Hesaplar ve bağlantılar, Gizlilik
  assert.deepEqual(areas[3][1], ['/settings', '/llm', '/permissions', '/integrations', '/privacy']);

  // Yardım (3): Mergen turu, Sağlık testi, Kurulumu yeniden aç
  assert.deepEqual(areas[4][1], ['/tour', '/self-test', '/welcome']);
});

test('Bölüm 8: Envanter belgesi mevcuttur ve 47 HTML sayfasının tamamını kapsar, hiçbir sayfa silinmemiştir', () => {
  const invPath = path.join(__dirname, '..', 'docs', 'SADELESTIRME-ENVANTER-2026-11.md');
  assert.ok(fs.existsSync(invPath), 'SADELESTIRME-ENVANTER-2026-11.md mevcut olmalı');

  const invContent = fs.readFileSync(invPath, 'utf8');

  // apps/hud altındaki tüm .html sayfaları bulunmalı
  const htmlFiles = fs.readdirSync(HUD).filter(f => f.endsWith('.html'));
  assert.equal(htmlFiles.length, 48, 'Tam olarak 48 adet HTML sayfası bulunmalı (hiçbir sayfa silinmemiştir; +business.html)');

  for (const f of htmlFiles) {
    assert.ok(invContent.includes(`\`${f}\``), `${f} envanter belgesinde listelenmiş olmalı`);
  }
});

