// Zamanlanmis islerin on kosulu (kullanici karari 2026-10-16): hesap bagli degilse ya da kopyasi bugun calistiysa model cagrilmadan atlanir.
require('./helpers/env');
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const W = require('../services/operator/workflow-health');
const fmt = () => '2026-10-17 10:00:00'; const no = () => false, yes = () => true;
const S = (id, name, prompt, last_run = '2026-10-16 09:00:00') => ({ id, name, prompt, last_run });

test('hesap gerektiren isler: YouTube ve e-posta bagli degilse atlanir; diger isler calisir', () => {
  const d = { youtube: no, mail: no, fmt };
  assert.equal(W.preflight(S(6, 'Daily Markets video', 'studio_create(channel="crypto") ile video üret; YouTube bağlıysa yükle'), [], d).code, 'NEEDS_YOUTUBE');
  assert.equal(W.preflight(S(14, 'Comment sweep', 'Yorum turu: engage_sweep cagir'), [], d).code, 'NEEDS_YOUTUBE');
  assert.equal(W.preflight(S(22, 'Haftalık YouTube SEO ve Büyüme', 'izlenme süresi'), [], d).code, 'NEEDS_YOUTUBE');
  assert.equal(W.preflight(S(17, 'Inbox triage', 'Gelen kutusu: delegate_to mail ile'), [], d).code, 'NEEDS_MAIL');
  assert.equal(W.preflight(S(13, 'Weekly performance report', 'Haftalik performans raporu: youtube_stats, trade_status, ledger_summary'), [], d), null, 'yalniz youtube_stats anmak yetmez');
  assert.equal(W.preflight(S(1, 'Morning briefing', 'Sabah brifingi hazirla'), [], d), null);
  assert.equal(W.preflight(S(6, 'Daily Markets video', 'studio_create ile video üret'), [], { youtube: yes, mail: no, fmt }), null, 'kanal bagliysa calisir');
  assert.equal(W.preflight(S(6, 'x video', 'studio_create'), [], { youtube: () => { throw new Error('x'); }, fmt }).code, 'NEEDS_YOUTUBE', 'okunamazsa atla (fail-closed)');
});

test('kopya is ayni gun ikinci kez calismaz', () => {
  const p = 'Nova Video Studio, AI, Kripto ve Mergen kanalları için her birinden en az birer dikey video hazırla';
  const a = S(20, 'Günlük Dikey Video Üretimi', p, '2026-10-17 08:26:14'), b = S(26, 'Günlük Dikey Video Üretimi — 09:00', p, '2026-10-16 09:03:51');
  const d = { youtube: yes, mail: yes, fmt };
  assert.equal(W.preflight(b, [a, b], d).code, 'DUPLICATE_TODAY'); assert.equal(W.preflight(a, [a, { ...b, last_run: '2026-10-16 09:00:00' }], d), null);
  assert.equal(W.preflight(S(1, 'kisa', 'ozet'), [S(2, 'kisa2', 'ozet', '2026-10-17 09:00:00')], d), null, 'cok kisa metin kopya sayilmaz');
});

test('zamanlayici on kosulu calistirmadan once uygular; atlanan iste last_run degismez; [SESSIZ] yanit bildirim atmaz', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services/core/scheduler.js'), 'utf8');
  assert.ok(src.indexOf("preflight(s, all, this.preDeps())") < src.indexOf("SET last_run=?, next_run=?"));
  assert.match(src, /if \(pre\) \{ db\.prepare\('UPDATE schedules SET next_run=\? WHERE id=\?'\)/); assert.match(src, /'precondition-skip'/);
  assert.match(src, /\/\^\\\[\?SESSIZ\\\]\?\\s\*\$\/i\.test\(reply\)/, '[SESSIZ] yaniti sohbeti kirletmez');
});

test('e-posta on kosulu (2026-10-17): Gmail araclari yuklu olsa da Google hesap izni yoksa gelen kutusu isi atlanir', () => {
  const S = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'scheduler.js'), 'utf8');
  // 2026-10-18: kural crew.mailAvailable'a tasindi (izinsiz gw_ yetmez; davranisi asagidaki test denetler)
  assert.match(S, /mail: \(\) => \{ try \{ return require\('\.\.\/crew'\)\.mailAvailable\(sv\);/);
  const W = require('../services/operator/workflow-health');
  assert.equal(W.preflight({ id: 1, name: 'Inbox triage', prompt: 'Gelen kutusu: delegate_to mail ile ozetle' }, [], { mail: () => false }).code, 'NEEDS_MAIL');
});

test('e-posta on kosulu tek kaynaktan (borc haritasi 1, 2026-10-18): yalniz Composio Gmail bagliyken gecer; izinsiz yerel Google gecmez', () => {
  const Crew = require('../services/crew'); const { tools, byName } = require('../services/core/tools');
  const add = n => { const d = { name: n, risk: 'read', description: n, parameters: { type: 'object', properties: {} }, run: async () => 'ok' }; tools.push(d); byName[n] = d; };
  const del = n => { delete byName[n]; const i = tools.findIndex(t => t.name === n); if (i >= 0) tools.splice(i, 1); };
  const ws = ok => ({ workspace: { authorized: () => ok } });
  try {
    add('gw_search_gmail_messages');
    assert.equal(Crew.mailAvailable(ws(false)), false, 'izinsiz yerel Google tek basina yetmez');
    assert.equal(Crew.mailAvailable(ws(true)), true);
    add('cx_composio_gmail_fetch_emails');
    assert.equal(Crew.mailAvailable(ws(false)), true, 'Composio Gmail yeter');
    const Scheduler = require('../services/core/scheduler'); const sc = new Scheduler({ agent: { services: ws(false) } });
    assert.equal(sc.preDeps().mail(), true, 'zamanlayici ayni kaynagi kullanir');
    const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'health-scan.js'), 'utf8'); assert.match(src, /mailAvailable\(sv\)/);
  } finally { del('gw_search_gmail_messages'); del('cx_composio_gmail_fetch_emails'); }
});

test('workflow repair: kopya ad ve kopya gorevleri devre disi birakir, orijinali korur', () => {
  const { db } = require('../services/core/db');
  db.exec("CREATE TABLE IF NOT EXISTS schedules (id INTEGER PRIMARY KEY, name TEXT, prompt TEXT, every_minutes INTEGER, daily_at TEXT, enabled INTEGER DEFAULT 1, last_run TEXT, next_run TEXT, ts TEXT)");
  const i1 = Number(db.prepare("INSERT INTO schedules(name,prompt,daily_at,enabled) VALUES ('Onarim Testi','Sabah gunluk ozet ve takvim kontrolu yap','09:00',1)").run().lastInsertRowid);
  const i2 = Number(db.prepare("INSERT INTO schedules(name,prompt,daily_at,enabled) VALUES ('Onarim Testi','Farkli gorev metni','09:00',1)").run().lastInsertRowid);
  const dry = W.repair({ dryRun: true });
  assert.ok(dry.disabled.some(d => d.id === i2));
  const real = W.repair({ dryRun: false });
  assert.ok(real.disabled.some(d => d.id === i2));
  assert.equal(db.prepare('SELECT enabled FROM schedules WHERE id=?').get(i1).enabled, 1);
  assert.equal(db.prepare('SELECT enabled FROM schedules WHERE id=?').get(i2).enabled, 0);
});
