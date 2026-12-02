// Mergen OS - Operasyon katmani: otomatik yedek + geri yukleme (Recovery Brain), Proof Mode, Trust Ledger,
// Attention Firewall (odak/gece modlari + bildirim kuyrugu), Shadow Mode, Context Time Machine, cevrimdisi hayatta kalma.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { db, audit, DATA_DIR } = require('./core/db');

db.exec(`CREATE TABLE IF NOT EXISTS proofs (id INTEGER PRIMARY KEY, tool TEXT, args TEXT, result TEXT, ok INTEGER, origin TEXT, shadow INTEGER DEFAULT 0, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY, app TEXT, title TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS notif_queue (id INTEGER PRIMARY KEY, text TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT);`);
const get = (k, d) => { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : d; };
const put = (k, v) => db.prepare('INSERT OR REPLACE INTO ops_state(k,v) VALUES (?,?)').run(k, JSON.stringify(v));
const ROOT = path.join(__dirname, '..');
const BACKUP_DIR = require('./core/paths').backups;
const URGENT = /(⛔|kill|hata|error|zarar|loss|guvenlik|security|onay bekliyor|halt|down|dusuyor|disk)/i;

class Ops {
  constructor({ eventBus }) { this.eventBus = eventBus; this.offline = false; }
  log(m) { this.eventBus.emit('system:log', { message: '[OPS] ' + m }); }
  start() {
    if (require('./core/safety').blocked('ops (otomatik yedek, aktivite ornekleme, ag kontrolu)')) return;
    // Gunluk yedek 03:30 civari (saatlik kontrol), aktivite ornekleme 5 dk, baglanti kontrolu 2 dk
    this.t1 = setInterval(() => this.maybeBackup(), 30 * 60e3); setTimeout(() => this.maybeBackup(), 5 * 60e3);
    if (process.platform === 'win32') { this.t2 = setInterval(() => this.sampleActivity(), 5 * 60e3); }
    this.t3 = setInterval(() => this.checkNet(), 2 * 60e3);
    this.t4 = setInterval(() => this.flushIfModeOver(), 60e3);
  }

  // ================= Recovery Brain: yedek =================
  maybeBackup() {
    if (require('./core/safety').blocked('otomatik yedek')) return;
    const last = get('lastBackup', 0), h = new Date().getHours();
    if (Date.now() - last > 20 * 3600e3 && (h >= 3 || Date.now() - last > 30 * 3600e3)) this.backup().catch(e => this.log('yedek hatasi: ' + e.message));
  }
  async backup(reason = 'daily') {
    require('./core/safety').assertAllowed('yedek alma');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-'); const dir = path.join(BACKUP_DIR, stamp); fs.mkdirSync(dir, { recursive: true });
    db.exec(`VACUUM INTO '${path.join(dir, 'mergen.db').replace(/'/g, "''")}'`);
    for (const f of ['vault.json', 'vapid.json', 'license.key']) { const p = path.join(DATA_DIR, f); if (fs.existsSync(p)) fs.copyFileSync(p, path.join(dir, f)); }
    // .env duz metin olarak KOPYALANMAZ; geri yukleme icin yalnizca degisken ADLARI kaydedilir (degerler asla).
    const env = path.join(ROOT, '.env'); let envNames = [];
    if (fs.existsSync(env)) { try { envNames = fs.readFileSync(env, 'utf-8').split(/\r?\n/).map(l => (l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/) || [])[1]).filter(Boolean); } catch (e) {} }
    await new Promise(r => execFile('git', ['bundle', 'create', path.join(dir, 'mergen-os.bundle'), '--all'], { cwd: ROOT, windowsHide: true, env: require('./core/safety').childEnv() }, () => r()));
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ reason, ts: new Date().toISOString(), files: fs.readdirSync(dir), envNames, envCopied: false }, null, 1));
    put('lastBackup', Date.now()); audit('mergen', 'backup', dir);
    // son 7 yedegi tut
    const all = fs.readdirSync(BACKUP_DIR).filter(n => /^\d{4}-\d{2}-\d{2}/.test(n)).sort();
    for (const old of all.slice(0, Math.max(0, all.length - 7))) fs.rmSync(path.join(BACKUP_DIR, old), { recursive: true, force: true });
    const size = fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    this.log(`Yedek alindi: ${stamp} (${(size / 1e6).toFixed(1)} MB)`); return { dir, size };
  }
  backups() { if (!fs.existsSync(BACKUP_DIR)) return []; return fs.readdirSync(BACKUP_DIR).filter(n => /^\d{4}-/.test(n)).sort().reverse().map(n => { let m = {}; try { m = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, n, 'manifest.json'))); } catch (e) {} return { id: n, ...m }; }); }
  // Geri yukleme: once mevcut durumu yedekler, sonra secilen veritabanini bir sonraki acilista devreye alinacak sekilde hazirlar.
  async restore(id) {
    const src = path.join(BACKUP_DIR, id, 'mergen.db'); if (!fs.existsSync(src)) throw new Error('Yedek yok: ' + id);
    await this.backup('pre-restore'); fs.copyFileSync(src, path.join(DATA_DIR, 'mergen.restore.db'));
    audit('user', 'restore:prepared', id); return `Yedek ${id} hazirlandi. Mergen yeniden baslayinca bu yedek devreye girer (mevcut durum da yedeklendi).`;
  }

  // ================= Proof Mode + Trust Ledger =================
  proof(tool, args, result, ok, origin = 'agent', shadow = false) {
    try { db.prepare('INSERT INTO proofs(tool,args,result,ok,origin,shadow) VALUES (?,?,?,?,?,?)').run(tool, JSON.stringify(args || {}).slice(0, 2000), String(result).slice(0, 3000), ok ? 1 : 0, origin, shadow ? 1 : 0); } catch (e) {}
  }
  proofs({ tool, limit = 50, day } = {}) {
    return db.prepare(`SELECT * FROM proofs WHERE 1=1 ${tool ? 'AND tool=?' : ''} ${day ? 'AND date(ts)=?' : ''} ORDER BY id DESC LIMIT ?`).all(...[tool, day].filter(Boolean), Math.min(200, limit));
  }
  trust() {
    const ap = db.prepare(`SELECT tool, SUM(status IN ('done','approved')) ok, SUM(status='rejected') rej, SUM(status='failed') fail, COUNT(*) n FROM approvals WHERE ts>datetime('now','localtime','-60 days') GROUP BY tool`).all();
    const pr = db.prepare(`SELECT tool, SUM(ok) ok, COUNT(*) n FROM proofs WHERE shadow=0 AND ts>datetime('now','localtime','-60 days') GROUP BY tool`).all();
    const m = {}; for (const r of pr) m[r.tool] = { tool: r.tool, runs: r.n, success: r.n ? +(r.ok / r.n * 100).toFixed(0) : null };
    for (const r of ap) { m[r.tool] = m[r.tool] || { tool: r.tool }; Object.assign(m[r.tool], { asked: r.n, approved: r.ok, rejected: r.rej, failed: r.fail, approvalRate: r.n ? +(r.ok / r.n * 100).toFixed(0) : null }); }
    const rows = Object.values(m).map(x => ({ ...x, score: Math.round(((x.success ?? 80) * 0.5) + ((x.approvalRate ?? 70) * 0.5)) })).sort((a, b) => b.score - a.score);
    const suggest = rows.filter(r => (r.asked || 0) >= 10 && (r.approvalRate || 0) >= 95 && !(r.failed > 0)).map(r => `${r.tool}: ${r.asked} istegin %${r.approvalRate}'i onaylandi — bu arac icin otonomi artirilabilir.`);
    return { rows, suggest };
  }

  // ================= Shadow Mode =================
  shadow() { return !!get('shadow', false); }
  setShadow(on) { put('shadow', !!on); audit('user', 'shadow', String(!!on)); this.log(on ? 'Shadow Mode ACIK: etkili islemler sadece simule ediliyor.' : 'Shadow Mode kapali.'); return this.shadow(); }

  // ================= Attention Firewall =================
  mode() { const m = get('mode', { name: 'normal', until: 0 }); if (m.until && Date.now() > m.until) return { name: 'normal', until: 0 }; const h = new Date().getHours(); if (m.name === 'normal' && get('nightAuto', true) && (h >= 0 && h < 7)) return { name: 'night', until: 0, auto: true }; return m; }
  setMode(name, minutes = 0) { if (!['normal', 'focus', 'night', 'dnd'].includes(name)) throw new Error('mod: normal|focus|night|dnd'); const m = { name, until: minutes ? Date.now() + minutes * 60e3 : 0 }; put('mode', m); this.log(`Mod: ${name}${minutes ? ' (' + minutes + ' dk)' : ''}`); this.eventBus.emit('ops:mode', m); if (name === 'normal') this.flush(); return m; }
  // notify sarmalayici: acil olmayanlari odak/gece modunda kuyruga alir
  gate(text) {
    const m = this.mode(); if (m.name === 'normal' || URGENT.test(String(text))) return true;
    db.prepare('INSERT INTO notif_queue(text) VALUES (?)').run(String(text).slice(0, 1000)); return false;
  }
  queued() { return db.prepare('SELECT COUNT(*) n FROM notif_queue').get().n; }
  flush() { const rows = db.prepare('SELECT text FROM notif_queue ORDER BY id').all(); if (!rows.length) return null; db.exec('DELETE FROM notif_queue');
    const digest = `Sen odaktayken ${rows.length} bildirim birikti:\n` + rows.slice(-12).map(r => '• ' + r.text.split('\n')[0].slice(0, 140)).join('\n'); if (this.sink) this.sink(digest); return digest; }
  flushIfModeOver() { const was = this._lastMode; const now = this.mode().name; this._lastMode = now; if (was && was !== 'normal' && now === 'normal') this.flush(); }

  // ================= Context Time Machine =================
  sampleActivity() {
    const ps = `Add-Type @"
using System;using System.Runtime.InteropServices;using System.Text;
public class W{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);}
"@;$h=[W]::GetForegroundWindow();$s=New-Object Text.StringBuilder 512;[void][W]::GetWindowText($h,$s,512);$p=0;[void][W]::GetWindowThreadProcessId($h,[ref]$p);(Get-Process -Id $p).ProcessName+'|'+$s.ToString()`;
    execFile('powershell', ['-NoProfile', '-Command', ps], { env: require('./core/safety').childEnv(), windowsHide: true, timeout: 15000 }, (e, out) => {
      if (e || !out) return; const [app, ...t] = String(out).trim().split('|'); const title = t.join('|').slice(0, 200);
      if (!app || /LockApp|ScreenSaver/i.test(app)) return;
      if (/password|şifre|sifre|bank|login|sign in|2fa|otp|incognito|gizli sekme|inprivate/i.test(title)) return db.prepare('INSERT INTO activity(app,title) VALUES (?,?)').run(app, '[gizli]');
      db.prepare('INSERT INTO activity(app,title) VALUES (?,?)').run(app, title);
      this.recordFootprint({ app, title });
      try { const m = this.mode().name; const tip = m === 'normal' || m === 'focus' ? require('./operator/error-doctor').check({ app, title }) : null; if (tip) this.eventBus.emit('companion:nudge', { text: tip }); } catch (e) {}   // hata doktoru (3. liste D)
      try { const fc = require('./core/guard').killed() ? null : require('./operator/work-rhythm').focusCheck({ app, title }, { mode: this.mode().name }); if (fc) this.eventBus.emit('companion:nudge', { text: fc }); } catch (e) {}   // odak bekcisi (4. liste 5)
      db.exec("DELETE FROM activity WHERE ts < datetime('now','localtime','-90 days')");
    });
  }
  recordFootprint({ app, title, project = null, file = null, tags = [], ts = null } = {}) {
    const rawApp = String(app || '').trim().slice(0, 60);
    const rawTitle = String(title || '').trim().slice(0, 220);
    if (!rawApp || !rawTitle) return { ok: false, skipped: 'empty' };
    if (/password|şifre|sifre|bank|login|sign in|2fa|otp|incognito|gizli sekme|inprivate|1password|bitwarden|keepass/i.test(rawApp + ' ' + rawTitle)) {
      return { ok: false, skipped: 'sensitive_window' };
    }
    const redact = s => { try { return require('./core/secret-scanner').redact(String(s || '')); } catch (e) { return String(s || ''); } };
    const cleanTitle = redact(rawTitle);
    const parts = cleanTitle.split(/\s+[-—·|]\s+/).map(s => s.trim()).filter(Boolean);
    const fileMatch = cleanTitle.match(/([\w.\-]+\.(?:pdf|docx?|xlsx?|pptx?|md|txt|csv|json|py|js|ts|html|css|sql))\b/i);
    const detectedFile = file || (fileMatch ? fileMatch[1] : null);
    const detectedProject = project || (parts.length >= 2 ? parts[parts.length - 2].slice(0, 80) : null);
    const stamp = ts || new Date().toISOString().replace('T', ' ').slice(0, 19);
    const item = {
      id: 'fp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      ts: stamp,
      app: rawApp,
      title: cleanTitle,
      file: detectedFile ? redact(detectedFile) : null,
      project: detectedProject ? redact(detectedProject) : null,
      tags: Array.isArray(tags) ? tags.map(t => String(t).slice(0, 30)).slice(0, 6) : [],
    };
    const ring = get('context:footprints', []);
    const prev = ring[0];
    if (prev && prev.app === item.app && prev.title === item.title) {
      prev.lastTs = stamp;
      prev.dwellCount = (prev.dwellCount || 1) + 1;
      put('context:footprints', ring.slice(0, 200));
      return { ok: true, footprint: prev, merged: true };
    }
    const next = [item, ...(Array.isArray(ring) ? ring : [])].slice(0, 200);
    put('context:footprints', next);
    try {
      const CG = require('./core/context-graph');
      if (detectedProject) {
        CG.addNode('proj:' + detectedProject, 'project', detectedProject);
        if (detectedFile) {
          CG.addNode('file:' + detectedFile, 'file', detectedFile);
          CG.link('proj:' + detectedProject, 'file:' + detectedFile, 'contains');
        }
        if (rawApp) {
          CG.addNode('app:' + rawApp, 'app', rawApp);
          CG.link('proj:' + detectedProject, 'app:' + rawApp, 'uses');
        }
      }
    } catch (e) {}
    return { ok: true, footprint: item };
  }
  recallFootprints(query = '', { day = null, from = '00:00', to = '23:59', limit = 15 } = {}) {
    const ring = get('context:footprints', []);
    const list = Array.isArray(ring) ? ring : [];
    const rawTokens = String(query || '')
      .toLocaleLowerCase('tr-TR')
      .replace(/[^\p{L}\p{N}\s._-]/gu, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 2);
    let expanded = rawTokens;
    try { expanded = require('./core/contextual-mind/memory-retriever').expandTokens(rawTokens); } catch (e) {}
    const filtered = list.filter(fp => {
      if (day && String(fp.ts || '').slice(0, 10) !== day) return false;
      const hm = String(fp.ts || '').slice(11, 16);
      if (day && hm && (hm < from || hm > to)) return false;
      if (!expanded.length) return true;
      const hay = `${fp.app || ''} ${fp.title || ''} ${fp.file || ''} ${fp.project || ''} ${(fp.tags || []).join(' ')}`.toLocaleLowerCase('tr-TR');
      return expanded.some(t => hay.includes(t));
    });
    return filtered.slice(0, Math.min(50, Math.max(1, Number(limit) || 15))).map(fp => {
      const fpMs = Date.parse(String(fp.ts || '').replace(' ', 'T'));
      const coWindows = Number.isFinite(fpMs)
        ? list.filter(other => other.id !== fp.id && Math.abs(Date.parse(String(other.ts || '').replace(' ', 'T')) - fpMs) <= 10 * 60e3)
            .slice(0, 4)
            .map(o => ({ app: o.app, title: o.title, file: o.file || null }))
        : [];
      return { ...fp, coWindows };
    });
  }
  timeline(day, from = '00:00', to = '23:59', query = '') {
    const d = day || new Date().toISOString().slice(0, 10); const a = `${d} ${from}`, b = `${d} ${to}:59`;
    const q = (sql) => { try { return db.prepare(sql).all(a, b); } catch (e) { return []; } };
    const acts = q('SELECT app, title, ts FROM activity WHERE ts BETWEEN ? AND ? ORDER BY ts');
    const apps = {}; for (const x of acts) apps[x.app] = (apps[x.app] || 0) + 5;
    return { day: d, apps: Object.entries(apps).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([app, min]) => ({ app, minutes: min })),
      windows: acts.filter((x, i) => i === 0 || x.title !== acts[i - 1].title).slice(0, 80).map(x => `${x.ts.slice(11, 16)} ${x.app}: ${x.title}`),
      footprints: this.recallFootprints(query, { day: query ? null : d, from, to, limit: 15 }),
      said: q("SELECT content, ts FROM messages WHERE role='user' AND ts BETWEEN ? AND ? ORDER BY ts").map(x => `${x.ts.slice(11, 16)} ${x.content.slice(0, 160)}`),
      mergen: q("SELECT action, detail, ts FROM audit WHERE ts BETWEEN ? AND ? AND action NOT LIKE 'tool:%status%' ORDER BY ts").slice(0, 80).map(x => `${x.ts.slice(11, 16)} ${x.action} ${String(x.detail).slice(0, 100)}`),
      content: q('SELECT id, title, status, ts FROM content WHERE ts BETWEEN ? AND ?'), trades: q('SELECT side, symbol, price, quote, ts FROM trade_orders WHERE ts BETWEEN ? AND ?').length };
  }
  activityOn() { return process.platform === 'win32' && get('activity', true); }

  // ================= Offline survival =================
  async checkNet() {
    let ok = false; try { const r = await fetch('https://www.google.com/generate_204', { signal: AbortSignal.timeout(6000) }); ok = r.status === 204 || r.ok; } catch (e) {}
    if (!ok && !this.offline) { this.offline = true; this.log('Internet yok: Offline Survival — yerel modelle devam, dis islemler kuyrukta.'); this.eventBus.emit('ops:offline', { offline: true }); }
    if (ok && this.offline) { this.offline = false; this.log('Internet geri geldi.'); this.eventBus.emit('ops:offline', { offline: false }); }
  }
  activeContext(opts) { return require('./core/context-graph').activeContext(opts); }
  status() { return { mode: this.mode(), queued: this.queued(), shadow: this.shadow(), offline: this.offline, lastBackup: get('lastBackup', 0) ? new Date(get('lastBackup', 0)).toISOString() : null, backups: this.backups().length, activity: this.activityOn() }; }
}
module.exports = Ops;
