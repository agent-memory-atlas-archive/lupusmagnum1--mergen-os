// Mergen OS - Composio (MIT SDK @composio/core, ISC paket lisansi). Sadece COMPOSIO_API_KEY ile 1000+ uygulama (Slack, Notion, GitHub...).
// Oturum -> barindirilan MCP adresi -> Connectors katmanina "composio" olarak takilir; Relay uzmani kullanir.
const { db } = require('./core/db');
db.exec(`CREATE TABLE IF NOT EXISTS profile (k TEXT PRIMARY KEY, v TEXT)`);
const kv = { get: k => { const r = db.prepare('SELECT v FROM profile WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; }, set: (k, v) => db.prepare('INSERT OR REPLACE INTO profile(k,v) VALUES (?,?)').run(k, JSON.stringify(v)) };
const POPULAR = ['slack', 'notion', 'github', 'gmail', 'instagram', 'linkedin', 'facebook', 'twitter', 'tiktok', 'reddit', 'pinterest', 'youtube', 'discord', 'googlecalendar', 'googlesheets', 'linear', 'trello', 'hubspot', 'airtable', 'shopify'];

class ComposioHub {
  constructor({ eventBus, connectors }) { this.eventBus = eventBus; this.connectors = connectors; this.session = null; this.err = null; }
  log(m) { this.eventBus.emit('system:log', { message: '[COMPOSIO] ' + m }); }
  // Durum gorunumu: populer liste + izinli butun toolkit'ler (yeni servis unutulursa "hesap bagli degil" gorunuyordu; borc haritasi 4)
  popular() { let own = []; try { own = require('./integrations').composioToolkitNames(); } catch (e) {} return [...new Set(own.concat(POPULAR))]; }
  async sdk() { const { Composio } = await import('@composio/core'); return new Composio({ apiKey: process.env.COMPOSIO_API_KEY, allowTracking: false }); }
  // Acilistan sonra oturum henuz kurulmadi ve hata yok: araclar yukleniyor (bootLater 8 sn + oturum). Hizli yollar bu sirada
  // "bagli degil" dememeli (2026-11-12 canli: yeniden baslatmadan sonraki ilk dakika yanlis olumsuz).
  warming() { return !!process.env.COMPOSIO_API_KEY && !this.toolsLoaded && !this.err && !this.degraded; }
  async start() {
    this.degraded = false; this.excluded = {};
    if (require('./core/safety').blocked('composio oturumu')) { this.err = 'test-mode'; return false; }
    if (!process.env.COMPOSIO_API_KEY) { this.err = 'needs-key'; return false; }
    // Kapsam: yalnizca Baglantilar sayfasinda acik olan Notion/GitHub/Slack ve her biri icin kucuk acik arac allowlist'i.
    // direct_tools/preload 'all' YOK (1000 arac siniri + gereksiz genis yuzey). Baglanti yonetimi ve sandbox kapali.
    let cfg; try { cfg = require('./integrations').composioSessionConfig(); } catch (e) { this.err = 'disabled'; this.log('kapsam yok: ' + e.message.slice(0, 160)); return false; }
    try { return await this.open(cfg); } catch (e) {
      // Servis bazli degrade (borc haritasi 7): Composio katalogda olmayan slug'i adiyla reddederse yalniz o servis cikarilir, bir kez yeniden denenir
      const I = require('./integrations'); const bad = I.composioServicesInError(e.message); let cfg2 = null;
      if (bad.length) { try { cfg2 = I.composioSessionConfig(null, bad); } catch (e2) { cfg2 = null; } }
      if (cfg2) {
        try { const r = await this.open(cfg2); for (const k of bad) this.excluded[k] = e.message.slice(0, 200); this.log('reddedilen servis oturumdan cikarildi: ' + bad.join(', ')); return r; }
        catch (e3) { e = e3; }
      }
      this.session = null; this.degraded = true; this.err = e.message.slice(0, 200); this.log('baslatilamadi (degraded): ' + this.err); return false;
    }
  }
  // Oturumu ac ve baglayiciya tak; hata -> throw (start() karar verir)
  async open(cfg) {
    const c = await this.sdk(); const sid = kv.get('composio_session');
    const scope = 'v2:' + require('crypto').createHash('sha256').update(JSON.stringify(cfg)).digest('hex').slice(0, 16); // eski direct_tools oturumu yeniden kullanilmaz
    let s = null; if (sid && kv.get('composio_scope') === scope) { try { s = await c.use(sid); } catch (e) { s = null; } }
    if (!s || !s.mcp) { s = await c.create('mergen-' + require('os').hostname().toLowerCase(), { mcp: true, ...cfg }); kv.set('composio_session', s.sessionId); kv.set('composio_scope', scope); }
    this.session = s; this.err = null; this.toolkits = cfg.toolkits.slice();
    await this.connectors.addDynamic(require('./core/tool-names').COMPOSIO, s.mcp.url, s.mcp.headers || { 'x-api-key': process.env.COMPOSIO_API_KEY }, 'composio');
    this.toolsLoaded = true;
    this.log(`hazir: ${cfg.toolkits.join(', ')} (${cfg.preload.tools.length} arac)`); return true;
  }
  async status() {
    const base = { key: !!process.env.COMPOSIO_API_KEY, ready: !!this.session, degraded: !!this.degraded, excluded: Object.keys(this.excluded || {}), error: this.err, popular: this.popular(), apps: [] };
    if (!this.session) return base;
    try { const t = await this.session.toolkits({ toolkits: this.popular() }); base.apps = t.items.map(i => ({ slug: i.slug, name: i.name, logo: i.logo, active: !!(i.connection && i.connection.isActive), noAuth: i.isNoAuth })); } catch (e) { base.appsError = e.message.slice(0, 160); }
    return base;
  }
  // Kullanici "Bagla"ya basti (HUD onay basligi ister). 2026-10-20: varsayilan kapali servis burada acilir ve oturum yeni kapsamla yenilenir;
  // kendi uygulamali servis (X, TikTok) auth config kimligi yoksa izin sayfasi acilmaz.
  async link(toolkit) {
    if (!this.session && !process.env.COMPOSIO_API_KEY) throw new Error('Composio anahtari girilmedi');
    const I = require('./integrations'); const tk = String(toolkit || '').toLowerCase().replace(/[^a-z0-9_]/g, ''); const allowed = I.composioToolkitNames();
    if (!allowed.includes(tk)) throw new Error('Yalnizca su uygulamalar baglanabilir: ' + allowed.join(', '));
    const svc = I.composioServiceOf(tk); const def = I.SERVICES[svc];
    if (def.ownApp && !I.authConfigOf(svc)) throw new Error(`${def.label}: Composio hazir izin uygulamasi sunmuyor; once Composio'da kendi uygulamanizla auth config olusturup kimligini (${I.authConfigName(svc)}) girin.`);
    if (I.enable(svc)) this.log(svc + ' acildi (kullanici Bagla dedi)');
    if (!this.session || !(this.toolkits || []).includes(tk)) { await this.start(); if (!this.session) throw new Error('Composio oturumu acilamadi: ' + (this.err || 'bilinmiyor')); }
    if (!(this.toolkits || []).includes(tk)) throw new Error(def.label + ' oturuma alinamadi: ' + ((this.excluded && this.excluded[svc]) || 'Composio reddetti'));
    const r = await this.session.authorize(tk); return { url: r.redirectUrl };
  }
}
module.exports = ComposioHub;
