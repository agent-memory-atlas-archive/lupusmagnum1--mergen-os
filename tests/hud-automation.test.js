// Faz 3 HUD: salt-okunur Otomasyon Adaylari gorunumu ve kenar tepsisi girisi. Statik + yerel HUD sunucusu (gecici DB).
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const PAGE = read('automation.html'); const JS = PAGE.slice(PAGE.lastIndexOf('<script>'));
const IDX = read('index.html'), VN = read('assets/hud-vnext.js');
const I = require('../apps/hud/assets/hud-i18n.js');

test('sayfa: oneri + etkinlestir (once adimlar, sonra onay), bos durum, yalniz otomasyon uclari', () => {
  assert.match(PAGE, /<b>Suggestions — nothing runs until you turn it on<\/b>/);
  assert.match(JS, /'No eligible automation patterns observed yet\.'/);
  assert.match(JS, /<button type="button" data-x="enable">\$\{esc\(T\('Turn on'\)\)\}<\/button>/); assert.match(JS, /automation_blocked\?`<small>/, 'dis/para engelli aday etkinlestirilemez');
  { const a = JS.indexOf('/preview`)'), b = JS.indexOf('MergenDialog.confirm(', a), c = JS.indexOf('/enable`,{hash:p.hash,when})', b); assert.ok(a > 0 && b > a && c > b, 'once onizleme ve onay, sonra ozetle etkinlestir'); }
  const urls = [...JS.matchAll(/(?:fetch|post)\((['`])([^'`]+)\1/g)].map(m => m[2]);
  assert.ok(urls.length >= 3); for (const u of urls) assert.match(u, /^\/api\/automation\//, u);
  assert.doesNotMatch(JS, /\/promote|requestPermission|new Notification|\/api\/(approvals|schedules|skills\/.*\/run|workflow)/);
  assert.doesNotMatch(PAGE, /Phase 4|Proposal only/, 'eski Faz 4 metni kalmadi');
  // Durum etiketleri ortak anlamda: dusuk risk teal, onay amber, dis/para engeli crimson; durumlar notr/teal
  assert.match(JS, /automation_blocked\?\{tone:'crimson',label:'AUTOMATION BLOCKED'\}:c\.approval_required\?\{tone:'amber',label:'APPROVAL REQUIRED'\}:\{tone:'teal',label:'LOW RISK'\}/);
  // Motor yuklu degilse durust durum; kapsam kapaliyken tarama dugmesi kapali
  assert.match(JS, /s\.status===404/); assert.match(JS, /'The candidate engine activates after the next Mergen restart\.'/);
  assert.match(JS, /const can=sc\.length&&!ST\.killSwitch; \$\('scan'\)\.disabled=!can;/);
  // Gomulu yuzey ve i18n
  assert.match(PAGE, /<link rel="stylesheet" href="\/assets\/hud-surface\.css"><script src="\/assets\/hud-surface\.js"><\/script>/);
  for (const k of ['Automation Candidates', 'No eligible automation patterns observed yet.', 'Dismiss', 'Restore', 'Analyze now', 'AUTOMATION BLOCKED', 'APPROVAL REQUIRED', 'LOW RISK'])
    { const row = I.ROWS.find(r => r[0] === k); assert.ok(row && row.every(Boolean), k); }
  assert.equal(I.t('read_report ran manually 5 times on 5 days', 'tr'), 'read_report 5 günde 5 kez elle çalıştı');
  assert.match(PAGE, /\.card\{[^}]*min-width:0;overflow:hidden;overflow-wrap:anywhere\}/); assert.match(PAGE, /body\{[^}]*overflow-x:hidden\}/);
});

test('kenar tepsisi girisi: SYSTEM grubunda (HUD v2), benzersiz ikon; motor yoksa devre disi ve aciklamali (kirik sayfa acilmaz)', () => {
  assert.match(IDX, /<li><a href="\/automation" data-sheet="Automatable tasks" data-tray="t-auto"><svg class="i" aria-hidden="true"><use href="#t-auto"\/><\/svg><span>Automatable tasks<\/span><\/a><\/li>/);
  assert.match(IDX, /<symbol id="t-auto" viewBox="0 0 24 24">/);
  assert.match(VN, /if \(auto\) getJSON\('\/api\/automation\/status'\)\.then\(/);
  assert.match(VN, /auto\.setAttribute\('aria-disabled', 'true'\)/);
  assert.match(VN, /nav\.addEventListener\('click', function \(e\) \{ var a = e\.target\.closest\('a\[aria-disabled="true"\]'\); if \(!a\) return; e\.preventDefault\(\); e\.stopImmediatePropagation\(\);/);
  assert.match(read('assets/hud-vnext.css'), /\.hx-tray\[data-state="expanded"\] a\.hx-unavail::after\{content:attr\(data-unavail\)/);
});

test('yerel HUD sunucusu /automation sayfasini sunar (yeniden baslatma sonrasi canli davranis)', async () => {
  const HUDServer = require('../services/hud-server');
  const hud = new HUDServer({ eventBus: bus(), agent: { requestApproval() { throw new Error('onay olmamali'); } }, services: {}, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const get = p => new Promise(res => http.get({ host: '127.0.0.1', port, path: p, headers: { host: '127.0.0.1:' + port } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ code: x.statusCode, d })); }));
  try {
    const page = await get('/automation'); assert.equal(page.code, 200); assert.match(page.d, /Suggestions — nothing runs until you turn it on/);
    const st = await get('/api/automation/status'); assert.equal(st.code, 200); assert.deepEqual(JSON.parse(st.d).scopes, [], 'varsayilan kapsam bos');
  } finally { hud.server.close(); }
});
