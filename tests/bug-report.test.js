// Onayli, kisisel veri icermeyen hata raporu (bug-report/1): temizleme, rapor bicimi, yerel dosya, gonderim yok, yerel rotalar.
// Gecici klasor; ag, LLM veya gercek gonderim YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const B = require('../services/operator/bug-report');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('temizleme: gizli deger, yol, e-posta, adres, uzun sayi ve kullanici adi rapora girmez', () => {
  const raw = '#85 C:\\Users\\ayse\\Desktop\\gizli.txt /home/ayse/x \\\\server\\share mail ayse@example.com https://x.example/z?k=1 5551234567 +90 555 123 45 67 Ayse yazdi sk-' + 'a'.repeat(40);
  const c = B.clean(raw, { names: ['Ayse', 'ayse'], max: 400 });
  for (const bad of ['Users', 'gizli.txt', '/home/', 'server', 'example.com', 'https://', '5551234567', '555 123', 'Ayse', 'ayse', 'sk-aaaa']) assert.ok(!c.includes(bad), bad + ' -> ' + c);
  assert.match(c, /^#85 <path>/); assert.match(c, /<email>/); assert.match(c, /<url>/); assert.match(c, /<num>/); assert.match(c, /<name> yazdi/);
  assert.equal(B.clean('x'.repeat(500)).length, B.LIMITS.detail, 'kisaltilir'); assert.equal(B.clean(null), '');
});

test('rapor: surum, ortam, saglayici adi, deneme ozeti ve temizlenmis hatalar; sohbet/dosya/anahtar yok; gonderilmedi', () => {
  const c = { names: ['Ayse'], app: { version: '3.0.0', edition: 'standard' }, runtime: { node: 'v24', platform: 'win32', release: '10', arch: 'x64', memoryGB: 32 }, llm: { defaultProvider: 'openai_compat', hardTaskProvider: 'openai_compat' },
    selfTest: { at: '2026-10-17T03:31:17.053Z', ok: 7, warn: 2, bad: 0, rows: [{ id: 'wake', state: 'warn' }] }, manualFails: ['u_notepad'],
    errors: [{ ts: '2026-10-17 09:06:35', actor: 'scheduler', action: 'run', detail: '#85 LLM yanit vermedi; Ayse icin C:\\Users\\ayse\\a.txt' }] };
  const r = B.build(c, { note: 'Ayse: not defteri yazmadi', now: new Date('2026-10-17T10:00:00Z') });
  assert.equal(r.version, 'bug-report/1'); assert.equal(r.sent, false); assert.match(r.sending, /separate approval/); assert.deepEqual(r.manualFails, ['u_notepad']);
  assert.equal(r.recentErrors[0].detail, '#85 LLM yanit vermedi; <name> icin <path>'); assert.equal(r.userNote, '<name>: not defteri yazmadi');
  assert.deepEqual(Object.values(r.privacy).slice(0, 6), [false, false, false, false, false, false]);
  assert.doesNotMatch(JSON.stringify(r), /Ayse|Users|hostname/i);
  assert.equal(B.build({}, {}).userNote, null);
});

test('dosya: yalniz yerel klasore yazilir, tam yol donmez, eski rapor silinmez; son rapor okunur; kill switch acikken yazmaz', () => {
  const dir = path.join(tmp, 'bug-reports-' + Date.now()); const deps = { dir, selfTest: null, errors: [], now: new Date('2026-10-17T10:00:00Z') };
  assert.equal(B.latest({ dir }), null);
  const a = B.create({ note: 'deneme' }, deps); assert.equal(a.file, 'bug-20261017-100000.json'); assert.equal(a.folder, 'data/reports/bug-reports'); assert.ok(!JSON.stringify(a).includes(dir), 'tam yol donmez');
  const b = B.create({}, { ...deps, now: new Date('2026-10-17T10:05:00Z') }); assert.deepEqual(fs.readdirSync(dir).sort(), [a.file, b.file], 'eski rapor kalir');
  assert.throws(() => B.create({}, deps), /EEXIST/, 'ayni saniyede ustune yazmaz');
  assert.equal(B.latest({ dir }).file, b.file); assert.equal(B.latest({ dir }).report.userNote, null);
  const G = require('../services/core/guard'); const k = G.killed; G.killed = () => true;
  try { assert.throws(() => B.create({}, { ...deps, now: new Date('2026-10-17T11:00:00Z') }), /KILL_SWITCH_ACTIVE/); } finally { G.killed = k; }
});

test('baglanti: yerel rotalar; deneme motoru sayfasinda dugme ve onizleme; modul ag/LLM/gonderim kullanmaz', () => {
  const routes = []; const router = { hud: { file() {} }, add(m, p, h, o = {}) { routes.push({ m, p, local: !!o.local }); return this; } }; require('../services/hud/routes-operator')(router);
  const r = p => routes.find(x => x.p === p); assert.deepEqual([r('/api/bug-report').m, r('/api/bug-report').local], ['POST', true]); assert.deepEqual([r('/api/bug-report/latest').m, r('/api/bug-report/latest').local], ['GET', true]);
  const js = src('services/operator/bug-report.js').replace(/^\s*\/\/.*$/gm, ''); for (const bad of ['fetch(', 'https.request', 'child_process', 'requestApproval', "require('../core/llm')", 'unlink', 'rmSync', 'messages']) assert.ok(!js.includes(bad), bad);
  const page = src('apps/hud/self-test.html'); assert.match(page, /id="bugGo"/); assert.match(page, /fetch\('\/api\/bug-report',\{method:'POST'/); assert.match(page, /Gönderilmez/);
});
