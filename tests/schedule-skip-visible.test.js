// 2026-11-12 canli deneme: 21 etkin isin 8'i hesap beklediginden atlaniyordu; model "atlanan yok" dedi (schedule_list bunu gostermiyordu).
// Ayrica Composio acilisinda hizli yollar "baglı degil" demez; yukleme sirasinda bekler ya da "hazirlaniyor" der.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../services/core/tools').byName;
const { db } = require('../services/core/db');

test('schedule_list: hesap bekleyen etkin is atlaniyor/atlanmaNedeni ile isaretlenir', () => {
  db.prepare("DELETE FROM schedules WHERE name LIKE 'SSV-%'").run();
  db.prepare("INSERT INTO schedules(name,prompt,daily_at,enabled) VALUES (?,?,?,1)").run('SSV-yt', 'Run the comment sweep on the channel', '09:00');
  db.prepare("INSERT INTO schedules(name,prompt,daily_at,enabled) VALUES (?,?,?,1)").run('SSV-not', 'Remind me to drink water', '10:00');
  try {
    const out = T.schedule_list.run({}, { services: {} });
    const rows = out.etkinIsler.filter(r => /^SSV-/.test(r.name));
    const yt = rows.find(r => r.name === 'SSV-yt'), plain = rows.find(r => r.name === 'SSV-not');
    assert.ok(plain && !plain.atlaniyor, 'on kosulsuz is isaretlenmez');
    assert.ok(yt && yt.atlaniyor && yt.atlanmaNedeni, 'hesap bekleyen is atlaniyor + neden');
    assert.ok(out.atlananlar.some(x => x.name === 'SSV-yt'), 'ozet listede de var');
    assert.equal(out.atlananEtkin, out.atlananlar.length);
    assert.ok(out.toplam >= out.etkin && out.etkin === out.etkinIsler.length);
    assert.ok(JSON.stringify(out).length < 20000 || out.etkin > 40, 'cikti kisa: sonuc kisaltmasina takilmaz');
    db.prepare("UPDATE schedules SET enabled=0 WHERE name='SSV-not'").run();
    const all = T.schedule_list.run({ hepsi: true }, { services: {} });
    assert.ok(all.pasifIsler.some(r => r.name === 'SSV-not'), 'hepsi:true pasifleri getirir');
    assert.ok(!T.schedule_list.run({}, { services: {} }).etkinIsler.some(r => r.name === 'SSV-not'), 'varsayilan pasifleri gizler');
  } finally { db.prepare("DELETE FROM schedules WHERE name LIKE 'SSV-%'").run(); }
});

test('hizli yol: Composio yukleniyorsa bekler; hazir olunca arac calisir, olmazsa "hazirlaniyor" der', async () => {
  const Q = require('../services/operator/inbox-cal-quick');
  assert.equal(typeof Q.ensureTool, 'function');
  const tool = '__ssv_tool';
  let warm = true; const agent = { services: { composio: { warming: () => warm } }, toolSpecs: [] };
  setTimeout(() => { agent.toolSpecs.push({ name: tool }); warm = false; }, 60);
  assert.equal(await Q.ensureTool(tool, agent, { maxMs: 2000, stepMs: 10 }), true);
  const slow = { services: { composio: { warming: () => true } }, toolSpecs: [] };
  assert.equal(await Q.ensureTool('__yok', slow, { maxMs: 60, stepMs: 10 }), 'warming');
  const off = { services: { composio: { warming: () => false } }, toolSpecs: [] };
  assert.equal(await Q.ensureTool('__yok', off, { maxMs: 60, stepMs: 10 }), false);
  assert.equal(await Q.ensureTool('__yok', {}, { maxMs: 60, stepMs: 10 }), false);
});

test('zamanlayici: Composio yuklenirken NEEDS_MAIL isi atlanmaz (next_run ilerlemez); yuklendikten sonra eski davranis', () => {
  const Sch = require('../services/core/scheduler');
  const mk = c => new Sch({ agent: { services: { composio: c } }, eventBus: bus(), notify: () => {} });
  const pre = { code: 'NEEDS_MAIL' };
  assert.equal(mk({ warming: () => true }).mailWarming(pre), true);
  assert.equal(mk({ warming: () => false }).mailWarming(pre), false, 'yuklendi: normal atlama');
  assert.equal(mk({ warming: () => true }).mailWarming({ code: 'NEEDS_YOUTUBE' }), false, 'yalniz e-posta');
  assert.equal(mk(undefined).mailWarming(pre), false);
  assert.equal(mk({ warming: () => true }).mailWarming(null), false);
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '..', 'services/core/scheduler.js'), 'utf8'), /if \(pre && this\.mailWarming\(pre\)\)[^\n]*continue;/);
});
