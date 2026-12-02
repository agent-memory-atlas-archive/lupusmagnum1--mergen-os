// Mergen OS - program kurma ve kaldirma (winget/1). Kullanici karari 2026-10-16 (docs/TAM-YETKI-PLANI.md, 5. adim, K3).
// - program_info (K0; query = arama, id = ayrinti): yalniz "winget" kaynagi; arama ve paket ayrintisi (ad, yayinci, surum, lisans, yukleyici turu ve adresi, boyut).
//   Paket metinleri ucuncu taraf verisidir (guard.UNTRUSTED).
// - program_install / program_uninstall (K3): HER SEFERINDE ayri onay; kalici izne kapali (standing-approvals EXACT_BOUND), planli kanalda
//   insan onayi (guard HUMAN_ONLY). Onay kartinda paket ayrintisi (agent.requestApproval -> describe). Calistirmada ayrinti yeniden alinir;
//   yayinci ya da yukleyici adresi onay kartindakinden farkliysa kurulmaz.
// - Yalniz winget kaynagi, yalniz tam paket kimligi (--exact); kabuk yok (execFile, arguman dizisi). Rastgele indirme yolu YOK.
// - Sozlesmeler (kullanici karari 2026-10-16): winget kaynak sozlesmesi YALNIZ program_agreements_accept ile ya da kurulum onayiyla kabul edilir;
//   ikisi de her seferinde ayri onay ister, kalici izne kapalidir. Salt-okunur arama/ayrinti sozlesme kabul ETMEZ. Paket lisans sozlesmesi
//   kurulum onay kartinda yazar (--accept-package-agreements).
// - Yonetici izni (UAC): Windows izin penceresi korumali masaustunde acilir; Mergen (ve hicbir normal program) oraya tiklayamaz, yonetici
//   yetkili kurulum pencerelerine de girdi gonderemez (UIPI). Bunu asmak guvenlik acigi olur, yapilmaz. Bunun yerine: once kullanici kapsaminda
//   (--scope user, izin istemez) denenir; paket buna uygun degilse makine kapsamina gecilir ve HUD'a "ekrandaki Evet'e basin" bildirimi gider.
// - Asla (K4): guvenlik yazilimi kaldirma, Mergen'in calismak icin gerekenleri (Node, Python, Git, FFmpeg) kaldirma, Tailscale, winget'in kendisi.
// Gerekce (yeni dosya): updates.js yalniz Mergen'in kendi bilesenlerini gunceller; bu modul kullanicinin bilgisayarina program kurar/kaldirir.
'use strict';
const { execFile } = require('child_process');
const VERSION = 'winget/1';
const LIMITS = Object.freeze({ queryMax: 80, results: 15, infoTtlMs: 3600 * 1000, showMs: 60000, installMs: 30 * 60000, headMs: 8000 });
const fail = (code, message, extra) => Object.assign(new Error(message || code), { code }, extra || {});
const ID = /^[A-Za-z0-9][A-Za-z0-9.+_-]{1,99}$/;
const SECURITY = /(defender|anti-?virus|antimalware|firewall|malwarebytes|kaspersky|eset|bitdefender|norton|mcafee|avast|\bavg\b|sophos|crowdstrike|sentinel ?one|windows ?security|glasswire)/i;
const MERGEN_DEPS = /^(openjs\.nodejs.*|python\.python\..*|python\.launcher|git\.git|gyan\.ffmpeg.*|.*\.ffmpeg|microsoft\.vcredist.*)$/i;
const NEVER = /(tailscale|^microsoft\.appinstaller$|^microsoft\.winget)/i;

function blockedReason(id, name, op) {
  const s = String(id || '') + ' ' + String(name || '');
  if (NEVER.test(String(id || '')) || /tailscale/i.test(s)) return 'PROGRAM_NEVER';
  if (op === 'uninstall' && SECURITY.test(s)) return 'PROGRAM_SECURITY_SOFTWARE';
  if (op === 'uninstall' && MERGEN_DEPS.test(String(id || ''))) return 'PROGRAM_MERGEN_DEPENDENCY';
  return null;
}
function checkId(id) { const s = String(id || '').trim(); if (!ID.test(s)) throw fail('PROGRAM_ID_INVALID', 'Gecerli bir winget paket kimligi gerekir (ornek 7zip.7zip); once program_info ile arayin.'); return s; }
function gate(what, { blocked = null, killed = null } = {}) {
  const b = blocked || (w => require('../core/safety').blocked(w)); if (b(what)) throw fail('TEST_MODE', `[TEST-MODE] ${what} calistirilmadi.`);
  let k = true; try { k = killed ? killed() : require('../core/guard').killed(); } catch (e) { k = true; } if (k) throw fail('KILL_SWITCH_ACTIVE', 'Kill switch aktif.');
}
function run(args, { exec = execFile, timeout = LIMITS.showMs } = {}) {
  return new Promise(resolve => exec('winget', args, { env: require('../core/safety').childEnv(), windowsHide: true, timeout, maxBuffer: 4 << 20 },
    (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, out: String(stdout || ''), err: String(stderr || ''), missing: !!(err && err.code === 'ENOENT') })));
}
const noWinget = r => { if (r.missing) throw fail('WINGET_MISSING', 'winget bu bilgisayarda yok (Microsoft Store > Uygulama Yukleyici).'); };
const agreement = r => /agreement|sozlesme|sözleşme/i.test(r.out + r.err) && r.code !== 0;
const AGREEMENT_HINT = 'winget kaynak sozlesmesi henuz kabul edilmemis. Kullaniciya sor; isterse program_agreements_accept ile onay iste (her seferinde ayri onay). Kendin kabul etme.';
// HUD'a anlik bildirim (sohbet balonu). Olay yolu yoksa sessizce gecer.
function notify(text, { bus = null } = {}) { try { const b = bus || require('../core/safety').eventBus(); if (b) b.emit('chat:message', { channel: 'hud', role: 'assistant', content: text, origin: 'job' }); } catch (e) {} }

// ---- ayristirma (Ingilizce ve Turkce etiketler)
const clean = s => String(s || '').replace(/\r/g, '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').replace(/^[\s\-\\|/]+(?=\S)/, '');
// winget ilerleme gostergesini \r ile ayni satira yazar: her satirin son \r sonrasindaki kismi gercek metindir
const lastSeg = text => String(text || '').split('\n').map(l => l.split('\r').filter(x => x.trim()).pop() || '').join('\n');
function parseSearch(text) {
  const lines = lastSeg(text).split('\n'); const dash = lines.findIndex(l => /^-{10,}\s*$/.test(l.trim()));
  if (dash < 1) return []; const head = lines[dash - 1]; const starts = []; const rx = /\S+/g; let m; while ((m = rx.exec(head))) starts.push(m.index);
  if (starts.length < 3) return []; const col = (l, i) => l.slice(starts[i], i + 1 < starts.length ? starts[i + 1] : undefined).trim();
  return lines.slice(dash + 1).filter(l => l.trim()).map(l => ({ name: clean(col(l, 0)), id: col(l, 1), version: col(l, 2) })).filter(r => ID.test(r.id)).slice(0, LIMITS.results);
}
const LABEL = { version: /^(version|sürüm|surum)$/i, publisher: /^(publisher|yayımcı|yayimci|yayıncı|yayinci)$/i, homepage: /^(homepage|giriş sayfası|ana sayfa)$/i, license: /^(license|lisans)$/i,
  installerType: /^(installer type|yükleyici türü|yukleyici turu)$/i, installerUrl: /^(installer url|yükleyici url'?si|yukleyici url)$/i, sha256: /^(installer sha256|yükleyici sha256)$/i };
function parseShow(text) {
  const t = lastSeg(text); const out = {}; const head = t.match(/^\S.*?\s(.+?)\s\[([^\]\s]+)\]\s*$/m); if (head) { out.name = clean(head[1]); out.id = head[2]; }
  for (const line of t.split('\n')) { const m = line.match(/^\s*([^:]{2,40}):\s+(.+?)\s*$/); if (!m) continue; for (const [k, rx] of Object.entries(LABEL)) if (!out[k] && rx.test(m[1].trim())) out[k] = m[2].slice(0, 300); }
  return out.id ? out : null;
}

// ---- K0: arama ve ayrinti (onay karti icin bellekte tutulur)
const cache = new Map();
async function search(query, deps = {}) {
  const q = String(query || '').replace(/[\r\n"]/g, ' ').trim().slice(0, LIMITS.queryMax); if (q.length < 2 || q.startsWith('-')) throw fail('PROGRAM_QUERY_INVALID');
  const r = await run(['search', q, '--source', 'winget', '--disable-interactivity'], deps); noWinget(r); if (agreement(r)) throw fail('WINGET_AGREEMENT_REQUIRED', AGREEMENT_HINT);
  const rows = parseSearch(r.out); return { query: q, source: 'winget', results: rows, note: rows.length ? 'Use program_info with the exact id before asking to install.' : 'No package found.' };
}
async function headSize(url, { fetchImpl = global.fetch } = {}) {
  try { if (!/^https:\/\//i.test(String(url || ''))) return null; const ac = new AbortController(); const t = setTimeout(() => ac.abort(), LIMITS.headMs);
    const res = await fetchImpl(url, { method: 'HEAD', redirect: 'follow', signal: ac.signal }); clearTimeout(t); const n = Number(res.headers && res.headers.get && res.headers.get('content-length'));
    return Number.isFinite(n) && n > 0 ? Math.round(n / 1048576 * 10) / 10 : null; } catch (e) { return null; }
}
async function info(id, deps = {}) {
  const pid = checkId(id); const r = await run(['show', '--id', pid, '--exact', '--source', 'winget', '--disable-interactivity'], deps); noWinget(r);
  if (agreement(r)) throw fail('WINGET_AGREEMENT_REQUIRED', AGREEMENT_HINT);
  const d = r.code === 0 ? parseShow(r.out) : null; if (!d) throw fail('PROGRAM_NOT_FOUND', 'winget kaynaginda bu kimlikle paket yok: ' + pid);
  let host = null; try { host = new URL(d.installerUrl).hostname; } catch (e) {}
  const sizeMb = await headSize(d.installerUrl, deps);
  const row = { id: d.id, name: d.name || d.id, version: d.version || null, publisher: d.publisher || null, homepage: d.homepage || null, license: d.license || null, installerType: d.installerType || null, installerHost: host, installerUrl: d.installerUrl || null, sha256: d.sha256 ? String(d.sha256).slice(0, 16) + '…' : null, sizeMb, source: 'winget', at: Date.now() };
  cache.set(row.id.toLowerCase(), row); return { ...row, blocked: blockedReason(row.id, row.name, 'install') };
}
const cached = id => { const r = cache.get(String(id || '').toLowerCase()); return r && Date.now() - r.at <= LIMITS.infoTtlMs ? r : null; };
async function installed(id, deps = {}) { const r = await run(['list', '--id', id, '--exact', '--disable-interactivity'], deps); noWinget(r); return r.code === 0; }

// ---- K3: kur / kaldir (yalniz onaydan sonra cagrilir)
// ---- guvenilir paketler (kullanici karari 2026-10-20: "izin sayisini azalt, yetkiyi genislet")
// Kullanicinin YEREL HUD'dan (Izinler sayfasi) ekledigi tam paket kimlikleri onaysiz kurulur; YALNIZ kullanici kapsaminda (yonetici izni
// istemeyen). Kullanici kapsami olmazsa kurulmaz, makine kapsami icin birebir onay istegi birakilir. Kaldirma ve sozlesme kabulu her zaman
// birebir onayli. Kill switch, test modu kapisi, planli kanalda insan onayi (guard HUMAN_ONLY), K4 listesi (blockedReason) ve
// yayinci/yukleyici degisim denetimi aynen gecerli. Ajanin cagirabilecegi bir ekleme araci YOKTUR.
const TRUST_KEY = 'wingetTrusted';
let trustStore = null;
function dbTrust() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(TRUST_KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(TRUST_KEY, JSON.stringify(v)) };
}
const TS = () => trustStore || (trustStore = dbTrust());
const tkey = id => String(id || '').trim().toLowerCase();
function trustedPrograms() { const s = TS().get(); return Object.keys(s).sort().map(k => ({ id: s[k].id || k, since: s[k].since || null })); }
function isTrustedProgram(id) { try { const s = String(id || '').trim(); return ID.test(s) && !blockedReason(s, '', 'install') && !!TS().get()[tkey(s)]; } catch (e) { return false; } }
// Yalniz kullanici (yerel HUD route'u) cagirir.
function trustProgram(id) {
  const pid = checkId(id); const why = blockedReason(pid, '', 'install'); if (why) throw fail(why, 'Bu paket guvenilir listesine eklenemez.');
  const s = TS().get(); s[tkey(pid)] = { id: pid, since: new Date().toISOString() }; TS().put(s); try { require('../core/db').audit('user', 'winget_trust:add', pid, true); } catch (e) {} return trustedPrograms();
}
function untrustProgram(id) { const s = TS().get(); const k = tkey(id); const had = !!s[k]; delete s[k]; TS().put(s); if (had) { try { require('../core/db').audit('user', 'winget_trust:remove', String(id).slice(0, 100), true); } catch (e) {} } return trustedPrograms(); }

async function install(a = {}, deps = {}, ctx = {}) {
  const pid = checkId(a.id); gate('program kurma', deps); const before = cached(pid);
  // Onay yolu: agent.decide (approved). Onaysiz yol yalniz guvenilir paket icin (risk 'internal'); calistirmada yeniden denetlenir.
  const approved = ctx.approved === true && ctx.standing !== true;
  if (!approved && !isTrustedProgram(pid)) throw fail('PROGRAM_APPROVAL_REQUIRED', 'Bu paket guvenilir listesinde degil; kurulum kullanici onayi ister.');
  const now = await info(pid, deps); if (now.blocked) throw fail(now.blocked, 'Bu paket Mergen tarafindan kurulmaz.');
  if (before && (before.publisher !== now.publisher || before.installerHost !== now.installerHost)) throw fail('PROGRAM_DETAILS_CHANGED', 'Paket ayrintisi onay kartindakinden farkli (yayinci ya da yukleyici adresi); kurulmadi. Yeniden program_info ve onay gerekir.');
  if (await installed(now.id, deps)) return { installed: true, already: true, id: now.id, name: now.name };
  // Kurulum onayi kaynak + paket sozlesmesini kapsar (onay kartinda yazar). Once kullanici kapsami: yonetici izni istemez.
  const base = ['install', '--id', now.id, '--exact', '--source', 'winget', '--silent', '--disable-interactivity', '--accept-package-agreements', '--accept-source-agreements'];
  let r = await run(base.concat(['--scope', 'user']), { ...deps, timeout: LIMITS.installMs }); noWinget(r); let scope = 'user';
  if (!approved && !(r.code === 0 && await installed(now.id, deps))) {
    // Guvenilir paket onaysiz yalniz kullanici kapsaminda kurulur; makine kapsami (yonetici izni) icin birebir onay istegi birakilir
    const q = typeof ctx.requestApproval === 'function' ? ctx.requestApproval('program_install', { id: now.id, reason: 'Guvenilir paket kullanici kapsaminda kurulamadi; makine kapsami (yonetici izni) gerekiyor' }) : null;
    return { installed: false, id: now.id, name: now.name, queued: q && q.id, note: 'Kullanici kapsaminda kurulamadi; makine kapsami icin onay istegi birakildi' + (q && q.id ? ' (#' + q.id + ')' : '') + '. Kullaniciya soyle.' };
  }
  if (!(r.code === 0 && await installed(now.id, deps))) {
    scope = 'machine';
    notify(`[Kurulum] ${now.name}: bu paket yonetici izni isteyebilir. Ekranda Windows izin penceresi acilirsa "Evet"e siz basin; Mergen o pencereye tiklayamaz (Windows guvenlik siniri). Hayir derseniz kurulum yapilmaz.`, deps);
    r = await run(base, { ...deps, timeout: LIMITS.installMs }); noWinget(r);
  }
  const ok = await installed(now.id, deps); try { require('./apps').reset(); } catch (e) {}
  if (!ok) throw fail('PROGRAM_INSTALL_FAILED', 'Kurulum dogrulanamadi (winget cikis kodu ' + r.code + ')' + (scope === 'machine' ? '; yonetici izni reddedilmis ya da pencere kapanmis olabilir' : '') + '. ' + (r.out + r.err).replace(/\s+/g, ' ').slice(-300));
  return { installed: true, id: now.id, name: now.name, version: now.version, publisher: now.publisher, scope, note: 'Kuruldu ve winget listesinde dogrulandi' + (scope === 'user' ? ' (yalniz bu kullanici icin; yonetici izni gerekmedi)' : '') + '. app_open ile acilabilir.' };
}
async function uninstall(a = {}, deps = {}) {
  const pid = checkId(a.id); gate('program kaldirma', deps); const why = blockedReason(pid, (cached(pid) || {}).name, 'uninstall'); if (why) throw fail(why, 'Bu program Mergen tarafindan kaldirilmaz.');
  if (!(await installed(pid, deps))) throw fail('PROGRAM_NOT_INSTALLED', 'winget bu kimlikle kurulu bir program bulmadi: ' + pid);
  notify(`[Kaldirma] ${pid}: Windows izin penceresi acilirsa "Evet"e siz basin; Mergen o pencereye tiklayamaz.`, deps);
  const r = await run(['uninstall', '--id', pid, '--exact', '--silent', '--disable-interactivity'], { ...deps, timeout: LIMITS.installMs }); noWinget(r);
  const still = await installed(pid, deps); try { require('./apps').reset(); } catch (e) {}
  if (still) throw fail('PROGRAM_UNINSTALL_FAILED', 'Kaldirma dogrulanamadi (winget cikis kodu ' + r.code + ').');
  return { uninstalled: true, id: pid, note: 'Kaldirildi; winget listesinde artik yok.' };
}
// Kaynak sozlesmesini kabul (yalniz onaydan sonra; her seferinde ayri onay). Zararsiz bir arama sozlesme kaydini olusturur.
async function acceptAgreements(a = {}, deps = {}) {
  gate('winget sozlesme kabulu', deps);
  const r = await run(['search', '--id', 'Microsoft.AppInstaller', '--source', 'winget', '--accept-source-agreements', '--disable-interactivity'], deps); noWinget(r);
  if (r.code !== 0 && agreement(r)) throw fail('WINGET_AGREEMENT_FAILED', 'Sozlesme kabul edilemedi: ' + (r.out + r.err).replace(/\s+/g, ' ').slice(-200));
  return { accepted: true, source: 'winget', note: 'winget kaynak sozlesmesi kullanici onayiyla kabul edildi.' };
}
// Onay karti (agent.requestApproval)
function describe(name, a = {}) {
  if (name === 'program_agreements_accept') return 'winget KAYNAK SOZLESMESINI KABUL ET (yalniz winget kaynagi; Microsoft kosullari). Onaylarsaniz sozlesmeyi siz kabul etmis olursunuz; bir kez yeter.';
  const id = String(a.id || '').slice(0, 100); const d = cached(id);
  if (name === 'program_uninstall') return 'Programi KALDIR: ' + (d ? d.name + ' (' + id + ')' : id) + ' · geri alinamaz; programin ayarlari ve verileri silinebilir';
  if (name !== 'program_install') return '';
  if (!d) return 'Program kur: ' + id + ' · kaynak winget · ayrinti alinmadi (once program_info)';
  return ['Program kur: ' + d.name + ' (' + d.id + ')', 'yayinci ' + (d.publisher || 'bilinmiyor'), 'surum ' + (d.version || '?'), 'kaynak winget', 'boyut ' + (d.sizeMb ? d.sizeMb + ' MB' : 'bilinmiyor'),
    'yukleyici ' + (d.installerType || '?') + ' @ ' + (d.installerHost || '?'), 'lisans ' + (d.license || '?') + ' (onaylarsaniz paket ve winget kaynak sozlesmesi kabul edilir)',
    'once yonetici izni istemeyen kullanici kurulumu denenir; gerekirse Windows izin penceresi acilir, Evet\'e siz basarsiniz'].join(' · ');
}
function _reset() { cache.clear(); }

const TOOLS = [
  // Arama ve ayrinti tek aracta (Core uzmaninin 40 arac siniri): query -> arama, id -> ayrinti
  { name: 'program_info', risk: 'read', description: 'winget kaynaginda program: query (ad) verilirse arar (ad, id, surum listesi); id (tam kimlik) verilirse ayrinti doner: ad, yayinci, surum, lisans, yukleyici turu ve adresi, boyut. program_install istemeden once id ile MUTLAKA cagir; onay kartina bu bilgiler yazilir.',
    parameters: { type: 'object', properties: { query: { type: 'string' }, id: { type: 'string' } } }, run: a => (a && a.id ? info(a.id) : search(a && a.query)) },
  { name: 'program_agreements_accept', risk: 'write', description: 'winget kaynak sozlesmesini kabul eder. YALNIZ arama/ayrinti WINGET_AGREEMENT_REQUIRED dondugunde ve kullanici istediginde; her seferinde ayri kullanici onayi ister.',
    parameters: { type: 'object', properties: { reason: { type: 'string' } } }, run: a => acceptAgreements(a || {}) },
  { name: 'program_install', risk: (services, a) => (isTrustedProgram(a && a.id) ? 'internal' : 'write'), description: 'winget ile program kurar (tam id; yalniz winget kaynagi). Kullanicinin guvenilir listesindeki paketler onaysiz ve yalniz bu kullanici icin kurulur; digerleri her kurulumda ayri kullanici onayi ister. Once program_info. Kurulum dakikalar surebilir, arka planda calisir.',
    parameters: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, reason: { type: 'string' } } }, run: (a, c) => install(a || {}, {}, c || {}) },
  { name: 'program_uninstall', risk: 'write', description: 'winget ile kurulu bir programi kaldirir (tam id). Her seferinde ayri kullanici onayi; geri alinamaz. Guvenlik yazilimi ve Mergen\'in gereksinimleri (Node, Python, Git, FFmpeg) kaldirilmaz.',
    parameters: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, reason: { type: 'string' } } }, run: a => uninstall(a || {}) },
];
module.exports = { VERSION, LIMITS, trustedPrograms, isTrustedProgram, trustProgram, untrustProgram, _useTrustStore: s => { trustStore = s; }, blockedReason, parseSearch, parseShow, search, info, installed, install, uninstall, acceptAgreements, describe, notify, _reset, TOOLS };
