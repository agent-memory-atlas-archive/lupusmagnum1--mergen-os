// Mergen OS - hazir salt-okunur sistem komutlari ve PowerShell onay karti aciklamasi (sysinfo/1).
// Kullanici karari 2026-10-16 (docs/TAM-YETKI-PLANI.md, 6. adim).
// - system_status({ what }) (K0, onaysiz): processes (calisan programlar ve bellek), disks (surucu doluluk), network (bagdastiricilar, IP, Wi-Fi),
//   programs (kurulu programlar; kayit defteri yalniz OKUNUR), ports (dinleyen TCP baglanti noktalari). Sabit program + sabit arguman;
//   kullanici/model metni komuta GIRMEZ (yalniz sonuc suzgeci). PowerShell yok. Arac ana listede ve Core'da zaten vardi: yeni arac eklenmedi.
// - run_powershell K3 kalir (her seferinde onay, kalici izne kapali). Onay kartina komutun ne yapacagi duz Turkce yazilir (explain).
//   K4 (asla): guvenlik yazilimini/guvenlik duvarini kapatma, golge kopyalari ya da Cop'u silme, onyukleme/disk bicimlendirme, sifreli komut,
//   internetten indirip calistirma, Funnel, kullanici/yetki degistirme -> calistirilmaz (psBlock).
// Gerekce (yeni dosya): tools.js'teki system_status yalniz os modulunu okuyordu; ayrintili sorgular ve PowerShell kurallari ayri modulde test edilir.
'use strict';
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const VERSION = 'sysinfo/1';
const WHAT = Object.freeze(['processes', 'disks', 'network', 'programs', 'ports']);
const LIMITS = Object.freeze({ processes: 25, programs: 120, ports: 60, timeoutMs: 20000 });
const fail = (code, message) => Object.assign(new Error(message || code), { code });
const txt = (s, n = 80) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');
function run(file, args, { exec = execFile } = {}) {
  return new Promise(resolve => exec(file, args, { env: require('../core/safety').childEnv(), windowsHide: true, timeout: LIMITS.timeoutMs, maxBuffer: 16 << 20 },
    (err, stdout) => resolve({ ok: !err, out: String(stdout || '') })));
}

// ---- ayristiricilar (saf)
const csvRow = l => { const out = []; const rx = /"((?:[^"]|"")*)"/g; let m; while ((m = rx.exec(l))) out.push(m[1].replace(/""/g, '"')); return out; };
function parseTasklist(text) {
  const by = new Map();
  for (const l of String(text || '').split(/\r?\n/)) { const c = csvRow(l); if (c.length < 5) continue; const pid = Number(c[1]); const kb = Number(String(c[4]).replace(/[^\d]/g, '')) || 0;
    const k = c[0].toLowerCase(); const e = by.get(k) || { name: txt(c[0], 60), count: 0, memMb: 0, pids: [] }; e.count++; e.memMb += kb / 1024; if (e.pids.length < 5) e.pids.push(pid); by.set(k, e); }
  return [...by.values()].map(e => ({ ...e, memMb: Math.round(e.memMb) })).sort((a, b) => b.memMb - a.memMb);
}
function parseReg(text) {
  const out = []; let cur = null; const push = () => { if (cur && cur.name && !cur.system) out.push({ name: cur.name, version: cur.version || null, publisher: cur.publisher || null }); };
  for (const l of String(text || '').split(/\r?\n/)) {
    if (/^HKEY_/i.test(l)) { push(); cur = {}; continue; } if (!cur) continue;
    const m = l.match(/^\s+(\S+)\s+REG_\w+\s+(.*)$/); if (!m) continue; const [, k, v] = m;
    if (k === 'DisplayName') cur.name = txt(v); else if (k === 'DisplayVersion') cur.version = txt(v, 40); else if (k === 'Publisher') cur.publisher = txt(v, 60); else if (k === 'SystemComponent' && /0x1/.test(v)) cur.system = true;
  }
  push(); const seen = new Set(); return out.filter(p => { const k = fold(p.name); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}
function parseNetstat(text) {
  const out = [];
  for (const l of String(text || '').split(/\r?\n/)) { const m = l.trim().match(/^TCP\s+(\S+):(\d+)\s+(\S+)\s+(\S+)\s+(\d+)$/i); if (!m) continue;
    if (!/^(0\.0\.0\.0|\[::\]):0$/.test(m[3])) continue; out.push({ address: m[1], port: Number(m[2]), pid: Number(m[5]) }); }
  const seen = new Set(); return out.filter(p => { const k = p.port + ':' + p.pid; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.port - b.port);
}
function parseWlan(text) {
  const r = {}; for (const l of String(text || '').split(/\r?\n/)) { const m = l.match(/^\s*([^:]{2,30}?)\s*:\s*(.+?)\s*$/); if (!m) continue; const k = fold(m[1]);
    if (k === 'ssid' && !r.ssid) r.ssid = txt(m[2], 40); else if (/^(signal|sinyal)$/.test(k)) r.signal = txt(m[2], 10); else if (/^(state|durum)$/.test(k) && !r.state) r.state = txt(m[2], 30); }
  return r.ssid || r.state ? r : null;
}

// ---- sorgular
async function processes(deps) { const r = await run('tasklist', ['/fo', 'csv', '/nh'], deps); const l = parseTasklist(r.out); return { total: l.reduce((n, e) => n + e.count, 0), top: l.slice(0, LIMITS.processes) }; }
function disks({ statfs = fs.statfsSync, exists = fs.existsSync } = {}) {
  const out = []; for (let c = 65; c <= 90; c++) { const d = String.fromCharCode(c) + ':\\'; try { if (!exists(d)) continue; const s = statfs(d); const total = s.blocks * s.bsize, free = s.bavail * s.bsize; if (!total) continue;
    out.push({ drive: d.slice(0, 2), totalGb: +(total / 2 ** 30).toFixed(1), freeGb: +(free / 2 ** 30).toFixed(1), usedPct: Math.round((1 - free / total) * 100) }); } catch (e) {} }
  return { drives: out };
}
async function network(deps = {}) {
  const ifs = deps.interfaces || os.networkInterfaces(); const adapters = Object.entries(ifs).map(([name, a]) => ({ name: txt(name, 60), ipv4: (a || []).filter(x => x.family === 'IPv4' || x.family === 4).filter(x => !x.internal).map(x => x.address) })).filter(a => a.ipv4.length);
  const w = await run('netsh', ['wlan', 'show', 'interfaces'], deps); return { adapters, wifi: parseWlan(w.out) };
}
const UNINSTALL = ['HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'];
async function programs({ filter = '' } = {}, deps = {}) {
  let all = []; for (const k of UNINSTALL) { const r = await run('reg', ['query', k, '/s'], deps); all = all.concat(parseReg(r.out)); }
  const seen = new Set(); all = all.filter(p => { const k = fold(p.name); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const f = fold(txt(filter, 60)); const hit = f ? all.filter(p => fold(p.name).includes(f) || fold(p.publisher).includes(f)) : all;
  return { total: all.length, ...(f ? { filter: txt(filter, 60), matches: hit.length } : {}), programs: hit.slice(0, LIMITS.programs), truncated: hit.length > LIMITS.programs };
}
async function ports(deps) {
  const [n, t] = await Promise.all([run('netstat', ['-ano', '-p', 'tcp'], deps), run('tasklist', ['/fo', 'csv', '/nh'], deps)]);
  const name = new Map(); for (const l of t.out.split(/\r?\n/)) { const c = csvRow(l); if (c.length >= 2) name.set(Number(c[1]), txt(c[0], 60)); }
  const l = parseNetstat(n.out).map(p => ({ ...p, process: name.get(p.pid) || null })); return { listening: l.slice(0, LIMITS.ports), total: l.length };
}
async function query(what, a = {}, deps = {}) {
  if (!WHAT.includes(what)) throw fail('SYSINFO_WHAT_INVALID', 'what: ' + WHAT.join(', '));
  const out = what === 'processes' ? await processes(deps) : what === 'disks' ? disks(deps) : what === 'network' ? await network(deps) : what === 'programs' ? await programs(a, deps) : await ports(deps);
  return { what, ...out };
}

// ---- PowerShell: K4 engel listesi ve duz Turkce aciklama (saf)
const BLOCK = [
  [/-enc(odedcommand)?\b|frombase64string/i, 'sifreli/gizlenmis komut (ne yaptigi okunamiyor)'],
  [/(invoke-webrequest|\biwr\b|\bcurl\b|\bwget\b|downloadstring|downloadfile|start-bitstransfer|invoke-restmethod|\birm\b)[\s\S]*(invoke-expression|\biex\b|start-process|\.exe|\.ps1|\.msi)|(invoke-expression|\biex\b)[\s\S]*(http|downloadstring)/i, 'internetten indirip calistirma'],
  [/set-mppreference[\s\S]*-disable|add-mppreference[\s\S]*-exclusion|uninstall-windowsfeature[\s\S]*defender|\bsc(\.exe)?\s+(stop|config|delete)\s+windefend|disableantispyware|tamperprotection/i, 'Windows Defender / guvenlik yazilimini kapatma'],
  [/set-netfirewallprofile[\s\S]*-enabled\s+\$?false|netsh\s+(adv)?firewall\s+set[\s\S]*\boff\b|disable-netfirewall/i, 'guvenlik duvarini kapatma'],
  [/vssadmin[\s\S]*delete|wbadmin[\s\S]*delete|clear-recyclebin|\bcipher\s+\/w|remove-item[\s\S]*\$recycle\.bin/i, 'yedekleri, golge kopyalari ya da Geri Donusum Kutusunu kalici silme'],
  [/\bbcdedit\b|\bformat(-volume)?\s+[a-z]:|\bformat-volume\b|\bclear-disk\b|\binitialize-disk\b|\bdiskpart\b|remove-partition/i, 'onyukleme ayari ya da disk bicimlendirme'],
  [/tailscale\s+(funnel|serve)/i, 'Tailscale Funnel/Serve (hicbir kosulda acilmaz)'],
  [/(new-localuser|add-localgroupmember|net\s+user\s+\S+\s+\S+\s*\/add|net\s+localgroup\s+administrators)/i, 'kullanici hesabi ya da yonetici grubu degistirme'],
  [/set-executionpolicy\s+(unrestricted|bypass)|reg(\.exe)?\s+add[\s\S]*\\policies\\system[\s\S]*enablelua|consentpromptbehavior/i, 'yonetici izni (UAC) ya da betik guvenligini gevsetme'],
];
function psBlock(command) { const c = String(command || ''); for (const [rx, why] of BLOCK) if (rx.test(c)) return why; return null; }
const EFFECTS = [
  [/\b(remove-item|\brm\b|\bdel\b|\berase\b|\brmdir\b|\brd\b|remove-\w+)/i, 'SILER', 3], [/\b(stop-process|\bkill\b|taskkill|stop-service|stop-computer|restart-computer|shutdown)/i, 'DURDURUR / KAPATIR', 3],
  [/\b(set-itemproperty|new-itemproperty|reg(\.exe)?\s+(add|delete)|hkcu:|hklm:)/i, 'KAYIT DEFTERINI degistirir', 3], [/\b(set-service|new-service|sc(\.exe)?\s+(config|create)|register-scheduledtask|schtasks)/i, 'servis ya da zamanlanmis gorev degistirir', 3],
  [/\b(install-module|install-package|winget\s+install|choco\s+install|msiexec)/i, 'program/modul KURAR', 3], [/\b(invoke-webrequest|\biwr\b|\bcurl\b|\bwget\b|invoke-restmethod|\birm\b|start-bitstransfer)/i, 'internete baglanir / dosya indirir', 2],
  [/\b(move-item|\bmove\b|\bmv\b|rename-item|\bren\b|copy-item|\bcopy\b|\bcp\b|set-content|add-content|out-file|new-item|\bmkdir\b|>>?)/i, 'dosya olusturur, yazar, tasir ya da kopyalar', 2],
  [/\b(set-\w+|enable-\w+|disable-\w+|start-service|start-process|\bstart\b)/i, 'ayar degistirir ya da program baslatir', 2],
  [/\b(get-\w+|test-\w+|select-\w+|measure-\w+|where-object|format-\w+|\bdir\b|\bls\b|\bcat\b|\btype\b|ipconfig|systeminfo|tasklist|netstat|whoami|hostname|\bping\b)/i, 'bilgi OKUR', 0],
];
function explain(command) {
  const c = String(command || ''); const block = psBlock(c); const hits = EFFECTS.filter(([rx]) => rx.test(c)); const level = hits.reduce((m, h) => Math.max(m, h[2]), hits.length ? 0 : 2);
  const what = [...new Set(hits.map(h => h[1]))]; const notes = [];
  if (/-recurse\b|\/s\b/i.test(c)) notes.push('alt klasorlerle birlikte'); if (/-force\b|\/f\b/i.test(c)) notes.push('zorla (soru sormadan)');
  if (/[a-z]:\\windows|\\system32|program files/i.test(c)) notes.push('SISTEM klasorune dokunur'); if (/\*|\?/.test(c) && level >= 2) notes.push('joker karakterle birden cok ogeye');
  const tag = block ? 'ENGELLI' : ['okuma', 'okuma', 'degisiklik', 'GERI ALINAMAZ olabilir'][level];
  return { block, level, text: (block ? 'CALISTIRILMAZ (' + block + ')' : 'Ne yapar: ' + (what.length ? what.join(', ') : 'taninmayan komut (dikkatle inceleyin)')) + ' · etki: ' + tag + (notes.length ? ' · ' + notes.join(', ') : '') };
}
module.exports = { VERSION, WHAT, LIMITS, parseTasklist, parseReg, parseNetstat, parseWlan, disks, query, psBlock, explain };
