// Mergen OS - Ay sonu fatura paketi (4. liste 3, 2026-10-23): ayin fatura dosyalari -> tek onayli kopya + ozet planı; kendisi dokunmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const IP = require('../services/operator/invoice-pack');

test('tarama: yalniz bu ayin fatura adli dosyalari; diger dosyalar ve gecen ay atlanir; plan gecerli ve dosyaya dokunulmaz', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-inv-'));
  const now = new Date();
  const mk = (n, d = now) => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); fs.utimesSync(p, d, d); return p; };
  mk('fatura-ekim.pdf'); mk('Invoice_123.pdf'); mk('tatil.jpg'); mk('makbuz-eski.pdf', new Date(now.getFullYear() - 1, 0, 10)); mk('e-arsiv.xml');
  const r = IP.find({ now: new Date(now.getFullYear(), now.getMonth(), 15), dirs: [dir] });
  assert.deepEqual(r.files.map(f => f.name).sort(), ['Invoice_123.pdf', 'e-arsiv.xml', 'fatura-ekim.pdf']);
  assert.equal(r.plan.steps.length, 4); assert.equal(r.plan.steps[0].tool, 'file_change'); assert.equal(r.plan.steps[0].args.action, 'copy');
  assert.match(r.plan.steps[3].args.path, /Mergen Faturalar[\\/]\d{4}-\d{2}[\\/]ozet\.csv$/);
  assert.doesNotThrow(() => require('../services/core/plan-approval').validate(r.plan), 'plan tek onaya girebilir (kopya/yazma geri alinabilir)');
  assert.ok(fs.existsSync(path.join(dir, 'fatura-ekim.pdf')) && !fs.existsSync(r.target), 'tarama hicbir dosyaya dokunmaz');
  assert.equal(IP.find({ now: new Date(now.getFullYear(), now.getMonth(), 3), dirs: [dir] }).month.length, 7, 'ayin ilk gunlerinde gecen ay');
});

test('arac: life_tracker action invoices; plan_run onerisi metinde', () => {
  const L = require('../services/operator/life-trackers'); assert.ok(L.TOOL.parameters.properties.action.enum.includes('invoices'));
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'life-trackers.js'), 'utf8'), /act === 'invoices'\) return require\('\.\/invoice-pack'\)\.find/);   // gercek klasorler testte taranmaz
});
