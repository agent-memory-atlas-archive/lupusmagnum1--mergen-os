const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  console.log('🚀 Drag & Drop Kapsamli Kullanici Senaryolari Testi');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await page.goto('http://localhost:3000/');
  await page.waitForTimeout(1000);

  function getCols() {
    return page.evaluate(() => {
      const cols = document.querySelectorAll('.stage > .col');
      return [
        Array.from(cols[0].children).filter(c => c.getAttribute('data-hx-card-key')).map(c => c.getAttribute('data-hx-card-key')),
        Array.from(cols[1].children).filter(c => c.getAttribute('data-hx-card-key')).map(c => c.getAttribute('data-hx-card-key'))
      ];
    });
  }

  // 1. Drag Handle dogrulamasi
  const handles = await page.locator('.hx-drag-handle').all();
  console.log(`Bulunan tutamac (handle) sayisi: ${handles.length}`);
  assert.ok(handles.length >= 6, 'Kartlarin basliklarinda drag tutamaclari olmali');

  // 2. Ilk sira
  const initialCols = await getCols();
  console.log('Baslangic sutunlari:', initialCols);

  // Senaryo A: Handle ile tutarak 'timeline' kartini Col 0'in en tepesine (briefing onune) tasima
  console.log('\n--- Senaryo A: timeline kartini Col 0 en tepesine tasima ---');
  const timeHandle = page.locator('.hx-draggable-card[data-hx-card-key="timeline"] .hx-drag-handle');
  const briefCard = page.locator('.hx-draggable-card[data-hx-card-key="briefing"]');
  const briefBox = await briefCard.boundingBox();

  await timeHandle.dragTo(briefCard, {
    targetPosition: { x: briefBox.width / 2, y: Math.floor(briefBox.height * 0.15) }
  });
  await page.waitForTimeout(600);

  let cols = await getCols();
  console.log('Senaryo A sonrasi sutunlar:', cols);
  assert.equal(cols[0][0], 'timeline', 'timeline artik Col 0 in en basinda olmali');

  // Senaryo B: 'sys' kartini Col 1'den Col 0'in en altina (son kartin altina) tasima
  console.log('\n--- Senaryo B: sys kartini Col 0 en altina tasima ---');
  const sysHandle = page.locator('.hx-draggable-card[data-hx-card-key="sys"] .hx-drag-handle');
  const lastCard0 = page.locator('.stage > .col').first().locator('.hx-draggable-card').last();
  const lastCard0Box = await lastCard0.boundingBox();

  await sysHandle.dragTo(lastCard0, {
    targetPosition: { x: lastCard0Box.width / 2, y: Math.floor(lastCard0Box.height * 0.85) }
  });
  await page.waitForTimeout(600);

  cols = await getCols();
  console.log('Senaryo B sonrasi sutunlar:', cols);
  assert.ok(cols[0].includes('sys'), 'sys karti Col 0 a gecmis olmali');
  assert.equal(cols[0][cols[0].length - 1], 'sys', 'sys karti Col 0 in en altinda olmali');

  // Senaryo C: 'studio' kartini Col 0'dan Col 1'in ortasina (revenue ile neural arasina) tasima
  console.log('\n--- Senaryo C: studio kartini Col 1 ortasina tasima ---');
  const studioCard = page.locator('.hx-draggable-card[data-hx-card-key="studio"]');
  const neuralCard = page.locator('.hx-draggable-card[data-hx-card-key="neural"]');
  const neuralBox = await neuralCard.boundingBox();

  await studioCard.dragTo(neuralCard, {
    targetPosition: { x: neuralBox.width / 2, y: Math.floor(neuralBox.height * 0.2) }
  });
  await page.waitForTimeout(600);

  cols = await getCols();
  console.log('Senaryo C sonrasi sutunlar:', cols);
  assert.ok(cols[1].includes('studio'), 'studio artik Col 1 de olmali');
  const studioIdx = cols[1].indexOf('studio');
  const neuralIdx = cols[1].indexOf('neural');
  assert.equal(studioIdx + 1, neuralIdx, 'studio dogrudan neural in onunde olmali');

  // Senaryo D: Sayfayi yenile (F5) ve siralamanin 100% korundugunu dogrula
  console.log('\n--- Senaryo D: Sayfa yenileme kaliciligi ---');
  await page.reload();
  await page.waitForTimeout(1000);

  const reloadedCols = await getCols();
  console.log('Yenileme sonrasi sutunlar:', reloadedCols);
  assert.deepEqual(reloadedCols, cols, 'Sayfa yenilendikten sonra siralama birebir korunmali');

  console.log('\n🎉 TUM KART SURUKLE BIRAK SENARYOLARI KUSURSUZ GECTI!');
  await browser.close();
})();
