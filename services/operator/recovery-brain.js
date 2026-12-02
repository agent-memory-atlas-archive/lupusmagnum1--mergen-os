// Mergen OS - Recovery Brain (Faz 3). YALNIZCA OKUR: portlar, loglar, Git durumu, yedek metadata, baglanti sagligi, workflow hatalari.
// Cikti: bulgu, kanit, muhtemel neden, etki, duzeltme plani, geri alma ve onay gerektiren adimlar. KOMUT CALISTIRMAZ; yalnizca gosterir.
// Port kontrolu kabuk komutu degil, Node "net" baglantisiyla yapilir. Git yalnizca salt-okunur alt komutlarla.
const fs = require('fs');
const path = require('path');
const net = require('net');
const { execFileSync } = require('child_process');
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS recovery_findings (id INTEGER PRIMARY KEY, run_id TEXT, code TEXT, severity TEXT, finding TEXT, evidence TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);

const ROOT = path.resolve(__dirname, '..', '..');
const PORTS = [{ port: 3000, what: 'HUD' }, { port: 3100, what: 'Affiliate link sunucusu' }, { port: 8012, what: 'Google workspace-mcp' }, { port: 8081, what: 'Yerel LLM' }, { port: 11434, what: 'Ollama' }, { port: 8767, what: 'Masaustu yardimcisi' }, { port: 8768, what: 'Yerel STT' }, { port: 8769, what: 'Yerel ses' }];

const probe = port => new Promise(res => { const s = net.connect({ host: '127.0.0.1', port }); const done = v => { s.destroy(); res(v); }; s.setTimeout(700, () => done(false)); s.once('connect', () => done(true)); s.once('error', () => done(false)); });
const gitRO = args => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 8000, windowsHide: true, env: require('../core/safety').childEnv({ prefixes: ['GIT_'] }) }).trim(); } catch (e) { return null; } };
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };

async function collect(services = {}) {
  const ports = []; for (const p of PORTS) ports.push({ ...p, listening: await probe(p.port) });
  let logTail = []; const lf = path.join(ROOT, 'logs', 'mergen.log');
  if (fs.existsSync(lf)) { const buf = fs.readFileSync(lf, 'utf8'); logTail = buf.split(/\r?\n/).filter(l => /HATA|error|Error|basarisiz|failed|EADDRINUSE|uncaught/i.test(l)).slice(-15).map(l => require('../core/secret-scanner').redact(l).slice(0, 240)); }
  const git = { branch: gitRO(['rev-parse', '--abbrev-ref', 'HEAD']), head: gitRO(['log', '-1', '--format=%h %s']), dirty: (gitRO(['status', '--porcelain']) || '').split('\n').filter(Boolean).length };
  let backups = []; try { backups = require('../core/backup-catalog').list().slice(0, 5); } catch (e) {}
  let integrations = []; try { integrations = services.integrations ? services.integrations.list().map(s => ({ id: s.id, state: s.state, lastError: s.lastError })) : []; } catch (e) {}
  const wfErrors = all("SELECT detail, ts FROM audit WHERE actor='scheduler' AND ok=0 AND ts > datetime('now','localtime','-3 days') ORDER BY id DESC LIMIT 10");
  const errors24 = all("SELECT action, COUNT(*) n FROM audit WHERE ok=0 AND ts > datetime('now','localtime','-1 day') GROUP BY action ORDER BY n DESC LIMIT 8");
  return { ports, logTail, git, backups, integrations, wfErrors, errors24 };
}

// Saf analiz (test edilebilir): toplanan kanittan bulgu ve plan uretir
function analyze(e) {
  const F = []; const add = (code, severity, finding, evidence, cause, impact, plan, rollback, approval = []) => F.push({ code, severity, finding, evidence, likelyCause: cause, impact, fixPlan: plan, rollback, needsApproval: approval });
  const hud = e.ports.find(p => p.port === 3000);
  if (hud && !hud.listening) add('hud-down', 'high', 'HUD (3000) dinlemiyor', 'Port 3000 baglantisi reddedildi', 'Mergen calismiyor veya acilista hata verdi', 'HUD, onay kuyrugu ve telefon erisimi kullanilamaz', ['logs/mergen.log son hatalari inceleyin', 'Test modunda baslatip acilis loglarini okuyun: $env:MERGEN_TEST_MODE=\'1\'; npm start'], 'Yeniden baslatma oncesi DB yedegi: node scripts/db-backup.js pre-restart', ['Mergen\'i baslatma/yeniden baslatma']);
  if (e.logTail.some(l => /EADDRINUSE/.test(l))) add('port-conflict', 'warn', 'Port cakismasi kaydi var', e.logTail.filter(l => /EADDRINUSE/.test(l)).slice(-1).join(''), 'Ayni portta baska bir surec (eski Mergen?) calisiyor', 'Ilgili servis acilamadi', ['Portu tutan sureci belirleyin (gorev yoneticisi)', 'Eski sureci kendi terminalinde durdurun'], 'Yok', ['Surec durdurma']);
  if (e.git.dirty > 0) add('git-dirty', 'info', `${e.git.dirty} commit edilmemis degisiklik`, `HEAD: ${e.git.head || '?'}`, 'Devam eden calisma', 'Geri alma noktasi belirsizlesebilir', ['git status ile inceleyin; gerekirse commit edin'], 'git stash (kullanici karari)', []);
  const m = e.backups.find(b => b.source === 'manual');
  if (!m) add('no-backup', 'warn', 'Dogrulanmis manuel yedek yok', 'backups/manual bos', 'Yedek alinmamis', 'Hatali migration/veri kaybinda geri donus yok', ['node scripts/db-backup.js manuel'], '—', []);
  else if (m.integrity && m.integrity !== 'ok') add('backup-integrity', 'high', 'Son yedegin butunlugu bozuk', `${m.id}: ${m.integrity}`, 'Kopyalama sirasinda hata', 'Geri donus guvenilmez', ['Yeni yedek alin', 'HUD > Guvenlik > Yedekler > Dogrula'], '—', []);
  for (const i of e.integrations.filter(x => x.lastError)) add('integration-error', 'warn', `${i.id} baglantisinda hata`, String(i.lastError).slice(0, 160), 'Kimlik suresi dolmus veya servis erisilemiyor', 'Bu servisin araclari calismaz', ['HUD > Baglantilar > Baglantiyi test et', 'Gerekirse yeniden bagla (onay ister)'], 'Baglantiyi kes', ['OAuth/yeniden baglanma']);
  if (e.wfErrors.length >= 3) add('workflow-errors', 'warn', `Son 3 gunde ${e.wfErrors.length} workflow hatasi`, e.wfErrors.slice(0, 3).map(w => `${w.ts} ${String(w.detail).slice(0, 80)}`).join(' | '), 'LLM/baglanti hatasi veya hatali prompt', 'Otomasyonlar sessizce islemiyor olabilir', ['HUD > Operator > Workflow sagligi', 'Sorunlu workflow\'u devre disi birakin (silmeden)'], 'Workflow\'u yeniden etkinlestirin', []);
  for (const l of e.logTail.filter(x => /uncaught|KRITIK/i.test(x)).slice(-2)) add('crash', 'high', 'Kritik hata/cokme kaydi', l, 'Yakalanmamis hata', 'Surec kontrollu kapandi', ['Hata yigininin ilk satirindaki dosyayi inceleyin', 'git log ile son degisikligi bulun'], 'git revert <commit>', ['Yeniden baslatma']);
  if (!F.length) add('ok', 'info', 'Belirgin sorun bulunmadi', 'Tum kontroller gecti', '—', '—', [], '—', []);
  const order = { high: 0, warn: 1, info: 2 }; return F.sort((a, b) => order[a.severity] - order[b.severity]);
}

async function run(services = {}, { record = true } = {}) {
  const evidence = await collect(services); const findings = analyze(evidence); const runId = new Date().toISOString();
  if (record) for (const f of findings) { try { db.prepare('INSERT INTO recovery_findings(run_id,code,severity,finding,evidence) VALUES (?,?,?,?,?)').run(runId, f.code, f.severity, f.finding, String(f.evidence).slice(0, 500)); } catch (e) {} }
  return { runId, readOnly: true, commandsExecuted: 0, evidence, findings };
}
module.exports = { collect, analyze, run, probe, PORTS };
