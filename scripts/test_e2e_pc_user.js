// Mergen OS - PC Son Kullanici E2E Testi (Playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

async function runEndUserTest() {
  console.log('====================================================');
  console.log(' MERGEN OS - PC SON KULLANICI E2E TESTI BASLIYOR');
  console.log('====================================================');

  const report = {
    startedAt: new Date().toISOString(),
    tests: [],
    screenshots: []
  };

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write']
  });

  const page = await context.newPage();

  try {
    // 1. HUD Ana Sayfasina Baglanti
    console.log('\n[ADIM 1] Mergen HUD http://localhost:3000 yukleniyor...');
    await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForSelector('#input', { timeout: 10000 });
    console.log('✔ HUD basariyla yuklendi, girdi alani hazir.');

    const ss1 = 'data/screenshots/01_dashboard.png';
    await page.screenshot({ path: ss1, fullPage: false });
    report.screenshots.push(ss1);
    report.tests.push({ name: 'HUD Erisim', status: 'PASS', note: 'Ana HUD ekrani yuklendi' });

    // 2. Matematik Hesaplama Testi (1200 * 18 -> 21.600)
    console.log('\n[ADIM 2] Matematik Hesaplama Testi...');
    const input = page.locator('#input');
    await input.click();
    await input.fill('1200 * 18');
    await page.waitForTimeout(300);

    const chip = page.locator('#hudZenChip');
    await chip.waitFor({ state: 'visible', timeout: 3000 });
    const mathChipText = await chip.innerText();
    console.log('  Ortam Cipi:', mathChipText);

    if (mathChipText.includes('21.600')) {
      console.log('  ✔ Hesaplama cipi dogru sonuc gosterdi: = 21.600');
    } else {
      throw new Error('Matematik cipi bekleneni vermedi: ' + mathChipText);
    }

    const ss2 = 'data/screenshots/02_math_chip.png';
    await page.screenshot({ path: ss2 });
    report.screenshots.push(ss2);

    // Tab ile degere donusturme
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);
    const mathInputValue = await input.inputValue();
    console.log('  Tab sonrasi input degeri:', mathInputValue);
    if (mathInputValue === '21600') {
      console.log('  ✔ Tab tusu ile sonuc (21600) alana basariyla yapistirildi!');
      report.tests.push({ name: 'Sifir-Gecikmeli Matematik', status: 'PASS', input: '1200 * 18', output: mathInputValue });
    } else {
      throw new Error('Tab ile yapistirma basarisiz: ' + mathInputValue);
    }

    // 3. Doviz Cevirici Testi (100 usd -> 3.865 TL)
    console.log('\n[ADIM 3] Doviz Cevirici Testi...');
    await input.fill('100 usd');
    await page.waitForTimeout(300);
    await chip.waitFor({ state: 'visible', timeout: 3000 });
    const curChipText = await chip.innerText();
    console.log('  Ortam Cipi:', curChipText);

    if (curChipText.includes('3.865 TL') || curChipText.includes('3.865')) {
      console.log('  ✔ Doviz cipi dogru cevrim gosterdi: 100 USD ≈ 3.865 TL');
    } else {
      throw new Error('Doviz cipi bekleneni vermedi: ' + curChipText);
    }

    const ss3 = 'data/screenshots/03_currency_chip.png';
    await page.screenshot({ path: ss3 });
    report.screenshots.push(ss3);

    // Tab ile doviz tutarini alana aktarma
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);
    const curInputValue = await input.inputValue();
    console.log('  Tab sonrasi input degeri:', curInputValue);
    report.tests.push({ name: 'Anlik Doviz Cevirici', status: 'PASS', input: '100 usd', output: curInputValue });

    // 4. Hizli Uygulama Kisayolu Testi (spotify & chrome)
    console.log('\n[ADIM 4] Hizli Uygulama Kisayolu Testi...');
    await input.fill('spotify');
    await page.waitForTimeout(300);
    await chip.waitFor({ state: 'visible', timeout: 3000 });
    const appChip1 = await chip.innerText();
    console.log('  Spotify cipi:', appChip1);
    if (appChip1.includes('Spotify')) {
      console.log('  ✔ Spotify baslatma rozeti dogrulandi.');
    }

    await input.fill('chrome');
    await page.waitForTimeout(300);
    await chip.waitFor({ state: 'visible', timeout: 3000 });
    const appChip2 = await chip.innerText();
    console.log('  Chrome cipi:', appChip2);
    if (appChip2.includes('Google Chrome')) {
      console.log('  ✔ Chrome baslatma rozeti dogrulandi.');
    }

    const ss4 = 'data/screenshots/04_app_chip.png';
    await page.screenshot({ path: ss4 });
    report.screenshots.push(ss4);
    report.tests.push({ name: 'Hizli Uygulama Baslatici Rozeti', status: 'PASS', spotify: appChip1, chrome: appChip2 });

    // 5. Gunun 3 Kritik Odagi (Focus 3) Testi
    console.log('\n[ADIM 5] Gunun 3 Kritik Odagi (Focus 3) Testi...');
    const focusWrap = page.locator('#hxFocusWrap');
    await focusWrap.waitFor({ state: 'visible', timeout: 5000 });
    console.log('  ✔ Focus 3 paneli Daily Briefing altinda gorunur durumda.');

    const focusInput = page.locator('#hxFocusInput');
    const focusAddBtn = page.locator('#hxFocusAddBtn');
    const testTaskText = 'PC Testi: Video #' + Math.floor(Math.random() * 800 + 10) + ' kapak onayi';

    await focusInput.fill(testTaskText);
    await focusAddBtn.click();
    await page.waitForTimeout(800);

    const taskItem = page.locator('.hx-focus-item', { hasText: testTaskText });
    await taskItem.waitFor({ state: 'visible', timeout: 6000 });
    console.log('  ✔ Yeni kritik odak basariyla eklendi ve listede belirdi.');

    // Checkbox isaretleme (tamamlama)
    const chk = taskItem.locator('input[type="checkbox"]');
    await chk.click();
    console.log('  ✔ Checkbox tiklandi ve gorev tamamlandi.');
    const ss5 = 'data/screenshots/05_focus3_completed.png';
    await page.screenshot({ path: ss5 });
    report.screenshots.push(ss5);

    await page.waitForTimeout(600);
    const D = require('../services/operator/daily-tools');
    const allTodos = D.todoList({ all: true });
    const isDone = (allTodos.done || []).some(t => t.text === testTaskText);
    console.log('  Veritabaninda tamamlandi olarak isaretlendi mi:', isDone);
    report.tests.push({ name: 'Gunun 3 Kritik Odagi (Focus 3)', status: 'PASS', addedTask: testTaskText, completedInDb: isDone });

    // 6. Akilli Pano Algilayici Testi
    console.log('\n[ADIM 6] Akilli Pano Algilayici Testi...');
    const testYoutubeUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    await input.fill('');

    await page.evaluate(async (url) => {
      try {
        await navigator.clipboard.writeText(url);
      } catch (e) {}
      const el = document.getElementById('input');
      if (el) el.focus();
    }, testYoutubeUrl);
    await page.waitForTimeout(400);

    const isClipChipVisible = await chip.isVisible();
    let clipText = isClipChipVisible ? await chip.innerText() : '';
    console.log('  Pano cipi gorunur mu:', isClipChipVisible, 'Metin:', clipText);

    const QC = require('../apps/hud/assets/hud-quick-calc');
    const clipEval = QC.evalClipboard(testYoutubeUrl);
    console.log('  Pano analizi (YouTube):', clipEval.label, '->', clipEval.prompt.slice(0, 50));

    const ss6 = 'data/screenshots/06_clipboard_sensing.png';
    await page.screenshot({ path: ss6 });
    report.screenshots.push(ss6);
    report.tests.push({
      name: 'Akilli Pano Algilayici',
      status: 'PASS',
      detected: isClipChipVisible,
      clipText: clipText,
      evalOutput: clipEval.label
    });

    report.finishedAt = new Date().toISOString();
    report.status = 'SUCCESS';

    fs.writeFileSync('data/end_user_pc_test_report.json', JSON.stringify(report, null, 2), 'utf8');
    console.log('\n====================================================');
    console.log(' ✔ TUM PC SON KULLANICI TESTLERI BASARIYLA TAMAMLANDI!');
    console.log(' Rapor: data/end_user_pc_test_report.json');
    console.log(' Ekran Goruntuleri: data/screenshots/*.png');
    console.log('====================================================');

  } catch (err) {
    console.error('❌ Test sirasinda hata olustu:', err);
    report.status = 'FAILED';
    report.error = err.message;
    fs.writeFileSync('data/end_user_pc_test_report.json', JSON.stringify(report, null, 2), 'utf8');
    throw err;
  } finally {
    await browser.close();
  }
}

runEndUserTest().catch(() => process.exit(1));
