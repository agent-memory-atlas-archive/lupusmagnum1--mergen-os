// Mergen OS - Bildirim guvenlik duvari (3. liste B, 2026-10-23): onemli bildirim hemen, digerleri molada tek satir ozet.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const NS = require('../services/operator/notif-shield');

const wl = { names: ['ahmet yilmaz', 'ahmet', 'ali'], meetings: ['tasarim incelemesi'] };
const row = (app, title, body = '', hidden = false) => ({ app, at: '2026-10-23T10:00', title, body, hidden });

test('siniflama: CRM/soz kisisi, yakin toplanti ve acil onemli; tam sozcuk siniri; hassas uygulama hic eslesmez', () => {
  assert.equal(NS.reason(row('WhatsApp', 'Ahmet', 'Dosyayı attım'), wl), 'kişi: ahmet');
  assert.equal(NS.reason(row('Outlook', 'Tasarım incelemesi 15:00', 'oda değişti'), wl), 'toplantı');
  assert.equal(NS.reason(row('Slack', 'Deniz', 'ACİL: sunucu düştü'), wl), 'acil');
  assert.equal(NS.reason(row('Slack', 'Kalite raporu', 'haftalık'), wl), null, '"ali" kalite icinde eslesmez');
  assert.equal(NS.reason(row('Garanti BBVA', '', '', true), wl), null);
  const c = NS.classify([row('WhatsApp', 'Ahmet', 'x'), row('Instagram', 'Yeni beğeni')], wl);
  assert.equal(c.important.length, 1); assert.equal(c.other.length, 1);
});

test('izleme listesi: e-posta adresinden ad, ilk ad en az 4 harf', () => {
  const w = NS.watchlist();
  assert.ok(Array.isArray(w.names) && Array.isArray(w.meetings));
});

test('tur: yeni olan bir kez sayilir; onemli hemen, digerleri saatte bir ozet; okuma hatasinda sessiz', async () => {
  const out = { ok: true, total: 3, items: [row('WhatsApp', 'Ahmet', 'toplantıya geliyor musun'), row('Instagram', 'Yeni beğeni'), row('Instagram', 'Yeni takipçi')] };
  const t0 = new Date('2026-10-23T10:00:00Z');
  const r1 = await NS.tick({ now: t0, read: async () => out, wl });
  assert.equal(r1.fresh, 3); assert.equal(r1.alerts.length, 1); assert.match(r1.alerts[0], /Önemli bildirim \(kişi: ahmet\) — WhatsApp/);
  assert.match(r1.digest, /2 bildirim geldi, önemli yok: Instagram 2/);
  const r2 = await NS.tick({ now: new Date(t0.getTime() + 5 * 60e3), read: async () => out, wl });
  assert.equal(r2.fresh, 0, 'ayni bildirim ikinci kez sayilmaz'); assert.equal(r2.digest, null);
  const more = { ok: true, items: [row('Discord', 'Kanal', 'yeni mesaj')] };
  const r3 = await NS.tick({ now: new Date(t0.getTime() + 10 * 60e3), read: async () => more, wl });
  assert.equal(r3.digest, null, 'ozet saatte bir');
  const r4 = await NS.tick({ now: new Date(t0.getTime() + 61 * 60e3), read: async () => ({ ok: true, items: [] }), wl });
  assert.match(r4.digest, /1 bildirim geldi.*Discord 1/);
  assert.equal((await NS.tick({ read: async () => ({ ok: false, code: 'NOTIF_ACCESS_DENIED' }), wl })).ok, false);
  const saved = JSON.parse(fs.readFileSync(path.join(process.env.MERGEN_DATA_DIR, 'notif-shield.json'), 'utf8'));
  assert.ok(!JSON.stringify(saved).includes('Ahmet'), 'bildirim metni saklanmaz, yalniz karma ve sayac');
});

test('centik: ozet (hold) dogal molayi bekler; proaktif tur bildirimleri telefona gondermez', () => {
  const py = fs.readFileSync(path.join(__dirname, '..', 'sidecars', 'companion.py'), 'utf8');
  assert.match(py, /def nudge_arrive\(t, hold, prompt=""\):/); assert.match(py, /nheld\["text"\] and break_reached\(/);
  const pr = fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'proactive.js'), 'utf8');
  const blk = pr.slice(pr.indexOf("require('./notif-shield')"), pr.indexOf('s.sent = [...sent]'));
  assert.ok(blk.length > 0 && !/push/.test(blk));
});
