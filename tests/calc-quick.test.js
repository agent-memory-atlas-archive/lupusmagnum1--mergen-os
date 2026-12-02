'use strict';
// Hizli yol: Hesap Makinesi dort islem; dugmelere adiyla tiklanir, sonuc ekrandan okunup yerel hesapla karsilastirilir (canli deneme 2026-11-09).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../services/operator/calc-quick');

test('calc-quick: islem kalibi yakalanir; baska cumle modele kalir', () => {
  assert.deepStrictEqual(Q.intent("Hesap Makinesi'ni aç ve 125 çarpı 8 işlemini yap"), { kind: 'calc', a: '125', b: '8', op: '*', label: 'Hesap Makinesi' });
  assert.strictEqual(Q.intent('hesap makinesinde 12,5 artı 3').a, '12.5');
  assert.strictEqual(Q.intent('Hesap makinesinde 100 bölü 4 yap').op, '/');
  assert.strictEqual(Q.intent('hesap makinesi: 9 - 12').op, '-');
  for (const s of ['125 çarpı 8 kaç eder', "Hesap Makinesi'ni aç", 'Hesap makinesinde karekök nerede göster', '']) assert.strictEqual(Q.intent(s), null, s);
  assert.strictEqual(Q.intent('hesap makinesinde 1234567 çarpı 1234567'), null, 'cok uzun');
});

test('calc-quick: ekran degeri Turkce bicimden okunur; tuslar dogru', () => {
  assert.strictEqual(Q.displayNumber('[11] Text \'Ekran değeri 1.000\''), 1000);
  assert.strictEqual(Q.displayNumber('Ekran değeri 12,5'), 12.5);
  assert.strictEqual(Q.displayNumber('Ekran değeri −3'), -3);
  assert.deepStrictEqual(Q.keysFor('12.5'), ['Bir', 'İki', 'Ondalık ayırıcı', 'Beş']);
  assert.strictEqual(Q.expected({ a: '100', b: '0', op: '/' }), null);
});

test('calc-quick: dugmeler sirayla basilir; ekran yerel hesapla uyusmazsa soylenir', async () => {
  const mk = shown => {
    const clicks = [];
    return {
      clicks,
      runTool: async (n, a) => {
        if (n === 'ui_click') {
          if (Array.isArray(a.targets)) clicks.push(...a.targets);
          else if (a.target) clicks.push(a.target);
        }
        return n === 'screen_read' ? JSON.stringify({ text: `[11] Text 'Ekran değeri ${shown}'` }) : (n === 'ui_click' ? '{"done":"clicked"}' : 'ok');
      }
    };
  };
  const it = Q.intent('hesap makinesinde 125 çarpı 8');
  const good = mk('1.000');
  const r = await Q.quick(it, good, { wait: async () => {} });
  assert.deepStrictEqual(good.clicks, ['Temizle', 'Bir', 'İki', 'Beş', 'Çarpılacağı sayı', 'Sekiz', 'Eşittir']);
  assert.ok(r.ok && /1\.000/.test(r.reply));
  const bad = await Q.quick(it, mk('0'), { wait: async () => {} });
  assert.ok(!bad.ok && /benim hesabım/.test(bad.reply));
  const fail = { runTool: async (n, a) => (n === 'ui_click' && ((a.targets && a.targets.includes('Sekiz')) || a.target === 'Sekiz') ? 'HATA: "Sekiz" adli oge bulunamadi.' : n === 'ui_click' ? '{"done":"clicked"}' : '{}') };
  const f = await Q.quick(it, fail, { wait: async () => {} });
  assert.ok(!f.ok && /Sekiz/.test(f.reply));
});

test('calc-quick: tek ui_click cagrisiyla toplu tus dizisi 3 saniyenin altinda tamamlanir', async () => {
  let callCount = 0;
  const agent = {
    runTool: async (n, a) => {
      if (n === 'ui_click') {
        callCount++;
        assert.ok(Array.isArray(a.targets), 'ui_click targets dizisi almali');
        assert.equal(a.targets.length, 7);
        return '{"done":"clicked","clicked":7}';
      }
      if (n === 'screen_read') return JSON.stringify({ text: "[11] Text 'Ekran değeri 1.000'" });
      return 'ok';
    }
  };
  const it = Q.intent('hesap makinesinde 125 çarpı 8');
  const t0 = Date.now();
  const r = await Q.quick(it, agent, { wait: async () => {} });
  const dur = Date.now() - t0;
  assert.equal(callCount, 1, 'ui_click tek cagriya inmis olmali');
  assert.ok(r.ok);
  assert.ok(dur < 3000, `Sure 3000 ms alti olmali, gerceklesen: ${dur} ms`);
});
