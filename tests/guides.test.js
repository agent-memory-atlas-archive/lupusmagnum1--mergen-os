// Rehberli eslik (guides/1, G0+G1): bicim denetimi, adim ilerleme, acma kapisi, ses yonlendirmesi, sohbet/ses hizli yolu.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const G = require('../services/operator/guides');
const ROOT = path.join(__dirname, '..');
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

const guide = { id: 'demo', title: { tr: 'Deneme', en: 'Demo' }, steps: [
  { say: { tr: 'Bir', en: 'One' } },
  { say: { tr: 'İki', en: 'Two' }, open: 'https://t.me/BotFather', focus: 'telegram' },
  { say: { tr: 'Üç', en: 'Three' }, userOnly: true, done: { connection: 'telegram', status: ['partial', 'connected'] } }] };
function setup() {
  const events = [], opened = [], audits = [];
  G.useGuides({ demo: guide }); G.useBus({ emit: (e, d) => events.push([e, d]) });
  const deps = { killed: () => false, blocked: () => false, open: u => opened.push(u), audit: (a, b, c) => audits.push([b, c]), companionRunning: () => true, connStatus: () => 'missing' };
  return { events, opened, audits, deps };
}

test('depodaki rehberler gecerli; Telegram rehberi yuklenir ve belirtec yalniz kullanicida', () => {
  const all = G.load(); assert.ok(all['telegram-bot'], 'telegram-bot yuklendi');
  for (const f of fs.readdirSync(G.DIR).filter(f => f.endsWith('.json'))) assert.deepEqual(G.validate(JSON.parse(fs.readFileSync(path.join(G.DIR, f), 'utf8'))), [], f);
  const tg = all['telegram-bot'];
  assert.ok(tg.steps.every(s => !s.open || s.open.startsWith('https://')));
  assert.match(tg.steps.find(s => /belirte/.test(s.say.tr) && s.userOnly).say.tr, /söylemeyin/);
  assert.equal(tg.steps.filter(s => s.done).length, 2);
});

test('G4: her rehberin sayfasi, vurgulanan bolumu, ayar adi ve baglantisi gercekten var; dugmeler sayfalarda', () => {
  const pages = {
    '/setup': src('apps/hud/setup.html'),
    '/llm': src('apps/hud/llm.html'),
    '/integrations': src('apps/hud/integrations.html'),
    '/accounts': src('apps/hud/accounts.html'),
    '/remote': src('apps/hud/remote.html')
  };
  const rows = require('../services/connections-overview').ITEMS.map(i => i.id);
  const allow = (src('services/hud-server.js').match(/const ALLOW = \[([^\]]+)\]/) || [])[1] || '';
  const all = G.load();
  assert.deepEqual(Object.keys(all).sort(), [
    'browser-passwords-chrome',
    'browser-passwords-edge',
    'browser-passwords-firefox',
    'composio',
    'composio-app',
    'google-local',
    'llm-anthropic',
    'llm-gemini',
    'llm-openai',
    'llm-openrouter',
    'phone-pair',
    'telegram-bot'
  ]);
  for (const g of Object.values(all)) {
    let page = '/setup';   // rehber dugmesi Setup'ta ya da /llm'de; go olan adim sayfayi degistirir
    if (g.area === 'llm') page = '/llm';
    else if (g.area === 'integrations') page = '/integrations';
    else if (g.area === 'accounts') page = '/accounts';
    else if (g.area === 'remote') page = '/remote';
    for (const [i, s] of g.steps.entries()) {
      if (s.go) { page = s.go.split('#')[0]; assert.ok(pages[page], g.id + ' adim ' + i + ': bilinmeyen sayfa ' + s.go); const h = s.go.split('#')[1]; if (h) assert.match(pages[page], new RegExp('id="' + h + '"')); }
      if (s.focus) assert.ok(new RegExp('id="' + s.focus + '"').test(pages[page]) || (page === '/setup' && rows.includes(s.focus)), g.id + ' adim ' + i + ': vurgu yok ' + s.focus);
      if (s.done && s.done.key) assert.match(allow, new RegExp("'" + s.done.key + "'"), g.id + ': kasaya kaydedilemeyen ad ' + s.done.key);
      if (s.done && s.done.connection) assert.ok(rows.includes(s.done.connection), g.id + ': bilinmeyen baglanti');
      assert.doesNotMatch(s.say.tr + s.say.en, /sk-|AIza|ghp_/, 'rehberde anahtar ornegi yok');
    }
  }
  for (const id of ['llm-openrouter', 'llm-gemini', 'llm-openai', 'llm-anthropic']) assert.match(pages['/llm'], new RegExp('data-guide="' + id + '"'));
  assert.match(pages['/llm'], /hud-guide\.js[\s\S]*MergenGuide\.resume\(\)/);
  assert.match(pages['/setup'], /data-guide="composio"/);
  const sc = src('apps/hud/assets/setup-connections.js'); assert.match(sc, /data-guide="llm-openrouter"/); assert.match(sc, /data-guide="composio"/);
  for (const id of ['google-local', 'composio-app', 'phone-pair']) assert.match(pages['/integrations'], new RegExp('data-guide="' + id + '"'));
  assert.match(pages['/integrations'], /hud-guide\.js[\s\S]*MergenGuide\.resume\(\)/);
  for (const id of ['browser-passwords-chrome', 'browser-passwords-edge', 'browser-passwords-firefox']) assert.match(pages['/accounts'], new RegExp('data-guide="' + id + '"'));
  assert.match(pages['/accounts'], /hud-guide\.js[\s\S]*MergenGuide\.resume\(\)/);
});

test('tarayici parola aktarma rehberleri: zorunlu guvenlik kurallari ve cumleler', () => {
  const all = G.load();
  const browserGuides = ['browser-passwords-chrome', 'browser-passwords-edge', 'browser-passwords-firefox'];
  for (const id of browserGuides) {
    const g = all[id];
    assert.ok(g, id + ' yuklendi');
    // Zorunlu cumle (parola adiminda)
    assert.ok(g.steps.some(s => s.say.tr.includes("Bu parolayı Mergen'e değil, Windows'a giriyorsunuz.")), id + ' zorunlu Windows parolasi cumlesi eksik');
    // Zorunlu son adim
    const lastStep = g.steps[g.steps.length - 1];
    assert.ok(lastStep.say.tr.includes("CSV dosyası parolalarınızı şifresiz tutar. Aktarım bitti; dosyayı kendiniz silin ve Geri Dönüşüm Kutusu'nu boşaltın."), id + ' zorunlu son adim cumlesi eksik');
    // Asla parola istemez, panoya parola koymaz
    for (const s of g.steps) {
      if (s.copy) assert.match(s.copy, /^(?:chrome|edge):\/\/|about:logins/, 'copy yalniz tarayici ic adresi olabilir');
    }
  }
});

test('ayar adi sinyali: yalniz ad var/yok; deger okunmaz; gecersiz ad false', () => {
  const { deps } = setup();
  G.useGuides({ kk: { id: 'kk', title: { tr: 'K', en: 'K' }, steps: [{ say: { tr: 'a', en: 'a' }, go: '/llm#set-key', copy: 'https://openrouter.ai/api/v1', done: { key: 'GUIDE_TEST_KEY' } }, { say: { tr: 'b', en: 'b' } }] } });
  const r = G.start('kk', {}, deps); assert.equal(r.go, '/llm#set-key'); assert.equal(r.copy, 'https://openrouter.ai/api/v1');
  const live = G.depsFrom({}); delete process.env.GUIDE_TEST_KEY;
  assert.equal(G.status({ keySet: live.keySet }).stepDone, false);
  process.env.GUIDE_TEST_KEY = 'x'; assert.equal(G.status({ keySet: live.keySet }).stepDone, true); delete process.env.GUIDE_TEST_KEY;
  assert.equal(live.keySet('path'), false); assert.equal(live.keySet('a b'), false);
  assert.ok(!JSON.stringify(G.status({ keySet: live.keySet })).includes('"x"'));
  G.control('stop', {}, deps);
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: 'x', en: 'x' }, go: 'https://kotu.test/llm' }] }).includes('STEP_GO_0'));
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: 'x', en: 'x' }, go: '/llm#a b' }] }).includes('STEP_GO_0'));
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: 'x', en: 'x' }, copy: 'x'.repeat(201) }] }).includes('STEP_COPY_0'));
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: 'x', en: 'x' }, done: { key: 'kucuk_ad' } }] }).includes('STEP_DONE_0'));
  const hg = src('apps/hud/assets/hud-guide.js'); assert.match(hg, /location\.pathname === go\.split\('#'\)\[0\]/); assert.match(hg, /clipboard\.writeText\(copyText\)/);
});

test('bicim denetimi: http adres, kotu kimlik, bos metin, bilinmeyen durum reddedilir', () => {
  assert.ok(G.validate({ ...guide, id: 'Kötü id' }).includes('GUIDE_ID'));
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: 'x', en: 'x' }, open: 'http://ornek.test' }] }).includes('STEP_OPEN_0'));
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: 'x', en: 'x' }, open: 'javascript:alert(1)' }] }).includes('STEP_OPEN_0'));
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: '', en: 'x' } }] }).includes('STEP_SAY_0'));
  assert.ok(G.validate({ ...guide, steps: [{ say: { tr: 'x', en: 'x' }, done: { connection: 'telegram', status: ['bagli'] } }] }).includes('STEP_DONE_0'));
  assert.ok(G.validate({ ...guide, steps: Array(21).fill({ say: { tr: 'x', en: 'x' } }) }).includes('GUIDE_STEPS'));
});

test('ileri / geri / tekrar / bitir; sayfa yalniz adim acilinca, tekrarda yeniden acilmaz; denetim kaydi', () => {
  const { events, opened, audits, deps } = setup();
  const a = G.start('demo', { lang: 'tr' }, deps); assert.equal(a.text, 'Bir'); assert.equal(a.index, 0); assert.equal(opened.length, 0);
  const b = G.control('next', {}, deps); assert.equal(b.text, 'İki'); assert.deepEqual(opened, ['https://t.me/BotFather']); assert.equal(b.focus, 'telegram');
  G.control('repeat', {}, deps); assert.equal(opened.length, 1, 'tekrar sayfayi yeniden acmaz');
  assert.equal(G.control('back', {}, deps).index, 0); assert.equal(G.control('back', {}, deps).index, 0);
  G.control('next', {}, deps); const c = G.control('next', {}, deps); assert.equal(c.userOnly, true); assert.equal(c.last, true);
  const end = G.control('next', {}, deps); assert.deepEqual([end.active, end.finished], [false, true]); assert.equal(G.replyOf(end), 'Rehber bitti.');
  assert.equal(G.status().active, false);
  assert.deepEqual(audits.map(x => x[0]), ['guide:start', 'guide:finish']);
  assert.ok(events.some(e => e[0] === 'guide:step') && events.some(e => e[0] === 'guide:end'));
  assert.throws(() => G.start('yok', {}, deps), /GUIDE_UNKNOWN/);
});

test('kill switch: baslamaz; test modu / kill switch acmayi engeller; durdurma her zaman calisir', () => {
  const { opened, deps } = setup();
  assert.throws(() => G.start('demo', {}, { ...deps, killed: () => true }), /KILL_SWITCH_ACTIVE/);
  G.start('demo', {}, deps); const r = G.control('next', {}, { ...deps, blocked: () => true }); assert.equal(r.opened, false); assert.equal(opened.length, 0);
  assert.equal(G.control('stop', {}, { ...deps, killed: () => true }).active, false);
});

test('ses: centik calisiyorsa centik, degilse HUD; sesli komutta ve sessizde okunmaz', () => {
  const { events, deps } = setup();
  assert.equal(G.start('demo', {}, deps).speak, 'notch');
  assert.equal(G.control('repeat', {}, { ...deps, companionRunning: () => false }).speak, 'hud');
  assert.equal(G.control('repeat', { source: 'voice' }, deps).speak, 'none');
  G.setMuted(true); assert.equal(G.control('repeat', {}, deps).speak, 'none'); assert.equal(G.status().muted, true); G.setMuted(false);
  assert.ok(events.every(e => e[0] !== 'guide:step' || typeof e[1].text === 'string'));
});

test('yerel sinyal: adimin baglanti kosulu saglaninca stepDone', () => {
  const { deps } = setup(); G.start('demo', {}, deps); G.control('next', {}, deps); G.control('next', {}, deps);
  assert.equal(G.status({ connStatus: () => 'missing' }).stepDone, false);
  assert.equal(G.status({ connStatus: () => 'partial' }).stepDone, true);
  G.control('back', {}, deps); assert.equal(G.status({ connStatus: () => 'partial' }).stepDone, null, 'kosulsuz adim');
});

test('hizli yol yalniz rehber acikken ve soz TAMAMEN kontrol sozuyse eslesir', () => {
  const { deps } = setup();
  assert.equal(G.parseControl('tamam'), null, 'rehber kapali');
  G.start('demo', {}, deps);
  assert.equal(G.parseControl('Tamam.'), 'next'); assert.equal(G.parseControl('Hey Mergen, tamam!'), 'next'); assert.equal(G.parseControl('okay'), 'next');
  assert.equal(G.parseControl('geri'), 'back'); assert.equal(G.parseControl('tekrar söyle'), 'repeat'); assert.equal(G.parseControl('rehberi durdur'), 'stop');
  assert.equal(G.parseControl('tamam şunu da yap'), null); assert.equal(G.parseControl('dur'), null, '"dur" sesli sohbeti durdurur, rehberi degil');
  assert.deepEqual(['wake', 'companion', 'hud', undefined].map(G.sourceOf), ['voice', 'notch', 'hud', 'hud']);
  G.control('stop', {}, deps);
});

test('baglanti: ajan hizli yolu, uclar yerel, olaylar akista, centik adimi gosterir, HUD paneli', () => {
  const agent = src('services/core/agent.js');
  assert.match(agent, /G\.parseControl\(text\)/); assert.match(agent, /\(opts\.channel \|\| 'hud'\) === 'hud'/); assert.match(agent, /fast: 'guide'/);
  const r = src('services/hud/routes-operator.js');
  for (const p of ['/api/guides', '/api/guides/status', '/api/guides/start', '/api/guides/control', '/api/guides/mute']) assert.match(r, new RegExp("'" + p.replace(/\//g, '\\/') + "', safe\\([\\s\\S]*?\\{ local: true \\}"));
  const hs = src('services/hud-server.js');
  assert.match(hs, /STREAM_EVENTS = \[[^\]]*'companion:nudge', 'guide:step', 'guide:end'/);
  assert.match(hs, /r\.fast \? \{ fast: r\.fast \}/); assert.match(hs, /followup === true\) \{ const v = require\('\.\/operator\/guides'\)\.parseControl\(text\) \? \{ addressed: true \} : VD\.addressed\(/);
  const py = src('sidecars/companion.py');
  assert.match(py, /elif ev == "guide:step": post\(lambda d=dict\(data\): guide_step\(d\)\)/);
  assert.match(py, /if d\.get\("speak"\) == "notch": say\(t\)/); assert.match(py, /if r\.get\("fast"\) == "guide"/);
  const i18n = JSON.parse(src('config/companion-i18n.json'));
  for (const k of ['guide_ok', 'guide_done', 'guide_closed']) assert.equal(i18n.s[k].length, i18n.langs.length, k);
  assert.ok(i18n.s.guide_ok.every(w => G.CONTROL.next.includes(w)), 'centik balonu tiklamasi bir kontrol sozu gonderir');
  assert.match(src('apps/hud/assets/setup-connections.js'), /data-guide="telegram-bot"/);
  assert.match(src('apps/hud/setup.html'), /hud-guide\.js[\s\S]*MergenGuide\.bind\(document\)/);
  const hg = src('apps/hud/assets/hud-guide.js'); assert.match(hg, /r\.speak === 'hud'/); assert.doesNotMatch(hg, /\.value\s*=/, 'panel hicbir kutuya yazmaz');
});
