// Videoda kaynakca + QC uyarisi (vizyon #2). Saf yardimcilar, kalite kapisi ve hat meta verisi; ag yok, gecici DB.
const { tmp } = require('./helpers/env');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const SC = require('../services/video/source-credits');
const QG = require('../services/creator/quality-gate');

const SRC = [{ id: 's1', title: 'NASA: The Moon is 384,400 km from Earth', url: 'https://science.nasa.gov/moon', license: 'reference-only' },
  { id: 's2', title: 'Apollo 11 mission overview (1969)', url: 'https://www.youtube.com/watch?v=abc123', license: 'reference-only' },
  { id: 's3', title: 'dup', url: 'https://science.nasa.gov/moon', license: 'x' }, { id: 's4', title: 'bad', url: 'javascript:alert(1)' }];

test('sourcesBlock/withSources: tekil adres, guvenli adres, ikinci kez eklenmez', () => {
  const b = SC.sourcesBlock(SRC); assert.match(b, /^Sources:\n- NASA: The Moon is 384,400 km from Earth \(https:\/\/science\.nasa\.gov\/moon\)\n- Apollo 11/);
  assert.equal(b.split('\n').length, 3, 'tekrar eden ve gecersiz adres alinmaz'); assert.equal(SC.sourcesBlock([]), ''); assert.equal(SC.sourcesBlock(null), '');
  const d = SC.withSources('Video about the Moon.', SRC); assert.match(d, /^Video about the Moon\.\n\nSources:\n/); assert.equal(SC.withSources(d, SRC), d);
  assert.equal(SC.withSources('x', []), 'x');
  const many = Array.from({ length: 40 }, (_, i) => ({ title: 'T' + i, url: 'https://e.com/' + i })); assert.ok(SC.sourcesBlock(many).split('\n').length <= SC.LIMITS.sources + 1);
});

test('extractClaims/checkClaims: sayi, tarih, ozel ad; kaynakta gecenler eslesir', () => {
  const script = 'The Moon is 384,400 km away. In 1969 Neil Armstrong walked there with Apollo 11. About 3 people noticed. Later the planet Saturn showed 146 moons. NASA confirmed it.';
  const keys = SC.extractClaims(script).map(c => c.text);
  for (const k of ['384,400', '1969', 'Neil Armstrong', 'Apollo', 'Saturn', '146', 'NASA']) assert.ok(keys.includes(k), k + ' ' + keys.join('|'));
  assert.ok(!keys.includes('3'), 'kucuk duz sayi olgu sayilmaz'); assert.ok(!keys.includes('The'), 'durak sozcuk');
  const r = SC.checkClaims(script, SRC); const un = r.unmatched.map(c => c.text).sort();
  assert.deepEqual(un, ['146', 'Neil Armstrong', 'Saturn']);
  assert.equal(SC.checkClaims('Nothing special here.', SRC).unmatched.length, 0);
  // ozet/alinti alani da kaynak metni sayilir
  assert.equal(SC.checkClaims('Saturn has 146 moons.', [{ title: 'x', url: 'https://e.com', excerpt: 'Saturn now has 146 confirmed moons' }]).unmatched.length, 0);
});

test('kalite kapisi: eslesmeyen olgu iddiasi UYARI verir, engellemez; eslesen senaryo temiz gecer', () => {
  const BODY = SRC.map((s, i) => (i < 2 ? { ...s, excerpt: 'reference text '.repeat(10) } : s));   // 2026-11-06: esleme yalniz govde metni varsa
  const base = { title: 'How far is the Moon', description: 'd', tags: ['moon'], media: { media: [{ risk: 'low' }], music: null }, minutes: 9 };
  const w = QG.evaluate({ ...base, sources: BODY, script: 'Saturn has 146 moons, said Carl Sagan in 1980.' });
  const cit = w.checks.find(c => c.area === 'citations'); assert.equal(cit.level, 'warn'); assert.match(cit.msg, /olgu iddiasi.*eslesmedi/); assert.ok(cit.items.includes('Carl Sagan'));
  assert.equal(w.verdict, 'review', 'uyari: engel degil');
  const ok = QG.evaluate({ ...base, sources: BODY.slice(0, 3), script: 'The Moon is 384,400 km away. Apollo 11 landed in 1969.' });
  assert.equal(ok.checks.find(c => c.area === 'citations').level, 'ok'); assert.equal(ok.verdict, 'pass');
  assert.equal(QG.evaluate({ ...base, sources: [], script: 'Saturn has 146 moons.' }).checks.some(c => c.area === 'citations'), false, 'kaynak yoksa mevcut blok kurali gecerli');
});

test('kullanici karari 2026-11-06: kaynaklarin yalniz baslik/adresi varsa uyari yok (gurultu), bilgi satiri', () => {
  const base = { title: 'How far is the Moon', description: 'd', tags: ['moon'], media: { media: [{ risk: 'low' }], music: null }, minutes: 9 };
  const bare = [{ title: 'NASA Moon facts', url: 'https://nasa.gov/moon' }, { title: 'Saturn overview', url: 'https://e.com/s' }];
  assert.equal(SC.canCheck(bare), false); assert.equal(SC.qcWarning('Saturn has 146 moons, said Carl Sagan.', bare), null);
  const r = QG.evaluate({ ...base, sources: bare, script: 'Saturn has 146 moons, said Carl Sagan in 1980.' }).checks.find(c => c.area === 'citations');
  assert.equal(r.level, 'ok'); assert.match(r.msg, /tam metni kayitli degil/);
  assert.equal(SC.canCheck([{ title: 't', excerpt: 'x'.repeat(SC.BODY_MIN) }]), true);
});

test('sourcesForContent: hat isinden, yoksa provenance.json dosyasindan', () => {
  const { db } = require('../services/core/db');
  require('../services/longform-pipeline');   // pipeline_jobs tablosu
  const jid = Number(db.prepare('INSERT INTO pipeline_jobs(title,data) VALUES (?,?)').run('Moon', JSON.stringify({ sources: SRC.slice(0, 2) })).lastInsertRowid);
  assert.equal(SC.sourcesForContent({ storyboard: JSON.stringify({ _pipeline: jid }) }, db).length, 2);
  const dir = path.join(tmp, 'videos', '91'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'provenance.json'), JSON.stringify({ sources: [SRC[1]] }));
  assert.equal(SC.sourcesForContent({ storyboard: '{}', video_url: path.join(dir, 'final.mp4') }, db).length, 1);
  assert.deepEqual(SC.sourcesForContent({ storyboard: 'bozuk' }, db), []); assert.deepEqual(SC.sourcesForContent(null, db), []);
});

test('baglanti: yayin araci kaynakcayi uzun videoda ekler; hat meta verisi ayni bolumu kullanir', () => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(src('services/core/tools.js'), /source-credits'\);[^\n]*withSources\(ct\.description \+ chap, SCR\.sourcesForContent\(ct, db\)\)/);
  assert.match(src('services/longform-pipeline.js'), /source-credits'\)\.sourcesBlock\(j\.data\.sources/);
});
