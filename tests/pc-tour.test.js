// Bilgisayar kullanma turu (2026-10-19): sahte araclarla; gercek masaustu yok. Iddia/sonuc uyusmazligi yakalanir, kullanici dosyasina yazilmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../services/operator/pc-tour');

// Sahte Not Defteri: sekmeler; aktif sekmenin metni. lie=true ise ui_type "typed" der ama yazmaz.
function fakeNotepad({ lie = false, userDoc = 'kullanici dosyasi' } = {}) {
  const tabs = [{ title: 'deneme.txt', text: userDoc }]; let act = 0; const log = [];
  const view = () => `Pencere: ${tabs[act].text && act ? '*' + tabs[act].text : tabs[act].title}, Not Defteri (Notepad.exe)\n[1] Window\n    [2] Document 'Metin düzenleyici'${tabs[act].text ? ' = ' + tabs[act].text : ''}`;
  const T = {
    app_open: { run: async () => ({ ok: true }) },
    screen_read: { run: async () => ({ text: view() }) },
    ui_click: { run: async ({ target }) => { log.push('click:' + target); if (target === 'Yeni Sekme Ekle') { tabs.push({ title: 'Adsız', text: '' }); act = tabs.length - 1; } else if (target === 'Sekmeyi Kapat') { tabs.splice(act, 1); act = 0; } return { done: 'clicked' }; } },
    ui_type: { run: async ({ text }) => { log.push('type'); if (act === 0) throw new Error('KULLANICI DOSYASINA YAZILDI'); if (!lie) { let t = tabs[act].text; for (const ch of text) t = ch === '\b' ? t.slice(0, -1) : t + ch; tabs[act].text = t; } return { done: 'typed' }; } },
  };
  return { T, tabs, log };
}

test('Not Defteri: yeni sekmeye yazar, geri okur, siler ve kapatir; kullanici dosyasi degismez', async () => {
  const f = fakeNotepad(); const r = await P.notepad(f.T, { wait: 0, token: 'Mergen deneme 1234' });
  assert.equal(r.state, 'ok', r.detail); assert.equal(f.tabs.length, 1); assert.equal(f.tabs[0].text, 'kullanici dosyasi');
  assert.deepEqual(f.log.filter(l => l.startsWith('click')), ['click:Yeni Sekme Ekle', 'click:Sekmeyi Kapat']);
});

test('Not Defteri yeni pencereyi bos Adsiz sekmeyle acarsa o sekme kullanilir ve kapatilir (yeni sekme acilmaz)', async () => {
  const f = fakeNotepad(); f.tabs.unshift({ title: 'Adsız', text: '' });   // act=0: app_open'in actigi bos sekme
  const orig = f.T.ui_type.run; f.T.ui_type.run = async (a) => { if (f.tabs[0].title === 'deneme.txt') throw new Error('KULLANICI DOSYASINA YAZILDI'); return { done: 'typed', _: await (async () => { let t = f.tabs[0].text; for (const ch of a.text) t = ch === '\b' ? t.slice(0, -1) : t + ch; f.tabs[0].text = t; })() }; };
  const r = await P.notepad(f.T, { wait: 0, token: 'Mergen deneme 1234' });
  assert.equal(r.state, 'ok', r.detail); assert.deepEqual(f.log.filter(l => l.startsWith('click')), ['click:Sekmeyi Kapat']); assert.equal(f.tabs.length, 1); assert.equal(f.tabs[0].text, 'kullanici dosyasi');
});

test('arac "typed" der ama ekranda yoksa: IDDIA/SONUC UYUSMAZLIGI (bad)', async () => {
  const f = fakeNotepad({ lie: true }); const r = await P.notepad(f.T, { wait: 0, token: 'Mergen deneme 1234' });
  assert.equal(r.state, 'bad'); assert.match(r.detail, /UYUSMAZLIGI/);
});

test('yeni sekme acilmazsa hic yazmaz (guvenli taraf)', async () => {
  const f = fakeNotepad(); f.T.ui_click.run = async () => { throw new Error('yok'); };
  const r = await P.notepad(f.T, { wait: 0 }); assert.equal(r.state, 'warn'); assert.ok(!f.log.includes('type'));
});

test('Hesap Makinesi: ekranda 8 -> ok; tiklama "yapildi" ama ekran 0 -> bad', async () => {
  const mk = shown => ({ app_open: { run: async () => ({}) }, screen_read: { run: async () => ({ text: `Pencere: Hesap Makinesi (CalculatorApp.exe)\n[11] Text 'Ekran değeri ${shown()}'` }) }, ui_click: { run: async () => ({ done: 'clicked' }) } });
  assert.equal((await P.calculator(mk(() => '8'), { wait: 0 })).state, 'ok');
  const bad = await P.calculator(mk(() => '0'), { wait: 0 }); assert.equal(bad.state, 'bad'); assert.match(bad.detail, /UYUSMAZLIGI/);
});

test('tur yalniz istenince: varsayilan deneme listesinde yok', () => {
  const H = require('../services/operator/health-scan');
  assert.ok(!H.defaultChecks({}, {}).some(c => /^pc_/.test(c.id))); assert.ok(H.defaultChecks({}, { pc: true }).some(c => c.id === 'pc_notepad'));
  assert.ok(!H.defaultChecks({}, { pc: true, write: false }).some(c => /^pc_/.test(c.id)), 'komut satiri (write=false) turu calistirmaz');
});
