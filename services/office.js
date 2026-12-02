// Mergen OS - Ofis belgesi uretimi: Excel (.xlsx), Word (.docx), PowerPoint (.pptx), PDF. Yalniz yerel; ag yok.
// `studio/office.py` betigini sabit argumanlarla calistirir. Cikti YALNIZ calisma alani altindaki `office/` klasorune yazilir;
// dosya adi temizlenir, mevcut dosyanin uzerine YAZILMAZ. Arac yazma risklidir: ajan cagirirsa onay kuyrugundan gecer.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const safety = require('./core/safety');

const REPO = path.resolve(__dirname, '..');
const KINDS = Object.freeze(['xlsx', 'docx', 'pptx', 'pdf']);
const LIMITS = Object.freeze({ maxSpecBytes: 2 * 1024 * 1024, maxSheets: 20, maxRows: 20000, maxCols: 100, maxBlocks: 2000, maxSlides: 200, timeoutMs: 120000 });
const fail = code => Object.assign(new Error(code), { code });
const workspace = () => path.resolve(process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace'));

function validate(spec) {
  const s = spec && typeof spec === 'object' && !Array.isArray(spec) ? spec : null; if (!s) throw fail('OFFICE_SPEC_REQUIRED'); if (!KINDS.includes(s.kind)) throw fail('OFFICE_KIND_INVALID');
  if (Buffer.byteLength(JSON.stringify(s)) > LIMITS.maxSpecBytes) throw fail('OFFICE_SPEC_TOO_LARGE');
  if (s.kind === 'xlsx') { const sh = s.sheets; if (!Array.isArray(sh) || !sh.length || sh.length > LIMITS.maxSheets) throw fail('OFFICE_SHEETS_INVALID');
    for (const x of sh) if (!x || !Array.isArray(x.rows) || x.rows.length > LIMITS.maxRows || x.rows.some(r => !Array.isArray(r) || r.length > LIMITS.maxCols || r.some(v => v !== null && !['string', 'number', 'boolean'].includes(typeof v)))) throw fail('OFFICE_ROWS_INVALID'); }
  if (s.kind === 'pptx' && (!Array.isArray(s.slides) || !s.slides.length || s.slides.length > LIMITS.maxSlides)) throw fail('OFFICE_SLIDES_INVALID');
  if ((s.kind === 'docx' || s.kind === 'pdf') && (!Array.isArray(s.blocks) || !s.blocks.length || s.blocks.length > LIMITS.maxBlocks)) throw fail('OFFICE_BLOCKS_INVALID');
  return s;
}
// 2026-11-11 canli deneme: model "Word belgesi" isteginde kind'i gecersiz yazdi (OFFICE_KIND_INVALID), belge olusmadi ve hata sessiz kaldi.
// Yaygin yazimlar duzeltilir (word -> docx, excel -> xlsx ...); kind spec disinda verildiyse icine alinir; docx/pdf'te blocks yoksa
// bullets / items / content / text alanindan kurulur. Dogrulama (validate) bundan SONRA yine birebir calisir; sinirlar degismez.
const KIND_ALIAS = Object.freeze({ word: 'docx', doc: 'docx', docx: 'docx', belge: 'docx', excel: 'xlsx', xls: 'xlsx', xlsx: 'xlsx', tablo: 'xlsx', spreadsheet: 'xlsx', powerpoint: 'pptx', ppt: 'pptx', pptx: 'pptx', sunum: 'pptx', slides: 'pptx', pdf: 'pdf' });
function normalize(spec, extra = {}) {
  let s = spec; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return spec; } }
  if (!s || typeof s !== 'object' || Array.isArray(s)) return spec; s = { ...s };
  const raw = s.kind !== undefined ? s.kind : (extra.kind !== undefined ? extra.kind : (s.type !== undefined ? s.type : s.format));
  if (typeof raw === 'string') { const k = KIND_ALIAS[raw.trim().toLowerCase().replace(/^\./, '').replace(/\s+(belgesi|dosyasi|dosyası|document|file)$/i, '')]; if (k) s.kind = k; }
  if (s.title === undefined && typeof extra.title === 'string') s.title = extra.title;
  // Dosya adi spec icinde geldiyse (name / filename / file_name / dosya_adi) create() bunu ad olarak kullanir (canli: ad kayboluyor, 'belge' oluyordu)
  for (const k of ['name', 'filename', 'file_name', 'dosya_adi']) if (typeof s[k] === 'string' && s[k].trim() && s.fileName === undefined) s.fileName = s[k].trim().slice(0, 80);
  if ((s.kind === 'docx' || s.kind === 'pdf') && !Array.isArray(s.blocks)) {
    const blocks = []; const list = Array.isArray(s.bullets) ? s.bullets : Array.isArray(s.items) ? s.items : null; const body = typeof s.content === 'string' ? s.content : typeof s.text === 'string' ? s.text : null;
    if (typeof s.title === 'string' && s.title.trim()) blocks.push({ h: s.title.trim().slice(0, 200) });
    if (body && body.trim()) for (const p of body.split(/\n{2,}/).map(x => x.trim()).filter(Boolean)) blocks.push({ p });
    if (list && list.length) blocks.push({ bullets: list.filter(v => ['string', 'number'].includes(typeof v)).map(String) });
    if (blocks.length > (typeof s.title === 'string' && s.title.trim() ? 1 : 0)) s.blocks = blocks;
  }
  // Canli 2026-11-11 (25): Excel isteginde model ilk uc cagrida KIND -> ROWS -> SHEETS hatasi aldi (11 sn). Yaygin yanlis bicimler:
  // sheets yerine ust duzeyde rows/data/table; satirlar nesne dizisi ([{Kalem:'Kira',Tutar:1000}]). Iki boyutlu diziye cevrilir; sinirlar ayni.
  const objRows = r => { if (!Array.isArray(r) || !r.length || !r.every(x => x && typeof x === 'object' && !Array.isArray(x))) return r; const head = [...new Set(r.flatMap(x => Object.keys(x)))].slice(0, 50); return [head, ...r.map(x => head.map(h => (x[h] === undefined ? null : x[h])))]; };
  if (s.kind === 'xlsx') {
    if (!Array.isArray(s.sheets)) { const rows = [s.rows, s.data, s.table].find(Array.isArray); if (rows) s.sheets = [{ name: typeof s.sheetName === 'string' && s.sheetName.trim() ? s.sheetName.trim().slice(0, 31) : 'Sayfa1', rows, ...(s.chart && typeof s.chart === 'object' ? { chart: s.chart } : {}) }]; }
    if (Array.isArray(s.sheets)) s.sheets = s.sheets.map(sh => (sh && typeof sh === 'object' && !Array.isArray(sh) ? { ...sh, rows: objRows(Array.isArray(sh.rows) ? sh.rows : Array.isArray(sh.data) ? sh.data : sh.rows) } : sh));
  }
  return s;
}
const PLAIN_EXT = /\.(txt|md|csv|json|log|ini|xml|html?|ya?ml|js|py|ps1|bat|srt)$/i;
// Kullanici cumlesi duz metin dosyasi adi iceriyor ve ofis belgesi istemiyorsa (model adi uzantisiz gecirse de) belge uretilmez.
function plainTextAsk(text) { const t = String(text || ''); return /[\w-]+\.(txt|md|csv|json|log|ini|ya?ml)(?![\w.])/i.test(t) && !/\b(docx|xlsx|pptx|pdf|word|excel|powerpoint)\b|sunum|tablo|belge/i.test(t); }
const turnText = () => { try { const tc = require('./core/turn-context').get(); return (tc && tc.text) || ''; } catch (e) { return ''; } };
// Kullanici acikca PDF (ya da Word) istediyse ve model digerini sectiyse tur duzeltilir (canli 2026-11-12: "PDF belgesi hazirla" -> .docx).
// Yalniz docx <-> pdf (ikisi de ayni blocks bicimini kullanir); cumlede ikisi de geciyorsa dokunulmaz.
function askedKind(text) { const t = String(text || ''); const pdf = /\bpdf\b/i.test(t), word = /\b(word|docx)\b/i.test(t); return pdf && !word ? 'pdf' : (word && !pdf ? 'docx' : null); }
function matchAskedKind(a, text) { const want = askedKind(text); if (!want || !a || typeof a !== 'object') return a; const n = normalize(a.spec, { kind: a.kind, title: a.title });
  return n && typeof n === 'object' && !Array.isArray(n) && ['docx', 'pdf'].includes(n.kind) && n.kind !== want ? { ...a, kind: undefined, spec: { ...n, kind: want } } : a; }
const HINT = Object.freeze({ OFFICE_PLAIN_TEXT_FILE: 'Bu arac yalniz xlsx/docx/pptx/pdf uretir; duz metin dosyasi (.txt, .md, .csv ...) uretmez ve belgeye cevirmez. Dosya yazma isini delegate_to ile PC operatorune ver (file_change / file_write).', OFFICE_SPEC_REQUIRED: 'spec bir nesne olmali: { kind, title, blocks | sheets | slides }', OFFICE_KIND_INVALID: 'spec.kind su dorduden biri olmali: xlsx, docx, pptx, pdf', OFFICE_BLOCKS_INVALID: 'docx/pdf icin spec.blocks gerekli: [{h:"Baslik"},{p:"Paragraf"},{bullets:["a","b"]}]', OFFICE_SHEETS_INVALID: 'xlsx icin spec.sheets gerekli: [{name, rows:[[...]]}]', OFFICE_ROWS_INVALID: 'rows iki boyutlu dizi olmali; hucreler metin, sayi, true/false ya da null', OFFICE_SLIDES_INVALID: 'pptx icin spec.slides gerekli: [{title, bullets:[]}]', OFFICE_FILE_EXISTS: 'bu adla dosya zaten var; name alanina baska bir ad ver' });
// Guvenli cikti yolu: yalniz <calisma alani>/office/<temiz-ad>.<tur>; ust dizine cikis ve ustune yazma yok.
function target(name, kind, root = workspace()) {
  const base = String(name || 'belge').normalize('NFKC').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\.+/g, '.').trim().slice(0, 80) || 'belge';
  const dir = path.join(root, 'office'); const file = path.join(dir, base + '.' + kind);
  if (path.dirname(path.resolve(file)) !== path.resolve(dir)) throw fail('OFFICE_PATH_REJECTED');
  return { dir, file, rel: 'office/' + base + '.' + kind };
}
function create({ spec, name, kind, title } = {}, { spawnImpl = spawn, python = null, script = path.join(REPO, 'studio', 'office.py'), root, testMode = safety.TEST_MODE } = {}) {
  return new Promise((resolve, reject) => {
    // Duz metin dosyasi istegi ofis belgesine cevrilmez (canli 2026-11-12: "tur5-ret.txt yaz" -> .docx uretildi)
    if (PLAIN_EXT.test(String(name || '').trim())) return reject(fail('OFFICE_PLAIN_TEXT_FILE'));
    let s, t; try { s = validate(normalize(spec, { kind, title })); t = target(name || s.fileName || s.title, s.kind, root); } catch (e) { return reject(e); }
    if (testMode) return reject(fail('OFFICE_TEST_MODE')); const py = python || require('./core/paths').venvPy('studio');
    if (!fs.existsSync(py) || !fs.existsSync(script)) return reject(fail('OFFICE_NOT_INSTALLED')); if (fs.existsSync(t.file)) return reject(fail('OFFICE_FILE_EXISTS'));
    fs.mkdirSync(t.dir, { recursive: true }); let child;
    try { child = spawnImpl(py, ['-u', script, t.file], { env: safety.childEnv({ extra: { PYTHONIOENCODING: 'utf-8' } }), windowsHide: true, cwd: path.dirname(script), stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { return reject(fail('OFFICE_SPAWN_FAILED')); }
    let out = Buffer.alloc(0), done = false; const timer = setTimeout(() => { if (!done) { done = true; try { child.kill(); } catch (e) {} reject(fail('OFFICE_TIMEOUT')); } }, LIMITS.timeoutMs);
    child.stdout.on('data', d => { if (out.length < 1e6) out = Buffer.concat([out, d]); }); if (child.stderr) child.stderr.on('data', () => {});
    child.on('error', () => { if (!done) { done = true; clearTimeout(timer); reject(fail('OFFICE_SPAWN_FAILED')); } });
    child.on('exit', () => { if (done) return; done = true; clearTimeout(timer); let j = null; try { j = JSON.parse(out.toString('utf8')); } catch (e) {}
      if (!j || j.ok !== true) { try { if (fs.existsSync(t.file)) fs.unlinkSync(t.file); } catch (e) {} return reject(fail(j && j.error ? String(j.error).slice(0, 40) : 'OFFICE_INVALID_RESPONSE')); }
      resolve({ state: 'created', kind: s.kind, file: t.rel, bytes: j.bytes, local: true }); });
    try { child.stdin.write(Buffer.from(JSON.stringify(s), 'utf8')); child.stdin.end(); } catch (e) {}
  });
}
const TOOL = { name: 'office_create', risk: 'write', catalogHint: 'ornek args: {name:"butce", spec:{kind:"xlsx", sheets:[{name:"Ocak", rows:[["Kalem","Tutar"],["Kira",1000]]}]}} | docx: spec:{kind:"docx", blocks:[{h:"Baslik"},{p:"Metin"}]}', description: 'Yerel bir ofis belgesi uretir: Excel (xlsx; tablo ve istege bagli cubuk/cizgi grafik), Word (docx), PowerPoint (pptx) veya PDF. Cikti yalniz calisma alanindaki office/ klasorune yazilir; hicbir yere gonderilmez. Duz metin dosyasi (.txt, .md, .csv) icin KULLANMA: o is PC operatorune devredilir.',
  parameters: { type: 'object', required: ['spec'], properties: { name: { type: 'string', description: 'Kullanicinin istedigi dosya adi, uzantisiz (ornek: butce-2026). Aracin adini buraya yazma.' }, spec: { type: 'object', description: '{ kind: xlsx|docx|pptx|pdf, title, sheets:[{name, rows:[[...]], chart?:{type:bar|line,title}}] | blocks:[{h}|{p}|{bullets:[]}|{table:[[]]}] | slides:[{title, bullets:[]}] }' } } },
  // Hata kodu korunur (e.code); iletiye modelin kendini duzeltebilecegi kisa bir ipucu eklenir.
  run: a => { const text = turnText(); return (plainTextAsk(text) ? Promise.reject(fail('OFFICE_PLAIN_TEXT_FILE')) : create(matchAskedKind(a, text))).catch(e => { const h = e && e.code && HINT[e.code]; if (h) throw Object.assign(new Error(e.code + ': ' + h), { code: e.code }); throw e; }); } };
module.exports = { KINDS, LIMITS, PLAIN_EXT, plainTextAsk, askedKind, matchAskedKind, validate, normalize, target, create, TOOL };
