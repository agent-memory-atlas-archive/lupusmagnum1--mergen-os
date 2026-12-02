// Mergen OS - 4. liste 7 ve 8 (2026-10-23): "bunu nerede gormustum" tek arama ve Indirilenler duzen plani.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('evrensel arama: pencere izi + sohbet (+dosya dizini); Gmail yoksa durust not; cikti dis icerik', async () => {
  const { db } = require('../services/core/db');
  try { db.prepare("INSERT INTO messages(role, content) VALUES ('user', 'Kırmızı kapaklı teklif dosyasını Ali gönderdi')").run(); } catch (e) {}
  const RF = require('../services/operator/recall-find');
  const ops = { recallFootprints: q => [{ ts: '2026-10-20 10:00:00', app: 'chrome', title: 'Teklif taslağı - Google Docs', file: null }] };
  const r = await RF.find({ query: 'teklif', ops }, {});
  assert.equal(r.ok, true); assert.equal(r.windows[0].app, 'chrome'); assert.ok(r.chat.some(c => /Kırmızı kapaklı/.test(c.text)));
  assert.match(r.note, /Gmail bağlı değil/); assert.deepEqual(r.mails, []);
  assert.equal((await RF.find({ query: 'a' })).error, 'QUERY_REQUIRED');
  const t = require('../services/core/tools').byName.time_machine; assert.ok(t.parameters.properties.action.enum.includes('find')); assert.equal(t.risk({}, { action: 'find' }), 'read');
  assert.equal(require('../services/core/guard').wrapUntrusted('time_machine', 'x').tainted, true);
});

test('Indirilenler duzeni: kokteki eski dosyalar turune gore plan; yeni ve yarim dosya atlanir; dokunmaz; plan tek onaya girer', () => {
  const D = require('../services/operator/digital-declutter');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-dl-')); const old = new Date(Date.now() - 5 * 864e5);
  const mk = (n, d = old) => { const p = path.join(dir, n); fs.writeFileSync(p, 'x'); fs.utimesSync(p, d, d); };
  mk('rapor.pdf'); mk('foto.JPG'); mk('kur.exe'); mk('yeni.pdf', new Date()); mk('inen.crdownload'); mk('bilinmez.xyz');
  const r = D.organize({ dir, deny: () => false });
  assert.equal(r.loose, 3); assert.deepEqual(r.groups, { Belgeler: 1, Görseller: 1, Kurulumlar: 1 });
  assert.ok(r.plan.steps.every(s => s.tool === 'file_change' && s.args.action === 'move'));
  assert.match(r.plan.steps.find(s => /rapor/.test(s.args.from)).args.to, /Belgeler[\\/]rapor\.pdf$/);
  assert.doesNotThrow(() => require('../services/core/plan-approval').validate(r.plan));
  assert.ok(fs.existsSync(path.join(dir, 'rapor.pdf')), 'plan dosyaya dokunmaz');
  const t = require('../services/core/tools').byName.digital_declutter_scan; assert.deepEqual(t.parameters.properties.action.enum, ['scan', 'organize']);
});
