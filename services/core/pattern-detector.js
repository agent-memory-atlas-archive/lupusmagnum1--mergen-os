// Mergen OS - Tekrar eden istekleri bulup otomasyon onerir.
const path = require('path');
const { db, DATA_DIR } = require('./db');

function normalize(t) { return t.toLowerCase().replace(/[0-9]+/g, '#').replace(/[^\p{L}# ]/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 6).join(' '); }
// Dugme/balonun hazir istemi ("... (time_machine action=restore).") kullanicinin aliskanligi degildir: Mergen'in teklifine verilen tepkidir
const isMachinePrompt = t => /\(\s*[a-z_]+\s+action=[a-z_]+\s*\)/i.test(String(t || ''));

class PatternDetector {
  constructor({ eventBus, notify, file } = {}) {
    this.eventBus = eventBus; this.notify = notify;
    this.file = file || path.join(DATA_DIR, 'pattern-suggested.json');   // onerilenler yeniden baslatmada unutulmaz (her acilista ayni oneri tekrarlanmaz)
    this.suggested = new Set(this.load());
  }
  load() { try { const l = require('../operator/tracker-store').readJson(this.file); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  save() { try { require('../operator/tracker-store').writeJson(this.file, [...this.suggested].slice(-500)); } catch (e) {} }
  start() { this.timer = setInterval(() => this.scan(), 60 * 60000); setTimeout(() => this.scan(), 60000); }
  stop() { clearInterval(this.timer); }
  scan() {
    const rows = db.prepare("SELECT text, ts FROM commands WHERE channel!='workflow' AND ts >= datetime('now','localtime','-14 days')").all();
    const groups = {};
    for (const r of rows) { if (isMachinePrompt(r.text)) continue; const k = normalize(r.text); if (k.length < 6) continue; (groups[k] ||= []).push(r); }
    const out = [];
    for (const [k, list] of Object.entries(groups)) {
      const days = new Set(list.map(r => r.ts.slice(0, 10)));
      if (days.size >= 3 && !this.suggested.has(k)) {
        this.suggested.add(k); this.save();
        const hours = list.map(r => Number(r.ts.slice(11, 13)));
        const avgH = Math.round(hours.reduce((a, b) => a + b, 0) / hours.length);
        const s = `"${list[list.length - 1].text}" isteğini son 14 günde ${days.size} farklı gün verdin. Her gün ${String(avgH).padStart(2, '0')}:00'da otomatik yapayım mı? "Evet, otomatikleştir" demen yeterli.`;
        out.push(s);
        this.eventBus.emit('system:log', { message: `[PROAKTIF] ${s}` });
        this.notify && this.notify('💡 ' + s);
      }
    }
    return out;
  }
}
PatternDetector.isMachinePrompt = isMachinePrompt;
module.exports = PatternDetector;
