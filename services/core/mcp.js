// Mergen OS - Minimal MCP istemcisi (Streamable HTTP). Herhangi bir MCP sunucusunun araclarini Mergen'e baglar.
// Sinirlar tek yerde (borc haritasi 8). Kural: URL icerebilecek metin KESILMEZ - kisa mesaj gosterim icindir, tam metin e.full'da
// (2026-10-18: 500'de kesilen Google izin baglantisi invalid_scope verdi).
const LIMITS = Object.freeze({ RPC_TIMEOUT_MS: 120000, HTTP_ERR_SHORT: 200, RESOURCE_TEXT: 2000, TOOL_ERR_SHORT: 500 });
class MCPClient {
  constructor(url, { name = 'mcp', headers = {} } = {}) { this.url = url; this.name = name; this.headers = headers; this.sid = null; this.id = 0; this.ready = false; }
  async rpc(method, params, notify = false) {
    const body = { jsonrpc: '2.0', method, ...(params ? { params } : {}), ...(notify ? {} : { id: ++this.id }) };
    const h = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...this.headers }; if (this.sid) h['Mcp-Session-Id'] = this.sid;
    const r = await fetch(this.url, { method: 'POST', headers: h, body: JSON.stringify(body), signal: AbortSignal.timeout(LIMITS.RPC_TIMEOUT_MS) });
    const sid = r.headers.get('mcp-session-id'); if (sid) this.sid = sid;
    if (notify) return null;
    const ct = r.headers.get('content-type') || ''; const txt = await r.text();
    if (!r.ok) throw new Error(`${this.name} HTTP ${r.status}: ${txt.slice(0, LIMITS.HTTP_ERR_SHORT)}`);
    let msg = null;
    if (ct.includes('text/event-stream')) { for (const line of txt.split('\n')) { if (line.startsWith('data:')) { try { const j = JSON.parse(line.slice(5).trim()); if (j.id === body.id) msg = j; } catch (e) {} } } }
    else msg = JSON.parse(txt);
    if (!msg) throw new Error(`${this.name}: bos yanit`); if (msg.error) throw new Error(`${this.name}: ${msg.error.message}`); return msg.result;
  }
  async connect() {
    if (this.ready) return; await this.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mergen-os', version: '3.0' } });
    await this.rpc('notifications/initialized', null, true); this.ready = true;
  }
  async tools() { await this.connect(); const out = []; let cursor; do { const r = await this.rpc('tools/list', cursor ? { cursor } : {}); out.push(...(r.tools || [])); cursor = r.nextCursor; } while (cursor); return out; }
  async call(name, args) {
    await this.connect(); let r;
    try { r = await this.rpc('tools/call', { name, arguments: args || {} }); } catch (e) { if (/session|404|400/i.test(e.message)) { this.ready = false; this.sid = null; await this.connect(); r = await this.rpc('tools/call', { name, arguments: args || {} }); } else throw e; }
    const text = (r.content || []).map(c => c.type === 'text' ? c.text : c.type === 'resource' ? JSON.stringify(c.resource).slice(0, LIMITS.RESOURCE_TEXT) : `[${c.type}]`).join('\n');
    // Mesaj kisa kalir; tam metin e.full'da (Google izin baglantisi ~1300 karakter, 500'de kesilince invalid_scope veriyordu)
    if (r.isError) { const e = new Error(text.slice(0, LIMITS.TOOL_ERR_SHORT) || 'tool error'); e.full = text; throw e; } return text || JSON.stringify(r.structuredContent || {});
  }
}
module.exports = MCPClient; MCPClient.LIMITS = LIMITS;
