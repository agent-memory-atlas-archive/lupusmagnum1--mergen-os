// Mergen OS - HUD oturum guvenligi (F1).
// Guven siniri:
//  - "Yerel" istek: soket loopback, Host loopback adi ve HICBIR proxy/Tailscale basligi yok -> oturum gerekmez (mevcut davranis).
//  - "Uzak" istek: Tailscale Serve veya baska bir proxy uzerinden gelen her istek (Tailscale-User-*, X-Forwarded-*, Forwarded, Via
//    basliklari veya loopback olmayan Host). Bu basliklari eklemek istegi yalnizca DAHA KATI yapar; sahte baslikla gevseme olmaz.
// Uzak erisim: yerel HUD'de uretilen tek kullanimlik eslestirme kodu -> sunucu tarafli oturum (bellekte; yeniden baslatmada sifirlanir).
// Cerezler: mergen_sid (HttpOnly, SameSite=Strict, Secure=HTTPS proxy) ve mergen_csrf (JS okur, X-CSRF-Token basligina koyar).
// Kapatma: MERGEN_HUD_SESSION=0 (eski davranis: uzak istekler de oturumsuz kabul edilir).
const crypto = require('crypto');

const IDLE_MS = 15 * 60e3;          // 15 dk bosta kalma
const ABSOLUTE_MS = 12 * 3600e3;    // en fazla 12 saat
const PAIR_MS = 5 * 60e3;           // eslestirme kodu omru
const LOGIN_WINDOW_MS = 10 * 60e3, LOGIN_MAX_PER_CLIENT = 5, LOGIN_MAX_GLOBAL = 20;
const REQ_WINDOW_MS = 60e3, REQ_MAX = 600; // oturum basina dakikada istek
const MAX_TRUSTED_DEVICES = 10;
const TRUSTED_COOKIE_MAX_AGE = 365 * 24 * 3600; // 1 yil
const LOOPBACK_NAMES = new Set(['127.0.0.1', 'localhost', '::1']);
const PROXY_HEADERS = ['tailscale-user-login', 'tailscale-user-name', 'tailscale-user-profile-pic', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'forwarded', 'via', 'x-real-ip'];
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karisan karakterler yok

function guessDeviceName(ua) {
  const s = String(ua || '');
  if (/iPhone/i.test(s)) return 'iPhone';
  if (/iPad/i.test(s)) return 'iPad';
  if (/Android/i.test(s)) return 'Android Telefon';
  if (/Macintosh/i.test(s)) return 'Mac';
  if (/Windows/i.test(s)) return 'Windows Cihaz';
  return 'Güvenilir Cihaz';
}

const sha = v => crypto.createHash('sha256').update(String(v)).digest();
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
const isLoopbackAddr = a => /^(127\.|::1$|::ffff:127\.)/.test(String(a || ''));
const hostName = h => String(h || '').toLowerCase().replace(/^\[([^\]]+)\](:\d+)?$/, '$1').replace(/:\d+$/, '');

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0) { try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch (e) {} } }
  return out;
}

class SessionGuard {
  constructor({ enabled = process.env.MERGEN_HUD_SESSION !== '0', now = () => Date.now() } = {}) {
    this.enabled = enabled; this.now = now;
    this.sessions = new Map(); // sha(sid).hex -> session
    this.pairing = new Map();  // sha(code).hex -> { exp }
    this.attempts = new Map(); // istemci anahtari -> [zaman]
    this.global = [];
  }

  // Uzak (proxy uzerinden) istek mi? Supheli durumlar uzak sayilir (fail-closed).
  isRemote(req) {
    if (!isLoopbackAddr(req.socket && req.socket.remoteAddress)) return true;
    if (!LOOPBACK_NAMES.has(hostName(req.headers.host))) return true;
    return PROXY_HEADERS.some(h => req.headers[h] !== undefined);
  }
  isHttps(req) { return String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https' || /proto=https/i.test(String(req.headers.forwarded || '')); }
  clientKey(req) {
    const who = req.headers['tailscale-user-login'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || '?';
    return sha(who).toString('hex').slice(0, 16);
  }

  // ---- eslestirme kodu (yalnizca yerel HUD'den istenir)
  createPairingCode() {
    this.prune();
    const bytes = crypto.randomBytes(8); let code = '';
    for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
    this.pairing.set(sha(code).toString('hex'), { exp: this.now() + PAIR_MS });
    return { code, expiresInSec: PAIR_MS / 1000 };
  }

  // ---- giris
  rateLimited(req) {
    const t = this.now(); const k = this.clientKey(req);
    const list = (this.attempts.get(k) || []).filter(x => t - x < LOGIN_WINDOW_MS); this.attempts.set(k, list);
    this.global = this.global.filter(x => t - x < LOGIN_WINDOW_MS);
    return list.length >= LOGIN_MAX_PER_CLIENT || this.global.length >= LOGIN_MAX_GLOBAL;
  }
  login(req, code, opts = {}) {
    if (this.rateLimited(req)) return { ok: false, status: 429, error: 'Cok fazla deneme. 10 dakika sonra tekrar deneyin.' };
    const t = this.now(); const k = this.clientKey(req);
    this.attempts.get(k).push(t); this.global.push(t);
    const norm = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const h = sha(norm); let match = null;
    for (const [hex, p] of this.pairing) { if (p.exp > t && sameHash(Buffer.from(hex, 'hex'), h)) match = hex; }
    if (!match) return { ok: false, status: 401, error: 'Kod gecersiz veya suresi dolmus. Bilgisayardaki HUD > Uzak Erisim sayfasindan yeni kod alin.' };
    this.pairing.delete(match); // tek kullanimlik
    const sid = crypto.randomBytes(32).toString('base64url'); const csrf = crypto.randomBytes(32).toString('base64url');
    const isTrust = !!(opts.trustDevice || opts.trust);
    const s = {
      key: sha(sid).toString('hex'),
      created: t,
      last: t,
      csrf,
      client: k,
      ua: String(req.headers['user-agent'] || '').slice(0, 80),
      reqs: [],
      isTrustedDevice: isTrust
    };
    this.sessions.set(s.key, s); this.attempts.delete(k);

    const maxAgeSec = isTrust ? TRUSTED_COOKIE_MAX_AGE : (ABSOLUTE_MS / 1000);
    const cookies = this.cookies(req, sid, csrf, maxAgeSec);

    // Guvenilir cihaz kaydi (en fazla 10 cihaz, kullanici silene kadar tekrar kod istemez)
    if (isTrust) {
      try {
        const { db } = require('./db');
        const rows = db.prepare('SELECT id FROM trusted_devices ORDER BY last_used ASC').all();
        if (rows.length >= MAX_TRUSTED_DEVICES) {
          // 10 tavanina ulasilmissa en eski kayit cikarilarak yer acilir
          db.prepare('DELETE FROM trusted_devices WHERE id = ?').run(rows[0].id);
        }
        const devId = crypto.randomBytes(8).toString('hex');
        s.deviceId = devId;
        const token = crypto.randomBytes(32).toString('base64url');
        const tokenH = sha(token).toString('hex');
        const devName = String(opts.deviceName || guessDeviceName(s.ua)).slice(0, 40);
        db.prepare('INSERT INTO trusted_devices (id, token_hash, name, ua, client, created_at, last_used) VALUES (?, ?, ?, ?, ?, datetime(\'now\',\'localtime\'), datetime(\'now\',\'localtime\'))')
          .run(devId, tokenH, devName, s.ua, k);
        const sec = this.isHttps(req) ? '; Secure' : '';
        cookies.push(`mergen_trusted=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${TRUSTED_COOKIE_MAX_AGE}${sec}`);
      } catch (e) {
        // DB hatasi login akisini bozmaz
      }
    }

    return { ok: true, session: s, cookies };
  }
  cookies(req, sid, csrf, maxAge) {
    const sec = this.isHttps(req) ? '; Secure' : '';
    return [`mergen_sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${sec}`, `mergen_csrf=${csrf}; SameSite=Strict; Path=/; Max-Age=${maxAge}${sec}`];
  }
  clearCookies(req) { return this.cookies(req, '', '', 0); }

  current(req) {
    const cookies = parseCookies(req);
    const sid = cookies.mergen_sid;
    const t = this.now();
    if (sid) {
      const s = this.sessions.get(sha(sid).toString('hex'));
      if (s) {
        // Oturumda isTrustedDevice henuz isaretli degilse ama istemcide gecerli mergen_trusted varsa otomatik bagla
        if (!s.isTrustedDevice && cookies.mergen_trusted) {
          try {
            const { db } = require('./db');
            const tokenH = sha(cookies.mergen_trusted).toString('hex');
            const dev = db.prepare('SELECT id FROM trusted_devices WHERE token_hash = ?').get(tokenH);
            if (dev) { s.isTrustedDevice = true; s.deviceId = dev.id; }
          } catch (e) {}
        }
        // Guvenilir cihazlar icin 15 dk bosta kalma zaman asimi DEVRE DISIDIR
        const isIdleExpired = !s.isTrustedDevice && (t - s.last > IDLE_MS);
        const maxLifetime = s.isTrustedDevice ? (TRUSTED_COOKIE_MAX_AGE * 1000) : ABSOLUTE_MS;
        const isLifetimeExpired = t - s.created > maxLifetime;

        if (isIdleExpired || isLifetimeExpired) {
          this.sessions.delete(s.key);
        } else {
          s.last = t;
          return s;
        }
      }
    }

    // mergen_sid gecersiz veya yoksa: guvenilir cihaz token'i var mi?
    const trustedToken = cookies.mergen_trusted;
    if (trustedToken) {
      try {
        const { db } = require('./db');
        const tokenH = sha(trustedToken).toString('hex');
        const dev = db.prepare('SELECT id, name, ua, client FROM trusted_devices WHERE token_hash = ?').get(tokenH);
        if (dev) {
          // Guvenilir cihaz tanindi! Kod sormadan otomatik oturum ac
          const newSid = crypto.randomBytes(32).toString('base64url');
          const csrf = crypto.randomBytes(32).toString('base64url');
          const s = {
            key: sha(newSid).toString('hex'),
            created: t,
            last: t,
            csrf,
            client: dev.client || this.clientKey(req),
            ua: String(req.headers['user-agent'] || dev.ua || '').slice(0, 80),
            reqs: [],
            isTrustedDevice: true,
            deviceId: dev.id,
            newCookies: this.cookies(req, newSid, csrf, TRUSTED_COOKIE_MAX_AGE)
          };
          this.sessions.set(s.key, s);
          db.prepare('UPDATE trusted_devices SET last_used = datetime(\'now\',\'localtime\') WHERE id = ?').run(dev.id);
          return s;
        }
      } catch (e) {}
    }

    return null;
  }

  listTrustedDevices() {
    try {
      const { db } = require('./db');
      return db.prepare('SELECT id, name, ua, client, created_at, last_used FROM trusted_devices ORDER BY last_used DESC').all();
    } catch (e) {
      return [];
    }
  }

  revokeTrustedDevice(id) {
    try {
      const { db } = require('./db');
      const r = db.prepare('DELETE FROM trusted_devices WHERE id = ?').run(id);
      return r.changes > 0;
    } catch (e) {
      return false;
    }
  }
  csrfOk(req, s) {
    const given = String(req.headers['x-csrf-token'] || '');
    return !!given && sameHash(sha(given), sha(s.csrf));
  }
  requestBudgetOk(s) {
    const t = this.now(); s.reqs = s.reqs.filter(x => t - x < REQ_WINDOW_MS); s.reqs.push(t); return s.reqs.length <= REQ_MAX;
  }
  logout(s) { if (s) this.sessions.delete(s.key); }
  revokeAll() { const n = this.sessions.size; this.sessions.clear(); this.pairing.clear(); return n; }
  prune() {
    const t = this.now();
    for (const [k, s] of this.sessions) {
      const isIdleExpired = !s.isTrustedDevice && (t - s.last > IDLE_MS);
      const maxLifetime = s.isTrustedDevice ? (TRUSTED_COOKIE_MAX_AGE * 1000) : ABSOLUTE_MS;
      if (isIdleExpired || t - s.created > maxLifetime) this.sessions.delete(k);
    }
    for (const [k, p] of this.pairing) if (p.exp <= t) this.pairing.delete(k);
  }
  list() {
    this.prune(); const t = this.now();
    return [...this.sessions.values()].map((s, i) => ({ n: i + 1, createdMinAgo: Math.round((t - s.created) / 60e3), idleMin: Math.round((t - s.last) / 60e3), client: s.client.slice(0, 6), ua: s.ua }));
  }
}

SessionGuard.IDLE_MS = IDLE_MS; SessionGuard.ABSOLUTE_MS = ABSOLUTE_MS; SessionGuard.PROXY_HEADERS = PROXY_HEADERS; SessionGuard.parseCookies = parseCookies;
module.exports = SessionGuard;
