// Mergen OS - Evrensel baglanti katmani: herhangi bir MCP sunucusunu (Composio, Activepieces, Klavis, kendi sunucun...) Mergen'e takar.
// Her baglanti: ad, URL, (istege bagli) yetki basligi. Araclari "cx_<ad>_<arac>" olarak eklenir ve "Relay" uzmanina verilir.
// Risk: MCP annotations -> readOnly=read, destructive=write, diger yazma=external (onay). Tum ciktilar guvenilmeyen veri sayilir.
const { db, audit } = require('./core/db');
const MCP = require('./core/mcp');
const { tools, byName } = require('./core/tools');

db.exec(`CREATE TABLE IF NOT EXISTS connectors (id INTEGER PRIMARY KEY, name TEXT UNIQUE, url TEXT, auth_env TEXT, kind TEXT, active INTEGER DEFAULT 1, tools INTEGER DEFAULT 0, status TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20);
// Arac adi: kesilmez (60). Eskiden 20 karakterde kesiliyordu; ayni oneki paylasan araclar birbirinin kaydini eziyordu.
const TN = require('./core/tool-names'); const toolSlug = TN.toolSlug;   // ad kurali tek kaynakta (borc haritasi 3)
const PRESETS = {
  composio: { label: 'Composio (1000+ apps: Slack, Notion, GitHub, Linear, HubSpot...)', hint: 'composio.dev > MCP > create server > copy the MCP URL. Auth header: x-api-key', header: 'x-api-key' },
  activepieces: { label: 'Activepieces self-hosted (280+ pieces, runs on your PC via Docker)', hint: 'Activepieces > Settings > MCP > enable > copy the server URL', header: 'Authorization' },
  klavis: { label: 'Klavis / Strata (100+ integrations)', hint: 'klavis.ai or self-hosted Strata > copy the MCP URL', header: 'Authorization' },
  custom: { label: 'Any MCP server (Streamable HTTP)', hint: 'Paste the MCP endpoint URL', header: 'Authorization' },
};

// K4b (2026-10-24): sunucu basina yazan araclar ayari. Varsayilan 'off' (yalniz salt-okunur araclar; eski davranis).
// 'approve_each' yalniz yerel HUD'dan acilir; Composio'ya uygulanmaz (onun kendi sinif tablosu var). ops_state'te; tablo degismez.
const WM_KEY = 'connectors.write_mode';
function writeModes() { try { db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(WM_KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } }
function writeMode(name) { return writeModes()[name] === 'approve_each' ? 'approve_each' : 'off'; }
function setWriteMode(name, mode) {
  if (!['off', 'approve_each'].includes(mode)) throw new Error('mode: off | approve_each');
  const c = db.prepare('SELECT name,kind FROM connectors WHERE name=?').get(String(name || '')); if (!c) throw new Error('baglanti yok'); if (c.kind === 'composio') throw new Error('Composio araclari kendi tablosuyla siniflanir');
  const m = writeModes(); if (mode === 'off') delete m[c.name]; else m[c.name] = mode;
  db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(WM_KEY, JSON.stringify(m)); audit('user', 'connector:write_mode', `${c.name} ${mode}`); return { name: c.name, writeMode: mode };
}
class Connectors {
  constructor({ eventBus }) { this.eventBus = eventBus; this.clients = {}; try { require('./mcp-stdio').useConnectors(this); } catch (e) {} }
  log(m) { this.eventBus.emit('system:log', { message: '[BAGLANTI] ' + m }); }
  list() { return db.prepare('SELECT id,name,url,kind,active,tools,status,ts FROM connectors ORDER BY id').all().map(c => ({ ...c, writeMode: c.kind === 'composio' ? null : writeMode(c.name), blocked: ((this.blockedTools || {})[c.name]) || [], url: c.url.replace(/([?&](api_key|token|key)=)[^&]+/i, '$1•••') })); }
  presets() { return PRESETS; }
  async add({ name, url, kind = 'custom', token }) {
    if (!/^https?:\/\//.test(url || '')) throw new Error('MCP URL http(s) ile baslamali');
    const n = slug(name || kind); if (!n) throw new Error('ad gerekli');
    let authEnv = null; if (token) { authEnv = 'CX_' + n.toUpperCase() + '_TOKEN'; await require('./core/vault').save(authEnv, String(token)); }
    db.prepare('INSERT INTO connectors(name,url,auth_env,kind) VALUES (?,?,?,?) ON CONFLICT(name) DO UPDATE SET url=excluded.url, auth_env=COALESCE(excluded.auth_env, auth_env), kind=excluded.kind, active=1').run(n, url, authEnv, kind);
    audit('user', 'connector:add', n + ' ' + new URL(url).hostname); return this.connect(n);
  }
  remove(name) { db.prepare('UPDATE connectors SET active=0 WHERE name=?').run(name); for (const k of Object.keys(byName)) if (k.startsWith(TN.connectorPrefix(name))) { delete byName[k]; const i = tools.findIndex(t => t.name === k); if (i >= 0) tools.splice(i, 1); } const cl = this.clients[name]; if (cl && cl.close) cl.close('removed'); delete this.clients[name];
    const k = db.prepare('SELECT kind FROM connectors WHERE name=?').get(name); if (k && k.kind === 'stdio') { try { require('./mcp-stdio').revoke(name); } catch (e) {} } return 'ok'; }
  async connect(name) {
    const c = db.prepare('SELECT * FROM connectors WHERE name=? AND active=1').get(name); if (!c) throw new Error('baglanti yok');
    const headers = {}; if (c.auth_env && process.env[c.auth_env]) { const h = (PRESETS[c.kind] || PRESETS.custom).header; headers[h] = h === 'Authorization' && !/^Bearer /i.test(process.env[c.auth_env]) ? 'Bearer ' + process.env[c.auth_env] : process.env[c.auth_env]; }
    if (this.dyn && this.dyn[name]) Object.assign(headers, this.dyn[name]);
    if (c.kind === 'composio' && !(this.dyn && this.dyn[name])) throw new Error('Composio oturumu bekleniyor');
    const I = require('./integrations');
    // K4a: yerel (stdio) sunucu yalniz onayli komut satiriyla baslar (services/mcp-stdio.js); eski surec once kapanir
    if (c.kind === 'stdio' && this.clients[name] && this.clients[name].close) this.clients[name].close('reconnect');
    const cl = c.kind === 'stdio' ? require('./mcp-stdio').client(name) : new MCP(c.url, { name, headers }); let list;
    try { list = await cl.tools(); } catch (e) { db.prepare('UPDATE connectors SET status=? WHERE name=?').run('error: ' + e.message.slice(0, 120), name); if (c.kind === 'composio') for (const s of I.composioServices()) I.synced(s, e.message); throw e; }
    const guard = require('./core/guard'); let n = 0, blocked = 0; const counts = {}; const blockedList = [];
    for (const t of list.slice(0, 300)) {
      const tn = TN.connectorName(name, t.name); const an = t.annotations || {};
      // Fail-closed: Composio araclari Baglantilar tablosuyla siniflanir; diger baglayicilarda yalnizca acikca salt-okunur araclar.
      let risk;
      if (c.kind === 'composio') { const cls = I.composioTool(t.name, an); if (!cls) { blocked++; blockedList.push({ tool: String(t.name).slice(0, 80), why: I.composioBlockReason(t.name, an) || 'BLOCKED' }); continue; } risk = cls.risk; counts[cls.service] = (counts[cls.service] || 0) + 1; }
      else if (an.readOnlyHint === true && an.destructiveHint !== true) risk = 'read';
      // K4b: kullanici bu sunucu icin "her cagrida sor" dediyse yikici olmayan yazan araclar 'external' (her cagri birebir onay; kalici izin ve plan onayi yok)
      else if (an.destructiveHint !== true && writeMode(name) === 'approve_each') risk = 'external';
      else { blocked++; blockedList.push({ tool: String(t.name).slice(0, 80), why: an.destructiveHint === true ? 'DESTRUCTIVE' : 'NOT_READ_ONLY' }); continue; }
      const def = { name: tn, risk, description: `[${name}]${risk === 'external' && c.kind !== 'composio' ? ' (asks for approval every call)' : ''} ${String(t.description || t.name).split('\n')[0].slice(0, 280)}`, parameters: t.inputSchema && t.inputSchema.type ? t.inputSchema : { type: 'object', properties: {} }, run: a => cl.call(t.name, a) };
      if (byName[tn]) Object.assign(byName[tn], def); else { tools.push(def); byName[tn] = def; }
      guard.markUntrusted && guard.markUntrusted(tn); n++;
    }
    this.clients[name] = cl; db.prepare("UPDATE connectors SET tools=?, status='ready' WHERE name=?").run(n, name);
    if (c.kind === 'composio') for (const s of I.composioServices()) { I.noteTools(s, counts[s] || 0); if (counts[s]) I.synced(s); }
    // Engellenen araclarin yalniz ADI ve nedeni (bellekte; Setup Center'da gosterilir). Hicbir engel kalkmaz.
    (this.blockedTools = this.blockedTools || {})[name] = blockedList.slice(0, 50);
    this.log(`${name} baglandi: ${n} arac${blocked ? `, ${blocked} arac politika geregi engellendi (${blockedList.slice(0, 5).map(b => b.tool).join(', ')})` : ''}.`); return { name, tools: n, blocked, blockedTools: blockedList.slice(0, 50) };
  }
  // Anahtari kasada tutulan dinamik baglanti (Composio gibi): basliklar bellekte kalir, veritabanina yazilmaz.
  async addDynamic(name, url, headers, kind = 'custom') {
    db.prepare('INSERT INTO connectors(name,url,kind) VALUES (?,?,?) ON CONFLICT(name) DO UPDATE SET url=excluded.url, kind=excluded.kind, active=1').run(name, url, kind);
    this.dyn = this.dyn || {}; this.dyn[name] = headers || {}; return this.connect(name);
  }
  async startAll() { for (const c of db.prepare('SELECT name FROM connectors WHERE active=1').all()) { try { await this.connect(c.name); } catch (e) { this.log(`${c.name} baglanamadi: ${e.message.slice(0, 100)}`); } } }
}
Connectors.PRESETS = PRESETS; Connectors.toolSlug = toolSlug; Connectors.writeMode = writeMode; Connectors.setWriteMode = setWriteMode;
module.exports = Connectors;
