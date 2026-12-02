// Mergen OS - Bekci: servisleri 5 dakikada bir kontrol eder, dusenleri zamanlanmis gorevinden yeniden baslatir, disk alanini izler.
const http = require('http');
const { execFile } = require('child_process');
const fs = require('fs');
const guard = require('./core/guard');

const SERVICES = [
  { name: 'Local model', port: 8081, path: '/health', task: 'Mergen Yerel Model' },
  { name: 'Voice', port: 8769, path: '/health', task: 'Mergen Ses' },
  { name: 'Wake word', port: 8767, path: '/', task: 'Mergen Uyandirma', optional: true },
  { name: 'Video engine', port: 8090, path: '/', task: 'Mergen Video Motoru', optional: true },
];
const RESTART_COOLDOWN_MS = 60 * 60 * 1000;
const ping = (port, p) => new Promise(r => { const q = http.get({ host: '127.0.0.1', port, path: p, timeout: 4000 }, res => { res.resume(); r(res.statusCode < 500); }); q.on('error', () => r(false)); q.on('timeout', () => { q.destroy(); r(false); }); });

class Watchdog {
  constructor({ eventBus, notify }) { this.eventBus = eventBus; this.notify = notify; this.state = {}; this.restarts = []; this.diskWarned = {}; }
  log(m) { this.eventBus.emit('system:log', { message: '[BEKCI] ' + m }); }
  start() { if (process.platform !== 'win32' && !process.env.WATCHDOG_FORCE) return; setTimeout(() => this.tick(), 90e3); this.timer = setInterval(() => this.tick(), 5 * 60e3); }
  status() { return { services: this.state, restartsLastHour: this.restarts.filter(t => Date.now() - t < 3600e3).length, observeOnly: Object.keys(this.unregistered || {}), cooldownMinutes: RESTART_COOLDOWN_MS / 60000 }; }
  async tick() {
    if (guard.killed()) return;
    for (const s of SERVICES) {
      const up = await ping(s.port, s.path); const prev = this.state[s.name];
      this.state[s.name] = { up, port: s.port, ts: Date.now(), fails: up ? 0 : ((prev && prev.fails) || 0) + 1 };
      if (!up && this.state[s.name].fails >= 2 && !s.optional) this.restart(s);
      if (up && prev && !prev.up) this.log(`${s.name} tekrar ayakta.`);
    }
    this.eventBus.emit('watchdog', this.status());
    this.disk();
  }
  restart(s) {
    // Gozlem oncelikli: kayitli (zamanlanmis gorevi bulunan) hedef basina bekleme penceresinde en cok BIR deneme; gorevi bulunamayan hedef icin kor yeniden baslatma yok.
    this.unregistered = this.unregistered || {}; this.lastAttempt = this.lastAttempt || {};
    if (this.unregistered[s.name]) return;
    if (Date.now() - (this.lastAttempt[s.name] || 0) < RESTART_COOLDOWN_MS) return;
    this.lastAttempt[s.name] = Date.now();
    this.restarts = this.restarts.filter(t => Date.now() - t < 3600e3);
    if (this.restarts.length >= 4) { if (!this.gaveUp) { this.gaveUp = true; this.notify(`Bekci: ${s.name} surekli dusuyor, otomatik yeniden baslatmayi bu saat icin durdurdum.`); } return; }
    this.gaveUp = false; this.restarts.push(Date.now()); this.state[s.name].fails = 0;
    this.log(`${s.name} (port ${s.port}) yanit vermiyor, "${s.task}" yeniden baslatiliyor.`);
    execFile('schtasks', ['/run', '/tn', s.task], { env: require('./core/safety').childEnv(), windowsHide: true }, e => { if (e) { this.unregistered[s.name] = true; this.log(`${s.task} baslatilamadi; hedef kayitli degil sayildi, yalniz gozlem surecek.`); } });
  }
  disk() {
    for (const d of ['C:\\', 'E:\\']) {
      try { const st = fs.statfsSync(d); const gb = st.bavail * st.bsize / 1e9;
        if (gb < 10 && !this.diskWarned[d]) { this.diskWarned[d] = true; this.notify(`Bekci: ${d} surucusunde sadece ${gb.toFixed(1)} GB bos alan kaldi.`); }
        if (gb > 15) this.diskWarned[d] = false;
      } catch (e) {}
    }
  }
}
module.exports = Watchdog;
