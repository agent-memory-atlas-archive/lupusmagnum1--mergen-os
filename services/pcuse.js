// Mergen OS - Kontrollu PC Use (F6). Calisma oturumu Mergen yasam dongusune baglidir.
// Akis: plan -> onizleme/diff -> acik onay (onay kuyrugu) -> yurutme -> kanit kaydi.
// Izin listesi:
//  - Okuma: proje koku veya kullanicinin sectigi klasorler (gizli/veri dosyalari haric)
//  - Duzenleme: proje veya yazma izni verilen secili klasorlerde; metin dosyalari, diff + onay + yedek
//  - Silme: iki ayri onay; kalici silme yok (karantina)
//  - Dosya: kullanicinin acikca sectigi klasorler; okuma/yazma kapsami ayri, symlink kacisi reddedilir
//  - Tarayici: Mergen'e ozel kalici profil; genel web, ozel/ag adreslerine erisim yok
//  - Masaustu: ayri yerel ekran/kontrol izni, acik oturum, son gozlenen pencere kimligi kontrolu; her Mergen girdisi ayri onayli
//  - Ekran goruntusu: yerel gorme izni; buluta gonderim her seferinde ayri onay
// Yasak: ozel/ag web adresleri, kabuk/PowerShell/CMD, registry, servis,
// zamanlanmis gorev, uygulama indirme/calistirma. Eski pc-controller / pc-agent-bridge / openclaw yollari KULLANILMAZ.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, audit, DATA_DIR } = require('./core/db');
const safety = require('./core/safety');
const { isBrowserUrlAllowed, isBrowserResourceAllowed } = require('./core/browser-policy');

db.exec(`CREATE TABLE IF NOT EXISTS pcuse_state (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS pcuse_sessions (id INTEGER PRIMARY KEY, purpose TEXT, status TEXT DEFAULT 'active', started TEXT DEFAULT (datetime('now','localtime')), ended TEXT);
CREATE TABLE IF NOT EXISTS pcuse_plans (id INTEGER PRIMARY KEY, session_id INTEGER, kind TEXT, target TEXT, payload TEXT, preview TEXT, status TEXT DEFAULT 'pending', approval_id INTEGER, result TEXT, created TEXT DEFAULT (datetime('now','localtime')), executed TEXT);
CREATE TABLE IF NOT EXISTS pcuse_log (id INTEGER PRIMARY KEY, session_id INTEGER, plan_id INTEGER, action TEXT, target TEXT, status TEXT, detail TEXT, evidence TEXT, ts TEXT DEFAULT (datetime('now','localtime')));`);

const ROOT = path.resolve(process.env.MERGEN_PCUSE_ROOT || path.join(__dirname, '..'));
const EVIDENCE = path.resolve(process.env.MERGEN_PCUSE_EVIDENCE_DIR || path.join(DATA_DIR, 'pcuse'));
const MAX_BYTES = 512 * 1024;
const EDIT_EXT = new Set(['.js', '.json', '.md', '.html', '.css', '.py', '.txt', '.yaml', '.yml', '.ts', '.csv']); // .ps1/.cmd/.bat bilerek yok
const BROWSER_ACTIONS = new Set(['goto', 'click', 'fill', 'press', 'wait', 'screenshot']);
const SECRET_SELECTOR = /(pass|pwd|parola|sifre|şifre|secret|token|card|kart|cvv|otp|2fa)/i;
const KEYS = new Set(['Enter', 'Tab', 'Escape', 'ArrowDown', 'ArrowUp']);

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const get = (k, d) => { try { const r = db.prepare('SELECT v FROM pcuse_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : d; } catch (e) { return d; } };
const put = (k, v) => db.prepare('INSERT OR REPLACE INTO pcuse_state(k,v) VALUES (?,?)').run(k, JSON.stringify(v));
const J = s => { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } };
const safeAll = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
const within = (root, candidate) => { const r = path.relative(root, candidate); return r === '' || (r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r)); };
function assertSafeRelative(rel) {
  const n = String(rel || '').replace(/\\/g, '/');
  const parts = n.split('/');
  if (parts.some(x => /^\.env/i.test(x) || /^\.git$/i.test(x) || /^(data|backups|node_modules|logs|dist|\.venv|google-creds)$/i.test(x)) ||
    /(^|\/)(vault\.json|vapid\.json|license\.key|client_secret[^/]*\.json)$/i.test(n) ||
    /\.(key|pem|p12|pfx|db|sqlite3?)$/i.test(n)) throw new Error('Bu yol PC Use icin yasak (gizli/veri/sistem dosyasi).');
}
// Proje koku altinda, gizli/veri klasorleri disinda, sembolik baglanti kacisi olmadan cozulmus yol
function resolveSafe(rel, { mustExist = true } = {}) {
  const r = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!r || r.includes('\0') || /(^|\/)\.\.(\/|$)/.test(r) || path.isAbsolute(rel || '')) throw new Error('Gecersiz yol: yalnizca proje icindeki goreli yollar.');
  const full = path.resolve(ROOT, r);
  if (full !== ROOT && !full.startsWith(ROOT + path.sep)) throw new Error('Yol proje klasorunun disinda.');
  const relNorm = path.relative(ROOT, full).replace(/\\/g, '/');
  assertSafeRelative(relNorm);
  if (mustExist) {
    if (!fs.existsSync(full)) throw new Error('Dosya bulunamadi: ' + relNorm);
    const real = fs.realpathSync(full); if (real !== ROOT && !real.startsWith(ROOT + path.sep)) throw new Error('Sembolik baglanti proje disini gosteriyor.');
    if (!fs.statSync(real).isFile()) throw new Error('Yalnizca dosyalar desteklenir.');
  } else {
    let ancestor = full; while (!fs.existsSync(ancestor)) { const parent = path.dirname(ancestor); if (parent === ancestor) throw new Error('Yolun ust klasoru bulunamadi.'); ancestor = parent; }
    const real = fs.realpathSync.native(ancestor); if (!within(ROOT, real)) throw new Error('Sembolik baglanti proje disini gosteriyor.');
    if (!fs.statSync(real).isDirectory() && ancestor !== full) throw new Error('Yeni dosya icin ust yol klasor olmali.');
  }
  return { full, rel: relNorm };
}

// Basit satir diff'i: ortak bas/son satirlar atlanir, aradaki blok -/+ olarak gosterilir (onizleme amacli)
function diffPreview(oldText, newText, rel) {
  const a = String(oldText).split(/\r?\n/), b = String(newText).split(/\r?\n/);
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const rem = a.slice(s, a.length - e), add = b.slice(s, b.length - e);
  const ctxA = a.slice(Math.max(0, s - 3), s), ctxB = a.slice(a.length - e, Math.min(a.length, a.length - e + 3));
  const lines = [`--- a/${rel}`, `+++ b/${rel}`, `@@ -${s + 1},${rem.length} +${s + 1},${add.length} @@`, ...ctxA.map(l => ' ' + l), ...rem.map(l => '-' + l), ...add.map(l => '+' + l), ...ctxB.map(l => ' ' + l)];
  return { text: lines.join('\n').slice(0, 20000), removed: rem.length, added: add.length };
}

class PcUse {
  constructor({ eventBus, agent = null, services = {} }) {
    this.eventBus = eventBus; this.agent = agent; this.services = services;
    if (eventBus) eventBus.on('guard:changed', st => {
      if (st && st.killSwitch) this.stopAll('kill switch');
      else if (this.enabled() && !safety.TEST_MODE && !this.activeSession()) {
        try { this.startRuntimeSession(); } catch (e) { this.log('PC Use oturumu yeniden baslatilamadi: ' + e.message); }
      }
    });
  }
  log(m) { this.eventBus && this.eventBus.emit('system:log', { message: '[PC USE] ' + m }); }
  enabled() { return get('enabled', true) === true; }
  permissions() {
    const p = get('permissions', {});
    return { screenRead: p.screenRead === true, desktopControl: p.desktopControl === true };
  }
  browserCloudSharingAllowed() { return get('browserCloudSharing', false) === true; }
  setBrowserCloudSharing(on) {
    if (typeof on !== 'boolean') throw new Error('Bulut sayfa icerigi izni true/false olmali.');
    if (on) this.guardExec('tarayici icerigini bulutla paylasma izni');
    else safety.assertAllowed('tarayici bulut icerigi iznini geri alma');
    put('browserCloudSharing', on);
    audit('user', 'pcuse:browser_cloud_sharing', String(on));
    this.log(on ? 'Tarayici sayfa iceriginin secili bulut AI saglayicisina aktarilmasina izin verildi.' : 'Tarayici sayfa iceriginin kalici bulut paylasim izni kapatildi.');
    return { browserCloudSharing: this.browserCloudSharingAllowed() };
  }
  assertBrowserCloudRead(approved = false) {
    const llm = this.services.llm;
    if (llm && typeof llm.isCloud === 'function' && llm.isCloud() && !this.browserCloudSharingAllowed() && !approved) {
      throw new Error('Tarayici sayfasi bulut AI saglayicisina gonderilmeden once onay veya PC Use > Tarayici > bulut icerik izni gerekir.');
    }
  }
  folderScopes() {
    const rows = get('folders', []);
    return Array.isArray(rows) ? rows.filter(x => x && typeof x.path === 'string' && path.isAbsolute(x.path)).map(x => ({ path: x.path, write: x.write === true })) : [];
  }
  folderGrant(file, access) {
    return this.folderScopes().filter(x => access !== 'write' || x.write)
      .filter(x => within(x.path, file)).sort((a, b) => b.path.length - a.path.length)[0] || null;
  }
  requiresCloudReadApproval(file) {
    const input = String(file || '');
    return path.isAbsolute(input) && !within(ROOT, path.resolve(input)) && !!this.folderGrant(path.resolve(input), 'read');
  }
  expireUnwritablePlans() {
    for (const p of safeAll("SELECT id,target FROM pcuse_plans WHERE kind='edit' AND status='pending'")) {
      if (path.isAbsolute(p.target) && !this.folderGrant(path.resolve(p.target), 'write')) this.setPlan(p.id, { status: 'expired' });
    }
  }
  resolveFile(rel, { access = 'read', mustExist = true } = {}) {
    const input = String(rel || '');
    if (!input || input.includes('\0')) throw new Error('Gecersiz dosya yolu.');
    if (!path.isAbsolute(input)) return resolveSafe(input, { mustExist });
    const full = path.resolve(input);
    if (within(ROOT, full)) return resolveSafe(path.relative(ROOT, full), { mustExist });
    const grant = this.folderGrant(full, access);
    if (!grant) throw new Error('Bu dosyanin klasoru PC Use icin secilmemis veya bu islem icin izinli degil.');
    const relNorm = path.relative(grant.path, full).replace(/\\/g, '/');
    if (!relNorm || relNorm === '.') throw new Error('Secilen klasorun kendisi dosya olarak kullanilamaz.');
    assertSafeRelative(relNorm);
    if (fs.existsSync(full)) {
      const real = fs.realpathSync.native(full);
      if (!within(grant.path, real)) throw new Error('Sembolik baglanti secilen klasorun disini gosteriyor.');
      if (!fs.statSync(real).isFile()) throw new Error('Yalnizca dosyalar desteklenir.');
      return { full, rel: full };
    }
    if (mustExist) throw new Error('Dosya bulunamadi: ' + full);
    let ancestor = path.dirname(full);
    while (!fs.existsSync(ancestor)) {
      const parent = path.dirname(ancestor);
      if (parent === ancestor) throw new Error('Dosyanin ust klasoru bulunamadi.');
      ancestor = parent;
    }
    const realParent = fs.realpathSync.native(ancestor);
    if (!within(grant.path, realParent) || !fs.statSync(realParent).isDirectory()) throw new Error('Yeni dosyanin ust klasoru secilen klasorun disinda.');
    return { full, rel: full };
  }
  setPermissions(next) {
    if (!next || Object.keys(next).some(k => !['screenRead', 'desktopControl'].includes(k)) ||
      Object.values(next).some(v => typeof v !== 'boolean')) throw new Error('Yalnizca screenRead ve desktopControl izinleri degistirilebilir.');
    if (Object.values(next).some(Boolean)) {
      safety.assertAllowed('PC Use izin verme');
      if (!this.enabled()) throw new Error('Once PC Use ana anahtarini acin.');
    }
    const p = { ...this.permissions(), ...next };
    put('permissions', p);
    if ((!p.screenRead || !p.desktopControl) && this.services.desktop) this.services.desktop.clearObservation();
    if (!p.screenRead) db.prepare("UPDATE pcuse_plans SET status='expired' WHERE kind IN ('screenshot','cloud_vision') AND status='pending'").run();
    audit('user', 'pcuse:permissions', JSON.stringify(p));
    this.log(`PC Use izinleri guncellendi (ekran=${p.screenRead}, kontrol=${p.desktopControl}).`);
    return p;
  }
  grantFolder(folderPath, write = false) {
    this.guardExec('klasor izni verme');
    if (typeof write !== 'boolean') throw new Error('Yazma izni acikca true/false olmali.');
    const input = String(folderPath || '').trim();
    if (/^\\\\/.test(input)) throw new Error('Ag paylasimlari klasor kapsaminda acilamaz.');
    if (!path.isAbsolute(input)) throw new Error('Klasor secimi tam yerel yol olmali.');
    const real = fs.realpathSync.native(path.resolve(input));
    if (!fs.statSync(real).isDirectory()) throw new Error('Secilen yol klasor degil.');
    if (path.parse(real).root === real) throw new Error('Surucu kokunu PC Use kapsamina ekleyemezsiniz.');
    if (within(ROOT, real) || within(real, ROOT)) throw new Error('Proje kokunu ve ust klasorlerini secmek yerine mevcut proje kapsamini kullanin.');
    if (within(EVIDENCE, real) || within(real, EVIDENCE)) throw new Error('PC Use kanit klasoru erisim kapsamina eklenemez.');
    const protectedRoots = [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData,
      process.env.APPDATA ? path.dirname(process.env.APPDATA) : null].filter(Boolean).map(x => path.resolve(x));
    if (protectedRoots.some(root => within(root, real)) || within(real, process.env.SystemRoot || 'C:\\Windows')) throw new Error('Windows sistem veya uygulama klasorleri PC Use kapsamina eklenemez.');
    assertSafeRelative(path.relative(path.parse(real).root, real));
    const scopes = this.folderScopes();
    const key = path.normalize(real).toLowerCase();
    const next = scopes.filter(x => path.normalize(x.path).toLowerCase() !== key).concat({ path: real, write });
    put('folders', next);
    this.expireUnwritablePlans();
    audit('user', 'pcuse:folder_grant', `${real} write=${write}`);
    this.log(`Klasor kapsami verildi (write=${write}): ${real}`);
    return this.folderScopes();
  }
  revokeFolder(folderPath) {
    const input = String(folderPath || '').trim();
    if (!path.isAbsolute(input)) throw new Error('Gecersiz klasor kapsami.');
    let key = path.normalize(path.resolve(input)).toLowerCase();
    try { key = path.normalize(fs.realpathSync.native(path.resolve(input))).toLowerCase(); } catch (e) {}
    const scopes = this.folderScopes(), next = scopes.filter(x => path.normalize(x.path).toLowerCase() !== key);
    put('folders', next);
    this.expireUnwritablePlans();
    if (scopes.length !== next.length) audit('user', 'pcuse:folder_revoke', input);
    return this.folderScopes();
  }
  browserUrlAllowed(value) {
    return isBrowserUrlAllowed(value);
  }
  browserResourceAllowed(value, { fromOrigin = null, mainNavigation = false, expectedNavigationOrigin = null } = {}) {
    return isBrowserResourceAllowed(value, { fromUrl: fromOrigin || '', mainNavigation, expectedNavigationUrl: expectedNavigationOrigin || '' });
  }
  assertScreenRead() {
    this.guardExec('ekran goruntuleme');
    if (!this.permissions().screenRead) throw new Error('Masaustu ekrani izni verilmedi. HUD > PC Use > Izinler bolumunden acin.');
  }
  assertDesktopControl() {
    this.guardExec('masaustu kontrolu');
    if (!this.permissions().desktopControl) throw new Error('Masaustu kontrol izni verilmedi. HUD > PC Use > Izinler bolumunden acin.');
    this.current();
  }
  setEnabled(on) {
    if (on) safety.assertAllowed('PC Use etkinlestirme');
    put('enabled', !!on); audit('user', 'pcuse:enabled', String(!!on)); this.log(on ? 'PC Use ACILDI (dar izin listesi, her eylem onayli).' : 'PC Use kapatildi.');
    if (!on) { this.stopAll('kapatildi'); if (this.services.desktop) this.services.desktop.clearObservation(); }
    else this.startRuntimeSession();
    return this.status();
  }
  guardExec(what) {
    safety.assertAllowed('PC Use: ' + what);
    if (!this.enabled()) throw new Error('PC Use kapali. HUD > PC Use sayfasindan acin.');
    if (require('./core/guard').killed()) throw new Error('Kill switch aktif; PC Use eylemi calistirilmadi.');
  }
  session(id) { const s = db.prepare('SELECT * FROM pcuse_sessions WHERE id=?').get(Number(id)); if (!s) throw new Error('Oturum yok: #' + id); return s; }
  activeSession() { try { return db.prepare("SELECT * FROM pcuse_sessions WHERE status='active' ORDER BY id DESC LIMIT 1").get() || null; } catch (e) { return null; } }
  startRuntimeSession() {
    if (!this.enabled()) return null;
    if (safety.TEST_MODE || require('./core/guard').killed()) return null;
    return this.activeSession() || this.startSession('Mergen calisma oturumu');
  }
  recoverActiveSessions() {
    const stale = db.prepare("SELECT id FROM pcuse_sessions WHERE status='active' ORDER BY id").all();
    for (const row of stale) this.endSession(row.id);
    if (stale.length) this.log(`${stale.length} onceki PC Use oturumu Mergen acilisinda kapatildi; bekleyen planlari gecersiz kilindi.`);
    return stale.length;
  }
  evDir(sid, sub = '') { const d = path.join(EVIDENCE, 'session-' + sid, sub); fs.mkdirSync(d, { recursive: true }); return d; }
  record(sid, planId, action, target, status, detail = '', evidence = null) { try { db.prepare('INSERT INTO pcuse_log(session_id,plan_id,action,target,status,detail,evidence) VALUES (?,?,?,?,?,?,?)').run(sid, planId || null, action, String(target || '').slice(0, 300), status, String(detail).slice(0, 2000), evidence); } catch (e) {} }

  startSession(purpose = '') {
    this.guardExec('oturum baslatma');
    const a = this.activeSession(); if (a) throw new Error(`Zaten acik bir oturum var (#${a.id}). Once bitirin.`);
    const id = Number(db.prepare('INSERT INTO pcuse_sessions(purpose) VALUES (?)').run(String(purpose).slice(0, 200)).lastInsertRowid);
    this.evDir(id); this.record(id, null, 'session', '', 'started', purpose); audit('user', 'pcuse:session', '#' + id); this.log(`Oturum #${id} basladi.`);
    return this.session(id);
  }
  current() { const s = this.activeSession(); if (!s) throw new Error('Acik PC Use oturumu yok. HUD > PC Use > "Oturum baslat".'); return s; }

  // ---- okuma (izin listesi icinde; onay gerekmez, kayit tutulur)
  readFile(rel) {
    this.guardExec('dosya okuma'); const s = this.current(); const { full, rel: r } = this.resolveFile(rel, { access: 'read' });
    const st = fs.statSync(full); if (st.size > MAX_BYTES) throw new Error(`Dosya cok buyuk (${Math.round(st.size / 1024)} KB > 512 KB).`);
    const buf = fs.readFileSync(full); this.record(s.id, null, 'read', r, 'ok', `sha256=${sha(buf).slice(0, 16)} ${buf.length}B`);
    return { path: r, size: buf.length, content: buf.toString('utf-8') };
  }

  // ---- plan olusturma (onay istegi uretir)
  requestApproval(tool, args) {
    if (!this.agent || !this.agent.requestApproval) throw new Error('Onay kuyrugu hazir degil.');
    return this.agent.requestApproval(tool, args, 'hud');
  }
  plan(sid, kind, target, payload, preview) {
    return Number(db.prepare('INSERT INTO pcuse_plans(session_id,kind,target,payload,preview) VALUES (?,?,?,?,?)').run(sid, kind, target, JSON.stringify(payload), preview).lastInsertRowid);
  }
  setPlan(id, f) { const cur = db.prepare('SELECT * FROM pcuse_plans WHERE id=?').get(id); const n = { ...cur, ...f }; db.prepare('UPDATE pcuse_plans SET status=?, approval_id=?, result=?, executed=? WHERE id=?').run(n.status, n.approval_id || null, n.result || null, n.executed || null, id); }
  getPlan(id) { const p = db.prepare('SELECT * FROM pcuse_plans WHERE id=?').get(Number(id)); if (!p) throw new Error('Plan yok: #' + id); return { ...p, payload: J(p.payload) }; }

  proposeEdit(rel, content, reason = '') {
    this.guardExec('duzenleme plani'); const s = this.current();
    const initial = this.resolveFile(rel, { access: 'write', mustExist: false });
    const exists = fs.existsSync(initial.full);
    const { full, rel: r } = this.resolveFile(rel, { access: 'write', mustExist: exists });
    if (!EDIT_EXT.has(path.extname(full).toLowerCase())) throw new Error('Bu dosya turu duzenlenemez (yalnizca metin/kod dosyalari; betik/calistirilabilir dosyalar haric).');
    const next = String(content ?? ''); if (Buffer.byteLength(next) > MAX_BYTES) throw new Error('Yeni icerik cok buyuk (>512 KB).');
    const old = exists ? fs.readFileSync(full, 'utf-8') : '';
    if (old === next) throw new Error('Degisiklik yok.');
    const d = diffPreview(old, next, r); const staged = path.join(this.evDir(s.id, 'staged'), `${Date.now()}-${path.basename(full)}.new`);
    fs.writeFileSync(staged, next);
    const pid = this.plan(s.id, 'edit', r, { staged, baseHash: exists ? sha(Buffer.from(old)) : null, created: !exists }, d.text);
    const a = this.requestApproval('pcuse_apply_edit', { planId: pid, reason: `${exists ? 'Dosya duzenleme' : 'Yeni dosya'}: ${r} (+${d.added}/-${d.removed} satir)${reason ? ' — ' + reason : ''}` });
    this.setPlan(pid, { status: 'pending', approval_id: a.id }); this.record(s.id, pid, 'plan-edit', r, 'pending', `onay #${a.id}`);
    return { planId: pid, approvalId: a.id, diff: d.text, added: d.added, removed: d.removed };
  }
  applyEdit(planId) {
    this.guardExec('dosya yazma'); const p = this.getPlan(planId); const s = this.session(p.session_id);
    if (s.status !== 'active') throw new Error('Oturum kapali; plan gecersiz.'); if (p.kind !== 'edit' || p.status !== 'pending') throw new Error('Plan uygulanamaz (durum: ' + p.status + ').');
    const { full, rel } = this.resolveFile(p.target, { access: 'write', mustExist: !p.payload.created });
    const cur = fs.existsSync(full) ? fs.readFileSync(full) : null;
    if ((cur ? sha(cur) : null) !== p.payload.baseHash) { this.setPlan(p.id, { status: 'stale' }); throw new Error('Dosya plandan sonra degisti; yeni plan olusturun.'); }
    let backup = null; if (cur) { backup = path.join(this.evDir(s.id, 'backups'), `${Date.now()}-${path.basename(full)}.bak`); fs.writeFileSync(backup, cur); }
    const next = fs.readFileSync(p.payload.staged); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, next);
    const ev = { before: cur ? sha(cur) : null, after: sha(next), backup: backup ? path.relative(EVIDENCE, backup) : null };
    this.setPlan(p.id, { status: 'done', executed: new Date().toISOString(), result: JSON.stringify(ev) }); this.record(s.id, p.id, 'edit', rel, 'done', `after=${ev.after.slice(0, 16)}`, ev.backup);
    audit('user', 'pcuse:edit', rel); return { ok: true, path: rel, ...ev };
  }

  // ---- silme: iki ayri onay, kalici silme yok (karantina)
  proposeDelete(rel, reason = '') {
    this.guardExec('silme plani'); const s = this.current(); const { rel: r } = resolveSafe(rel);
    const pid = this.plan(s.id, 'delete', r, { step: 0 }, `Silme (karantina): ${r}`);
    const a = this.requestApproval('pcuse_delete_confirm1', { planId: pid, reason: `1/2 SILME ONAYI: ${r}${reason ? ' — ' + reason : ''}` });
    this.setPlan(pid, { approval_id: a.id }); this.record(s.id, pid, 'plan-delete', r, 'pending', `1. onay #${a.id}`);
    return { planId: pid, approvalId: a.id, note: 'Iki ayri onay gerekir; dosya kalici silinmez, karantinaya tasinir.' };
  }
  deleteStep1(planId) {
    this.guardExec('silme 1. onay'); const p = this.getPlan(planId); if (p.kind !== 'delete' || p.status !== 'pending' || p.payload.step !== 0) throw new Error('Plan bu adim icin uygun degil.');
    db.prepare('UPDATE pcuse_plans SET payload=? WHERE id=?').run(JSON.stringify({ ...p.payload, step: 1 }), p.id);
    const a = this.requestApproval('pcuse_delete_confirm2', { planId: p.id, reason: `2/2 IKINCI ONAY — dosya karantinaya tasinacak: ${p.target}` });
    this.setPlan(p.id, { approval_id: a.id }); this.record(p.session_id, p.id, 'delete-confirm1', p.target, 'confirmed', `2. onay #${a.id}`);
    return { ok: true, secondApprovalId: a.id };
  }
  deleteStep2(planId) {
    this.guardExec('silme 2. onay'); const p = this.getPlan(planId); if (p.kind !== 'delete' || p.status !== 'pending' || p.payload.step !== 1) throw new Error('Ilk onay olmadan silme yapilamaz.');
    const { full, rel } = resolveSafe(p.target); const q = require('./core/guard').quarantine(full, 'PC Use silme (2 onay)');
    this.setPlan(p.id, { status: 'done', executed: new Date().toISOString(), result: JSON.stringify({ quarantineId: q.id }) }); this.record(p.session_id, p.id, 'delete', rel, 'done', 'karantina #' + q.id);
    audit('user', 'pcuse:delete', rel); return { ok: true, path: rel, quarantineId: q.id, note: 'Dosya karantinada; geri yuklenebilir.' };
  }

  // ---- yerel tarayici (yalnizca loopback)
  proposeBrowser(url, steps = [], reason = '') {
    this.guardExec('tarayici plani'); const s = this.current();
    const target = String(url || '');
    if (!this.browserUrlAllowed(target)) throw new Error('Yalnizca genel HTTP/HTTPS siteleri veya dogrudan loopback adresleri acilabilir.');
    const clean = (Array.isArray(steps) ? steps : []).slice(0, 20).map(st => {
      const a = String(st && st.action); if (!BROWSER_ACTIONS.has(a)) throw new Error('Desteklenmeyen tarayici adimi: ' + a);
      if (a === 'goto' && !this.browserUrlAllowed(String(st.url))) throw new Error('goto yalnizca genel HTTP/HTTPS sitelerine veya dogrudan loopback adreslerine olabilir.');
      if ((a === 'fill' || a === 'click') && (!st.selector || SECRET_SELECTOR.test(String(st.selector)))) throw new Error('Gecersiz veya kimlik bilgisi alanina benzeyen secici reddedildi.');
      if (a === 'press' && !KEYS.has(String(st.key))) throw new Error('Desteklenmeyen tus.');
      return { action: a, url: st.url, selector: st.selector, value: a === 'fill' ? String(st.value ?? '').slice(0, 500) : undefined, key: st.key, ms: a === 'wait' ? Math.min(5000, Number(st.ms) || 500) : undefined };
    });
    const preview = [`URL: ${target}`, ...clean.map((x, i) => `${i + 1}. ${x.action} ${x.url || x.selector || x.key || x.ms || ''}${x.value !== undefined ? ` = "${x.value.slice(0, 60)}"` : ''}`)].join('\n');
    const pid = this.plan(s.id, 'browser', target, { steps: clean }, preview);
    const a = this.requestApproval('pcuse_browser_run', { planId: pid, reason: `Izinli tarayici gorevi (${clean.length} adim): ${target}${reason ? ' — ' + reason : ''}` });
    this.setPlan(pid, { approval_id: a.id }); this.record(s.id, pid, 'plan-browser', target, 'pending', `onay #${a.id}`);
    return { planId: pid, approvalId: a.id, preview };
  }
  async runBrowser(planId) {
    this.guardExec('tarayici yurutme'); const p = this.getPlan(planId); const s = this.session(p.session_id);
    if (s.status !== 'active' || p.kind !== 'browser' || p.status !== 'pending') throw new Error('Plan uygulanamaz.');
    if (!this.browserUrlAllowed(p.target) || p.payload.steps.some(st => st.action === 'goto' && !this.browserUrlAllowed(st.url))) throw new Error('Tarayici URL guvenlik sinirini asti; yeni plan olusturun.');
    const dir = this.evDir(s.id, 'screens'); const shots = []; let page;
    try {
      const browser = this.services.browser;
      if (!browser || typeof browser.navigate !== 'function') throw new Error('Mergen tarayici profili kullanilabilir degil.');
      page = await browser.navigate(p.target);
      await page.waitForTimeout(800);
      const assertPageUrl = () => { if (!this.browserUrlAllowed(page.url())) throw new Error('Tarayici URL guvenlik sinirinin disina cikti; gorev durduruldu.'); };
      assertPageUrl();
      const snap = async tag => { assertPageUrl(); const f = path.join(dir, `${p.id}-${shots.length + 1}-${tag}.png`); await page.screenshot({ path: f }); shots.push(path.relative(EVIDENCE, f)); };
      await snap('start');
      for (const st of p.payload.steps) {
        if (require('./core/guard').killed()) throw new Error('Kill switch: gorev durduruldu.');
        if (st.action === 'goto' && !this.browserUrlAllowed(st.url)) throw new Error('URL guvenlik sinirini asti; gorev durduruldu.');
        if (st.action === 'goto') await browser.navigate(st.url);
        else if (st.action === 'click') await page.locator(st.selector).click({ timeout: 8000 });
        else if (st.action === 'fill') {
          const locator = page.locator(st.selector);
          const sensitive = await locator.evaluate(el => {
            const label = [el.type, el.name, el.id, el.autocomplete, el.getAttribute('aria-label'), el.getAttribute('placeholder')].join(' ');
            return /(password|pass|pwd|parola|sifre|şifre|secret|token|card|kart|cvv|otp|2fa|file)/i.test(label);
          });
          if (sensitive) throw new Error('Sifre, odeme, guvenlik kodu veya dosya alanlari Mergen tarafindan doldurulamaz.');
          await locator.fill(st.value, { timeout: 8000 });
        }
        else if (st.action === 'press') await page.keyboard.press(st.key);
        else if (st.action === 'wait') await page.waitForTimeout(st.ms);
        assertPageUrl();
        await snap(st.action);
      }
      const res = { ok: true, screenshots: shots, finalUrl: page.url(), profile: 'mergen-managed' };
      this.setPlan(p.id, { status: 'done', executed: new Date().toISOString(), result: JSON.stringify(res) }); this.record(s.id, p.id, 'browser', p.target, 'done', `${shots.length} ekran, Mergen yonetimli profilde`, shots.join(','));
      return res;
    } catch (e) {
      this.setPlan(p.id, { status: 'failed', result: JSON.stringify({ error: e.message.slice(0, 300), screenshots: shots }) }); this.record(s.id, p.id, 'browser', p.target, 'failed', e.message, shots.join(','));
      throw new Error('Tarayici gorevi basarisiz: ' + e.message.slice(0, 200));
    }
  }

  // ---- ekran goruntusu: yerel; buluta gonderim ayri onay
  // Kullanici karari (2026-10-11): YEREL ekran goruntusu onay istemez; goruntu yalniz bu bilgisayarda (kanit klasorunde) saklanir ve kayda gecer.
  // Acik oturum yoksa bu is icin kisa bir oturum acilir. Goruntunun BULUTA gonderilmesi (proposeCloudVision) ayri onay ister; o kural degismedi.
  async proposeScreenshot(reason = '') {
    this.guardExec('ekran goruntusu'); let s = this.activeSession(); if (!s) { this.startSession('ekran goruntusu (otomatik)'); s = this.activeSession(); }
    const pid = this.plan(s.id, 'screenshot', 'masaustu', { reason: String(reason || '').slice(0, 200) }, 'Yerel ekran goruntusu (disari gonderilmez)');
    const r = await this.takeScreenshot(pid); return { planId: pid, approval: 'not_required_local_only', evidence: r.evidence, note: 'Goruntu yalniz bu bilgisayarda saklandi. Icerigini yorumlatmak icin buluta gonderim ayri onay ister.' };
  }
  async takeScreenshot(planId) {
    this.guardExec('ekran goruntusu'); const p = this.getPlan(planId); if (p.kind !== 'screenshot' || p.status !== 'pending') throw new Error('Plan uygulanamaz.');
    const desk = this.services.desktop; if (!desk) throw new Error('Ekran modulu yok');
    const shot = await desk.shot(1280, 70); const f = path.join(this.evDir(p.session_id, 'screens'), `${p.id}-desktop.jpg`); fs.writeFileSync(f, shot.jpeg);
    const rel = path.relative(EVIDENCE, f); this.setPlan(p.id, { status: 'done', executed: new Date().toISOString(), result: JSON.stringify({ file: rel }) }); this.record(p.session_id, p.id, 'screenshot', 'masaustu', 'done', 'yerel', rel);
    return { ok: true, evidence: rel };
  }
  proposeCloudVision(evidence, question) {
    this.guardExec('bulut gorsel analiz plani'); const s = this.current(); const f = this.evidenceFile(evidence);
    const pid = this.plan(s.id, 'cloud_vision', path.basename(f), { evidence, question: String(question || 'Ekranda ne var?').slice(0, 500) }, 'Ekran goruntusu Gemini (bulut) ile analiz edilecek');
    const a = this.requestApproval('pcuse_screenshot_cloud', { planId: pid, reason: `Ekran goruntusu BULUTA (Gemini) gonderilsin mi? ${path.basename(f)}` });
    this.setPlan(pid, { approval_id: a.id }); return { planId: pid, approvalId: a.id };
  }
  async cloudVision(planId) {
    this.assertScreenRead(); const p = this.getPlan(planId); if (p.kind !== 'cloud_vision' || p.status !== 'pending') throw new Error('Plan uygulanamaz.');
    const llm = this.services.llm; if (!llm) throw new Error('LLM yok');
    const txt = await llm.vision(p.payload.question, fs.readFileSync(this.evidenceFile(p.payload.evidence)));
    this.setPlan(p.id, { status: 'done', executed: new Date().toISOString(), result: JSON.stringify({ chars: txt.length }) }); this.record(p.session_id, p.id, 'cloud_vision', p.target, 'done', 'gemini');
    return { ok: true, answer: txt };
  }
  evidenceFile(rel) {
    const f = path.resolve(EVIDENCE, String(rel || '')); if (!f.startsWith(EVIDENCE + path.sep) || !fs.existsSync(f)) throw new Error('Kanit dosyasi bulunamadi.'); return f;
  }

  // ---- oturum sonu: bekleyen planlar gecersiz, tarayici kapanir, gecici dosyalar silinir (kanitlar kalir)
  endSession(id) {
    const s = this.session(id); if (s.status !== 'active') return s;
    db.prepare("UPDATE pcuse_plans SET status='expired' WHERE session_id=? AND status='pending'").run(s.id);
    try { fs.rmSync(path.join(EVIDENCE, 'session-' + s.id, 'staged'), { recursive: true, force: true }); } catch (e) {}
    db.prepare("UPDATE pcuse_sessions SET status='ended', ended=datetime('now','localtime') WHERE id=?").run(s.id);
    this.record(s.id, null, 'session', '', 'ended'); this.log(`Oturum #${s.id} bitti; bekleyen planlar gecersiz, gecici dosyalar temizlendi.`);
    return this.session(s.id);
  }
  stopAll(why) {
    if (this.services.browser && typeof this.services.browser.stop === 'function') this.services.browser.stop();
    try { for (const s of db.prepare("SELECT id FROM pcuse_sessions WHERE status='active'").all()) this.endSession(s.id); } catch (e) {}
    if (this.services.desktop) this.services.desktop.clearObservation();
    this.log('Tum PC Use oturumlari durduruldu (' + why + ').');
  }
  status() {
    const a = this.activeSession();
    return { enabled: this.enabled(), permissions: this.permissions(), folderScopes: this.folderScopes(), browserProfile: { managed: true, persistent: true, cloudContentSharing: this.browserCloudSharingAllowed() }, cloudVision: { enabled: false, persistence: 'per_action_approval' }, desktopScope: 'active_desktop_session', testMode: safety.TEST_MODE, root: ROOT, session: a, allowlist: ['Genel HTTP/HTTPS web erisimi Mergen profili icinde', 'Izin verilirse aktif masaustu ekranini yerel olarak gorme', 'Acik PC Use oturumunda izin verilirse aktif masaustune girdi (her eylem ayri onayli)', 'Proje altinda okuma (gizli/veri klasorleri haric)', 'Secilen klasorlerde izin kapsaminda okuma; yazma diff + onay + yedek ile', 'Silme: iki onay, karantina', 'Ekran goruntusunu buluta gonderme: yalnizca tekil dis onayla'],
      denied: ['Kisisel Chrome profili/cerezleri (yalniz Mergen profili kullanilir)', 'Ozel IP/ag adresleri ve yerel ag servisleri', 'Uygulama bazli masaustu sandbox/izolasyonu (sunulmuyor)', 'Kabuk/PowerShell/CMD', 'Registry, servis, zamanlanmis gorev', 'Uygulama indirme/calistirma'],
      plans: a ? safeAll('SELECT id,kind,target,status,approval_id,created,executed FROM pcuse_plans WHERE session_id=? ORDER BY id DESC LIMIT 30', a.id) : [],
      log: safeAll('SELECT session_id,plan_id,action,target,status,detail,evidence,ts FROM pcuse_log ORDER BY id DESC LIMIT 40') };
  }
}

PcUse.resolveSafe = resolveSafe; PcUse.diffPreview = diffPreview; PcUse.ROOT = ROOT;
module.exports = PcUse;
