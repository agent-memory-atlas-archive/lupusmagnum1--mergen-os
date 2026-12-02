// Test icin sahte stdio MCP sunucusu (ag yok). Bir salt-okunur, bir yazan, bir yikici arac sunar; stdout'a JSON olmayan
// gunluk satiri yazar ve istemciye bir sunucu istegi (roots/list) gonderir: istemci bunu reddetmeli.
let buf = ''; const out = o => process.stdout.write(JSON.stringify(o) + '\n');
process.stdout.write('fake server starting (not json)\n');
process.stdin.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; const m = JSON.parse(line); handle(m); } });
function handle(m) {
  if (m.method === 'initialize') { out({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1' } } }); out({ jsonrpc: '2.0', id: 'srv-1', method: 'roots/list' }); return; }
  if (m.method === 'tools/list') return out({ jsonrpc: '2.0', id: m.id, result: { tools: [
    { name: 'read_note', description: 'Reads a note', inputSchema: { type: 'object', properties: { id: { type: 'string' } } }, annotations: { readOnlyHint: true } },
    { name: 'write_note', description: 'Writes a note', inputSchema: { type: 'object', properties: {} } },
    { name: 'wipe', description: 'Deletes all', inputSchema: { type: 'object', properties: {} }, annotations: { destructiveHint: true } }] } });
  if (m.method === 'tools/call') return out({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'note:' + ((m.params.arguments || {}).id || '') + ' env-secret:' + (process.env.FAKE_SECRET_TOKEN ? 'leaked' : 'none') }] } });
  if (m.id !== undefined && String(m.id) === 'srv-1') { process.stderr.write('client answered server request: ' + JSON.stringify(m.error || m.result) + '\n'); return; }
  if (m.id !== undefined) out({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'unknown' } });
}
