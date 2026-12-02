// Mergen OS - Performans panosu + ogrenme dongusu + e-posta listesi.
const { db, audit } = require('./core/db');

db.exec(`CREATE TABLE IF NOT EXISTS perf_daily (day TEXT, metric TEXT, value REAL, PRIMARY KEY(day, metric));
CREATE TABLE IF NOT EXISTS video_perf (yt_id TEXT PRIMARY KEY, content_id INTEGER, channel TEXT, title TEXT, hook TEXT, views INTEGER, likes INTEGER, comments INTEGER, clicks INTEGER, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS video_publish (yt_id TEXT PRIMARY KEY, published_at TEXT);
CREATE TABLE IF NOT EXISTS subscribers (id INTEGER PRIMARY KEY, email TEXT UNIQUE, name TEXT, source TEXT, status TEXT DEFAULT 'active', token TEXT, ts TEXT DEFAULT (datetime('now','localtime')));`);

class Perf {
  constructor({ eventBus, services }) { this.eventBus = eventBus; this.services = services; }
  start() { setTimeout(() => this.snapshot().catch(() => {}), 3 * 60e3); this.timer = setInterval(() => this.snapshot().catch(() => {}), 3 * 3600e3); }
  set(day, metric, value) { if (value == null || Number.isNaN(+value)) return; db.prepare('INSERT OR REPLACE INTO perf_daily VALUES (?,?,?)').run(day, metric, +value); }

  async snapshot() {
    const day = new Date().toISOString().slice(0, 10); const S = this.services;
    // YouTube: kanal + video bazli
    if (S.youtube && S.youtube.connected()) {
      let subs = 0, views = 0;
      for (const s of S.youtube.slots().filter(x => x.connected)) {
        try { const c = await S.youtube.channel(s.slot); subs += c.subscribers; views += c.views; this.set(day, `yt_subs_${s.slot}`, c.subscribers); this.set(day, `yt_views_${s.slot}`, c.views); } catch (e) {}
        const rows = db.prepare("SELECT * FROM content WHERE channel=? AND platform_ids LIKE '%youtube%'").all(s.slot);
        const ids = rows.map(r => { try { return JSON.parse(r.platform_ids).youtube; } catch (e) { return null; } }).filter(Boolean);
        if (!ids.length) continue;
        try { for (const v of await S.youtube.stats(ids, s.slot)) { const r = rows.find(x => (x.platform_ids || '').includes(v.id)); let hook = ''; try { const sb = JSON.parse(r.storyboard || r.script || '{}'); hook = sb.hook || ((sb.scenes || [])[0] || {}).say || ''; } catch (e) { hook = String(r.script || '').split(/[.!?]/)[0]; }
          const clicks = db.prepare('SELECT COUNT(*) n FROM aff_clicks WHERE content_id=?').get(r ? r.id : -1).n;
          db.prepare('INSERT OR REPLACE INTO video_perf(yt_id,content_id,channel,title,hook,views,likes,comments,clicks) VALUES (?,?,?,?,?,?,?,?,?)').run(v.id, r && r.id, s.slot, v.title, String(hook).slice(0, 200), v.views, v.likes, v.comments, clicks);
          if (v.publishedAt) db.prepare('INSERT OR REPLACE INTO video_publish(yt_id,published_at) VALUES (?,?)').run(v.id, String(v.publishedAt).slice(0, 40)); } } catch (e) {}   // V7: yayin saati
        // V2: izleyici tutma egrisi (yalniz analytics_readonly amaci etkinse; degilse sessizce atlanir)
        try { const ret = rows.map(r => { let id = null; try { id = JSON.parse(r.platform_ids).youtube; } catch (e) {} return id ? { yt_id: id, content_id: r.id, video_url: r.video_url } : null; }).filter(Boolean);
          await require('./video/retention').collect({ youtube: S.youtube, slot: s.slot, rows: ret }); } catch (e) {}
      }
      this.set(day, 'yt_subs', subs); this.set(day, 'yt_views', views);
    }
    try { this.set(day, 'aff_clicks', db.prepare("SELECT COUNT(*) n FROM aff_clicks WHERE date(ts)=?").get(day).n); } catch (e) {}
    try { this.set(day, 'product_revenue', db.prepare("SELECT COALESCE(SUM(revenue),0) n FROM products").get().n); this.set(day, 'products_ready', db.prepare("SELECT COUNT(*) n FROM products WHERE status IN ('ready','listed')").get().n); } catch (e) {}
    try { const t = await S.trader.status(); if (t.equity != null) { this.set(day, 'trade_equity', t.equity); this.set(day, 'trade_pnl', t.pnl); } } catch (e) {}
    try { this.set(day, 'subscribers', db.prepare("SELECT COUNT(*) n FROM subscribers WHERE status='active'").get().n); } catch (e) {}
    try { this.set(day, 'engage_auto', db.prepare("SELECT COUNT(*) n FROM engage_log WHERE action='auto' AND date(ts)=?").get(day).n); } catch (e) {}
    try { this.set(day, 'videos_ready', db.prepare("SELECT COUNT(*) n FROM content WHERE status IN ('ready','published') AND date(ts)=?").get(day).n); } catch (e) {}
    try { const inc = db.prepare("SELECT COALESCE(SUM(amount),0) n FROM ledger WHERE date(ts)=? AND kind='income'").get(day).n; this.set(day, 'income', inc); } catch (e) {}
    return day;
  }

  series(days = 30) {
    const rows = db.prepare("SELECT day, metric, value FROM perf_daily WHERE day >= date('now', ?) ORDER BY day").all(`-${days} days`);
    const out = {}; for (const r of rows) (out[r.metric] = out[r.metric] || []).push({ day: r.day, v: r.value }); return out;
  }
  // Ogrenme dongusu: en iyi / en kotu videolar ve kanca kaliplari. Studio storyboard'a ipucu olarak verilir.
  insights() {
    const vids = db.prepare('SELECT * FROM video_perf ORDER BY views DESC').all();
    const byCh = {}; for (const v of vids) (byCh[v.channel] = byCh[v.channel] || []).push(v);
    const res = {};
    for (const [ch, L] of Object.entries(byCh)) {
      const avg = L.reduce((a, b) => a + b.views, 0) / L.length;
      res[ch] = { videos: L.length, avgViews: Math.round(avg), top: L.slice(0, 3).map(v => ({ title: v.title, views: v.views, hook: v.hook })), bottom: L.slice(-3).reverse().map(v => ({ title: v.title, views: v.views, hook: v.hook })),
        clickers: [...L].sort((a, b) => b.clicks - a.clicks).slice(0, 3).filter(v => v.clicks).map(v => ({ title: v.title, clicks: v.clicks })) };
    }
    return res;
  }
  promptHint(channel) {
    const i = this.insights()[channel]; if (!i || i.videos < 3) return '';
    return `\nPERFORMANCE LEARNINGS for this channel (real YouTube data, avg ${i.avgViews} views):\n- Best hooks: ${i.top.map(t => `"${t.hook || t.title}" (${t.views} views)`).join('; ')}\n- Weakest: ${i.bottom.map(t => `"${t.hook || t.title}" (${t.views})`).join('; ')}\nLean toward the patterns of the best hooks; avoid the weakest.`;
  }

  // ---- e-posta listesi
  subscribe({ email, name = '', source = 'links' }) {
    email = String(email || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) throw new Error('invalid email');
    const token = require('crypto').randomBytes(12).toString('hex');
    const ex = db.prepare('SELECT * FROM subscribers WHERE email=?').get(email);
    if (ex) { db.prepare("UPDATE subscribers SET status='active' WHERE email=?").run(email); return { ok: true, existing: true, token: ex.token }; }
    db.prepare('INSERT INTO subscribers(email,name,source,token) VALUES (?,?,?,?)').run(email, String(name).slice(0, 60), String(source).slice(0, 30), token);
    this.eventBus.emit('system:log', { message: `[LISTE] Yeni abone (${source})` }); return { ok: true, token };
  }
  unsubscribe(token) { const r = db.prepare("UPDATE subscribers SET status='unsubscribed' WHERE token=?").run(String(token)); return r.changes > 0; }
  subscribers() { const all = db.prepare('SELECT email,name,source,status,ts FROM subscribers ORDER BY id DESC').all(); return { total: all.filter(x => x.status === 'active').length, list: all.slice(0, 200) }; }
  csv() { return 'email,name,source,status,joined\n' + db.prepare('SELECT email,name,source,status,ts FROM subscribers ORDER BY id').all().map(r => [r.email, r.name, r.source, r.status, r.ts].map(x => `"${String(x || '').replace(/"/g, '""')}"`).join(',')).join('\n'); }
}
module.exports = Perf;
