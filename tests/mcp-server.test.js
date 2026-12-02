// Mergen OS - Mergen'i MCP sunucusu olarak acma (2026-10-23): dar arac listesi, 'mcp' kanali bastan guvenilmeyen, onay MCP'den verilemez.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const MS = require('../services/mcp-server');

test('protokol: initialize, tools/list, bilinmeyen yontem, bildirim', async () => {
  const i = await MS.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(i.result.serverInfo.name, 'mergen-os'); assert.ok(i.result.capabilities.tools);
  const l = await MS.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.deepEqual(l.result.tools.map(t => t.name), ['mergen_ask', 'mergen_recall', 'mergen_note', 'mergen_todo', 'mergen_status']);
  assert.equal((await MS.handle({ jsonrpc: '2.0', id: 3, method: 'resources/list' })).error.code, -32601);
  assert.equal(await MS.handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.equal((await MS.handle({ foo: 1 })).error.code, -32600);
});

test('araclar: ask mcp kanalinda ve bastan guvenilmeyen; liste disi arac yok; kill switch durdurur; not ve yapilacak calisir', async () => {
  let seen = null; const agent = { handle: async (q, o) => { seen = o; return { reply: 'tamam', pending: [{ id: 9 }] }; } };
  const r = await MS.handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'mergen_ask', arguments: { request: 'yarinki toplantilarim' } } }, { agent });
  assert.equal(seen.channel, 'mcp'); assert.equal(seen.tainted, true); assert.match(r.result.content[0].text, /tamam[\s\S]*1 islem var \(MCP'den onay verilemez\)/);
  const bad = await MS.handle({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'run_powershell', arguments: {} } }, { agent });
  assert.equal(bad.result.isError, true);
  const n = await MS.handle({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'mergen_note', arguments: { text: 'MCP den not' } } });
  assert.match(n.result.content[0].text, /"saved":true/);
  const killed = await MS.call('mergen_ask', { request: 'x y' }, { agent, guard: { killed: () => true }, audit: () => {} });
  assert.equal(killed.isError, true);
});

test('guvenlik baglantilari: mcp otonom kanal (bilgisayar eylemi birebir onay); ajan bastan taint alir; uc yalniz yerel; stdio koprusu yalniz yerel adres', () => {
  const G = require('../services/core/guard'); assert.ok(G.AUTONOMOUS_CHANNELS.has('mcp'));
  assert.ok(G.check('file_change', 'write', { channel: 'mcp' }).escalate);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8'), /let tainted = startTainted === true;/);
  const R = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-mcp.js'), 'utf8');
  assert.match(R, /\}, \{ local: true \}\)/); assert.match(R, /req\.headers\.origin/);
  const B = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'mergen-mcp.js'), 'utf8'); assert.match(B, /127\\\.0\\\.0\\\.1\|localhost/);
});

test('stdio koprusu uctan uca: satir JSON-RPC -> yerel /api/mcp -> satir yanit; bildirim yanitsiz', async () => {
  const http = require('http'); const { spawn } = require('child_process');
  const srv = http.createServer(async (req, res) => { let b = ''; for await (const c of req) b += c; const r = await MS.handle(JSON.parse(b)); if (!r) { res.writeHead(202); return res.end(); } res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(r)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const env = { ...process.env, MERGEN_URL: 'http://127.0.0.1:' + srv.address().port };
  const ch = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'mergen-mcp.js')], { env });
  let got = ''; ch.stdout.on('data', d => { got += d; });
  ch.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
  ch.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  ch.stdin.end(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n');
  await new Promise(r => ch.on('exit', r)); srv.close();
  const lines = got.trim().split('\n').map(l => JSON.parse(l));
  assert.equal(lines.length, 2); assert.deepEqual(lines.map(l => l.id).sort(), [1, 2]);
  assert.equal(lines.find(l => l.id === 2).result.tools.length, 5);
  const bad = spawn(process.execPath, [path.join(__dirname, '..', 'scripts', 'mergen-mcp.js')], { env: { ...process.env, MERGEN_URL: 'http://example.com' } });
  assert.equal(await new Promise(r => bad.on('exit', r)), 2, 'yerel olmayan adres reddedilir');
});
