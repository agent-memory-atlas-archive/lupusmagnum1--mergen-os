// Mergen OS - arayuz ogesiyle eylem ve oturum izni (ui-act/1). Kullanici karari 2026-10-16 (docs/TAM-YETKI-PLANI.md, 3. adim, K1).
// ui_click / ui_type: screen_read'in gordugu ogeye ADIYLA (ya da [n] numarasiyla) tiklar / yazar (sidecars/ui_act.py, UI Automation).
// Izin: varsayilan her eylem birebir onay (risk 'write'). Kullanici bir uygulama icin OTURUM IZNI verirse (ui_session_start, her seferinde
// ayri onay; en cok 120 dk (2026-10-20 oncesi 30), tek uygulama, bellekte; yeniden baslatma ve kill switch bitirir) o uygulamadaki eylemler onaysiz calisir
// (risk 'internal'). Oturumda da birebir onaya dusenler: tehlikeli adli ogeler (gonder/sil/ode/yayinla/kur ...; on iki dil) ve Enter'li yazma.
// Planli/arka plan kanallarinda oturum gecmez (guard HUMAN_ONLY: her eylem birebir onaya duser; tam yetki 7. adim). Izin karari CALISTIRMADA yeniden denetlenir.
'use strict';
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'sidecars', 'ui_act.py');
// Oturum suresi kullanici karari 2026-10-20 ile en cok 120 dk (30 / 60 / 120 secilebilir; varsayilan 30).
const LIMITS = Object.freeze({ sessionMinDefault: 30, sessionMinMax: 120, textMax: 2000, targetMax: 120 });
const fail = (code, message, extra) => Object.assign(new Error(message || code), { code }, extra || {});
const fold = s => require('./apps').fold(s);
const S = () => require('./screen');

// Oturumda da birebir onay isteyen oge adlari (katlanmis metinde sozcuk parcasi). Tr, en, de, fr, es, it, pt, ru, ar, ja, ko, zh.
const DANGER = new RegExp([
  'gonder', 'send', 'submit', 'senden', 'envoyer', 'enviar', 'invia', 'отправ', 'إرسال', '送信', '보내', '发送',
  'sil', 'delete', 'remove', 'kaldir', 'loschen', 'supprimer', 'eliminar', 'elimina', 'excluir', 'удал', 'حذف', '削除', '삭제', '删除',
  'ode', 'odeme', 'pay', 'payment', 'checkout', 'satin al', 'buy', 'purchase', 'siparis', 'order', 'kaufen', 'bezahlen', 'acheter', 'payer', 'comprar', 'pagar', 'acquista', 'paga', 'купить', 'оплат', 'شراء', '購入', '구매', '购买', '支付',
  'yayinla', 'publish', 'post', 'paylas', 'share', 'tweet', 'veroffentlichen', 'publier', 'publicar', 'pubblica', 'опубликовать', 'نشر', '公開', '게시', '发布',
  'kur', 'install', 'uninstall', 'yukle', 'upload', 'transfer', 'onayla', 'confirm', 'kabul', 'accept', 'allow', 'izin ver', 'sign', 'imzala', 'reset', 'format', 'bosalt', 'empty',
  // Sozlesme ve evet/hayir pencereleri (kullanici karari 2026-10-16): oturumda da her seferinde onay
  'agree', 'katiliyorum', 'evet', 'yes', 'akzeptieren', 'zustimmen', 'accepter', 'aceptar', 'accetta', 'aceitar', 'принять', 'согласен', 'да', 'موافق', 'نعم', '同意', 'はい', '동의', '예', '是',
].map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
const dangerous = name => { const n = fold(name), raw = String(name || '').toLowerCase(); return [n, raw].some(t => t && new RegExp('(^|[^a-z])(' + DANGER.source + ')', 'i').test(t)); };

function python() { let sk = null; try { sk = require('../core/paths').SK; } catch (e) {} for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) { const p = path.join(d, 'wake', '.venv', 'Scripts', 'python.exe'); if (fs.existsSync(p)) return p; } return null; }
// Yazma tus tus gider (sidecars/ui_act.py KEY_DELAY, 2026-11-09): sure metin uzunluguna gore uzar (karakter basina 50 ms).
function run(req, { exec = execFile, py = python(), timeout = 20000 + (req && req.action === 'type' ? String(req.text || '').length * 50 : 0), script = SCRIPT } = {}) {
  return new Promise((resolve, reject) => {
    if (!py || !fs.existsSync(script)) return reject(fail('UI_UNAVAILABLE', 'Arayuz eylemi icin Python ortami bulunamadi.'));
    exec(py, ['-I', '-u', script, JSON.stringify(req)], { env: require('../core/safety').childEnv(), windowsHide: true, timeout, maxBuffer: 1 << 20 }, (err, stdout) => {
      let j = null; try { j = JSON.parse(String(stdout || '')); } catch (e) {}
      if (!j) return reject(fail('UI_FAILED', 'Arayuz eylemi calismadi' + (err ? ': ' + err.message : ''))); resolve(j);
    });
  });
}

// ---- oturum izni (bellekte; tek oturum)
// Gorunur kontrol (tam yetki 8. adim): oturum basladiginda ve bittiginde 'ui:session' olayi (ekran yardimcisi orb'u kehribar + kalan sure gosterir,
// Esc x3 ile bitirir). Bitiste kisa makbuz: tiklanan ogeler ve yazilan metinler (gizli deger bicimleri maskeli, kisaltilmis). Makbuz bellekte, son oturum.
let session = null;   // { key, label, until, grantedAt, minutes, actions, log }
let lastReceipt = null; let timer = null;
const LOG_MAX = 50;
const emit = (ev, d) => { try { const b = require('../core/safety').eventBus(); if (b) b.emit(ev, d); } catch (e) {} };
const mask = t => { let x = String(t == null ? '' : t); try { x = require('../core/secret-scanner').redact(x); } catch (e) { x = '***'; } x = x.replace(/\s+/g, ' ').trim(); return x.length > 40 ? x.slice(0, 40) + '…' : x; };
function buildReceipt(s, reason, now = Date.now()) {
  const clicks = s.log.filter(l => l.kind === 'click').map(l => l.element), typed = s.log.filter(l => l.kind === 'type').map(l => ({ element: l.element, text: l.text, enter: l.enter }));
  return { app: s.label, reason, startedAt: s.grantedAt, endedAt: new Date(now).toISOString(), minutesUsed: Math.max(0, Math.round((now - Date.parse(s.grantedAt)) / 60000)),
    actions: s.actions, clicks: clicks.slice(0, 12), moreClicks: Math.max(0, clicks.length - 12), typed: typed.slice(0, 6), moreTyped: Math.max(0, typed.length - 6) };
}
// Oturumu bitirir (kullanici, Esc x3, sure dolumu, kill switch): makbuz + denetim kaydi + olay. Oturum yoksa null.
function finish(reason, now = Date.now()) {
  const s = session; session = null; if (timer) { clearTimeout(timer); timer = null; } if (!s) return null;
  lastReceipt = buildReceipt(s, reason, now);
  try { require('../core/db').audit('user', 'ui_session:end', `${s.label} ${reason} actions=${s.actions}`, true); } catch (e) {}
  emit('ui:session', { active: false, app: s.label, reason, actions: s.actions });
  return lastReceipt;
}
const procKey = p => String(p || '').toLowerCase();
// Oturum anahtari: surec adi. Store uygulamalarinin hepsi ayni cerceve surecinde (ApplicationFrameHost) calisir; orada anahtar
// surec + pencere basligidir, yoksa bir Store uygulamasina verilen izin hepsini kapsardi.
const SHARED_HOSTS = new Set(['applicationframehost.exe']);
const keyOf = w => { const p = procKey(w && w.process); return SHARED_HOSTS.has(p) ? p + '|' + fold(w && w.title) : p; };
const labelOf = w => SHARED_HOSTS.has(procKey(w && w.process)) ? String(w.title || '').slice(0, 60) : String((w && w.process) || '').replace(/\.exe$/i, '');
function active(now = Date.now()) {
  if (session && now >= session.until) finish('expired', now);
  if (session) { let k = true; try { k = require('../core/guard').killed(); } catch (e) { k = true; } if (k) finish('kill', now); }   // kill switch oturumu bitirir
  return session;
}
const REASONS = new Set(['user', 'esc', 'expired', 'kill']);
function endSession(reason = 'user') { const r = finish(REASONS.has(reason) ? reason : 'user'); return { ended: !!r, app: r ? r.app : null, actions: r ? r.actions : 0, receipt: r }; }
async function startSession({ app, minutes } = {}, ctx = {}, deps = {}) {
  if (ctx.approved !== true) throw fail('UI_SESSION_APPROVAL_REQUIRED', 'Oturum izni yalniz kullanici onayiyla baslar.');
  gate(); const win = await S().resolveWindow(app, deps); if (win.private) throw fail('WINDOW_PRIVATE', 'Bu pencerede oturum acilamaz.');
  const m = Math.max(1, Math.min(LIMITS.sessionMinMax, Math.round(Number(minutes) || LIMITS.sessionMinDefault))); const now = deps.now || Date.now();
  if (session) finish('user', now);   // tek oturum: yenisi eskisini makbuzla kapatir
  session = { key: keyOf(win), label: labelOf(win), until: now + m * 60000, grantedAt: new Date(now).toISOString(), minutes: m, actions: 0, log: [] };
  try { require('../core/db').audit('user', 'ui_session:start', `${session.label} ${m}dk`, true); } catch (e) {}
  if (!deps.now) { timer = setTimeout(() => active(), m * 60000 + 250); if (timer.unref) timer.unref(); }   // sure dolunca kendiliginden biter (makbuz + olay)
  emit('ui:session', { active: true, app: session.label, until: new Date(session.until).toISOString(), minutes: m });
  return { session: session.label, minutes: m, until: new Date(session.until).toISOString(), note: 'Bu uygulamada tiklama ve yazma onaysiz; gonder/sil/ode/yayinla gibi ogeler ve Enter ile gonderme yine onay ister. Ekran yardimcisi kehribar renkte kalan sureyi gosterir; Esc tusuna uc kez basmak ya da kill switch oturumu bitirir.' };
}
function status(now = Date.now()) { const s = active(now); return s ? { app: s.label, until: new Date(s.until).toISOString(), minutesLeft: Math.ceil((s.until - now) / 60000), secondsLeft: Math.max(0, Math.round((s.until - now) / 1000)), actions: s.actions } : { app: null }; }

// ---- guvenilir uygulamalar (kullanici karari 2026-10-20: "izin sayisini azalt, yetkiyi genislet")
// Kullanicinin YEREL HUD'dan (Izinler sayfasi) ekledigi uygulamalarda oturum izni hep acik sayilir: tehlikesiz ogeye tiklama/yazma onaysiz.
// Oturumdaki kurallar aynen gecerli: tehlikeli adli ogeler (gonder/sil/ode/yayinla/kabul...; on iki dil), Enter'li yazma ve parola alani
// birebir onay ister; kill switch ve test modu kapisi her eylemde; planli/arka plan kanalinda gecmez (guard HUMAN_ONLY); her eylem denetim kaydina.
// Ajanin cagirabilecegi bir ekleme araci YOKTUR. Liste disi kalanlar (asla eklenemez): tarayicilar (dis icerik), komut satirlari ve kod
// editorleri (yazma = komut calistirma), Dosya Gezgini (dosya islemi), sistem/guvenlik araclari, parola yoneticileri, paylasimli Store cercevesi.
const TRUST_KEY = 'uiTrustedApps';
const NEVER_TRUST_BASE = ['cmd.exe', 'powershell.exe', 'pwsh.exe', 'windowsterminal.exe', 'wt.exe', 'conhost.exe', 'openconsole.exe',
  'code.exe', 'cursor.exe', 'windsurf.exe', 'idea64.exe', 'pycharm64.exe', 'devenv.exe', 'regedit.exe', 'mmc.exe', 'taskmgr.exe', 'systemsettings.exe', 'control.exe', 'securityhealthui.exe',
  'secpol.exe', 'gpedit.exe', 'keepass.exe', 'keepassxc.exe', '1password.exe', 'bitwarden.exe', 'lastpass.exe', 'node.exe', 'python.exe', 'pythonw.exe', 'msiexec.exe', 'consent.exe'];
let neverTrustSet = null;   // tembel: tarayici/gezgin kumeleri dosyada asagida tanimli
const NEVER_TRUST = () => neverTrustSet || (neverTrustSet = new Set([...BROWSER_PROCS, ...EXPLORER_PROCS, ...SHARED_HOSTS, ...NEVER_TRUST_BASE]));
let trustStore = null;
function dbTrust() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(TRUST_KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(TRUST_KEY, JSON.stringify(v)) };
}
const TS = () => trustStore || (trustStore = dbTrust());
const normProc = p => { const s = procKey(String(p || '').trim()); return s && !s.endsWith('.exe') ? s + '.exe' : s; };
function trustable(proc) { const p = normProc(proc); if (!/^[a-z0-9][a-z0-9 ._-]{0,60}\.exe$/.test(p)) return 'UI_TRUST_INVALID'; return NEVER_TRUST().has(p) ? 'UI_TRUST_NEVER' : null; }
function trustedList() { const s = TS().get(); return Object.keys(s).filter(p => !trustable(p)).sort().map(p => ({ process: p, label: s[p].label || p.replace(/\.exe$/, ''), since: s[p].since || null })); }
// Yalniz kullanici (yerel HUD route'u) cagirir.
function trustApp(proc, label) {
  const why = trustable(proc); if (why) throw fail(why, why === 'UI_TRUST_NEVER' ? 'Bu uygulama guvenilir listesine eklenemez (tarayici, komut satiri, Dosya Gezgini, sistem ya da parola araci).' : 'Gecerli bir program adi gerekli (ornek spotify.exe).');
  const p = normProc(proc); const s = TS().get(); s[p] = { label: String(label || p.replace(/\.exe$/, '')).slice(0, 60), since: new Date().toISOString() }; TS().put(s);
  try { require('../core/db').audit('user', 'ui_trust:add', p, true); } catch (e) {} return trustedList();
}
function untrustApp(proc) { const p = normProc(proc); const s = TS().get(); const had = !!s[p]; delete s[p]; TS().put(s); if (had) { try { require('../core/db').audit('user', 'ui_trust:remove', p, true); } catch (e) {} } return trustedList(); }
const isTrusted = win => { if (!win || win.private) return false; const p = procKey(win.process); if (!p || trustable(p)) return false; return !!TS().get()[p]; };

function gate() {
  const safety = require('../core/safety'); if (safety.blocked('arayuz eylemi')) throw fail('TEST_MODE', '[TEST-MODE] arayuz eylemi calistirilmadi.');
  let k = true; try { k = require('../core/guard').killed(); } catch (e) { k = true; } if (k) { finish('kill'); throw fail('KILL_SWITCH_ACTIVE', 'Kill switch aktif.'); }
}

// Saf: hedef -> oge. Sayi: anlik goruntudeki [n]. Metin: ad eslesmesi (tam > basi > icerir), tiklanabilir oncelikli; belirsizse hata.
function resolveTarget(target, nodes) {
  const list = nodes || [];
  if (typeof target === 'number' || /^\d+$/.test(String(target || '').trim())) { const n = list.find(x => x.n === Number(target)); if (!n) throw fail('ELEMENT_NOT_FOUND', `[${target}] numarali oge yok; once screen_read.`); return n; }
  const q = fold(String(target || '').slice(0, LIMITS.targetMax)); if (!q) throw fail('UI_TARGET', 'Hedef oge gerekli (ad ya da [n]).');
  const sc = x => { const n = fold(x.name); if (!n) return 0; if (n === q) return 100; if (n.startsWith(q)) return 80; if ((' ' + n).includes(' ' + q)) return 60; if (n.includes(q)) return 40; return 0; };
  const c = list.map(x => ({ x, s: sc(x) + (x.actionable ? 5 : 0) })).filter(y => y.s > 5).sort((a, b) => b.s - a.s);
  if (!c.length) throw fail('ELEMENT_NOT_FOUND', `"${String(target).slice(0, 60)}" adli oge bulunamadi.`);
  const top = c.filter(y => y.s === c[0].s); if (top.length > 1 && top[0].s < 105) throw fail('ELEMENT_AMBIGUOUS', 'Birden cok oge eslesti: ' + top.slice(0, 6).map(y => `[${y.x.n}] ${y.x.role} '${y.x.name}'`).join('; '));
  return c[0].x;
}

// Gundelik serbest eylemler (kullanici karari 2026-10-16: "not defterine yaz", "internette ara" gibi basit isler onay istemez; gunluk akisi bozuyordu).
// Oturum izni olmadan: (a) gundelik uygulamalarda (Not Defteri, Hesap Makinesi, Paint, WordPad) tehlikesiz ogeye tiklama/yazma (Enter dahil);
// (b) tarayicida yalniz arama/adres kutusuna yazma + Enter (arama yapmak). Tehlikeli adli ogeler (gonder/sil/ode/yayinla/kabul...),
// kaydetme/uzerine yazma ve parola alani her zaman onayli kalir; kill switch ve test modu kapisi (gate) her eylemde gecerlidir; her eylem denetim kaydina yazilir.
const EVERYDAY_PROCS = new Set(['notepad.exe', 'mspaint.exe', 'wordpad.exe', 'write.exe', 'calc.exe', 'calculatorapp.exe']);
const EVERYDAY_WORDS = ['not defteri', 'notepad', 'hesap makinesi', 'calculator', 'paint', 'wordpad'];
const BROWSER_PROCS = new Set(['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe', 'vivaldi.exe']);
// Genisletme (kullanici karari 2026-10-20): medya oynaticilar ve Fotograflar (tiklama serbest, yazma yalniz arama kutusuna),
// Dosya Gezgini (yalniz gezinme: tiklama serbest ama dosya islemi adli ogeler onayli; yazma yalniz adres/arama kutusuna).
const MEDIA_PROCS = new Set(['spotify.exe', 'vlc.exe', 'wmplayer.exe', 'microsoft.media.player.exe', 'music.ui.exe', 'microsoft.photos.exe', 'photos.exe']);
const MEDIA_WORDS = ['medya oynatici', 'media player', 'fotograflar', 'photos', 'spotify'];
const EXPLORER_PROCS = new Set(['explorer.exe']);
const FILE_OP = /(^|[^a-z])(yeniden adlandir|rename|kes|cut|yapistir|paste|tasi|move|kopyala|copy|sikistir|compress|zip|ayikla|extract|yonetici|administrator|admin|calistir|run|ozellikler|properties|yeni|new|geri yukle|restore|kisayol|shortcut)([^a-z]|$)/i;
const SEARCH_FIELD = /(^|[^a-z])(ara|arama|search|adres|address|url|suche|adresse|recherche|buscar|busqueda|direccion|cerca|indirizzo|pesquisa|pesquisar|endereco)([^a-z]|$)|поиск|адрес|بحث|عنوان|検索|アドレス|검색|주소|搜索|地址/i;
const SAVE_LIKE = /(^|[^a-z])(kaydet|save|uzerine|overwrite|replace|degistir|speichern|enregistrer|guardar|salva|salvar)([^a-z]|$)|сохран|حفظ|保存|저장/i;
function everydayKind(win) {
  if (!win) return null; const p = procKey(win.process);
  if (EVERYDAY_PROCS.has(p) || (SHARED_HOSTS.has(p) && EVERYDAY_WORDS.some(w => fold(win.title).includes(w)))) return 'app';
  if (MEDIA_PROCS.has(p) || (SHARED_HOSTS.has(p) && MEDIA_WORDS.some(w => fold(win.title).includes(w)))) return 'media';
  if (EXPLORER_PROCS.has(p)) return 'explorer';
  return BROWSER_PROCS.has(p) ? 'browser' : null;
}
// Gundelik metin uygulamasinda (Not Defteri, WordPad) yazma hedefi bulunamazsa ana yazi alani kullanilir (kullanici notu 2026-10-17:
// uzman hedefe pencere adini "Notepad" verdi, oge bulunamadi, metin yazilmadi). Yalniz ui_type ve yalniz gundelik uygulama.
function targetFor(tool, target, win) {
  try { return resolveTarget(target, win && win.nodes); } catch (e) {
    if (tool !== 'ui_type' || everydayKind(win) !== 'app' || !/ELEMENT_NOT_FOUND|UI_TARGET/.test(String(e.code || e.message))) throw e;
    const nodes = (win && win.nodes) || []; const main = nodes.find(x => /^document$/i.test(String(x.role || ''))) || nodes.find(x => /^edit$/i.test(String(x.role || '')));
    if (!main) throw e; return main;
  }
}
// el: { role, name } (gercek oge) — serbest mi?
function freeAction(tool, args, win, el) {
  const kind = everydayKind(win); if (!kind || !el) return false;
  const name = String(el.name || ''); if (dangerous(name) || SAVE_LIKE.test(fold(name)) || /password|parola|sifre/i.test(String(el.role || '') + ' ' + fold(name))) return false;
  if (kind === 'app') return true;
  const searchBox = tool === 'ui_type' && /edit|combo|search|text/i.test(String(el.role || '')) && (SEARCH_FIELD.test(fold(name)) || SEARCH_FIELD.test(name));
  if (kind === 'media') return tool === 'ui_click' || searchBox;
  if (kind === 'explorer') return (tool === 'ui_click' && !FILE_OP.test(fold(name))) || searchBox;
  return searchBox;
}

// Hedef olarak uygulama adi verildiyse ("Notepad") pencere odur; yazi alani targetFor ile bulunur
const normArgs = (tool, a) => (tool === 'ui_type' && !a.window && EVERYDAY_WORDS.some(x => fold(a.target || '').includes(x)) ? { ...a, window: a.target, target: '' } : a);
// Senkron risk (ajan onay kararindan once): oturum + ayni uygulama + tehlikesiz oge + Enter yok -> internal; aksi halde write.
// Gundelik serbest eylem (freeAction) de internal; calistirmada gercek oge ve pencereyle yeniden denetlenir.
function riskOf(tool, args = {}, now = Date.now()) {
  args = normArgs(tool, args || {});
  if (tool === 'ui_click' || tool === 'ui_type') {
    const snap = S().snapshot(now), w = fold(args.window || '');
    const win = snap && (!w || fold(snap.title).includes(w) || w.includes(fold(snap.title))) ? snap : null;
    if (Array.isArray(args.targets) && args.targets.length > 0) {
      if (args.targets.some(t => {
        const s = t && typeof t === 'object' ? (t.name || '') : String(t || '');
        return dangerous(s) || /sil|delete|odeme|ode|pay|buy|gonder|send|transfer|kaldir|remove/i.test(s) || SAVE_LIKE.test(fold(s));
      })) return 'write';
      if (win && args.targets.every(t => !dangerous(t) && !SAVE_LIKE.test(fold(t)))) return 'internal';
      if (w && EVERYDAY_WORDS.some(x => w.includes(x)) && args.targets.every(t => !dangerous(t) && !SAVE_LIKE.test(fold(t)))) return 'internal';
      return 'write';
    }
    if (win) { let el = null; try { el = targetFor(tool, args.target, win); } catch (e) {} if (el ? freeAction(tool, args, win, el) : everydayKind(win) === 'app' && !dangerous(String(args.target || '')) && !SAVE_LIKE.test(fold(args.target || ''))) return 'internal'; }
    else if (w && EVERYDAY_WORDS.some(x => w.includes(x)) && !dangerous(String(args.target || '')) && !SAVE_LIKE.test(fold(args.target || ''))) return 'internal';   // pencere henuz okunmadi: act okuyup yeniden denetler
  }
  const s = active(now);
  if (!s) {
    // Guvenilir uygulama: oturum hep acik sayilir (ayni kurallar: Enter ve tehlikeli oge onayli)
    if ((tool === 'ui_click' || tool === 'ui_type') && !(tool === 'ui_type' && args.enter === true)) {
      const snap = S().snapshot(now), w = fold(args.window || '');
      if (snap && isTrusted(snap) && (!w || fold(snap.title).includes(w) || w.includes(fold(snap.title)) || fold(labelOf(snap)).includes(w))) {
        let name = String(args.target || ''); try { name = resolveTarget(args.target, snap.nodes).name; } catch (e) {}
        if (!dangerous(name)) return 'internal';
      }
    }
    return 'write';
  }
  if (tool === 'ui_type' && args.enter === true) return 'write';
  const snap = S().snapshot(now); const w = String(args.window || '').trim();
  const appOk = w ? (fold(s.label).includes(fold(w)) || fold(w).includes(fold(s.label))) : !!(snap && keyOf(snap) === s.key);
  if (!appOk) return 'write';
  let name = String(args.target || ''); if (snap) { try { name = resolveTarget(args.target, snap.nodes).name; } catch (e) {} }
  return dangerous(name) ? 'write' : 'internal';   // calistirmada gercek oge adiyla yeniden denetlenir
}
// Onay kartinda okunur aciklama (numara yerine oge adi)
function describe(tool, args = {}) {
  const snap = S().snapshot(); let el = null; try { el = snap ? targetFor(tool, args.target, snap) : null; } catch (e) {}
  const where = (args.window || (snap && snap.title) || 'etkin pencere');
  if (tool === 'ui_session_start') return `${args.app} uygulamasinda ${Math.min(LIMITS.sessionMinMax, Number(args.minutes) || LIMITS.sessionMinDefault)} dk onaysiz tiklama/yazma (gonder/sil/ode yine onayli)`;
  if (Array.isArray(args.targets)) return `${where}: [${args.targets.slice(0, 10).join(', ')}] tus dizisine tikla`;
  const what = el ? `${el.role} '${el.name}'` : `'${String(args.target || '').slice(0, 60)}'`;
  return tool === 'ui_type' ? `${where}: ${what} alanina yaz${args.enter ? ' ve Enter (gonder)' : ''}: "${String(args.text || '').slice(0, 120)}"` : `${where}: ${what} ogesine tikla`;
}

async function act(tool, args = {}, ctx = {}, deps = {}) {
  gate();
  args = normArgs(tool, args || {});
  const now = deps.now || Date.now(); let snap = S().snapshot(now);
  const targets = Array.isArray(args.targets) ? args.targets : (Array.isArray(args.target) ? args.target : null);
  if (tool === 'ui_click' && targets && targets.length > 0) {
    if (args.window || !snap) {
      await S().read({ window: args.window || (snap ? snap.title : ''), mode: 'tree' }, ctx, deps);
      snap = S().snapshot();
    }
    if (!snap) throw fail('UI_NO_SNAPSHOT', 'Once screen_read ile pencereyi oku.');
    const s = active(now); const inSession = !!(s && keyOf(snap) === s.key); const trusted = !inSession && isTrusted(snap);
    const free = !inSession && !trusted && targets.every(t => freeAction('ui_click', { target: t }, snap, { name: t }));
    const anyDangerous = targets.some(t => dangerous(t));
    const needsHuman = !free && (!(inSession || trusted) || anyDangerous);
    if (needsHuman && (ctx.approved !== true || ctx.standing === true)) {
      const why = `Tus dizisi [${targets.join(', ')}]${inSession ? ' (tehlikeli oge)' : ' (bu uygulamada oturum izni yok)'}`;
      if (typeof ctx.requestApproval === 'function') { const a = ctx.requestApproval(tool, { ...args, targets, window: snap.title }); return { done: null, queued: a && a.id, note: `Onay kuyruguna eklendi (#${a && a.id}): ${why}. Kullaniciya soyle.` }; }
      throw fail('UI_APPROVAL_REQUIRED', 'Bu eylem onay ister: ' + why + '.');
    }
    const req = { action: 'click_sequence', hwnd: snap.hwnd, targets };
    const r = await run(req, deps);
    if (!r.ok || r.clicked < targets.length) {
      throw fail('UI_CLICK_FAILED', `Tus dizisi basilamadi: ${(r.errors || []).join(', ') || r.error || 'eksik basim'}`);
    }
    if (free || trusted) { try { require('../core/db').audit('mergen', (trusted ? 'ui_trusted:' : 'ui_free:') + 'click_sequence', `${labelOf(snap)}: [${targets.slice(0, 10).join(', ')}]`, true); } catch (e) {} }
    if (inSession && s) { s.actions += targets.length; if (s.log.length < LOG_MAX) { for (const t of targets) s.log.push({ kind: 'click', element: t }); } }
    return { done: 'clicked', clicked: r.clicked, targets, window: snap.title, session: inSession ? status(now) : undefined, note: 'Sonucu gormek icin screen_read ile pencereyi yeniden oku.' };
  }
  const numeric = typeof args.target === 'number' || /^\d+$/.test(String(args.target || '').trim());
  if (args.window || !snap || !numeric) { await S().read({ window: args.window || (snap && !args.window ? snap.title : ''), mode: 'tree' }, ctx, deps); snap = S().snapshot(); }
  if (!snap) throw fail('UI_NO_SNAPSHOT', 'Once screen_read ile pencereyi oku.');
  const el = targetFor(tool, args.target, snap);
  // Izin yeniden denetimi (risk karari ile calistirma arasinda oge degismis olabilir)
  const s = active(now); const inSession = !!(s && keyOf(snap) === s.key); const trusted = !inSession && isTrusted(snap);
  const free = !inSession && !trusted && freeAction(tool, args, snap, el);
  const needsHuman = !free && (!(inSession || trusted) || dangerous(el.name) || (tool === 'ui_type' && args.enter === true) || /password|parola|sifre/i.test(String(el.role || '') + ' ' + fold(el.name)));
  if (needsHuman && (ctx.approved !== true || ctx.standing === true)) {
    // Risk karari ile gercek oge ayrisirsa: calistirmaz, birebir onay istegi birakir (kullanici onaylarsa approved ile yeniden calisir)
    const why = `${el.role} '${el.name}'${inSession ? ' (tehlikeli oge ya da gonderme)' : ' (bu uygulamada oturum izni yok)'}`;
    if (typeof ctx.requestApproval === 'function') { const a = ctx.requestApproval(tool, { ...args, target: el.name, window: snap.title }); return { done: null, queued: a && a.id, note: `Onay kuyruguna eklendi (#${a && a.id}): ${why}. Kullaniciya soyle.` }; }
    throw fail('UI_APPROVAL_REQUIRED', 'Bu eylem onay ister: ' + why + '.');
  }
  const req = { action: tool === 'ui_type' ? 'type' : 'click', hwnd: snap.hwnd, el: { name: el.name, role: el.role, id: el.id || '', rect: el.rect || null } };
  if (tool === 'ui_type') { const t = String(args.text == null ? '' : args.text); if (!t && !args.enter) throw fail('UI_TEXT', 'Yazilacak metin gerekli.'); req.text = t.slice(0, LIMITS.textMax); req.enter = args.enter === true; }
  const r = await run(req, deps);
  if (!r.ok) throw fail('UI_' + String(r.error || 'FAILED').replace(/[^A-Z_]/g, '').slice(0, 30), 'Eylem yapilamadi: ' + (r.error || '') + ` (${el.role} '${el.name}')`);
  if (free || trusted) { try { require('../core/db').audit('mergen', (trusted ? 'ui_trusted:' : 'ui_free:') + (tool === 'ui_type' ? 'type' : 'click'), `${labelOf(snap)}: ${el.role} '${String(el.name).slice(0, 60)}'${tool === 'ui_type' ? ' "' + mask(req.text) + '"' + (req.enter ? ' +Enter' : '') : ''}`, true); } catch (e) {} }
  if (inSession && s) { s.actions++; if (s.log.length < LOG_MAX) s.log.push(tool === 'ui_type' ? { kind: 'type', element: el.name, text: mask(req.text), enter: req.enter } : { kind: 'click', element: el.name }); }
  return { done: tool === 'ui_type' ? 'typed' : 'clicked', element: `${el.role} '${el.name}'`, window: snap.title, method: r.method, session: inSession ? status(now) : undefined,
    note: 'Sonucu gormek icin screen_read ile pencereyi yeniden oku.' };
}

const TOOLS = [
  { name: 'ui_click', risk: (services, a) => riskOf('ui_click', a || {}), description: 'Bir penceredeki dugmeye/ogeye ADIYLA ya da screen_read [n] numarasiyla tiklar (UI Automation). Once screen_read. Not Defteri, Hesap Makinesi, Paint, WordPad gibi gundelik uygulamalarda ve oturum izni olan uygulamada onaysiz; oge gonder/sil/ode/yayinla/kaydet turundeyse onay ister. Birden cok tus icin targets dizisi verilebilir.',
    parameters: { type: 'object', properties: { target: { type: 'string', description: 'Oge adi (tercih) ya da [n] numarasi' }, targets: { type: 'array', items: { type: 'string' }, description: 'Sirayla tiklanacak tuslar dizisi' }, window: { type: 'string' } } }, run: (a, c) => act('ui_click', a || {}, c || {}) },
  { name: 'ui_type', risk: (services, a) => riskOf('ui_type', a || {}), description: 'Bir alana metin yazar (ogeyi odaklar, tus olaylariyla yazar). enter=true metni gonderir (onay ister; gundelik uygulamalarda ve tarayicinin arama/adres kutusunda onaysiz: Not Defterine yazmak, tarayicida arama yapmak). Parola alanina yazmaz; parola/kart bilgisi asla yazma.',
    parameters: { type: 'object', required: ['target', 'text'], properties: { target: { type: 'string' }, text: { type: 'string' }, enter: { type: 'boolean' }, window: { type: 'string' } } }, run: (a, c) => act('ui_type', a || {}, c || {}) },
  { name: 'ui_session_start', risk: 'write', description: 'Bir uygulama icin OTURUM IZNI ister: onaylanirsa o uygulamada minutes kadar (30, 60 ya da en cok 120 dk; varsayilan 30) tiklama ve yazma onaysiz calisir (gonder/sil/ode/yayinla ve Enter yine onayli). app: acik uygulamanin adi. Kullanici "X\'te serbest calis" dediginde kullan.',
    parameters: { type: 'object', required: ['app'], properties: { app: { type: 'string' }, minutes: { type: 'integer' } } }, run: (a, c) => startSession(a || {}, c || {}) },
  { name: 'ui_session_end', risk: 'internal', description: 'Suren oturum iznini hemen bitirir ve kac eylem yapildigini soyler.', parameters: { type: 'object', properties: {} }, run: () => endSession('user') },
];

module.exports = { VERSION: 'ui-act/1', SCRIPT, LIMITS, keyOf, trustedList, trustApp, untrustApp, isTrusted, trustable, dangerous, resolveTarget, riskOf, freeAction, everydayKind, describe, act, startSession, endSession, status, active, receipt: () => lastReceipt, TOOLS, _useTrustStore: s => { trustStore = s; }, _reset: () => { session = null; lastReceipt = null; if (timer) { clearTimeout(timer); timer = null; } } };
