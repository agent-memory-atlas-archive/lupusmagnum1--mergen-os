// Mergen OS - HUD sunucusu. Varsayilan 127.0.0.1; uzaktan erisim Tailscale Serve (sadece Tailnet) ile yapilir.
// HUD_HOST dis arayuz ise HUD_TOKEN (en az 24 karakter) zorunludur; yoksa 127.0.0.1'e geri dusulur. Token asla loglanmaz.
const http = require('http');
const crypto = require('crypto');
const safety = require('./core/safety');
const Edition = require('./core/edition');
const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '::1'];
const isLoopbackAddr = a => /^(127\.|::1$|::ffff:127\.)/.test(String(a || ''));
const sha = v => crypto.createHash('sha256').update(String(v)).digest();
const fs = require('fs');
const path = require('path');
const { db, audit } = require('./core/db');
const SessionGuard = require('./core/session');
const HudRouter = require('./hud/router');
const ROUTE_MODULES = ['remote', 'integrations', 'ops', 'longform', 'social', 'pcuse', 'safety', 'mind', 'operator', 'creator', 'devops', 'skills', 'privacy', 'trade-safety', 'automation', 'skill-factory', 'tools', 'timeline', 'revenue', 'settings', 'voice-pack', 'companion', 'mcp', 'openai', 'business', 'system'];
// Uzak (Tailscale) oturumdan asla yapilamayacak islemler: gizli anahtar, OAuth, baglayici, kasa/denetim okuma
// PC ekrani (/api/screen*) kullanici karariyla 2026-11-05 uzaktan acildi ("kullanici her zaman PC basinda olamaz"):
// yalniz oturum korumasi aciksa ve giris yapilmis oturumla (CSRF'li), girdi kill switch acikken reddedilir, denetime "uzak" yazilir.
const REMOTE_DENY = /^\/(api\/setup\/(key|youtube|trade)|oauth\/|api\/connectors|api\/composio|api\/keys|api\/workspace\/auth|api\/onboarding|api\/vault|api\/audit)/;
const REMOTE_SCREEN = /^\/api\/screen/;
// Acik kullanici onayi (onay penceresi) isteyen islemler; deger onay kuyruguna/DB'ye yazilmaz
const CONFIRM_SECRET = 'SAVE_SECRET';
const CONFIRM_OAUTH = 'START_OAUTH';

const ROOT = path.resolve(__dirname, '..');
const HUD_DIR = path.resolve(__dirname, '..', 'apps', 'hud');
const MIME = { '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const STREAM_EVENTS = ['system:hardware', 'system:log', 'system:error', 'market:data', 'approval:new', 'approval:decided', 'video:done', 'system:briefing', 'chat:message', 'chat:delta', 'reminder:due', 'content:ready', 'voice:wake', 'affiliate:click', 'product:progress', 'engage:action', 'ops:mode', 'ops:offline', 'product:ready', 'guard:changed', 'watchdog', 'mergen-code:event', 'hud:pref', 'companion:open', 'hud:theme', 'hud:lang', 'companion:nudge', 'guide:step', 'guide:end', 'tutor:point', 'tutor:clear', 'clipboard:pill', 'meeting:transcript', 'meeting:action', 'meeting:whisper', 'ui:session', 'voice:speaking', 'hud:nav'];

class HUDServer {
  constructor({ eventBus, agent, port = 3000, status = () => ({}), services = {} }) {
    this.eventBus = eventBus; this.agent = agent; this.services = services; this.port = port; this.status = status; this.clients = [];
    const extra = (process.env.HUD_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    this.origins = new Set([`http://localhost:${port}`, `http://127.0.0.1:${port}`, ...extra]);
    this.session = new SessionGuard();
    const want = process.env.HUD_HOST || (this.session.enabled ? '0.0.0.0' : '127.0.0.1');
    const token = String(process.env.HUD_TOKEN || '');
    this.external = !LOOPBACK_HOSTS.includes(want);
    this.tokenHash = (this.external && token.length >= 24) ? sha(token) : null;
    this.host = want;
    if (this.external) this.origins.add(`http://${this.host}:${port}`);
    const extraHosts = extra.map(o => { try { return new URL(o).hostname.toLowerCase(); } catch (e) { return ''; } });
    this.allowedHosts = new Set([...LOOPBACK_HOSTS, '0.0.0.0', ...(process.env.HUD_ALLOWED_HOSTS || '').split(',').map(x => x.trim().toLowerCase()), ...extraHosts].filter(Boolean));
    if (this.external) this.allowedHosts.add(String(this.host).toLowerCase());
    this.router = new HudRouter(this);
    for (const m of ROUTE_MODULES) { if (m === 'trade-safety' && !fs.existsSync(path.join(__dirname, 'hud', 'routes-trade-safety.js'))) continue; require('./hud/routes-' + m)(this.router); }   // acik depoda trade rotasi yok
  }

  // Uzak istekler (Tailscale Serve/proxy) oturum + CSRF + istek limiti ister; yerel istekler degismez.
  sessionGate(req, res, url) {
    const S = this.session; req.hudRemote = S.isRemote(req);
    if (!req.hudRemote) return true;
    if (REMOTE_DENY.test(url.pathname)) {
      if (url.pathname === '/api/onboarding' && req.method === 'GET') { /* salt-okunur durum sorgusuna izin ver */ }
      else { this.json(res, 403, { error: 'Bu islem guvenlik geregi yalnizca bilgisayardaki HUD uzerinden yapilabilir.' }); return false; }
    }
    if (!S.enabled && REMOTE_SCREEN.test(url.pathname)) { this.json(res, 403, { error: 'Uzaktan PC ekranı yalnız oturum koruması açıkken kullanılabilir.' }); return false; }
    if (!S.enabled || url.pathname.startsWith('/api/v1/')) return true;
    if (/^\/(login|auth\/login|auth\/status|assets\/|m\.webmanifest|manifest\.webmanifest)/.test(url.pathname)) return true;
    const sess = S.current(req);
    if (!sess) {
      if (req.method === 'GET' && /text\/html/.test(String(req.headers.accept || ''))) { res.writeHead(302, { Location: '/login?next=' + encodeURIComponent(url.pathname + url.search), 'Cache-Control': 'no-store' }); res.end(); return false; }
      this.json(res, 401, { error: 'Oturum gerekli veya suresi doldu. Yeniden giris yapin.', login: true }); return false;
    }
    if (sess.newCookies && sess.newCookies.length) {
      res.setHeader('Set-Cookie', sess.newCookies);
      sess.newCookies = null;
    }
    if (!S.requestBudgetOk(sess)) { this.json(res, 429, { error: 'Cok fazla istek. Biraz bekleyin.' }); return false; }
    if (!['GET', 'HEAD'].includes(req.method) && !S.csrfOk(req, sess)) { this.json(res, 403, { error: 'CSRF dogrulamasi basarisiz. Sayfayi yenileyin.' }); return false; }
    req.hudSession = sess; return true;
  }
  // Ayni kaynak: Origin, istegin kendi Host/X-Forwarded-Host degeriyle esit ve Tailscale adi olmali (yalnizca uzak oturumlarda)
  remoteSameOrigin(req, origin) {
    try { const o = new URL(origin); const hosts = [req.headers.host, req.headers['x-forwarded-host']].filter(Boolean).map(String);
      return o.protocol === 'https:' && o.hostname.endsWith('.ts.net') && hosts.includes(o.host); } catch (e) { return false; }
  }

  // DNS rebinding korumasi: Host basligi yerel adlar, izinli adlar, Tailscale (*.ts.net) veya LAN/Tailscale IP olabilir
  hostOk(h) {
    const name = String(h || '').toLowerCase().replace(/^\[([^\]]+)\](:\d+)?$/, '$1').replace(/:\d+$/, '');
    if (!name) return false;
    if (this.allowedHosts.has(name) || name.endsWith('.ts.net')) return true;
    // Yerel ag (LAN RFC 1918) ve Tailscale CGNAT IP'leri: 192.168.x.x, 10.x.x.x, 172.16-31.x.x, 100.64-127.x.x
    if (/^(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})$/.test(name)) return true;
    return false;
  }
  // Dis arayuz modunda yerel olmayan istekler token ister (Authorization: Bearer, X-HUD-Token, cerez veya tek seferlik ?hud_token=)
  authed(req, res, url) {
    if (!this.tokenHash || isLoopbackAddr(req.socket.remoteAddress) || url.pathname.startsWith('/api/v1/')) return true;
    // Oturum acma ve durum yollari token istemez; SessionGuard eslestirme kodu ile korunur
    if (/^\/(login|auth\/login|auth\/status|assets\/|m\.webmanifest|manifest\.webmanifest)/.test(url.pathname)) return true;
    const ck = (String(req.headers.cookie || '').match(/(?:^|;\s*)mergen_hud=([^;]+)/) || [])[1];
    let given = String(req.headers['x-hud-token'] || '') || String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('hud_token') || '';
    if (!given && ck) { try { given = decodeURIComponent(ck); } catch (e) { /* cozum */ } }
    if (!given || !crypto.timingSafeEqual(sha(given), this.tokenHash)) { this.json(res, 401, { error: 'HUD yetkilendirmesi gerekli.' }); return false; }
    if (url.searchParams.has('hud_token') && req.method === 'GET') {
      url.searchParams.delete('hud_token');
      res.writeHead(302, { 'Set-Cookie': `mergen_hud=${encodeURIComponent(given)}; HttpOnly; SameSite=Strict; Path=/`, Location: url.pathname + url.search }); res.end(); return false;
    }
    return true;
  }
  // Test modu: HUD salt-okunur. Yalnizca GET/HEAD ve yan etkisiz okumalar.
  testAllowed(req, url) {
    if (req.method === 'POST' && /^\/auth\/(login|logout)$/.test(url.pathname)) return true; // yalnizca bellek ici oturum
    if (req.method === 'POST' && /^\/api\/integrations\/[a-z]+\/test$/.test(url.pathname)) return true; // test modunda ag yok, sahte sonuc
    if (req.method === 'POST' && /^\/api\/safety\/(injection-test|simulate|secret-scan)$/.test(url.pathname)) return true; // salt-okunur analiz
    if (req.method === 'POST' && url.pathname === '/api/mind/debug') return true; // salt-okunur baglam hata ayiklama
    if (req.method === 'POST' && /^\/api\/operator\/(recovery|rehearsal|canary\/\d+)$/.test(url.pathname)) return true; // salt-okunur tani/prova
    if (req.method === 'POST' && url.pathname === '/api/creator/quality') return true; // salt-okunur degerlendirme
    if (!['GET', 'HEAD'].includes(req.method)) return false;
    if (/^\/(api\/setup\/youtube|oauth\/|api\/screen\.jpg)/.test(url.pathname)) return false;
    if (url.pathname === '/api/perf' && url.searchParams.get('refresh')) return false;
    return true;
  }

  json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
  // Uzak oturumdan onay kapisi (2026-11-01): uzun komut yalniz bilgisayarda; parmak izi kayitliysa bu onaya bagli imza sart. null = gec.
  remoteApproveGate(id, b = {}) {
    const row = db.prepare('SELECT tool, args, reason FROM approvals WHERE id=?').get(id); if (!row) return null;
    let args = {}; try { args = JSON.parse(row.args || '{}'); } catch (e) { /* json */ }
    const p = require('./operator/approval-explainer').plainCard(row.tool, args, row.reason);
    if (!p.phoneOk) return { ok: false, reasonCode: 'APPROVE_ON_COMPUTER', message: p.phoneNote };
    const W = require('./core/webauthn'); if (!W.enabled()) return null;
    if (!b.assertion) return { ok: false, reasonCode: 'BIOMETRIC_REQUIRED', message: 'Bu onay için parmak izi ya da ekran kilidi gerekiyor.' };
    const v = W.verifyAssertion(b.assertion, id); return v.ok ? null : { ok: false, reasonCode: 'BIOMETRIC_FAILED', detail: v.reasonCode, message: 'Parmak izi doğrulanamadı; yeniden deneyin.' };
  }
  body(req) { return new Promise((resolve, reject) => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); }); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch (e) { reject(new Error('Gecersiz JSON')); } }); }); }
  file(res, p) {
    if (!p.startsWith(HUD_DIR) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { res.writeHead(404); return res.end('Bulunamadi'); }
    if (path.extname(p).toLowerCase() === '.html') {
      // Ortak oturum betigi: CSRF basligi, oturum dususunde girise yonlendirme, gizli anahtar kaydinda onay penceresi
      const html = fs.readFileSync(p, 'utf-8').replace(/<\/head>/i, '<script src="/assets/mergen-session.js"></script><script src="/assets/mergen-edition.js"></script></head>');
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer' });
      return res.end(html);
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(p).pipe(res);
  }

  start() {
    this.server = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://x');
      if (!this.hostOk(req.headers.host)) return this.json(res, 421, { error: 'Gecersiz Host basligi.' });
      if (!this.authed(req, res, url)) return;
      if (!this.sessionGate(req, res, url)) return;
      if (safety.TEST_MODE && !this.testAllowed(req, url)) { safety.log(`HUD ${req.method} ${url.pathname} engellendi`); return this.json(res, 403, { error: '[TEST-MODE] HUD salt-okunur: bu istek test modunda engellendi.' }); }
      const origin = req.headers.origin;
      if (req.method !== 'GET' && ((origin && !this.origins.has(origin) && !(req.hudRemote && this.remoteSameOrigin(req, origin))) || req.headers['sec-fetch-site'] === 'cross-site')) return this.json(res, 403, { error: 'Bu kaynaktan istek kabul edilmiyor.' });
      if (req.method === 'OPTIONS') { res.writeHead(403); return res.end(); }
      if (!Edition.tradeEnabled && Edition.isTradeRoute(url.pathname)) return this.json(res, 404, { error: 'Trade bu Mergen sürümünde bulunmuyor.' });
      try {
        if (await this.router.handle(req, res, url)) return;
        if (req.method === 'GET' && url.pathname === '/api/edition') return this.json(res, 200, Edition.publicInfo());
        if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) return this.file(res, path.join(HUD_DIR, req.hudRemote && !url.searchParams.get('full') ? 'm.html' : 'index.html'));
        if (req.method === 'GET' && url.pathname === '/sw.js') { res.setHeader('Service-Worker-Allowed', '/'); return this.file(res, path.join(HUD_DIR, 'sw.js')); }
        if (req.method === 'GET' && url.pathname === '/manifest.webmanifest') return this.file(res, path.join(HUD_DIR, 'manifest.webmanifest'));
        const push = this.services.push, desk = this.services.desktop;
        if (req.method === 'GET' && url.pathname === '/api/push/key') return this.json(res, 200, { enabled: !!(push && push.enabled), key: push && push.publicKey(), subscribers: push ? push.count() : 0, lastError: push ? push.lastError : null });
        if (req.method === 'POST' && url.pathname === '/api/push/status') { const b = await this.body(req); return this.json(res, 200, { subscribed: !!(push && b && push.has(b.endpoint)) }); }
        if (req.method === 'POST' && url.pathname === '/api/push/unsubscribe') { const b = await this.body(req); return this.json(res, 200, { ok: true, removed: push ? push.unsubscribe(b && b.endpoint) : 0 }); }
        if (req.method === 'POST' && url.pathname === '/api/push/subscribe') { const sub = await this.body(req); if (!sub || !sub.endpoint) return this.json(res, 400, { error: 'abonelik yok' }); push.subscribe(sub, req.headers['user-agent']); return this.json(res, 200, { ok: true }); }
        if (req.method === 'POST' && url.pathname === '/api/push/test') return this.json(res, 200, { sent: await push.send('Mergen', 'Bildirimler çalışıyor.') });
        if (req.method === 'GET' && url.pathname === '/api/screen.jpg') {
          const s = await desk.shot(Number(url.searchParams.get('w') || 1280), Number(url.searchParams.get('q') || 55));
          res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Screen-W': s.width, 'X-Screen-H': s.height }); return res.end(s.jpeg);
        }
        if (req.method === 'POST' && url.pathname === '/api/screen/input') {
          const c = await this.body(req);
          if (require('./core/guard').killed()) return this.json(res, 423, { error: 'Acil durdurma açık: PC ekranına girdi gönderilmez.' });
          if (c.op === 'click') await desk.click(c.x, c.y, c.button, c.n);
          else if (c.op === 'scroll') await desk.scroll(c.x, c.y, c.d);
          else if (c.op === 'text') await desk.text(c.text);
          else if (c.op === 'key') await desk.key(c.key);
          else return this.json(res, 400, { error: 'bilinmeyen işlem' });
          require('./core/db').audit(req.hudRemote ? 'user:remote' : 'user', 'screen:' + c.op, c.op === 'text' ? String(c.text).length + ' karakter' : JSON.stringify(c).slice(0, 200));
          return this.json(res, 200, { ok: true });
        }
        if (req.method === 'GET' && url.pathname === '/oauth/youtube/callback') {
          let msg, ok = false; try { const ch = await this.services.youtube.callback(url.searchParams); msg = 'YouTube kanalı bağlandı: ' + (ch ? ch.title : ''); ok = true; } catch (e) { msg = 'Bağlantı başarısız: ' + e.message; }
          // Acilir pencereyle baslatildiysa (Setup Center baglantilar listesi) sonucu ayni kaynaktaki sayfaya bildirip pencereyi kapatir; deger tasimaz
          const closer = `<script>try{new BroadcastChannel('mergen-oauth').postMessage({kind:'youtube',ok:${ok}})}catch(e){/* client */}try{if(window.opener)window.opener.postMessage({mergen:'oauth-done',kind:'youtube',ok:${ok}},location.origin)}catch(e){/* client */}try{if(window.opener&&window.opener.parent&&window.opener.parent!==window.opener)window.opener.parent.postMessage({mergen:'oauth-done',kind:'youtube',ok:${ok}},location.origin)}catch(e){/* client */}${ok ? 'setTimeout(function(){try{window.close()}catch(e){/* client */}},900)' : ''}</script>`;
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(`<!doctype html><meta charset=utf-8><body style="background:#05070b;color:#e6edf3;font:16px system-ui;display:grid;place-items:center;height:100vh"><div>${msg.replace(/</g, '&lt;')}<br><br><a style="color:#22d7ea" href="/" onclick="if(window.opener){window.close();return false}">Mergen'e dön</a></div>${closer}`);
        }
        if (req.method === 'POST' && url.pathname === '/api/stt') {
          const t0 = Date.now();
          const chunks = []; let size = 0;
          await new Promise((ok, bad) => { req.on('data', c => { size += c.length; if (size > 15e6) { req.destroy(); bad(new Error('Ses çok uzun')); } else chunks.push(c); }); req.on('end', ok); req.on('error', bad); });
          const mime = String(req.headers['content-type'] || 'audio/webm').split(';')[0];
          let text = await this.services.stt(Buffer.concat(chunks), mime);
          try { text = require('./voice/stt-corrections').apply(text); } catch (e) {} /* duzeltme */   // "Merdan" -> "Mergen" gibi ozel ad duzeltmeleri; hata tanimayi bozmaz
          const sttMs = Date.now() - t0;
          const wakeMs = req.headers['x-wake-ms'] != null
            ? Number(req.headers['x-wake-ms'])
            : (this.services && this.services.wakeRuntime && this.services.wakeRuntime.lastWakeToRecMs != null ? this.services.wakeRuntime.lastWakeToRecMs : null);
          const model = (this.services && this.services.sttModel) ||
            (process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY ? 'gemini' : (process.env.MERGEN_STT_MODEL || 'faster-whisper'));
          try { require('./core/voice-timing').startTurn({ wakeToRecMs: wakeMs, sttMs, sttModel: model }); } catch (e) { /* zamanlama */ }
          return this.json(res, 200, { text, lang: this.services.guessLang ? this.services.guessLang(text) : 'tr' });
        }
        if (req.method === 'POST' && url.pathname === '/api/wake') {
          const b = await this.body(req);
          if (b.state === 'listening' && this.services && this.services.wakeRuntime) {
            try { this.services.wakeRuntime.markWake(b.wake_ms != null ? Number(b.wake_ms) : null); } catch (e) { require('./core/swallow')('hud:204', e); }
          }
          this.eventBus.emit('voice:wake', { state: String(b.state || 'listening').slice(0, 20), text: b.text ? String(b.text).slice(0, 500) : undefined, reply: b.reply ? String(b.reply).slice(0, 4000) : undefined, note: b.note ? String(b.note).slice(0, 100) : undefined, play: b.play || undefined, lang: b.lang || undefined });
          return this.json(res, 200, { ok: true, hud_clients: this.clients.length });
        }
        if (req.method === 'POST' && url.pathname === '/api/voice-text') {
          const { text = '', lang = 'tr', followup = false, interrupted = null } = await this.body(req);
          if (!String(text).trim()) return this.json(res, 400, { error: 'bos' });
          // Sesli sohbet akisi (services/voice/dialog.js): "dur/sus" durdurur; yanit sonrasi 8 sn penceresinde duyulan soz Mergen'e
          // yonelik gorunmuyorsa YERELDE elenir (modele, gunluge, HUD'a gitmez); araya girildiyse yanitin soylenen kismi modele not edilir.
          const VD = require('./voice/dialog');
          if (VD.isStop(text)) { this.eventBus.emit('voice:wake', { state: 'idle' }); try { require('./core/voice-timing').finishTurn(); } catch (e) { /* zamanlama */ } return this.json(res, 200, { reply: '', stop: true }); }
          if (followup === true) { const v = require('./operator/guides').parseControl(text) ? { addressed: true } : VD.addressed(text, { lastReply: this._voiceLast || '' }); if (!v.addressed) { this.eventBus.emit('voice:wake', { state: 'idle' }); try { require('./core/voice-timing').finishTurn(); } catch (e) { /* zamanlama */ } return this.json(res, 200, { reply: '', ignored: true, reasons: v.reasons }); } }
          const cut = interrupted && typeof interrupted === 'object' ? VD.interruptHint(VD.spokenPart(this._voiceLast || '', Number(interrupted.elapsed) || 0, Number(interrupted.total) || 0), lang === 'tr' ? 'tr' : 'en') + '\n' : '';
          this.eventBus.emit('voice:wake', { state: 'thinking', text: String(text).slice(0, 500) });
          this.eventBus.emit('system:log', { message: `[SES:${lang}] ${String(text).slice(0, 120)}` });
          const hint = lang === 'tr' ? '(Sesli komut: yanıtı 1-2 kısa, doğal cümleyle, markdown kullanmadan ver.)' : `(Voice command in language "${lang}": reply in that same language, 1-2 short natural sentences, no markdown.)`;
          const tA0 = Date.now();
          const r = await this.agent.handle(String(text), { channel: 'hud', origin: 'wake', hint: cut + hint, followup: followup === true, voiceLocal: isLoopbackAddr(req.socket.remoteAddress) });   // ipucu sistem talimatinda: sohbette gorunmez
          try { require('./core/voice-timing').setAgent(Date.now() - tA0); } catch (e) { /* zamanlama */ }
          this._voiceLast = String(r.reply || '').slice(0, 2000);   // sonraki dinleme penceresinde "ayni konu mu" karsilastirmasi icin (yalniz bellekte)
          return this.json(res, 200, { reply: r.reply, pending: r.pending, followupSec: VD.FOLLOWUP_SEC });
        }
        if (req.method === 'POST' && url.pathname === '/api/voice') {
          const chunks = []; let size = 0;
          await new Promise((ok, bad) => { req.on('data', c => { size += c.length; if (size > 15e6) { req.destroy(); bad(new Error('Ses çok uzun')); } else chunks.push(c); }); req.on('end', ok); req.on('error', bad); });
          this.eventBus.emit('voice:wake', { state: 'thinking' });
          const wakeMs = req.headers['x-wake-ms'] ? Number(req.headers['x-wake-ms']) : null;
          const model = (this.services && this.services.sttModel) ||
            (process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY ? 'gemini' : (process.env.MERGEN_STT_MODEL || 'faster-whisper'));
          const tStt0 = Date.now();
          const text = String(await this.services.stt(Buffer.concat(chunks), 'audio/wav') || '').trim();
          const sttMs = Date.now() - tStt0;
          let vt = null;
          try { vt = require('./core/voice-timing').startTurn({ wakeToRecMs: wakeMs, sttMs, sttModel: model }); } catch (e) { /* zamanlama */ }
          if (!text) { this.eventBus.emit('voice:wake', { state: 'idle' }); if (vt) vt.finish(); return this.json(res, 200, { text: '', reply: '' }); }
          this.eventBus.emit('system:log', { message: `[SES] ${text.slice(0, 120)}` });
          this.eventBus.emit('voice:wake', { state: 'thinking', text });
          const tA0 = Date.now();
          const r = await this.agent.handle(text, { channel: 'hud', origin: 'wake', hint: '(Sesli komut: yanıtı sorunun dilinde, 1-2 kısa cümleyle, markdown kullanmadan ver.)' });
          if (vt) vt.setAgent(Date.now() - tA0);
          let audio = '';
          const tTts0 = Date.now();
          try { audio = (await this.services.tts(String(r.reply || '').replace(/[*#`_>]/g, '').slice(0, 900))).toString('base64'); } catch (e) { this.eventBus.emit('system:log', { message: '[HUD] [SES] TTS ses sentezi hatasi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata') }); }
          if (vt) vt.setFirstAudio(audio ? Date.now() - tTts0 : null);
          try { require('./core/voice-timing').finishTurn(); } catch (e) { /* zamanlama */ }
          return this.json(res, 200, { text, reply: r.reply, audio });
        }
        // Icerik on kontrolu / Trend Radar durumu (salt-okunur; yazma, ag veya LLM yok)
        if (req.method === 'GET' && url.pathname === '/api/content-preflight/status') {
          const t = this.services.trend;
          if (t && typeof t.status === 'function') return this.json(res, 200, t.status());
          const PF = require('./core/content-preflight'); const v = PF.forVideo({ candidateId: 'status:probe', origin: 'other' });
          return this.json(res, 200, { trendRadar: { enabled: false, active: false }, video: { decision: v.decision, reasonCode: v.reasonCode, message: v.message, storyboard: false, render: false, publish: false, autoRetry: false }, deferred: { total: 0, today: 0, recent: [] }, preflightVersion: PF.PREFLIGHT_VERSION, policyVersion: v.policyVersion });
        }
        // Faz 1A / dilim 2: ses onizleme durumu (salt-okunur; sentez yapmaz)
        if (req.method === 'GET' && url.pathname === '/api/voice-preview/status') {
          const g = this.services.voiceGate;
          return this.json(res, 200, g ? await g.status() : { available: false, code: 'VOICE_TRANSPORT_NOT_CONNECTED', message: 'Voice provider unavailable.', previewOnly: true });
        }
        if (req.method === 'POST' && url.pathname === '/api/tts') {
          // Tum TTS istekleri merkezi ses kapisindan gecer (services/voice/preview.js). Baglamsiz istek fail-closed reddedilir.
          // Oturum kimligi SUNUCUDA turetilir; istemciden alinmaz. Ses yalniz gecici onizleme olarak, no-store ile doner.
          const b = (await this.body(req)) || {};
          const sid = req.hudRemote ? (req.hudSession ? 'hud-remote:' + String(req.hudSession.id || 'session') : '') : 'hud-local';
          const ctx = { source: typeof b.source === 'string' ? b.source : undefined, useContext: typeof b.useContext === 'string' ? b.useContext : undefined, explicitUserIntent: b.explicitUserIntent === true, sessionId: sid, interactive: true, locale: b.locale === undefined ? undefined : b.locale };
          const gate = this.services.voiceGate; res.on('close', () => { if (!res.writableEnded && gate) gate.cancel(sid); });
          const tTts0 = Date.now();
          try {
            const audio = await this.services.tts(String(b.text || ''), b.lang, ctx);
            try {
              const VT = require('./core/voice-timing');
              if (VT.currentTurn()) {
                VT.setFirstAudio(Date.now() - tTts0);
                VT.finishTurn();
              }
            } catch (e) { this.eventBus.emit('system:log', { message: '[HUD] [SES] Ses zamanlama hatasi: ' + (e && e.message ? e.message.slice(0, 100) : 'hata') }); }
            res.writeHead(200, { 'Content-Type': audio.mime || 'audio/wav', 'Cache-Control': 'no-store', 'X-Voice-Preview': 'temporary' }); return res.end(audio);
          } catch (e) {
            if (e && e.voicePolicy) return this.json(res, /NOT_CONNECTED|TIMEOUT|UNVERIFIED|ADAPTER_FAILED|INVALID_RESPONSE/.test(e.code) ? 503 : 403, { error: e.userMessage, code: e.code, previewOnly: true });
            throw e;
          }
        }
        if (req.method === 'GET' && url.pathname === '/api/ticker') return this.json(res, 200, await this.services.ticker(url.searchParams.get('lang') || (req.headers['accept-language'] && req.headers['accept-language'].slice(0, 2))));
        if (req.method === 'GET' && url.pathname === '/api/studio') return this.json(res, 200, this.services.studioInfo());
        const vm = url.pathname.match(/^\/api\/video\/(\d+)\/(thumb|file|storyboard)$/);
        if (req.method === 'GET' && vm) {
          const id = Number(vm[1]);
          const row = db.prepare('SELECT * FROM content WHERE id=?').get(id);
          if (!row) { res.writeHead(404); return res.end(); }
          if (vm[2] === 'storyboard') {
            let sb = null, qc = null;
            try { sb = row.storyboard ? JSON.parse(row.storyboard) : null; } catch (e) { /* json */ }
            try { qc = row.qc ? JSON.parse(row.qc) : null; } catch (e) { /* json */ }
            return this.json(res, 200, { id: row.id, title: row.title, channel: row.channel, status: row.status, storyboard: sb, qc, video_url: row.video_url });
          }
          let videoPath = row.video_url;
          const candidate1 = path.join(ROOT, 'data', 'videos', String(id), 'video.mp4');
          const candidate2 = path.join(ROOT, 'data', 'videos', String(id), 'final.mp4');
          if (!videoPath || !fs.existsSync(videoPath)) {
            if (fs.existsSync(candidate1)) videoPath = candidate1;
            else if (fs.existsSync(candidate2)) videoPath = candidate2;
          }
          if (vm[2] === 'thumb') {
            let thumbPath = null;
            const dir = videoPath ? path.dirname(videoPath) : path.join(ROOT, 'data', 'videos', String(id));
            for (const name of ['thumbnail.jpg', 'thumb.jpg', 'contact.jpg']) {
              const cand = path.join(dir, name);
              if (fs.existsSync(cand)) { thumbPath = cand; break; }
            }
            if (!thumbPath) { res.writeHead(404); return res.end(); }
            const st = fs.statSync(thumbPath);
            res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': st.size, 'Cache-Control': 'max-age=300' });
            return fs.createReadStream(thumbPath).pipe(res);
          }
          if (vm[2] === 'file') {
            if (!videoPath || !fs.existsSync(videoPath)) { res.writeHead(404); return res.end(); }
            const st = fs.statSync(videoPath), range = req.headers.range;
            if (range) {
              const [a, b] = range.replace(/bytes=/, '').split('-'); const start = Number(a), end = b ? Number(b) : Math.min(st.size - 1, start + 2e6);
              res.writeHead(206, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
              return fs.createReadStream(videoPath, { start, end }).pipe(res);
            }
            res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'max-age=300' });
            return fs.createReadStream(videoPath).pipe(res);
          }
        }
        if (req.method === 'GET' && url.pathname === '/api/social') return this.json(res, 200, await this.services.social());
        if (req.method === 'GET' && url.pathname === '/api/overview') {
          const overview = await this.services.overview();
          return this.json(res, 200, { ...overview, ...(Edition.tradeEnabled ? {} : { trade: undefined }), edition: Edition.publicInfo() });
        }
        if (req.method === 'GET' && url.pathname === '/api/content') return this.json(res, 200, this.services.content ? require('./video/pipeline-state').annotate(this.services.content.list(), this.services) : []);   // pipeline: tek "sonraki adim" (video hatti P2)
        if (req.method === 'GET' && url.pathname === '/approvals') return this.file(res, path.join(HUD_DIR, 'approvals.html'));
        if (req.method === 'GET' && url.pathname.startsWith('/assets/i18n/')) {
          const name = path.basename(decodeURIComponent(url.pathname));
          if (!/^[a-zA-Z0-9-]+\.json$/.test(name)) { res.writeHead(403); return res.end(); }
          return this.file(res, path.join(HUD_DIR, 'assets', 'i18n', name));
        }
        if (req.method === 'GET' && url.pathname.startsWith('/assets/')) {
          const name = path.basename(decodeURIComponent(url.pathname));
          if (!MIME[path.extname(name).toLowerCase()]) { res.writeHead(403); return res.end(); }
          return this.file(res, path.join(HUD_DIR, 'assets', name));
        }
        if (req.method === 'GET' && url.pathname === '/events') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
          res.write('data: {"type":"connected"}\n\n');
          this.clients.push(res);
          req.on('close', () => { this.clients = this.clients.filter(c => c !== res); });
          return;
        }
        if (req.method === 'POST' && url.pathname === '/command') {
          const { command = '', client = '', tier = '', sensitivity = '', cloudConsent = false, voice = false } = await this.body(req);
          if (!String(command).trim()) return this.json(res, 400, { success: false, error: 'Bos komut' });
          this.eventBus.emit('system:log', { message: `[KOMUT] ${(() => { const t = String(command); try { return require('./core/secret-scanner').redact(t); } catch (e) { return '[gizli deger olabilir; gunluge yazilmadi]'; } })().slice(0, 120)}` });   // 2026-11-09 canli deneme: anahtar gunluge acik yaziliyordu
          const high = tier === 'high_reasoning'; if (high) this.eventBus.emit('system:log', { message: '[LLM] Kullanici high_reasoning secti (gemini-2.5-pro).' });
          const r = await this.agent.handle(String(command), { channel: 'hud', origin: String(client).slice(0, 40), tier: high ? 'high_reasoning' : undefined, sensitivity: sensitivity === 'sensitive' ? 'sensitive' : undefined, cloudConsent: cloudConsent === true, ...(voice === true ? { hint: '(Sesli komut: yanıtı sorunun dilinde, 1-3 kısa cümleyle, markdown kullanmadan ver.)' } : {}) });   // voice: sabit ipucu sistem talimatinda (serbest metin kabul edilmez)
          return this.json(res, 200, { success: true, reply: r.reply, pending: r.pending, provider: r.provider, userMsgId: r.userMsgId, msgId: r.msgId, ...(r.command ? { command: r.command } : {}), ...(r.fast ? { fast: r.fast } : {}) });
        }
        if (req.method === 'GET' && (url.pathname === '/wallpaper' || url.pathname === '/wallpaper.html')) return this.file(res, path.join(HUD_DIR, 'wallpaper.html'));
        if (req.method === 'GET' && url.pathname === '/LivelyInfo.json') return this.file(res, path.join(HUD_DIR, 'LivelyInfo.json'));
        if (req.method === 'GET' && url.pathname === '/products') return this.file(res, path.join(HUD_DIR, 'products.html'));
        if (req.method === 'GET' && (url.pathname === '/welcome' || url.pathname === '/onboarding')) return this.file(res, path.join(HUD_DIR, 'welcome.html'));
        if (req.method === 'GET' && (url.pathname === '/m' || url.pathname === '/m.html')) return this.file(res, path.join(HUD_DIR, 'm.html'));
        if (req.method === 'GET' && url.pathname === '/m.webmanifest') { res.writeHead(200, { 'Content-Type': 'application/manifest+json' }); return res.end(JSON.stringify({ name: 'Mergen', short_name: 'Mergen', start_url: '/m', id: '/m', scope: '/', display: 'standalone', orientation: 'portrait', lang: 'tr', background_color: '#05070b', theme_color: '#05070b',
          // 2026-11-01: simgeye uzun basinca kisayollar; Android Paylas menusunde Mergen (paylasilan yalniz kutuya yazilir, gonderilmez)
          shortcuts: [{ name: 'Sesli komut', short_name: 'Ses', url: '/m#ses', icons: [{ src: '/assets/mergen-icon-192.png', sizes: '192x192' }] }, { name: 'Onaylar', short_name: 'Onaylar', url: '/m#onaylar', icons: [{ src: '/assets/mergen-icon-192.png', sizes: '192x192' }] }],
          share_target: { action: '/m', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } }, icons: [{ src: '/assets/mergen-icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/assets/mergen-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] })); }
        if (url.pathname === '/api/onboarding') { const O = require('./onboarding');
          if (req.method === 'GET') return this.json(res, 200, O.get());
          if (req.method === 'POST') return this.json(res, 200, O.save(await this.body(req), this.services)); }
        if (req.method === 'GET' && url.pathname === '/setup') return this.file(res, path.join(HUD_DIR, 'setup.html'));
        if (req.method === 'GET' && url.pathname === '/api/setup') {
          const e = k => !!process.env[k]; const yt = this.services.youtube;
          return this.json(res, 200, { edition: Edition.publicInfo(), youtube: { client: yt.configured(), slots: yt.slots(), analytics: (() => { try { return require('./activation-tools').enabledPurposes().includes('analytics_readonly'); } catch (e) { return false; } })() },
            keys: { BINANCE_DEMO: e('BINANCE_DEMO_API_KEY') && e('BINANCE_DEMO_API_SECRET'), PEXELS: e('PEXELS_API_KEY'), COMPOSIO: e('COMPOSIO_API_KEY'), LLM: e('GEMINI_API_KEY') || e('OPENAI_API_KEY') || e('ANTHROPIC_API_KEY') || e('OPENROUTER_API_KEY'), PIXABAY: e('PIXABAY_API_KEY'), GEMINI: e('GEMINI_API_KEY'), TELEGRAM: e('TELEGRAM_BOT_TOKEN'), TIKTOK: e('TIKTOK_CLIENT_KEY'), META: e('META_APP_ID'), X: e('X_CLIENT_ID') },
            ...(Edition.tradeEnabled ? { trade: { mode: this.services.trader.cfg.mode, enabled: this.services.trader.cfg.enabled } } : {}), guard: require('./core/guard').state() });
        }
        if (req.method === 'POST' && url.pathname === '/api/setup/key' && req.headers['x-mergen-confirm'] !== CONFIRM_SECRET) return this.json(res, 428, { confirmRequired: CONFIRM_SECRET, message: 'Bir API anahtari/token sifreli kasaya kaydedilecek. Onayliyor musunuz?' });
        if (req.method === 'POST' && url.pathname === '/api/setup/key') {
          const ALLOW = ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'BINANCE_DEMO_API_KEY', 'BINANCE_DEMO_API_SECRET', 'PIXABAY_API_KEY', 'PEXELS_API_KEY', 'GEMINI_API_KEY', 'TELEGRAM_BOT_TOKEN', 'TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET', 'META_APP_ID', 'META_APP_SECRET', 'X_CLIENT_ID', 'X_CLIENT_SECRET', 'PUBLIC_LINK_BASE', 'GOOGLE_USER_EMAIL', 'COMPOSIO_API_KEY', 'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'LLM_CHAIN', 'GEMINI_MODEL', 'GUMROAD_ACCESS_TOKEN', 'META_PAGE_TOKEN', 'INSTAGRAM_USER_ID', 'META_VERIFY_TOKEN', 'META_APP_SECRET', 'GOOGLE_API_KEY', 'ANTHROPIC_MODEL', 'OPENAI_COMPAT_API_KEY', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'OLLAMA_MODEL', 'OLLAMA_BASE_URL', 'LOCAL_LLM_MODEL', 'LOCAL_LLM_URL', 'COMPOSIO_AUTH_CONFIG_TWITTER', 'COMPOSIO_AUTH_CONFIG_TIKTOK', 'VERTEX_API_KEY', 'VERTEX_MODEL', 'VERTEX_BASE_URL', 'VERTEX_PROJECT_ID', 'VERTEX_LOCATION', 'GOOGLE_PAID_API_KEY', 'VERTEX_MONTHLY_CREDIT_USD'];
          const b = await this.body(req); if (!ALLOW.includes(b.name) || !b.value || String(b.value).length > 400) return this.json(res, 400, { error: 'izin verilmeyen anahtar' });
          if (/_(BASE_)?URL$/.test(b.name) && !/^https?:\/\/[^\s]+$/i.test(String(b.value).trim())) return this.json(res, 400, { error: 'gecersiz adres' }); if (/^COMPOSIO_AUTH_CONFIG_/.test(b.name) && !require('./integrations').AUTH_CONFIG_RE.test(String(b.value).trim())) return this.json(res, 400, { error: 'auth config kimligi ac_ ile baslamali' });
          await require('./core/vault').save(b.name, String(b.value).trim()); audit('user', 'setup:key', b.name);
          this.eventBus.emit('vault:saved', { name: b.name }); this.eventBus.emit('system:log', { message: '[KURULUM] ' + b.name + ' kasaya kaydedildi.' });
          return this.json(res, 200, { ok: true });
        }
        if (req.method === 'GET' && url.pathname === '/api/setup/youtube') {
          try { const u = this.services.youtube.authUrl(url.searchParams.get('slot')); res.writeHead(302, { Location: u }); return res.end(); } catch (e) { return this.json(res, 400, { error: e.message }); }
        }
        if (req.method === 'POST' && url.pathname === '/api/setup/trade') {
          const b = await this.body(req); const t = this.services.trader;
          if (b.mode) t.setMode(b.mode); if (typeof b.enabled === 'boolean') t.configure({ enabled: b.enabled });
          return this.json(res, 200, { mode: t.cfg.mode, enabled: t.cfg.enabled });
        }
        if (url.pathname === '/api/products' && req.method === 'GET') return this.json(res, 200, this.services.products.list());
        { const pm = url.pathname.match(/^\/api\/product\/(\d+)\/(pdf|cover)$/);
          if (pm && req.method === 'GET') { const f = this.services.products.file(+pm[1], pm[2]); if (!f) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': pm[2] === 'pdf' ? 'application/pdf' : 'image/png' }); return require('fs').createReadStream(f).pipe(res); } }
        if (url.pathname === '/api/products' && req.method === 'POST') { const b = await this.body(req); const P = this.services.products;
          if (b.ideas) return this.json(res, 200, await P.ideas({ niche: b.ideas }));
          if (b.build) { P.build(+b.build).catch(() => {}); return this.json(res, 200, { started: +b.build }); }
          return this.json(res, 400, { error: 'ideas veya build' }); }
        if (url.pathname.startsWith('/api/v1/')) { const C = this.services.crew; const key = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
          if (url.pathname === '/api/v1/status' && req.method === 'GET') { if (!C.checkKey(key, 'status')) return this.json(res, 401, { error: 'invalid key' }); return this.json(res, 200, { ...this.status(), ops: this.services.ops.status() }); }
          if (url.pathname === '/api/v1/command' && req.method === 'POST') { if (!C.checkKey(key, 'command')) return this.json(res, 401, { error: 'invalid key' }); const b = await this.body(req); const r = await this.agent.handle(String(b.text || '').slice(0, 2000), { channel: 'api' }); return this.json(res, 200, { reply: r.reply, pending: r.pending.map(p => p.id) }); }
          return this.json(res, 404, { error: 'not found' }); }
        if (req.method === 'GET' && url.pathname === '/longform') return this.file(res, path.join(HUD_DIR, 'longform.html'));
        if (url.pathname === '/api/longform') { const L = this.services.longform;
          if (req.method === 'GET') { const rep = db.prepare('SELECT niche, report, ts FROM longform_reports WHERE niche=? ORDER BY id DESC LIMIT 1').get(L.cfg.niche); const ch = db.prepare("SELECT report FROM longform_reports WHERE niche='_choice' ORDER BY id DESC LIMIT 1").get();
            return this.json(res, 200, { cfg: L.cfg, schedule: L.schedule(), niches: L.niches(), ideas: L.ideas(L.cfg.niche), videos: L.list(), report: rep ? { ...JSON.parse(rep.report), ts: rep.ts } : null, ranking: ch ? JSON.parse(ch.report) : null, styles: (() => { try { const SL = require('./video/style-library'); return SL.list({ type: 'code_anim', aspect: '16:9' }).map(s => ({ id: s.id, name: SL.get(s.id).name })); } catch (e) { return []; } })() }); }
          if (req.method === 'POST') { const b = await this.body(req); try {
            if (b.cfg) return this.json(res, 200, L.setCfg({ ...b.cfg, ...('auto' in b.cfg ? { autoConsent: b.cfg.auto === true } : {}) }));
            if (b.approve) { const PF = require('./core/content-preflight'); const pf = PF.forVideo({ candidateId: 'longform:' + Number(b.approve), origin: 'manual', background: false, interactiveUserIntent: true }); if (pf.decision !== 'allowed') return this.json(res, 409, PF.deferredReply(pf)); return this.json(res, 200, L.approveRender(b.approve, { preflight: pf })); }
            if (b.choose) { L.chooseNiche().then(r => L.analyze(r.chosen)).catch(e => L.log(e.message)); return this.json(res, 202, { started: 'choose' }); }
            if (b.analyze) { L.analyze(b.niche || L.cfg.niche).catch(e => L.log(e.message)); return this.json(res, 202, { started: 'analyze' }); }
            if (b.create) {
              const PF = require('./core/content-preflight');
              if (b.format === 'vertical' || b.format === 'shorts' || b.aspect === '9:16') {
                const pf = PF.forVideo({ candidateId: 'studio:' + PF.sourceHash(String(b.title || '') + '|' + (b.script || '')), origin: 'manual', background: false, interactiveUserIntent: true, channels: ['custom'] });
                if (pf.decision !== 'allowed') return this.json(res, 409, PF.deferredReply(pf));
                const S = this.services.studio;
                const r = await S.create({ channel: 'custom', topic: b.title, script: b.script, images: b.images, audio: b.audio, infill: b.infill || 'flux' }, { preflight: pf });
                return this.json(res, 200, r);
              }
              const pf = PF.forVideo({ candidateId: 'longform:' + PF.sourceHash(String(b.ideaId || '') + '|' + (b.title || '') + '|' + (b.script || '')), origin: 'manual', background: false, interactiveUserIntent: true });
              if (pf.decision !== 'allowed') return this.json(res, 409, PF.deferredReply(pf));
              // angle / facts / lang: longform_create araciyla ayni (2026-11-04); facts "dev_history" ise gelisim gecmisi eklenir
              const facts = /^\s*dev_history\b/i.test(String(b.facts || '')) ? require('./devops/dev-history').build({ part: 'all' }).text : (b.facts ? String(b.facts).slice(0, 20000) : undefined);
              L.create({ ideaId: b.ideaId, title: b.title, angle: b.angle ? String(b.angle).slice(0, 600) : undefined, minutes: b.minutes || 9, visuals: b.visuals || 'auto', style: typeof b.style === 'string' ? b.style.slice(0, 60) : undefined, script: b.script, images: b.images, audio: b.audio, infill: b.infill || 'flux', facts, lang: b.lang === 'tr' ? 'tr' : (b.lang === 'en' ? 'en' : undefined) }, { preflight: pf }).catch(e => L.log('olusturma: ' + e.message));
              return this.json(res, 202, { started: 'create' });
            }
          } catch (e) { return this.json(res, 400, { error: e.message }); } } }
        if ((url.pathname === '/api/workspace/auth' || url.pathname === '/api/composio') && req.method === 'POST' && req.headers['x-mergen-confirm'] !== CONFIRM_OAUTH) return this.json(res, 428, { confirmRequired: CONFIRM_OAUTH, message: 'Bir hesap baglantisi (OAuth) veya Composio oturumu baslatilacak. Onayliyor musunuz?' });
        if (url.pathname === '/api/composio') { const C = this.services.composio;
          if (req.method === 'GET') return this.json(res, 200, await C.status());
          if (req.method === 'POST') { const b = await this.body(req); try { if (b.start) return this.json(res, 200, { ok: await C.start(), error: C.err }); return this.json(res, 200, await C.link(b.toolkit)); } catch (e) { return this.json(res, 400, { error: e.message }); } } }
        if (url.pathname === '/api/connectors' && req.method === 'POST' && req.headers['x-mergen-confirm'] !== CONFIRM_SECRET) return this.json(res, 428, { confirmRequired: CONFIRM_SECRET, message: 'Baglayici yapilandirmasi degisecek (token kasaya kaydedilebilir). Onayliyor musunuz?' });
        if (url.pathname === '/api/connectors') { const C = this.services.connectors;
          if (req.method === 'GET') return this.json(res, 200, { list: C.list(), presets: C.presets() });
          if (req.method === 'POST') { const b = await this.body(req); try { if (b.remove) return this.json(res, 200, { ok: C.remove(b.remove) }); if (b.reconnect) return this.json(res, 200, await C.connect(b.reconnect)); return this.json(res, 200, await C.add(b)); } catch (e) { return this.json(res, 400, { error: e.message }); } } }
        if (url.pathname === '/api/workspace' && req.method === 'GET') return this.json(res, 200, this.services.workspace.status());
        if (url.pathname === '/api/workspace/auth' && req.method === 'POST') { try { const b = await this.body(req).catch(() => ({})); return this.json(res, 200, await this.services.workspace.auth(b)); } catch (e) { return this.json(res, 400, { error: e.message }); } }
        if (url.pathname === '/api/value') { const V = require('./value'); if (req.method === 'POST') { V.setCfg(await this.body(req)); } return this.json(res, 200, V.all()); }
        if (url.pathname === '/api/crm' && req.method === 'GET') return this.json(res, 200, this.services.crew.crmList({}));
        if (url.pathname === '/api/keys') { if (req.method === 'GET') return this.json(res, 200, this.services.crew.keys()); if (req.method === 'POST') { const b = await this.body(req); if (b.revoke) return this.json(res, 200, { ok: this.services.crew.revokeKey(b.revoke) }); return this.json(res, 200, this.services.crew.createKey(b.name || 'device', b.scopes || 'command,status')); } }
        if (req.method === 'GET' && url.pathname === '/performance') return this.file(res, path.join(HUD_DIR, 'performance.html'));
        if (url.pathname === '/api/perf' && req.method === 'GET') {
          if (url.searchParams.get('refresh')) await this.services.perf.snapshot().catch(() => {});
          const series = this.services.perf.series(+url.searchParams.get('days') || 30);
          if (!Edition.tradeEnabled) for (const key of Object.keys(series)) if (/^trade_/i.test(key)) delete series[key];
          return this.json(res, 200, { series, insights: this.services.perf.insights(), subscribers: this.services.perf.subscribers().total, ops: this.services.ops.status(), trust: this.services.ops.trust(), engage: this.services.engage.stats().today, aff: this.services.affiliate.stats(), edition: Edition.publicInfo() });
        }
        if (url.pathname === '/api/subscribers.csv' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename=subscribers.csv' }); return res.end(this.services.perf.csv()); }
        if (url.pathname === '/api/ops') { const O = this.services.ops;
          if (req.method === 'GET') return this.json(res, 200, { ...O.status(), backups: O.backups(), proofs: O.proofs({ limit: 30 }) });
          if (req.method === 'POST') { const b = await this.body(req); if (b.mode) O.setMode(b.mode, b.minutes || 0); if ('shadow' in b) O.setShadow(!!b.shadow); if (b.backup) await O.backup('manual'); if (b.leadMagnet != null) require('./core/db').db.prepare('INSERT OR REPLACE INTO ops_state(k,v) VALUES (?,?)').run('leadMagnet', JSON.stringify(+b.leadMagnet)); return this.json(res, 200, O.status()); } }
        if (url.pathname === '/api/engage') { const E = this.services.engage;
          if (req.method === 'GET') return this.json(res, 200, E.stats());
          if (req.method === 'POST') { const b = await this.body(req); if (b.cfg) return this.json(res, 200, E.setCfg({ ...b.cfg, autoReplyConsent: b.cfg.autoReply === true })); if (b.trigger) return this.json(res, 200, E.addTrigger(b.trigger)); if (b.removeTrigger) return this.json(res, 200, { ok: E.removeTrigger(b.removeTrigger) }); if (b.sweep) return this.json(res, 200, { processed: await E.sweep() }); } }
        if (url.pathname === '/api/affiliate') {
          const A = this.services.affiliate;
          if (req.method === 'GET') return this.json(res, 200, { stats: A.stats(), links: A.list() });
          if (req.method === 'POST') { const b = await this.body(req); if (b.remove) return this.json(res, 200, { ok: A.remove(b.remove) }); if (b.revenue) return this.json(res, 200, { ok: A.addRevenue(b.revenue) }); return this.json(res, 200, A.add(b)); }
        }
        if (url.pathname === '/api/guard') {
          const guard = require('./core/guard');
          if (req.method === 'GET') return this.json(res, 200, { ...guard.state(), quarantineList: guard.quarantineList() });
          if (req.method === 'POST') { const b = await this.body(req);
            if ('killSwitch' in b) guard.setKill(!!b.killSwitch, 'user');
            if ('localOnly' in b) guard.setLocal(!!b.localOnly, 'user');
            if (b.addRule) guard.addRule(b.addRule);
            if (b.removeRule) guard.removeRule(b.removeRule);
            if (b.restore) guard.restore(b.restore);
            return this.json(res, 200, guard.state()); }
        }
        if (req.method === 'GET' && url.pathname === '/api/status') {
          const status = this.status() || {};
          const { trade, ...publicStatus } = status;
          return this.json(res, 200, Edition.tradeEnabled ? status : publicStatus);
        }
        if (req.method === 'GET' && url.pathname === '/api/approvals') {
          const SA = require('./core/standing-approvals');
          let makeDiffPreview = null, plainCard = null;
          try { ({ makeDiffPreview, plainCard } = require('./operator/approval-explainer')); } catch (_) { /* modul */ }
          const rows = db.prepare("SELECT * FROM approvals ORDER BY (status='pending') DESC, id DESC LIMIT 50").all()
            .filter(row => Edition.tradeEnabled || !Edition.isTradeTool(row.tool));
          return this.json(res, 200, rows.map(r => {
            let pArgs = {};
            try { pArgs = JSON.parse(r.args || '{}'); } catch (_) { /* json */ }
            const diff = makeDiffPreview ? makeDiffPreview(r.tool, pArgs, r.reason) : null;
            const plain = plainCard ? plainCard(r.tool, pArgs, r.reason) : null;
            return {
              ...(r.status === 'pending' ? { ...r, twoStep: SA.twoStep(r.tool) } : r),
              diff, plain
            };
          }));
        }
        // Bildirim dugmesinden onay/ret (sw.js; kullanici karari 2026-11-01). Ret her zaman; onay yalniz quickApprovable ise — kural
        // bildirimdeki isarete degil kayittaki araca gore SUNUCUDA yeniden denetlenir. Gerisi icin istemci uygulamayi karta acar.
        const mq = url.pathname.match(/^\/api\/approvals\/(\d+)\/quick$/);
        if (req.method === 'POST' && mq) {
          const id = Number(mq[1]); const b = (await this.body(req)) || {}; const row = db.prepare("SELECT tool, args, status FROM approvals WHERE id=?").get(id);
          if (!row || row.status !== 'pending') return this.json(res, 409, { ok: false, reasonCode: 'APPROVAL_NOT_PENDING' });
          if (b.action === 'reject') return this.json(res, 200, await this.agent.decide(id, false));
          let args = {}; try { args = JSON.parse(row.args || '{}'); } catch (e) { /* json */ }
          if (b.action !== 'approve' || !require('./core/standing-approvals').quickApprovable(row.tool, args)) return this.json(res, 403, { ok: false, reasonCode: 'OPEN_APP_TO_APPROVE' });
          if (req.hudRemote && require('./core/webauthn').enabled()) return this.json(res, 403, { ok: false, reasonCode: 'OPEN_APP_TO_APPROVE' });   // parmak izi acik: bildirimden onay yok
          if (!Edition.tradeEnabled && Edition.isTradeTool(row.tool)) return this.json(res, 404, { error: 'Trade bu Mergen sürümünde bulunmuyor.' });
          return this.json(res, 200, await this.agent.decide(id, true));
        }
        const m = url.pathname.match(/^\/api\/approvals\/(\d+)\/(approve|reject|revoke)$/);
        if (req.method === 'POST' && m) {
          const id = Number(m[1]);
          if (!Edition.tradeEnabled && Edition.isTradeTool((db.prepare('SELECT tool FROM approvals WHERE id=?').get(id) || {}).tool)) return this.json(res, 404, { error: 'Trade bu Mergen sürümünde bulunmuyor.' });
          if (m[2] === 'revoke') {
            return this.json(res, 200, await this.agent.revokeApproval(id));
          }
          if (m[2] === 'approve' && req.hudRemote) {   // telefondan onay: uzun komut bilgisayarda; parmak izi acıksa imza sart (2026-11-01)
            const g = this.remoteApproveGate(id, (await this.body(req)) || {}); if (g) return this.json(res, 403, g);
          }
          return this.json(res, 200, await this.agent.decide(id, m[2] === 'approve'));
        }
        if (url.pathname.startsWith('/api/webauthn/')) {
          const W = require('./core/webauthn'); const local = !req.hudRemote; const b = req.method === 'POST' ? ((await this.body(req)) || {}) : {};
          const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
          if (req.method === 'GET' && url.pathname === '/api/webauthn/status') return this.json(res, 200, { enabled: W.enabled(), devices: W.list(), local });
          if (req.method === 'POST' && url.pathname === '/api/webauthn/register/options') return this.json(res, 200, W.registerOptions({ rpId: b.rpId || host, local }));
          if (req.method === 'POST' && url.pathname === '/api/webauthn/register') { const r = W.register(b, { local }); if (r.ok) audit('hud', 'webauthn_register', 'cihaz eklendi', 1); return this.json(res, r.ok ? 200 : 400, r); }
          if (req.method === 'POST' && url.pathname === '/api/webauthn/assert/options') return this.json(res, 200, W.assertOptions({ rpId: b.rpId || host, approvalId: b.approvalId }));
          if (req.method === 'POST' && url.pathname === '/api/webauthn/remove') { const r = W.remove(b.id, { local }); if (r.ok) audit('hud', 'webauthn_remove', String(r.removed), 1); return this.json(res, r.ok ? 200 : 403, r); }
          return this.json(res, 404, { error: 'yok' });
        }
        if (req.method === 'GET' && url.pathname === '/api/schedules') return this.json(res, 200, db.prepare('SELECT * FROM schedules ORDER BY id').all());
        if (req.method === 'GET' && url.pathname === '/api/ledger') return this.json(res, 200, db.prepare('SELECT * FROM ledger ORDER BY id DESC LIMIT 200').all());
        if (req.method === 'GET' && url.pathname === '/api/messages') {
          const ch = url.searchParams.get('channel') || 'hud';
          const since = Number(url.searchParams.get('since') || 0);
          // tek konusma: HUD sohbeti Telegram'dan yazilanlari da gosterir (kanal alani etiket icin)
          const chs = require('./core/agent').conversation(ch), inq = chs.map(() => '?').join(',');
          if (since > 0) return this.json(res, 200, db.prepare(`SELECT id, role, content, ts, provider, channel FROM messages WHERE channel IN (${inq}) AND id > ? ORDER BY id ASC LIMIT 100`).all(...chs, since));
          return this.json(res, 200, db.prepare(`SELECT id, role, content, ts, provider, channel FROM messages WHERE channel IN (${inq}) ORDER BY id DESC LIMIT ?`).all(...chs, Math.min(200, Number(url.searchParams.get('limit') || 60))).reverse());
        }
        if (req.method === 'GET' && url.pathname === '/api/vault') return this.json(res, 200, require('./core/vault').list());
        if (req.method === 'GET' && url.pathname === '/api/audit') return this.json(res, 200, db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 200').all());
        res.writeHead(404); res.end();
      } catch (e) {
        this.eventBus.emit('system:error', { message: `[HUD] ${e.message}` });
        this.json(res, 500, { success: false, error: e.message });
      }
    });

    if (this.eventBus) STREAM_EVENTS.forEach(evt => this.eventBus.on(evt, data => {
      const msg = `data: ${JSON.stringify({ event: evt, data })}\n\n`;
      this.clients.forEach(c => c.write(msg));
    }));

    const host = this.host;
    if (this.hostWarning) this.log('system:error', '[HUD] ' + this.hostWarning);
    if (this.external) this.log('system:log', '[HUD] Dis arayuz modu: yerel olmayan istekler HUD_TOKEN ister.');
    if (safety.TEST_MODE) this.log('system:log', '[TEST-MODE] HUD salt-okunur modda.');
    // Dinleme hatasi (or. EADDRINUSE) islenmezse uncaughtException olur ve tum cekirdegi kapatir.
    // Ayni hata kodu bir kez loglanir; HUD acilamazsa cekirdek HUD olmadan calismaya devam eder.
    this.listening = false; this.lastErrCode = null;
    this.server.on('error', err => {
      const code = (err && err.code) || 'ERR';
      if (code === this.lastErrCode) return;
      this.lastErrCode = code;
      this.log('system:error', code === 'EADDRINUSE'
        ? `[HUD] Port ${this.port} kullanimda; HUD baslatilamadi. Cekirdek HUD olmadan calismaya devam ediyor.`
        : `[HUD] Sunucu hatasi (${code}): ${String(err && err.message || err).slice(0, 200)}`);
    });
    this.server.listen(this.port, host, () => { this.listening = true; this.lastErrCode = null; this.log('system:log', `[HUD] Mergen HUD aktif: http://${host}:${this.port}`); });
  }

  log(evt, message) {
    try { if (this.eventBus) return this.eventBus.emit(evt, { message }); } catch (e) { /* gunluk */ }
    (evt === 'system:error' ? console.error : console.log)(message);
  }
}
module.exports = HUDServer;
