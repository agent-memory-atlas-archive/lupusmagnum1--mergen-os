// Mergen OS - Affiliate ve link sistemi.
// Ayri, kucuk bir PUBLIC sunucu (port 3100): sadece /go/<slug> (izlenen yonlendirme) ve /links (link sayfasi).
// HUD ve API'lerin hicbiri bu sunucudan erisilemez. Disariya Tailscale Funnel ile acilir (kullanici onayiyla).
const http = require('http');
const { db, audit } = require('./core/db');

db.exec(`CREATE TABLE IF NOT EXISTS aff_links (id INTEGER PRIMARY KEY, slug TEXT UNIQUE, name TEXT, url TEXT, program TEXT, channels TEXT DEFAULT 'all', blurb TEXT, active INTEGER DEFAULT 1, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS aff_clicks (id INTEGER PRIMARY KEY, slug TEXT, content_id INTEGER, src TEXT, country TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS aff_revenue (id INTEGER PRIMARY KEY, program TEXT, amount REAL, currency TEXT DEFAULT 'USD', note TEXT, ts TEXT DEFAULT (datetime('now','localtime')));`);

const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'link';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CH = { ai: 'Mergen AI', crypto: 'Mergen Markets', mergen: 'Mergen OS', explains: 'Mergen Explains' };

class Affiliate {
  constructor({ eventBus, port = Number(process.env.AFFILIATE_PORT) || 3100, services }) { this.eventBus = eventBus; this.port = port; this.services = services; }
  base() { return (process.env.PUBLIC_LINK_BASE || '').replace(/\/$/, ''); }
  log(m) { this.eventBus.emit('system:log', { message: '[AFFILIATE] ' + m }); }

  add({ name, url, program = '', channels = 'all', blurb = '', slug }) {
    if (!/^https:\/\//i.test(url || '')) throw new Error('Link https:// ile baslamali');
    const u = new URL(url); if (/^(localhost|127\.|10\.|192\.168\.)/.test(u.hostname)) throw new Error('Yerel adres olmaz');
    let s = slugify(slug || name); if (db.prepare('SELECT 1 FROM aff_links WHERE slug=?').get(s)) s = s + '-' + Date.now().toString(36).slice(-3);
    const ch = String(channels || 'all').split(/[,\s]+/).filter(x => x === 'all' || CH[x]).join(',') || 'all';
    db.prepare('INSERT INTO aff_links(slug,name,url,program,channels,blurb) VALUES (?,?,?,?,?,?)').run(s, String(name).slice(0, 60), url, String(program).slice(0, 40), ch, String(blurb).slice(0, 140));
    audit('user', 'aff:add', s + ' ' + u.hostname); this.log(`Link eklendi: ${name} → /go/${s}`);
    return { slug: s, tracked: this.base() ? `${this.base()}/go/${s}` : `/go/${s} (public adres henuz acik degil)` };
  }
  remove(slug) { db.prepare('UPDATE aff_links SET active=0 WHERE slug=?').run(slug); return 'Pasif: ' + slug; }
  list() { return db.prepare(`SELECT l.slug,l.name,l.program,l.channels,l.url,l.blurb,(SELECT COUNT(*) FROM aff_clicks c WHERE c.slug=l.slug) clicks,
    (SELECT COUNT(*) FROM aff_clicks c WHERE c.slug=l.slug AND c.ts>datetime('now','localtime','-7 days')) clicks7 FROM aff_links l WHERE active=1 ORDER BY clicks7 DESC, id`).all(); }
  forChannel(ch, max = 3) { return this.list().filter(l => l.channels === 'all' || l.channels.split(',').includes(ch)).slice(0, max); }
  addRevenue({ program, amount, currency = 'USD', note = '' }) { db.prepare('INSERT INTO aff_revenue(program,amount,currency,note) VALUES (?,?,?,?)').run(program, Number(amount) || 0, currency, note); return 'Kaydedildi'; }
  stats() {
    const q = w => db.prepare(`SELECT COUNT(*) n FROM aff_clicks WHERE ts>datetime('now','localtime',?)`).get(w).n;
    const top = db.prepare(`SELECT slug, COUNT(*) n FROM aff_clicks WHERE ts>datetime('now','localtime','-30 days') GROUP BY slug ORDER BY n DESC LIMIT 5`).all();
    const byContent = db.prepare(`SELECT content_id, COUNT(*) n FROM aff_clicks WHERE content_id IS NOT NULL AND ts>datetime('now','localtime','-30 days') GROUP BY content_id ORDER BY n DESC LIMIT 5`).all();
    const rev = db.prepare(`SELECT currency, SUM(amount) total FROM aff_revenue WHERE ts>datetime('now','localtime','-30 days') GROUP BY currency`).all();
    const daily = db.prepare(`SELECT date(ts) d, COUNT(*) n FROM aff_clicks WHERE ts>datetime('now','localtime','-14 days') GROUP BY d ORDER BY d`).all();
    return { links: db.prepare('SELECT COUNT(*) n FROM aff_links WHERE active=1').get().n, today: q('start of day'), d7: q('-7 days'), d30: q('-30 days'), top, byContent, revenue30: rev, daily, public: !!this.base(), base: this.base() };
  }

  // Video aciklamasina eklenecek blok (link yoksa bos)
  descriptionBlock(ch, contentId) {
    const ls = this.forChannel(ch); const b = this.base(); if (!ls.length || !b) return '';
    const lines = ls.map(l => `▸ ${l.name}${l.blurb ? ' — ' + l.blurb : ''}: ${b}/go/${l.slug}?c=${contentId || ''}`);
    return `\n\n🔗 Tools I use:\n${lines.join('\n')}\nAll links: ${b}/links\n(Some links are affiliate links. I may earn a commission at no extra cost to you.)`;
  }

  // ---- public sunucu
  start() {
    this.server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://x'); res.setHeader('X-Robots-Tag', 'noindex'); res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
        if (u.pathname === '/hooks/meta') {
          if (req.method === 'GET') { const ok = u.searchParams.get('hub.mode') === 'subscribe' && process.env.META_VERIFY_TOKEN && u.searchParams.get('hub.verify_token') === process.env.META_VERIFY_TOKEN;
            res.writeHead(ok ? 200 : 403); return res.end(ok ? String(u.searchParams.get('hub.challenge') || '') : 'forbidden'); }
          if (req.method === 'POST') { let raw = ''; req.on('data', c => { raw += c; if (raw.length > 2e5) req.destroy(); });
            req.on('end', () => { const E = this.services && this.services.engage; if (!E || !E.verifyMeta(req, raw)) { res.writeHead(401); return res.end(); }
              res.writeHead(200); res.end('ok'); try { E.metaEvent(JSON.parse(raw)); } catch (e) {} }); return; }
        }
        const m = u.pathname.match(/^\/go\/([a-z0-9-]{1,40})$/);
        if (req.method === 'GET' && m) {
          const l = db.prepare('SELECT * FROM aff_links WHERE slug=? AND active=1').get(m[1]);
          if (!l) { res.writeHead(404); return res.end('Not found'); }
          const cid = parseInt(u.searchParams.get('c'), 10);
          const bot = /bot|crawl|spider|preview|facebookexternalhit|slurp/i.test(req.headers['user-agent'] || '');
          if (!bot) { db.prepare('INSERT INTO aff_clicks(slug,content_id,src,country) VALUES (?,?,?,?)').run(l.slug, Number.isFinite(cid) ? cid : null, String(u.searchParams.get('s') || '').slice(0, 20), String(req.headers['cf-ipcountry'] || '')); this.eventBus.emit('affiliate:click', { slug: l.slug, name: l.name }); this.log(`Tiklama: ${l.name}`); }
          res.writeHead(302, { Location: l.url, 'Cache-Control': 'no-store' }); return res.end();
        }
        if (u.pathname === '/subscribe' && req.method === 'POST') { let raw = ''; req.on('data', c => { raw += c; if (raw.length > 4000) req.destroy(); });
          req.on('end', () => { let d = {}; try { d = raw.trim().startsWith('{') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw)); } catch (e) {}
            if (d.website) { res.writeHead(200); return res.end('ok'); } // bal kupu
            try { const r = this.services.perf.subscribe({ email: d.email, name: d.name, source: d.source || 'links' }); const lm = this.leadMagnet();
              res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(this.thanks(lm ? `/free/${r.token}` : '')); }
            catch (e) { res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(this.thanks('', 'Please enter a valid email.')); } }); return; }
        { const fm = u.pathname.match(/^\/free\/([a-f0-9]{24})$/); if (fm && req.method === 'GET') { const sub = db.prepare("SELECT 1 FROM subscribers WHERE token=? AND status='active'").get(fm[1]); const lm = this.leadMagnet(); const f = lm && this.services.products.file(lm, 'pdf');
          if (!sub || !f) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="mergen-free-guide.pdf"' }); return require('fs').createReadStream(f).pipe(res); } }
        { const um = u.pathname.match(/^\/unsubscribe\/([a-f0-9]{24})$/); if (um) { this.services.perf.unsubscribe(um[1]); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(this.thanks('', 'You are unsubscribed.')); } }
        if (req.method === 'GET' && (u.pathname === '/links' || u.pathname === '/')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(this.page(u.searchParams.get('ch'))); }
        if (req.method === 'GET' && u.pathname === '/logo.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(require('fs').readFileSync(require('path').join(__dirname, '..', 'apps', 'hud', 'assets', 'mergen-signature.svg'))); }
        res.writeHead(404); res.end('Not found');
      } catch (e) { res.writeHead(500); res.end('error'); }
    });
    this.server.on('error', e => this.log(`Link sunucusu acilamadi (${this.port}): ${e.code || e.message}`));
    this.server.listen(this.port, '127.0.0.1', () => this.log(`Link sunucusu: http://127.0.0.1:${this.port}/links`));
  }
  leadMagnet() { try { const r = db.prepare("SELECT v FROM ops_state WHERE k='leadMagnet'").get(); const id = r ? JSON.parse(r.v) : null; if (id) return id; const p = db.prepare("SELECT id FROM products WHERE status IN ('ready','listed') ORDER BY price ASC, id DESC LIMIT 1").get(); return p && p.id; } catch (e) { return null; } }
  thanks(link, err) { return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mergen</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#07080c;color:#e8ecf2;font:16px Inter,system-ui,sans-serif;text-align:center;padding:20px}a{color:#28d9ec}.b{display:inline-block;margin-top:16px;padding:12px 20px;border-radius:99px;background:#28d9ec;color:#07080c;text-decoration:none;font-weight:600}</style></head><body><div><h1 style="letter-spacing:.2em;font-size:18px">MERGEN</h1><p>${err ? esc(err) : "You're in. Thanks for joining."}</p>${link ? `<a class="b" href="${link}">Download your free guide</a>` : ''}<p><a href="/links">Back to links</a></p></div></body></html>`; }
  page(ch) {
    const ls = this.list().filter(l => !ch || l.channels === 'all' || l.channels.split(',').includes(ch));
    const cards = ls.map(l => `<a class="c" href="/go/${esc(l.slug)}?s=page"><b>${esc(l.name)}</b>${l.blurb ? `<span>${esc(l.blurb)}</span>` : ''}<i>→</i></a>`).join('') || '<p class="e">Links coming soon.</p>';
    const tabs = ['', 'ai', 'crypto', 'mergen', 'explains'].map(k => `<a class="t${(ch || '') === k ? ' on' : ''}" href="/links${k ? '?ch=' + k : ''}">${k ? CH[k] : 'All'}</a>`).join('');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mergen · Links</title><meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;background:radial-gradient(700px 400px at 50% -10%,rgba(255,48,86,.18),transparent),radial-gradient(600px 400px at 50% 110%,rgba(40,217,236,.12),transparent),#07080c;color:#e8ecf2;font:15px/1.5 Inter,system-ui,sans-serif;display:flex;justify-content:center}
.w{width:min(520px,100%);padding:44px 18px}img{width:74px;height:74px;display:block;margin:0 auto 12px;filter:drop-shadow(0 0 16px rgba(40,217,236,.6))}h1{text-align:center;font-size:18px;letter-spacing:.3em;margin:0}p.s{text-align:center;color:#8a93a3;margin:6px 0 20px;font-size:13px}
.tb{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:18px}.t{padding:6px 12px;border-radius:99px;border:1px solid rgba(255,255,255,.1);color:#8a93a3;text-decoration:none;font-size:12px}.t.on{border-color:#28d9ec;color:#28d9ec}
.c{display:flex;flex-direction:column;position:relative;padding:15px 44px 15px 18px;margin-bottom:10px;border-radius:14px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);color:#e8ecf2;text-decoration:none;transition:.2s}
.c:hover{border-color:rgba(40,217,236,.5);transform:translateY(-1px);box-shadow:0 8px 30px rgba(40,217,236,.12)}.c span{color:#8a93a3;font-size:13px}.c i{position:absolute;right:18px;top:50%;transform:translateY(-50%);font-style:normal;color:#28d9ec}
.e{text-align:center;color:#8a93a3}.sub{margin-top:18px;padding:18px;border-radius:14px;border:1px solid rgba(40,217,236,.35);background:rgba(40,217,236,.06);display:grid;gap:6px}.sub span{color:#8a93a3;font-size:13px}.sub div{display:flex;gap:8px;margin-top:6px}.sub input{flex:1;min-width:0;padding:11px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#07080c;color:#e8ecf2}.sub button{padding:11px 16px;border-radius:10px;border:0;background:#28d9ec;color:#07080c;font-weight:700}.f{text-align:center;color:#5c6574;font-size:11px;margin-top:22px}</style></head>
<body><div class="w"><img src="/logo.svg" alt=""><h1>MERGEN</h1><p class="s">AI · Markets · Automation</p><div class="tb">${tabs}</div>${cards}<form class="sub" method="post" action="/subscribe"><b>Free AI toolkit PDF</b><span>Get it now, plus new tools and guides by email. Unsubscribe anytime.</span><div><input type="email" name="email" required placeholder="you@example.com" aria-label="Email"><input type="text" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true"><input type="hidden" name="source" value="links"><button>Send it</button></div></form><div class="f">Some links are affiliate links; I may earn a commission at no extra cost to you.</div></div></body></html>`;
  }
}
module.exports = Affiliate;
