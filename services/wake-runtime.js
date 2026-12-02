// Mergen OS - "Hey Mergen" uyandirma sozcugu calisma zamani: mevcut yerel sidecar'i (sidecars/wake_sidecar.py; Vosk + faster-whisper)
// Mergen ile birlikte baslatir ve izler. Sidecar mikrofonu SUREKLI dinler; ses bilgisayardan cikmaz (uyandirma tespiti yereldir),
// komut sesi Mergen'in mevcut /api/stt ucuna gider. Zamanlanmis gorev/servis OLUSTURMAZ.
// - Test modunda, kill switch aciksa veya MERGEN_WAKE_AUTOSTART=0 ise baslatilmaz. Zaten calisan sidecar varsa ikinci surec acilmaz.
// - Beklenmeyen cikista en cok 3 yeniden baslatma, aralarinda 10 sn. Mergen kapanirken surec sonlandirilir.
'use strict';
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const safety = require('./core/safety');
const { rotate } = require('./kokoro-runtime');

const REPO = path.resolve(__dirname, '..');
const LIMITS = Object.freeze({ maxRestarts: 3, cooldownMs: 10000, startTimeoutMs: 90000, pollMs: 2000, portTimeoutMs: 1500 });
function wakeHome() { let sk = null; try { sk = require('./core/paths').SK; } catch (e) {} for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) { const p = path.join(d, 'wake'); try { if (fs.statSync(p).isDirectory()) return p; } catch (e) {} } return path.join(REPO, '..', 'skills', 'wake'); }
const portOpen = (port, timeoutMs) => new Promise(r => { const s = net.connect({ host: '127.0.0.1', port }); const done = v => { try { s.destroy(); } catch (e) {} r(v); }; s.setTimeout(timeoutMs, () => done(false)); s.on('connect', () => done(true)); s.on('error', () => done(false)); });

class WakeRuntime {
  constructor({ log = () => {}, killed = () => { try { return require('./core/guard').killed(); } catch (e) { return true; } }, spawnImpl = spawn, probe = portOpen, testMode = safety.TEST_MODE, enabled = process.env.MERGEN_WAKE_AUTOSTART !== '0',
    home = wakeHome(), script = path.join(REPO, 'sidecars', 'wake_sidecar.py'), logDir = path.join(REPO, 'logs'), port = 8768, hudUrl = 'http://127.0.0.1:' + (process.env.PORT || 3000), limits = {}, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    Object.assign(this, { log, killed, spawnImpl, probe, testMode, enabled, home, script, logDir, port, hudUrl, sleep }); this.limits = { ...LIMITS, ...limits };
    this.python = path.join(home, '.venv', 'Scripts', 'python.exe'); this.model = path.join(home, 'model');
    this.child = null; this.state = enabled ? 'stopped' : 'disabled'; this.restarts = 0; this.stopping = false; this.lastError = null; this.startedAt = null;
    this.lastWakeToRecMs = null; this.lastWakeAt = null;
    process.on('exit', () => { try { if (this.child) this.child.kill(); } catch (e) {} });
  }
  markWake(wakeToRecMs) { this.lastWakeToRecMs = wakeToRecMs != null ? Number(wakeToRecMs) : null; this.lastWakeAt = Date.now(); return this.lastWakeToRecMs; }
  status() { return { state: this.state, managed: !!this.child, restarts: this.restarts, maxRestarts: this.limits.maxRestarts, lastError: this.lastError, startedAt: this.startedAt, autoStart: this.enabled, alwaysListening: this.state === 'ready' || this.state === 'external', wakePhrase: 'Hey Mergen', lastWakeToRecMs: this.lastWakeToRecMs }; }
  async start() {
    if (!this.enabled) { this.state = 'disabled'; return this.status(); }
    if (this.testMode) { this.state = 'stopped'; this.lastError = 'TEST_MODE'; return this.status(); }
    if (this.killed()) { this.state = 'stopped'; this.lastError = 'KILL_SWITCH_ACTIVE'; return this.status(); }
    if (this.child || this.state === 'starting') return this.status();
    if (await this.probe(this.port, this.limits.portTimeoutMs)) { this.state = 'external'; this.lastError = null; this.log('[WAKE] Uyandirma sidecar\'i zaten calisiyor; yeni surec acilmadi.'); return this.status(); }
    if (!fs.existsSync(this.python) || !fs.existsSync(this.script) || !fs.existsSync(this.model)) { this.state = 'failed'; this.lastError = 'WAKE_RUNTIME_NOT_INSTALLED'; this.log('[WAKE] Baslatilamadi: Python ortami, betik veya model bulunamadi.'); return this.status(); }
    this.stopping = false; return this._spawn();
  }
  async _spawn() {
    this.state = this.restarts ? 'restarting' : 'starting'; let out = null; const file = path.join(this.logDir, 'wake-sidecar.log');
    try { fs.mkdirSync(this.logDir, { recursive: true }); rotate(file); out = fs.createWriteStream(file, { flags: 'a' }); } catch (e) { out = null; }
    // MERGEN_WAKE_KWS acikca verilir: sidecar aksi halde MERGEN_HOME'a gore arar ve ortam baska klasoru gosterince anahtar sozcuk motoru
    // hic yuklenmiyordu (2026-10-16 tespiti: 61 uyandirmanin hepsi Vosk'tan). Vosk, KWS kullanicinin sesiyle dogrulanana kadar kalir.
    const env = safety.childEnv({ names: ['MERGEN_WAKE_DEVICE', 'MERGEN_OUT_DEVICE', 'MERGEN_STT_MODEL', 'MERGEN_WAKE_PLAY', 'MERGEN_FFPLAY'], extra: { PYTHONIOENCODING: 'utf-8', MERGEN_WAKE_MODEL: this.model, MERGEN_WAKE_KWS: path.join(this.home, 'kws'), MERGEN_URL: this.hudUrl, MERGEN_STT_PORT: this.port, MERGEN_WAKE_DEBUG: '0' } });
    let child; try { child = this.spawnImpl(this.python, ['-u', this.script], { env, windowsHide: true, cwd: this.home, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { this.state = 'failed'; this.lastError = 'WAKE_SPAWN_FAILED'; return this.status(); }
    this.child = child; this.startedAt = new Date().toISOString();
    for (const s of [child.stdout, child.stderr]) if (s && s.on) s.on('data', d => { try { if (out) out.write(d); } catch (e) {} });
    child.on('error', () => { this.lastError = 'WAKE_SPAWN_FAILED'; });
    child.on('exit', code => { try { if (out) out.end(); } catch (e) {} if (this.child === child) this.child = null; this._exited(code); });
    const deadline = Date.now() + this.limits.startTimeoutMs;
    while (this.child === child && Date.now() < deadline) { if (await this.probe(this.port, this.limits.portTimeoutMs)) { this.state = 'ready'; this.lastError = null; this.log('[WAKE] "Hey Mergen" dinleniyor (yerel).'); return this.status(); } await this.sleep(this.limits.pollMs); }
    if (this.child === child) { this.lastError = 'WAKE_START_TIMEOUT'; this.state = 'failed'; this.stopping = true; try { child.kill(); } catch (e) {} }
    return this.status();
  }
  _exited(code) {
    if (this.stopping) { if (this.state !== 'failed') this.state = 'stopped'; return; }
    if (this.restarts >= this.limits.maxRestarts) { this.state = 'failed'; this.lastError = 'WAKE_RESTART_LIMIT_REACHED'; this.log('[WAKE] Sidecar tekrar tekrar kapandi; otomatik baslatma durduruldu (logs/wake-sidecar.log).'); return; }
    this.restarts++; this.state = 'restarting'; this.lastError = 'WAKE_EXITED_' + (code === null || code === undefined ? 'SIGNAL' : code);
    this.sleep(this.limits.cooldownMs).then(() => { if (!this.stopping && !this.child && !this.killed()) return this._spawn(); }).catch(() => {});
  }
  stopNow() { this.stopping = true; try { if (this.child) this.child.kill(); } catch (e) {} this.child = null; if (this.state !== 'disabled') this.state = 'stopped'; }
}
module.exports = WakeRuntime; module.exports.LIMITS = LIMITS; module.exports.wakeHome = wakeHome;
