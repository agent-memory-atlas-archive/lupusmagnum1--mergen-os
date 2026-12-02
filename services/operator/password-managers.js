// Mergen OS - Hesap kasasi 2. asama: 1Password / Bitwarden komut satirina SALT-OKUNUR baglanti (pm-cli/1). Kullanici karari 2026-10-23.
// Kurallar:
//   - Yalniz listeleme: 1Password `op item list --format json` (parola dondurmez), Bitwarden `bw status` + `bw list items`.
//     Hicbir yazma/duzenleme/silme komutu yok; komut ve argumanlar sabit (kullanici ya da model girdisi komuta girmez).
//   - Bitwarden listesi tam ogeyi (parola dahil) dondurur: cikti bellekte ayrisirilir ve HEMEN guvenli alanlara indirilir
//     (ad, alan adlari, giris adi, parola degisim tarihi, TOTP var/yok). Ham cikti saklanmaz, gunluge yazilmaz, modele gitmez.
//   - Kasa acma (oturum) kullanicidadir: 1Password masaustu uygulamasinda "CLI ile entegrasyon" + oturum; Bitwarden'da
//     `bw unlock` ile alinan oturum anahtari kullanicinin kendisi tarafindan kasaya BW_SESSION adiyla girilir. Mergen parola istemez.
//   - Calistirma yalniz HUD'dan kullanicinin tiklamasiyla (yerel uc); arac (model) yalniz kurulu/kilitli durumunu gorur.
//   - Ice aktarma once onizleme; kullanici sectigi ogeleri hesap listesine ekler/gunceller (accounts/1; parola yine yok).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const VERSION = 'pm-cli/1';
const SOURCES = Object.freeze({
  '1password': { exe: 'op.exe', label: '1Password', install: 'winget install AgileBits.1Password.CLI' },
  bitwarden: { exe: 'bw.exe', label: 'Bitwarden', install: 'winget install Bitwarden.CLI' },
});
const MAX_ITEMS = 2000;
const str = (v, n = 120) => String(v == null ? '' : v).trim().slice(0, n);
const err = (code, msg) => Object.assign(new Error(msg || code), { code });

// Calistirilabilir dosyayi PATH ve WinGet baglanti klasorunde arar (kabuk yok)
function findExe(name, { env = process.env, exists = fs.existsSync } = {}) {
  const dirs = String(env.PATH || env.Path || '').split(path.delimiter).filter(Boolean);
  if (env.LOCALAPPDATA) dirs.push(path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'));
  for (const d of dirs) { const f = path.join(d, name); try { if (exists(f)) return f; } catch (e) {} }
  // winget bazen baglanti yerine paket klasorune kurar (Bitwarden.CLI, 2026-10-23): yalniz bilinen paket adlari
  if (env.LOCALAPPDATA) { const pk = path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    try { for (const d of fs.readdirSync(pk)) if (/^(Bitwarden\.CLI|AgileBits\.1Password\.CLI)_/.test(d)) { const f = path.join(pk, d, name); if (exists(f)) return f; } } catch (e) {} }
  return null;
}

// Varsayilan calistirici: sabit argumanlar, kabuksuz, sinirli ortam; test modunda ve kill switch acikken calismaz
function defaultRun(file, args, { secrets = [] } = {}) {
  const S = require('../core/safety');
  if (!S.sideEffectAllowed('pm-cli:' + path.basename(file))) return Promise.reject(err('PM_BLOCKED', 'Test modu veya kill switch: calistirilmadi'));
  return new Promise((resolve, reject) => {
    execFile(file, args, { env: S.childEnv({ secrets }), windowsHide: true, timeout: 20000, maxBuffer: 1 << 25 }, (e, out, errOut) => {
      if (e) return reject(Object.assign(new Error(str(errOut || e.message, 300)), { code: 'PM_EXEC' }));
      resolve(String(out || ''));
    });
  });
}
let runner = defaultRun; function useRunner(fn) { runner = fn || defaultRun; }
let finder = findExe; function useFinder(fn) { finder = fn || findExe; }

const domainsOf = urls => [...new Set((urls || []).map(u => { try { return require('./accounts').domainOf(u); } catch (e) { return ''; } }).filter(Boolean))].slice(0, 5);

// 1Password: op item list (parola yok). Giris ogelerinde additional_information genelde kullanici adidir.
function mapOp(arr) {
  return (Array.isArray(arr) ? arr : []).slice(0, MAX_ITEMS).map(x => ({
    source: '1password', id: str(x.id, 64), title: str(x.title, 120), category: str(x.category, 40).toLowerCase(),
    domains: domainsOf((x.urls || []).map(u => u && u.href)), login: x.category === 'LOGIN' ? str(x.additional_information, 120) : '',
    vault: str(x.vault && x.vault.name, 60), updatedAt: str(x.updated_at, 30), passwordChangedAt: null, totp: null,
  }));
}
// Bitwarden: tam oge gelir; yalniz guvenli alanlar alinir. type 1 = login.
function mapBw(arr) {
  return (Array.isArray(arr) ? arr : []).slice(0, MAX_ITEMS).filter(x => x && x.type === 1).map(x => {
    const l = x.login || {};
    const pr = /^\d{4}-\d{2}-\d{2}/.test(String(l.passwordRevisionDate || '')) ? String(l.passwordRevisionDate).slice(0, 10) : null;
    return { source: 'bitwarden', id: str(x.id, 64), title: str(x.name, 120), category: 'login', domains: domainsOf((l.uris || []).map(u => u && u.uri)),
      login: str(l.username, 120), vault: '', updatedAt: str(x.revisionDate, 30), passwordChangedAt: pr, totp: Boolean(l.totp) };
  });
}

async function status() {
  const out = { version: VERSION, sources: {} };
  for (const [id, s] of Object.entries(SOURCES)) {
    const exe = finder(s.exe);
    const row = { label: s.label, installed: Boolean(exe), install: s.install, state: exe ? 'unknown' : 'not_installed' };
    if (exe && id === 'bitwarden') {
      if (!process.env.BW_SESSION) row.state = 'locked';
      else { try { const st = JSON.parse(await runner(exe, ['status'], { secrets: ['BW_SESSION'] })); row.state = st.status === 'unlocked' ? 'unlocked' : st.status === 'unauthenticated' ? 'logged_out' : 'locked'; } catch (e) { row.state = 'error'; row.error = str(e.message, 160); } }
    }
    out.sources[id] = row;
  }
  out.note = 'Salt-okunur: yalniz oge adlari, alan adlari, giris adlari ve tarihler okunur; parola okunmaz, saklanmaz, modele gitmez.';
  return out;
}

async function listItems(source) {
  const s = SOURCES[source]; if (!s) throw err('PM_SOURCE', 'Kaynak 1password ya da bitwarden olmali');
  const exe = finder(s.exe); if (!exe) throw err('PM_NOT_INSTALLED', s.label + ' komut satiri kurulu degil (' + s.install + ')');
  if (source === '1password') {
    let raw; try { raw = await runner(exe, ['item', 'list', '--format', 'json']); } catch (e) { throw err('PM_LOCKED', '1Password okunamadi: masaustu uygulamasinda oturum acin ve Ayarlar > Gelistirici > "1Password CLI ile entegrasyon"u acin. (' + str(e.message, 120) + ')'); }
    return mapOp(JSON.parse(raw || '[]'));
  }
  if (!process.env.BW_SESSION) throw err('PM_LOCKED', 'Bitwarden kilitli: terminalde "bw unlock" calistirip verilen oturum anahtarini Setup Center\'da BW_SESSION adiyla kaydedin.');
  let raw = await runner(exe, ['list', 'items'], { secrets: ['BW_SESSION'] });
  let items; try { items = mapBw(JSON.parse(raw || '[]')); } finally { raw = null; }   // ham cikti (parolalar) hemen birakilir
  return items;
}

// Onizleme: mevcut hesaplarla eslestir (alan adi + giris adi). Yeni / guncellenecek / ayni.
function plan(items) {
  const A = require('./accounts'); const have = A.list();
  const rows = [];
  for (const it of items) {
    const site = it.domains[0]; if (!site) { rows.push({ ...it, action: 'skip', reason: 'alan adi yok' }); continue; }
    const match = have.find(a => a.site === site && (a.login || '') === (it.login || '')) || have.find(a => a.site === site && !a.login);
    const patch = { store: it.source };
    if (it.passwordChangedAt) patch.passwordChangedAt = it.passwordChangedAt;
    if (it.totp === true) patch.twoFactor = 'app';
    if (!match) rows.push({ ...it, action: 'add', site });
    else { const diff = Object.keys(patch).filter(k => match[k] !== patch[k] && !(k === 'twoFactor' && ['key', 'app'].includes(match.twoFactor)));
      rows.push({ ...it, action: diff.length ? 'update' : 'same', site, accountId: match.id, changes: diff }); }
  }
  return rows;
}
async function preview(source) { const rows = plan(await listItems(source)); return { source, total: rows.length, counts: ['add', 'update', 'same', 'skip'].reduce((o, k) => (o[k] = rows.filter(r => r.action === k).length, o), {}), rows }; }

// Ice aktarma: kasa yeniden okunur (istemciden gelen veriye guvenilmez), yalniz secilen kimlikler uygulanir
async function importSelected(source, ids = []) {
  const want = new Set((Array.isArray(ids) ? ids : []).map(x => str(x, 64)));
  if (!want.size) throw err('PM_NOTHING', 'Secili oge yok');
  const A = require('./accounts'); const done = { added: 0, updated: 0, failed: [] };
  for (const r of plan(await listItems(source))) {
    if (!want.has(r.id) || !['add', 'update'].includes(r.action)) continue;
    try {
      if (r.action === 'add') { A.add({ site: r.site, label: r.title, login: r.login, store: r.source, twoFactor: r.totp ? 'app' : 'unknown', passwordChangedAt: r.passwordChangedAt }); done.added++; }
      else { const patch = { store: r.source }; if (r.passwordChangedAt) patch.passwordChangedAt = r.passwordChangedAt; if (r.changes.includes('twoFactor')) patch.twoFactor = 'app'; A.update(r.accountId, patch); done.updated++; }
    } catch (e) { done.failed.push({ title: r.title, error: str(e.message, 120) }); }
  }
  try { require('../core/db').audit('user', 'accounts:import', `${source}: ${done.added} yeni, ${done.updated} guncel`); } catch (e) {}
  return { ok: true, source, ...done };
}

// 3. asama (kullanici karari 2026-10-23, K4 degisikligi): yalniz browser.fillPassword cagirir. Parola dondurulur ama ASLA
// gunluge, modele, kayda ya da HUD'a gitmez; cagiran onu yalniz sayfadaki parola alanina yazar ve degiskeni birakir.
// Oge, hesabin sitesi + giris adiyla kasada yeniden bulunur (istemciden/modelden gelen oge kimligine guvenilmez).
async function revealPassword(account) {
  const source = account && account.store;
  if (source === 'mergen_vault') {
    return require('./local-vault').revealPassword(account.site, account.login);
  }
  const s = SOURCES[source];
  if (!s) throw err('PM_SOURCE', 'Hesabin parolasi Mergen Kasa, 1Password ya da Bitwarden\'da kayitli degil');
  const hits = (await listItems(source)).filter(it => it.domains.includes(account.site) && (!account.login || it.login === account.login));
  if (hits.length !== 1) throw err('PM_MATCH', hits.length ? 'Kasada bu site icin birden fazla oge var; giris adini hesaba yazin' : 'Kasada bu site ve giris adiyla oge yok');
  const id = hits[0].id; if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) throw err('PM_MATCH', 'Gecersiz oge kimligi');
  const exe = finder(s.exe);
  const out = source === '1password'
    ? await runner(exe, ['item', 'get', id, '--fields', 'label=password', '--reveal'])
    : await runner(exe, ['get', 'password', id], { secrets: ['BW_SESSION'] });
  const pw = String(out || '').replace(/\r?\n$/, '');
  if (!pw) throw err('PM_EMPTY', 'Kasadaki ogede parola yok');
  return pw;
}

module.exports = { revealPassword, VERSION, SOURCES, findExe, useRunner, useFinder, mapOp, mapBw, status, listItems, plan, preview, importSelected };
