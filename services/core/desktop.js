// Mergen OS - Masaustu eli istemcisi. Python yardimcisini (sidecars/desktop_sidecar.py) baslatir ve onunla konusur.
const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.MERGEN_DESKTOP_PORT || 8767);
const userLocalPy = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Python', 'Python313', 'python.exe') : '';
const PY = process.env.MERGEN_PYTHON || (userLocalPy && require('fs').existsSync(userLocalPy) ? userLocalPy : require('./paths').venvPy('studio'));
const KEYS = ['enter', 'tab', 'esc', 'backspace', 'delete', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown', 'win', 'win+d', 'ctrl+c', 'ctrl+v', 'ctrl+a', 'ctrl+z', 'ctrl+s', 'ctrl+w', 'ctrl+t', 'alt+tab', 'alt+f4', 'f5'];

class Desktop {
  constructor(eventBus) { this.eventBus = eventBus; this.token = crypto.randomBytes(24).toString('hex'); this.proc = null; this.starting = null; this.permissionBroker = null; this.observedWindow = null; }
  setPermissionBroker(broker) { this.permissionBroker = broker; }
  clearObservation() { this.observedWindow = null; }
  assertBroker(method) {
    if (!this.permissionBroker || typeof this.permissionBroker[method] !== 'function') throw new Error('PC Use izin denetimi yuklu degil.');
    this.permissionBroker[method]();
  }
  base() { return `http://127.0.0.1:${PORT}`; }
  async alive() { try { const r = await fetch(this.base() + '/health', { headers: { 'X-Mergen-Token': this.token }, signal: AbortSignal.timeout(1500) }); return r.ok; } catch (e) { return false; } }
  async ensure() {
    if (this.proc && await this.alive()) return;
    if (this.starting) return this.starting;
    this.starting = (async () => {
      if (this.proc) { try { this.proc.kill(); } catch (e) {} }
      const script = path.join(__dirname, '..', '..', 'sidecars', 'desktop_sidecar.py');
      require('./safety').assertAllowed('masaustu yardimcisi (ekran/PC-use)');
      this.proc = spawn(PY, [script], { env: require('./safety').childEnv({ extra: { MERGEN_DESKTOP_TOKEN: this.token, MERGEN_DESKTOP_PORT: String(PORT) } }), windowsHide: true });
      this.proc.stderr.on('data', d => this.eventBus && this.eventBus.emit('system:error', { message: '[EKRAN] ' + d.toString().slice(0, 300) }));
      this.proc.on('error', e => { this.spawnErr = e.message; this.proc = null; });
      this.proc.on('exit', () => { this.proc = null; });
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 250)); if (this.spawnErr) { const m = this.spawnErr; this.spawnErr = null; throw new Error('Masaüstü yardımcısı çalıştırılamadı: ' + m); } if (await this.alive()) return; }
      throw new Error('Masaüstü yardımcısı başlatılamadı');
    })();
    try { await this.starting; } finally { this.starting = null; }
  }
  async shot(w = 1280, q = 60) {
    this.assertBroker('assertScreenRead');
    await this.ensure();
    this.assertBroker('assertScreenRead');
    const r = await fetch(`${this.base()}/shot?w=${w | 0}&q=${q | 0}`, { headers: { 'X-Mergen-Token': this.token }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('Ekran alınamadı: HTTP ' + r.status);
    let foreground;
    try { foreground = JSON.parse(Buffer.from(r.headers.get('x-foreground') || '', 'base64').toString('utf8')); } catch (e) { throw new Error('Etkin pencere kimligi okunamadi; ekran goruntusu kullanilmadi.'); }
    if (!foreground || typeof foreground.hwnd !== 'string' || !foreground.hwnd) throw new Error('Etkin pencere kimligi dogrulanamadi; ekran goruntusu kullanilmadi.');
    this.observedWindow = { ...foreground, observedAt: Date.now() };
    return { width: Number(r.headers.get('x-screen-w')), height: Number(r.headers.get('x-screen-h')), jpeg: Buffer.from(await r.arrayBuffer()), foreground: { ...foreground } };
  }
  async input(cmd) {
    this.assertBroker('assertDesktopControl');
    const observed = this.observedWindow;
    if (!observed || Date.now() - observed.observedAt > 15000) throw new Error('Once ekrani yeniden inceleyin; eski pencere gozlemiyle girdi gonderilmez.');
    await this.ensure();
    this.assertBroker('assertDesktopControl');
    if (this.observedWindow !== observed) throw new Error('Pencere gozlemi degisti; eylem durduruldu.');
    const r = await fetch(this.base() + '/input', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mergen-Token': this.token }, body: JSON.stringify({ ...cmd, expectedWindowId: observed.hwnd, expectedProcessId: observed.pid }), signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({})); if (!j.ok) { this.clearObservation(); throw new Error(j.error || 'Girdi başarısız'); }
    if (j.focus && j.focus.hwnd === observed.hwnd) this.observedWindow = { ...j.focus, observedAt: Date.now() };
    else this.clearObservation();
    return j;
  }
  click(x, y, button = 'left', n = 1) { return this.input({ op: 'click', x, y, button, n }); }
  scroll(x, y, d) { return this.input({ op: 'scroll', x, y, d }); }
  text(text) { return this.input({ op: 'text', text }); }
  key(key) { if (!KEYS.includes(String(key).toLowerCase())) throw new Error('Desteklenmeyen tuş: ' + key); return this.input({ op: 'key', key }); }
  stop() { this.clearObservation(); if (this.proc) this.proc.kill(); }
}
Desktop.KEYS = KEYS;
module.exports = Desktop;
