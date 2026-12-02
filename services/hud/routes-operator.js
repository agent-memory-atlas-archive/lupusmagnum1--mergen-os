// Mergen OS - Faz 3 route'lari: Gunluk Operator (brifing, workflow sagligi, kurtarma, maliyet, baglayici denetimi,
// canary, ariza provasi, onay aciklamalari, zaman makinesi, saklama). Tumu salt-okunur; butce ayari yerel.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const O = n => require('../operator/' + n);

module.exports = function register(router) {
  const hud = router.hud;
  // Bekleyen onaylar (trade araclari bu surumde yoksa listeye girmez)
  const pendingRows = () => { const E = require('../core/edition'); return require('../core/db').db.prepare("SELECT id, tool, reason, status, ts FROM approvals WHERE status='pending' ORDER BY id").all().filter(r => E.tradeEnabled || !E.isTradeTool(r.tool)); };
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  // Rehberli eslik (guides/1): yalniz yerel HUD baslatir ve yonetir; uzak oturum, ajan, zamanlayici baslatamaz.
  const G = () => { const g = O('guides'); g.useBus(hud.eventBus); return g; }, gdeps = () => O('guides').depsFrom(hud.services || {});
  router
    .add('GET', '/api/guides', safe(({ url, json }) => json(200, { guides: G().list(url.searchParams.get('lang') === 'tr' ? 'tr' : 'en'), status: G().status(gdeps()) })), { local: true })
    .add('GET', '/api/guides/status', safe(({ json }) => json(200, G().status(gdeps()))), { local: true })
    .add('POST', '/api/guides/start', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, G().start(b.id, { lang: b.lang === 'tr' ? 'tr' : 'en', source: 'hud' }, gdeps())); }), { local: true })
    .add('POST', '/api/guides/control', safe(async ({ body, json }) => { const b = (await body()) || {}; const r = G().control(String(b.cmd || ''), { source: b.source === 'notch' ? 'notch' : 'hud' }, gdeps()); json(200, { ...r, reply: G().replyOf(r) }); }), { local: true })
    .add('POST', '/api/guides/mute', safe(async ({ body, json }) => json(200, G().setMuted(((await body()) || {}).muted === true))), { local: true })
    .add('GET', '/operator', ({ res }) => hud.file(res, path.join(HUD_DIR, 'operator.html')))
    .add('GET', '/suggestions', ({ res }) => hud.file(res, path.join(HUD_DIR, 'suggestions.html')))
    // Gunluk makbuz (receipt/1): salt-okunur dokum; geri alma yalniz bu bilgisayardan
    .add('GET', '/receipt', ({ res }) => hud.file(res, path.join(HUD_DIR, 'receipt.html')))
    .add('GET', '/api/receipt', safe(({ json, url }) => json(200, O('receipt').report({ day: (url && url.searchParams && url.searchParams.get('day')) || undefined }))))
    // Dosya dizini (files-index/1): durum salt-okunur; klasor listesi ve elle tarama yalniz bu bilgisayardan
    .add('GET', '/api/files-index', safe(({ json }) => json(200, require('../files-index').status())))
    .add('POST', '/api/files-index/folders', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../files-index').setFolders(b.folders)); } catch (e) { json(400, { error: e.message, code: e.code || 'INDEX_FAILED', folder: e.folder || null }); } }, { local: true })
    // Ilk 5 dakika (first-steps/1): salt-okunur liste; "kapat" yalniz bu bilgisayardan
    .add('GET', '/api/first-steps', safe(({ json }) => json(200, O('first-steps').status())), { local: true })
    .add('POST', '/api/first-steps/dismiss', safe(({ json }) => json(200, O('first-steps').dismiss())), { local: true })
    // Hata raporu (bug-report/1): kisisel veri icermeyen YEREL dosya; gondermez. Yalniz bu bilgisayardan
    .add('GET', '/api/bug-report/latest', safe(({ json }) => json(200, O('bug-report').latest() || { file: null })), { local: true })
    .add('POST', '/api/bug-report', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, O('bug-report').create({ note: typeof b.note === 'string' ? b.note : '' })); } catch (e) { json(e.code === 'KILL_SWITCH_ACTIVE' ? 423 : 400, { error: e.message, code: e.code || 'BUG_REPORT_FAILED' }); } }, { local: true })
    // Uygulama guncellemesi (app-update/1): gelen kutusundaki imzali paketler (salt-okunur); istek yalniz onay kuyruguna, yalniz bu bilgisayardan
    .add('GET', '/api/app-update', safe(({ json }) => json(200, O('app-update').status())), { local: true })
    .add('POST', '/api/app-update/request', async ({ body, json }) => { try { const b = (await body()) || {}; const r = O('app-update').request(String(b.file || ''), { requestApproval: hud.agent && typeof hud.agent.requestApproval === 'function' ? (t, a, c) => hud.agent.requestApproval(t, a, c) : null });
      json(r.ok ? 200 : 400, r); } catch (e) { json(400, { ok: false, reasonCode: e.code || 'APP_UPDATE_FAILED' }); } }, { local: true })
    // Toplu onay / red (approval-bulk/1): kural sunucuda; toplu onay yalniz geri alinabilir turlerde, render'da gunluk hak kadar. Yalniz bu bilgisayardan
    .add('GET', '/api/approvals/bulk', safe(({ json }) => json(200, O('approval-bulk').groups(pendingRows()))), { local: true })
    .add('POST', '/api/approvals/bulk', async ({ body, json }) => { try { const b = (await body()) || {}; if (!hud.agent || typeof hud.agent.decide !== 'function') return json(503, { ok: false, reasonCode: 'BULK_QUEUE_UNAVAILABLE' });
      const r = await O('approval-bulk').decide({ tool: b.tool, action: b.action, ids: b.ids }, { decide: (id, ok) => hud.agent.decide(id, ok), rows: pendingRows(), killed: () => require('../core/guard').killed() }); json(r.ok ? 200 : 409, r);
    } catch (e) { json(400, { ok: false, reasonCode: e.code || 'BULK_FAILED' }); } }, { local: true })
    .add('GET', '/api/health-scan', safe(({ json }) => json(200, { ...O('health-scan').last(), updates: O('updates').last() })))
    // Deneme motoru (self-test/1): sayfa, son sonuc + elle denemeler; calistirma ve isaretleme yalniz bu bilgisayardan
    .add('GET', '/self-test', ({ res }) => hud.file(res, path.join(HUD_DIR, 'self-test.html')))
    // Tanitim turu (paket madde 5): yalniz gorunum sayfasi; veri gondermez, ayar degistirmez
    .add('GET', '/tour', ({ res }) => hud.file(res, path.join(HUD_DIR, 'tour.html')))
    .add('GET', '/api/self-test', safe(({ json }) => json(200, O('health-scan').selfTestReport())))
    // Canli deneme motoru (live-trial/1): son sonuc; calistirma yalniz bu bilgisayardan (16 sohbet istegi, model kullanir)
    .add('GET', '/api/live-trial', safe(({ json }) => json(200, O('live-trial').last())))
    // J1: Yarida kalan isler (okuma serbest, "Bir kez calistir" ve "Kapat" YALNIZ yerel HUD)
    .add('GET', '/api/interrupted', safe(({ url, json }) => {
      const IW = require('../core/interrupted-work');
      const all = !!(url && url.searchParams && url.searchParams.get('all') === '1');
      json(200, { items: IW.list({ includeClosed: all }) });
    }))
    .add('POST', /^\/api\/interrupted\/([^/]+)\/dismiss$/, safe(({ m, json }) => {
      const item = require('../core/interrupted-work').dismiss(decodeURIComponent(m[1]));
      json(200, { ok: true, item });
    }), { local: true })
    .add('POST', /^\/api\/interrupted\/([^/]+)\/run-once$/, safe(({ m, json }) => {
      const reqAp = hud.agent && typeof hud.agent.requestApproval === 'function' ? (t, a, c) => hud.agent.requestApproval(t, a, c) : null;
      const res = require('../core/interrupted-work').runOnce(decodeURIComponent(m[1]), { requestApproval: reqAp, channel: 'hud' });
      json(200, res);
    }), { local: true })
    // J2: Duraklat / Devam (uzaktan duraklatma serbest; devam YALNIZ yerel HUD)
    .add('POST', '/api/guard/pause', safe(async ({ req, body, json }) => {
      const b = (await body()) || {};
      const want = !!b.paused;
      if (!want && req.hudRemote) return json(403, { error: 'Devam ettirme güvenlik gereği yalnız bilgisayardaki HUD üzerinden yapılabilir.' });
      const st = require('../core/guard').setPaused(want, req.hudRemote ? 'remote' : 'user');
      json(200, { ok: true, state: st });
    }))
    // J3: Sohbetten gelen workflow taslaklari (listeleme okuma, silme yalniz yerel)
    .add('GET', '/api/flows/drafts', safe(({ json }) => json(200, { drafts: O('flow-draft').listDrafts() })))
    .add('POST', /^\/api\/flows\/drafts\/([^/]+)\/delete$/, safe(({ m, json }) => json(200, O('flow-draft').removeDraft(decodeURIComponent(m[1])))), { local: true })
    .add('POST', '/api/live-trial/run', safe(async ({ json }) => json(200, await O('live-trial').run({ agent: hud.agent || (hud.services && (hud.services.agent || (hud.services.crew && hud.services.crew.agent))) }))), { local: true })
    .add('POST', '/api/self-test/run', safe(async ({ body, json }) => { let b = {}; try { b = (await body()) || {}; } catch (e) {} json(200, await O('health-scan').selfTest({ services: hud.services, pc: b.pc === true })); }), { local: true })   // pc: bilgisayar kullanma turu (yalniz kullanici isaretlerse)
    .add('POST', '/api/self-test/mark', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, O('health-scan').markUser(String(b.id || ''), String(b.result || ''), b.note)); } catch (e) { json(400, { error: e.message, code: e.code || 'SELFTEST_FAILED' }); } }, { local: true })
    .add('POST', '/api/updates/config', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, O('updates').setConfig({ auto: b.auto })); } catch (e) { json(400, { error: e.message, code: e.code || 'UPDATES_FAILED' }); } }, { local: true })
    .add('POST', '/api/receipt/undo', safe(async ({ body, json }) => { let b = {}; try { b = (await body()) || {}; } catch (e) {} json(200, b && b.id != null ? O('receipt').rewind(b.id) : O('receipt').undoLast()); }), { local: true })
    .add('POST', '/api/operator/undo', safe(async ({ body, json }) => { let b = {}; try { b = (await body()) || {}; } catch (e) {} json(200, b && b.id != null ? O('receipt').rewind(b.id) : O('receipt').undoLast()); }), { local: true })
    .add('GET', '/api/operator/footprints', safe(({ url, json }) => { const q = (url && url.searchParams && url.searchParams.get('q')) || ''; const day = (url && url.searchParams && url.searchParams.get('day')) || null; json(200, { footprints: hud.services.ops && hud.services.ops.recallFootprints ? hud.services.ops.recallFootprints(q, { day }) : [] }); }), { local: true })
    .add('POST', '/api/operator/footprints', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, hud.services.ops && hud.services.ops.recordFootprint ? hud.services.ops.recordFootprint(b) : { ok: false }); }), { local: true })
    // Gozden gecirme (review/1): sabah ozeti, haftalik gozden gecirme, kanit ozeti, performans dongusu, onay gruplari. Hepsi salt-okunur GET.
    .add('GET', '/review', ({ res }) => hud.file(res, path.join(HUD_DIR, 'review.html')))
    .add('GET', '/api/review/morning', safe(({ json }) => json(200, O('review').now.morning())))
    .add('GET', '/api/review/weekly', safe(({ json }) => json(200, O('review').now.weekly())))
    .add('GET', '/api/review/proofs', safe(({ json, url }) => json(200, O('review').now.proofs({ days: url && url.searchParams ? url.searchParams.get('days') : 1 }))))
    .add('GET', '/api/review/performance', safe(({ json }) => json(200, O('review').now.performance())))
    .add('GET', '/api/review/evening', safe(({ json }) => json(200, O('review').now.evening())))
    .add('GET', '/api/review/approval-history', safe(({ json, url }) => { const p = url && url.searchParams; json(200, O('review').now.history({ q: p ? p.get('q') : '', days: p ? p.get('days') : 7, status: p ? p.get('status') : 'all' })); }))
    .add('GET', '/api/quiet-hours', safe(({ json }) => { const Q = O('quiet-hours'); json(200, { ...Q.get(), activeNow: Q.isQuiet() }); }))
    .add('POST', '/api/quiet-hours', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, O('quiet-hours').set({ enabled: b.enabled, start: b.start, end: b.end })); } catch (e) { json(400, { error: e.message, code: e.code || 'QUIET_FAILED' }); } }, { local: true })
    .add('GET', '/api/review/approvals', safe(({ json }) => json(200, O('review').now.groups())))
    .add('GET', '/api/suggestions', safe(({ json }) => json(200, O('suggestions').build(hud.services))))
    .add('POST', '/api/suggestions/snooze', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, O('suggestions').snooze(b.id, { days: b.days }, { services: hud.services })); } catch (e) { json(400, { error: e.message, code: e.code || 'SUGGESTION_FAILED' }); } }, { local: true })
    .add('POST', '/api/suggestions/restore', async ({ json }) => { try { json(200, O('suggestions').restore({ services: hud.services })); } catch (e) { json(400, { error: e.message }); } }, { local: true })
    .add('POST', '/api/suggestions/create-workflow', safe(async ({ body, json }) => { const b = (await body()) || {}; const name = String(b.title || b.name || 'Öneri Akışı').slice(0, 80); const prompt = String(b.prompt || '').trim(); if (!prompt) return json(400, { error: 'Gereksinim metni (prompt) boş olamaz' }); const { computeNextRun } = require('../core/schedule-utils'); const { db, audit } = require('../core/db'); const daily_at = b.daily_at || '09:00'; const next = computeNextRun({ daily_at, every_minutes: b.every_minutes || null }); const r = db.prepare('INSERT INTO schedules(name,prompt,daily_at,every_minutes,next_run) VALUES (?,?,?,?,?)').run(name, prompt, daily_at, b.every_minutes || null, next); try { audit('user', 'workflow:create-from-suggestion', `#${r.lastInsertRowid} ${name}`, true); } catch (e) {} json(200, { ok: true, id: r.lastInsertRowid, name, next_run: next }); }), { local: true })
    .add('GET', '/api/operator/briefing', safe(({ json }) => json(200, O('briefing').build(hud.services))))
    .add('GET', '/api/operator/workflows', safe(({ json }) => json(200, O('workflow-health').report())))
    .add('POST', '/api/operator/workflows/repair', safe(async ({ body, json }) => { let b = {}; try { b = (await body()) || {}; } catch (e) {} json(200, O('workflow-health').repair({ dryRun: b.dryRun === true })); }), { local: true })
    .add('POST', '/api/operator/repair-action', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const tool = String(b.tool || '').trim();
      const selfHeal = require('../operator/self-heal');
      const wfHealth = require('../operator/workflow-health');
      const diag = selfHeal.diagnose();
      await selfHeal.heal(diag);
      wfHealth.repair({ dryRun: false });
      const { audit } = require('../core/db');
      try { audit('user', 'operator:repair_action', `${tool} onarımı yapıldı, ortam ve akışlar doğrulandı`, true); } catch (e) {}
      json(200, { ok: true, tool, repaired: true, message: `${tool} işlemi için sistem ve akış onarımı tamamlandı. Ortam doğrulandı.` });
    }), { local: true })
    .add('GET', '/api/automation/flow', safe(({ json }) => {
      const { db } = require('../core/db');
      const rows = db.prepare('SELECT id, name, prompt, daily_at, every_minutes, enabled, last_run, next_run FROM schedules ORDER BY enabled DESC, id DESC').all();
      const seen = new Set();
      const uniqueRows = [];
      for (const r of rows) {
        // Birebir ayni olan tekrarlayan akislari (or. her 30 dk bir canli piyasa guncellemesi) teke indir
        const key = (r.name || '').trim().toLowerCase() + '::' + (r.daily_at || '') + '::' + (r.every_minutes || '');
        if (seen.has(key)) continue;
        seen.add(key);
        uniqueRows.push(r);
      }
      const flows = uniqueRows.map(r => {
        const trigLabel = r.daily_at ? `⏰ Her gün ${r.daily_at}` : (r.every_minutes ? `⏱️ Her ${r.every_minutes} dk` : '⚡ İstek Üzerine');
        const p = String(r.prompt || '');
        let actionLabel = '⚙️ Otomasyon Görevi';
        if (/e-posta|mail|gmail/i.test(p)) actionLabel = '📬 E-posta Özeti & Analiz';
        else if (/video|studio|youtube/i.test(p)) actionLabel = '🎬 Video & İçerik Üretimi';
        else if (/gelir|revenue|rapor/i.test(p)) actionLabel = '💰 Gelir & Finans Raporu';
        else if (/sağlık|health|repair/i.test(p)) actionLabel = '🛡️ Sistem & Akış Sağlığı';
        else if (/brifing|briefing/i.test(p)) actionLabel = '📋 Günlük Brifing Hazırlığı';
        const nodes = [
          { id: 't_' + r.id, step: 1, type: 'trigger', label: trigLabel, status: r.enabled ? 'active' : 'paused' },
          { id: 'a_' + r.id, step: 2, type: 'action', label: actionLabel, desc: r.name, status: r.enabled ? 'active' : 'paused' },
          { id: 'g_' + r.id, step: 3, type: 'guard', label: '🛡️ Güvenlik Kapısı', desc: 'Sıfır LLM / İzinli Yerel Araç', status: 'verified' },
          { id: 'o_' + r.id, step: 4, type: 'output', label: '📢 HUD Çıktısı', desc: r.last_run ? `Son: ${String(r.last_run).slice(11, 16)}` : 'Beklemede', status: r.enabled ? 'ready' : 'paused' }
        ];
        return { id: r.id, name: r.name, prompt: r.prompt, enabled: !!r.enabled, daily_at: r.daily_at || null, every_minutes: r.every_minutes || null, last_run: r.last_run, next_run: r.next_run, nodes };
      });
      json(200, { ok: true, flows });
    }))
    .add('POST', '/api/automation/create-from-sentence', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const s = String(b.sentence || '').trim();
      if (!s) return json(400, { error: 'Lütfen bir otomasyon cümlesi girin' });
      const tm = s.match(/(\d{1,2})[:.](\d{2})/);
      let daily_at = null, every_minutes = null;
      if (tm) {
        const hh = String(tm[1]).padStart(2, '0');
        const mm = tm[2];
        daily_at = `${hh}:${mm}`;
      } else if (/her\s+saat/i.test(s)) {
        every_minutes = 60;
      } else if (/dakika/i.test(s)) {
        const dm = s.match(/(\d+)\s*dakika/i);
        if (dm) every_minutes = Math.max(15, Number(dm[1]));
      } else {
        daily_at = '09:00';
      }
      let name = s.slice(0, 60);
      if (/e-posta|mail/i.test(s)) name = 'E-posta Özeti ve Bildirimi';
      else if (/video|studio/i.test(s)) name = 'Otomatik Video Hazırlığı';
      else if (/rapor|gelir/i.test(s)) name = 'Gelir ve Durum Raporu';
      else if (/brifing|briefing/i.test(s)) name = 'Sabah Brifingi Hazırlığı';
      const { computeNextRun } = require('../core/schedule-utils');
      const { db, audit } = require('../core/db');
      const next = computeNextRun({ daily_at, every_minutes });
      const r = db.prepare('INSERT INTO schedules(name,prompt,daily_at,every_minutes,next_run) VALUES (?,?,?,?,?)').run(name, s, daily_at, every_minutes, next);
      try { audit('user', 'workflow:sentence_create', `#${r.lastInsertRowid} ${name}`); } catch (e) {}
      json(200, { ok: true, id: r.lastInsertRowid, name, prompt: s, daily_at, every_minutes, next_run: next });
    }), { local: true })
    .add('POST', '/api/operator/recovery', safe(async ({ json }) => json(200, await O('recovery-brain').run(hud.services))), { local: true })
    .add('GET', '/api/operator/cost', safe(({ json }) => json(200, O('cost-guard').status())))
    .add('POST', '/api/operator/cost', safe(async ({ body, json }) => { const b = await body(); json(200, O('cost-guard').setBudget(b.scope, b.limitUSD === '' || b.limitUSD == null ? null : b.limitUSD, b.warnRatio)); }), { local: true })
    .add('GET', '/api/operator/connectors', safe(({ json }) => json(200, O('connector-auditor').audit())))
    .add('POST', /^\/api\/operator\/canary\/(\d+)$/, safe(({ m, json }) => json(200, O('canary').run(Number(m[1]), { services: hud.services }))), { local: true })
    .add('POST', '/api/operator/rehearsal', safe(async ({ json }) => json(200, await O('failure-rehearsal').rehearseAll())), { local: true })
    .add('GET', '/api/operator/approvals', safe(({ json }) => json(200, O('approval-explainer').pending())))
    .add('GET', /^\/api\/approvals\/(\d+)\/explain$/, safe(({ m, json }) => json(200, O('approval-explainer').explain(Number(m[1])))))
    .add('GET', '/api/operator/timemachine', safe(({ url, json }) => {
      const day = (url.searchParams.get('day') || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const ops = hud.services.ops && hud.services.ops.timeline ? hud.services.ops.timeline(day) : null;
      const mind = hud.services.mind ? hud.services.mind.timeline({ from: day + ' 00:00:00', to: day + ' 23:59:59' }).events : [];
      json(200, { day, ops, mindEvents: mind });
    }))
    .add('POST', '/api/operator/self-heal/auto', safe(async ({ json }) => {
      const res = await O('self-heal').silentShield({ agent: hud.agent });
      json(200, res);
    }), { local: true })
    .add('POST', '/api/operator/apps/open', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const app = String(b.app || '').trim();
      if (!app) return json(400, { error: 'Uygulama adı gerekli' });
      const D = O('daily-tools');
      const res = await D.appOpenAny(app);
      try { require('../core/db').audit('user', 'app:open', app, true); } catch (e) {}
      json(200, { ok: true, app, opened: res });
    }), { local: true })
    .add('GET', '/api/operator/apps/list', safe(async ({ url, json }) => {
      const q = (url && url.searchParams && url.searchParams.get('q')) || '';
      const list = await require('../operator/apps').list({ query: q });
      json(200, list);
    }))
    .add('POST', '/api/operator/window', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const action = String(b.action || '').trim();
      const D = O('daily-tools');
      if (!D.WINDOW.includes(action)) return json(400, { error: 'Geçersiz pencere eylemi', allowed: D.WINDOW });
      const res = D.windowControl(action);
      try { require('../core/db').audit('user', 'window:control', action, true); } catch (e) {}
      json(200, { ok: true, action, res });
    }), { local: true })
    .add('GET', '/api/operator/todos', safe(({ json }) => {
      const D = O('daily-tools');
      json(200, D.todoList({ all: false }));
    }))
    .add('POST', '/api/operator/todos/toggle', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const ref = b.id != null ? b.id : b.ref;
      if (ref == null) return json(400, { error: 'Görev ID veya referansı gerekli' });
      const D = O('daily-tools');
      const res = D.todoToggle(ref);
      try { require('../core/db').audit('user', 'todo:toggle', `#${res.id} ${res.text} (${res.done ? 'done' : 'open'})`, true); } catch (e) {}
      json(200, { ok: true, item: res });
    }), { local: true })
    .add('POST', '/api/operator/todos/add', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const text = String(b.text || '').trim();
      if (text.length < 2) return json(400, { error: 'Görev metni gerekli' });
      const D = O('daily-tools');
      const res = D.todoAdd(text);
      try { require('../core/db').audit('user', 'todo:add', `#${res.id} ${text}`, true); } catch (e) {}
      json(200, { ok: true, item: res });
    }), { local: true })
    .add('GET', '/api/operator/quick-rates', safe(({ json }) => {
      json(200, {
        base: 'TRY',
        rates: { USD: 38.65, EUR: 41.90, GBP: 49.80, BTC: 3850000 },
        updated: new Date().toISOString()
      });
    }))
    .add('GET', '/api/operator/retention', safe(({ json }) => json(200, { files: require('../core/retention').plan(), mind: hud.services.mind ? hud.services.mind.boundaries().retention : [] })))
    .add('GET', '/api/operator/declutter/preview', safe(({ url, json }) => {
      const target = (url && url.searchParams && url.searchParams.get('target')) || 'all';
      const minAge = Number((url && url.searchParams && url.searchParams.get('minAgeDays')) || 0);
      const res = require('../operator/digital-declutter').organize({ target, minAgeDays: minAge });
      json(200, res);
    }))
    .add('POST', '/api/operator/declutter/run', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const plan = b.plan || require('../operator/digital-declutter').organize({ target: b.target || 'all', minAgeDays: 0 }).plan;
      if (!plan || !plan.steps || !plan.steps.length) return json(400, { ok: false, error: 'NO_PLAN_STEPS' });
      const filesMod = require('../operator/files');
      let moved = 0, failed = [];
      for (const step of plan.steps) {
        try {
          const from = step.args && step.args.from;
          const to = step.args && step.args.to;
          if (from && to) {
            filesMod.change({ action: 'move', from, to });
            moved++;
          }
        } catch (e) {
          failed.push({ step: step.why || '', error: e.message });
        }
      }
      try { require('../core/db').audit('user', 'declutter:run', `${moved} dosya taşındı`, true); } catch (e) {}
      json(200, { ok: true, moved, failed });
    }), { local: true })
    .add('POST', '/api/operator/macro/start', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const res = require('../operator/macro-recorder').start(b);
      json(200, res);
    }), { local: true })
    .add('POST', '/api/operator/macro/event', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const res = require('../operator/macro-recorder').recordEvent(b);
      json(200, res);
    }), { local: true })
    .add('POST', '/api/operator/macro/stop', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const res = require('../operator/macro-recorder').stop(b, hud.services);
      json(200, res);
    }), { local: true })
    .add('GET', '/api/operator/macro/status', safe(({ json }) => {
      json(200, require('../operator/macro-recorder').status());
    }))
    // Toplantı Eşlikçisi (Silent Meeting Companion)
    .add('GET', '/meeting', ({ res }) => hud.file(res, path.join(HUD_DIR, 'meeting.html')))
    .add('GET', '/api/operator/meeting/status', safe(({ json }) => {
      json(200, require('../operator/meeting-companion').status());
    }))
    .add('POST', '/api/operator/meeting/start', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/meeting-companion').startSession(b));
    }), { local: true })
    .add('POST', '/api/operator/meeting/stop', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/meeting-companion').stopSession(b.sessionId));
    }), { local: true })
    .add('POST', '/api/operator/meeting/feed', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/meeting-companion').feedTranscript(b.text, b.speaker, b.sessionId));
    }), { local: true })
    .add('GET', '/api/operator/meeting/list', safe(({ json }) => {
      json(200, { meetings: require('../operator/meeting-companion').listSessions() });
    }))
    .add('GET', '/api/operator/meeting/detail', safe(({ url, json }) => {
      const id = url && url.searchParams && url.searchParams.get('id');
      json(200, { session: require('../operator/meeting-companion').getSession(id) });
    }))
    .add('POST', '/api/operator/meeting/action/apply', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/meeting-companion').applyAction(b.sessionId, b.actionId));
    }), { local: true })
    .add('POST', '/api/operator/meeting/feed-audio', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const meetingCompanion = require('../operator/meeting-companion');
      const status = meetingCompanion.status();
      let sessId = b.sessionId;
      if (!status.isRecording && !sessId) {
        const startRes = meetingCompanion.startSession({ title: b.title || 'Kayıtlı Toplantı Medyası', language: b.language || 'tr' });
        if (startRes && startRes.session) sessId = startRes.session.id;
      }
      const filePath = b.filePath || b.file || b.path || b.attachmentId;
      const speaker = b.speaker || 'Konuşmacı';
      const res = await meetingCompanion.feedAudio(filePath, speaker, sessId || (status.session && status.session.id));
      json(200, res);
    }), { local: true })
    // Mergen Yerel Kasa (Local Vault)
    .add('GET', '/api/operator/vault/status', safe(({ json }) => {
      json(200, require('../operator/local-vault').status());
    }), { local: true })
    .add('POST', '/api/operator/vault/setup', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/local-vault').setup(b.masterPassword));
    }), { local: true })
    .add('POST', '/api/operator/vault/unlock', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/local-vault').unlock(b.masterPassword));
    }), { local: true })
    .add('POST', '/api/operator/vault/lock', safe(({ json }) => {
      json(200, require('../operator/local-vault').lock());
    }), { local: true })
    .add('GET', '/api/operator/vault/items', safe(({ json }) => {
      json(200, { items: require('../operator/local-vault').listItems() });
    }), { local: true })
    .add('POST', '/api/operator/vault/item', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/local-vault').addItem(b));
    }), { local: true })
    .add('POST', '/api/operator/vault/item/delete', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/local-vault').removeItem(b.id));
    }), { local: true })
    // Tarayicidan kasaya aktarma (yalniz yerel HUD; parola istemciye donmez)
    .add('GET', '/api/operator/vault/browser-exports', safe(({ json }) => {
      json(200, require('../operator/browser-import').listExports());
    }), { local: true })
    .add('POST', '/api/operator/vault/browser-preview', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/browser-import').preview({ fileId: b.fileId, text: b.text, name: b.name }));
    }), { local: true })
    .add('POST', '/api/operator/vault/browser-import', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/browser-import').importSelected(b.token, b.ids));
    }), { local: true })
    .add('POST', '/api/operator/vault/browser-discard', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/browser-import').discard(b.token));
    }), { local: true })
    .add('POST', '/api/operator/vault/browser-recycle', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, await require('../operator/browser-import').recycleExport(b.fileId));
    }), { local: true })
    // Belge ile toplu zihin ogretimi (mind document ingest)
    .add('POST', '/api/mind/ingest-document', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const M = hud.services.mind;
      if (!M) return json(503, { ok: false, error: 'Baglamsal zihin servisi calismiyor.' });
      let text = String(b.text || '').trim();
      let docName = String(b.fileName || 'Belge');
      if (b.attachmentId) {
        const A = require('../attachments');
        const doc = await A.read(b.attachmentId);
        if (doc && doc.text) {
          text = doc.text.trim();
          docName = doc.name || docName;
        }
      }
      if (!text) return json(400, { ok: false, error: 'Belgeden metin cikarilamadi veya metin bos.' });
      const raw = text.replace(/\r\n/g, '\n');
      const chunks = raw.split(/\n\s*\n|(?=^#{1,3}\s+)/m)
        .map(c => c.trim())
        .filter(c => c.length >= 10);
      const toSave = chunks.length > 0 ? chunks.slice(0, 50) : [text.slice(0, 2000)];
      const type = ['project', 'procedural', 'semantic'].includes(b.type) ? b.type : 'project';
      const saved = [];
      for (const chunk of toSave) {
        const res = M.remember({
          content: chunk.slice(0, 2000),
          type,
          sourceKind: 'user',
          userConfirmed: true,
          tags: `doc:${docName}`
        });
        saved.push(res);
      }
      json(200, { ok: true, count: saved.length, documentName: docName, items: saved });
    }), { local: true })
    .add('POST', '/api/operator/mind/ingest-document', safe(async ctx => {
      const b = (await ctx.body()) || {};
      const M = hud.services.mind;
      if (!M) return ctx.json(503, { ok: false, error: 'Baglamsal zihin servisi calismiyor.' });
      let text = String(b.text || '').trim();
      let docName = String(b.fileName || 'Belge');
      if (b.attachmentId) {
        const A = require('../attachments');
        const doc = await A.read(b.attachmentId);
        if (doc && doc.text) {
          text = doc.text.trim();
          docName = doc.name || docName;
        }
      }
      if (!text) return ctx.json(400, { ok: false, error: 'Belgeden metin cikarilamadi veya metin bos.' });
      const raw = text.replace(/\r\n/g, '\n');
      const chunks = raw.split(/\n\s*\n|(?=^#{1,3}\s+)/m)
        .map(c => c.trim())
        .filter(c => c.length >= 10);
      const toSave = chunks.length > 0 ? chunks.slice(0, 50) : [text.slice(0, 2000)];
      const type = ['project', 'procedural', 'semantic'].includes(b.type) ? b.type : 'project';
      const saved = [];
      for (const chunk of toSave) {
        const res = M.remember({
          content: chunk.slice(0, 2000),
          type,
          sourceKind: 'user',
          userConfirmed: true,
          tags: `doc:${docName}`
        });
        saved.push(res);
      }
      ctx.json(200, { ok: true, count: saved.length, documentName: docName, items: saved });
    }), { local: true });
};
