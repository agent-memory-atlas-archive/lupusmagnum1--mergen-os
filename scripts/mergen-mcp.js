#!/usr/bin/env node
// Mergen OS - stdio MCP koprusu (2026-10-23). Claude Code, Codex, VS Code ve Antigravity gibi istemciler bu betigi baslatir:
//   node <depo>/scripts/mergen-mcp.js
// Her satir bir JSON-RPC mesajidir; betik onu calisan Mergen'in yerel ucuna (POST /api/mcp) iletir ve yaniti satir olarak yazar.
// Yalniz yerel adrese baglanir (MERGEN_URL, varsayilan http://127.0.0.1:3000); stdout'a yalniz protokol yazilir, gunluk stderr'e.
// Bagimlilik yok; anahtar/token tutmaz. Mergen kapaliysa istemciye acik bir hata doner.
'use strict';
const URL_BASE = String(process.env.MERGEN_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL_BASE)) { process.stderr.write('mergen-mcp: MERGEN_URL yalniz yerel olabilir\n'); process.exit(2); }

const out = obj => process.stdout.write(JSON.stringify(obj) + '\n');
async function forward(line) {
  let msg; try { msg = JSON.parse(line); } catch (e) { return out({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
  const id = msg && msg.id !== undefined ? msg.id : null;
  try {
    const r = await fetch(URL_BASE + '/api/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'mergen-mcp-stdio' }, body: line, signal: AbortSignal.timeout(300000) });
    if (r.status === 202) return;
    const txt = await r.text(); if (!txt) return;
    let j; try { j = JSON.parse(txt); } catch (e) { j = null; }
    if (!j || (!j.jsonrpc && !Array.isArray(j))) return id === null ? undefined : out({ jsonrpc: '2.0', id, error: { code: -32603, message: `Mergen HTTP ${r.status}: ${txt.slice(0, 160)}` } });
    if (Array.isArray(j)) j.forEach(out); else out(j);
  } catch (e) {
    if (id !== null) out({ jsonrpc: '2.0', id, error: { code: -32603, message: 'Mergen calismiyor ya da yanit vermedi (' + String(e.message).slice(0, 80) + '). Mergen\'i baslatin.' } });
    process.stderr.write('mergen-mcp: ' + e.message + '\n');
  }
}

let buf = ''; const pending = [];
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) pending.push(forward(line)); } });
process.stdin.on('end', () => { Promise.allSettled(pending).then(() => process.exit(0)); });
