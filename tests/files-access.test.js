// Genis dosya erisimi (files/1, kullanici karari 2026-10-16, tam yetki 4. adim): yasak liste (sembolik baglanti dahil), K0 okuma/listeleme,
// K2 yedekli yazma/kopyalama/tasima ve tek adimda geri alma, K3 Geri Donusum Kutusu (sahte yardimci surec), arac/izin/kanal baglantisi.
// Gercek kullanici klasorlerine ve gercek Geri Donusum Kutusu'na dokunulmaz: sahte ev klasoru gecici dizindedir.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const F = require('../services/operator/files');

const REPO = path.resolve(__dirname, '..');
const H = path.join(tmp, 'home'); const DOCS = path.join(H, 'Documents'); const SYS = path.join(tmp, 'sys');
for (const d of [DOCS, path.join(H, '.ssh'), path.join(H, 'AppData', 'Local'), SYS]) fs.mkdirSync(d, { recursive: true });
F.useRoots({ home: H, system: [SYS], data: process.env.MERGEN_DATA_DIR, backups: process.env.MERGEN_BACKUP_DIR, repo: REPO, skills: null });
const open = { blocked: () => false, killed: () => false };
const jr = () => { const calls = []; const fn = (t, l, x) => { calls.push({ t, l, x }); return true; }; fn.calls = calls; return fn; };
const W = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); return p; };
const code = c => e => e.code === c;

test('yasak liste: anahtar, parola, AppData, sistem, ag, Mergen; yazmada cekirdek ve calistirilabilir', () => {
  const D = p => F.denied(p, 'read'), Dw = p => F.denied(p, 'write');
  assert.equal(D(path.join(H, '.ssh', 'id_rsa')), 'PATH_SECRET_FOLDER');
  assert.equal(D(path.join(DOCS, '.env')), 'PATH_SECRET_FILE'); assert.equal(D(path.join(DOCS, '.env.local')), 'PATH_SECRET_FILE');
  for (const n of ['server.pem', 'tls.key', 'cert.pfx', 'vault.kdbx', 'id_ed25519', '.git-credentials', '.npmrc']) assert.equal(D(path.join(DOCS, n)), 'PATH_SECRET_FILE', n);
  for (const n of ['passwords.txt', 'Şifreler.docx', 'free openrouter API key.txt', 'free openrouter API.txt', 'api.json', 'token.txt', 'recovery codes.txt', 'Kripto Cüzdan/notlar.txt']) assert.equal(D(path.join(DOCS, n)), 'PATH_SENSITIVE_NAME', n);
  assert.equal(D(path.join(H, 'AppData', 'Local', 'Google', 'Chrome', 'User Data', 'Default', 'Login Data')), 'PATH_APPDATA');
  assert.equal(D(path.join(SYS, 'System32', 'drivers', 'etc', 'hosts')), 'PATH_SYSTEM');
  assert.equal(D(path.join(process.env.MERGEN_DATA_DIR, 'mergen.db')), 'PATH_MERGEN_PRIVATE'); assert.equal(D(path.join(REPO, 'vault', 'x.json')), 'PATH_MERGEN_PRIVATE');
  assert.equal(D(path.join(REPO, '.git', 'config')), 'PATH_SECRET_FOLDER');
  assert.equal(D('\\\\server\\share\\a.txt'), 'PATH_NETWORK'); assert.equal(D('\\\\?\\C:\\x.txt'), 'PATH_NETWORK'); assert.equal(D('docs/a.txt'), 'PATH_NOT_ABSOLUTE'); assert.equal(D(''), 'PATH_INVALID');
  assert.equal(D(path.join(REPO, 'services', 'core', 'guard.js')), null, 'Mergen kodu okunabilir'); assert.equal(Dw(path.join(REPO, 'services', 'core', 'guard.js')), 'PATH_MERGEN_CORE', 'ama yazilamaz');
  assert.equal(D(path.join(DOCS, 'kur.bat')), null); assert.equal(Dw(path.join(DOCS, 'kur.bat')), 'PATH_EXECUTABLE'); assert.equal(Dw(path.join(DOCS, 'a.lnk')), 'PATH_EXECUTABLE');
  for (const n of ['rapor.txt', 'Tokenizer notlari.md', 'Proje/plan.md', 'API tasarimi.md', 'rapid.txt']) { assert.equal(D(path.join(DOCS, n)), null, n); assert.equal(Dw(path.join(DOCS, n)), null, n); }
});

test('sembolik baglanti: gercek hedef de denetlenir', t => {
  const link = path.join(DOCS, 'kisayol'); try { fs.symlinkSync(path.join(H, '.ssh'), link, 'junction'); } catch (e) { t.skip('baglanti olusturulamadi: ' + e.code); return; }
  W(path.join(H, '.ssh', 'config.txt'), 'Host x');
  assert.equal(F.denied(path.join(link, 'config.txt'), 'read'), 'PATH_SECRET_FOLDER');
  assert.throws(() => F.read(path.join(link, 'config.txt')), code('FILE_PATH_SECRET_FOLDER'));
  assert.equal(F.list(DOCS).entries.some(e => e.name.startsWith('kisayol')), false, 'listede de gizlenir');
  fs.rmSync(link, { recursive: false, force: true });
});

test('okuma (K0): metin, parcali okuma, gizli deger maskeleme, ikili ve klasor reddi', () => {
  const big = W(path.join(DOCS, 'uzun.txt'), 'a'.repeat(15000) + 'SON');
  const r = F.read(big); assert.equal(r.chars, 10000); assert.equal(r.truncated, true); assert.equal(r.nextOffset, 10000);
  const r2 = F.read(big, { offset: r.nextOffset }); assert.ok(r2.text.endsWith('SON')); assert.equal(r2.truncated, false);
  const key = 'AKIA' + 'Q7'.repeat(8); const s = W(path.join(DOCS, 'ayar.txt'), 'bulut: ' + key + '\nnot: merhaba');
  const r3 = F.read(s); assert.equal(r3.secretsRedacted, 1); assert.equal(r3.text.includes(key), false); assert.match(r3.text, /REDACTED:aws-access-key/); assert.match(r3.text, /merhaba/);
  W(path.join(DOCS, 'resim.bin'), Buffer.from([1, 2, 0, 3])); assert.throws(() => F.read(path.join(DOCS, 'resim.bin')), code('FILE_BINARY'));
  assert.throws(() => F.read(DOCS), code('FILE_IS_FOLDER')); assert.throws(() => F.read(path.join(DOCS, 'yok.txt')), code('FILE_NOT_FOUND'));
  assert.throws(() => F.read(path.join(DOCS, '.env')), code('FILE_PATH_SECRET_FILE'));
});

test('listeleme: korunan ogeler gizlenir ve sayilir; klasorler once', () => {
  const d = path.join(H, 'Liste'); W(path.join(d, 'b.txt'), 'x'); W(path.join(d, '.env'), 'x'); W(path.join(d, 'parola.txt'), 'x'); fs.mkdirSync(path.join(d, 'Alt'), { recursive: true });
  const l = F.list(d); assert.deepEqual(l.entries.map(e => e.name), ['Alt/', 'b.txt']); assert.equal(l.hidden, 2); assert.match(l.note, /2 protected/);
  assert.throws(() => F.list(path.join(H, '.ssh')), code('FILE_PATH_SECRET_FOLDER'));
});

test('yazma (K2): yeni dosya, ustune yazma yalniz overwrite ile ve yedekli; geri alma eski hale dondurur', () => {
  const f = path.join(DOCS, 'yeni', 'not.txt'); const j = jr();
  const r = F.change({ action: 'write', path: f, content: 'ilk' }, { ...open, journal: j }); assert.equal(r.done, 'write'); assert.equal(fs.readFileSync(f, 'utf8'), 'ilk'); assert.equal(r.backup, false);
  assert.equal(j.calls[0].t, 'file_change'); assert.deepEqual(j.calls[0].x.steps, [{ stash: f }]);
  assert.throws(() => F.change({ action: 'write', path: f, content: 'ikinci' }, open), code('FILE_EXISTS'));
  const r2 = F.change({ action: 'write', path: f, content: 'ikinci', overwrite: true }, { ...open, journal: j }); assert.equal(r2.backup, true); assert.equal(fs.readFileSync(f, 'utf8'), 'ikinci');
  const st = j.calls[1].x.steps[0]; assert.ok(st.restore.startsWith(F.backupDir())); assert.equal(fs.readFileSync(st.restore, 'utf8'), 'ilk');
  F.undo(j.calls[1].x, open); assert.equal(fs.readFileSync(f, 'utf8'), 'ilk', 'yedekten geri');
  F.undo(j.calls[0].x, open); assert.equal(fs.existsSync(f), false, 'yeni dosya geri alininca yerinden kalkar (yedek klasorune; kalici silinmez)');
  const a = W(path.join(DOCS, 'gunluk.txt'), 'A'); F.change({ action: 'append', path: a, content: 'B' }, { ...open, journal: j }); assert.equal(fs.readFileSync(a, 'utf8'), 'AB');
  F.undo(j.calls[2].x, open); assert.equal(fs.readFileSync(a, 'utf8'), 'A');
});

test('kopyalama ve tasima: hedef klasorse icine; ustune yazma yedekli; geri alma', () => {
  const j = jr(); const src = W(path.join(DOCS, 'kaynak.txt'), 'K'); const dst = path.join(DOCS, 'Arsiv'); fs.mkdirSync(dst, { recursive: true });
  const c = F.change({ action: 'copy', from: src, to: dst }, { ...open, journal: j }); assert.equal(c.to, path.join(dst, 'kaynak.txt')); assert.equal(fs.readFileSync(c.to, 'utf8'), 'K'); assert.ok(fs.existsSync(src));
  F.undo(j.calls[0].x, open); assert.equal(fs.existsSync(c.to), false);
  const m = F.change({ action: 'move', from: src, to: path.join(DOCS, 'yeni-ad.txt') }, { ...open, journal: j }); assert.equal(fs.existsSync(src), false); assert.equal(fs.readFileSync(m.to, 'utf8'), 'K');
  F.undo(j.calls[1].x, open); assert.equal(fs.readFileSync(src, 'utf8'), 'K', 'yeniden adlandirma geri alindi'); assert.equal(fs.existsSync(m.to), false);
  const t2 = W(path.join(DOCS, 'hedef.txt'), 'ESKI'); assert.throws(() => F.change({ action: 'move', from: src, to: t2 }, open), code('FILE_EXISTS'));
  F.change({ action: 'move', from: src, to: t2, overwrite: true }, { ...open, journal: j }); assert.equal(fs.readFileSync(t2, 'utf8'), 'K');
  F.undo(j.calls[2].x, open); assert.equal(fs.readFileSync(src, 'utf8'), 'K'); assert.equal(fs.readFileSync(t2, 'utf8'), 'ESKI', 'ustune yazilan hedef de geri geldi');
  const dir = path.join(DOCS, 'Klasor'); W(path.join(dir, 'a.txt'), 'a'); assert.throws(() => F.change({ action: 'copy', from: dir, to: path.join(DOCS, 'K2') }, open), code('FILE_COPY_FOLDER'));
  F.change({ action: 'move', from: dir, to: path.join(DOCS, 'Klasor2') }, open); assert.ok(fs.existsSync(path.join(DOCS, 'Klasor2', 'a.txt')));
  W(path.join(DOCS, 'Klasor2', '.env'), 'x'); assert.throws(() => F.change({ action: 'move', from: path.join(DOCS, 'Klasor2'), to: path.join(DOCS, 'Klasor3') }, open), code('FILE_FOLDER_HAS_PROTECTED'));
});

test('degistirme yasaklari: gizli deger icerik, korunan kaynak/hedef, cekirdek, calistirilabilir, kill switch, test kipi', () => {
  const tok = 'gh' + 'p_' + 'A1'.repeat(20);
  assert.throws(() => F.change({ action: 'write', path: path.join(DOCS, 'x.txt'), content: 'tok ' + tok }, open), code('FILE_CONTENT_SECRET'));
  assert.throws(() => F.change({ action: 'write', path: path.join(REPO, 'services', 'evil.txt'), content: 'x' }, open), code('FILE_PATH_MERGEN_CORE'));
  assert.throws(() => F.change({ action: 'write', path: path.join(DOCS, 'kur.ps1'), content: 'x' }, open), code('FILE_PATH_EXECUTABLE'));
  W(path.join(H, '.ssh', 'id_rsa'), 'k'); assert.throws(() => F.change({ action: 'copy', from: path.join(H, '.ssh', 'id_rsa'), to: path.join(DOCS, 'k.txt') }, open), code('FILE_PATH_SECRET_FOLDER'));
  assert.throws(() => F.change({ action: 'copy', from: W(path.join(DOCS, 'c.txt'), 'c'), to: path.join(H, 'AppData', 'Local', 'c.txt') }, open), code('FILE_PATH_APPDATA'));
  assert.throws(() => F.change({ action: 'write', path: path.join(DOCS, 'k.txt'), content: 'x' }, { blocked: () => false, killed: () => true }), code('KILL_SWITCH_ACTIVE'));
  assert.throws(() => F.change({ action: 'write', path: path.join(DOCS, 'k.txt'), content: 'x' }, { blocked: () => true, killed: () => false }), code('TEST_MODE'));
  assert.throws(() => F.change({ action: 'delete', path: path.join(DOCS, 'k.txt') }, open), code('FILE_ACTION_INVALID'));
  assert.throws(() => F.undo({ steps: [{ restore: path.join(DOCS, 'c.txt'), path: path.join(DOCS, 'x.txt') }] }, open), code('UNDO_BACKUP_INVALID'), 'yedek yalniz yedek klasorunden');
  assert.equal(fs.existsSync(path.join(DOCS, 'k.txt')), false);
});

test('Geri Donusum Kutusu (K3): sahte yardimci; dogrulama, yasak yol, korunan icerikli klasor', async () => {
  const f = W(path.join(DOCS, 'cop.txt'), 'x'); const calls = [];
  const gone = (file, args, opts, cb) => { calls.push(args); fs.rmSync(JSON.parse(args[args.length - 1]).path, { force: true }); cb(null, '{"ok":true}'); };
  const r = await F.trash(f, { exec: gone, py: process.execPath, script: __filename, ...open }); assert.equal(r.recycled, f); assert.match(r.note, /kalici silinmedi/);
  assert.equal(calls[0][0], '-I', 'yalitilmis Python');
  const stays = (file, args, opts, cb) => cb(null, '{"ok":true}'); const g = W(path.join(DOCS, 'kalan.txt'), 'x');
  await assert.rejects(F.trash(g, { exec: stays, py: process.execPath, script: __filename, ...open }), code('RECYCLE_NOT_CONFIRMED'));
  const no = (file, args, opts, cb) => cb(null, '{"ok":false,"code":"RECYCLE_DRIVE_NOT_FIXED"}');
  await assert.rejects(F.trash(g, { exec: no, py: process.execPath, script: __filename, ...open }), code('RECYCLE_DRIVE_NOT_FIXED'));
  let ran = false; const spy = (a, b, c, cb) => { ran = true; cb(null, '{"ok":true}'); };
  assert.throws(() => F.trash(path.join(H, '.ssh', 'id_rsa'), { exec: spy, py: process.execPath, script: __filename, ...open }), code('FILE_PATH_SECRET_FOLDER'));
  const d = path.join(DOCS, 'SilKlasor'); W(path.join(d, 'a.txt'), 'a'); W(path.join(d, 'sifre.txt'), 'a');
  assert.throws(() => F.trash(d, { exec: spy, py: process.execPath, script: __filename, ...open }), code('FILE_FOLDER_HAS_PROTECTED')); assert.equal(ran, false);
  assert.match(fs.readFileSync(path.join(REPO, 'sidecars', 'recycle.py'), 'utf8'), /FOF_ALLOWUNDO[\s\S]*FOF_WANTNUKEWARNING[\s\S]*DRIVE_FIXED/);
});

test('tek adimda geri alma: receipt gunlugu file_change -> file_restore', () => {
  const Rc = require('../services/operator/receipt'); const mem = {}; Rc.useIo({ get: k => mem[k] || null, put: (k, v) => { mem[k] = v; } });
  assert.equal(Rc.INVERSE.file_change, 'file_restore');
  const f = W(path.join(DOCS, 'geri.txt'), 'orijinal'); F.change({ action: 'write', path: f, content: 'yeni', overwrite: true }, open);
  assert.equal(Rc.undoable()[0].tool, 'file_change');
  const u = Rc.undoLast(); assert.equal(u.undone, true); assert.equal(fs.readFileSync(f, 'utf8'), 'orijinal'); Rc.useIo(null);
});

test('baglanti: arac kaydi, katmanlar (K0/K2/K3), planli kanal, uzman tavani, onay karti, file_find klasoru', async () => {
  const { byName } = require('../services/core/tools'); const SA = require('../services/core/standing-approvals'); const guard = require('../services/core/guard');
  assert.equal(byName.file_read.risk, 'read'); assert.equal(byName.file_list.risk, 'read'); assert.equal(byName.file_change.risk, 'write'); assert.equal(byName.file_delete.risk, 'write');
  assert.equal(SA.classify('file_change').grantable, true, 'K2: kalici izne acik'); assert.equal(SA.classify('file_delete').grantable, false, 'K3: her seferinde onay');
  assert.ok(guard.check('file_change', 'write', { channel: 'schedule' }).escalate, 'planli kanalda kalici izin gecmez');
  assert.equal(guard.wrapUntrusted('file_read', 'x').tainted, true, 'okunan dosya dis icerik');
  const crew = require('../services/crew'); assert.ok(crew.SPECIALISTS.operator.tools.includes('file_change')); assert.ok(crew.SPECIALISTS.operator.tools.length <= 40);
  const p = path.join(DOCS, 'r.txt'); W(p, 'merhaba'); const out = byName.file_read.run({ path: p }); assert.equal(out.text, 'merhaba');
  W(path.join(process.env.MERGEN_WORKSPACE, 'ws.txt'), 'calisma alani'); assert.equal(byName.file_read.run({ path: 'ws.txt' }), 'calisma alani', 'goreli yol eski davranis (workspace)');
  assert.throws(() => byName.file_read.run({ path: '../disari.txt' }), /calisma alaninin disinda/);
  assert.match(F.describe('file_change', { action: 'move', from: 'C:/a.txt', to: 'C:/b.txt', overwrite: true }), /USTUNE YAZAR/); assert.match(F.describe('file_delete', { path: 'C:/a.txt' }), /kalici silme degil/); assert.equal(F.describe('file_delete', { path: 'a.txt' }), '');
  const D = require('../services/operator/daily-tools'); W(path.join(DOCS, 'Bul', 'fatura-ekim.pdf'), 'x');
  const fr = D.fileFind({ query: 'fatura', folder: path.join(DOCS, 'Bul') }); assert.equal(fr.total, 1); assert.deepEqual(fr.searched, [path.join(DOCS, 'Bul')]);
  assert.throws(() => D.fileFind({ query: 'id', folder: path.join(H, '.ssh') }), code('FIND_FOLDER_REJECTED'));
});

test('okuma: model " — " isaretini dusurup yolu bozarsa adi birebir uyan dosya okunur; yoksa benzerler onerilir', () => {
  const dl = path.join(H, 'Downloads'); const real = W(path.join(dl, 'Mergen OS — İlerleme Kaydı.md'), 'ilerleme');
  W(path.join(dl, '.env'), 'GIZLI=1'); W(path.join(dl, 'Mergen OS notlar.md'), 'x');
  const r = F.read(path.join(dl, 'Mergen OS', 'İlerleme Kaydı.md'));
  assert.equal(r.path, real); assert.equal(r.text, 'ilerleme'); assert.match(r.note, /birebir uyan/);
  assert.throws(() => F.read(path.join(dl, 'Mergen OS', 'Ilerleme Raporu.md')), e => e.code === 'FILE_NOT_FOUND' && e.suggestions.includes(real) && !e.suggestions.some(s => s.endsWith('.env')) && /yeniden oku/.test(e.message));
  assert.throws(() => F.read(path.join(dl, 'tamamen-baska.txt')), e => e.code === 'FILE_NOT_FOUND' && !e.suggestions);
});
