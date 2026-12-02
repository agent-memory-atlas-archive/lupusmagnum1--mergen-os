// Medya kumandasi (media/1) ve yetenek denetimi (capabilities.audit). Gercek surec, ses ya da medya oturumu yok: betik cagrisi sahtedir.
require('./helpers/env');   // gecici veri klasoru: canli data/mergen.db'ye yazma yok (2026-10-17: bu dosya canli denetim kaydina sahte iptal yaziyordu)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const M = require('../services/operator/media.js');
const C = require('../services/core/capabilities.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('istek: eylemler betik istegine cevrilir; sinir disi deger ve bilinmeyen eylem reddedilir', () => {
  assert.deepEqual(M.request({ action: 'play_pause' }), { action: 'toggle' }); assert.deepEqual(M.request({ action: 'next', app: 'Spotify' }), { action: 'next', app: 'Spotify' });
  assert.deepEqual(M.request({ action: 'seek_forward' }), { action: 'seek', seconds: 10 }); assert.deepEqual(M.request({ action: 'seek_back', seconds: 30 }), { action: 'seek', seconds: -30 }); assert.deepEqual(M.request({ action: 'seek_to', seconds: 95 }), { action: 'seek_to', seconds: 95 });
  assert.deepEqual(M.request({ action: 'volume_set', level: 35.4 }), { action: 'volume_set', level: 35 }); assert.deepEqual(M.request({ action: 'app_volume', app: 'chrome', level: 20 }), { action: 'app_volume', app: 'chrome', level: 20 });
  assert.deepEqual(M.request({ action: 'app_unmute', app: 'spotify' }), { action: 'app_mute', app: 'spotify', mute: false }); assert.deepEqual(M.request({ action: 'volume_up', steps: 99 }), { action: 'volume_up', times: 25 });
  for (const [a, code] of [[{ action: 'format_disk' }, 'MEDIA_ACTION'], [{ action: 'seek_to' }, 'MEDIA_SECONDS'], [{ action: 'volume_set', level: 140 }, 'MEDIA_LEVEL'], [{ action: 'app_volume', level: 10 }, 'MEDIA_APP'], [{ action: 'pause', app: 'a; rm -rf' }, 'MEDIA_APP'], [{ action: 'pause', app: '$(x)' }, 'MEDIA_APP']])
    assert.throws(() => M.request(a), e => e.code === code, JSON.stringify(a));
});

test('metinler: ne caliyor ozeti; basarisizlik nedeni acik; medya tusuyla yapilan is "dogrulanamaz" diye isaretlenir', () => {
  const now = M.describeNow({ sessions: [{ app: 'Spotify.exe', playing: true, status: 'playing', title: 'Gesi Bağları', artist: 'Barış Manço', album: '', positionSec: 75, durationSec: 240, canSeek: true }, { app: 'chrome', playing: false, status: 'paused', title: 'Belgesel', artist: '', album: '', positionSec: null, durationSec: null, canSeek: false }] });
  assert.equal(now, 'CALIYOR · Spotify: Gesi Bağları — Barış Manço · 1:15 / 4:00\nDURAKLATILDI · chrome: Belgesel · sarma desteklenmiyor'); assert.match(M.describeNow({ sessions: [] }), /medya oturumu acik degil/);
  assert.match(M.describeAction('seek_forward', { ok: false, code: 'SEEK_UNSUPPORTED' }), /^YAPILAMADI: .*desteklemiyor/); assert.match(M.describeAction('next', { ok: true, via: 'key' }), /dogrulanamaz/);
  assert.equal(M.describeAction('seek_to', { ok: true, via: 'session', app: 'chrome', positionSec: 95 }), 'Tamam: seek_to -> 1:35 (chrome)'); assert.match(M.describeAction('app_volume', { ok: false, code: 'APP_NOT_PLAYING_AUDIO', apps: ['chrome.exe'] }), /chrome\.exe/);
});

test('otomatik duraklatma: yalniz kendi duraklattigini birakir; iki neden ayni uygulamayi tutuyorsa erken baslatmaz; ayar kapaliysa dokunmaz', async () => {
  const calls = []; let playing = ['Spotify.exe']; let cfg = { pauseOnVoice: true, pauseOnMeeting: true };
  const h = new M.Holder({ settingsImpl: () => cfg, runImpl: async req => { calls.push(req); if (req.action === 'hold') { const held = playing; playing = []; return { ok: true, held }; } return { ok: true, released: req.apps }; } });
  assert.deepEqual(await h.hold('voice'), ['Spotify.exe']); assert.deepEqual(await h.hold('voice'), [], 'ikinci kez duraklatmaz');
  h.held.meeting = ['Spotify.exe']; assert.deepEqual(await h.release('voice'), [], 'toplanti hala tutuyor'); assert.deepEqual(await h.release('meeting'), ['Spotify.exe']); assert.deepEqual(await h.release('meeting'), []);
  assert.deepEqual(calls.map(c => c.action), ['hold', 'release']);
  playing = []; await h.hold('voice'); assert.deepEqual(await h.release('voice'), [], 'calan bir sey yoktuysa sonradan hicbir sey baslatilmaz');
  cfg = { pauseOnVoice: false, pauseOnMeeting: true }; const n = calls.length; assert.deepEqual(await h.hold('voice'), []); assert.equal(calls.length, n, 'ayar kapali: betik cagrilmaz');
  // Uyandirma akisi: dinleme -> duraklat, bos -> birak
  cfg = { pauseOnVoice: true, pauseOnMeeting: true }; playing = ['chrome']; h.onWake({ state: 'listening' }); await new Promise(r => setImmediate(r)); assert.deepEqual(h.held.voice, ['chrome']); h.onWake({ state: 'thinking' }); h.onWake({ state: 'idle' }); await new Promise(r => setImmediate(r)); assert.equal(h.held.voice, undefined);
});

test('araclar ve baglanti: kayitli, dogru risk sinifi, ana Mergen kendisi cagirir; betik PowerShell kullanmaz ve yalniz medya tusu gonderir', () => {
  const { byName } = require('../services/core/tools.js'); const Crew = require('../services/crew.js'); const guard = require('../services/core/guard.js');
  assert.equal(byName.media_control.risk, 'internal'); assert.equal(byName.media_now_playing.risk, 'read'); assert.equal(byName.media_settings.risk, 'internal');
  for (const n of ['media_control', 'media_now_playing']) { assert.ok(Crew.ORCHESTRATOR_TOOLS.includes(n), n + ' ana Mergen\'de (uzmana gerek yok)'); assert.ok(Crew.SPECIALISTS.operator.tools.includes(n)); }
  assert.equal(guard.wrapUntrusted('media_now_playing', 'x').tainted, true, 'parca basligi dis iceriktir');
  const py = read('sidecars/media_ctl.py').split('\n').filter(l => !l.trim().startsWith('#')).join('\n'); for (const bad of ['powershell', 'subprocess', 'os.system', 'urllib', 'requests', 'socket', 'open(']) assert.ok(!py.toLowerCase().includes(bad), bad);
  const vks = [...py.matchAll(/0x([0-9A-F]{2})\b/g)].map(m => m[1]); assert.deepEqual([...new Set(vks)].sort(), ['AD', 'AE', 'AF', 'B0', 'B1', 'B2', 'B3'], 'yalniz ses ve medya tuslari');
  const js = read('services/operator/media.js'); assert.doesNotMatch(js, /['"]powershell(\.exe)?['"]|shell:\s*true|exec\(\s*`/i); assert.match(js, /exec\(py, \['-u', script, JSON\.stringify\(req\)\]/); assert.match(js, /script = SCRIPT \} = \{\}\) \{/, 'varsayilan betik medya betigi');
  assert.match(read('sidecars/companion.py'), /def media_hold\(on\):/); assert.match(read('services/hud/routes-ops.js'), /'\/api\/media\/hold'[^\n]*\{ local: true \}/);
});

test('yetenek denetimi: gercek kayit temiz; bosta, hayalet, kalabalik, bilinmeyen agir is ve kullanilmayan arac yakalanir', () => {
  const { tools } = require('../services/core/tools.js'); const Crew = require('../services/crew.js'); const J = require('../services/core/jobs.js');
  const real = C.audit({ tools, specialists: Crew.SPECIALISTS, orchestrator: Crew.ORCHESTRATOR_TOOLS, heavy: Object.keys(J.HEAVY) });
  assert.equal(real.ok, true, JSON.stringify(real.problems)); assert.deepEqual(real.problems.filter(p => p.level === 'bad'), []); assert.equal(real.stats.orchestrator <= C.LIMITS.orchestrator, true);
  const T = [{ name: 'a', risk: 'read' }, { name: 'b', risk: 'write' }, { name: 'c', risk: 'read' }, { name: 'gizli', risk: 'read', internalOnly: true }];
  const a = C.audit({ tools: T, specialists: { x: { name: 'X', tools: ['b', 'yok'] } }, orchestrator: ['a', 'a'], heavy: ['b', 'eski'], used: new Set(['a']), limits: { orchestrator: 1, specialist: 1 } });
  assert.equal(a.ok, false); assert.deepEqual(a.problems.map(p => p.code).sort(), ['GHOST_TOOL', 'HEAVY_UNKNOWN', 'ORCHESTRATOR_DUPLICATE', 'ORCHESTRATOR_TOO_LONG', 'ORPHAN_TOOL', 'SPECIALIST_CROWDED', 'GROUP_STALE'].sort());
  assert.equal(a.problems.find(p => p.code === 'ORPHAN_TOOL').detail, 'c'); assert.equal(a.problems.find(p => p.code === 'GHOST_TOOL').detail, 'yok'); assert.deepEqual(a.stats.unused, ['b', 'c']);
});

test('talimat: kesin dokum (kim hangi arac) ve arac olmayan ozellikler; her ozelligin kodda karsiligi var', () => {
  const { tools } = require('../services/core/tools.js'); const Crew = require('../services/crew.js');
  const idx = C.build({ tools, specialists: Crew.SPECIALISTS, orchestrator: Crew.ORCHESTRATOR_TOOLS, dynamicNames: [] }); const p = C.promptBlock(idx);
  // Kullanici karari 2026-11-05: talimatta uzman basina yalniz rol + ad + gorev; arac listesi rosterText'te (capabilities araci) ve uzmanin isteminde
  assert.match(p, /UZMANLAR \(delegate_to role=<rol>/); assert.ok(!/UZMAN ARACLARI|image_\{generate/.test(p), 'arac dokumu talimatta yok'); assert.match(p, /studio=Nova \(Video Studio\)/); assert.match(p, /mail=Iris \(Mail & Calendar\) \[hesap yok\]/);
  const R = C.rosterText(idx); assert.ok(!/- sen \(/.test(R)); assert.match(R, /- studio \(Nova\): [^\n]*image_\{generate,/); assert.match(R, /- mail \(Iris\): [^\n]*hesap bagli degil/);
  const listed = new Set(idx.roster.flatMap(r => r.tools)); for (const t of tools) if (!t.internalOnly && !/^(gw_|cx_)/.test(t.name)) assert.ok(listed.has(t.name), t.name + ' dokumde yok');
  assert.match(p, /ARAC OLMAYAN OZELLIKLER:\n- sohbet komutlari/); assert.match(p, /müzik\/video kumandası[^\n]* -> sen/);
  const code = ['services/core/jobs.js', 'services/core/agent.js', 'services/longform.js', 'services/hud/routes-ops.js', 'services/operator/media.js', 'services/hud-server.js', 'services/hud/router.js'].map(f => { try { return read(f); } catch (e) { return ''; } }).join('\n') + fs.readdirSync(path.join(__dirname, '..', 'services', 'hud')).map(f => read('services/hud/' + f)).join('\n');
  for (const f of C.FEATURES) for (const n of f.needs) assert.ok(code.includes(n.replace(/^\/(btw|dur|sonra)$/, '$1')), f.id + ': kodda karsiligi yok -> ' + n);
  assert.match(read('services/core/agent.js'), /C\.audit\(\{ tools, specialists: Crew\.SPECIALISTS, orchestrator: Crew\.ORCHESTRATOR_TOOLS, heavy: Object\.keys\(jobs\.HEAVY\) \}\)/, 'acilista denetim');
  assert.match(read('services/operator/health-scan.js'), /C\.audit\(\{ tools: T\.tools/, 'haftalik saglik turunda denetim');
});

test('hizli yol: yalniz kesin medya komutu eslesir; belirsiz cumle modele kalir; sesli komutta yalniz ilk satir', () => {
  const yes = [['Sonraki şarkı', { action: 'next' }], ['Hey Mergen, müziği duraklat', { action: 'pause' }], ['müziği devam ettir', { action: 'play' }], ['Hangi şarkı çalıyor?', { now: true }], ['sesi kıs', { action: 'volume_down' }], ['Sesi yüzde 30 yap', { action: 'volume_set', level: 30 }],
    ['30 saniye ileri sar', { action: 'seek_forward', seconds: 30 }], ['geri sar', { action: 'seek_back', seconds: 10 }], ['sessize al', { action: 'mute' }], ['başa sar', { action: 'seek_to', seconds: 0 }], ['videoyu durdur\n\n(Sesli komut: kisa yanit)', { action: 'pause' }]];
  for (const [t, want] of yes) assert.deepEqual(M.intent(t), want, t);
  for (const t of ['devam et', 'durdur', 'dur', 'önerdiğin şekilde devam et', 'sesi yüzde 300 yap', 'müziği durdur ve bana hava durumunu söyle', 'ileri sarma özelliğini anlat', 'videoyu render et', 'bu şarkı kimin', '', 'x'.repeat(80)]) assert.equal(M.intent(t), null, t);
});

test('hizli yol calisir: betik istegi dogru; "sunu cal" yalniz URL acar, sorgu kabuga girmez', async () => {
  const calls = []; const runImpl = async r => { calls.push(r); return r.action === 'now' ? { sessions: [] } : { ok: true, via: 'session', app: 'Spotify.exe', title: 'X' }; };
  assert.equal(await M.quick({ action: 'next' }, { runImpl }), 'Tamam: next (Spotify: X)'); assert.match(await M.quick({ now: true }, { runImpl }), /medya oturumu acik degil/); assert.deepEqual(calls, [{ action: 'next' }, { action: 'now' }]);
  assert.deepEqual(M.playUrl('Barış Manço & Kurtalan', 'spotify'), { service: 'spotify', url: 'spotify:search:Bar%C4%B1%C5%9F%20Man%C3%A7o%20%26%20Kurtalan', query: 'Barış Manço & Kurtalan' });
  assert.equal(M.playUrl('a" & calc', 'bilinmeyen').url, 'https://music.youtube.com/search?q=a%22%20%26%20calc', 'bilinmeyen servis varsayilana duser; ozel karakterler kodlanir'); assert.throws(() => M.playUrl('  ', 'spotify'), e => e.code === 'MEDIA_QUERY');
  const js = read('services/operator/media.js'); assert.match(js, /exec\('rundll32\.exe', \['url\.dll,FileProtocolHandler', direct \|\| p\.url\]/); assert.doesNotMatch(js, /cmd\.exe/);
  const ag = read('services/core/agent.js'); assert.match(ag, /if \(mi && !safety\.blocked\('medya komutu'\) && !guard\.killed\(\)\)/, 'hizli yol test modunda ve kill switch acikken calismaz');
});

test('"sunu cal": ilk sonuc dogrudan acilir ve calma medya oturumundan dogrulanir; sayfadan yalniz bicimi dogrulanan kimlik alinir', async () => {
  const html = 'x"videoRenderer":{"videoId":"abc_DEF-123","title":"<script>kotu</script>"}y"videoRenderer":{"videoId":"zzzzzzzzzzz"'; const urls = [];
  const fetchImpl = async u => { urls.push(String(u)); return { ok: true, text: async () => html, json: async () => ({ list: [{ id: 'x8abcd1' }] }) }; };
  assert.equal(await M.resolveDirect(M.playUrl('Tarkan Kuzu Kuzu', 'youtube'), { fetchImpl }), 'https://www.youtube.com/watch?v=abc_DEF-123'); assert.match(urls[0], /^https:\/\/www\.youtube\.com\/results\?sp=[^&]+&search_query=Tarkan%20Kuzu%20Kuzu$/);
  assert.equal(await M.resolveDirect(M.playUrl('x', 'youtube_music'), { fetchImpl }), 'https://music.youtube.com/watch?v=abc_DEF-123'); assert.equal(await M.resolveDirect(M.playUrl('x', 'dailymotion'), { fetchImpl }), 'https://www.dailymotion.com/video/x8abcd1');
  assert.equal(await M.resolveDirect(M.playUrl('x', 'spotify'), { fetchImpl }), null, 'Spotify ve Deezer icin ag cagrisi yok'); assert.equal(urls.length, 3);
  for (const bad of [async () => ({ ok: false }), async () => { throw new Error('ag yok'); }, async () => ({ ok: true, text: async () => '"videoId":"kisa"', json: async () => ({ list: [{ id: '../../x' }] }) })]) { assert.equal(await M.resolveDirect(M.playUrl('x', 'youtube'), { fetchImpl: bad }), null); assert.equal(await M.resolveDirect(M.playUrl('x', 'dailymotion'), { fetchImpl: bad }), null); }
  // Akis: once calan okunur, adres acilir, yeni baslik gorulunce CALIYOR; gorulmezse acikca DOGRULANAMADI
  const mk = titles => { const opened = [], runs = []; let n = 0; return { opened, runs, deps: { exec: (b, a) => opened.push([b, a[1]]), fetchImpl, sleep: async () => {}, tries: 3, runImpl: async (r, o) => { runs.push([r.action, o && o.script ? 'focus' : 'media']); if (r.action === 'now') return { sessions: (titles[Math.min(n++, titles.length - 1)] || []).map(t => ({ playing: true, title: t })) }; return { ok: true, via: 'keyboard' }; } } }; };
  const a = mk([['Eski'], ['Eski'], ['Eski'], ['Eski', 'Kuzu Kuzu']]); const ra = await M.playQuery('Kuzu Kuzu', 'youtube', a.deps); assert.match(ra, /ilk sonuc acildi ve oynat kisayolu gonderildi\. CALIYOR: Kuzu Kuzu$/); assert.deepEqual(a.opened, [['rundll32.exe', 'https://www.youtube.com/watch?v=abc_DEF-123']]); assert.deepEqual(a.runs.filter(r => r[1] === 'focus'), [['start', 'focus']], 'iki bakista baslamadiysa oynat kisayolu bir kez'); const a2 = mk([[], ['Hemen']]); await M.playQuery('Hemen', 'youtube', a2.deps); assert.ok(a2.runs.every(r => r[1] === 'media'), 'kendiliginden basladiysa pencere one alinmaz (kisayol duraklatirdi)');
  const b = mk([['Eski']]); const rb = await M.playQuery('Kuzu Kuzu', 'youtube', b.deps); assert.match(rb, /DOGRULANAMADI/); assert.match(rb, /delegate_to role=operator/, 'ekrana bakip tiklama mevcut uzmana ve onun onay kurallarina birakilir');
  const c = mk([[], ['Sarki']]); const rc = await M.playQuery('Sarki', 'spotify', c.deps); assert.equal(c.opened[0][1], 'spotify:search:Sarki'); assert.deepEqual(c.runs[1], ['confirm', 'focus'], 'Spotify: arama acilir, sonra Enter'); assert.match(rc, /Enter ile ilk sonuc denendi\. CALIYOR: Sarki$/);
  const d = mk([[]]); await M.playQuery('Sarki', 'deezer', d.deps); assert.ok(d.runs.every(r => r[1] === 'media'), 'Deezer: tus gonderilmez'); assert.equal(d.opened[0][1], 'https://www.deezer.com/search/Sarki');
});

test('sarma yedegi: yalniz acik ileri/geri sarmada ve oturum sarmayi desteklemiyorsa; klavye betigi sabit tuslar disinda bir sey gondermez', async () => {
  const runs = []; const runImpl = async (r, o) => { runs.push([r, o && o.script]); return r.action === 'now' ? { sessions: [{ app: 'Chrome', playing: true, title: 'Bir Video - Kanal' }] } : { ok: true, via: 'keyboard', presses: 6, approxSec: 30 }; };
  const un = { ok: false, code: 'SEEK_UNSUPPORTED', app: 'Chrome' };
  const out = await M.seekFallback({ action: 'seek_forward', seconds: 30 }, un, { runImpl }); assert.deepEqual(runs[1], [{ action: 'seek', title: 'Bir Video - Kanal', app: 'Chrome', seconds: 30 }, M.FOCUS_SCRIPT]); assert.match(M.describeAction('seek_forward', out), /klavye kisayoluyla yaklasik 30 sn \(oynatici penceresi one alindi/);
  assert.equal((await M.seekFallback({ action: 'seek_back', seconds: 9999 }, un, { runImpl: async (r) => r.action === 'now' ? { sessions: [] } : r })).seconds, -300, 'ust sinir');
  const n = runs.length; assert.equal(await M.seekFallback({ action: 'seek_to', seconds: 0 }, un, { runImpl }), un, 'kesin konuma klavyeyle gidilmez'); assert.equal(await M.seekFallback({ action: 'pause' }, un, { runImpl }), un); const okOut = { ok: true }; assert.equal(await M.seekFallback({ action: 'seek_forward' }, okOut, { runImpl }), okOut); assert.equal(runs.length, n, 'gereksiz yere pencere one alinmaz');
  assert.equal(await M.seekFallback({ action: 'seek_forward' }, un, { runImpl: async () => { throw new Error('x'); } }), un, 'yedek calismazsa ilk yanit doner');
  assert.match(M.describeAction('seek_forward', { ok: false, code: 'WINDOW_NOT_FOUND' }), /^YAPILAMADI: .*penceresi de bulunamadi/);
  const py = read('sidecars/focus_keys.py'); const code = py.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
  assert.deepEqual([...new Set([...code.matchAll(/\b0x([0-9A-F]{2})\b/g)].map(m => m[1]))].sort(), ['0D', '10', '12', '20', '25', '27', '4B'], 'yalniz sol, sag, Enter, Shift, Alt, bosluk, K');
  for (const bad of ['powershell', 'subprocess', 'os.system', 'urllib', 'requests', 'socket', 'open(', 'mouse_event', 'SetCursorPos', 'SendInput', 'eval(', 'exec(']) assert.ok(!code.includes(bad), bad);
  assert.match(code, /if act not in \("seek", "confirm", "start"\) or \(act == "start" and req\.get\("service"\) not in START\)/); assert.match(code, /find\(START\[req\["service"\]\]\[0\], ""\) if act == "start"/, 'oynat kisayolu yalniz servisin sabit adini tasiyan pencereye'); assert.match(code, /req\.get\("app"\) if act == "seek" else "spotify"/, 'Enter yalniz Spotify penceresine'); assert.doesNotMatch(code, /req\.get\("(key|vk|text|keys)"\)/, 'disaridan tus alinmaz');
});

test('ses cikisi: liste ve degistirme; aygit adi dogrulanir ve yalniz listedeki adlardan secilir', () => {
  assert.deepEqual(M.request({ action: 'output_list' }), { action: 'output_list' }); assert.deepEqual(M.request({ action: 'output_set', device: ' Kulaklık (WH-1000XM4) ' }), { action: 'output_set', device: 'Kulaklık (WH-1000XM4)' });
  for (const bad of [undefined, '', 'x', 'a;b', 'ad"x', 'x'.repeat(5) + '`calc`', '../x']) assert.throws(() => M.request({ action: 'output_set', device: bad }), e => e.code === 'MEDIA_DEVICE', String(bad));
  assert.equal(M.describeAction('output_list', { ok: true, devices: [{ name: 'Hoparlör', default: true }, { name: 'Kulaklık', default: false }] }), 'Ses cikislari: Hoparlör (su anki); Kulaklık');
  assert.equal(M.describeAction('output_set', { ok: true, device: 'Kulaklık' }), 'Tamam: ses cikisi -> Kulaklık'); assert.equal(M.describeAction('output_set', { ok: true, device: 'Kulaklık', already: true }), 'Ses cikisi zaten: Kulaklık');
  assert.match(M.describeAction('output_set', { ok: false, code: 'OUTPUT_NOT_FOUND', devices: [{ name: 'Hoparlör' }] }), /etkin bir ses cikisi yok\. Etkin cikislar: Hoparlör$/); assert.match(M.describeAction('output_set', { ok: false, code: 'OUTPUT_AMBIGUOUS', devices: [{ name: 'A1' }, { name: 'A2' }] }), /daha acik bir ad gerekli: A1; A2$/);
  const py = read('sidecars/media_ctl.py'); assert.ok(py.includes('DEVICE_STATE.ACTIVE.value')); assert.ok(py.includes('if len(hit) > 1: return {"ok": False, "code": "OUTPUT_AMBIGUOUS"'), 'belirsiz adla aygit degismez'); assert.ok(py.includes('elif act in ("output_list", "output_set"): out = outputs(req)'));
});

test('ilk tur yonlendirme kurali: her alanin kurali var, yetenek listesinde ilk sahip isaretli; kuralsiz/bilinmeyen/sahipsiz kural denetimde', () => {
  const C = require('../services/core/capabilities'); const Crew = require('../services/crew'); const T = require('../services/core/tools');
  for (const g of C.GROUPS) assert.ok(C.ROUTE[g.id], 'kurali olmayan alan: ' + g.id);
  const real = C.audit({ tools: T.tools, specialists: Crew.SPECIALISTS, orchestrator: Crew.ORCHESTRATOR_TOOLS, heavy: [], route: C.ROUTE });
  assert.ok(!real.problems.some(p => /ROUTE|UNROUTED/.test(p.code)), JSON.stringify(real.problems));
  const txt = C.text(C.build({ tools: T.tools, specialists: Crew.SPECIALISTS, orchestrator: Crew.ORCHESTRATOR_TOOLS }));
  assert.match(txt, /hava durumu -> sen \(ilk\), /); assert.match(txt, /otonom web gezinme -> Hex \(ilk\)/);
  const tools = [{ name: 'a', risk: 'read' }, { name: 'b', risk: 'read' }];
  const bad = C.audit({ tools, specialists: { x: { name: 'X', tools: ['b'] } }, orchestrator: ['a'], route: { web: 'yok', screen: 'x' } });
  const codes = bad.problems.map(p => p.code);
  assert.ok(codes.includes('ROUTE_ROLE_UNKNOWN')); assert.ok(codes.includes('GROUP_UNROUTED')); assert.ok(codes.includes('ROUTE_NOT_OWNER'));
});
