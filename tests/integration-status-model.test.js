// Entegrasyon durum modeli: arac listesi yuklu olmasi hesap baglantisi demek degildir.
// Bagli durumlar yalnizca gercek hesap dogrulamasiyla. Sahte servisler; gercek OAuth/API/arac cagrisi YOK.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');

const MS = require('../services/core/module-status');
const I = require('../services/integrations');
const { db } = require('../services/core/db');

const KEY = 'COMPOSIO_API_KEY';
const resetRows = () => db.prepare('DELETE FROM integrations').run();
const setRow = (svc, f) => db.prepare(`INSERT INTO integrations(service,enabled,level,last_sync,last_error,last_test,last_test_ok) VALUES (?,?,?,?,?,?,?)
  ON CONFLICT(service) DO UPDATE SET enabled=excluded.enabled, level=excluded.level, last_sync=excluded.last_sync, last_error=excluded.last_error, last_test=excluded.last_test, last_test_ok=excluded.last_test_ok`)
  .run(svc, f.enabled === false ? 0 : 1, f.level || 'approval', f.last_sync || null, f.last_error || null, f.last_test || null, f.last_test_ok ? 1 : 0);
const composio = (o = {}) => ({ session: { mcp: {} }, degraded: false, err: null, ...o });
const workspace = st => ({ status: () => ({ installed: true, configured: true, state: 'ready', ...st }) });
const mk = services => new I({ eventBus: bus(), services });

test('durum sozlugu: yeni durumlar ve etiketler; bilinmeyen durum fail-closed', () => {
  for (const s of ['disabled', 'unconfigured', 'available', 'degraded', 'connected-readonly', 'draft-only', 'approval-required', 'active']) assert.ok(MS.STATES.includes(s), s);
  assert.match(MS.LABELS.available, /dogrulanmadi/);
  assert.equal(MS.status('x', 'X', 'boyle-bir-durum-yok').state, 'unconfigured');
});

test('guard: connected-readonly / approval-required / active dogrulama olmadan available olur', () => {
  for (const s of ['connected-readonly', 'approval-required', 'active']) {
    const r = MS.status('x', 'X', s); assert.equal(r.state, 'available', s); assert.match(r.detail, /dogrulanmadi/); assert.equal(r.verified, false);
    assert.equal(MS.status('x', 'X', s, { verified: 'true' }).state, 'available', 'yalnizca boolean true kabul edilir');
    assert.equal(MS.status('x', 'X', s, { verified: true }).state, s);
  }
});

test('connectionState gecis matrisi', () => {
  const c = MS.connectionState;
  assert.equal(c({ enabled: false, configured: true, verified: true }), 'disabled');
  assert.equal(c({ configured: true, degraded: true, verified: true }), 'degraded');
  assert.equal(c({ configured: false, available: true }), 'unconfigured');
  assert.equal(c({ configured: true, available: false }), 'unconfigured');
  assert.equal(c({ configured: true, available: true }), 'available');
  assert.equal(c({ configured: true, available: true, verified: true, level: 'readonly' }), 'connected-readonly');
  assert.equal(c({ configured: true, available: true, verified: true, level: 'draft' }), 'draft-only');
  assert.equal(c({ configured: true, available: true, verified: true, level: 'approval' }), 'approval-required');
  for (const lvl of ['readonly', 'draft', 'approval']) assert.notEqual(c({ configured: true, available: true, verified: true, level: lvl }), 'active', 'active bu katmandan donmez');
});

test('Composio: araclar yuklu ama hesap dogrulanmamis -> available (eski davranis approval-required idi)', () => {
  resetRows(); process.env[KEY] = 'test-anahtari-gercek-degil';
  try {
    for (const s of ['notion', 'github', 'slack']) { I.noteTools(s, 4); I.synced(s); } // arac listesi + last_sync (dogrulama degil)
    const i = mk({ composio: composio() });
    for (const s of ['notion', 'github', 'slack']) {
      const st = i.status(s); assert.equal(st.state, 'available', s); assert.equal(st.accountVerified, false); assert.match(st.detail, /dogrulanmadi/); assert.match(st.stateLabel, /dogrulanmadi/);
    }
  } finally { delete process.env[KEY]; for (const s of ['notion', 'github', 'slack']) I.noteTools(s, 0); }
});

test('Composio: hesap testi basarili ise seviyeye gore bagli durum; basarisiz ise available', () => {
  resetRows(); process.env[KEY] = 'test-anahtari-gercek-degil';
  try {
    for (const s of ['notion', 'github', 'slack']) I.noteTools(s, 3);
    setRow('github', { level: 'approval', last_test: '2026-10-02 08:00', last_test_ok: true });
    setRow('notion', { level: 'readonly', last_test: '2026-10-02 08:00', last_test_ok: true });
    setRow('slack', { level: 'approval', last_test: '2026-10-02 08:00', last_test_ok: false, last_error: 'Hesap bagli degil (OAuth gerekli).' });
    const i = mk({ composio: composio() });
    assert.equal(i.status('github').state, 'approval-required'); assert.equal(i.status('github').accountVerified, true);
    assert.equal(i.status('notion').state, 'connected-readonly');
    assert.equal(i.status('slack').state, 'available');
    setRow('github', { level: 'draft', last_test: '2026-10-02 08:00', last_test_ok: true });
    assert.equal(i.status('github').state, 'draft-only');
  } finally { delete process.env[KEY]; for (const s of ['notion', 'github', 'slack']) I.noteTools(s, 0); }
});

test('Composio: anahtar yok / oturum yok / oturum hatasi / kapali', () => {
  resetRows();
  assert.equal(mk({ composio: composio() }).status('notion').state, 'unconfigured', 'anahtar yok');
  process.env[KEY] = 'test-anahtari-gercek-degil';
  try {
    I.noteTools('notion', 4);
    assert.equal(mk({ composio: composio({ session: null }) }).status('notion').state, 'unconfigured', 'oturum yok');
    assert.equal(mk({ composio: composio({ session: null, degraded: true, err: '400' }) }).status('notion').state, 'degraded');
    setRow('notion', { level: 'approval', last_test: 'x', last_test_ok: true });
    assert.equal(mk({ composio: composio({ session: null, degraded: true, err: '400' }) }).status('notion').state, 'degraded', 'dogrulanmis olsa da oturum hatasi degraded');
    I.noteTools('notion', 0); assert.equal(mk({ composio: composio() }).status('notion').state, 'unconfigured', 'arac yok');
    setRow('notion', { enabled: false }); assert.equal(mk({ composio: composio() }).status('notion').state, 'disabled');
  } finally { delete process.env[KEY]; I.noteTools('notion', 0); }
});

test('Google workspace-mcp: yerel sunucu testi hesap dogrulamasi sayilmaz -> available', () => {
  resetRows();
  for (const s of ['gmail', 'calendar', 'drive']) I.noteTools(s, 5);
  try {
    setRow('gmail', { level: 'approval', last_sync: '2026-10-02', last_test: '2026-10-02', last_test_ok: true }); // eski "Bagli." gosterimi
    const i = mk({ workspace: workspace() });
    for (const s of ['gmail', 'calendar', 'drive']) { const st = i.status(s); assert.equal(st.state, 'available', s); assert.equal(st.accountVerified, false); assert.doesNotMatch(st.detail, /^Bagli\./); }
    assert.equal(mk({ workspace: workspace({ state: 'error' }) }).status('gmail').state, 'degraded');
    assert.equal(mk({ workspace: workspace({ installed: false }) }).status('gmail').state, 'unconfigured');
    assert.equal(mk({ workspace: workspace({ configured: false }) }).status('gmail').state, 'unconfigured');
    assert.equal(mk({ workspace: workspace({ state: 'stopped' }) }).status('gmail').state, 'unconfigured');
    assert.equal(I.accountVerified(I.SERVICES.gmail, { lastTest: 'x', lastTestOk: true }), false);
  } finally { for (const s of ['gmail', 'calendar', 'drive']) I.noteTools(s, 0); }
});

test('hicbir entegrasyon dogrulamasiz bagli/aktif gorunmez (tum servisler, tum seviyeler)', () => {
  resetRows(); process.env[KEY] = 'test-anahtari-gercek-degil';
  try {
    for (const s of Object.keys(I.SERVICES)) { I.noteTools(s, 5); I.synced(s); }
    for (const lvl of ['readonly', 'draft', 'approval']) {
      for (const s of Object.keys(I.SERVICES)) setRow(s, { level: lvl, last_sync: '2026-10-02' });
      const list = mk({ composio: composio(), workspace: workspace() }).list();
      for (const st of list) assert.ok(!['connected-readonly', 'approval-required', 'active', 'draft-only'].includes(st.state), `${st.id}/${lvl}: ${st.state}`);
    }
  } finally { delete process.env[KEY]; for (const s of Object.keys(I.SERVICES)) I.noteTools(s, 0); }
});

test('ops panosu ve sosyal: kayitli token dogrulama degildir', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'ops-dashboard.js'), 'utf8');
  assert.doesNotMatch(src, /connected\(\) \? 'connected-readonly'/);
  assert.doesNotMatch(src, /TOKEN \? 'approval-required'/);
  const SocialDrafts = require('../services/social-drafts');
  const s = new SocialDrafts({ eventBus: bus(), llm: {}, services: { youtube: { connected: () => true } } });
  assert.equal(s.status('youtube').state, 'available');
  process.env.META_PAGE_TOKEN = 'x'; process.env.INSTAGRAM_USER_ID = 'y';
  try { const ig = s.status('instagram'); assert.ok(['available', 'unconfigured'].includes(ig.state), ig.state); } finally { delete process.env.META_PAGE_TOKEN; delete process.env.INSTAGRAM_USER_ID; }
});
