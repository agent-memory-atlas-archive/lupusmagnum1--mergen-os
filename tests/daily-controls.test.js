// Grup 1-2: sessiz saatler, konusma tanima sozcuk duzeltme, web aramasi, gun sonu ozeti, onay gecmisi aramasi, arayuz yardimcilari.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = init => { let v = init; return { get: () => v, put: x => { v = x; } }; };

test('sessiz saatler: varsayilan kapali; gece yarisini asan aralik; bozuk ayar sessiz sayilmaz; zamanlayici isi atlar ve biriktirmez', () => {
  const Q = require('../services/operator/quiet-hours'); Q.useStore(mem(null));
  assert.deepEqual(Q.get(), { enabled: false, start: '23:00', end: '07:00' }); assert.equal(Q.isQuiet(new Date('2026-10-10T23:30:00')), false, 'kapaliyken sessiz degil');
  const at = (h, m = 0) => new Date(2026, 9, 10, h, m);
  const night = { enabled: true, start: '23:00', end: '07:00' }; assert.deepEqual([Q.isQuiet(at(23, 0), night), Q.isQuiet(at(3), night), Q.isQuiet(at(6, 59), night), Q.isQuiet(at(7), night), Q.isQuiet(at(12), night)], [true, true, true, false, false]);
  const day = { enabled: true, start: '09:00', end: '17:00' }; assert.deepEqual([Q.isQuiet(at(8, 59), day), Q.isQuiet(at(9), day), Q.isQuiet(at(16, 59), day), Q.isQuiet(at(17), day)], [false, true, true, false]);
  assert.equal(Q.isQuiet(at(3), { enabled: true, start: 'x', end: '07:00' }), false, 'bozuk ayar: is akislari durmaz');
  assert.deepEqual(Q.set({ enabled: true, start: '22:30', end: '06:00' }), { enabled: true, start: '22:30', end: '06:00', version: 'quiet/1' }); assert.equal(Q.get().enabled, true);
  assert.throws(() => Q.set({ start: '25:00' }), /QUIET_TIME_INVALID/); assert.throws(() => Q.set({ start: '06:00', end: '06:00' }), /QUIET_RANGE_EMPTY/); assert.equal(Q.TOOL.risk, 'internal');
  const sc = src('services/core/scheduler.js');
  assert.match(sc, /if \(quiet\) \{ db\.prepare\('UPDATE schedules SET next_run=\? WHERE id=\?'\)\.run\(computeNextRun\(s\), s\.id\); audit\('scheduler', 'quiet-skip'/, 'yalniz next_run ilerler; last_run degismez');
  assert.ok(sc.indexOf('if (quiet) {') < sc.indexOf('this.agent.handle('), 'sessiz saatte model cagrisi yok'); assert.ok(sc.indexOf("require('./guard').killed()") < sc.indexOf('quiet = '), 'kill switch ve test modu once gelir');
});

test('sozcuk duzeltme: tam sozcuk, buyuk/kucuk harfe duyarsiz; kullanici girisi yerlesigin onunde; gecersiz giris reddedilir', () => {
  const F = require('../services/voice/stt-corrections'); F.useStore(mem(null));
  assert.equal(F.apply('hey merdan, bugün ne var'), 'hey Mergen, bugün ne var'); assert.equal(F.apply('Merdan ve MERDAN'), 'Mergen ve Mergen'); assert.equal(F.apply('merdane ve camerdan'), 'merdane ve camerdan', 'sozcuk ici degismez');
  assert.equal(F.apply('mer  gen aç'), 'Mergen aç', 'iki sozcuklu ifade'); assert.equal(F.apply(''), ''); assert.equal(F.apply(null), '');
  F.add('nova', 'Nova'); F.add('Merdan', 'Mergen OS'); assert.equal(F.apply('merdan nova ile konuş'), 'Mergen OS Nova ile konuş'); assert.equal(F.list().user.length, 2); assert.ok(!F.list().builtin.some(b => b.heard === 'merdan'));
  F.remove('merdan'); assert.equal(F.apply('merdan'), 'Mergen', 'kaldirilinca yerlesik geri gelir');
  for (const bad of [['', 'x'], ['a'.repeat(41), 'x'], ['<script>', 'x'], ['ayni', 'ayni']]) assert.throws(() => F.add(bad[0], bad[1]), /STT_FIX_/);
  assert.equal(F.apply("ııı yarın saat 9'da yok 10'da toplantı toplantı var"), "yarın saat 10'da toplantı var", 'dikte kendi kendini duzeltme ve dolgu temizleme (E3)');
  assert.equal(F.apply("Ali'ye pardon Veli'ye eee mesaj at"), "Veli'ye mesaj at");
  assert.match(src('services/hud-server.js'), /let text = await this\.services\.stt\(Buffer\.concat\(chunks\), mime\);\r?\n\s*try \{ text = require\('\.\/voice\/stt-corrections'\)\.apply\(text\); \} catch \(e\) \{\}/, 'duzeltme hatasi tanimayi bozmaz');
});

test('web aramasi: sonuclar ayristirilir; yonlendirme cozulur; ozel ag ve http disi adres atilir; gizli deger iceren sorgu gonderilmez; sonuc dis icerik', async () => {
  const T = require('../services/core/tools'); const t = T.byName.web_search; assert.ok(t); assert.equal(t.risk, 'read');
  const html = '<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa&amp;rut=1">Ex <b>A</b></a><a class="result__snippet" href="x">snip &amp; more</a>' +
    '<a class="result__a" href="http://127.0.0.1/x">local</a><a class="result__a" href="javascript:alert(1)">js</a><a class="result__a" href="https://example.org/b">B</a><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa">dup</a>';
  assert.deepEqual(T.parseSearch(html, 6), [{ title: 'Ex A', url: 'https://example.com/a', snippet: 'snip & more' }, { title: 'B', url: 'https://example.org/b', snippet: '' }]); assert.equal(T.parseSearch(html, 1).length, 1); assert.deepEqual(T.parseSearch('', 5), []);
  await assert.rejects(t.run({ query: 'a' }), /WEB_SEARCH_QUERY_INVALID/);
  const real = global.fetch; let called = 0; global.fetch = async () => { called++; return { ok: true, text: async () => html }; };
  try { const r = await t.run({ query: 'mergen os', max: 3 }); assert.equal(called, 1); assert.equal(r.results.length, 2); await assert.rejects(t.run({ query: 'anahtar sk-' + 'A'.repeat(48) }), /WEB_SEARCH_SECRET_BLOCKED/); assert.equal(called, 1, 'gizli deger arama motoruna gitmez'); } finally { global.fetch = real; }
  assert.match(src('services/core/guard.js'), /const UNTRUSTED = new Set\(\['web_fetch', 'web_search',/); assert.match(src('services/core/agent.js'), /web_fetch\|web_search\|/, 'cevrimdisi modda engelli');
});

test('gun sonu ozeti ve onay gecmisi aramasi: saf, salt-okunur; gizli deger maskelenir', () => {
  const R = require('../services/operator/review'); const NOW = new Date(2026, 9, 10, 20, 0); const p = n => String(n).padStart(2, '0'); const at = h => { const d = new Date(NOW.getTime() - h * 3600e3); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':00'; };
  const d = { crew: [{ role: 'studio', ts: at(2) }, { role: 'studio', ts: at(30) }], approvals: [{ id: 1, tool: 'file_write', status: 'approved', ts: at(5), decided_ts: at(4), reason: 'rapor yaz' }, { id: 2, tool: 'youtube_publish', status: 'rejected', ts: at(50), decided_ts: at(49) }, { id: 3, tool: 'file_write', status: 'pending', ts: at(1) }],
    proofs: [{ id: 1, tool: 'x', ok: 1, ts: at(3) }, { id: 2, tool: 'x', ok: 0, ts: at(3) }, { id: 3, tool: 'x', ok: 1, ts: at(40) }], content: [{ status: 'ready', ts: at(6) }], usage: [{ day: '2026-10-10', provider: 'g', model: 'm', tin: 1e6, tout: 0 }],
    schedules: [{ name: 'Yarin', enabled: 1, next_run: at(-12) }, { name: 'Bugun', enabled: 1, next_run: at(-1) }, { name: 'Kapali', enabled: 0, next_run: at(-12) }] };
  const e = R.evening(d, { now: NOW, cost: rows => ({ usd: rows.length * 0.5, unpriced: [] }), names: { studio: 'Nova' } });
  assert.deepEqual([e.team.tasks, e.approvals.decided, e.approvals.approved, e.approvals.stillPending, e.work.actions, e.work.failed, e.content.created, e.spend.todayUsd, e.sends], [1, 1, 1, 1, 2, 1, 1, 0.5, false]); assert.deepEqual(e.tomorrow.map(x => x.name), ['Yarin']);
  assert.match(e.lines[0], /Bugün ekip 1 görev tamamladı: Nova 1\./); assert.match(R.evening({}, { now: NOW }).lines.join(' '), /görev almadı.*Yarın için planlı iş yok\./);
  // dunku ozet (canli deneme 2026-11-05: yalniz bugun veriliyordu)
  const y = R.evening(d, { now: NOW, cost: rows => ({ usd: rows.length * 0.5, unpriced: [] }), names: { studio: 'Nova' }, back: 'yesterday' });
  assert.deepEqual([y.date, y.daysAgo, y.team.tasks, y.approvals.decided, y.work.actions, y.spend.todayUsd, y.tomorrow.length], ['2026-10-09', 1, 1, 0, 1, 0, 0]);
  assert.match(y.lines[0], /^Dün ekip 1 görev tamamladı/); assert.match(y.lines.join(' '), /Şu an 1 onay bekliyor\./); assert.ok(!/Yarın/.test(y.lines.join(' ')));
  assert.equal(R.evening(d, { now: NOW, back: 2 }).date, '2026-10-08'); assert.equal(R.evening(d, { now: NOW, back: 99 }).daysAgo, 14); assert.equal(R.evening(d, { now: NOW, back: 'xyz' }).daysAgo, 0);
  assert.ok(require('../services/core/tools').byName.evening_digest.parameters.properties.day, 'arac day parametresi alir');
  const h = R.approvalHistory(d.approvals, { q: 'FILE', days: 7, now: NOW }); assert.deepEqual(h.items.map(i => i.id), [3, 1]); assert.equal(R.approvalHistory(d.approvals, { q: 'rapor', status: 'approved', now: NOW }).items[0].id, 1);
  assert.deepEqual(R.approvalHistory(d.approvals, { status: 'rejected', days: 1, now: NOW }).items, [], 'aralik disi'); assert.equal(R.approvalHistory(d.approvals, { days: 999, now: NOW }).days, 90, 'en cok 90 gun');
  const sec = 'sk-' + 'C'.repeat(48); assert.ok(!JSON.stringify(R.approvalHistory([{ id: 9, tool: 't', status: 'approved', ts: at(1), decided_ts: at(1), reason: sec }], { now: NOW })).includes(sec));
  const ro = src('services/hud/routes-operator.js'); assert.match(ro, /\.add\('GET', '\/api\/review\/evening'/); assert.match(ro, /\.add\('GET', '\/api\/review\/approval-history'/);
  assert.match(ro, /\.add\('POST', '\/api\/quiet-hours',[^\n]*\{ local: true \}\)/, 'sessiz saat ayari yalniz yerel HUD');
  const t = require('../services/core/tools').byName; for (const n of ['evening_digest', 'approval_history']) assert.equal(t[n].risk, 'read'); assert.equal(t.voice_corrections.risk, 'internal');
});

test('arayuz: diller arasi arama, gezinme komutu yalniz sayfa acar, pano yardimcisi gondermez, kart sirasi korunur', () => {
  const vn = src('apps/hud/assets/hud-vnext.js'); const P = require('../apps/hud/assets/hud-prefs.js');
  assert.match(vn, /function fold\(s\) \{ return String\(s == null \? '' : s\)\.toLowerCase\(\)/, 'Turkce I/i tuzagi icin dil bagimsiz katlama'); assert.match(vn, /return fold\(\(row \|\| \[label\]\)\.join\('\\n'\)\); \}/); assert.match(vn, /anyLang\(c\.label\)\.indexOf\(qs\) >= 0/);
  const nav = vn.slice(vn.indexOf('function navTarget'), vn.indexOf('function localCommand')); assert.match(nav, /if \(ex\.length === 1\) return ex\[0\]\.a; return hits\.length === 1 \? hits\[0\]\.a : null;/, 'belirsizse komut sayilmaz');
  assert.doesNotMatch(nav, /getJSON|fetch\(|setPref|send\(/); assert.match(vn, /var nav = navTarget\(text\); if \(nav\) \{ nav\.click\(\); return true; \}/);
  const clip = vn.slice(vn.indexOf('function clipboardTo'), vn.indexOf('function homePills')); assert.match(clip, /new File\(\[text\], 'clipboard\.txt', \{ type: 'text\/plain' \}\)/, 'pano metni ek olarak yuklenir (dis icerik)');
  assert.doesNotMatch(clip, /\$\('send'\)|\.submit\(|window\.__m\(|input\.value = [^;]*text/, 'mesaji gondermez; pano metni giris kutusuna yazilmaz');
  assert.match(vn, /el\.style\.order = v2\.on && at >= 0 \? String\(at\) : '';/);
  const m = {}; const st = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
  assert.deepEqual(P.set('cards', ['sys', 'briefing', 'sys', 'yok', 'team'], st).cards, ['sys', 'briefing', 'team'], 'sira korunur; yinelenen ve bilinmeyen atilir');
  assert.match(vn, /new MutationObserver\(function \(\) \{ feed\.at = Date\.now\(\); draw\(\); \}\)\.observe\(tr, \{ childList: true \}\)/, 'bant sayaci icerik degisince guncellenir');
  const ap = src('apps/hud/approvals.html'); assert.match(ap, /fetch\('\/api\/review\/approval-history\?q='\+encodeURIComponent\(/); const rv = src('apps/hud/review.html'); assert.match(rv, /fetch\('\/api\/quiet-hours',\{method:'POST'/); assert.match(rv, /get\('\/api\/review\/evening'\)/);
});

test('X1 Golge Baglam (recordFootprint & recallFootprints) ve X8 Gorsel Kanit & Atomik Geri Sarma (receipt.rewind)', () => {
  const Ops = require('../services/ops');
  const ops = new Ops({ eventBus: { emit() {} } });
  const skip = ops.recordFootprint({ app: 'chrome', title: 'Garanti Bankasi Login - Password' });
  assert.equal(skip.ok, false);
  assert.equal(skip.skipped, 'sensitive_window');

  const fp1 = ops.recordFootprint({ app: 'Code', title: 'odeme-vadesi.md - mergen-os - Visual Studio Code', ts: '2026-10-20 14:10:00' });
  const fp2 = ops.recordFootprint({ app: 'chrome', title: 'PR #42 inceleme - GitHub', ts: '2026-10-20 14:14:00' });
  assert.equal(fp1.ok, true);
  assert.equal(fp1.footprint.file, 'odeme-vadesi.md');
  assert.equal(fp2.ok, true);

  const hits = ops.recallFootprints('invoice', { day: '2026-10-20' });
  assert.ok(hits.some(h => h.file === 'odeme-vadesi.md'), 'kavramsal esanlamli (invoice -> odeme) ile yerel iz bulunur');
  const hit = hits.find(h => h.file === 'odeme-vadesi.md');
  assert.ok(hit.coWindows.some(w => w.title.includes('PR #42')), '10 dk icindeki eslik eden pencere (coWindows) baglanir');

  const Rc = require('../services/operator/receipt');
  let storeObj = {};
  Rc.useIo({
    get: k => storeObj[k] || null,
    put: (k, v) => { storeObj[k] = v; },
    proofs: () => [],
    decisions: () => [],
    pending: () => [],
    llm: () => [],
    crew: () => [],
    history: () => [],
  });
  try {
    const now = new Date('2026-10-20T15:00:00Z');
    Rc.journal('note_add', 'Not 1', { id: 101 }, { now, diff: { before: null, after: 'Birinci not' } });
    Rc.journal('todo_add', 'Gorev 2', { id: 202 }, { now, diff: { before: null, after: 'Ikinci gorev' } });
    const list = Rc.undoable({ now });
    assert.equal(list.length, 2);
    assert.equal(list[1].diff.after, 'Birinci not');
    const rew = Rc.rewind(1, { now, actions: { note_delete: a => ({ deleted: a.id }) } });
    assert.equal(rew.undone, true);
    assert.equal(rew.id, 1);
    assert.deepEqual(rew.result, { deleted: 101 });
    assert.equal(Rc.undoable({ now }).length, 1, 'yalniz secilen #1 geri sarildi, #2 hala duruyor');
  } finally {
    Rc.useIo(null);
  }
});
