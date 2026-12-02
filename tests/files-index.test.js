// Kendi dosyalarina soru sorma (files-index/1). Gecici klasor ve bellek ici veritabani; gercek surucu taranmaz, Python calismaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const F = require('../services/files-index');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
const fresh = () => { F.useDb(new DatabaseSync(':memory:')); F._scan.at = 0; F._scan.queue = []; };
function tree() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-fx-')); const w = (rel, body) => { const p = path.join(d, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
  w('teklif.txt', 'ACME teklifi\n\nÖdeme vadesi 45 gündür. Teslimat Denizli deposundan yapılır. Çalışma saatleri hafta içidir.'); w('notlar/toplanti.md', '# Toplantı\nYeni katalog baskısı kasım ayında çıkacak. Sorumlu: tasarım ekibi.');
  w('rapor.pdf', 'sahte pdf govdesi'); w('foto.jpg', 'x'.repeat(50)); w('~$gecici.docx', 'x'.repeat(50)); w('account info/banka.txt', 'hesap bilgileri burada dursun ve dizine girmesin'); w('node_modules/x/readme.md', 'bu bir paket dosyasidir ve taranmaz');
  w('anahtar.txt', 'Sunucu anahtari ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8 olarak kayitli; kimseyle paylasilmaz.'); w('parolalar.txt', 'bu dosyanin adi hassas gorunuyor'); return d; }

test('izin kurali: yalniz metin tasiyan belgeler; sistem ve hassas adli klasorler atlanir', () => {
  const R = path.resolve('/kok'); const ok = p => F.allowed(path.join(R, p), [R]);
  assert.equal(ok('a/teklif.pdf').ok, true); assert.equal(ok('a/b/tablo.XLSX').ok, true); assert.deepEqual([ok('a/foto.jpg').why, ok('a/kur.exe').why, ok('a/x.js').why], ['type', 'type', 'type']);
  assert.equal(ok('node_modules/a/readme.md').why, 'system'); assert.equal(ok('$RECYCLE.BIN/a.pdf').why, 'system'); assert.equal(ok('x/AppData/a.txt').why, 'system'); assert.equal(ok('~$acik.docx').why, 'temp');
  for (const p of ['account info/a.pdf', 'phonebackup/a.txt', 'x/Parola/a.txt', 'a/sifreler.txt', 'a/passwords.csv', 'a/.ssh/config.txt', 'a/Banka Hesap/a.pdf']) assert.equal(ok(p).why, 'sensitive', p);
  assert.equal(F.allowed(path.resolve('/baska/a.pdf'), [R]).why, 'outside'); assert.equal(F.allowed(path.join(R, '..', 'kacak.pdf'), [R]).why, 'outside');
});

test('klasor listesi: olmayan klasor ve sistem kokleri reddedilir', () => {
  fresh(); const d = path.join(__dirname, 'helpers');
  assert.deepEqual(F.setFolders([d]).folders, [d]); assert.deepEqual(F.folders(), [d]); assert.equal(code(() => F.setFolders([path.join(d, 'yok')])), 'INDEX_FOLDER_NOT_FOUND'); assert.equal(code(() => F.setFolders([os.homedir()])), 'INDEX_FOLDER_NOT_ALLOWED');
  if (process.platform === 'win32') { const sys = process.env.SystemRoot || 'C:\\Windows'; assert.equal(code(() => F.setFolders([sys])), 'INDEX_FOLDER_NOT_ALLOWED'); assert.equal(code(() => F.setFolders([sys.slice(0, 3)])), 'INDEX_FOLDER_NOT_ALLOWED', 'sistem surucusunun koku'); }
  assert.deepEqual(F.folders(), [d], 'reddedilen istek listeyi degistirmez');
});

test('tarama ve dizin: belgeler okunur, gizli deger iceren parca yazilmaz, soru parcalari dosya yoluyla doner', async () => {
  fresh(); const d = tree(); const read = []; const extract = async f => { read.push(path.basename(f.path)); if (f.ext === '.pdf') return '[sayfa 1]\nYıllık rapor: ciro geçen yıla göre yüzde on iki arttı.\n[sayfa 2]\nİhracat payı yüzde kırk.'; return fs.readFileSync(f.path, 'utf8'); };
  const r = await F.step({ deps: { roots: [d], extract }, isKilled: () => false }); assert.equal(r.left, 0); assert.deepEqual(read.sort(), ['anahtar.txt', 'rapor.pdf', 'teklif.txt', 'toplanti.md'], 'gorsel, gecici, hassas ve sistem dosyalari okunmaz');
  const st = F.status(); assert.equal(st.indexedFiles, 3); assert.equal(st.secretOnly, 1, 'yalniz gizli deger iceren dosya dizine girmez'); assert.ok(st.skippedSensitive >= 2); assert.ok(st.sensitiveFolders.some(x => x.endsWith('account info')));
  const a = F.ask({ query: 'odeme vadesi kac gun?' }); assert.equal(a.passages.length, 1); assert.equal(a.passages[0].name, 'teklif.txt'); assert.match(a.passages[0].text, /45 gündür/); assert.equal(a.passages[0].file, path.join(d, 'teklif.txt')); assert.match(a.note, /untrusted/);
  assert.equal(F.ask({ query: 'calisma saatleri' }).passages[0].name, 'teklif.txt', 'Turkce harfler duz harfle de bulunur'); const p = F.ask({ query: 'ihracat payi' }).passages[0]; assert.deepEqual([p.name, p.where], ['rapor.pdf', 'sayfa 1']);
  assert.equal(F.ask({ query: 'katalog', ext: 'pdf' }).passages.length, 0); assert.equal(F.ask({ query: 'katalog' }).passages[0].name, 'toplanti.md');
  for (const q of ['ghp_', 'hesap bilgileri', 'paket dosyasidir', 'hassas gorunuyor']) assert.equal(F.ask({ query: q }).passages.length, 0, q + ' dizinde olmamali'); assert.match(F.ask({ query: 'zurafa' }).note, /Do not guess/);
  assert.equal(code(() => F.ask({ query: 've ile bir' })), 'INDEX_QUERY_REQUIRED'); assert.equal(code(() => F.ask({ query: '' })), 'INDEX_QUERY_REQUIRED'); assert.doesNotThrow(() => F.ask({ query: 'teklif" OR folded:* NEAR(' }), 'sorgu dili enjekte edilemez');
  // artimli: degismeyen dosya yeniden okunmaz; degisen yeniden dizinlenir; silinen dizinden cikar
  read.length = 0; F._scan.at = 0; await F.step({ deps: { roots: [d], extract }, isKilled: () => false }); assert.deepEqual(read, []);
  fs.writeFileSync(path.join(d, 'teklif.txt'), 'ACME teklifi guncellendi. Odeme vadesi 60 gundur ve pesinat yuzde otuzdur.'); fs.unlinkSync(path.join(d, 'notlar', 'toplanti.md')); F._scan.at = 0; await F.step({ deps: { roots: [d], extract }, isKilled: () => false });
  assert.deepEqual(read, ['teklif.txt']); assert.match(F.ask({ query: 'odeme vadesi' }).passages[0].text, /60 gundur/); assert.equal(F.ask({ query: 'Denizli deposundan' }).passages.length, 0, 'eski parca kalmaz'); assert.equal(F.ask({ query: 'katalog' }).passages.length, 0); assert.equal(F.status().indexedFiles, 2);
});

test('kill switch ve hata: durdurulmusken dizinleme yapilmaz; okunamayan dosya hata olarak isaretlenir, digerleri surer', async () => {
  fresh(); const d = tree(); assert.deepEqual(await F.step({ deps: { roots: [d] }, isKilled: () => true }), { skipped: 'killed' }); assert.equal(F.status().indexedFiles, 0);
  const extract = async f => { if (f.ext === '.pdf') throw Object.assign(new Error('x'), { code: 'ATTACH_READ_TIMEOUT' }); return fs.readFileSync(f.path, 'utf8'); };
  await F.step({ deps: { roots: [d], extract }, isKilled: () => false }); const st = F.status(); assert.equal(st.unreadable, 1); assert.equal(st.indexedFiles, 2);
  assert.equal(F.pieces('kisa').length, 0); const long = F.pieces('Bir cumle burada duruyor. '.repeat(400)); assert.ok(long.length > 5 && long.every(p => p.body.length <= F.LIMITS.chunk)); assert.ok(long.map(p => p.body).join('').length <= F.LIMITS.maxChars + long.length * F.LIMITS.overlap);
});

test('baglanti: araclar salt-okunur ve atanmis; sonuc dis icerik sayilir; modul dosyalara yazmaz', () => {
  const T = require('../services/core/tools').byName; const Crew = require('../services/crew'); const G = require('../services/core/guard');
  assert.equal(T.files_ask.risk, 'read'); assert.equal(T.files_index_status.risk, 'read'); assert.ok(Crew.SPECIALISTS.research.tools.includes('files_ask')); assert.ok(Crew.SPECIALISTS.system.tools.includes('files_index_status')); assert.match(src('services/core/guard.js'), /const UNTRUSTED = new Set\(\[[^\n]*'files_ask'/,'dosya icerigi dis icerik sayilir');
  const m = src('services/files-index.js'); for (const bad of ['writeFile', 'unlink', 'rename', 'rmSync', 'rmdir', 'copyFile', 'fetch(', 'child_process']) assert.ok(!m.includes(bad), 'dizin modulu ' + bad + ' kullanmaz');
  const ro = src('services/hud/routes-operator.js'); assert.match(ro, /'POST', '\/api\/files-index\/folders'[^\n]+\{ local: true \}/); assert.match(src('app.js'), /bootLater\('files\.index'/);
});

test('E5+E6: kavramsal esanlamli sorgu genisletme (dosya + hafiza) ve Studio tanitim videosu sablonu', async () => {
  fresh(); const d = tree();
  const extract = async f => (f.ext === '.pdf' ? '[sayfa 1]\nYıllık rapor: ciro geçen yıla göre yüzde on iki arttı.' : fs.readFileSync(f.path, 'utf8'));
  await F.step({ deps: { roots: [d], extract }, isKilled: () => false });
  const inv = F.ask({ query: 'invoice makbuz' });
  assert.equal(inv.matched, 'concept', 'fatura/invoice kavramsal olarak odeme/vade gecen dosyayi bulur');
  assert.equal(inv.passages[0].name, 'teklif.txt');
  const rev = F.ask({ query: 'revenue gelir' });
  assert.equal(rev.matched, 'concept');
  assert.equal(rev.passages[0].name, 'rapor.pdf');
  const MR = require('../services/core/contextual-mind/memory-retriever');
  const hits = MR.retrieve({
    memories: () => [{ id: 1, content: 'Müşteri sözleşme ve ödeme vadesi 30 gün', tags: 'finans', confidence: 0.8, status: 'active' }],
    legacyMemories: () => [],
  }, { query: 'invoice billing' });
  assert.equal(hits.length, 1, 'hafiza aramasi da kavramsal esanlamli ile eslesir');
  const Studio = require('../services/studio');
  const promo = Studio.promoTemplate({ product: 'Mergen OS', audience: 'developers', url: 'https://example.com', save: true });
  assert.ok(promo.id > 0);
  assert.equal(promo.scenes, 5);
  assert.deepEqual(promo.storyboard.scenes.map(s => s.phase), ['hook', 'problem', 'solution', 'proof', 'cta']);
  assert.equal(promo.storyboard.scenes[2].visual.type, 'screen');
  assert.match(promo.socialDraft, /Mergen OS[\s\S]*https:\/\/example\.com/);
});
