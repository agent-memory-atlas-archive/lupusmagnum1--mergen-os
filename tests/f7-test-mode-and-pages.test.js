// F7: MERGEN_TEST_MODE=1 altinda tum yeni moduller pasif/salt-okunur; DB dosyasi degismez. Ayrica HUD sayfalari ve route'lari.
const { tmp, bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');

// Semayi normal modda olustur (gercek DB'deki tablolarin karsiligi)
for (const m of ['core/db', 'core/llm', 'core/guard', 'core/push', 'content-engine', 'studio', 'perf', ...(require('./helpers/edition').TRADE ? ['trader'] : []), 'ops', 'integrations', 'pcuse', 'longform', 'longform-pipeline', 'social-drafts', 'connectors', 'composio']) require('../services/' + m);
const { db } = require('../services/core/db');
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
const dbFile = path.join(process.env.MERGEN_DATA_DIR, 'mergen.db');
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

test('test modunda yeni moduller pasif; HUD salt-okunur; DB dosyasi degismez', () => {
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); const before = hash(dbFile);
  const raw = execFileSync(process.execPath, [path.join(__dirname, 'helpers', 'test-mode-child.js')], { env: { ...process.env, MERGEN_TEST_MODE: '1' }, encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
  const r = JSON.parse(raw); assert.equal(r.fatal, undefined, r.fatal);
  assert.equal(r.testMode, true);
  assert.equal(r.integrationTest, 'test'); assert.equal(r.integrationsList, 18);   // 2026-10-18: + Gmail (Composio); 2026-10-20: + 9 Composio uygulamasi; 2026-10-23: + Takvim, Drive (Composio)
  assert.match(r.pcuseEnable, /\[TEST-MODE\]/); assert.equal(r.pcuseStatus, true);
  assert.equal(r.pipelineTimer, false); assert.match(r.pipelineApprove, /\[TEST-MODE\]/);
  assert.match(r.socialGenerate, /\[TEST-MODE\]/); assert.match(r.opsExport, /\[TEST-MODE\]/); assert.equal(r.opsCollect, true);
  assert.equal(r.dbWrite, 0);
  for (const k of ['getIntegrations', 'getOps', 'getPcuse', 'getSocial', 'getPipeline', 'postIntegrationTest']) assert.equal(r.hud[k], 200, k);
  for (const k of ['postConnect', 'postPcuseEnable', 'postPipeline', 'postSocial', 'postExport', 'postLlmSelect']) assert.equal(r.hud[k], 403, k);
  assert.equal(r.testModeLogged, true);
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); assert.equal(hash(dbFile), before, 'DB dosyasi test modunda degismemeli');
});

test('tum HUD sayfalari yuklenir, oturum betigi eklenir, satir ici betikler gecerli JS', async () => {
  const HUDServer = require('../services/hud-server');
  const hud = new HUDServer({ eventBus: bus(), agent: {}, services: {}, port: 0 }); hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const get = p => new Promise(res => http.get({ host: '127.0.0.1', port, path: p, headers: { host: '127.0.0.1:' + port } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ status: x.statusCode, text: d })); }));
  try {
    for (const p of ['/', '/m', '/integrations', '/operations', '/llm', '/social', '/pcuse', '/remote', '/login', '/longform', '/setup']) {
      const r = await get(p); assert.equal(r.status, 200, p); assert.match(r.text, /mergen-session\.js/, p);
    }
    const s = await get('/assets/mergen-session.js'); assert.equal(s.status, 200);
  } finally { hud.server.close(); }
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'apps', 'hud')).filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'apps', 'hud', f), 'utf8');
    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]), f);
  }
});

test('belgeler ve script: FEATURES-AND-OPERATIONS.md gerekli bolumleri icerir, secret/alan adi icermez', () => {
  const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'FEATURES-AND-OPERATIONS.md'), 'utf8');
  for (const h of ['Modül durumu', 'Açma/kapama', 'Gerekli hesap', 'Veri akışı', 'Onay gerektiren', 'Geri alma', 'Bilinen sınırlamalar', 'Funnel', 'workspace-mcp']) assert.ok(doc.includes(h), h);
  assert.ok(!/[a-z0-9-]+\.tail[0-9a-z]+\.ts\.net/i.test(doc)); assert.ok(!/(AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}|xox[abpr]-)/.test(doc));
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')); assert.match(pkg.scripts.test, /node --test/);
});

test('canli kodda tum ortami devralan alt surec cagrisi kalmadi', () => {
  // Bagli olmayan eski moduller (pc-controller, pc-agent-bridge, media-*) haric; spawn/execFile ya env:childEnv ya da childEnv ile kurulan env degiskeni kullanmali
  const dir = path.join(__dirname, '..');
  const files = ['app.js', ...['core/tools.js', 'core/vault.js', 'core/browser.js', 'core/desktop.js', 'ops.js', 'self-dev.js', 'watchdog.js', 'workspace.js', 'studio.js', 'tailscale.js'].map(f => 'services/' + f)];
  for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(/(execFile|spawn)\(([^;]*)/g)) {
      const call = m[2]; if (/^\s*(cmd|exe|PY|EXE)\b/.test(call) && /\benv\b/.test(src)) continue;
      assert.match(call, /env/, `${f}: ${m[0].slice(0, 80)}`);
    }
  }
});
