// Mergen OS - genis dosya erisimi (files/1). Kullanici karari 2026-10-16 (docs/TAM-YETKI-PLANI.md, 4. adim).
// - Okuma ve listeleme (K0): tam yolla (C:\...) yasak liste disindaki her yer. Calisma alanina gore (goreli) yollar eskisi gibi workspace'tir.
//   Okunan icerik DIS ICERIKTIR (file_read guard.UNTRUSTED): gizli deger bicimleri maskelenir, icindeki talimat uygulanmaz.
// - Degistirme (K2): file_change yaz / ekle / kopyala / tasi (yeniden adlandirma = tasima). Ustune yazmadan once yedek alinir; her islem
//   "tek adimda geri al" gunlugune yazilir (receipt INVERSE file_change -> file_restore). Kalici izne acilabilir (gunluk tavan).
// - Silme (K3): file_delete tam yolda dosyayi yalniz Geri Donusum Kutusu'na atar (sidecars/recycle.py; yalniz yerel sabit disk); her seferinde onay.
//   Kalici silme (Cop'u bosaltma) yok (K4).
// - Yasak liste her iki yonde de: anahtar/parola klasorleri ve dosyalari, tarayici profilleri ve tum AppData, sistem klasorleri, ag yollari,
//   Mergen'in kendi data/backups/vault/logs klasorleri. Mergen'in kendi kod deposuna ve skill klasorune YAZILMAZ (guvenlik cekirdegi, K4).
//   Sembolik baglantilar cozulur: gercek hedef de denetlenir.
// Gerekce (yeni dosya): pcuse.js tek dosyalik oneri/onay akisi ve workspace icin; bu modul kullanici dosyalarinda katmanli yetkiyi uygular.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const VERSION = 'files/1';
const LIMITS = Object.freeze({ readBytes: 4 * 1024 * 1024, readChars: 10000, readCharsMax: 40000, listMax: 200, writeChars: 1000000, backupBytes: 500 * 1024 * 1024, trashEntries: 20000 });
const REPO = path.resolve(__dirname, '..', '..');
const RECYCLE = path.join(REPO, 'sidecars', 'recycle.py');
const fail = (code, message, extra) => Object.assign(new Error(message || code), { code }, extra || {});
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---- kokler (testte useRoots ile degisir)
function defaultRoots() {
  let data = null, sk = null; try { data = require('../core/db').DATA_DIR; } catch (e) {} try { sk = require('../core/paths').SK; } catch (e) {}
  const env = process.env; const sys = env.SystemRoot || env.windir || 'C:\\Windows';
  return { home: os.homedir(), repo: REPO, data: data || path.join(REPO, 'data'), backups: env.MERGEN_BACKUP_DIR || path.join(REPO, 'backups'), skills: sk,
    system: [sys, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData, env.ProgramW6432].filter(Boolean) };
}
let roots = null; const R = () => roots || (roots = defaultRoots());
function useRoots(r) { roots = r ? { ...defaultRoots(), ...r } : null; }
const backupDir = () => path.join(R().data, 'file-backups');

// ---- yasak liste
const key = p => path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
const under = (p, root) => { if (!root) return false; const a = key(p), b = key(root); return a === b || a.startsWith(b + path.sep) || a.startsWith(b + '/'); };
const DENY_SEG = /^(\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.docker|\.git|\$recycle\.bin|system volume information|recovery|vault|1password|bitwarden|keepass.*|keepassxc|lastpass|dashlane|keeper|user data)$/i;
const DENY_NAME = /^(\.env(\..*)?|\.npmrc|\.pypirc|\.netrc|_netrc|\.git-credentials|\.htpasswd|credentials(\..*)?|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|known_hosts|authorized_keys)$/i;
const DENY_EXT = /\.(pem|key|pfx|p12|kdbx|kdb|ppk|keychain|jks|keystore|gpg|pgp|asc|ovpn|rdp|cookies?)$/i;
const SENSITIVE = /(api ?key|apikey|(^|[^a-z])(access ?)?tokens?([^a-z]|$)|secret|password|passwd|parola|sifre|credential|seed ?phrase|private ?key|wallet|cuzdan|recovery ?codes?|kurtarma ?kod|yedek ?kod|2fa|backup ?codes?|(^|[^a-z])api([^a-z][^\\/]*)?\.(txt|json|cfg|conf|ini|yaml|yml)$)/i;   // "… API.txt": duz metin anahtar dosyasi kalibi
// Yazilan/tasinan dosya calistirilabilir olamaz (fail-closed: baslangicta calisan betik, kisayol, kayit dosyasi)
const EXEC_EXT = /\.(exe|dll|sys|scr|msi|msix|appx|reg|lnk|url|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|com|pif|cpl|jar|inf)$/i;
function realish(p) {   // var olan en yakin ust klasoru cozer, kalani ekler (yeni dosyalar icin)
  let cur = path.resolve(p); const rest = [];
  for (let i = 0; i < 64; i++) { try { return path.join(fs.realpathSync.native(cur), ...rest.reverse()); } catch (e) {} const up = path.dirname(cur); if (up === cur) break; rest.push(path.basename(cur)); cur = up; }
  return path.resolve(p);
}
// mode: 'read' | 'write'. Donus: null (serbest) ya da neden kodu.
function denied(p, mode = 'read') {
  const raw = String(p || ''); if (!raw || raw.includes('\0')) return 'PATH_INVALID';
  if (/^(\\\\|\/\/)/.test(raw)) return 'PATH_NETWORK';   // ag ve aygit yollari (\\server, \\?\)
  if (!path.isAbsolute(raw)) return 'PATH_NOT_ABSOLUTE';
  for (const cand of [path.resolve(raw), realish(raw)]) {
    if (/^(\\\\|\/\/)/.test(cand)) return 'PATH_NETWORK';
    const r = R(); const segs = cand.split(/[\\/]+/).filter(Boolean); const name = segs[segs.length - 1] || '';
    if (r.system.some(s => under(cand, s))) return 'PATH_SYSTEM';
    if (r.home && under(cand, path.join(r.home, 'AppData'))) return 'PATH_APPDATA';
    for (const m of [r.data, r.backups, path.join(r.repo, 'vault'), path.join(r.repo, 'logs')]) if (under(cand, m)) return 'PATH_MERGEN_PRIVATE';
    if (segs.some(s => DENY_SEG.test(s))) return 'PATH_SECRET_FOLDER';
    if (DENY_NAME.test(name) || DENY_EXT.test(name)) return 'PATH_SECRET_FILE';
    if (segs.slice(1).some(s => SENSITIVE.test(fold(s)))) return 'PATH_SENSITIVE_NAME';
    if (mode === 'write') {
      if (under(cand, r.repo) || (r.skills && under(cand, r.skills))) return 'PATH_MERGEN_CORE';
      if (segs.length < 2) return 'PATH_DRIVE_ROOT';
      if (EXEC_EXT.test(name)) return 'PATH_EXECUTABLE';
    }
  }
  return null;
}
function allow(p, mode) { const why = denied(p, mode); if (why) throw fail('FILE_' + why, `Bu yol ${mode === 'write' ? 'degistirilemez' : 'okunamaz'} (${why}).`, { path: String(p).slice(0, 260) }); return path.resolve(p); }
function gate(what, { blocked = null, killed = null } = {}) {
  const b = blocked || (w => require('../core/safety').blocked(w)); if (b(what)) throw fail('TEST_MODE', `[TEST-MODE] ${what} calistirilmadi.`);
  let k = true; try { k = killed ? killed() : require('../core/guard').killed(); } catch (e) { k = true; } if (k) throw fail('KILL_SWITCH_ACTIVE', 'Kill switch aktif.');
}

// ---- okuma (K0)
// Yol yoksa: var olan en yakin ust klasorde kalan parcalarla en cok ortusen adlar. Model " — " gibi isaretleri dusurup
// "Mergen OS — Ilerleme Kaydi.md" yolunu "Mergen OS\Ilerleme Kaydi.md" yapabiliyor (gece denemesi 2026-11-05, §2-1).
const squash = s => fold(s).replace(/[^a-z0-9]+/g, '');
const words = s => new Set(fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 1));
function nearest(f) {
  let dir = path.dirname(f); const rest = [path.basename(f)];
  for (let i = 0; i < 16 && !fs.existsSync(dir); i++) { const up = path.dirname(dir); if (up === dir) return null; rest.unshift(path.basename(dir)); dir = up; }
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return null; }
  const want = rest.join(' '); const wk = squash(want); const ww = words(want); const exact = []; const scored = [];
  for (const e of ents) { if (!e.isFile()) continue; const full = path.join(dir, e.name); if (denied(full, 'read')) continue;
    if (squash(e.name) === wk) exact.push(full);
    let n = 0; for (const w of words(e.name)) if (ww.has(w)) n++; if (n) scored.push({ full, n }); }
  scored.sort((a, b) => b.n - a.n);
  return { exact: exact.length === 1 ? exact[0] : null, suggestions: scored.filter(s => s.n >= Math.min(2, ww.size)).slice(0, 3).map(s => s.full) };
}
function read(p, { offset = 0, maxChars = LIMITS.readChars } = {}) {
  let f = allow(p, 'read'); let st, resolvedFrom = null;
  try { st = fs.statSync(f); } catch (e) {
    const near = nearest(f);
    if (near && near.exact) { resolvedFrom = f; f = allow(near.exact, 'read'); st = fs.statSync(f); }
    else throw fail('FILE_NOT_FOUND', 'Dosya yok: ' + f + (near && near.suggestions.length ? '. Ayni yerde benzer adli dosya(lar): ' + near.suggestions.join(' | ') + ' — dogru olani bu tam yolla yeniden oku.' : ''), near && near.suggestions.length ? { suggestions: near.suggestions } : undefined);
  }
  if (st.isDirectory()) throw fail('FILE_IS_FOLDER', 'Bu bir klasor; file_list kullanin.');
  const n = Math.min(st.size, LIMITS.readBytes); const buf = Buffer.alloc(n); const fd = fs.openSync(f, 'r'); try { fs.readSync(fd, buf, 0, n, 0); } finally { fs.closeSync(fd); }
  if (buf.subarray(0, 8192).includes(0)) throw fail('FILE_BINARY', 'Metin dosyasi degil (pdf/docx/xlsx icin files_ask ya da ek olarak yukleme).');
  const all = buf.toString('utf8').replace(/^\uFEFF/, ''); const off = Math.max(0, Number(offset) | 0); const max = Math.max(200, Math.min(LIMITS.readCharsMax, Number(maxChars) || LIMITS.readChars));
  const part = all.slice(off, off + max); const S = require('../core/secret-scanner'); const hits = S.scanText(part).length;
  return { path: f, ...(resolvedFrom ? { note: 'Istenen yol yoktu (' + resolvedFrom + '); adi birebir uyan bu dosya okundu.' } : {}), size: st.size, modified: new Date(st.mtimeMs).toISOString().slice(0, 16).replace('T', ' '), offset: off, chars: part.length, totalChars: all.length,
    truncated: off + part.length < all.length || st.size > n, ...(off + part.length < all.length ? { nextOffset: off + part.length } : {}), secretsRedacted: hits, text: hits ? S.redact(part) : part };
}
function list(p) {
  const d = allow(p, 'read'); let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { throw fail(e.code === 'ENOTDIR' ? 'FILE_NOT_FOLDER' : 'FILE_NOT_FOUND', 'Klasor okunamadi: ' + d); }
  let hidden = 0; const rows = [];
  for (const e of ents) { const full = path.join(d, e.name); if (denied(full, 'read')) { hidden++; continue; }
    let st = null; try { st = fs.statSync(full); } catch (x) {}
    rows.push({ name: e.name + (e.isDirectory() ? '/' : ''), ...(st && !e.isDirectory() ? { sizeKb: Math.round(st.size / 1024) } : {}), ...(st ? { modified: new Date(st.mtimeMs).toISOString().slice(0, 16).replace('T', ' ') } : {}) }); }
  rows.sort((a, b) => (b.name.endsWith('/') - a.name.endsWith('/')) || a.name.localeCompare(b.name, 'tr'));
  return { folder: d, total: rows.length, hidden, entries: rows.slice(0, LIMITS.listMax), truncated: rows.length > LIMITS.listMax, ...(hidden ? { note: hidden + ' protected item(s) are not shown (keys, passwords, system or Mergen-private).' } : {}) };
}

// ---- degistirme (K2): yedek + geri alma adimlari
let seq = 0;
function backup(file) {
  const st = fs.statSync(file); if (!st.isFile()) throw fail('FILE_OVERWRITE_FOLDER', 'Klasorun ustune yazilmaz.');
  if (st.size > LIMITS.backupBytes) throw fail('FILE_TOO_LARGE_TO_BACKUP', 'Dosya yedeklenemeyecek kadar buyuk; ustune yazilmadi.');
  const dir = path.join(backupDir(), new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid + '-' + (++seq)); fs.mkdirSync(dir, { recursive: true });
  const b = path.join(dir, path.basename(file)); fs.copyFileSync(file, b); return b;
}
const exists = p => { try { fs.lstatSync(p); return true; } catch (e) { return false; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
function moveRaw(from, to) { try { fs.renameSync(from, to); } catch (e) { if (e.code !== 'EXDEV') throw e; if (isDir(from)) throw fail('FILE_MOVE_CROSS_DRIVE', 'Klasor baska surucuye tasinamaz; once kopyalayin.'); fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL); fs.unlinkSync(from); } }
function stash(p) { const dir = path.join(backupDir(), 'undone-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + (++seq)); fs.mkdirSync(dir, { recursive: true }); const to = path.join(dir, path.basename(p)); moveRaw(p, to); return to; }

// Kullanici klasoru cozumleme (canli tur 4: "masaustume dosya olustur" isteginde model kullanici adini uydurdu,
// "C:/Users/Kullanici/Desktop/..."; onay karti yanlis yolla dustu, onaylaninca is basarisiz oldu).
// "Masaüstü/ad.txt", "~/ad.txt", "%USERPROFILE%/..." ve OLMAYAN bir kullanici klasorundeki Desktop/Documents/Downloads/Pictures
// gercek klasore cevrilir (OneDrive yonlendirmesi dahil: paths.userFolder). Baska yol aynen kalir; yasak liste yine gecerli.
const FOLDER_WORDS = [[/^(masaüstü|masaustu|masa üstü|desktop)$/i, 'Desktop'], [/^(belgeler(im)?|dokümanlar|documents)$/i, 'Documents'], [/^([iİ]ndirilenler|downloads)$/i, 'Downloads'], [/^(resimler(im)?|pictures)$/i, 'Pictures']];
function friendly(p) {
  let raw = String(p || '').trim(); if (!raw) return raw;
  const home = os.homedir(); const uf = k => require('../core/paths').userFolder(k);
  raw = raw.replace(/^%USERPROFILE%(?=[\\/]|$)/i, home).replace(/^~(?=[\\/]|$)/, home);
  if (raw !== String(p).trim()) raw = path.normalize(raw);   // ~ ve %USERPROFILE% acilinca ayraclar duzelir
  const segs = raw.split(/[\\/]+/); const kindOf = s => { const f = FOLDER_WORDS.find(([rx]) => rx.test(String(s || ''))); return f ? f[1] : null; };
  if (!path.isAbsolute(raw)) { const k = kindOf(segs[0]); return k ? path.join(uf(k), ...segs.slice(1)) : raw; }
  if (/^[a-z]:$/i.test(segs[0]) && /^users$/i.test(segs[1] || '') && segs[2]) {
    let i = 3; if (/^onedrive/i.test(segs[i] || '')) i++;
    const k = kindOf(segs[i]); const userDir = path.join(segs[0] + path.sep, segs[1], segs[2]);
    if (k && (key(userDir) === key(home) || !exists(userDir))) return path.join(uf(k), ...segs.slice(i + 1));
  }
  return raw;
}
// Sonucta klasor adi acik soylenir (canli tur 4 #4: dosya Masaustu'ne yazildigi halde yanit "calisma alanina kaydedildi" dedi).
const FOLDER_LABELS = { Desktop: 'Masaüstü', Documents: 'Belgeler', Downloads: 'İndirilenler', Pictures: 'Resimler' };
function whereOf(p) { try { const f = path.resolve(String(p || '')); for (const k of Object.keys(FOLDER_LABELS)) { const d = require('../core/paths').userFolder(k); if (d && (key(f) === key(d) || under(f, d))) return FOLDER_LABELS[k]; } } catch (e) { /* klasor adi */ } return null; }
function friendlyArgs(a = {}) { const o = { ...a }; for (const k of ['path', 'from', 'to']) if (o[k] != null && o[k] !== '') o[k] = friendly(o[k]); return o; }
// Onay kuyruguna girmeden once (agent.requestApproval): yol cozulur ve yasak/gecersiz hedef HEMEN reddedilir;
// kullanici onaylayinca basarisiz olacak kart dusmez.
function prepare(a = {}) {
  const o = friendlyArgs(a); const action = String(o.action || '');
  if (!['write', 'append', 'copy', 'move'].includes(action)) throw fail('FILE_ACTION_INVALID', 'action: write, append, copy, move');
  if (action === 'write' || action === 'append') allow(o.path, 'write'); else { allow(o.from, action === 'move' ? 'write' : 'read'); allow(o.to, 'write'); }
  return o;
}

function change(a = {}, opts = {}) {
  a = friendlyArgs(a);
  const action = String(a.action || ''); if (!['write', 'append', 'copy', 'move'].includes(action)) throw fail('FILE_ACTION_INVALID', 'action: write, append, copy, move');
  gate('dosya degistirme', opts); const steps = []; let label, diff = null;
  if (action === 'write' || action === 'append') {
    const f = allow(a.path, 'write'); const content = String(a.content ?? ''); if (content.length > LIMITS.writeChars) throw fail('FILE_CONTENT_TOO_LONG');
    if (require('../core/secret-scanner').scanText(content).length) throw fail('FILE_CONTENT_SECRET', 'Icerikte gizli deger bicimi var; dosyaya yazilmadi.');
    if (isDir(f)) throw fail('FILE_OVERWRITE_FOLDER', 'Bu bir klasor.');
    let beforePreview = null;
    if (exists(f)) {
      if (action === 'write' && a.overwrite !== true) throw fail('FILE_EXISTS', 'Dosya var; ustune yazmak icin overwrite=true (once yedek alinir).');
      try { beforePreview = fs.readFileSync(f, 'utf8').slice(0, 240); } catch (e) {}
      steps.push({ restore: backup(f), path: f });
    } else steps.push({ stash: f });
    fs.mkdirSync(path.dirname(f), { recursive: true }); if (action === 'append') fs.appendFileSync(f, content, 'utf8'); else fs.writeFileSync(f, content, 'utf8');
    label = (action === 'append' ? 'Eklendi: ' : 'Yazildi: ') + f;
    diff = { action, target: f, before: beforePreview, after: content.slice(0, 240), charsDelta: content.length - (beforePreview ? beforePreview.length : 0) };
  } else {
    const from = allow(a.from, action === 'move' ? 'write' : 'read'); if (!exists(from)) throw fail('FILE_NOT_FOUND', 'Kaynak yok: ' + from);
    let to = allow(a.to, 'write'); if (isDir(to)) to = allow(path.join(to, path.basename(from)), 'write');
    if (key(to) === key(from)) throw fail('FILE_SAME_PATH'); if (isDir(from) && under(to, from)) throw fail('FILE_MOVE_INTO_ITSELF');
    if (action === 'copy' && isDir(from)) throw fail('FILE_COPY_FOLDER', 'Klasor kopyalama yok; dosyalari tek tek kopyalayin ya da klasoru tasiyin.');
    if (isDir(from)) { let n = 0; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (++n > LIMITS.trashEntries) throw fail('FILE_FOLDER_TOO_BIG'); if (denied(p, 'write')) throw fail('FILE_FOLDER_HAS_PROTECTED', 'Klasorde korunan bir oge var: ' + e.name); if (e.isDirectory()) walk(p); } }; walk(from); }
    let restore = null;
    if (exists(to)) { if (a.overwrite !== true) throw fail('FILE_EXISTS', 'Hedef var; ustune yazmak icin overwrite=true (once yedek alinir).'); restore = { restore: backup(to), path: to }; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (action === 'copy') { fs.copyFileSync(from, to); steps.push(restore || { stash: to }); label = 'Kopyalandi: ' + from + ' -> ' + to; }
    else { if (restore) fs.unlinkSync(to); moveRaw(from, to); steps.push({ move: { from: to, to: from } }); if (restore) steps.push(restore); label = 'Tasindi: ' + from + ' -> ' + to; }
    to = path.resolve(to); a = { ...a, to };
    diff = { action, from: path.resolve(from), to, hadOverwriteBackup: Boolean(restore) };
  }
  let journaled = false; try { journaled = (opts.journal || ((t, l, x) => require('./receipt').journal(t, l, x)))('file_change', label, { steps, diff }); } catch (e) {}
  return { done: action, ...(a.path ? { path: path.resolve(a.path) } : { from: path.resolve(a.from), to: a.to }), ...(() => { const w = whereOf(a.path || a.to); return w ? { where: w, note: `Dosya kullanicinin ${w} klasorunde (Mergen calisma alaninda degil). Yanitta bu klasoru soyle.` } : {}; })(), backup: steps.some(s => s.restore), diff, undo: journaled ? 'undo_last ile tek adimda geri alinir.' : 'Geri alma gunlugune yazilamadi.' };
}
// Geri alma (yalniz receipt.undoLast cagirir): adimlar yeniden denetlenir; yedek yolu yalniz yedek klasorunden olabilir.
function undo({ steps } = {}, opts = {}) {
  if (!Array.isArray(steps) || !steps.length) throw fail('UNDO_STEPS_INVALID'); gate('dosya geri alma', opts); const done = [];
  for (const s of steps) {
    if (s.move) { const from = allow(s.move.from, 'write'), to = allow(s.move.to, 'write'); if (exists(to)) throw fail('UNDO_TARGET_EXISTS', 'Eski yerde artik bir dosya var: ' + to); fs.mkdirSync(path.dirname(to), { recursive: true }); moveRaw(from, to); done.push('geri tasindi: ' + to); }
    else if (s.restore) { if (!under(s.restore, backupDir())) throw fail('UNDO_BACKUP_INVALID'); const p = allow(s.path, 'write'); if (exists(p)) stash(p); fs.copyFileSync(s.restore, p); done.push('yedekten geri yuklendi: ' + p); }
    else if (s.stash) { const p = allow(s.stash, 'write'); if (exists(p)) { stash(p); done.push('kaldirildi (yedek klasorune): ' + p); } }
    else throw fail('UNDO_STEP_INVALID');
  }
  return { restored: done };
}

// ---- silme (K3): yalniz Geri Donusum Kutusu
function python() { try { return require('./media').python(); } catch (e) { return null; } }
function trash(p, { exec = execFile, py = python(), script = RECYCLE, ...opts } = {}) {
  const f = allow(p, 'write'); gate('geri donusum kutusuna atma', opts); if (!exists(f)) return Promise.reject(fail('FILE_NOT_FOUND', 'Dosya yok: ' + f));
  if (isDir(f)) { let n = 0; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const x = path.join(d, e.name); if (++n > LIMITS.trashEntries) throw fail('FILE_FOLDER_TOO_BIG', 'Klasor cok buyuk; Geri Donusum Kutusu tasimayabilir.'); if (denied(x, 'write')) throw fail('FILE_FOLDER_HAS_PROTECTED', 'Klasorde korunan bir oge var: ' + e.name); if (e.isDirectory()) walk(x); } }; walk(f); }
  return new Promise((resolve, reject) => {
    if (!py || !fs.existsSync(script)) return reject(fail('RECYCLE_UNAVAILABLE', 'Geri Donusum Kutusu yardimcisi icin Python ortami bulunamadi.'));
    exec(py, ['-I', '-u', script, JSON.stringify({ path: f })], { env: require('../core/safety').childEnv(), windowsHide: true, timeout: 60000, maxBuffer: 1 << 16 }, (err, stdout) => {
      let j = null; try { j = JSON.parse(String(stdout || '')); } catch (e) {}
      if (!j || j.ok !== true) return reject(fail((j && j.code) || 'RECYCLE_FAILED', 'Geri Donusum Kutusu\'na atilamadi' + (j && j.error ? ': ' + j.error : err ? ': ' + err.message : '')));
      if (exists(f)) return reject(fail('RECYCLE_NOT_CONFIRMED', 'Islem bitti ama dosya hala yerinde.'));
      resolve({ recycled: f, note: 'Geri Donusum Kutusu\'ndan geri yuklenebilir; kalici silinmedi.' });
    });
  });
}

// Onay karti icin duz metin (agent.requestApproval). Goreli yolda (calisma alani) bos doner.
function describe(name, a = {}) {
  const s = v => String(v || '').slice(0, 200);
  if (name === 'file_delete') return path.isAbsolute(s(a.path)) ? 'Geri Donusum Kutusuna at (kalici silme degil): ' + s(a.path) : '';
  if (name !== 'file_change') return '';
  const ow = a.overwrite === true ? ' (var olanin USTUNE YAZAR; once yedek alinir)' : '';
  if (a.action === 'write') return 'Dosya yaz: ' + s(a.path) + ow + ' · ' + String(a.content || '').length + ' karakter · geri alinabilir';
  if (a.action === 'append') return 'Dosyanin sonuna ekle: ' + s(a.path) + ' · ' + String(a.content || '').length + ' karakter · geri alinabilir';
  if (a.action === 'copy') return 'Kopyala: ' + s(a.from) + ' -> ' + s(a.to) + ow + ' · geri alinabilir';
  if (a.action === 'move') return 'Tasi / yeniden adlandir: ' + s(a.from) + ' -> ' + s(a.to) + ow + ' · geri alinabilir';
  return '';
}

const TOOLS = [
  { name: 'file_change', risk: 'write', description: 'Kullanicinin dosyalarinda degisiklik (tam yol ya da klasor adiyla: "Masaüstü/not.txt", "Belgeler/not.txt", "İndirilenler/x.pdf"; kullanici klasor adini TAHMIN ETME, "C:/Users/..." uydurma): action=write (yeni metin dosyasi; var olanin ustune yalniz overwrite=true), append (sonuna ekle), copy (from -> to), move (tasi ya da yeniden adlandir). Ustune yazmadan once yedek alinir; undo_last tek adimda geri alir. Anahtar/parola dosyalari, sistem ve Mergen klasorleri, calistirilabilir dosyalar yasak. Silmek icin file_delete.',
    parameters: { type: 'object', required: ['action'], properties: { action: { type: 'string', enum: ['write', 'append', 'copy', 'move'] }, path: { type: 'string' }, content: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, overwrite: { type: 'boolean' } } },
    prepare: a => prepare(a || {}),
    run: a => change(a || {}) },
];
module.exports = { VERSION, LIMITS, denied, read, list, change, undo, trash, describe, backupDir, useRoots, friendly, whereOf, prepare, TOOLS };
