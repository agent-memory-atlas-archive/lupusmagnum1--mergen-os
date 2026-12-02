// Mergen OS - Yeni nesil modullerin kalanlari (2026-10-23 temizliginden sonra). Silinen sahte modullerin testleri kaldirildi;
// yerlerine gelen gercek moduller tests/real-modules.test.js'te, konsey tests/crew-council.test.js'te.
require('./helpers/env');
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');

const { SecondBrain } = require('../services/operator/second-brain');
const { FocusShield } = require('../services/operator/focus-shield');
const { SmartHomeEdge } = require('../services/operator/smart-home');
const { byName } = require('../services/core/tools');

describe('Mergen OS - Yeni Nesil Evrim Modulleri', () => {

  describe('Ikinci Beyin & Semantik Graf', () => {
    let sb;
    beforeEach(() => { sb = new SecondBrain(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-sb-')), 'sb.json')); });

    test('Dugum ekleme ve dogrulama', () => {
      assert.throws(() => sb.addNode({}), /LABEL_REQUIRED/);
      const n1 = sb.addNode({ id: 'k1', label: 'Mergen Mimarisi', type: 'architecture', content: 'Mergen OS 3.0 mikrocekirdek modeli', tags: ['sistem', 'core'] });
      assert.equal(n1.id, 'k1'); assert.equal(n1.label, 'Mergen Mimarisi'); assert.deepEqual(n1.tags, ['sistem', 'core']);
    });

    test('Kenar (iliskisel baglanti) ve self-loop engeli', () => {
      sb.addNode({ id: 'n1', label: 'Kokoro TTS' }); sb.addNode({ id: 'n2', label: 'Ses Motoru' });
      assert.equal(sb.addEdge({ from: 'n1', to: 'n1' }), null);
      const edge = sb.addEdge({ from: 'n1', to: 'n2', relation: 'implements', weight: 2 });
      assert.equal(edge.relation, 'implements');
      assert.equal(sb.addEdge({ from: 'n1', to: 'n2', relation: 'implements' }).weight, 3);
    });

    test('Semantik recall ve baglanti derinligi', () => {
      sb.addNode({ id: 'a1', label: 'Tailscale VPN', content: 'Uzak baglanti ve guvenli tunel', tags: ['ag', 'vpn'] });
      sb.addNode({ id: 'a2', label: 'Mobil HUD', content: 'Telefondan erisim icin mobil arayuz', tags: ['mobil', 'hud'] });
      sb.addEdge({ from: 'a1', to: 'a2', relation: 'enables' });
      const hits = sb.recall('tunel baglanti');
      assert.equal(hits[0].id, 'a1'); assert.equal(hits[0].relations[0].node.id, 'a2');
      const graph = sb.getGraph(); assert.equal(graph.totalNodes, 2); assert.equal(graph.totalEdges, 1);
    });
  });

  describe('Odak Kalkani', () => {
    test('Oturum yonetimi, mola ve durum takibi', () => {
      const f = new FocusShield();
      const s = f.startSession({ durationMin: 45, task: 'Refactoring' });
      assert.equal(s.status, 'active'); assert.equal(f.getStatus().activeSession.task, 'Refactoring');
      assert.equal(f.logBreak({ durationMin: 10, note: 'Kahve' }).durationMin, 10); assert.equal(s.breaks.length, 1);
      assert.equal(f.stopSession().stopped, true); assert.equal(f.getStatus().activeSession, null);
      assert.equal(f.toggleShield(false).shieldEnabled, false);
    });
  });

  describe('Akilli Ev (durust)', () => {
    test('kopru yoksa "aktif edildi" denmez; kopru 2xx donerse iletildi denir', async () => {
      const home = new SmartHomeEdge({ webhookUrl: '' });
      assert.ok(home.getScenes().length >= 4);
      const off = await home.activateScene('sleep'); assert.equal(off.ok, false); assert.equal(off.error, 'SMART_HOME_NOT_CONFIGURED');
      await assert.rejects(() => home.activateScene('bilinmeyen_sahne'), /Gecersiz sahne/);
      assert.throws(() => home.setWebhook('ftp://hatali'), /Gecersiz webhook URL/);
      const got = []; const srv = http.createServer((req, res) => { let b = ''; req.on('data', d => (b += d)); req.on('end', () => { got.push(JSON.parse(b)); res.statusCode = 200; res.end('ok'); }); });
      await new Promise(r => srv.listen(0, '127.0.0.1', r));
      try {
        home.setWebhook(`http://127.0.0.1:${srv.address().port}/hook`);
        const on = await home.activateScene('sleep'); assert.equal(on.ok, true); assert.equal(on.activeScene.id, 'sleep'); assert.equal(got[0].scene, 'sleep');
      } finally { srv.close(); }
    });
  });

  describe('Araclar ve HUD uclari', () => {
    test('kalan araclar tanimli, okuma/ic risk sinifinda; silinenler kayitli degil', () => {
      for (const n of ['second_brain_remember', 'second_brain_recall', 'council_debate', 'focus_shield_status', 'focus_shield_session', 'smart_home_scene', 'handoff_push', 'handoff_pull', 'capability_vault_list']) {
        const t = byName[n]; assert.ok(t, 'yok: ' + n); assert.ok(['read', 'internal'].includes(t.risk), n + ' ' + t.risk); assert.equal(typeof t.run, 'function');
      }
      for (const n of ['digital_product_create', 'digital_product_list', 'ghost_copilot_inspect', 'nightly_forge_scan', 'voice_persona_save']) assert.equal(byName[n], undefined, n);
    });

    test('Ikinci Beyin, Odak Kalkani, Akilli Ev ve Yetenek Kasasi uclari calisir; konsey ekip yokken 503', async () => {
      const HudRouter = require('../services/hud/router'); const registerOps = require('../services/hud/routes-ops');
      const router = new HudRouter({ eventBus: { emit() {} }, services: {}, json(res, code, obj) { res.statusCode = code; res.body = obj; }, body(req) { return Promise.resolve(req.body); } });
      registerOps(router);
      const call = async (method, url, body) => { const res = { statusCode: 0, body: null }; await router.handle({ method, body, socket: { remoteAddress: '127.0.0.1' }, headers: { host: '127.0.0.1' } }, res, new URL('http://127.0.0.1' + url)); return res; };
      const sb = await call('GET', '/api/second-brain?graph=1'); assert.equal(sb.statusCode, 200); assert.ok(sb.body.nodes !== undefined);
      const fsr = await call('GET', '/api/focus/status'); assert.equal(fsr.statusCode, 200); assert.ok(fsr.body.shieldEnabled !== undefined);
      const sh = await call('GET', '/api/smart-home/scenes'); assert.ok(Array.isArray(sh.body.scenes));
      const cv = await call('GET', '/api/capabilities/vault'); assert.ok(Array.isArray(cv.body.capabilities)); assert.ok(Array.isArray(cv.body.recent));
      const cd = await call('POST', '/api/council/debate', { topic: 'x' }); assert.equal(cd.statusCode, 503);
    });
  });

  describe('Yetenekler Kasasi', () => {
    test('yeni ve eski yetenekler ayrilir; kullanici kaydi yalniz kayitli araca dayaniyorsa gorunur', () => {
      const { CapabilityVault } = require('../services/core/capability-vault');
      const vault = new CapabilityVault(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-cv-')), 'v.json'));
      const ids = vault.list().map(i => i.id);
      for (const id of ['second_brain', 'council_debate', 'focus_shield', 'life_trackers', 'mail_insights']) assert.ok(ids.includes(id), id);
      assert.equal(vault.list().find(i => i.id === 'core_orchestrator').status, 'stable');
      assert.equal(vault.register({ id: 'test_ok', name: 'Deneme Yetenegi', tools: ['weather'] }).status, 'new');
      vault.register({ id: 'test_ghost', name: 'Hayalet', tools: ['olmayan_arac'] });
      const recent = vault.getRecent(14).map(r => r.id); assert.ok(recent.includes('test_ok')); assert.ok(!recent.includes('test_ghost'));
      assert.match(vault.promptLine(), /YENI EKLENEN YETENEKLER/);
    });

    test('Ajan sistem talimati yetenek kasasi satirini tasir', () => {
      const p = require('../services/core/agent').systemPrompt('', null);
      assert.ok(p.includes('YENI EKLENEN YETENEKLER:'));
    });
  });

  describe('Gundelik yardimcilar', () => {
    test('Handoff masaustu calisma baglamini saklar ve dondurur', () => {
      const handoff = require('../services/operator/handoff');
      handoff.saveState({ activeTask: 'Test Görevi', lastPrompt: 'Mergen nasılsın?', contextSnippet: 'Çalışma alanı açık' });
      const st = handoff.getState(); assert.equal(st.activeTask, 'Test Görevi'); assert.equal(st.isFresh, true);
    });

    test('Lively duvar kagidi yapilandirmasi ve dinleyicileri hazir', () => {
      const hud = path.join(__dirname, '..', 'apps', 'hud');
      assert.ok(fs.existsSync(path.join(hud, 'LivelyInfo.json'))); assert.ok(fs.existsSync(path.join(hud, 'LivelyProperties.json')));
      const wall = fs.readFileSync(path.join(hud, 'wallpaper.html'), 'utf8'); assert.ok(wall.includes('livelyAudioListener')); assert.ok(wall.includes('livelyPropertyListener'));
    });

    test('Gardirop: hava durumuna gore katman ve aksesuar', () => {
      const advice = require('../services/operator/wardrobe-stylist').getStyleAdvice({ temperatureC: 12, sky: 'yagmurlu', windKmh: 35, rainChance: 80 });
      assert.ok(advice.accessories.includes('Şemsiye')); assert.ok(advice.recommendedLayers.length >= 2);
    });

    test('Seyahat: bavul kontrol listesi', () => {
      const plan = require('../services/operator/trip-planner').generatePackingPlan({ destination: 'Ankara', days: 4, purpose: 'business', season: 'autumn' });
      assert.equal(plan.destination, 'Ankara'); assert.ok(plan.checklist.criticalDocumentsAndTech.length >= 4); assert.ok(plan.checklist.clothingAndWearables.length >= 4);
    });
  });
});
