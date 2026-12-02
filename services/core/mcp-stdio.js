// Mergen OS - MCP istemcisi, stdio tasimasi (K4a, kullanici karari 2026-10-24 "basla bakalim").
// MCPClient'in (Streamable HTTP) yalniz tasima katmanini degistirir: connect/tools/call ayni kalir.
//   - Sabit komut: exe + argv, kabuk YOK (shell:false). Komutu bu sinif secmez; services/mcp-stdio.js onayli tanimdan verir.
//   - Ortam: safety.childEnv (anahtar/token benzeri degiskenler elenir). Sunucudan istemciye gelen istekler (sampling, roots...)
//     desteklenmez: -32601 ile reddedilir (sunucu Mergen'in modelini veya dosyalarini bu yoldan isteyemez).
//   - Sinirlar: satir ve tampon boyu, istek suresi; kill switch acilinca surec agaciyla birlikte kapanir.
'use strict';
const { spawn, execFile } = require('child_process');
const MCPClient = require('./mcp');
const LIMITS = Object.freeze({ rpcMs: 60000, lineMax: 4 * 1024 * 1024, bufferMax: 8 * 1024 * 1024, stderrTail: 2000, killPollMs: 1000 });
const isKilled = deps => { try { return deps.killed ? deps.killed() : require('./guard').killed(); } catch (e) { return true; } };
const redact = s => { try { return require('./secret-scanner').redact ? require('./secret-scanner').redact(String(s)) : String(s); } catch (e) { return String(s); } };

class MCPStdioClient extends MCPClient {
  constructor(spec, { name = 'mcp', deps = {} } = {}) { super('stdio:' + name, { name }); this.spec = spec; this.deps = deps; this.child = null; this.pending = new Map(); this.buf = ''; this.stderr = ''; this.exitInfo = null; }
  start() {
    if (this.child) return;
    if (this.deps.testMode !== undefined ? this.deps.testMode : require('./safety').TEST_MODE) throw new Error(this.name + ': test mode, MCP server not started');
    if (isKilled(this.deps)) throw new Error(this.name + ': kill switch is on');
    const env = require('./safety').childEnv({ extra: { NO_COLOR: '1' } });
    const child = (this.deps.spawn || spawn)(this.spec.exe, this.spec.argv, { cwd: this.spec.cwd, env, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child; this.exitInfo = null; this.ready = false;
    child.stdout.on('data', d => this.feed(d.toString('utf8')));
    child.stderr.on('data', d => { this.stderr = (this.stderr + redact(d.toString('utf8'))).slice(-LIMITS.stderrTail); });
    const gone = why => { if (this.child !== child) return; this.child = null; this.ready = false; clearInterval(this.poll); this.exitInfo = why; for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error(this.name + ': MCP server stopped (' + why + ')')); } this.pending.clear(); };
    child.on('error', e => gone('spawn error: ' + String(e && e.code || e && e.message || e).slice(0, 80)));
    child.on('exit', (code, sig) => gone('exit ' + (code === null ? sig : code)));
    this.poll = setInterval(() => { if (isKilled(this.deps)) this.close('kill switch'); }, LIMITS.killPollMs); if (this.poll.unref) this.poll.unref();
  }
  feed(chunk) {
    this.buf += chunk; if (this.buf.length > LIMITS.bufferMax) { this.close('output too large'); return; }
    let i; while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (!line || line.length > LIMITS.lineMax) continue;
      let msg; try { msg = JSON.parse(line); } catch (e) { continue; }   // sunucu gunlugu stdout'a yazarsa yok sayilir
      if (msg && msg.method && msg.id !== undefined) { this.send({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'Mergen does not support server requests' } }); continue; }
      const p = msg && msg.id !== undefined ? this.pending.get(msg.id) : null; if (!p) continue;
      this.pending.delete(msg.id); clearTimeout(p.timer); if (msg.error) p.reject(new Error(this.name + ': ' + String(msg.error.message || 'error').slice(0, 300))); else p.resolve(msg.result);
    }
  }
  send(obj) { if (!this.child || !this.child.stdin || this.child.stdin.destroyed) throw new Error(this.name + ': MCP server is not running'); this.child.stdin.write(JSON.stringify(obj) + '\n'); }
  rpc(method, params, notify = false) {
    this.start(); const body = { jsonrpc: '2.0', method, ...(params ? { params } : {}), ...(notify ? {} : { id: ++this.id }) };
    if (notify) { this.send(body); return Promise.resolve(null); }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(body.id); reject(new Error(this.name + ': no answer in ' + Math.round((this.deps.rpcMs || LIMITS.rpcMs) / 1000) + ' s')); }, this.deps.rpcMs || LIMITS.rpcMs);
      if (timer.unref) timer.unref(); this.pending.set(body.id, { resolve, reject, timer });
      try { this.send(body); } catch (e) { clearTimeout(timer); this.pending.delete(body.id); reject(e); }
    });
  }
  close(why = 'closed') {
    const c = this.child; if (!c) return false; clearInterval(this.poll);
    try { if (process.platform === 'win32' && c.pid && !this.deps.spawn) execFile('taskkill', ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true }, () => {}); else c.kill('SIGKILL'); } catch (e) {}
    try { c.emit('exit', null, why); } catch (e) {} return true;
  }
  info() { return { running: !!this.child, ready: this.ready, exit: this.exitInfo, stderr: this.stderr.slice(-600) }; }
}
module.exports = MCPStdioClient; MCPStdioClient.LIMITS = LIMITS;
