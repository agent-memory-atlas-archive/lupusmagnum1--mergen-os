require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fflate = require('fflate');
const store = require('../services/skills/store');

test('skills-store: parseSkillMd ve preview calisir', () => {
  const md = `---\nname: test-skill\ndescription: Test amaciyla olusturulan aciklama\nmergen-tools: news_headlines\n---\n\nTalimat adimlari burada yeterli uzunlukta yer almaktadir.`;
  const p = store.parseSkillMd(md);
  assert.equal(p.name, 'test-skill');
  assert.equal(p.description, 'Test amaciyla olusturulan aciklama');
  assert.deepEqual(p.declaredTools, ['news_headlines']);

  const pv = store.preview(md);
  assert.equal(pv.name, 'test-skill');
  assert.equal(pv.canImport, true);
  assert.equal(pv.injection.verdict, 'clean');
});

test('skills-store: unpackZip ve previewZip zip paketlerini cozer', () => {
  const md = `---\nname: zip-demo-skill\ndescription: Zip paketi icerisindeki beceri\nmergen-tools: news_headlines\n---\n\n1. Adim: news_headlines aracini kullanarak gunun onemli basliklarini topla.`;
  const zipData = fflate.zipSync({
    'SKILL.md': fflate.strToU8(md)
  });

  const un = store.unpackZip(Buffer.from(zipData));
  assert.equal(un.type, 'skill_md');
  assert.ok(un.filenames.includes('SKILL.md'));
  assert.match(un.text, /name: zip-demo-skill/);

  const pv = store.previewZip(Buffer.from(zipData));
  assert.equal(pv.name, 'zip-demo-skill');
  assert.equal(pv.isZip, true);
  assert.equal(pv.canImport, true);
  assert.deepEqual(pv.suggestedTools, ['news_headlines']);
});

test('skills-store: skill.json iceren zip paketleri cozulur', () => {
  const manifest = {
    name: 'json-pkg-skill',
    description: 'Manifest iceren paket becerisi',
    allowedTools: ['news_headlines']
  };
  const zipData = fflate.zipSync({
    'skill.json': fflate.strToU8(JSON.stringify(manifest)),
    'README.md': fflate.strToU8('# json-pkg-skill\n\nAdimlar buradadir ve yeterli aciklama mevcuttur.')
  });

  const pv = store.previewZip(Buffer.from(zipData));
  assert.equal(pv.name, 'json-pkg-skill');
  assert.equal(pv.isZip, true);
  assert.equal(pv.canImport, true);
  assert.deepEqual(pv.suggestedTools, ['news_headlines']);
});
