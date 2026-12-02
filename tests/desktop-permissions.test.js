require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Desktop = require('../services/core/desktop');

const source = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const windowHeader = value => Buffer.from(JSON.stringify(value)).toString('base64');
const response = ({ ok = true, focus = { hwnd: '0xabc', pid: 5, process: 'app.exe', title: 'Test' } } = {}) => ({
  ok,
  status: ok ? 200 : 409,
  headers: { get: name => ({ 'x-foreground': windowHeader(focus), 'x-screen-w': '1920', 'x-screen-h': '1080' }[name]) },
  arrayBuffer: async () => Buffer.from('jpeg'),
  json: async () => ok ? { ok: true, focus } : { ok: false, error: 'Etkin pencere degisti; eylem durduruldu.' }
});

test('desktop image/input calls require separate server-side grants and a fresh observed window', async t => {
  const originalFetch = global.fetch;
  let allowScreen = false, allowControl = false, sent = [];
  const desktop = new Desktop(null);
  desktop.ensure = async () => {};
  desktop.setPermissionBroker({
    assertScreenRead() { if (!allowScreen) throw new Error('screen permission denied'); },
    assertDesktopControl() { if (!allowControl) throw new Error('control permission denied'); }
  });
  global.fetch = async (url, options = {}) => {
    sent.push({ url: String(url), body: options.body && JSON.parse(options.body) });
    return response();
  };
  t.after(() => { global.fetch = originalFetch; desktop.stop(); });

  await assert.rejects(() => desktop.shot(), /screen permission denied/);
  allowScreen = true;
  const shot = await desktop.shot();
  assert.equal(shot.foreground.hwnd, '0xabc');
  await assert.rejects(() => desktop.click(0.5, 0.5), /control permission denied/);
  assert.equal(sent.length, 1, 'izin reddinde sidecar cagirilmaz');

  allowControl = true;
  await desktop.click(0.5, 0.5);
  assert.equal(sent[1].body.expectedWindowId, '0xabc');
  assert.equal(sent[1].body.expectedProcessId, 5);

  global.fetch = async () => response({ ok: false });
  await assert.rejects(() => desktop.click(0.5, 0.5), /Etkin pencere degisti/);
  await assert.rejects(() => desktop.click(0.5, 0.5), /ekrani yeniden inceleyin/);
});

test('Windows sidecar fails closed when foreground window differs from observed HWND', () => {
  const py = source('sidecars/desktop_sidecar.py');
  assert.match(py, /c\.get\("expectedWindowId"\) != focus\["hwnd"\] or c\.get\("expectedProcessId"\) != focus\["pid"\]/);
  assert.ok(py.indexOf('c.get("expectedWindowId")') < py.indexOf('pyautogui.click('), 'odak denetimi girdiden once yapilir');
  assert.match(py, /GetForegroundWindow/);
});

test('desktop action approvals show the observed target window to the human reviewer', () => {
  const Agent = require('../services/core/agent');
  const agent = new Agent({
    llm: {},
    eventBus: { on() {}, emit() {} },
    services: { desktop: { observedWindow: { hwnd: '0xabc', pid: 5, process: 'app.exe', title: 'Document - Editor' } } }
  });
  const approval = agent.requestApproval('desktop_click', { x: 0.5, y: 0.5, reason: 'Open item' }, 'hud');
  assert.deepEqual(approval.args.targetWindow, { process: 'app.exe', title: 'Document - Editor', hwnd: '0xabc', pid: 5 });
  const fileAgent = new Agent({ llm: {}, eventBus: { on() {}, emit() {} }, services: { pcuse: { requiresCloudReadApproval: () => true } } });
  const fileApproval = fileAgent.requestApproval('pcuse_read_file', { path: 'C:\\Users\\test\\Documents\\note.txt' }, 'hud');
  assert.match(fileApproval.reason, /bulut AI saglayicisina gonderilecek/);
  const browserAgent = new Agent({
    llm: { isCloud: () => true }, eventBus: { on() {}, emit() {} },
    services: { pcuse: { browserCloudSharingAllowed: () => false } }
  });
  const browserApproval = browserAgent.requestApproval('browser_snapshot', {}, 'hud');
  assert.match(browserApproval.reason, /sayfa icerigini bulut AI saglayicisina aktaracak/);
});

test('permission grant route is local and requires a fresh explicit confirmation', async () => {
  const register = require('../services/hud/routes-pcuse');
  const routes = new Map(), grants = [], folders = [], shares = [];
  const router = {
    hud: { services: { pcuse: {
      setPermissions: p => { grants.push(p); return p; }, status: () => ({}),
      grantFolder: (p, w) => { folders.push({ path: p, write: w }); return folders; },
      setBrowserCloudSharing: on => { shares.push(on); return { browserCloudSharing: on }; }
    } } },
    add(method, route, handler, options) { routes.set(route, { method, handler, options }); return this; }
  };
  register(router);
  const route = routes.get('/api/pcuse/permissions');
  assert.equal(route.method, 'POST');
  assert.equal(route.options.local, true);
  let result, bodyData = { screenRead: true };
  const ctx = { req: { headers: {} }, body: async () => bodyData, json: (...args) => { result = args; } };
  await route.handler(ctx);
  assert.equal(result[0], 428);
  assert.deepEqual(grants, []);
  ctx.req.headers['x-mergen-confirm'] = 'PCUSE_PERMISSIONS';
  await route.handler(ctx);
  assert.equal(result[0], 200);
  assert.deepEqual(grants, [{ screenRead: true }]);

  for (const [name, confirm, value, list] of [
    ['/api/pcuse/folders/grant', 'PCUSE_FOLDER_SCOPE', { path: 'C:\\Users\\test\\Documents', write: false }, folders]
  ]) {
    const entry = routes.get(name);
    assert.equal(entry.options.local, true);
    ctx.req.headers['x-mergen-confirm'] = '';
    bodyData = value;
    await entry.handler(ctx);
    assert.equal(result[0], 428);
    assert.equal(list.length, 0);
    ctx.req.headers['x-mergen-confirm'] = confirm;
    await entry.handler(ctx);
    assert.equal(result[0], 200);
    assert.equal(list.length, 1);
  }
  const sharing = routes.get('/api/pcuse/browser-cloud-sharing');
  assert.equal(sharing.options.local, true);
  ctx.req.headers['x-mergen-confirm'] = '';
  bodyData = { enabled: true };
  await sharing.handler(ctx);
  assert.equal(result[0], 428);
  assert.deepEqual(shares, []);
  ctx.req.headers['x-mergen-confirm'] = 'PCUSE_BROWSER_CLOUD';
  await sharing.handler(ctx);
  assert.equal(result[0], 200);
  assert.deepEqual(shares, [true]);
});
