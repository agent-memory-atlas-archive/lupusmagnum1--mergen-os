// Mergen OS - F3 route'lari: Gelir & Operasyon panosu, disa aktarim (onayli), Yerel LLM sayfasi ve acik model secimi.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const NODE_MODULES = path.resolve(__dirname, '..', '..', 'node_modules');
const CONFIRM_MODEL = 'SELECT_MODEL';
const Edition = require('../core/edition');

module.exports = function register(router) {
  const hud = router.hud;
  const MC = () => { const c = require('../devbridge/mergen-code'); c.useEmitter(ev => { try { hud.eventBus.emit(c.EVENT, ev); } catch (e) {} }); return c; };
  const mcDeps = () => ({ llm: hud.services.llm, requestApproval: hud.agent && typeof hud.agent.requestApproval === 'function' ? (n, a) => hud.agent.requestApproval(n, a, 'hud') : null });
  const MR = () => { const r = require('../devbridge/mergen-run'); const c = MC(); r.useEmitter(ev => { try { hud.eventBus.emit(c.EVENT, ev); } catch (e) {} }); return r; };
  const MS = () => { const m = require('../mcp-stdio'); if (hud.services && hud.services.connectors) m.useConnectors(hud.services.connectors); return m; };
  const mclDeps = () => ({ ...mcDeps(), emit: ev => { try { hud.eventBus.emit(MC().EVENT, ev); } catch (e) {} } });
  const MCL = () => { const l = require('../devbridge/mergen-loop'); MR(); l.attach(hud.eventBus, mclDeps); return l; };
  const EA = () => { const x = require('../devbridge/external-agent'); const c = MC(); x.useEmitter(ev => { try { hud.eventBus.emit(c.EVENT, ev); } catch (e) {} }); return x; };
  const TM = () => require('../devbridge/terminal');
  const tmErr = (json, e) => json(e.code === 'TERM_BUSY' ? 409 : e.code === 'TERM_NOT_OPEN' ? 404 : 400, { error: (e.terminal && TM().REASONS[e.code]) || e.message, code: e.code || 'TERM_FAILED' });
  const mcErr = (json, e) => json(e.code === 'MC_BUSY' ? 409 : 400, { error: e.message, code: e.code || 'MC_FAILED' });
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  const llm = () => hud.services.llm;
  let _vtr = null; const voiceTr = () => _vtr || (_vtr = new (require('../voice-tr'))());

  router
    .add('GET', '/dev', ({ res }) => {
      res.writeHead(302, { Location: '/?view=developer' });
      res.end();
    })
    .add('GET', '/operations', ({ res }) => hud.file(res, path.join(HUD_DIR, 'operations.html')))
    .add('GET', '/wallpaper', ({ res }) => hud.file(res, path.join(HUD_DIR, 'wallpaper.html')))
    .add('GET', '/spatial', ({ res }) => hud.file(res, path.join(HUD_DIR, 'spatial.html')))
    // Uretilen ciktilar (outputs/1): salt-okunur liste, guvenli dosya sunumu (yol kacisi yok; yalniz cikti klasorleri) ve galeri sayfasi
    .add('GET', '/gallery', ({ res }) => hud.file(res, path.join(HUD_DIR, 'gallery.html')))
    // Hesap kasasi 1. asama (accounts/1): parolasiz hesap takibi. Hepsi yalniz bu bilgisayardan; sizinti kontrolleri yalniz kullanicinin tiklamasiyla.
    .add('GET', '/accounts', ({ res }) => hud.file(res, path.join(HUD_DIR, 'accounts.html')), { local: true })
    .add('GET', '/api/accounts', safe(({ json }) => { const A = require('../operator/accounts'); json(200, { ...A.status(), items: A.list().map(a => ({ ...a })) }); }), { local: true })
    .add('POST', '/api/accounts', safe(async ({ body, json }) => { const A = require('../operator/accounts'); const b = (await body()) || {};
      if (b.action === 'add') return json(200, A.add(b.item || {})); if (b.action === 'update') return json(200, A.update(String(b.id || ''), b.item || {}));
      if (b.action === 'remove') return json(200, A.remove(String(b.id || ''))); json(400, { error: 'action: add|update|remove' }); }), { local: true })
    .add('POST', '/api/accounts/pwned-range', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, await require('../operator/accounts').pwnedRange(b.prefix)); }), { local: true })
    .add('POST', '/api/accounts/password-result', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, require('../operator/accounts').recordPasswordCheck(String(b.id || ''), b.pwnedCount)); }), { local: true })
    .add('POST', '/api/accounts/site-breaches', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, await require('../operator/accounts').siteBreaches(String(b.id || ''))); }), { local: true })
    .add('POST', '/api/accounts/autofill', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, require('../operator/accounts').setAutofill(String(b.id || ''), b.on === true)); }), { local: true })
    // 2. asama (pm-cli/1): 1Password / Bitwarden komut satirindan salt-okunur onizleme ve secilenleri ice aktarma (parola okunmaz)
    .add('GET', '/api/accounts/managers', safe(async ({ json }) => json(200, await require('../operator/password-managers').status())), { local: true })
    .add('POST', '/api/accounts/managers/preview', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, await require('../operator/password-managers').preview(String(b.source || ''))); }), { local: true })
    .add('POST', '/api/accounts/managers/import', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, await require('../operator/password-managers').importSelected(String(b.source || ''), b.ids)); }), { local: true })
    .add('GET', '/api/outputs', safe(({ url, json }) => json(200, require('../outputs').list({ since: url.searchParams.get('since'), kind: url.searchParams.get('kind'), limit: url.searchParams.get('limit') }))))
    // Medya (media/1): ekran yardimcisi toplanti kaydina baslarken calan muzigi duraklatir, bitince birakir. Yalniz bu bilgisayardan; yalniz 'meeting' nedeni.
    .add('POST', '/api/media/hold', safe(async ({ json }) => json(200, { held: await require('../operator/media').holder.hold('meeting') })), { local: true })
    .add('POST', '/api/media/release', safe(async ({ json }) => json(200, { released: await require('../operator/media').holder.release('meeting') })), { local: true })
    .add('GET', '/api/media/stream', ({ req, res, url }) => { require('../operator/media').stream(req, res, url.searchParams.get('path')); })
    .add('GET', '/api/media/find', safe(({ url, json }) => json(200, require('../operator/media').findLocal(url.searchParams.get('q'), url.searchParams.get('path')))))
    .add('POST', '/api/media/play-local', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const found = require('../operator/media').findLocal(b.query, b.path);
      if (!found) return json(404, { ok: false, error: 'Medya dosyası bulunamadı' });
      hud.eventBus.emit('media:play', { kind: found.kind, url: '/api/media/stream?path=' + encodeURIComponent(found.path), title: found.name, path: found.path });
      json(200, { ok: true, media: found });
    }), { local: true })
    // Is seritleri (jobs/1): calisan ve bekleyen agir isler; iptal yalniz bu bilgisayardan. Hicbir araci baslatmaz.
    .add('GET', '/api/jobs', safe(({ json }) => json(200, require('../core/jobs').status())))
    .add('POST', '/api/jobs/cancel', async ({ body, json }) => { try { const b = (await body()) || {}; const id = Number(b.id); if (!Number.isInteger(id) || id < 1) return json(400, { error: 'id required', code: 'JOB_ID' }); const hit = require('../core/jobs').cancel(id); require('../core/db').audit('user', 'jobs:cancel', '#' + id); json(200, { cancelled: hit }); } catch (e) { json(400, { error: e.message, code: 'JOB_CANCEL_FAILED' }); } }, { local: true })
    .add('GET', '/api/outputs/file', ({ req, res, url }) => { require('../outputs').serve(req, res, url.searchParams.get('p')); })
    .add('GET', '/api/revenue-goals', safe(({ json }) => json(200, require('../revenue/goals').report())))
    .add('GET', '/api/revenue/charts', safe(({ url, json }) => json(200, require('../revenue/charts').series({ days: parseInt(url.searchParams.get('days') || '30', 10) }))))
    .add('POST', '/api/revenue-goals', async ({ body, json }) => { try { const b = (await body()) || {}; const G = require('../revenue/goals'); json(200, b.clear === true ? G.clear() : G.set({ monthly: b.monthly, currency: b.currency, byChannel: b.byChannel })); } catch (e) { json(400, { error: e.message, code: e.code || 'GOAL_FAILED' }); } }, { local: true })
    .add('GET', '/api/ops-dashboard', safe(({ json }) => {
      const data = require('../ops-dashboard').collect(hud.services, llm());
      if (!Edition.tradeEnabled) delete data.trade;
      json(200, { ...data, edition: Edition.publicInfo() });
    }))
    .add('POST', '/api/ops/export', safe(async ({ body, json }) => {
      const b = await body(); const format = b.format === 'csv' ? 'csv' : 'json';
      if (!hud.agent || !hud.agent.requestApproval) throw new Error('Onay kuyrugu hazir degil.');
      const a = hud.agent.requestApproval('ops_export', { format, reason: `Gelir & Operasyon verisini ${format.toUpperCase()} olarak data/exports altina yaz` }, 'hud');
      json(200, { approvalId: a.id, note: 'Disa aktarim onay kuyruguna eklendi; onaylaninca data/exports altina yazilir.' });
    }), { local: true })
    // Yetenek matrisi: salt-okunur durum alani (GET; yazma, onay veya calistirma yok)
    .add('GET', '/capabilities', ({ res }) => hud.file(res, path.join(HUD_DIR, 'capabilities.html')))
    .add('GET', '/api/capabilities', safe(async ({ json }) => json(200, await require('../capability-matrix').status(hud.services))))
    .add('GET', '/api/workflow-cost', safe(({ url, json }) => { const d = url.searchParams.get('day'); json(200, require('../operator/workflow-cost').summary(/^d{4}-d{2}-d{2}$/.test(d || '') ? d : undefined)); }))
    // Aktivasyon istekleri: yalniz onay kuyruguna TEK istek yazar; hicbir sey calistirmaz. Yerel HUD ile sinirli.
    .add('GET', '/activation', ({ res }) => hud.file(res, path.join(HUD_DIR, 'activation.html')))
    .add('GET', '/api/activation/status', safe(({ json }) => { const A = require('../activation-tools'); const { db } = require('../core/db');
      const pending = db.prepare(Edition.tradeEnabled
        ? "SELECT id, tool FROM approvals WHERE status='pending' AND tool IN ('youtube_purpose_enable','trade_paper_session')"
        : "SELECT id, tool FROM approvals WHERE status='pending' AND tool='youtube_purpose_enable'").all();
      let connected = false; try { connected = !!hud.services.youtube.connected('mergen'); } catch (e) {}
      const status = A.status();
      if (!Edition.tradeEnabled) { delete status.paperSession; delete status.riskDefaults; delete status.riskLimits; }
      json(200, { ...status, pending, youtubeConnected: connected, edition: Edition.publicInfo() }); }))
    .add('POST', '/api/activation/request', safe(async ({ body, json }) => { const A = require('../activation-tools'); const b = (await body()) || {}; const { db } = require('../core/db');
      if (!Edition.tradeEnabled && b.kind === 'paper') return json(404, { error: 'Trade bu Mergen sürümünde bulunmuyor.' });
      const p = b.kind === 'purpose' ? A.purposeProposal({ purpose: String(b.purpose || ''), enable: b.enable !== false })
        : b.kind === 'paper' ? A.sessionProposal({ mode: b.mode, target: b.target, symbol: b.symbol, strategy: b.strategy, risk: b.risk, budgetCapUSD: 0 }) : { ok: false, reasonCode: 'ACTIVATION_KIND_INVALID' };
      if (!p.ok) return json(400, { error: 'Request is not valid', code: p.reasonCode, problems: p.problems || [] });
      if (db.prepare("SELECT id FROM approvals WHERE tool=? AND status='pending' LIMIT 1").get(p.tool)) return json(409, { error: 'A request of this kind is already pending', code: 'ACTIVATION_REQUEST_PENDING' });
      if (!hud.agent || typeof hud.agent.requestApproval !== 'function') return json(503, { error: 'Approval queue unavailable', code: 'ACTIVATION_APPROVAL_REQUIRED' });
      const a = hud.agent.requestApproval(p.tool, { ...p.args, reason: (p.display || []).join(' · ').slice(0, 300) }, 'hud');
      json(200, { approvalId: a.id, tool: p.tool, started: false, note: 'Nothing runs until this request is approved in Approvals.' }); }), { local: true })
    // Icgoruler (salt-okunur): workflow maliyeti (video kalite ozeti eski kisa video hattiyla 2026-10-17'de kalkti). Yazma, onay veya calistirma yok.
    .add('GET', '/workflow-cost', ({ res }) => hud.file(res, path.join(HUD_DIR, 'insights.html')))
    .add('GET', '/api/workflow-cost/range', safe(({ url, json }) => json(200, require('../operator/workflow-cost').rangeSummary(Number(url.searchParams.get('range')) === 14 ? 14 : 7))))
    // YouTube kurulum rehberi (salt-okunur; tarayici acmaz, giris baslatmaz). Eski Video Launch sayfasindan tasindi (2026-10-17).
    .add('GET', '/api/youtube/wizard', safe(({ json }) => json(200, require('../youtube-contract').wizard())))
    // Turkce ses (yalniz yerel HUD): tanima ve konusma. Ses dosyasi saklanmaz; kullanicinin acik istegiyle calisir.
    .add('GET', '/voice-tr', ({ res }) => hud.file(res, path.join(HUD_DIR, 'voice-tr.html')))
    // Mergen'in sesi (voice-style/1): durum herkese; secim yalniz bu bilgisayardan (sohbet, Hey Mergen ve videolar ayni sesi kullanir)
    .add('GET', '/api/voice/style', safe(({ json }) => json(200, require('../voice/voice-style').status())))
    .add('POST', '/api/voice/style', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../voice/voice-style').set(b.voice)); } catch (e) { json(400, { error: e.message, code: e.code || 'VOICE_STYLE_INVALID' }); } }, { local: true })
    .add('GET', '/api/voice-tr/health', safe(async ({ json }) => json(200, await voiceTr().health())))
    .add('POST', '/api/voice-tr/transcribe', async ({ req, json }) => { try {
      const ct = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
      const extMap = {
        'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
        'audio/wave': '.wav', 'audio/mp4': '.mp4', 'audio/m4a': '.m4a', 'audio/x-m4a': '.m4a',
        'audio/aac': '.m4a', 'audio/mpeg': '.mp4', 'audio/mp3': '.mp4', 'audio/flac': '.wav'
      };
      let ext = extMap[ct];
      if (!ext && req.headers['x-file-name']) {
        const fext = path.extname(String(req.headers['x-file-name'])).toLowerCase();
        ext = { '.webm': '.webm', '.ogg': '.ogg', '.wav': '.wav', '.mp4': '.mp4', '.m4a': '.m4a', '.aac': '.m4a', '.mp3': '.mp4', '.flac': '.wav' }[fext];
      }
      if (!ext) return json(415, { error: 'Unsupported audio type', code: 'TR_VOICE_AUDIO_TYPE' }); const max = require('../voice-tr').LIMITS.maxAudioBytes; const parts = []; let n = 0;
      await new Promise((ok, no) => { req.on('data', c => { n += c.length; if (n > max) { req.destroy(); no(Object.assign(new Error('x'), { code: 'TR_VOICE_AUDIO_TOO_LARGE' })); } else parts.push(c); }); req.on('end', ok); req.on('error', no); });
      json(200, await voiceTr().transcribe(Buffer.concat(parts), ext)); } catch (e) { json(e.code === 'TR_VOICE_BUSY' ? 409 : 400, { error: 'Transcription failed', code: e.code || 'TR_VOICE_FAILED' }); } }, { local: true })
    // Sesle kurulum (welcome.html; docs/LANSMAN-TASARIM-PLANI.md §1) — uclarin hepsi yalniz bu bilgisayardan:
    // detect: ad onerisi (Windows hesap adi), sistem dili, saat dilimi; kaydetmez. listen: yerel tanima (voice-tr / faster-whisper; bulut yok,
    // ses saklanmaz, metin gunluge yazilmaz); Cince icin yerel STT yan sureci. understand: modelsiz cok dilli ayristirici (services/onboarding-voice.js).
    .add('GET', '/api/onboarding/detect', safe(({ json }) => json(200, require('../onboarding').detect())), { local: true })
    .add('POST', '/api/onboarding/listen', async ({ req, url, json }) => { try {
      const OV = require('../onboarding-voice'); const lang = OV.langOf(url.searchParams.get('lang'));
      const ct = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
      const ext = { 'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/mp4': '.mp4' }[ct]; if (!ext) return json(415, { error: 'Unsupported audio type', code: 'ONBOARD_AUDIO_TYPE' });
      const VT = require('../voice-tr'); const max = VT.LIMITS.maxAudioBytes; const parts = []; let n = 0;
      await new Promise((ok, no) => { req.on('data', c => { n += c.length; if (n > max) { req.destroy(); no(Object.assign(new Error('x'), { code: 'TR_VOICE_AUDIO_TOO_LARGE' })); } else parts.push(c); }); req.on('end', ok); req.on('error', no); });
      const buf = Buffer.concat(parts); if (!buf.length) return json(400, { error: 'Empty audio', code: 'ONBOARD_AUDIO_EMPTY' });
      if (lang === 'zh-CN') {   // voice-tr Cinceyi tanimaz: yalniz yerel STT yan sureci (127.0.0.1); yoksa hata -> sihirbaz tiklamali akisa doner
        const base = process.env.MERGEN_STT_URL || 'http://127.0.0.1:8768'; if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) return json(503, { error: 'Local STT unavailable', code: 'ONBOARD_STT_UNAVAILABLE' });
        const r = await fetch(base + '/stt', { method: 'POST', body: buf, headers: { 'Content-Type': ct }, signal: AbortSignal.timeout(30000) }); const j = await r.json().catch(() => ({}));
        if (!r.ok) return json(503, { error: 'Local STT unavailable', code: 'ONBOARD_STT_UNAVAILABLE' }); return json(200, { text: String(j.text || '').slice(0, 400), lang });
      }
      const r = await voiceTr().transcribe(buf, ext, lang); json(200, { text: String(r.text || '').slice(0, 400), lang });
    } catch (e) { json(e.code === 'TR_VOICE_BUSY' ? 409 : 503, { error: 'Transcription failed', code: e.code || 'ONBOARD_STT_FAILED' }); } }, { local: true })
    .add('POST', '/api/onboarding/understand', safe(async ({ body, json }) => { const b = (await body()) || {}; const OV = require('../onboarding-voice');
      const options = (Array.isArray(b.options) ? b.options : []).slice(0, 20).map(o => ({ value: String((o && o.value) || '').slice(0, 60), labels: (Array.isArray(o && o.labels) ? o.labels : []).slice(0, 4).map(x => String(x).slice(0, 80)) }));
      json(200, OV.understand(String(b.text || '').slice(0, 400), { lang: OV.langOf(b.lang), expect: String(b.expect || 'control'), options })); }), { local: true })
    .add('POST', '/api/voice-tr/speak', async ({ res, body, json }) => {
      try {
        const b = (await body()) || {};
        const t0 = Date.now();
        const r = await voiceTr().speak(b.text, b.lang === undefined ? 'tr' : String(b.lang), { voice: typeof b.voice === 'string' ? b.voice.toUpperCase() : undefined });
        try {
          const VT = require('../core/voice-timing');
          if (VT.currentTurn()) {
            VT.setFirstAudio(Date.now() - t0);
            VT.finishTurn();
          }
        } catch (e) {}
        res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': r.wav.length, 'Cache-Control': 'no-store' }); res.end(r.wav);
      } catch (e) { json(e.code === 'TR_VOICE_BUSY' ? 409 : 400, { error: 'Speech failed', code: e.code || 'TR_VOICE_FAILED' }); } })   // kullanici karari 2026-11-01: telefon (oturumlu uzak HUD) sesli soruya sesli yanit alir; yalniz metni sese cevirir, yan etkisi yok
    // Kalici izinler: yalniz kullanici, yalniz yerel HUD. Ajanin cagirabilecegi bir verme araci yoktur.
    .add('GET', '/permissions', ({ res }) => hud.file(res, path.join(HUD_DIR, 'permissions.html')))
    .add('GET', '/api/permissions', safe(({ json }) => json(200, { tools: require('../core/standing-approvals').list(), readOnly: false })))
    .add('POST', '/api/permissions/grant', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../core/standing-approvals').grant(String(b.tool || ''), { dailyLimit: b.dailyLimit, confirm: b.confirm })); } catch (e) { json(400, { error: 'Permission not granted', code: e.code || 'STANDING_FAILED' }); } }, { local: true })
    // Is turune gore uc durum (plan A3): Izin ver / Bana sor / Engelle; yalniz yerel HUD
    .add('GET', '/api/permissions/categories', safe(({ url, json }) => json(200, { version: require('../core/action-permissions').VERSION, categories: require('../core/action-permissions').list(url.searchParams.get('lang') === 'en' ? 'en' : 'tr') })), { local: true })
    .add('POST', '/api/permissions/category', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../core/action-permissions').set(String(b.id || ''), String(b.state || ''))); } catch (e) { json(400, { error: 'Permission not changed', code: e.code || 'CATEGORY_FAILED' }); } }, { local: true })
    // Guvenilir uygulamalar ve paketler (kullanici karari 2026-10-20): yalniz yerel; ajanin cagirabilecegi bir arac yok
    .add('GET', '/api/permissions/trusted', safe(({ json }) => json(200, { apps: require('../operator/ui-act').trustedList(), programs: require('../operator/winget').trustedPrograms() })), { local: true })
    .add('GET', '/api/permissions/candidates', safe(async ({ json }) => {
      const out = { apps: [], programs: [] };
      const commonApps = [
        { process: 'notepad.exe', label: 'Notepad (Not Defteri)' },
        { process: 'calc.exe', label: 'Calculator (Hesap Makinesi)' },
        { process: 'mspaint.exe', label: 'Paint' },
        { process: 'spotify.exe', label: 'Spotify' },
        { process: 'code.exe', label: 'Visual Studio Code' },
        { process: 'discord.exe', label: 'Discord' },
        { process: 'slack.exe', label: 'Slack' },
        { process: 'obs64.exe', label: 'OBS Studio' },
        { process: 'vlc.exe', label: 'VLC Media Player' },
        { process: 'steam.exe', label: 'Steam' }
      ];
      const seen = new Set(commonApps.map(a => a.process.toLowerCase()));
      out.apps.push(...commonApps);
      try {
        const { execSync } = require('child_process');
        const ps = execSync('powershell -NoProfile -Command "Get-Process | Where-Object { $_.MainWindowTitle } | Select-Object -Unique ProcessName, MainWindowTitle | ConvertTo-Json -Compress"', { timeout: 3000, encoding: 'utf8' });
        const list = [].concat(JSON.parse(ps) || []);
        for (const p of list) {
          const proc = String(p.ProcessName || '').toLowerCase() + '.exe';
          if (!seen.has(proc) && !/explorer\.exe|msedge\.exe|chrome\.exe|firefox\.exe|powershell\.exe|cmd\.exe/i.test(proc)) {
            seen.add(proc);
            out.apps.push({ process: proc, label: String(p.MainWindowTitle || p.ProcessName).slice(0, 45) });
          }
        }
      } catch (e) {}
      out.programs = [
        { id: 'Spotify.Spotify', name: 'Spotify' },
        { id: 'Microsoft.VisualStudioCode', name: 'Visual Studio Code' },
        { id: '7zip.7zip', name: '7-Zip' },
        { id: 'VideoLAN.VLC', name: 'VLC Media Player' },
        { id: 'Discord.Discord', name: 'Discord' },
        { id: 'Notepad++.Notepad++', name: 'Notepad++' },
        { id: 'OBSProject.OBSStudio', name: 'OBS Studio' },
        { id: 'Git.Git', name: 'Git' },
        { id: 'GIMP.GIMP', name: 'GIMP' }
      ];
      json(200, out);
    }), { local: true })
    .add('POST', '/api/permissions/trusted-app', async ({ body, json }) => { try { const b = (await body()) || {}; const U = require('../operator/ui-act'); json(200, { apps: b.remove ? U.untrustApp(String(b.process || '')) : U.trustApp(String(b.process || ''), b.label) }); } catch (e) { json(400, { error: 'Not changed', code: e.code || 'TRUST_FAILED', message: String(e.message || '').slice(0, 200) }); } }, { local: true })
    .add('POST', '/api/permissions/trusted-program', async ({ body, json }) => { try { const b = (await body()) || {}; const W = require('../operator/winget'); json(200, { programs: b.remove ? W.untrustProgram(String(b.id || '')) : W.trustProgram(String(b.id || '')) }); } catch (e) { json(400, { error: 'Not changed', code: e.code || 'TRUST_FAILED', message: String(e.message || '').slice(0, 200) }); } }, { local: true })
    .add('POST', '/api/permissions/revoke', async ({ body, json }) => { try { const b = (await body()) || {}; const S = require('../core/standing-approvals'); json(200, b.all === true ? S.revokeAll() : S.revoke(String(b.tool || ''))); } catch (e) { json(400, { error: 'Permission not revoked', code: e.code || 'STANDING_FAILED' }); } }, { local: true })
    // Dosya ekleri: yalniz yerel HUD'dan yukleme; akis dogrudan calisma alanina yazilir. Icerik dis iceriktir.
    .add('GET', '/api/attachments', safe(({ json }) => json(200, { attachments: require('../attachments').list().slice(0, 100), limits: { maxBytes: require('../attachments').LIMITS.maxBytes } })))
    .add('POST', '/api/attach', async ({ req, json }) => { try { let name = ''; try { name = decodeURIComponent(String(req.headers['x-file-name'] || '')); } catch (e) { name = ''; }
      if (!name) return json(400, { error: 'File name required', code: 'ATTACH_NAME_REQUIRED' }); json(200, await require('../attachments').save(req, { name })); }
      catch (e) { json(e.code === 'ATTACH_TOO_LARGE' ? 413 : 400, { error: 'Attachment rejected', code: e.code || 'ATTACH_FAILED' }); } }, { local: true })
    // Yerel render modu: yalniz kullanici, yalniz yerel HUD. Her render yine birebir onay ister.
    // Bekleyen fikirler: liste salt-okunur; yeniden sunma yalniz yerel HUD'dan ve yalniz ONAY ISTEGI olusturur (render baslatmaz, onay vermez).
    // Baglanti durumu ozeti (Setup Center ust karti): salt-okunur; yalniz ayar adlarinin varligi, deger donmez; yalniz yerel HUD
    .add('GET', '/api/setup/overview', safe(async ({ json }) => { const O = require('../connections-overview'); await O.syncComposio(hud.services); json(200, O.overview(O.probe(hud.services))); }), { local: true })
    .add('GET', '/backlog', ({ res }) => hud.file(res, path.join(HUD_DIR, 'backlog.html')))
    .add('GET', '/api/render-backlog', safe(({ json }) => json(200, require('../video/render-backlog').list({ limit: 100 }))))
    .add('POST', '/api/render-backlog/resubmit', async ({ body, json }) => { try { const b = (await body()) || {}; const ok = hud.agent && typeof hud.agent.requestApproval === 'function';
      json(200, require('../video/render-backlog').resubmit(b.id, { requestApproval: ok ? (n, a) => hud.agent.requestApproval(n, a, 'hud') : null, channel: 'hud' })); } catch (e) { json(400, { error: 'Resubmit failed', code: e.code || 'BACKLOG_FAILED' }); } }, { local: true })
    // Toplu gozden gecirme: secilenleri yeniden onaya sun (yalniz onay istegi) ya da arsivle (silme yok); yalniz yerel HUD
    .add('POST', '/api/render-backlog/bulk', async ({ body, json }) => { try { const b = (await body()) || {}; const ok = hud.agent && typeof hud.agent.requestApproval === 'function';
      json(200, require('../video/render-backlog').bulk(String(b.action || ''), b.ids, { requestApproval: ok ? (n, a) => hud.agent.requestApproval(n, a, 'hud') : null, channel: 'hud' })); } catch (e) { json(400, { error: 'Bulk action failed', code: e.code || 'BACKLOG_FAILED' }); } }, { local: true })
    // Ekip karti: salt-okunur kadro ve gorev ozeti; yalniz yerel HUD
    .add('GET', '/api/crew/status', safe(({ json }) => json(200, hud.services.crew.status())), { local: true })
    .add('GET', '/api/crew/council', safe(({ json }) => json(200, { history: hud.services.crew.councilHistory() })), { local: true })
    .add('POST', '/api/crew/council', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, await hud.services.crew.deliberate(b.topic, b.roles, 'hud', { structured: true })); }), { local: true })
    .add('GET', '/api/llm/arbitrator', safe(({ json }) => { const P = require('../core/model-policy'); json(200, { decisions: P.arbitratorLog(), layers: P.layeredStatus() }); }), { local: true })
    .add('POST', '/api/llm/arbitrator/simulate', safe(async ({ body, json }) => { const b = (await body()) || {}; const P = require('../core/model-policy'); json(200, P.arbitrate({ text: b.text || '', tier: b.tier || null, sensitive: Boolean(b.sensitive), taskKind: b.taskKind || null, auto: b.auto !== false })); }), { local: true })
    .add('GET', '/api/mergen-code/status', safe(({ json }) => json(200, { ...MC().status(mcDeps()), scripts: MR().status(), loop: MCL().status() })), { local: true })
    .add('POST', '/api/mergen-code/request-run', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, MR().requestRun(String(b.script || ''), { requestApproval: mcDeps().requestApproval })); } catch (e) { json(400, { error: e.message, code: e.code || 'MR_FAILED' }); } }, { local: true })
    // K4a yerel (stdio) MCP sunuculari: ekleme yalniz onay istegi acar; baslatma onay araciyla (mcp_stdio_enable)
    .add('GET', '/api/mcp-stdio', safe(({ json }) => { const M = MS(); json(200, { version: M.VERSION, launchers: M.LAUNCHERS, list: M.list() }); }), { local: true })
    .add('POST', '/api/mcp-stdio/request', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, MS().requestEnable({ name: b.name, command: b.command, args: Array.isArray(b.args) ? b.args : [], cwd: b.cwd }, { requestApproval: mcDeps().requestApproval })); } catch (e) { json(400, { error: e.message, code: e.code || 'MCPS_FAILED' }); } }, { local: true })
    .add('POST', '/api/mcp-stdio/remove', async ({ body, json }) => { try { const b = (await body()) || {}; const n = String(b.name || ''); const C = hud.services && hud.services.connectors; if (C) C.remove(n); else MS().revoke(n); json(200, { name: n, removed: true }); } catch (e) { json(400, { error: e.message, code: e.code || 'MCPS_FAILED' }); } }, { local: true })
    // K4b: sunucu basina yazan araclar ("her cagrida sor"); yalniz yerel HUD, sonra yeniden baglanir
    .add('POST', '/api/connectors/write-mode', async ({ body, json }) => { try { const b = (await body()) || {}; const Cx = require('../connectors'); const r = Cx.setWriteMode(String(b.name || ''), String(b.mode || '')); const C = hud.services && hud.services.connectors; let re = null; if (C) { try { re = await C.connect(r.name); } catch (e) { re = { error: String(e.message || e).slice(0, 200) }; } } json(200, { ...r, reconnect: re }); } catch (e) { json(400, { error: e.message, code: 'CX_WRITE_MODE' }); } }, { local: true })
    // K3 test-duzelt dongusu: her calistirma ve her uygulama yine birebir onay; dongu yalniz siradaki istegi acar
    .add('POST', '/api/mergen-code/loop', async ({ body, json }) => { try { const b = (await body()) || {}; MCL(); json(200, MCL().start({ script: String(b.script || 'test'), goal: typeof b.goal === 'string' ? b.goal : '' }, mclDeps())); } catch (e) { json(e.code === 'MCL_BUSY' ? 409 : 400, { error: e.message, code: e.code || 'MCL_FAILED' }); } }, { local: true })
    .add('POST', '/api/mergen-code/loop/stop', async ({ json }) => { try { json(200, MCL().stop(mclDeps())); } catch (e) { json(400, { error: e.message, code: e.code || 'MCL_FAILED' }); } }, { local: true })
    .add('POST', '/api/mergen-code/stop-run', async ({ json }) => { try { json(200, MR().stop()); } catch (e) { json(400, { error: e.message, code: e.code || 'MR_FAILED' }); } }, { local: true })
    .add('GET', '/api/mergen-code/tree', ({ url, json }) => { try { json(200, MC().tree(String(url.searchParams.get('path') || '.'))); } catch (e) { mcErr(json, e); } }, { local: true })   // K6: salt-okunur dosya agaci
    .add('GET', '/api/mergen-code/file', safe(({ url, json }) => { try { json(200, MC().file(String(url.searchParams.get('path') || ''))); } catch (e) { mcErr(json, e); } }), { local: true }) // K6: salt-okunur guvenli dosya onizleme
    .add('GET', '/api/mergen-code/change', ({ url, json }) => { try { json(200, MC().change(String(url.searchParams.get('id') || ''))); } catch (e) { mcErr(json, e); } }, { local: true })
    // Mobil Telemetri ucu
    .add('GET', '/api/mobile/telemetry', safe(async ({ json }) => {
      const CG = require('../core/context-graph');
      const act = CG.activeContext();
      let ram = '16.4 GB';
      let cpu = '%14';
      let budget = '$0.00 / $1.00';
      try {
        const os = require('os');
        const freemem = os.freemem();
        const totalmem = os.totalmem();
        const usedGb = ((totalmem - freemem) / (1024 * 1024 * 1024)).toFixed(1);
        ram = `${usedGb} GB`;
        const cpus = os.cpus();
        if (cpus && cpus.length) {
          let user = 0, sys = 0, idle = 0;
          for (const c of cpus) { user += c.times.user; sys += c.times.sys; idle += c.times.idle; }
          // Acilistan beri toplam degil, onceki cagridan bu yana fark (anlik yuk); ilk cagrida toplam kullanilir
          const p = hud._cpuPrev; hud._cpuPrev = { busy: user + sys, idle };
          const busy = p ? user + sys - p.busy : user + sys; const total = busy + (p ? idle - p.idle : idle);
          const usagePct = total > 0 ? Math.min(99, Math.max(1, Math.round((busy / total) * 100))) : 14;
          cpu = `%${usagePct}`;
        }
      } catch (e) {}
      try {
        const WC = require('../operator/workflow-cost');
        const costSummary = WC.summary();
        const spent = (costSummary && costSummary.totals && typeof costSummary.totals.estCostUSD === 'number')
          ? costSummary.totals.estCostUSD.toFixed(2)
          : '0.00';
        budget = `$${spent} / $1.00`;
      } catch (e) {}
      let pendingCount = 0;
      try {
        const { db } = require('../core/db');
        const row = db.prepare("SELECT COUNT(*) as n FROM approvals WHERE status='pending'").get();
        if (row) pendingCount = row.n;
      } catch (e) {}
      let modeName = 'normal';
      try { modeName = hud.services.ops.mode().name; } catch (e) {}
      // Kredi karti (2026-11-01): tanimli butceler, Vertex kredisi ve son 402 (hangi model, kredi sayfasi). Yalniz sayi ve bilinen adres.
      let credit = null;
      try { const CGd = require('../operator/cost-guard'); const llm = hud.agent && hud.agent.llm; const lo = llm && llm.lastCreditOut;
        credit = { budgets: CGd.status().filter(b => b.limitUSD != null).map(b => ({ scope: b.scope, spendUSD: b.spendUSD, limitUSD: b.limitUSD, state: b.state })),
          vertex: (({ remainingUSD, usedPct, exhausted, creditLimitUSD }) => ({ remainingUSD, usedPct, exhausted, creditLimitUSD }))(CGd.vertexCreditStatus() || {}),
          out: lo && Date.now() - lo.at < 24 * 3600e3 ? { model: lo.model, url: lo.url, at: lo.at } : null }; } catch (e) {}
      json(200, {
        active: act,
        activeApp: act && (act.activeTitle || act.activeApp) || null,   // m.html bu alanlari okur (2026-11-01: eskiden hic gelmiyordu, ornek metin kaliyordu)
        cpuPct: Number(String(cpu).replace(/\D/g, '')) || null,
        ramGb: Number(String(ram).replace(/[^\d.]/g, '')) || null,
        spendToday: Number(String(budget).replace(/^\$/, '').split(' ')[0]) || 0,
        cpu,
        ram,
        budget,
        mode: modeName,
        pendingApprovals: pendingCount,
        credit
      });
    }))
    .add('POST', '/api/mergen-code/settings', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, MC().set({ enabled: b.enabled === true, projectDir: b.projectDir })); } catch (e) { mcErr(json, e); } }, { local: true })
    .add('POST', '/api/mergen-code/request-apply', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, MC().requestApply(String(b.changeId || ''), b.paths, { requestApproval: mcDeps().requestApproval })); } catch (e) { mcErr(json, e); } }, { local: true })
    .add('POST', '/api/mergen-code/rollback', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, MC().rollback(String(b.checkpointId || ''))); } catch (e) { mcErr(json, e); } }, { local: true })
    .add('POST', '/api/mergen-code/team', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, MC().setTeam({ enabled: b.enabled === true, reviewer: b.reviewer })); } catch (e) { mcErr(json, e); } }, { local: true })
    .add('POST', '/api/mergen-code/ask', async ({ body, json }) => { try { const b = (await body()) || {}; const r = MC().ask(b.prompt, mcDeps()); json(200, { started: r.started, runId: r.runId, mode: r.mode, project: r.project }); } catch (e) { mcErr(json, e); } }, { local: true })
    .add('POST', '/api/mergen-code/propose', async ({ body, json }) => { try { const b = (await body()) || {}; const r = MC().propose(b.prompt, mcDeps()); json(200, { started: r.started, runId: r.runId, mode: r.mode, project: r.project }); } catch (e) { mcErr(json, e); } }, { local: true })
    .add('POST', '/api/mergen-code/stop', async ({ json }) => { try { json(200, MC().stop()); } catch (e) { mcErr(json, e); } }, { local: true })
    // Harici kod ajani (external-agent/1, kullanici karari 2026-10-24): Claude Code / Codex gecici git calisma agacinda; sonuc Mergen Code onayindan gecer. Yalniz bu bilgisayardan.
    .add('GET', '/api/external-agent/status', safe(({ json }) => json(200, EA().status())), { local: true })
    .add('POST', '/api/external-agent/settings', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, EA().set({ enabled: b.enabled === true })); } catch (e) { mcErr(json, e); } }, { local: true })
    .add('POST', '/api/external-agent/start', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, EA().start(String(b.agent || ''), b.prompt, { requestApproval: mcDeps().requestApproval })); } catch (e) { json(e.code === 'EA_BUSY' ? 409 : 400, { error: e.message, code: e.code || 'EA_FAILED' }); } }, { local: true })
    .add('POST', '/api/external-agent/stop', async ({ json }) => { try { json(200, EA().stop()); } catch (e) { mcErr(json, e); } }, { local: true })
    // Gomulu terminal (terminal/1, kullanici karari 2026-10-25, K4c): node-pty ayri alt surecte; yalniz bu bilgisayardan. Cikti yalniz bu SSE'ye akar, saklanmaz.
    .add('GET', '/api/terminal/status', safe(({ json }) => json(200, TM().status())), { local: true })
    .add('POST', '/api/terminal/open', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, TM().open({ shell: String(b.shell || 'powershell'), launch: b.launch ? String(b.launch) : null, cols: b.cols, rows: b.rows })); } catch (e) { tmErr(json, e); } }, { local: true })
    .add('POST', '/api/terminal/input', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, TM().input(String(b.id || ''), b.data)); } catch (e) { tmErr(json, e); } }, { local: true })
    .add('POST', '/api/terminal/resize', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, TM().resize(String(b.id || ''), b.cols, b.rows)); } catch (e) { tmErr(json, e); } }, { local: true })
    .add('POST', '/api/terminal/close', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, TM().close(String(b.id || ''))); } catch (e) { tmErr(json, e); } }, { local: true })
    .add('GET', '/api/terminal/stream', ({ req, res, url, json }) => {
      let off; try { off = TM().subscribe(String(url.searchParams.get('id') || ''), ev => { try { res.write('data: ' + JSON.stringify(ev) + '\n\n'); if (ev.t === 'exit') res.end(); } catch (e) {} }); } catch (e) { return tmErr(json, e); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Content-Type-Options': 'nosniff' }); res.write(': ok\n\n');
      req.on('close', () => { try { off(); } catch (e) {} });
    }, { local: true })
    // xterm dosyalari: yalniz bu uc sabit dosya (yol kacisi yok)
    .add('GET', /^\/vendor\/(xterm\.js|xterm\.css|addon-fit\.js)$/, ({ m, res }) => {
      const rel = { 'xterm.js': ['@xterm/xterm', 'lib', 'xterm.js'], 'xterm.css': ['@xterm/xterm', 'css', 'xterm.css'], 'addon-fit.js': ['@xterm/addon-fit', 'lib', 'addon-fit.js'] }[m[1]];
      require('fs').readFile(path.join(NODE_MODULES, ...rel), (err, buf) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': m[1].endsWith('.css') ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8', 'Cache-Control': 'max-age=3600', 'X-Content-Type-Options': 'nosniff' }); res.end(buf);
      });
    }, { local: true })
    .add('GET', '/api/render-mode', safe(({ json }) => json(200, require('../video/render-mode').status())))
    .add('POST', '/api/render-mode', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../video/render-mode').set({ enabled: b.enabled === true, dailyLimit: b.dailyLimit })); } catch (e) { json(400, { error: 'Render mode not changed', code: e.code || 'RENDER_MODE_FAILED' }); } }, { local: true })
    .add('GET', '/llm', ({ res }) => hud.file(res, path.join(HUD_DIR, 'llm.html')))
    .add('GET', '/api/llm/status', safe(async ({ json }) => {
      const L = require('../local-llm');
      json(200, { policy: llm() ? llm().policySummary() : require('../core/model-policy').summary(), devMode: L.devMode(), local: await L.health(),
        notes: ['Saglayicilar esittir: birini siz secersiniz, anahtarini siz girersiniz. Secim yapilmamissa varsayilan Gemini.', 'Secili model hata verirse baska modele KENDILIGINDEN gecilmez. Yedek yalniz sizin tanimladiginiz sirayla ve gunlukte gorunerek calisir.', 'Yerel secimden buluta yedek tanimlanamaz. Hassas icerik kurali yalniz yerel bir saglayiciya yonlendirebilir.', 'Gizli bilgi (anahtar, sifre, kart) iceren mesajlar acik onay olmadan buluta gonderilmez; maliyet tavani saglayicidan bagimsizdir.'] });
    }))
    .add('POST', '/api/llm/select', safe(async ({ req, body, json }) => {
      if (req.headers['x-mergen-confirm'] !== CONFIRM_MODEL) return json(428, { confirmRequired: CONFIRM_MODEL, message: 'Aktif dil modeli bu oturum icin degistirilecek (yeniden baslatmada kalici secime doner). Bulut saglayicilarinda yazdiklariniz o saglayiciya gonderilir. Onayliyor musunuz?' });
      if (!llm()) throw new Error('LLM modulu yok');
      const b = (await body()) || {}; json(200, llm().select(b.provider || null, b.model || null));
    }), { local: true })
    // Kalici secim (roller + ACIK yedek sirasi) ve yetenek denemesi: yalniz kullanici, yalniz yerel HUD. Anahtar degeri bu uclardan gecmez.
    .add('POST', '/api/llm/configure', safe(async ({ req, body, json }) => {
      if (req.headers['x-mergen-confirm'] !== CONFIRM_MODEL) return json(428, { confirmRequired: CONFIRM_MODEL, message: 'Kalici dil modeli secimi degistirilecek. Bulut saglayicilarinda yazdiklariniz o saglayiciya gonderilir; yedek sirasi tanimlarsaniz hata durumunda o siraya gecilir. Onayliyor musunuz?' });
      if (!llm()) throw new Error('LLM modulu yok');
      const b = (await body()) || {}; json(200, llm().configure(b.reset === true ? null : { default: b.default, highReasoning: b.highReasoning, sensitive: b.sensitive, fallback: b.fallback }));
    }), { local: true })
    .add('GET', '/api/llm/prices', safe(({ json }) => { const P = require('../core/llm-prices'); let used = []; try { used = require('../ops-dashboard').collect(hud.services, llm()).llm.rows.map(r => ({ key: r.provider + ':' + r.model, calls: r.calls, priced: r.estCostUSD !== null })); } catch (e) {} json(200, { ...P.list(), used }); }))
    .add('POST', '/api/llm/prices', async ({ body, json }) => { try { const b = (await body()) || {}; json(200, require('../core/llm-prices').set(b.key, b.remove === true ? null : { in: b.in, out: b.out })); } catch (e) { json(400, { error: e.message, code: e.code || 'PRICE_FAILED' }); } }, { local: true })
    .add('POST', '/api/llm/probe', safe(async ({ body, json }) => { if (!llm()) throw new Error('LLM modulu yok'); const b = (await body()) || {}; json(200, await llm().probe({ provider: b.provider, model: b.model || null })); }), { local: true })
    // Kendini Gelistiren OS Uclari (Generative Cards, Self-Healing, Ambient Reflexes, Snapshots, Swarm Relay)
    .add('GET', '/api/cards/custom', safe(({ json }) => json(200, { cards: require('../operator/custom-cards').list() })))
    .add('POST', '/api/cards/custom', safe(async ({ body, json }) => { const b = (await body()) || {}; const c = require('../operator/custom-cards').create(b); try { hud.eventBus.emit('card:custom:new', c); } catch (e) {} json(200, c); }), { local: true })
    .add('POST', '/api/cards/custom/remove', safe(async ({ body, json }) => { const b = (await body()) || {}; const r = require('../operator/custom-cards').remove(b.id); try { hud.eventBus.emit('card:custom:removed', { id: b.id }); } catch (e) {} json(200, { removed: r }); }), { local: true })
    .add('GET', '/api/self-heal', safe(({ json }) => json(200, require('../operator/self-heal').diagnose())))
    .add('POST', '/api/self-heal/run', safe(async ({ json }) => { const r = await require('../operator/self-heal').heal({ agent: hud.agent }); try { hud.eventBus.emit('system:self_heal', r); } catch (e) {} json(200, r); }), { local: true })
    .add('GET', '/api/ambient-mode', safe(({ json }) => json(200, require('../operator/ambient-mode').getContext())))
    .add('POST', '/api/ambient-mode', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, require('../operator/ambient-mode').updateContext(b.activeApp)); }), { local: true })
    .add('GET', '/api/snapshots', safe(({ json }) => json(200, { snapshots: require('../operator/snapshots').list() })))
    .add('POST', '/api/snapshots/create', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, require('../operator/snapshots').create(b)); }), { local: true })
    .add('POST', '/api/snapshots/rollback', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, require('../operator/snapshots').rollback(b.id)); }), { local: true })
    .add('GET', '/api/second-brain', safe(({ url, json }) => {
      const q = url.searchParams.get('q');
      const SB = require('../operator/second-brain');
      if (url.searchParams.get('graph') === '1') return json(200, SB.getGraph());
      json(200, { results: SB.recall(q, { limit: parseInt(url.searchParams.get('limit') || '10', 10) }) });
    }))
    .add('POST', '/api/second-brain', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const SB = require('../operator/second-brain');
      if (b.edge) return json(200, { edge: SB.addEdge(b.edge) });
      const node = SB.addNode(b);
      try { hud.eventBus.emit('second_brain:node_added', node); } catch (e) {}
      json(200, { node });
    }), { local: true })
    .add('POST', '/api/council/debate', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      if (!hud.services || !hud.services.crew) return json(503, { error: 'Ekip hazir degil.' });
      json(200, await hud.services.crew.deliberate(b.topic || b.thesis, b.roles, 'hud', { structured: true, execute: b.execute !== false, advocate: b.advocate }));
    }), { local: true })
    .add('GET', '/api/focus/status', safe(({ json }) => json(200, require('../operator/focus-shield').getStatus())))
    .add('POST', '/api/focus/session', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const FS = require('../operator/focus-shield');
      if (b.action === 'start') return json(200, FS.startSession({ durationMin: b.durationMin, task: b.task }));
      if (b.action === 'stop') return json(200, FS.stopSession());
      if (b.action === 'break') return json(200, FS.logBreak({ durationMin: b.durationMin, note: b.note }));
      if (b.action === 'toggle') return json(200, FS.toggleShield(b.enabled));
      json(400, { error: 'Gecersiz odak aksiyonu' });
    }), { local: true })
    .add('GET', '/api/smart-home/scenes', safe(({ json }) => json(200, { scenes: require('../operator/smart-home').getScenes() })))
    .add('POST', '/api/smart-home/activate', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, await require('../operator/smart-home').activateScene(b.scene, { customParams: b.customParams }));
    }), { local: true })
    .add('GET', '/api/capabilities/vault', safe(({ url, json }) => {
      const CV = require('../core/capability-vault');
      const recentOnly = url.searchParams.get('recent') === '1';
      json(200, {
        capabilities: recentOnly ? CV.getRecent() : CV.list(),
        recent: CV.getRecent(),
        promptLine: CV.promptLine()
      });
    }))
    // Ghost Co-Pilot, Agentic Fleet, Handoff, Skill Forge, Voice Persona
    .add('GET', '/api/handoff/state', safe(({ json }) => json(200, require('../operator/handoff').getState())))
    .add('POST', '/api/handoff/state', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, require('../operator/handoff').saveState(b));
    }), { local: true })
    // Biometric Flow, Time Projection, Micro-Enterprise, Code Immune, P2P Mesh
    // Gundelik Hayat Faz 2: Butce, Kargo, Gardirop, Ozel Gunler, Seyahat, Evcil Hayvan
    .add('GET', '/api/wardrobe/advice', safe(({ url, json }) => {
      const temp = parseFloat(url.searchParams.get('temp') || '18');
      const sky = url.searchParams.get('sky') || 'parcali bulutlu';
      const rain = parseInt(url.searchParams.get('rain') || '0', 10);
      json(200, require('../operator/wardrobe-stylist').getStyleAdvice({ temperatureC: temp, sky, rainChance: rain }));
    }))
    .add('GET', '/api/trip/plan', safe(({ url, json }) => {
      const dest = url.searchParams.get('destination') || 'İstanbul';
      const days = parseInt(url.searchParams.get('days') || '3', 10);
      const purp = url.searchParams.get('purpose') || 'business';
      json(200, require('../operator/trip-planner').generatePackingPlan({ destination: dest, days, purpose: purp }))
    }))
    // Kisisel takip listeleri (services/operator/life-trackers.js): yalniz yerel; ornek veri yok
    .add('GET', /^\/api\/life\/([a-z]+)$/, safe(({ m, url, json }) => { const L = require('../operator/life-trackers'); const n = m[1]; if (!L.NAMES.includes(n)) return json(404, { error: 'LIFE_TRACKER_UNKNOWN' }); json(200, url.searchParams.get('list') ? { tracker: n, items: L.list(n) } : L.status(n, { daysAhead: Number(url.searchParams.get('days')) || undefined })); }), { local: true })
    .add('POST', '/api/life', safe(async ({ body, json }) => { const b = (await body()) || {}; json(200, await require('../operator/life-trackers').TOOL.run(b)); }), { local: true });
};
