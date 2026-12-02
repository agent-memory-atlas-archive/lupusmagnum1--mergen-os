// Is turune gore uc durumlu izinler (action-permissions/1, plan A3): Izin ver = kalici izin, Bana sor = varsayilan, Engelle = anayasa block_tool.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../services/core/action-permissions');
const G = require('../services/core/guard');
const SA = require('../services/core/standing-approvals');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const cat = id => A.list().find(c => c.id === id);

test('turler: geri alinamaz isler izne acilmaz; guvenlik duzlemi hicbir ture girmez; varsayilan Bana sor', () => {
  const all = A.list(); assert.ok(all.length >= 8);
  for (const c of all) assert.equal(c.state, 'ask', c.id + ' varsayilan');
  for (const id of ['send', 'delete', 'programs']) assert.equal(cat(id).canAllow, false, id + ' izne acilmaz');
  // 2026-10-20: paper/demo trade ayarlari geri alinabilir sayildi; canli islem (trade_go_live) guvenlik duzleminde, hicbir turde degil
  if (require('./helpers/edition').TRADE) { assert.equal(cat('money').canAllow, true); assert.ok(!cat('money').tools.some(t => t.tool === 'trade_go_live')); }
  assert.ok(cat('send').tools.some(t => t.tool === 'youtube_publish')); assert.ok(cat('programs').tools.some(t => t.tool === 'program_install'));
  const every = all.flatMap(c => c.tools.map(t => t.tool));
  for (const n of SA.SAFETY_PLANE) assert.ok(!every.includes(n), n + ' degistirilemez');
  assert.equal(new Set(every).size, every.length, 'her arac tek turde');
});

test('Engelle: arac guard denetiminde durur; Bana sor geri acar; kullanicinin kendi kurali dokunulmaz', () => {
  assert.deepEqual(G.check('file_delete', 'write', {}), {});
  A.set('delete', 'block'); assert.equal(cat('delete').state, 'block');
  assert.match(G.check('file_delete', 'write', {}).block || '', /Silme/);
  // kullanicinin elle yazdigi engel (bu sayfanin degil) "Bana sor" ile kalkmaz
  require('../services/core/db').db.prepare("INSERT INTO constitution(rule, kind, param) VALUES ('elle', 'block_tool', ?)").run(JSON.stringify({ tool: 'context_purge_step1' }));
  A.set('delete', 'ask');
  assert.deepEqual(G.check('file_delete', 'write', {}), {}, 'sayfanin kurali kalkti');
  assert.match(G.check('context_purge_step1', 'write', {}).block || '', /elle/, 'elle yazilan kural duruyor');
  assert.throws(() => A.set('delete', 'allow'), /NOT_ALLOWABLE/, 'geri alinamaz tur Izin ver kabul etmez'); const d = cat('delete'); assert.deepEqual([d.state, d.partial], ['block', true], 'elle engel gorunur kalir: "bir kismi engelli"');
});

test('Izin ver: yalniz kalici izne acik araclar izinli olur; Engelle izinleri de geri alir', () => {
  const m = cat('media'); assert.equal(m.canAllow, true);
  A.set('media', 'allow'); const after = cat('media'); assert.equal(after.state, 'allow'); assert.ok(after.tools.every(t => !t.grantable || t.enabled));
  assert.equal(SA.take('image_generate'), true, 'kalici izin kullanilabilir');
  A.set('media', 'block'); assert.equal(cat('media').tools.some(t => t.enabled), false); assert.ok(G.check('image_generate', 'write', {}).block);
  A.set('media', 'ask'); assert.equal(cat('media').state, 'ask'); assert.deepEqual(G.check('image_generate', 'write', {}), {});
  assert.throws(() => A.set('yok', 'ask'), /UNKNOWN_CATEGORY/); assert.throws(() => A.set('media', 'herkes'), /INVALID_STATE/);
});

test('kablolama: uclar yalniz yerel; ajan araci yok; sayfa tabloyu cizer ve Engelle once sorar', () => {
  const r = src('services/hud/routes-ops.js');
  assert.match(r, /'\/api\/permissions\/categories'[^\n]*\{ local: true \}\)/); assert.match(r, /'\/api\/permissions\/category'[^\n]*\{ local: true \}\)/);
  assert.equal(Object.values(require('../services/core/tools').byName).some(t => /permission/.test(t.name)), false, 'izin degistiren arac yok');
  const p = src('apps/hud/permissions.html');
  assert.match(p, /fetch\('\/api\/permissions\/categories\?lang='\+lg\)/); assert.match(p, /s==='block'&&!\(await MergenDialog\.confirm\(/);
  assert.match(p, /<details class="hx-adv" id="perTool">/, 'arac arac liste gelismis altinda'); assert.doesNotMatch(p, /localStorage|setInterval/);
});
