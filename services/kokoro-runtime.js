// Mergen OS - Kokoro yerel ses sunucusu calisma zamani: Mergen acilirken `studio/voice.py serve` surecini baslatir ve izler.
// - Yalniz 127.0.0.1; yedek saglayici YOK. Sunucu yalniz dinler: sentez yine ses politikasi ve onay kapilarindan gecer.
// - Zaten calisan bir sunucu varsa (elle baslatilmis) ikinci surec ACILMAZ ('external').
// - Test modunda, kill switch aciksa veya MERGEN_KOKORO_AUTOSTART=0 ise baslatilmaz.
// - Beklenmeyen cikista en cok 3 yeniden baslatma, aralarinda 10 sn. Zamanlanmis gorev/servis/daemon OLUSTURMAZ.
// - Mergen kapanirken cocuk surec sonlandirilir.
// - MERGEN_HOME alt surece AKTARILMAZ (Studio render ile ayni): model koku yalniz KOKORO_DIR veya betigin varsayilanindan cozulur.
// - Model dogrulanamazsa ('model_verified: false') sunucu hazir SAYILMAZ; surec durdurulur ve yeniden denenmez.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const safety = require('./core/safety');

const REPO = path.resolve(__dirname, '..');
const PORT = 8769;
const LIMITS = Object.freeze({ maxRestarts: 3, cooldownMs: 10000, healthTimeoutMs: 2500, startTimeoutMs: 120000, pollMs: 2000, stopGraceMs: 5000, logMaxBytes: 10 * 1024 * 1024, logFiles: 5 });
const STATES = Object.freeze(['disabled', 'stopped', 'starting', 'ready', 'external', 'restarting', 'failed']);

// Dondurmeli log: <file>, <file>.1 ... <file>.(n-1). Yalniz verilen dizinde calisir.
function rotate(file, maxBytes = LIMITS.logMaxBytes, files = LIMITS.logFiles) {
  try { if (!fs.existsSync(file) || fs.statSync(file).size < maxBytes) return false; } catch (e) { return false; }
  for (let i = files - 1; i >= 1; i--) { const from = i === 1 ? file : file + '.' + (i - 1), to = file + '.' + i; try { if (fs.existsSync(from)) { if (fs.existsSync(to)) fs.unlinkSync(to); fs.renameSync(from, to); } } catch (e) {} }
  return true;
}

// Model koku: acik KOKORO_DIR, yoksa bilinen skills koklerinde studio/kokoro (ortamdaki MERGEN_HOME'a guvenilmez). Bulunamazsa betigin varsayilani.
function modelDir() {
  if (process.env.KOKORO_DIR) return process.env.KOKORO_DIR;
  let sk = null; try { sk = require('./core/paths').SK; } catch (e) {}
  for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) { const p = path.join(d, 'studio', 'kokoro'); try { if (fs.statSync(p).isDirectory()) return p; } catch (e) {} }
  return undefined;
}

class KokoroRuntime {
  constructor({ log = () => {}, killed = () => { try { return require('./core/guard').killed(); } catch (e) { return true; } }, spawnImpl = spawn, fetchImpl = (...a) => fetch(...a), port = PORT, testMode = safety.TEST_MODE,
    enabled = process.env.MERGEN_KOKORO_AUTOSTART !== '0', python = null, script = path.join(REPO, 'studio', 'voice.py'), logDir = path.join(REPO, 'logs'), limits = {}, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    Object.assign(this, { log, killed, spawnImpl, fetchImpl, port, testMode, enabled, script, logDir, sleep }); this.limits = { ...LIMITS, ...limits };
    this.python = python || require('./core/paths').venvPy('studio');
    this.child = null; this.state = enabled ? 'stopped' : 'disabled'; this.restarts = 0; this.stopping = false; this.lastError = null; this.startedAt = null; this.spawns = 0;
    process.on('exit', () => { try { if (this.child) this.child.kill(); } catch (e) {} });
  }
  get logFile() { return path.join(this.logDir, 'kokoro-server.log'); }
  async health() {
    try { const r = await this.fetchImpl(`http://127.0.0.1:${this.port}/health`, { signal: AbortSignal.timeout(this.limits.healthTimeoutMs) }); if (!r.ok) return false; const j = await r.json(); if (!(j && j.ok === true && j.provider === 'kokoro_local')) return false; return j.model_verified === false ? 'unverified' : true; } catch (e) { return false; }
  }
  status() { return { state: this.state, managed: !!this.child, restarts: this.restarts, maxRestarts: this.limits.maxRestarts, port: this.port, bind: '127.0.0.1', lastError: this.lastError, startedAt: this.startedAt, autoStart: this.enabled, fallback: false }; }

  async start() {
    if (!this.enabled) { this.state = 'disabled'; return this.status(); }
    if (this.testMode) { this.state = 'stopped'; this.lastError = 'TEST_MODE'; return this.status(); }
    if (this.killed()) { this.state = 'stopped'; this.lastError = 'KILL_SWITCH_ACTIVE'; return this.status(); }
    if (this.child || this.state === 'starting') return this.status();
    if ((await this.health()) === true) { this.state = 'external'; this.lastError = null; this.log('[KOKORO] Yerel ses sunucusu zaten calisiyor; yeni surec acilmadi.'); return this.status(); }
    if (!fs.existsSync(this.python) || !fs.existsSync(this.script)) { this.state = 'failed'; this.lastError = 'KOKORO_RUNTIME_NOT_INSTALLED'; this.log('[KOKORO] Baslatilamadi: Python ortami veya ses betigi bulunamadi.'); return this.status(); }
    this.stopping = false; return this._spawn();
  }
  async _spawn() {
    this.state = this.restarts ? 'restarting' : 'starting'; this.spawns++;
    let out = null; try { fs.mkdirSync(this.logDir, { recursive: true }); rotate(this.logFile, this.limits.logMaxBytes, this.limits.logFiles); out = fs.createWriteStream(this.logFile, { flags: 'a' }); } catch (e) { out = null; }
    const env = safety.childEnv({ names: ['KOKORO_DIR', 'KOKORO_MANIFEST', 'MERGEN_VOICE_SPEED'], extra: { MERGEN_VOICE_PORT: this.port, PYTHONIOENCODING: 'utf-8', KOKORO_DIR: modelDir() } });
    delete env.MERGEN_HOME;   // temel ortam listesinde var; model bulunamadiginda bile alt surece gecmez (2026-10-17: model yokken sizdiriyordu)
    let child; try { child = this.spawnImpl(this.python, ['-u', this.script, 'serve'], { env, windowsHide: true, cwd: path.dirname(this.script), stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { this.state = 'failed'; this.lastError = 'KOKORO_SPAWN_FAILED'; return this.status(); }
    this.child = child; this.startedAt = new Date().toISOString();
    for (const s of [child.stdout, child.stderr]) if (s && s.on) s.on('data', d => { try { if (out) out.write(d); } catch (e) {} });
    child.on('error', () => { this.lastError = 'KOKORO_SPAWN_FAILED'; });
    child.on('exit', code => { try { if (out) out.end(); } catch (e) {} if (this.child === child) this.child = null; this._exited(code); });
    const deadline = Date.now() + this.limits.startTimeoutMs;
    while (this.child === child && Date.now() < deadline) { const h = await this.health(); if (h === true) { this.state = 'ready'; this.lastError = null; this.log('[KOKORO] Yerel ses sunucusu hazir (127.0.0.1:' + this.port + ').'); return this.status(); }
      if (h === 'unverified') { this.state = 'failed'; this.lastError = 'VOICE_MODEL_UNVERIFIED'; this.stopping = true; this.log('[KOKORO] Sunucu acildi ama model dogrulanamadi; surec durduruldu (yeniden deneme yok).'); try { child.kill(); } catch (e) {} return this.status(); } await this.sleep(this.limits.pollMs); }
    if (this.child === child) { this.lastError = 'KOKORO_START_TIMEOUT'; this.state = 'failed'; try { child.kill(); } catch (e) {} }
    return this.status();
  }
  _exited(code) {
    if (this.stopping) { this.state = 'stopped'; return; }
    if (this.restarts >= this.limits.maxRestarts) { this.state = 'failed'; this.lastError = 'KOKORO_RESTART_LIMIT_REACHED'; this.log('[KOKORO] Sunucu ' + this.limits.maxRestarts + ' kez yeniden baslatildi ve yine kapandi; otomatik baslatma durduruldu.'); return; }
    this.restarts++; this.state = 'restarting'; this.lastError = 'KOKORO_EXITED_' + (code === null || code === undefined ? 'SIGNAL' : code);
    this.sleep(this.limits.cooldownMs).then(() => { if (!this.stopping && !this.child && !this.killed()) return this._spawn(); }).catch(() => {});
  }
  // Nazik durdurma: sonlandir, 5 sn icinde kapanmazsa zorla. (Windows'ta kill() sureci dogrudan sonlandirir.)
  async stop() {
    this.stopping = true; const child = this.child; if (!child) { if (this.state !== 'disabled') this.state = 'stopped'; return this.status(); }
    const gone = new Promise(r => child.once('exit', r)); try { child.kill('SIGTERM'); } catch (e) {}
    const t = await Promise.race([gone.then(() => 'exit'), this.sleep(this.limits.stopGraceMs).then(() => 'timeout')]);
    if (t === 'timeout') { try { child.kill('SIGKILL'); } catch (e) {} }
    this.child = null; this.state = 'stopped'; return this.status();
  }
  stopNow() { this.stopping = true; try { if (this.child) this.child.kill(); } catch (e) {} this.child = null; if (this.state !== 'disabled') this.state = 'stopped'; }
}

module.exports = KokoroRuntime; module.exports.LIMITS = LIMITS; module.exports.STATES = STATES; module.exports.rotate = rotate; module.exports.PORT = PORT; module.exports.modelDir = modelDir;
