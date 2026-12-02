// Mergen OS - Web Push bildirimleri (aracisiz: HUD telefona uygulama olarak kurulur, bildirimler dogrudan gelir).
const fs = require('fs');
const path = require('path');
const { db, DATA_DIR } = require('./db');
let webpush = null; try { webpush = require('web-push'); } catch (e) {}

db.exec('CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, sub TEXT, ua TEXT, ts TEXT DEFAULT (datetime(\'now\',\'localtime\')))');
const KEYFILE = path.join(DATA_DIR, 'vapid.json');

function keys() {
  if (!webpush) return null;
  if (!fs.existsSync(KEYFILE)) { if (process.env.MERGEN_TEST_MODE === '1') return null; fs.writeFileSync(KEYFILE, JSON.stringify(webpush.generateVAPIDKeys())); }
  const k = JSON.parse(fs.readFileSync(KEYFILE, 'utf-8'));
  webpush.setVapidDetails('mailto:mergen@localhost', k.publicKey, k.privateKey);
  return k;
}
const k = keys();

// Bildirim yedegi (Mercury 4, 2026-11-05): opts.fallback ile istenmisse ve hicbir telefona gitmediyse yedek kanal (Telegram) denenir.
// Onay kartlari ve genel bildirim zaten Telegram'a da gittigi icin onlar istemez (cift mesaj olmasin).
async function fallback(title, body, opts) {
  const fn = module.exports._fallback;
  if (opts.fallback !== true || typeof fn !== 'function') return;
  try { await fn(title, String(body).slice(0, 400)); module.exports.lastFallback = new Date().toISOString(); } catch (e) {}
}

module.exports = {
  enabled: !!k,
  publicKey: () => (k ? k.publicKey : null),
  subscribe(sub, ua = '') { db.prepare('INSERT OR REPLACE INTO push_subs(endpoint,sub,ua) VALUES (?,?,?)').run(sub.endpoint, JSON.stringify(sub), String(ua).slice(0, 200)); },
  count: () => db.prepare('SELECT COUNT(*) n FROM push_subs').get().n,
  // Telefon (c/d), 2026-11-05: dugme kapatinca abonelik silinir; son gonderim hatasi gorunur (eskiden yutuluyordu, telefona dusmeyen bildirim fark edilmiyordu)
  unsubscribe(endpoint) { return db.prepare('DELETE FROM push_subs WHERE endpoint=?').run(String(endpoint || '')).changes; },
  has: endpoint => !!db.prepare('SELECT 1 FROM push_subs WHERE endpoint=?').get(String(endpoint || '')),
  lastError: null,
  lastFallback: null,
  _fallback: null,
  setFallback(fn) { module.exports._fallback = typeof fn === 'function' ? fn : null; },
  // opts.tag: ayni etiketli bildirim telefonda oncekinin yerini alir; opts.silent: ses/titresim yok (onay kapandi bildirimi); opts.fallback: gitmezse Telegram
  async send(title, body, url = '/', opts = {}) {
    if (require('./safety').blocked('push bildirimi')) return 0;
    if (!k) { await fallback(title, body, opts); return 0; }
    let n = 0;
    for (const row of db.prepare('SELECT * FROM push_subs').all()) {
      try { await webpush.sendNotification(JSON.parse(row.sub), JSON.stringify({ title, body: String(body).slice(0, 400), url, ...(opts.tag ? { tag: String(opts.tag).slice(0, 60) } : {}), ...(opts.silent ? { silent: true } : {}), ...(opts.close ? { close: true } : {}), ...(Number.isInteger(opts.approvalId) ? { approvalId: opts.approvalId, quick: opts.quick === true } : {}) }), { TTL: 3600 }); n++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) db.prepare('DELETE FROM push_subs WHERE endpoint=?').run(row.endpoint);
        module.exports.lastError = { at: new Date().toISOString(), status: e.statusCode || null, message: String(e.body || e.message || '').slice(0, 160), service: (/^https:\/\/([^/]+)/.exec(row.endpoint) || [])[1] || '' }; }
    }
    if (!n) await fallback(title, body, opts);
    return n;
  }
};
