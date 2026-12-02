// Mergen OS - Ekran yardimcisi calisma zamani (companion-runtime/1): sidecars/companion.py betigini Mergen ile birlikte baslatir ve izler.
// Kullanici karari 2026-10-11. Yardimci yalniz 127.0.0.1 uzerindeki Mergen ile konusur; kendi basina arac calistirmaz, ekrani izlemez.
// - Ayar: ops_state 'companion' { enabled } (varsayilan acik). Test modunda ve kill switch acikken baslatilmaz.
// - Uyandirma ortamindaki Python kullanilir (tkinter + sounddevice kurulu); yeni bagimlilik yok. Zamanlanmis gorev/servis OLUSTURMAZ.
// - Beklenmeyen cikista en cok 3 yeniden baslatma; kullanici menuden kapatirsa (cikis kodu 0) yeniden baslatilmaz. Mergen kapaninca sonlanir.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const safety = require('./core/safety');
const REPO = path.resolve(__dirname, '..');
const KEY = 'companion';
const LIMITS = Object.freeze({ maxRestarts: 3, cooldownMs: 8000 });
function wakeHome() { let sk = null; try { sk = require('./core/paths').SK; } catch (e) {} for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) { const p = path.join(d, 'wake'); try { if (fs.statSync(p).isDirectory()) return p; } catch (e) {} } return path.join(REPO, '..', 'skills', 'wake'); }
function defaultPython() {
  try {
    const { resolvePython } = require('./core/sidecar-supervisor');
    const resolved = resolvePython({ gui: true, repoDir: REPO });
    if (resolved && fs.existsSync(resolved)) return resolved;
  } catch (_) {}
  const venv = path.join(wakeHome(), '.venv', 'Scripts');
  const pyw = path.join(venv, 'pythonw.exe');
  return fs.existsSync(pyw) ? pyw : path.join(venv, 'python.exe');
}
function dbStore() { const { db } = require('./core/db'); return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
  put: v => { db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)); } }; }

class CompanionRuntime {
  constructor({ log = () => {}, killed = () => { try { return require('./core/guard').killed(); } catch (e) { return true; } }, spawnImpl = spawn, testMode = safety.TEST_MODE, store = null,
    python = defaultPython(), script = path.join(REPO, 'sidecars', 'companion.py'), hudUrl = 'http://127.0.0.1:' + (process.env.PORT || 3000), limits = {}, sleep = ms => new Promise(r => setTimeout(r, ms)), eventBus = null } = {}) {
    Object.assign(this, { log, killed, spawnImpl, testMode, python, script, hudUrl, sleep }); this.store = store; this.limits = { ...LIMITS, ...limits };
    this.child = null; this.state = 'stopped'; this.restarts = 0; this.stopping = false; this.lastError = null; this.startedAt = null;
    this.notch = null; process.on('exit', () => { try { if (this.child) this.child.kill(); } catch (e) {} this._killNotch(); });
    if (eventBus && typeof eventBus.on === 'function') {
      eventBus.on('clipboard:pill', pill => this.sendClipboardPill(pill));
    }
  }
  sendClipboardPill(pill) {
    if (!pill) return false;
    const line = JSON.stringify({ a: 'clipboard_pill', kind: pill.kind, label: pill.label, prompt: pill.prompt, clip: pill.clip }) + '\n';
    try {
      if (this.child && this.child.stdin && !this.child.stdin.destroyed) {
        this.child.stdin.write(line);
        return true;
      }
    } catch (e) {}
    return false;
  }
  S() { return this.store || (this.store = dbStore()); }
  enabled() { let v = null; try { v = this.S().get(); } catch (e) {} return !(v && v.enabled === false); }
  status() { return { state: this.state, enabled: this.enabled(), running: !!this.child, restarts: this.restarts, lastError: this.lastError, startedAt: this.startedAt, localOnly: true, watchesScreen: false,
    shortcuts: 'Ctrl+Alt+K giris, T bas-konus, D dikte, S secili metin, F imlec kipi, L imlece bak (biri doluysa yedegi kurulur; etkin olanlar orb un sag tik menusunde)' }; }
  async start() {
    if (!this.enabled()) { this.state = 'disabled'; return this.status(); }
    if (this.testMode) { this.state = 'stopped'; this.lastError = 'TEST_MODE'; return this.status(); }
    if (this.killed()) { this.state = 'stopped'; this.lastError = 'KILL_SWITCH_ACTIVE'; return this.status(); }
    if (this.child) return this.status();
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(this.hudUrl)) { this.state = 'failed'; this.lastError = 'COMPANION_URL_NOT_LOCAL'; return this.status(); }
    if (!fs.existsSync(this.python) || !fs.existsSync(this.script)) { this.state = 'failed'; this.lastError = 'COMPANION_NOT_INSTALLED'; this.log('[YARDIMCI] Baslatilamadi: Python ortami ya da betik bulunamadi.'); return this.status(); }
    this.stopping = false; return this._spawn();
  }
  // Centigin HTML penceresi (U7, secenek N3; kullanici karari 2026-10-25): sidecars/notch_web.py (pywebview + WebView2). companion.py surec
  // baslatmaz; pencereyi bu katman ayni guvenlik kosullariyla baslatir ve iletileri tasir (companion stdout "@notch ..." -> pencere stdin;
  // pencere stdout -> companion stdin). Betik yoksa ya da MERGEN_NOTCH_WEB=0 ise yardimci eskisi gibi Tk ile calisir.
  notchScript() { const p = path.join(path.dirname(this.script), 'notch_web.py'); return process.env.MERGEN_NOTCH_WEB !== '0' && fs.existsSync(p) ? p : null; }
  _spawnNotch(child, script) {
    let n; try { n = this.spawnImpl(this.python, ['-u', script, '--serve', '--parent', String(child.pid || 0)], { env: safety.childEnv({ extra: { PYTHONIOENCODING: 'utf-8' } }), windowsHide: true, cwd: path.dirname(script), stdio: ['pipe', 'pipe', 'ignore'] }); }
    catch (e) { this.log('[YARDIMCI] Centik penceresi baslatilamadi; Tk ile surer.'); return; }
    this.notch = n; const rl = require('readline'); const put = (s, l) => { try { if (s && !s.destroyed) s.write(l + '\n'); } catch (e) {} };
    for (const s of [child.stdin, n.stdin]) if (s && s.on) s.on('error', () => {});
    if (child.stdout) rl.createInterface({ input: child.stdout }).on('line', l => { if (l.startsWith('@notch ')) put(n.stdin, l.slice(7)); });   // gunluk satirlari yok sayilir (dosyaya da yazilir)
    if (n.stdout) rl.createInterface({ input: n.stdout }).on('line', l => put(child.stdin, l));
    n.on('error', () => {}); n.on('exit', () => { if (this.notch === n) this.notch = null; if (this.child === child) put(child.stdin, '{"a":"gone"}'); });
  }
  _killNotch() { const n = this.notch; this.notch = null; if (n) { try { n.kill(); } catch (e) {} } }
  _spawn() {
    const ns = this.notchScript();
    let child; try { child = this.spawnImpl(this.python, ['-u', this.script], { env: safety.childEnv({ extra: { PYTHONIOENCODING: 'utf-8', MERGEN_URL: this.hudUrl, ...(ns ? { MERGEN_NOTCH_RELAY: '1' } : {}) } }), windowsHide: false, cwd: path.dirname(this.script), stdio: ns ? ['pipe', 'pipe', 'ignore'] : ['ignore', 'ignore', 'ignore'] }); }
    catch (e) { this.state = 'failed'; this.lastError = 'COMPANION_SPAWN_FAILED'; return this.status(); }
    this.child = child; this.state = 'running'; this.lastError = null; this.startedAt = new Date().toISOString(); this.log('[YARDIMCI] Ekran yardimcisi basladi.');
    child.on('error', () => { this.lastError = 'COMPANION_SPAWN_FAILED'; });
    child.on('exit', code => { if (this.child === child) this.child = null; this._killNotch(); this._exited(code); });
    if (ns) this._spawnNotch(child, ns);
    return this.status();
  }
  async _exited(code) {
    if (this.stopping || code === 0) { this.state = 'stopped'; if (code === 0 && !this.stopping) this.log('[YARDIMCI] Kullanici kapatti.'); return; }
    if (this.restarts >= this.limits.maxRestarts || this.killed() || !this.enabled()) { this.state = 'failed'; this.lastError = this.lastError || 'COMPANION_EXITED'; this.log('[YARDIMCI] Durdu; yeniden baslatilmiyor.'); return; }
    this.restarts++; this.state = 'restarting'; await this.sleep(this.limits.cooldownMs); if (!this.stopping && !this.child) this._spawn();
  }
  stop() { this.stopping = true; const c = this.child; this.child = null; if (c) { try { c.kill(); } catch (e) {} } this._killNotch(); this.state = this.enabled() ? 'stopped' : 'disabled'; return this.status(); }
  async setEnabled(on) { this.S().put({ enabled: on === true }); if (on === true) { this.restarts = 0; return this.start(); } return this.stop(); }
}
const TOOL = { name: 'companion', risk: 'internal', description: 'Ekran yardimcisi (HUD kapaliyken kosede duran orb): durumunu gosterir, acar ya da kapatir. action=status | on | off | open. Yardimci yalniz bu bilgisayardaki Mergen ile konusur; ekrani kendiliginden izlemez.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['status', 'on', 'off', 'open'] } } },
  run: (a, c) => {
    const r = c && c.services && c.services.companion;
    if (!r) throw new Error('COMPANION_RUNTIME_MISSING');
    if (a && a.action === 'open') {
      try {
        const hud = c && c.services && c.services.hud;
        const msg = 'data: ' + JSON.stringify({ event: 'companion:open', data: { at: Date.now() } }) + '\n\n';
        for (const cl of (hud && hud.clients) || []) { try { cl.write(msg); } catch (e) {} }
      } catch (e) {}
      return { ok: true, message: 'Nixy centigi acildi' };
    }
    return a && a.action === 'on' ? r.setEnabled(true) : a && a.action === 'off' ? r.setEnabled(false) : r.status();
  } };
module.exports = CompanionRuntime; module.exports.TOOL = TOOL; module.exports.LIMITS = LIMITS; module.exports.KEY = KEY;
