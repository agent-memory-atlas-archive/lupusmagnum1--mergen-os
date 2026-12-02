// Mergen OS - Faz 7 route'lari: Skill platformu (liste, ayrinti, calistirma, mod, Release Gate, yayin, Trust Ledger, Shadow onerileri, Skills Compiler).
// Tum POST'lar yalnizca yerel oturumda. Mod yukseltme ve yayin acik onay basligi ister. Onay gerektiren skill mevcut onay kuyruguna duser.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const CONFIRM_SKILL_MODE = 'SKILL_MODE_CHANGE';
const CONFIRM_SKILL_RELEASE = 'SKILL_RELEASE';
const CONFIRM_SHADOW_SCOPES = 'SHADOW_SCOPES';
const CONFIRM_SKILL_ENABLE = 'SKILL_ENABLE';
const K = n => require('../skills/' + n);

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  const NAME = /^\/api\/skills\/([a-z][a-z0-9-]{1,48})/;
  const sub = s => new RegExp(NAME.source + '\\/' + s + '$');
  const services = () => ({ ...hud.services, agent: hud.agent || (hud.services && hud.services.agent) });
  router
    .add('GET', '/skills', ({ res }) => hud.file(res, path.join(HUD_DIR, 'skills.html')))
    // Yerel magaza (Marketplace M0): ag yok; SKILL.md ice aktarma mevcut tarif skill onay akisina gider
    .add('GET', '/store', ({ res }) => hud.file(res, path.join(HUD_DIR, 'store.html')))
    .add('GET', '/api/store', safe(({ json }) => json(200, K('store').overview())), { local: true })
    .add('GET', '/api/store/tools', safe(({ json }) => json(200, { items: K('store').toolChoices() })), { local: true })
    .add('GET', '/api/store/export', ({ url, json }) => { try { json(200, K('store').exportSkillMd(String(url.searchParams.get('name') || ''), { format: url.searchParams.get('format') === 'agentskills' ? 'agentskills' : 'skill_md' })); } catch (e) { json(400, { error: e.message, code: e.code || 'STORE_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/skill-md/preview', async ({ body, json }) => { try { const b = (await body()) || {}; if (b.zip || b.zipBase64) return json(200, K('store').previewZip(b.zip || b.zipBase64)); json(200, K('store').preview(b.text)); } catch (e) { json(400, { error: e.message, code: e.code || 'STORE_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/skill-md/import', async ({ body, json }) => { try { const b = (await body()) || {}; const crew = hud.services && hud.services.crew; if (b.zip || b.zipBase64) return json(200, await K('store').importZip({ zip: b.zip || b.zipBase64, tools: b.tools, dailyLimit: b.dailyLimit, acknowledge: b.acknowledge === true }, { crew, agent: crew && crew.agent })); json(200, await K('store').importSkillMd({ text: b.text, tools: b.tools, dailyLimit: b.dailyLimit, acknowledge: b.acknowledge === true }, { crew, agent: crew && crew.agent })); } catch (e) { json(400, { error: e.message, code: e.code || 'STORE_FAILED', hits: e.hits }); } }, { local: true })
    .add('POST', '/api/store/zip/preview', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, K('store').previewZip(b.zip || b.data || b.zipBase64)); } catch (e) { json(400, { error: e.message, code: e.code || 'STORE_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/zip/import', async ({ body, json }) => { try { const b = (await body()) || {}; const crew = hud.services && hud.services.crew; json(200, await K('store').importZip({ zip: b.zip || b.data || b.zipBase64, tools: b.tools, dailyLimit: b.dailyLimit, acknowledge: b.acknowledge === true }, { crew, agent: crew && crew.agent })); } catch (e) { json(400, { error: e.message, code: e.code || 'STORE_FAILED', hits: e.hits }); } }, { local: true })
    // Toplu ice aktarma: Claude Code / Codex / Antigravity skill klasorleri salt-okunur taranir; istemci yol degil kimlik gonderir
    .add('GET', '/api/store/local-scan', safe(({ json }) => json(200, K('skill-scan').scan())), { local: true })
    .add('POST', '/api/store/local-scan/import', async ({ body, json }) => { try { const b = (await body()) || {}; const crew = hud.services && hud.services.crew; json(200, await K('skill-scan').importSelected(b.items, {}, { crew, agent: crew && crew.agent })); } catch (e) { json(400, { error: e.message, code: e.code || 'SCAN_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/local-scan/adapt', async ({ body, json }) => { try { const b = (await body()) || {}; const crew = hud.services && hud.services.crew; json(200, await K('skill-adapt').adaptSelected(b.items, {}, { crew, agent: crew && crew.agent, llm: crew && crew.llm })); } catch (e) { json(400, { error: e.message, code: e.code || 'ADAPT_FAILED' }); } }, { local: true })
    // Ajan ice aktarma (vizyon #10): Claude Code / Codex / OpenClaw / Hermes talimat ve hafiza dosyalari; onizleme salt-okunur, ice aktarma kimlikle
    .add('GET', '/api/store/agent-import', safe(({ json }) => json(200, K('agent-import').preview())), { local: true })
    .add('POST', '/api/store/agent-import', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, K('agent-import').importSelected(b.ids, { mind: hud.services && hud.services.mind })); } catch (e) { json(400, { error: e.message, code: e.code || 'IMPORT_FAILED' }); } }, { local: true })
    // Hazir workflow'lar: onayli tarif skill'i + zaman -> mevcut zamanlayici satiri (yalniz kullanici tiklamasiyla)
    .add('GET', '/api/store/advice', safe(({ json }) => json(200, require('../operator/workflow-advisor').report())), { local: true })
    .add('GET', '/api/store/workflows', safe(({ json }) => json(200, { items: K('workflows').list() })), { local: true })
    .add('POST', '/api/store/workflows/schedule', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, K('workflows').schedule(String(b.name || ''), String(b.when || ''))); } catch (e) { json(400, { error: e.message, code: e.code || 'WF_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/workflows/event', async ({ body, json }) => { try { const b = (await body()) || {}; const crew = hud.services && hud.services.crew; const ag = crew && crew.agent; json(200, K('workflows').requestEvent(String(b.name || ''), { type: b.type === 'mail' ? 'mail' : 'file', folder: b.folder, match: b.match, query: b.query }, { requestApproval: ag && typeof ag.requestApproval === 'function' ? (n, a) => ag.requestApproval(n, a, 'hud') : null })); } catch (e) { json(400, { error: e.message + (e.detail ? ' ' + e.detail : ''), code: e.code || 'WF_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/workflows/stop', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, K('workflows').unschedule(b.id)); } catch (e) { json(400, { error: e.message, code: e.code || 'WF_FAILED' }); } }, { local: true })
    // Sabit adimli workflow'lar (operator/flows.js): acmak ve durak sonrasi devam onaylidir; buradaki uclar yalniz istek acar ya da onayli tanimi calistirir
    .add('GET', '/api/flows', safe(({ json }) => { const F = require('../operator/flows'); json(200, { version: F.VERSION, flows: F.list(), templates: F.templates().map(({ def, ...t }) => t), runs: F.runList() }); }), { local: true })
    .add('POST', '/api/flows/request', async ({ body, json }) => { try { const b = (await body()) || {}; const F = require('../operator/flows'); const def = b.template ? (F.templates().find(t => t.name === String(b.template)) || {}).def : b.def; const ag = hud.agent || (hud.services && hud.services.crew && hud.services.crew.agent); json(200, F.requestEnable(def || {}, { requestApproval: ag && typeof ag.requestApproval === 'function' ? (n, a) => ag.requestApproval(n, a, 'hud') : null })); } catch (e) { json(400, { error: e.message, code: e.code || 'FLOW_FAILED', tool: e.tool }); } }, { local: true })
    .add('POST', '/api/flows/run', async ({ body, json }) => { try { const b = (await body()) || {}; const F = require('../operator/flows'); const ag = hud.agent || (hud.services && hud.services.crew && hud.services.crew.agent); const sv = hud.services || {}; json(200, await F.start(String(b.name || ''), { kind: 'manual', input: typeof b.input === 'string' ? b.input : '' }, { runTool: ag ? (n, a, c) => ag.runTool(n, a, { ...(c || {}), wait: true }) : null, requestApproval: ag ? (n, a) => ag.requestApproval(n, a, 'hud') : null, llm: sv.llm, services: sv, ops: sv.ops, notify: sv.notify })); } catch (e) { json(400, { error: e.message, code: e.code || 'FLOW_FAILED' }); } }, { local: true })
    .add('POST', '/api/flows/schedule', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../operator/flows').schedule(String(b.name || ''), String(b.when || ''))); } catch (e) { json(400, { error: e.message, code: e.code || 'FLOW_FAILED' }); } }, { local: true })
    // Yerel webhook: yalniz bu bilgisayardan (uzak oturum kapali) ve workflow anahtariyla; govde dis icerik
    .add('POST', /^\/api\/flows\/hook\/([a-z][a-z0-9-]{2,39})$/, async ({ req, m, body, json }) => { try { const F = require('../operator/flows'); const b = await body().catch(() => ({})); const ag = hud.agent || (hud.services && hud.services.crew && hud.services.crew.agent); const out = await F.hookFire(m[1], req.headers['x-mergen-hook'], b, F.depsFromAgent(ag, hud.services || {})); json(200, { runId: out.runId, status: out.status }); } catch (e) { json(e.code === 'FLOW_HOOK_RATE' ? 429 : e.code === 'FLOW_HOOK_DENIED' ? 403 : 400, { error: e.message, code: e.code || 'FLOW_FAILED' }); } }, { local: true })
    // Calisma gecmisi (salt-okunur): workflow basina son 10 calisma ve adim adim cikti (gizli deger maskeli)
    .add('GET', '/api/flows/runs', safe(({ url, json }) => json(200, { runs: require('../operator/flows').runList(String(url.searchParams.get('name') || '') || null) })), { local: true })
    .add('GET', '/api/flows/run-detail', ({ url, json }) => { try { json(200, require('../operator/flows').runDetail(String(url.searchParams.get('id') || ''))); } catch (e) { json(404, { error: e.message, code: e.code || 'FLOW_FAILED' }); } }, { local: true })
    .add('POST', '/api/flows/hook-key', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../operator/flows').hookCreate(String(b.name || ''))); } catch (e) { json(400, { error: e.message, code: e.code || 'FLOW_FAILED' }); } }, { local: true })
    .add('POST', '/api/flows/remove', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../operator/flows').remove(String(b.name || ''))); } catch (e) { json(400, { error: e.message, code: e.code || 'FLOW_FAILED' }); } }, { local: true })
    // Resmi katalog (Marketplace M1): imzali GitHub katalogu; yalniz kullanici istegiyle indirilir, kurulum magaza onay yolundan gecer
    .add('GET', '/api/store/catalog', safe(({ json }) => json(200, { ...K('catalog').status(), list: K('catalog').packages() })), { local: true })
    .add('POST', '/api/store/catalog/source', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, K('catalog').setSource(b.url)); } catch (e) { json(400, { error: e.message, code: e.code || 'MK_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/catalog/refresh', async ({ json }) => { try { json(200, await K('catalog').refresh()); } catch (e) { json(400, { error: e.message, code: e.code || 'MK_FAILED' }); } }, { local: true })
    .add('POST', '/api/store/catalog/install', async ({ body, json }) => { try { const b = (await body()) || {}; const crew = hud.services && hud.services.crew; json(200, await K('catalog').install(String(b.id || ''), { acknowledge: b.acknowledge === true }, { crew, agent: crew && crew.agent })); } catch (e) { json(400, { error: e.message, code: e.code || 'MK_FAILED', hits: e.hits }); } }, { local: true })
    .add('GET', '/api/skills', safe(({ json }) => { K('registry').reset(); json(200, { items: K('registry').list() }); }))
    .add('GET', '/api/skills/trust', safe(({ json }) => json(200, { skills: K('trust-ledger').summary() })))
    .add('GET', '/api/skills/shadow', safe(({ json }) => json(200, { ...K('shadow-observer').suggest(), available: K('shadow-observer').SCOPES })))
    .add('POST', '/api/skills/shadow/scopes', safe(async ({ req, body, json }) => {
      const b = await body(); const list = Array.isArray(b.scopes) ? b.scopes : [];
      if (list.length && req.headers['x-mergen-confirm'] !== CONFIRM_SHADOW_SCOPES) return json(428, { confirmRequired: CONFIRM_SHADOW_SCOPES, message: `Shadow gozlemcisi su kapsamlardaki mevcut kayitlari OKUYACAK: ${list.join(', ')}. Yalnizca oneri uretir, otomasyon baslatmaz. Onayliyor musunuz?` });
      json(200, { scopes: K('shadow-observer').setScopes(list) });
    }), { local: true })
    .add('GET', '/api/skills/drafts', safe(({ json }) => json(200, { items: K('compiler').drafts() })))
    .add('POST', '/api/skills/compile', safe(async ({ body, json }) => json(200, K('compiler').compile(await body()))), { local: true })
    .add('GET', /^\/api\/skills\/([a-z][a-z0-9-]{1,48})$/, safe(({ m, json }) => json(200, K('registry').detail(m[1]))))
    .add('POST', sub('run'), safe(async ({ m, body, json }) => { const b = await body(); json(200, await K('registry').run(m[1], b.input || {}, { services: services(), channel: 'hud', dryRun: !!b.dryRun })); }), { local: true })
    .add('POST', sub('gate'), safe(async ({ m, json }) => json(200, await K('release-gate').evaluate(m[1], { services: services() }))), { local: true })
    // Etkinlestir: Release Gate -> (gecerse) temali onay penceresi -> draft-only. Onay basligi yoksa mod degismez.
    .add('POST', sub('enable'), safe(async ({ m, req, json }) => {
      const confirmed = req.headers['x-mergen-confirm'] === CONFIRM_SKILL_ENABLE; const r = await K('release-gate').enable(m[1], { services: services(), confirmed });
      if (r.needsConfirm) return json(428, { ...r, confirmRequired: CONFIRM_SKILL_ENABLE, message: `${m[1]} Release Gate'i gecti. Skill 'draft-only' moduna alinacak: calisir ama yalniz taslak uretir; onay gerektiren adimlar yine onay kuyruguna duser. Onayliyor musunuz?` });
      json(200, r);
    }), { local: true })
    .add('POST', sub('release'), safe(async ({ m, req, json }) => {
      if (req.headers['x-mergen-confirm'] !== CONFIRM_SKILL_RELEASE) return json(428, { confirmRequired: CONFIRM_SKILL_RELEASE, message: `${m[1]} skill'inin mevcut surumu onaylanip yayinlanmis olarak isaretlenecek. Mod degismez, deploy yapilmaz. Onayliyor musunuz?` });
      json(200, K('release-gate').release(m[1]));
    }), { local: true })
    .add('POST', sub('mode'), safe(async ({ m, req, body, json }) => {
      const b = await body(); const R = K('registry'); const cur = R.mode(m[1]);
      const confirmed = req.headers['x-mergen-confirm'] === CONFIRM_SKILL_MODE;
      const up = { disabled: 0, passive: 1, 'draft-only': 2, active: 3 }[b.mode] > { disabled: 0, passive: 1, 'draft-only': 2, active: 3 }[cur];
      if (up && !confirmed) return json(428, { confirmRequired: CONFIRM_SKILL_MODE, message: `${m[1]}: '${cur}' -> '${b.mode}'. Skill izin verilen kapsamda calisabilecek; onay gerektiren adimlar yine onay kuyruguna duser. Onayliyor musunuz?` });
      json(200, R.setMode(m[1], String(b.mode || ''), { by: 'user', confirmed }));
    }), { local: true })
    .add('POST', sub('feedback'), safe(async ({ m, body, json }) => {
      const b = await body(); if (!['correction', 'rollback'].includes(b.event)) throw new Error('event: correction|rollback');
      K('registry').get(m[1]); json(200, { recorded: K('trust-ledger').record({ subject: m[1], event: b.event, note: String(b.note || '') }) });
    }), { local: true })
    .add('POST', /^\/api\/skills\/([a-z][a-z0-9-]{1,48})\/request-activate$/, safe(async ({ m, json }) => {
      const name = m[1];
      const { db, audit } = require('../core/db');
      const sk = K('registry').detail(name);
      if (!sk) return json(404, { error: 'Skill bulunamadı: ' + name });
      const info = db.prepare("INSERT INTO approvals(tool, args, reason, channel, status) VALUES (?,?,?,?,?)")
        .run('skill_activate', JSON.stringify({ name, mode: 'active' }), `"${sk.title || name}" becerisi onaylanıp canlıya ('active' moduna) alınsın mı?`, 'hud', 'pending');
      try { audit('user', 'skills:request_activate', `${name} etkinleştirme onayı talep edildi (#${info.lastInsertRowid})`, true); } catch (e) {}
      return json(200, { ok: true, approvalId: info.lastInsertRowid, message: `"${sk.title || name}" becerisi Onay Kuyruğuna (#${info.lastInsertRowid}) eklendi.` });
    }), { local: true })
    .add('GET', '/api/store/skills/personalized', safe(({ json }) => {
      const { db } = require('../core/db');
      let dismissed = [];
      try {
        const r = db.prepare("SELECT v FROM ops_state WHERE k='dismissedSkillDrafts'").get();
        if (r) dismissed = JSON.parse(r.v) || [];
      } catch (e) {}
      const proposals = [
        {
          id: 'sk-daily-briefing',
          name: 'pc-daily-briefing',
          title: 'Günlük PC ve Sistem Özeti',
          purpose: 'Her sabah bilgisayar durumu, son uyarılar ve günlük yapılacakları tek ekranda özetler.',
          instructions: '1. system_status ile CPU, bellek ve disk durumunu kontrol et.\n2. tasks_summary ile bugünkü kritik görevleri listele.\n3. Sonuçları 4 satırda maddeler halinde kullanıcıya sun.',
          tools: ['system_status', 'tasks_summary'],
          habitBasis: 'PC her açıldığında ve sabah saatlerinde düzenli sistem kontrolü yapılması.',
          dailyLimit: 20
        },
        {
          id: 'sk-crypto-tracker',
          name: 'crypto-market-tracker',
          title: 'Canlı Kripto ve Piyasa Radarı',
          purpose: 'BTC, ETH ve SOL fiyatlarını ve son 24 saatin önemli piyasa haberlerini derler.',
          instructions: '1. crypto_price ile BTCUSDT, ETHUSDT fiyatlarını al.\n2. news_headlines(channel="crypto") ile son 5 haberi çek.\n3. Fiyat değişimlerini ve önemli başlıkları net şekilde raporla.',
          tools: ['crypto_price', 'news_headlines'],
          habitBasis: 'Piyasa ve fiyat kontrollerinin günde birden fazla kez tekrarlanması.',
          dailyLimit: 30
        },
        {
          id: 'sk-quick-notes',
          name: 'quick-vault-notes',
          title: 'Hızlı Not ve Görev Arşivleyici',
          purpose: 'Akla gelen fikir ve notları tarihlendirip Mergen kasasına hatasız kaydeder.',
          instructions: '1. Gelen metni düzenle ve note_save ile kaydet.\n2. Benzer eski notları listele ve kullanıcıya kayıt onayını bildir.',
          tools: ['note_save', 'search_notes'],
          habitBasis: 'Gün içinde hızlı not alma ve kayıt oluşturma alışkanlığı.',
          dailyLimit: 40
        },
        {
          id: 'sk-video-assistant',
          name: 'media-production-assistant',
          title: 'Otomatik Video & Karusel Asistanı',
          purpose: 'Gündemdeki sıcak başlıklardan video fikirleri üretip render biletlerini hazırlar.',
          instructions: '1. trend_recent ile en popüler konuları incele.\n2. content_plan ile 1 video fikri oluştur ve stüdyo kuyruğuna ilet.',
          tools: ['trend_recent', 'content_plan'],
          habitBasis: 'Düzenli YouTube ve sosyal medya içerik üretim akışları.',
          dailyLimit: 15
        }
      ].filter(p => !dismissed.includes(p.id));
      json(200, { ok: true, drafts: proposals });
    }), { local: true })
    .add('POST', '/api/store/skills/draft/create', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const { db, audit } = require('../core/db');
      const name = String(b.name || '').trim();
      const title = String(b.title || name).trim();
      const purpose = String(b.purpose || '').trim();
      const instructions = String(b.instructions || '').trim();
      const tools = Array.isArray(b.tools) ? b.tools : ['system_status'];
      const info = db.prepare("INSERT INTO approvals(tool, args, reason, channel, status) VALUES (?,?,?,?,?)")
        .run('skill_activate', JSON.stringify({ name, mode: 'active' }), `Kişiselleştirilmiş yeni beceri "${title}" onaylanıp sisteme eklensin mi?`, 'hud', 'pending');
      try { audit('user', 'store:create_personalized_skill', `${name} becerisi onay kuyruğuna eklendi (#${info.lastInsertRowid})`, true); } catch (e) {}
      json(200, { ok: true, approvalId: info.lastInsertRowid, message: `"${title}" beceri taslağı Onay Kuyruğuna (#${info.lastInsertRowid}) gönderildi.` });
    }), { local: true })
    .add('POST', '/api/store/skills/draft/dismiss', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const id = String(b.id || '').trim();
      const { db } = require('../core/db');
      let dismissed = [];
      try {
        const r = db.prepare("SELECT v FROM ops_state WHERE k='dismissedSkillDrafts'").get();
        if (r) dismissed = JSON.parse(r.v) || [];
      } catch (e) {}
      if (id && !dismissed.includes(id)) dismissed.push(id);
      db.prepare("INSERT INTO ops_state(k,v) VALUES ('dismissedSkillDrafts',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v")
        .run(JSON.stringify(dismissed));
      json(200, { ok: true, dismissed: id });
    }), { local: true });
};
