// Mergen OS - MCP sunucu ucu (2026-10-23). POST /api/mcp: Streamable HTTP, yalniz JSON yanit; yalniz bu bilgisayardan (uzak oturum reddedilir).
// GET (SSE akisi) desteklenmez -> 405. Bildirimler 202 ile yanitlanir. Isleyici services/mcp-server.js; arac listesi orada ve dar.
// Tarayicidan gelen capraz site istekleri hud-server'in Sec-Fetch-Site engelinden gecmez; Origin basligi tasiyan istek de reddedilir
// (MCP istemcileri tarayici degildir).
module.exports = router => {
  const MS = require('../mcp-server');
  router
    .add('POST', '/api/mcp', async ({ req, res, body, json, hud }) => {
      if (req.headers.origin) return json(403, { error: 'MCP ucu tarayicidan cagrilamaz.' });
      let msg; try { msg = await body(); } catch (e) { return json(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
      const deps = { agent: hud.agent, services: hud.services || {}, client: String(req.headers['user-agent'] || 'client').slice(0, 40) };
      if (Array.isArray(msg)) { const out = (await Promise.all(msg.map(m => MS.handle(m, deps)))).filter(Boolean); if (!out.length) { res.writeHead(202); return res.end(); } return json(200, out); }
      const r = await MS.handle(msg, deps); if (!r) { res.writeHead(202); return res.end(); }
      return json(200, r);
    }, { local: true })
    .add('GET', '/api/mcp', ({ res }) => { res.writeHead(405, { Allow: 'POST' }); res.end(); }, { local: true });
};
