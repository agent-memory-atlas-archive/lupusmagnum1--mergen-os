// Mergen OS - Config Drift Detector (Faz 1). Beklenen guvenli yapilandirmayi gercek durumla karsilastirir.
// YALNIZCA okur; hicbir ayari degistirmez. Ciktida degisken DEGERI yok, yalnizca ad ve durum.
// Her bulgu: { id, severity: info|warn|high, expected, actual, fix }  (fix yalnizca oneri metnidir; calistirilmaz)
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const REQUIRED_IGNORES = ['.env', 'data/', 'backups/', 'logs/', 'node_modules/', 'vault.json', 'license.key', '.env.*'];

function q(sql, ...a) { try { return require('./db').db.prepare(sql).get(...a); } catch (e) { return undefined; } }
function all(sql, ...a) { try { return require('./db').db.prepare(sql).all(...a); } catch (e) { return []; } }

function check({ services = {}, tailscale = null } = {}) {
  const out = []; const add = (id, severity, expected, actual, fix = '') => out.push({ id, severity, expected, actual, fix });
  const env = process.env;

  // LLM politikasi
  const pol = require('./model-policy');
  const ign = pol.ignoredSettings(); if (ign.length) add('llm-ignored-settings', 'info', 'Model ayarlari yalnizca politikadan gelir', 'Yok sayilan: ' + ign.join(', '), 'Bu ayarlari .env\'den kaldirabilirsiniz (etkisizdir).');
  if (env.MERGEN_LLM_DEV === '1') add('llm-dev-mode', 'warn', 'Gelistirici modu kapali', 'MERGEN_LLM_DEV=1 (yerel/dev saglayicilar secilebilir)', 'Uretimde MERGEN_LLM_DEV olmadan baslatin.');
  if (pol.MUSE.enabled) add('muse-enabled', 'high', 'Muse kapali', 'Muse acik', 'model-policy.js MUSE.enabled=false olmali.');

  // Yollar ve ortam
  if (env.MERGEN_HOME && /test-install/i.test(env.MERGEN_HOME)) add('mergen-home-stale', 'warn', 'MERGEN_HOME proje kokunu gosterir', 'Eski test-install kurulumunu gosteriyor (surec icinde duzeltiliyor)', 'Kullanici ortam degiskenini kaldirin/duzeltin (sistem ayari; kullanici yapar).');
  try { const pathsMod = require('./paths'); if (!fs.existsSync(pathsMod.venvPy('studio'))) add('studio-venv-missing', 'warn', 'Studio Python venv mevcut', 'Bulunamadi', 'Studio venv kurulumu gerekli.'); } catch (e) {}

  // HUD erisimi
  const host = env.HUD_HOST || '127.0.0.1';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) add('hud-external', String(env.HUD_TOKEN || '').length >= 24 ? 'warn' : 'high', 'HUD 127.0.0.1', 'HUD_HOST dis arayuz istiyor' + (String(env.HUD_TOKEN || '').length >= 24 ? ' (token var)' : ' (token yok -> 127.0.0.1\'e duser)'), 'Tailscale Serve kullanin; HUD_HOST tanimlamayin.');
  if (env.MERGEN_HUD_SESSION === '0') add('hud-session-off', 'high', 'Uzak oturum korumasi acik', 'MERGEN_HUD_SESSION=0', 'Degiskeni kaldirin.');
  if (tailscale && tailscale.funnel) add('tailscale-funnel', 'high', 'Funnel kapali', 'Funnel ACIK (herkese acik internet)', 'tailscale funnel --https=443 off (kullanici onayi ile)');
  if (env.MERGEN_TEST_MODE === '1') add('test-mode', 'info', 'Normal calisma', 'Guvenli test modu acik', '');

  // Guvenlik durumu
  try { if (require('./guard').killed()) add('kill-switch', 'warn', 'Kill switch kapali', 'Kill switch AKTIF (tum otomasyon durur)', 'Bilincli degilse HUD\'den kapatin.'); } catch (e) {}
  const ecfg = q("SELECT v FROM engage_state WHERE k='cfg'"); if (ecfg) { try { const c = JSON.parse(ecfg.v); if (c.autoReply && c.autoReplyConsent !== true) add('engage-autoreply-no-consent', 'info', 'Otomatik yanit yalnizca acik onayla', 'Kayitli autoReply=true ama acik onay yok (etkisiz)', 'Isterseniz HUD > Etkilesim ayarindan acik onayla acin.'); } catch (e) {} }
  const lcfg = q("SELECT v FROM profile WHERE k='longform_cfg'"); if (lcfg) { try { const c = JSON.parse(lcfg.v); if (c.auto === true && c.autoConsent !== true) add('longform-auto-no-consent', 'info', 'longform auto=false', 'Kayitli auto=true ama acik onay yok (etkisiz)', ''); } catch (e) {} }
  const pc = q("SELECT v FROM pcuse_state WHERE k='enabled'"); if (pc && pc.v === 'true') add('pcuse-enabled', 'warn', 'PC Use varsayilan kapali', 'PC Use ACIK', 'Kullanmiyorsaniz /pcuse sayfasindan kapatin.');

  // Workflow kopyalari
  const dups = all('SELECT name, COUNT(*) n FROM schedules WHERE enabled=1 GROUP BY lower(trim(name)) HAVING n > 1');
  if (dups.length) add('workflow-duplicates', 'high', 'Ayni adla tek etkin workflow', dups.map(d => `${d.name} x${d.n}`).join(', '), 'Kopyalari devre disi birakin (silmeden).');

  // Git / repo hijyeni
  try {
    const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split(/\r?\n/).map(s => s.trim());
    const miss = REQUIRED_IGNORES.filter(p => !gi.includes(p) && !gi.includes('/' + p)); // kokten sabitlenmis bicim de gecerli if (miss.length) add('gitignore-missing', 'high', '.gitignore gizli/runtime yollari kapsar', 'Eksik: ' + miss.join(', '), '.gitignore\'a ekleyin.');
  } catch (e) { add('gitignore-missing', 'high', '.gitignore var', 'Okunamadi', ''); }

  // Bagimliliklar: package.json'da olan ama kurulu olmayan / kodda kullanilip tanimsiz paketler
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')); const deps = Object.keys(pkg.dependencies || {});
    const notInstalled = deps.filter(d => !fs.existsSync(path.join(ROOT, 'node_modules', ...d.split('/'), 'package.json')));
    if (notInstalled.length) add('deps-not-installed', 'warn', 'Tum bagimliliklar kurulu', 'Kurulu degil: ' + notInstalled.join(', '), 'npm install (kullanici onayi ile).');
    const optional = ['web-push', '@slack/bolt'].filter(d => !deps.includes(d) && !fs.existsSync(path.join(ROOT, 'node_modules', ...d.split('/'), 'package.json')));
    if (optional.length) add('optional-deps-missing', 'info', 'Push ve Slack koprusu icin paketler kurulu', 'Eksik (ozellik sessizce kapali): ' + optional.join(', '), 'Gerekirse npm install <paket> (kullanici onayi ile).');
  } catch (e) {}

  const order = { high: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

module.exports = { check, REQUIRED_IGNORES };
