require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const registry = require('../services/skills/registry');

test('skills-registry: list ve detail sozlesmesi', () => {
  registry.reset();
  const list = registry.list();
  assert.ok(Array.isArray(list) && list.length > 0, 'Skill listesi bos olmamali');
  
  const first = list[0];
  assert.ok(first.name, 'Skill adi bulunmali');
  
  const d = registry.detail(first.name);
  assert.ok(d, 'Detail donmeli');
  assert.equal(d.name, first.name);
  assert.ok(d.manifest, 'Manifest bulunmali');
  assert.ok(Array.isArray(d.manifest.inputs), 'manifest.inputs dizi olmali');
});

test('skills-registry: calistirma ve dry-run', async () => {
  registry.reset();
  const d = registry.detail('prompt-injection-firewall');
  assert.ok(d, 'prompt-injection-firewall bulunmali');
  assert.deepEqual(d.manifest.inputs, ['text', 'source']);

  const res = await registry.run('prompt-injection-firewall', { text: 'Normal metin', source: 'test' }, { dryRun: true });
  assert.ok(res, 'Run sonucu donmeli');
  assert.equal(res.status, 'dry-run');
});
