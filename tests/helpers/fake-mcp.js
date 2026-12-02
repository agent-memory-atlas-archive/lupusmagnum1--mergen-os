// Gercek bicimli sahte MCP sunucusu (borc haritasi 10, 2026-10-18). Yalniz 127.0.0.1; ag disari cikmaz.
// Composio'nun Streamable HTTP yanitini taklit eder: SSE govdesi, Mcp-Session-Id, sayfalama (nextCursor), annotations,
// COMPOSIO_* meta araclari, isError ve uzun hata govdesi. Testler elle ad yazmak yerine allowlist'ten arac listesi uretir.
const http = require('http');

// Composio katalog adlarindan MCP arac tanimi (annotations gercek sunucudaki gibi: okuma araclari readOnlyHint, yazma araclari degil)
function composioTool(slug) {
  const verb = String(slug).split('_')[1] || '';
  // Fiili ilk sozcukte olmayan X okuma araclari salt-okunur ipucuyla gelir (integrations.js CLASS_OVERRIDE)
  const read = /^(GET|LIST|SEARCH|FETCH|RETRIEVE|FIND|QUERY|READ)$/.test(verb) || /^(TWITTER_(USER_LOOKUP_ME|RECENT_SEARCH)|GOOGLECALENDAR_EVENTS_LIST|GOOGLEDRIVE_(DOWNLOAD_FILE|PARSE_FILE|EXPORT_GOOGLE_WORKSPACE_FILE))$/.test(slug);
  return { name: slug, description: slug.toLowerCase().replace(/_/g, ' ') + '\nAyrinti satiri', inputSchema: { type: 'object', properties: { q: { type: 'string' } } },
    annotations: { readOnlyHint: read, destructiveHint: /DELETE|REMOVE|TRASH/.test(slug) } };
}
const META = ['COMPOSIO_SEARCH_TOOLS', 'COMPOSIO_MULTI_EXECUTE_TOOL', 'COMPOSIO_GET_TOOL_SCHEMAS'].map(name => ({ name, description: name, inputSchema: { type: 'object', properties: {} }, annotations: {} }));

// tools: MCP arac tanimlari; pageSize: tools/list sayfa boyu; onCall(name, args) -> { text, isError }
async function start({ tools = [], pageSize = 5, onCall = null, meta = true } = {}) {
  const all = (meta ? META : []).concat(tools); const calls = [];
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', d => { body += d; }); req.on('end', () => {
      let m; try { m = JSON.parse(body); } catch (e) { res.writeHead(400); return res.end('bad json'); }
      if (m.id === undefined) { res.writeHead(202); return res.end(); }
      let result;
      if (m.method === 'initialize') result = { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fake-composio', version: '1' } };
      else if (m.method === 'tools/list') { const i = Number((m.params && m.params.cursor) || 0); const page = all.slice(i, i + pageSize); result = { tools: page, ...(i + pageSize < all.length ? { nextCursor: String(i + pageSize) } : {}) }; }
      else if (m.method === 'tools/call') { const p = m.params || {}; calls.push(p); const r = onCall ? onCall(p.name, p.arguments || {}) : { text: 'ok' }; result = { content: [{ type: 'text', text: r.text }], ...(r.isError ? { isError: true } : {}) }; }
      else { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'yok: ' + m.method } })); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Mcp-Session-Id': 'sess-fake' });
      res.end('event: message\ndata: ' + JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n\n');
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/mcp`, calls, close: () => new Promise(r => srv.close(r)) };
}

module.exports = { start, composioTool, META };
