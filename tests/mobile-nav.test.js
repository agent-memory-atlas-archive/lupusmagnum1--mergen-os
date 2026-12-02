// Tests for Mobile Navigation & Phone Page Tab Consistency (mobile-nav.test.js)
// Validates Bölüm 7 requirements: 12-language tab translations, 5-column bottom dock,
// hash routing, accessibility roles, and panel mapping.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const HUD_DIR = path.resolve(__dirname, '..', 'apps', 'hud');
const mPath = path.join(HUD_DIR, 'm.html');
const mContent = fs.readFileSync(mPath, 'utf8');
const I = require('../apps/hud/assets/hud-i18n.js');
const pairs = require('../apps/hud/assets/hud-i18n-pages.js');
I.addPairs(pairs);

const LANGS = ['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];
// Load page-level localized packs for complete 12-language coverage test
for (const l of LANGS) {
  if (l !== 'en' && l !== 'tr') {
    const pack = require(`../apps/hud/assets/hud-i18n-pages-${l}.js`);
    I.addPairs(pairs, l, pack);
  }
}

test('mobile-nav: alt gezinme cubugu 5 kolonlu cyber dock yapisina ve erisilebilirlik niteliklerine sahiptir', () => {
  // Nav semantik ogesi ve erisilebilir baslik
  assert.match(mContent, /<nav class="bottom-dock"[^>]*aria-label="Mobil gezinme">/);

  // 5 kolonlu grid: 4 sekme + 1 ortalanmis PC ekrani butonu
  assert.match(mContent, /\.bottom-dock\s*\{[^}]*grid-template-columns:\s*1fr 1fr 56px 1fr 1fr/);

  // Sekmeler role="tab" ve aria-selected icerir
  assert.match(mContent, /<button[^>]*class="dock-tab active"[^>]*data-tab="viewChat"[^>]*role="tab"[^>]*aria-selected="true"/);
  assert.match(mContent, /<button[^>]*class="dock-tab"[^>]*data-tab="viewApprovals"[^>]*role="tab"[^>]*aria-selected="false"/);
  assert.match(mContent, /<button[^>]*class="dock-tab"[^>]*data-tab="viewToday"[^>]*role="tab"[^>]*aria-selected="false"/);
  assert.match(mContent, /<button[^>]*class="dock-tab"[^>]*data-tab="viewTimeline"[^>]*role="tab"[^>]*aria-selected="false"/);

  // Ortadaki PC ekrani butonu vox-trigger-btn sinifi ve aciklayici aria-label tasir
  assert.match(mContent, /<button[^>]*class="vox-trigger-btn"[^>]*id="btnPcScreen"[^>]*aria-label="PC ekranını aç"/);

  // Sekme tiklamasi aria-selected durumunu senkronize eder
  assert.match(mContent, /x\.setAttribute\('aria-selected',\s*'false'\)/);
  assert.match(mContent, /b\.setAttribute\('aria-selected',\s*'true'\)/);
});

test('mobile-nav: her alt sekme var olan bir view-panel govdesine baglidir', () => {
  const tabs = [...mContent.matchAll(/class="dock-tab[^"]*"[^>]*data-tab="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(tabs, ['viewChat', 'viewApprovals', 'viewToday', 'viewTimeline']);

  for (const t of tabs) {
    const rx = new RegExp(`class="view-panel[^"]*"[^>]*id="${t}"|id="${t}"[^>]*class="view-panel`);
    assert.match(mContent, rx, `Sekme ${t} icin karsilik gelen view-panel bulunamadi`);
  }
});

test('mobile-nav: alt sekme etiketleri (SOHBET, ONAYLAR, BUGÜN, GEÇMİŞ) 12 dilde eksiksiz cevrilir', () => {
  // 1. SOHBET
  assert.equal(I.t('SOHBET', 'en'), 'CHAT');
  assert.equal(I.t('SOHBET', 'tr'), 'SOHBET');
  assert.equal(I.t('SOHBET', 'de'), 'CHAT');
  assert.equal(I.t('SOHBET', 'ru'), 'ЧАТ');
  assert.equal(I.t('SOHBET', 'ar'), 'الدردشة');
  assert.equal(I.t('SOHBET', 'ja'), 'チャット');
  assert.equal(I.t('SOHBET', 'zh-CN'), '聊天');

  // 2. ONAYLAR (790154a korumasi: Claude tarafindan duzeltildi, dokunulmaz kuralini dogrula)
  assert.equal(I.t('ONAYLAR', 'en'), 'APPROVALS');
  assert.equal(I.t('ONAYLAR', 'tr'), 'ONAYLAR');
  assert.equal(I.t('ONAYLAR', 'es'), 'APROBACIONES');
  assert.equal(I.t('ONAYLAR', 'fr'), 'APPROBATIONS');
  assert.equal(I.t('ONAYLAR', 'de'), 'FREIGABEN');
  assert.equal(I.t('ONAYLAR', 'it'), 'APPROVAZIONI');
  assert.equal(I.t('ONAYLAR', 'pt'), 'APROVAÇÕES');
  assert.equal(I.t('ONAYLAR', 'ru'), 'ОДОБРЕНИЯ');
  assert.equal(I.t('ONAYLAR', 'ar'), 'الموافقات');
  assert.equal(I.t('ONAYLAR', 'ja'), '承認');
  assert.equal(I.t('ONAYLAR', 'ko'), '승인');
  assert.equal(I.t('ONAYLAR', 'zh-CN'), '审批');

  // 3. BUGÜN
  assert.equal(I.t('BUGÜN', 'en'), 'TODAY');
  assert.equal(I.t('BUGÜN', 'tr'), 'BUGÜN');
  assert.equal(I.t('BUGÜN', 'es'), 'HOY');
  assert.equal(I.t('BUGÜN', 'fr'), 'AUJOURD’HUI');
  assert.equal(I.t('BUGÜN', 'de'), 'HEUTE');
  assert.equal(I.t('BUGÜN', 'ru'), 'СЕГОДНЯ');
  assert.equal(I.t('BUGÜN', 'ar'), 'اليوم');
  assert.equal(I.t('BUGÜN', 'zh-CN'), '今天');

  // 4. GEÇMİŞ
  assert.equal(I.t('GEÇMİŞ', 'en'), 'HISTORY');
  assert.equal(I.t('GEÇMİŞ', 'tr'), 'GEÇMİŞ');
  assert.equal(I.t('GEÇMİŞ', 'es'), 'HISTORIAL');
  assert.equal(I.t('GEÇMİŞ', 'fr'), 'HISTORIQUE');
  assert.equal(I.t('GEÇMİŞ', 'de'), 'VERLAUF');
  assert.equal(I.t('GEÇMİŞ', 'it'), 'CRONOLOGIA');
  assert.equal(I.t('GEÇMİŞ', 'pt'), 'HISTÓRICO');
  assert.equal(I.t('GEÇMİŞ', 'ru'), 'ИСТОРИЯ');
  assert.equal(I.t('GEÇMİŞ', 'ar'), 'السجل');
  assert.equal(I.t('GEÇMİŞ', 'ja'), '履歴');
  assert.equal(I.t('GEÇMİŞ', 'ko'), '기록');
  assert.equal(I.t('GEÇMİŞ', 'zh-CN'), '历史');

  // Tum 12 dilde hicbiri bos veya tanimsiz degil
  for (const l of LANGS) {
    for (const word of ['SOHBET', 'ONAYLAR', 'BUGÜN', 'GEÇMİŞ']) {
      const tr = I.t(word, l);
      assert.ok(tr && typeof tr === 'string' && tr.length > 0, `${word} (${l}) ceviri eksik`);
    }
  }
});

test('mobile-nav: sekme title ve aria-label degerleri 12 dilde mevcuttur', () => {
  for (const l of LANGS) {
    for (const title of ['Sohbet', 'Onaylar', 'Bugün', 'Geçmiş', 'PC ekranı', 'PC ekranını aç']) {
      const v = I.t(title, l);
      assert.ok(v && typeof v === 'string' && v.length > 0, `${title} (${l}) ceviri eksik`);
    }
  }
});

test('mobile-nav: openFromLink tum sekme hash yonlendirmelerini kapsar', () => {
  assert.match(mContent, /function openFromLink\(\)/);
  assert.match(mContent, /h === '#onaylar' \|\| h === '#approvals'/);
  assert.match(mContent, /h === '#sohbet' \|\| h === '#chat'/);
  assert.match(mContent, /h === '#bugun' \|\| h === '#bugün' \|\| h === '#today'/);
  assert.match(mContent, /h === '#gecmis' \|\| h === '#geçmiş' \|\| h === '#timeline' \|\| h === '#history'/);
  assert.match(mContent, /h === '#ekran' \|\| h === '#screen'/);
  assert.match(mContent, /h === '#ses'/);
  assert.ok(mContent.includes('/^#onay-(\\d+)$/.exec(h)'));
});

test('mobile-nav: dil tercihi storage olayiyla dinamik guncellenir', () => {
  assert.match(mContent, /window\.addEventListener\('storage',\s*function\(e\)/);
  assert.match(mContent, /e\.key==='mergen\.hud\.prefs'/);
});
