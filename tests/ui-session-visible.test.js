// Gorunur kontrol (tam yetki 8. adim): K1 oturumu baslayinca/bitince 'ui:session' olayi, bitiste makbuz (gizli deger maskeli),
// sure dolumu ve kill switch bitirir, yardimci uclari (durum + yalniz bitirme), Esc x3 ve kehribar gosterge. Sahte yardimci surec; ekrana dokunulmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const U = require('../services/operator/ui-act');
const S = require('../services/operator/screen');
const guard = require('../services/core/guard');
const safety = require('../services/core/safety');
const RC = require('../services/hud/routes-companion');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const WIN = { hwnd: 1, title: 'Claude', process: 'claude.exe', active: true, rect: [0, 0, 1000, 800] };
const NODES = [{ n: 1, role: 'Button', name: 'New', actionable: true }, { n: 2, role: 'Edit', name: 'Mesaj yaz', actionable: true }];
function fakeExec() { return (file, args, opts, cb) => { const req = JSON.parse(args[args.length - 1]);
  cb(null, JSON.stringify(req.action === 'windows' ? { ok: true, windows: [WIN] } : req.action === 'tree' ? { ok: true, ...WIN, nodes: NODES } : { ok: true, method: 'invoke' })); }; }
const deps = () => ({ exec: fakeExec(), py: process.execPath, script: __filename });
const bus = new EventEmitter(); safety.attach(bus); const events = []; bus.on('ui:session', d => events.push(d));
RC.useLangStore({ get: () => ({ lang: 'tr' }), put: () => {} });

test('oturum: baslangic ve bitis olayi; makbuz tiklananlari ve maskeli yazilanlari sayar', async () => {
  U._reset(); events.length = 0; const d = deps();
  await U.startSession({ app: 'claude', minutes: 10 }, { approved: true }, d); await S.read({ window: 'claude' }, {}, d);
  assert.equal(events[0].active, true); assert.equal(events[0].app, 'claude'); assert.equal(events[0].minutes, 10);
  const st = U.status(); assert.ok(st.secondsLeft > 590 && st.secondsLeft <= 600); assert.ok(st.until);
  await U.act('ui_click', { target: 'New' }, {}, d);
  const secret = 'sk-' + 'a'.repeat(40);
  await U.act('ui_type', { target: 'Mesaj yaz', text: 'anahtar ' + secret + ' ' + 'x'.repeat(80) }, {}, d);
  const e = U.endSession('esc'); assert.equal(e.ended, true); assert.equal(e.actions, 2);
  const r = e.receipt; assert.equal(r.reason, 'esc'); assert.deepEqual(r.clicks, ['New']); assert.equal(r.typed.length, 1);
  assert.ok(!r.typed[0].text.includes(secret), 'gizli deger makbuza girmez'); assert.ok(r.typed[0].text.length <= 41, 'kisaltilir');
  assert.deepEqual(events[1], { active: false, app: 'claude', reason: 'esc', actions: 2 });
  assert.equal(U.receipt(), r); assert.equal(U.endSession('esc').ended, false, 'ikinci kez bitirme bos');
  assert.equal(U.endSession('uydurma').ended, false);
});

test('sure dolumu ve kill switch oturumu makbuzla bitirir', async () => {
  U._reset(); const d = deps(); const t0 = Date.now();
  await U.startSession({ app: 'claude', minutes: 1 }, { approved: true }, { ...d, now: t0 });
  assert.equal(U.active(t0 + 61000), null); assert.equal(U.receipt().reason, 'expired');
  await U.startSession({ app: 'claude' }, { approved: true }, d); const before = guard.killed();
  try { guard.setKill(true, 'test'); assert.equal(U.status().app, null); assert.equal(U.receipt().reason, 'kill'); } finally { guard.setKill(before, 'test'); }
  await U.startSession({ app: 'claude' }, { approved: true }, d); await U.startSession({ app: 'claude' }, { approved: true }, d);
  assert.equal(U.receipt().reason, 'user', 'yeni oturum eskisini makbuzla kapatir'); U._reset();
});

test('yardimci uclari: durum ve makbuz satirlari HUD dilinde; uc yalniz bitirir', async () => {
  U._reset(); const d = deps();
  assert.equal(RC.uiSession().json.active, false);
  await U.startSession({ app: 'claude', minutes: 5 }, { approved: true }, d); await S.read({ window: 'claude' }, {}, d); await U.act('ui_click', { target: 'New' }, {}, d);
  const on = RC.uiSession().json; assert.equal(on.active, true); assert.equal(on.app, 'claude'); assert.match(on.banner, /claude: serbest çalışma oturumu · 5 dk · .*Esc'e 3 kez/);
  const end = RC.uiSessionEnd({ reason: 'esc', minutes: 30, app: 'x' }).json; assert.equal(end.ended, true);
  assert.deepEqual(end.lines, ['claude oturumu bitti (Esc ×3): 1 eylem.', 'Tıkladım: New']);
  assert.equal(RC.uiSession().json.active, false, 'uc oturum baslatamaz/uzatamaz'); assert.equal(RC.uiSession().json.lines[0], end.lines[0]);
  assert.equal(RC.uiSessionEnd({ reason: 'kill' }).json.ended, false);
  for (const k of ['sess_on', 'sess_end', 'sess_clicked', 'sess_typed', 'why_user', 'why_esc', 'why_expired', 'why_kill']) assert.equal(RC.I18N.s[k].length, RC.I18N.langs.length, k);
  const rc = src('services/hud/routes-companion.js'); assert.match(rc, /'\/api\/companion\/ui-session'[^\n]*\{ local: true \}/); assert.match(rc, /'\/api\/companion\/ui-session\/end'[^\n]*\{ local: true \}/);
});

test('baglanti: olay HUD akisinda; yardimcida kehribar gosterge, Esc x3 yalniz okunur (tus yakalanmaz)', () => {
  assert.match(src('services/hud-server.js'), /STREAM_EVENTS = \[[^\]]*'ui:session'[^\]]*\]/);
  const py = src('sidecars/companion.py');
  // Nixy adim 4 (bilincli degisiklik): gosterge orb'dan adaya tasindi - kehribar kenar + kalan sure; tam ekranda da gorunur
  assert.match(py, /icv\.itemconfigure\(i_bg, (?:state="normal", )?outline=RD if kind == "ap" else HUD\["gr"\] if kind == "voice" else AMB\)/);   // voice: sesli sohbetin dinleme penceresi (2026-10-16) assert.match(py, /i_tm = icv\.create_text\([^\n]*fill=AMB/);
  assert.match(py, /def island_kind\(\):\s+if st\.get\("pending"\): return "ap"\s+if sess\.get\("app"\): return "k1"\s+if time\.time\(\) < st\.get\("voice_until", 0\): return "voice"/, 'onay > K1 oturumu > dinleme penceresi'); assert.match(py, /GetAsyncKeyState\(0x1B\)/);
  assert.match(py, /if len\(sess\["esc"\]\) >= 3: end_session_esc\(\)/); assert.match(py, /now - t < 1\.5/);
  assert.doesNotMatch(py, /RegisterHotKey\([^\n]*0x1B/, 'Esc kisayol olarak kaydedilmez (uygulamalardan calinmaz)');
  assert.match(py, /ev == "ui:session" or \(ev == "guard:changed" and sess\["app"\]\)/);
  assert.equal((py.match(/\/api\/companion\/ui-session[^"]*/g) || []).sort().join(','), '/api/companion/ui-session,/api/companion/ui-session/end');
});
