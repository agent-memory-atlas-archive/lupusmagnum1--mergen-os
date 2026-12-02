// Mergen OS - Kullanici Gibi HUD Testi (Drag & Drop + Dinamik Uygulama Baslatici)
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  console.log('🚀 Playwright Chromium baslatiliyor...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  console.log('🌐 HUD sayfasina baglaniliyor: http://localhost:3000/');
  await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  // ==========================================
  // TEST 1: Kart Surukle - Birak (Drag & Drop)
  // ==========================================
  console.log('\n--- TEST 1: Kart Surukle - Birak Testi ---');

  // Kartlarin draggable oldugunu dogrula
  const draggableCards = await page.locator('.hx-draggable-card[draggable="true"]').all();
  console.log(`Bulunan suruklenebilir kart sayisi: ${draggableCards.length}`);
  assert.ok(draggableCards.length >= 4, 'En az 4 suruklenebilir kart olmali');

  // Kart 0 ve Kart 1 tespit et
  const cardBriefing = page.locator('.hx-draggable-card[data-hx-card-key="briefing"]');
  const cardStudio = page.locator('.hx-draggable-card[data-hx-card-key="studio"]');

  const studioBox = await cardStudio.boundingBox();
  assert.ok(studioBox, 'Studio karti bounding box bulunamadi');

  console.log('Surukleme baslatiliyor: Daily briefing -> Video studio (alt yarisina)...');
  await cardBriefing.dragTo(cardStudio, {
    targetPosition: { x: studioBox.width / 2, y: Math.floor(studioBox.height * 0.75) }
  });
  await page.waitForTimeout(600);

  // Yeni siralamayi kontrol et
  const reorderedCards = await page.locator('.hx-draggable-card[draggable="true"]').all();
  const newCard0Key = await reorderedCards[0].getAttribute('data-hx-card-key');
  console.log(`Suruklemeden sonraki kart 0: ${newCard0Key}`);
  assert.equal(newCard0Key, 'studio', 'Video studio karti 1. siraya gecmis olmali');

  // localStorage persistence kontrolu
  const savedOrder = await page.evaluate(() => localStorage.getItem('mergen.hud.card_cols.v1'));
  console.log('Kaydedilen localStorage siralamasi:', savedOrder);
  assert.ok(savedOrder && savedOrder.includes('studio'), 'Yeni sira localStorage a yazilmis olmali');

  // Sayfa yenileme sonrasi kalicilik kontrolu
  console.log('Sayfa yenileniyor...');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  const reloadedCards = await page.locator('.hx-draggable-card[draggable="true"]').all();
  const reloadedCard0Key = await reloadedCards[0].getAttribute('data-hx-card-key');
  console.log(`Sayfa yenilendikten sonra kart 0: ${reloadedCard0Key}`);
  assert.equal(reloadedCard0Key, 'studio', 'Yenilemeden sonra da yeni sira korunmali');
  console.log('✅ TEST 1 BASARILI: Kart surukle-birak ve kalicilik kusursuz calisiyor!');

  // ==========================================
  // TEST 2: Dinamik Uygulama Baslatici
  // ==========================================
  console.log('\n--- TEST 2: Dinamik Uygulama Baslatici Testi ---');

  // Uygulamalarin API den yuklendigini teyit et
  const installedCount = await page.evaluate(() => {
    return (window.MergenQuickCalc && window.MergenQuickCalc.getInstalledApps) 
      ? window.MergenQuickCalc.getInstalledApps().length 
      : 0;
  });
  console.log(`QuickCalc icinde senkronize edilen kurulu uygulama sayisi: ${installedCount}`);
  assert.ok(installedCount >= 50, `En az 50 kurulu uygulama taranmis olmali, bulunan: ${installedCount}`);

  const input = page.locator('#input');
  const chip = page.locator('#hudZenChip');

  // 1. Dinamik Uygulama: Alacritty
  console.log('Girdi kutusuna "alacritty" yaziliyor...');
  await input.fill('alacritty');
  await page.waitForTimeout(300);
  let chipVisible = await chip.isVisible();
  let chipText = await chip.innerText();
  console.log(`Zen Chip Gorunur: ${chipVisible}, Metin: "${chipText}"`);
  assert.ok(chipVisible, 'Chip gorunur olmali');
  assert.ok(chipText.includes('Alacritty') && chipText.includes('Başlat'), 'Alacritty uygulamasi dinamik eslesmeli');

  // 2. Dinamik Uygulama: AnythingLLM
  console.log('Girdi kutusuna "aç anything" yaziliyor...');
  await input.fill('aç anything');
  await page.waitForTimeout(300);
  chipVisible = await chip.isVisible();
  chipText = await chip.innerText();
  console.log(`Zen Chip Gorunur: ${chipVisible}, Metin: "${chipText}"`);
  assert.ok(chipVisible, 'Chip gorunur olmali');
  assert.ok(chipText.includes('AnythingLLM'), 'AnythingLLM uygulamasi dinamik eslesmeli');

  // 3. Hizli Matematik
  console.log('Girdi kutusuna "1250 * 8" yaziliyor...');
  await input.fill('1250 * 8');
  await page.waitForTimeout(300);
  chipText = await chip.innerText();
  console.log(`Hesap Cipi: "${chipText}"`);
  assert.ok(chipText.includes('10.000'), 'Hesap sonucu 10.000 olmali');

  // Tab tusuna basinca girdiye yerlesmeli
  await input.press('Tab');
  const inputVal = await input.inputValue();
  console.log(`Tab sonrasi input degeri: "${inputVal}"`);
  assert.equal(inputVal, '10000', 'Tab ile hesap sonucu yapismali');

  // 4. Hizli Doviz
  console.log('Girdi kutusuna "100 usd" yaziliyor...');
  await input.fill('100 usd');
  await page.waitForTimeout(300);
  chipText = await chip.innerText();
  console.log(`Doviz Cipi: "${chipText}"`);
  assert.ok(chipText.includes('USD') && chipText.includes('TL'), 'Doviz donusumu TRY cinsinden gosterilmeli');

  // 5. Hizli Sistem / Pencere Eylemi
  console.log('Girdi kutusuna "masaüstü" yaziliyor...');
  await input.fill('masaüstü');
  await page.waitForTimeout(300);
  chipText = await chip.innerText();
  console.log(`Pencere Cipi: "${chipText}"`);
  assert.ok(chipText.includes('Masaüstünü Göster'), 'Masaustunu goster eylemi cikmali');

  await input.fill('');
  console.log('✅ TEST 2 BASARILI: Dinamik baslatici, hesap, doviz ve pencere kontrolleri kusursuz calisiyor!');

  // ==========================================
  // TEST 3: Focus 3 Odak Gorevleri
  // ==========================================
  console.log('\n--- TEST 3: Focus 3 Odak Gorevleri Testi ---');
  const focusInput = page.locator('#hxFocusInput');
  const focusAddBtn = page.locator('#hxFocusAddBtn');
  const testTask = 'Kullanici Deneyimi Testi ' + Date.now();

  await focusInput.fill(testTask);
  await focusAddBtn.click();
  await page.waitForTimeout(600);

  const focusItem = page.locator('.hx-focus-item', { hasText: testTask });
  const isItemVisible = await focusItem.isVisible();
  console.log(`Eklenen gorev listede gorunur: ${isItemVisible}`);
  assert.ok(isItemVisible, 'Eklenen odak gorevi listede gorunmeli');

  // Gorevi tamamla (checkbox tikla)
  const chk = focusItem.locator('.hx-focus-chk');
  await chk.click();
  await page.waitForTimeout(600);
  console.log('Gorev tamamlandi olarak isaretlendi.');

  console.log('✅ TEST 3 BASARILI: Focus 3 gorev yonetimi kusursuz calisiyor!');

  await browser.close();
  console.log('\n🎉 TUM KULLANICI SIMULASYON TESTLERI YUZDE YUZ BASARIYLA TAMAMLANDI!');
}

run().catch(err => {
  console.error('❌ TEST HATASI:', err);
  process.exit(1);
});
