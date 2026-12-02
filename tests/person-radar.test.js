// Mergen OS - Kisi radari (3. liste C, 2026-10-23): meeting_bag action=person ve toplanti durtmesindeki kisi satiri.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('kisi radari: CRM kaydi, o kisiyle acik sozler, son/siradaki toplanti; model yok, gonderme yok', async () => {
  require('../services/crew');   // crm_contacts tablosu
  const { db } = require('../services/core/db');
  db.prepare('INSERT INTO crm_contacts(name, email, next_action, notes) VALUES (?,?,?,?)').run('Ali Kaya', 'ali@acme.com', 'Teklifi gözden geçir', 'Acme satın alma');
  const now = new Date();
  fs.writeFileSync(path.join(process.env.MERGEN_DATA_DIR, 'meeting-bags.json'), JSON.stringify({ builtAt: now.toISOString(), bags: [
    { id: 'x1', title: 'Acme teklif', start: new Date(now.getTime() + 2 * 3600e3).toISOString(), attendees: ['ali@acme.com'], files: [], mails: [], promises: [], crm: [] },
    { id: 'x0', title: 'Ali ile tanışma', start: new Date(now.getTime() - 48 * 3600e3).toISOString(), attendees: [], files: [], mails: [], promises: [], crm: [] },
    { id: 'y', title: 'Başka toplantı', start: new Date(now.getTime() + 3600e3).toISOString(), attendees: ['veli@x.com'], files: [], mails: [], promises: [], crm: [] }] }));
  const B = require('../services/operator/meeting-bag');
  const r = await B.person({ who: 'ali@acme.com' }, {});
  assert.equal(r.ok, true); assert.equal(r.crm[0].name, 'Ali Kaya'); assert.equal(r.crm[0].next, 'Teklifi gözden geçir');
  assert.equal(r.nextMeeting.title, 'Acme teklif'); assert.equal(r.mails.length, 0, 'Gmail bagli degil: e-posta yok, uydurulmaz');
  const r2 = await B.person({ who: 'Ali' }, {}); assert.equal(r2.lastMeeting.title, 'Ali ile tanışma');
  assert.deepEqual(await B.person({ who: ' ' }, {}), { ok: false, error: 'WHO_REQUIRED' });
  const t = require('../services/core/tools').byName.meeting_bag; assert.ok(t.parameters.properties.action.enum.includes('person'));
  assert.equal((await t.run({ action: 'person', who: 'Veli Bilinmez' }, {})).empty, true);
});

test('toplanti durtmesi: cantadaki CRM sonraki adimi ve son e-posta konusu tek satir', () => {
  const P = require('../services/operator/proactive');
  assert.equal(P.personLine({ crm: [{ name: 'Ali Kaya', next: 'Teklifi gözden geçir' }], mails: [{ subject: 'Fiyat listesi' }] }), ' Ali Kaya: Teklifi gözden geçir · son e-posta "Fiyat listesi".');
  assert.equal(P.personLine({ crm: [], mails: [] }), '');
});
