// Ofis belgesi uretimi: tanim dogrulama, guvenli cikti yolu, sahte surecle calistirma, arac kaydi. Gercek Python veya ag YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const O = require('../services/office');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const XL = { kind: 'xlsx', sheets: [{ name: 'A', rows: [['Ay', 'Gelir'], ['Ocak', 10]] }] };

function rig(reply = { ok: true, bytes: 123 }) {
  const r = { calls: [] }; const py = path.join(tmp, 'py-office.exe'), script = path.join(tmp, 'office.py'); fs.writeFileSync(py, ''); fs.writeFileSync(script, ''); r.root = fs.mkdtempSync(path.join(tmp, 'ws-'));
  r.spawnImpl = (file, args, opts) => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); let stdin = ''; c.stdin = { write: d => { stdin += d.toString('utf8'); }, end() {} }; c.kill = () => {};
    r.calls.push({ args, opts, stdin: () => stdin }); setImmediate(() => { if (reply.ok) fs.writeFileSync(args[2], 'x'); c.stdout.emit('data', Buffer.from(JSON.stringify(reply))); c.emit('exit', 0); }); return c; };
  r.opts = { spawnImpl: r.spawnImpl, python: py, script, root: r.root, testMode: false }; return r;
}

test('tanim dogrulama: tur, sayfa/satir/hucre tipleri, slayt ve blok zorunlulugu', () => {
  assert.equal(O.validate(XL).kind, 'xlsx'); assert.deepEqual([...O.KINDS], ['xlsx', 'docx', 'pptx', 'pdf']);
  const bad = (s, code) => assert.throws(() => O.validate(s), new RegExp(code));
  bad(null, 'OFFICE_SPEC_REQUIRED'); bad({ kind: 'exe' }, 'OFFICE_KIND_INVALID'); bad({ kind: 'xlsx', sheets: [] }, 'OFFICE_SHEETS_INVALID'); bad({ kind: 'xlsx', sheets: [{ rows: [[{ a: 1 }]] }] }, 'OFFICE_ROWS_INVALID');
  bad({ kind: 'xlsx', sheets: [{ rows: 'x' }] }, 'OFFICE_ROWS_INVALID'); bad({ kind: 'pptx', slides: [] }, 'OFFICE_SLIDES_INVALID'); bad({ kind: 'docx' }, 'OFFICE_BLOCKS_INVALID'); bad({ kind: 'pdf', blocks: [] }, 'OFFICE_BLOCKS_INVALID');
  assert.equal(O.validate({ kind: 'pdf', blocks: [{ p: 'Merhaba' }] }).kind, 'pdf');
});

test('cikti yolu: yalniz calisma alani/office; kacis ve tehlikeli karakterler temizlenir; Turkce ad korunur', () => {
  const root = path.join(tmp, 'ws-x'); const t = n => O.target(n, 'xlsx', root);
  assert.equal(t('Bütçe Şubat').rel, 'office/Bütçe Şubat.xlsx'); assert.equal(t('../../etc/passwd').rel, 'office/.etcpasswd.xlsx'.replace('/.', '/.')); assert.equal(path.dirname(t('../../x').file), path.join(root, 'office'));
  assert.equal(t('C:\\Windows\\sys').rel, 'office/CWindowssys.xlsx'); assert.equal(t('rapor.exe').rel, 'office/rapor.xlsx'); assert.equal(t('  ').rel, 'office/belge.xlsx'); assert.equal(t('a<b>|c?*"').rel, 'office/abc.xlsx');
  for (const n of ['../../x', '..\\..\\x', '/abs/y', 'a/b/c']) assert.equal(path.dirname(path.resolve(t(n).file)), path.resolve(root, 'office'), n);
});

test('uretim: sabit komut, tanim stdin ile, kabuksuz; ustune yazmaz; hata durumunda dosya birakmaz; test modunda calismaz', async () => {
  const r = rig(); const out = await O.create({ name: 'Bütçe', spec: XL }, r.opts);
  assert.deepEqual(out, { state: 'created', kind: 'xlsx', file: 'office/Bütçe.xlsx', bytes: 123, local: true }); assert.doesNotMatch(JSON.stringify(out), /[A-Za-z]:\\\\/);
  const c = r.calls[0]; assert.deepEqual(c.args.slice(0, 2).map(a => path.basename(a)), ['-u', 'office.py']); assert.equal(path.dirname(c.args[2]), path.join(r.root, 'office')); assert.equal(c.opts.shell, undefined);
  assert.deepEqual(JSON.parse(c.stdin()), XL); assert.equal(Object.keys(c.opts.env).some(k => /KEY|TOKEN|SECRET|PASSWORD/i.test(k)), false);
  await assert.rejects(() => O.create({ name: 'Bütçe', spec: XL }, r.opts), /OFFICE_FILE_EXISTS/); assert.equal(r.calls.length, 1, 'var olan dosya icin surec baslamaz');
  const f = rig({ ok: false, error: 'OFFICE_FAILED' }); await assert.rejects(() => O.create({ name: 'x', spec: XL }, f.opts), /OFFICE_FAILED/); assert.equal(fs.existsSync(path.join(f.root, 'office', 'x.xlsx')), false);
  await assert.rejects(() => O.create({ name: 'y', spec: XL }, { ...rig().opts, testMode: true }), /OFFICE_TEST_MODE/); await assert.rejects(() => O.create({ name: 'y', spec: { kind: 'zip' } }, rig().opts), /OFFICE_KIND_INVALID/);
  await assert.rejects(() => O.create({ name: 'y', spec: XL }, { ...rig().opts, python: path.join(tmp, 'yok.exe') }), /OFFICE_NOT_INSTALLED/);
});

test('arac kaydi: office_create yazma risklidir (onay kuyrugu); betikler ag kullanmaz', () => {
  const Tools = require('../services/core/tools'); const t = Tools.byName.office_create; assert.ok(t); assert.equal(t.risk, 'write'); assert.deepEqual(t.parameters.required, ['spec']);
  assert.doesNotMatch(src('studio/office.py'), /requests\.|urllib|http\.client|socket\.|subprocess|os\.system/); assert.doesNotMatch(src('services/office.js').replace(/^\s*\/\/.*$/gm, ''), /fetch\(|shell:\s*true|exec\(/);
});

test('2026-11-11 canli: yaygin tur yazimlari ve eksik blocks duzeltilir; dogrulama sinirlari ayni kalir', async () => {
  const assert = require('node:assert'); const O = require('../services/office');
  for (const [k, want] of [['word', 'docx'], ['Word', 'docx'], ['DOCX', 'docx'], ['.docx', 'docx'], ['Word belgesi', 'docx'], ['excel', 'xlsx'], ['PowerPoint', 'pptx'], ['sunum', 'pptx'], ['PDF', 'pdf']]) assert.equal(O.normalize({ kind: k }).kind, want, k);
  // kind spec disinda ya da type/format adiyla gelirse
  assert.equal(O.normalize({ blocks: [{ p: 'a' }] }, { kind: 'word' }).kind, 'docx'); assert.equal(O.normalize({ type: 'docx' }).kind, 'docx'); assert.equal(O.normalize('{"kind":"word","bullets":["a"]}').kind, 'docx');
  // docx/pdf: blocks yoksa bullets / items / content alanindan kurulur
  assert.deepEqual(O.validate(O.normalize({ kind: 'word', title: 'Alışveriş', bullets: ['süt', 'ekmek', 'yumurta'] })).blocks, [{ h: 'Alışveriş' }, { bullets: ['süt', 'ekmek', 'yumurta'] }]);
  assert.deepEqual(O.normalize({ kind: 'pdf', content: 'bir\n\niki' }).blocks, [{ p: 'bir' }, { p: 'iki' }]);
  assert.deepEqual(O.normalize({ kind: 'docx', blocks: [{ p: 'x' }], bullets: ['y'] }).blocks, [{ p: 'x' }], 'var olan blocks degismez');
  // taninmayan tur ve icerigi olmayan belge yine reddedilir
  assert.throws(() => O.validate(O.normalize({ kind: 'exe' })), /OFFICE_KIND_INVALID/); assert.throws(() => O.validate(O.normalize({ kind: 'zip' }, { kind: 'docx' })), /OFFICE_KIND_INVALID/);
  assert.throws(() => O.validate(O.normalize({ kind: 'word', title: 'Yalnız başlık' })), /OFFICE_BLOCKS_INVALID/); assert.throws(() => O.validate(O.normalize(null)), /OFFICE_SPEC_REQUIRED/);
  // arac hatasi: kod korunur, iletide ipucu var
  await assert.rejects(() => O.TOOL.run({ spec: { kind: 'exe' } }), e => e.code === 'OFFICE_KIND_INVALID' && /^OFFICE_KIND_INVALID: .*xlsx, docx, pptx, pdf/.test(e.message));
});

test('2026-11-11 canli: dosya adi spec icinde gelirse kullanilir; acik name onceliklidir', () => {
  const assert = require('node:assert'); const O = require('../services/office');
  assert.equal(O.normalize({ kind: 'docx', name: 'canli-deneme-3', blocks: [{ p: 'x' }] }).fileName, 'canli-deneme-3');
  assert.equal(O.normalize({ kind: 'xlsx', filename: 'aylık bütçe', sheets: [{ rows: [[1]] }] }).fileName, 'aylık bütçe');
  assert.equal(O.normalize({ kind: 'docx', blocks: [{ p: 'x' }] }).fileName, undefined);
  assert.match(O.target(O.normalize({ kind: 'docx', name: 'canli-deneme-3' }).fileName, 'docx', 'C:/x').rel, /^office\/canli-deneme-3\.docx$/);
});

test('2026-11-11 (25) Excel ilk cagri: ust duzey rows/data ve nesne satirlari sheets bicimine cevrilir; katalog satirinda ornek var', () => {
  const a = O.validate(O.normalize({ kind: 'excel', title: 'Bütçe', rows: [['Kalem', 'Tutar'], ['Kira', 1000]] }));
  assert.deepEqual(a.sheets[0].rows, [['Kalem', 'Tutar'], ['Kira', 1000]]); assert.equal(a.sheets[0].name, 'Sayfa1');
  const b = O.validate(O.normalize({ kind: 'xlsx', sheets: [{ name: 'Ocak', rows: [{ Kalem: 'Kira', Tutar: 1000 }, { Kalem: 'Market', Tutar: 400, Not: 'haftalık' }] }] }));
  assert.deepEqual(b.sheets[0].rows, [['Kalem', 'Tutar', 'Not'], ['Kira', 1000, null], ['Market', 400, 'haftalık']]);
  const c = O.validate(O.normalize({ kind: 'xlsx', sheetName: 'Kasım', data: [{ a: 1 }] }));
  assert.equal(c.sheets[0].name, 'Kasım'); assert.deepEqual(c.sheets[0].rows, [['a'], [1]]);
  assert.throws(() => O.validate(O.normalize({ kind: 'xlsx', rows: 'yok' })), /OFFICE_SHEETS_INVALID/);
  const Cat = require('../services/core/tool-catalog');
  const line = Cat.signature(O.TOOL);
  assert.match(line, /^office_create\(name\?, spec\): .* — ornek args: \{name:"butce", spec:\{kind:"xlsx", sheets:\[\{name:"Ocak", rows:/);
  assert.ok(line.length < 400);
  assert.doesNotMatch(Cat.signature({ name: 'x', description: 'Bir.', parameters: { properties: {} } }), /—/);
});

test('office_create: duz metin dosyasi istegi belgeye cevrilmez (canli 2026-11-12: ".txt yaz" -> .docx)', async () => {
  const assert = require('node:assert'); const O = require('../services/office'); const TC = require('../services/core/turn-context');
  await assert.rejects(O.create({ name: 'not.txt', spec: { kind: 'docx', blocks: [{ p: 'x' }] } }), e => e.code === 'OFFICE_PLAIN_TEXT_FILE');
  assert.equal(O.plainTextAsk("çalışma alanına tur5-ret.txt adlı bir dosya yaz, içine 'ret denemesi' yaz"), true);
  assert.equal(O.plainTextAsk('notlar.md dosyası oluştur'), true);
  assert.equal(O.plainTextAsk('veriler.csv dosyasındaki rakamlardan excel tablosu yap'), false);
  assert.equal(O.plainTextAsk('bütçe için bir word belgesi hazırla'), false);
  assert.equal(O.plainTextAsk(''), false);
  // Arac: model adi uzantisiz gecirse de kullanici cumlesi duz metin dosyasi istiyorsa reddeder ve operatoru isaret eder
  await TC.run({ text: 'calisma alanina a.txt yaz' }, async () => {
    await assert.rejects(O.TOOL.run({ name: 'a', spec: { kind: 'docx', blocks: [{ p: 'x' }] } }), e => e.code === 'OFFICE_PLAIN_TEXT_FILE' && /delegate_to/.test(e.message));
  });
});

test('office_create: kullanici PDF istediyse model docx secse de PDF uretilir (ve tersi); ikisi de gecerse dokunulmaz', () => {
  const assert = require('node:assert'); const O = require('../services/office');
  assert.equal(O.askedKind("Bir PDF belgesi hazırla: başlığı 'Tur 5' olsun"), 'pdf');
  assert.equal(O.askedKind('toplantı için word belgesi yaz'), 'docx');
  assert.equal(O.askedKind('bu word dosyasını pdf yap'), null);
  assert.equal(O.askedKind('bütçe tablosu hazırla'), null);
  const a = { name: 'x', spec: { kind: 'docx', blocks: [{ p: 'y' }] } };
  assert.equal(O.matchAskedKind(a, 'pdf belgesi hazırla').spec.kind, 'pdf');
  assert.equal(O.matchAskedKind({ name: 'x', kind: 'word', spec: { blocks: [{ p: 'y' }] } }, 'pdf olarak hazırla').spec.kind, 'pdf');
  assert.equal(O.matchAskedKind({ name: 'x', spec: { kind: 'pdf', blocks: [{ p: 'y' }] } }, 'word belgesi yaz').spec.kind, 'docx');
  assert.equal(O.matchAskedKind(a, 'belge hazırla'), a);
  const x = { name: 't', spec: { kind: 'xlsx', sheets: [{ name: 'a', rows: [[1]] }] } };
  assert.equal(O.matchAskedKind(x, 'pdf hazırla'), x, 'tablo PDF e cevrilmez');
});
