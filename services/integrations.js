// Mergen OS - Calisma araclari baglanti katmani (F2).
// Veri yollari:
//  - Gmail, Google Calendar, Google Drive: YEREL workspace-mcp (veri yalnizca bu bilgisayar <-> Google API). Composio KULLANILMAZ.
//  - Notion, GitHub, Slack: Composio oturumu (MCP). Yalnizca bu uc toolkit; diger her Composio araci yasak.
//  - Gmail (Composio, 'gmailcx'): kullanici karari 2026-10-18 - yerel Google izni (invalid_scope) yerine; e-posta icerigi Composio bulutundan
//    gecer (kullanici kabul etti). Okuma serbest, gonderme/yanit/taslak onayli; silme, iletme, filtre, ayar araclari yok.
//  - Google Takvim ('gcalcx') ve Google Drive ('gdrivecx') Composio uzerinden: kullanici karari 2026-10-23 ("takvimi ve drive'i composio uzerinden ac").
//    Okuma serbest; etkinlik olusturma/guncelleme, klasor/dosya olusturma ve yukleme onayli; silme, cope atma, paylasim izni YOK. Diger Google toolkitleri yasak.
// Arac siniflari: read (serbest) | draft (yerel/taslak, onaysiz) | approval (her cagri kullanici onayina gider) | blocked (hic kaydedilmez).
// Bilinmeyen arac, bilinmeyen toolkit veya bilinmeyen baglayici eylemi -> blocked (fail-closed).
// Yerel profil (DB 'integrations' tablosu, secret icermez): enabled + seviye (readonly | draft | approval).
const { db, audit } = require('./core/db');
const MS = require('./core/module-status');
const safety = require('./core/safety');

db.exec(`CREATE TABLE IF NOT EXISTS integrations (service TEXT PRIMARY KEY, enabled INTEGER DEFAULT 1, level TEXT, last_sync TEXT, last_error TEXT, last_test TEXT, last_test_ok INTEGER, updated TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS integration_drafts (id INTEGER PRIMARY KEY, service TEXT, target TEXT, text TEXT, status TEXT DEFAULT 'draft', ts TEXT DEFAULT (datetime('now','localtime')));`);

const LEVELS = ['readonly', 'draft', 'approval'];
const CLASS_RISK = { read: 'read', draft: 'internal', approval: 'external' };
const LEVEL_ALLOWS = { readonly: ['read'], draft: ['read', 'draft'], approval: ['read', 'draft', 'approval'] };

const SERVICES = {
  gmail: { label: 'Gmail', provider: 'workspace', defaultLevel: 'approval',
    perms: { read: 'E-posta arama ve okuma', draft: 'Gmail taslagi olusturma (gonderilmez)', approval: 'Gonderme ve etiket degistirme' } },
  calendar: { label: 'Google Calendar (+Gorevler)', provider: 'workspace', defaultLevel: 'approval',
    perms: { read: 'Takvim ve gorev okuma', draft: '—', approval: 'Etkinlik/gorev olusturma, degistirme, silme' } },
  drive: { label: 'Google Drive', provider: 'workspace', defaultLevel: 'approval',
    perms: { read: 'Dosya arama ve icerik okuma', draft: '—', approval: 'Dosya olusturma/yukleme, donusturme' } },
  notion: { label: 'Notion', provider: 'composio', toolkit: 'NOTION', defaultLevel: 'approval',
    perms: { read: 'Sayfa ve veritabani okuma/arama', draft: '—', approval: 'Sayfa/veritabani olusturma ve guncelleme' } },
  github: { label: 'GitHub', provider: 'composio', toolkit: 'GITHUB', defaultLevel: 'approval',
    perms: { read: 'Repo, issue, PR okuma', draft: '—', approval: 'Issue/PR/yorum olusturma, merge, push' } },
  gmailcx: { label: 'Gmail (Composio)', provider: 'composio', toolkit: 'GMAIL', defaultLevel: 'approval',
    perms: { read: 'E-posta arama ve okuma (Composio bulutundan gecer)', draft: '—', approval: 'Gonderme, yanitlama ve Gmail taslagi' } },
  gcalcx: { label: 'Google Takvim (Composio)', provider: 'composio', toolkit: 'GOOGLECALENDAR', defaultLevel: 'approval',
    perms: { read: 'Etkinlik listeleme/arama, takvimler, bos saat (Composio bulutundan gecer)', draft: '—', approval: 'Etkinlik olusturma, guncelleme, hizli ekleme (silme yok)' } },
  gdrivecx: { label: 'Google Drive (Composio)', provider: 'composio', toolkit: 'GOOGLEDRIVE', defaultLevel: 'approval',
    perms: { read: 'Dosya/klasor arama, listeleme, ust veri, icerik okuma ve indirme (Composio bulutundan gecer)', draft: '—', approval: 'Klasor ve metin dosyasi olusturma, yukleme (silme, cope atma, paylasim yok)' } },
  slack: { label: 'Slack', provider: 'composio', toolkit: 'SLACK', defaultLevel: 'approval',
    perms: { read: 'Kanal ve mesaj okuma', draft: 'Yerel mesaj taslagi (Mergen icinde, gonderilmez)', approval: 'Mesaj gonderme, tepki, kanal islemleri' } },
  // Kullanici karari 2026-10-20: Composio kapsami sosyal platformlar ve populer uygulamalarla genisletildi (icerik Composio bulutundan gecer;
  // kullanici platform basina kabul etti). Varsayilan KAPALI (defaultEnabled:false): arac listesi kullanici "Bagla"ya basana kadar sismez;
  // Bagla servisi acar, oturumu yeniler, izin sayfasini acar (composio.link). DM okuma acik, gonderme onayli. Silme hicbirinde yok.
  // ownApp: Composio'nun yonetilen OAuth uygulamasi yok (X, TikTok; docs.composio.dev 2026-10-20) -> kullanicinin Composio'da kendi gelistirici
  // uygulamasiyla actigi auth config kimligi (ac_...) gerekir; yoksa servis oturuma girmez.
  instagram: { label: 'Instagram (Composio)', provider: 'composio', toolkit: 'INSTAGRAM', defaultLevel: 'approval', defaultEnabled: false,
    perms: { read: 'Profil, gonderi, yorum, istatistik ve DM okuma (Business/Creator hesap; Composio bulutundan gecer)', draft: '—', approval: 'Gonderi/karusel yayinlama, yoruma yanit, DM yanit' } },
  linkedin: { label: 'LinkedIn (Composio)', provider: 'composio', toolkit: 'LINKEDIN', defaultLevel: 'approval', defaultEnabled: false,
    perms: { read: 'Profil, gonderi icerigi ve paylasim istatistigi', draft: '—', approval: 'Gonderi ve yorum olusturma' } },
  facebook: { label: 'Facebook Sayfalari (Composio)', provider: 'composio', toolkit: 'FACEBOOK', defaultLevel: 'approval', defaultEnabled: false,
    perms: { read: 'Sayfa gonderileri, yorumlar, istatistik ve sayfa mesajlari', draft: '—', approval: 'Gonderi/fotograf paylasma, yorum, mesaj yanit' } },
  x: { label: 'X / Twitter (Composio, kendi uygulamanizla)', provider: 'composio', toolkit: 'TWITTER', defaultLevel: 'approval', defaultEnabled: false, ownApp: true,
    perms: { read: 'Profil, gonderiler, bahsetmeler, arama, istatistik ve DM okuma', draft: '—', approval: 'Gonderi paylasma, mevcut DM konusmasina yanit' } },
  tiktok: { label: 'TikTok (Composio, kendi uygulamanizla)', provider: 'composio', toolkit: 'TIKTOK', defaultLevel: 'approval', defaultEnabled: false, ownApp: true,
    perms: { read: 'Hesap bilgisi, istatistik, video listesi, yayin durumu', draft: '—', approval: 'Video yukleme/yayinlama, fotograf paylasma' } },
  reddit: { label: 'Reddit (Composio)', provider: 'composio', toolkit: 'REDDIT', defaultLevel: 'approval', defaultEnabled: false,
    perms: { read: 'Arama, gonderi, yorum, topluluk kurallari', draft: '—', approval: 'Gonderi ve yorum paylasma' } },
  pinterest: { label: 'Pinterest (Composio)', provider: 'composio', toolkit: 'PINTEREST', defaultLevel: 'approval', defaultEnabled: false,
    perms: { read: 'Profil, panolar, pinler, istatistik', draft: '—', approval: 'Pin olusturma' } },
  discord: { label: 'Discord (Composio)', provider: 'composio', toolkit: 'DISCORD', defaultLevel: 'approval', defaultEnabled: false,
    perms: { read: 'Hesap, sunucu listesi, bagli hesaplar (bu toolkit mesaj okuyamaz/gonderemez)', draft: '—', approval: '—' } },
  // Yukleme bilerek yok: video yayini yalniz Mergen'in kendi YouTube yayin kapisindan (koken kaydi, youtube_publish birebir onay)
  youtubecx: { label: 'YouTube (Composio)', provider: 'composio', toolkit: 'YOUTUBE', defaultLevel: 'approval', defaultEnabled: false,
    perms: { read: 'Kanal videolari, istatistik, analitik, yorumlar, arama', draft: '—', approval: 'Yoruma yanit' } },
};
// Composio'da kendi uygulamasiyla acilan auth config kimligi (gizli deger degil; bicim denetimli). Ad: COMPOSIO_AUTH_CONFIG_<TOOLKIT>
const AUTH_CONFIG_RE = /^ac_[A-Za-z0-9_-]{4,64}$/;
const authConfigName = svc => 'COMPOSIO_AUTH_CONFIG_' + SERVICES[svc].toolkit;
function authConfigOf(svc, env = process.env) { const def = SERVICES[svc]; if (!def || !def.ownApp) return null; const v = String((env && env[authConfigName(svc)]) || '').trim(); return AUTH_CONFIG_RE.test(v) ? v : null; }

// ---- Yerel workspace-mcp araclari: tam ad eslemesi (listede olmayan -> blocked)
const WORKSPACE_MAP = {
  search_gmail_messages: ['gmail', 'read'], get_gmail_message_content: ['gmail', 'read'], get_gmail_messages_content_batch: ['gmail', 'read'],
  get_gmail_thread_content: ['gmail', 'read'], list_gmail_labels: ['gmail', 'read'],
  draft_gmail_message: ['gmail', 'draft'], send_gmail_message: ['gmail', 'approval'], modify_gmail_message_labels: ['gmail', 'approval'],
  list_calendars: ['calendar', 'read'], get_events: ['calendar', 'read'], manage_event: ['calendar', 'approval'],
  list_task_lists: ['calendar', 'read'], list_tasks: ['calendar', 'read'], get_task: ['calendar', 'read'], manage_task: ['calendar', 'approval'],
  search_drive_files: ['drive', 'read'], get_drive_file_content: ['drive', 'read'], get_drive_shareable_link: ['drive', 'read'],
  create_drive_file: ['drive', 'approval'], import_to_google_doc: ['drive', 'approval'],
  // start_google_auth bilerek yok: OAuth yalnizca HUD > Baglantilar > Bagla + kullanici onayi ile
};

// ---- Composio araclari: TOOLKIT_FIIL_... bicimi. Fiil tablosunda olmayan -> blocked.
const READ_VERBS = new Set(['GET', 'LIST', 'SEARCH', 'FETCH', 'RETRIEVE', 'FIND', 'QUERY', 'READ', 'DESCRIBE', 'LOOKUP', 'COUNT']);
const APPROVAL_VERBS = new Set(['CREATE', 'UPDATE', 'ADD', 'SEND', 'POST', 'REPLY', 'EDIT', 'APPEND', 'INSERT', 'COMMENT', 'MERGE', 'PUSH', 'OPEN', 'CLOSE', 'SET', 'UPLOAD', 'PATCH', 'MOVE', 'RENAME', 'INVITE', 'SCHEDULE', 'STAR', 'PIN', 'REACT', 'DUPLICATE', 'COMMIT', 'PUBLISH']);
// DELETE, REMOVE, ARCHIVE, TRANSFER, REVOKE, LEAVE, KICK ve listede olmayan her fiil: blocked
// Fiili ilk sozcukten okunamayan katalog adlari (2026-10-20, X): acik sinif. Yalniz burada yazan tam ad etkilenir; yikici ipucu yine engeller.
const CLASS_OVERRIDE = { TWITTER_USER_LOOKUP_ME: 'read', TWITTER_RECENT_SEARCH: 'read', TWITTER_CREATION_OF_A_POST: 'approval',
  GOOGLECALENDAR_EVENTS_LIST: 'read', GOOGLECALENDAR_QUICK_ADD: 'approval', GOOGLEDRIVE_DOWNLOAD_FILE: 'read', GOOGLEDRIVE_PARSE_FILE: 'read', GOOGLEDRIVE_EXPORT_GOOGLE_WORKSPACE_FILE: 'read' };

function classifyComposio(slug, annotations = {}) {
  const S = String(slug || '').toUpperCase();
  const svc = Object.entries(SERVICES).find(([, v]) => v.provider === 'composio' && S.startsWith(v.toolkit + '_'));
  if (!svc) return null; // COMPOSIO_* meta araclari ve diger toolkitler yasak
  const verb = S.slice(svc[1].toolkit.length + 1).split('_')[0];
  let cls = CLASS_OVERRIDE[S] || (READ_VERBS.has(verb) ? 'read' : APPROVAL_VERBS.has(verb) ? 'approval' : null);
  if (!cls) return null;
  if (annotations.destructiveHint === true) return null;              // sunucu yikici diyorsa engelle
  if (cls === 'read' && annotations.readOnlyHint === false) cls = 'approval'; // daha kati olani sec
  return { service: svc[0], cls, risk: CLASS_RISK[cls] };
}
function classifyWorkspace(name) {
  const m = WORKSPACE_MAP[name]; if (!m) return null;
  return { service: m[0], cls: m[1], risk: CLASS_RISK[m[1]] };
}

// ---- Yerel profil
function row(service) { try { return db.prepare('SELECT * FROM integrations WHERE service=?').get(service) || null; } catch (e) { return null; } }
function profile(service) {
  const def = SERVICES[service]; if (!def) return null; const r = row(service);
  const level = r && LEVELS.includes(r.level) ? r.level : def.defaultLevel;
  return { enabled: r ? r.enabled !== 0 : def.defaultEnabled !== false, level, lastSync: r && r.last_sync, lastError: r && r.last_error, lastTest: r && r.last_test, lastTestOk: r ? !!r.last_test_ok : null };
}
function upsert(service, fields) {
  const cur = row(service) || { service, enabled: SERVICES[service].defaultEnabled === false ? 0 : 1, level: SERVICES[service].defaultLevel };
  const n = { ...cur, ...fields };
  db.prepare(`INSERT INTO integrations(service,enabled,level,last_sync,last_error,last_test,last_test_ok,updated) VALUES (?,?,?,?,?,?,?,datetime('now','localtime'))
    ON CONFLICT(service) DO UPDATE SET enabled=excluded.enabled, level=excluded.level, last_sync=excluded.last_sync, last_error=excluded.last_error, last_test=excluded.last_test, last_test_ok=excluded.last_test_ok, updated=excluded.updated`)
    .run(service, n.enabled ? 1 : 0, n.level, n.last_sync || null, n.last_error || null, n.last_test || null, n.last_test_ok ? 1 : 0);
}

// Hesap baglantisi dogrulandi mi? Yalnizca gercek hesap kontrolu sayilir:
//  - Composio: son "Baglantiyi test et" Composio'dan hesabin aktif oldugunu aldi (test() -> last_test_ok, hata yok).
//  - Google workspace-mcp: yerel sunucu testi hesabi dogrulamaz; bu surumde hesap dogrulama sinyali yok -> false.
// Arac listesinin yuklenmesi (last_sync) dogrulama SAYILMAZ.
function accountVerified(def, p) {
  if (!def || !p) return false;
  if (def.provider === 'composio') return !!(p.lastTest && p.lastTestOk === true && !p.lastError);
  return false;
}
// Hesap testi sonucunu yazar (test() ve baglantilar listesinin Composio yoklamasi ayni kaydi kullanir)
function markTested(service, ok, message) { upsert(service, { last_test: new Date().toISOString(), last_test_ok: !!ok, ...(ok ? { last_sync: new Date().toISOString(), last_error: null } : { last_error: String(message || 'Hesap bagli degil (OAuth gerekli).').slice(0, 200) }) }); }
// Bir arac kaydedilmeli mi? (servis acik + seviye bu sinifa izin veriyor)
function allowed(c) { if (!c) return false; const p = profile(c.service); return !!p && p.enabled && LEVEL_ALLOWS[p.level].includes(c.cls); }

// Arac kayit kancalari: workspace.js ve connectors.js ornek olmadan da cagirabilir (profil DB'den okunur)
const COUNTS = {};
const workspaceTool = name => { const c = classifyWorkspace(name); return allowed(c) ? c : null; };
// Composio araci yalnizca oturum allowlist'indeyse kaydedilir (backend fazlasini sunsa bile fail-closed)
const composioTool = (slug, annotations) => { const S = String(slug || '').toUpperCase(); if (!Object.values(COMPOSIO_ALLOWLIST).some(l => l.includes(S))) return null; const c = classifyComposio(slug, annotations); return allowed(c) ? c : null; };
// Engel nedeni (yalniz gosterim; karar composioTool'da). 2026-10-17: engellenen araclarin adlari ve nedeni Setup Center'da gorunsun.
const composioBlockReason = (slug, annotations = {}) => { const S = String(slug || '').toUpperCase(); if (S.startsWith('COMPOSIO_')) return 'COMPOSIO_META';
  if (!Object.values(COMPOSIO_ALLOWLIST).some(l => l.includes(S))) return 'NOT_IN_ALLOWLIST'; if (annotations && annotations.destructiveHint === true) return 'DESTRUCTIVE';
  const c = classifyComposio(slug, annotations); return !c ? 'VERB_NOT_ALLOWED' : allowed(c) ? null : 'LEVEL_OFF'; };
const composioToolkits = () => Object.entries(SERVICES).filter(([k, v]) => v.provider === 'composio' && profile(k).enabled).map(([, v]) => v.toolkit.toLowerCase());

// ---- Composio oturum kapsami: kucuk, acik arac allowlist'i (preload 'all' / direct_tools YOK).
// Neden: SDK `sessionPreset:'direct_tools'` verilince preload'u {tools:'all'} yapar; uc toolkit'in tum araclari 1000 sinirini asar
// ve Mergen'in arac basina risk siniflandirmasi icin gereksiz genis bir yuzey acar. Slug'lar Composio katalog adlaridir;
// katalogda yoksa Composio oturumu reddeder -> hata metninde adi gecen slug'in servisi cikarilip bir kez yeniden denenir (yalniz o servis
// 'degraded'); hangi servis oldugu anlasilmazsa modul 'degraded' kalir (fail-closed). Her arac yine classifyComposio + onay kuyrugundan gecer.
const COMPOSIO_ALLOWLIST = {
  notion: ['NOTION_SEARCH_NOTION_PAGE', 'NOTION_FETCH_DATA', 'NOTION_QUERY_DATABASE', 'NOTION_CREATE_NOTION_PAGE'],
  github: ['GITHUB_LIST_REPOSITORIES_FOR_THE_AUTHENTICATED_USER', 'GITHUB_GET_A_REPOSITORY', 'GITHUB_LIST_REPOSITORY_ISSUES', 'GITHUB_GET_AN_ISSUE', 'GITHUB_LIST_PULL_REQUESTS', 'GITHUB_GET_A_PULL_REQUEST', 'GITHUB_CREATE_AN_ISSUE_COMMENT'],
  gmailcx: ['GMAIL_FETCH_EMAILS', 'GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID', 'GMAIL_FETCH_MESSAGE_BY_THREAD_ID', 'GMAIL_LIST_LABELS', 'GMAIL_SEND_EMAIL', 'GMAIL_REPLY_TO_THREAD', 'GMAIL_CREATE_EMAIL_DRAFT'],
  // 2026-10-23 (kullanici karari; adlar docs.composio.dev toolkit sayfalarindan, ayni gun dogrulandi). Silme/cope/paylasim/ACL araclari bilerek yok.
  gcalcx: ['GOOGLECALENDAR_EVENTS_LIST', 'GOOGLECALENDAR_FIND_EVENT', 'GOOGLECALENDAR_LIST_CALENDARS', 'GOOGLECALENDAR_FIND_FREE_SLOTS', 'GOOGLECALENDAR_CREATE_EVENT', 'GOOGLECALENDAR_UPDATE_EVENT', 'GOOGLECALENDAR_QUICK_ADD'],
  gdrivecx: ['GOOGLEDRIVE_FIND_FILE', 'GOOGLEDRIVE_LIST_FILES', 'GOOGLEDRIVE_GET_FILE_METADATA', 'GOOGLEDRIVE_FIND_FOLDER', 'GOOGLEDRIVE_DOWNLOAD_FILE', 'GOOGLEDRIVE_PARSE_FILE', 'GOOGLEDRIVE_EXPORT_GOOGLE_WORKSPACE_FILE',
    'GOOGLEDRIVE_CREATE_FOLDER', 'GOOGLEDRIVE_CREATE_FILE_FROM_TEXT', 'GOOGLEDRIVE_UPLOAD_FILE'],
  slack: ['SLACK_LIST_ALL_CHANNELS', 'SLACK_FETCH_CONVERSATION_HISTORY', 'SLACK_SEARCH_MESSAGES', 'SLACK_SEND_MESSAGE'],
  // 2026-10-20 (kullanici karari; adlar docs.composio.dev toolkit sayfalarindan, ayni gun). Silme, takip/engelleme, toplu DM, yukleme disi yayin yok.
  instagram: ['INSTAGRAM_GET_USER_INFO', 'INSTAGRAM_GET_IG_USER_MEDIA', 'INSTAGRAM_GET_IG_MEDIA_COMMENTS', 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS', 'INSTAGRAM_GET_USER_INSIGHTS', 'INSTAGRAM_GET_POST_STATUS',
    'INSTAGRAM_LIST_ALL_CONVERSATIONS', 'INSTAGRAM_LIST_ALL_MESSAGES',
    'INSTAGRAM_CREATE_MEDIA_CONTAINER', 'INSTAGRAM_CREATE_CAROUSEL_CONTAINER', 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', 'INSTAGRAM_REPLY_TO_COMMENT', 'INSTAGRAM_SEND_TEXT_MESSAGE'],
  linkedin: ['LINKEDIN_GET_MY_INFO', 'LINKEDIN_GET_POST_CONTENT', 'LINKEDIN_GET_SHARE_STATS', 'LINKEDIN_CREATE_LINKED_IN_POST', 'LINKEDIN_CREATE_COMMENT_ON_POST'],
  facebook: ['FACEBOOK_LIST_MANAGED_PAGES', 'FACEBOOK_GET_PAGE_POSTS', 'FACEBOOK_GET_COMMENTS', 'FACEBOOK_GET_PAGE_INSIGHTS', 'FACEBOOK_GET_POST_INSIGHTS', 'FACEBOOK_GET_PAGE_CONVERSATIONS', 'FACEBOOK_GET_CONVERSATION_MESSAGES',
    'FACEBOOK_CREATE_POST', 'FACEBOOK_CREATE_PHOTO_POST', 'FACEBOOK_CREATE_COMMENT', 'FACEBOOK_SEND_MESSAGE'],
  x: ['TWITTER_USER_LOOKUP_ME', 'TWITTER_GET_USER_POSTS', 'TWITTER_GET_USER_MENTIONS', 'TWITTER_RECENT_SEARCH', 'TWITTER_GET_POST_ANALYTICS', 'TWITTER_GET_RECENT_DM_EVENTS',
    'TWITTER_CREATION_OF_A_POST', 'TWITTER_SEND_DM_TO_CONVERSATION'],
  tiktok: ['TIKTOK_QUERY_CREATOR_INFO', 'TIKTOK_GET_USER_STATS', 'TIKTOK_LIST_VIDEOS', 'TIKTOK_FETCH_PUBLISH_STATUS', 'TIKTOK_UPLOAD_VIDEO', 'TIKTOK_PUBLISH_VIDEO', 'TIKTOK_POST_PHOTO'],
  reddit: ['REDDIT_SEARCH_ACROSS_SUBREDDITS', 'REDDIT_RETRIEVE_REDDIT_POST', 'REDDIT_RETRIEVE_POST_COMMENTS', 'REDDIT_GET_R_TOP', 'REDDIT_GET_SUBREDDIT_RULES', 'REDDIT_CREATE_REDDIT_POST', 'REDDIT_POST_REDDIT_COMMENT'],
  pinterest: ['PINTEREST_GET_PROFILE', 'PINTEREST_LIST_BOARDS', 'PINTEREST_LIST_PINS', 'PINTEREST_GET_PIN_ANALYTICS', 'PINTEREST_GET_ACCOUNT_ANALYTICS', 'PINTEREST_CREATE_PIN'],
  discord: ['DISCORD_GET_MY_USER', 'DISCORD_LIST_MY_GUILDS', 'DISCORD_LIST_MY_CONNECTIONS'],
  youtubecx: ['YOUTUBE_LIST_CHANNEL_VIDEOS', 'YOUTUBE_GET_CHANNEL_STATISTICS', 'YOUTUBE_QUERY_ANALYTICS', 'YOUTUBE_LIST_COMMENT_THREADS', 'YOUTUBE_SEARCH_YOU_TUBE', 'YOUTUBE_CREATE_COMMENT_REPLY'],
};
const COMPOSIO_MAX_TOOLS = 113;   // 2026-10-23: Google Takvim (7) + Drive (10) -> 113
// eski: const COMPOSIO_MAX_TOOLS = 96;   // 2026-10-18: Gmail (7 arac) eklenince 20 -> 24; 2026-10-20: sosyal ve populer uygulamalar (65 arac) -> 96
const GOOGLE_TOOLKITS = /^(gmail|google|googlecalendar|googledrive|googledocs|googlesheets|googletasks|googlemeet|calendar|drive)/i;
const COMPOSIO_GOOGLE_OK = ['gmail', 'googlecalendar', 'googledrive'];   // kullanici karari 2026-10-18: Gmail; 2026-10-23: Takvim ve Drive da. Docs/Sheets/digerleri yasak

// Saf: verilen servis profillerinden Composio oturum yapilandirmasini uretir ve dogrular. Hata -> throw (fail-closed).
// profiles: { notion: {enabled, level}, ... }  (varsayilan: yerel DB profili)
// exclude: oturumdan cikarilacak servisler (Composio bir servisin slug'ini reddedince digerleri calismaya devam etsin; composio.start)
// env: kendi uygulamali servislerin (ownApp) auth config kimlikleri buradan okunur; kimlik yoksa o servis oturuma girmez.
function composioSessionConfig(profiles = null, exclude = [], env = process.env) {
  const prof = k => (profiles ? profiles[k] : profile(k)) || { enabled: false, level: 'readonly' };
  const toolkits = []; const tools = {}; const preload = []; const authConfigs = {};
  for (const [svc, list] of Object.entries(COMPOSIO_ALLOWLIST)) {
    const def = SERVICES[svc]; const p = prof(svc);
    if (!def || def.provider !== 'composio' || !p.enabled || exclude.includes(svc)) continue;
    const ac = def.ownApp ? authConfigOf(svc, env) : null; if (def.ownApp && !ac) continue;
    const allowedCls = LEVEL_ALLOWS[LEVELS.includes(p.level) ? p.level : 'readonly'];
    const slugs = list.filter(s => { const c = classifyComposio(s); return c && c.service === svc && allowedCls.includes(c.cls); });
    if (!slugs.length) continue;
    const tk = def.toolkit.toLowerCase(); toolkits.push(tk); tools[tk] = { enable: slugs }; preload.push(...slugs); if (ac) authConfigs[tk] = ac;
  }
  return validateComposioSessionConfig({ toolkits, tools, preload: { tools: preload }, ...(Object.keys(authConfigs).length ? { authConfigs } : {}), manageConnections: false, sandbox: { enable: false } });
}
function validateComposioSessionConfig(cfg) {
  const fail = m => { throw new Error('Composio oturum kapsami reddedildi: ' + m); };
  if (!cfg || typeof cfg !== 'object') fail('yapilandirma yok');
  if ('sessionPreset' in cfg) fail('sessionPreset kullanilamaz (direct_tools preload=all yapar)');
  if (!Array.isArray(cfg.toolkits) || !cfg.toolkits.length) fail('bos toolkit listesi');
  const known = Object.values(SERVICES).filter(v => v.provider === 'composio').map(v => v.toolkit.toLowerCase());
  for (const t of cfg.toolkits) { if (GOOGLE_TOOLKITS.test(t) && !COMPOSIO_GOOGLE_OK.includes(String(t))) fail('Google toolkitleri Composio uzerinden acilmaz: ' + t); if (!known.includes(String(t))) fail('izinsiz toolkit: ' + t); }
  const pre = cfg.preload && cfg.preload.tools;
  if (!Array.isArray(pre)) fail("preload.tools acik bir liste olmali ('all' yasak)");
  if (!pre.length) fail('bos arac listesi');
  if (pre.length > COMPOSIO_MAX_TOOLS) fail(`en fazla ${COMPOSIO_MAX_TOOLS} arac (${pre.length})`);
  for (const s of pre) { const c = classifyComposio(s); if (!c || !cfg.toolkits.includes(SERVICES[c.service].toolkit.toLowerCase())) fail('allowlist disi arac: ' + s); }
  for (const [tk, v] of Object.entries(cfg.tools || {})) { if (!cfg.toolkits.includes(tk) || !v || !Array.isArray(v.enable)) fail('arac filtresi gecersiz: ' + tk); if (v.enable.some(s => !pre.includes(s))) fail('filtre ve preload uyusmuyor: ' + tk); }
  if (cfg.authConfigs !== undefined) { if (!cfg.authConfigs || typeof cfg.authConfigs !== 'object') fail('authConfigs gecersiz');
    for (const [tk, ac] of Object.entries(cfg.authConfigs)) { const svc = Object.keys(SERVICES).find(k => SERVICES[k].provider === 'composio' && SERVICES[k].toolkit.toLowerCase() === tk);
      if (!svc || !SERVICES[svc].ownApp || !cfg.toolkits.includes(tk)) fail('authConfigs yalniz kendi uygulamali servislerde: ' + tk); if (!AUTH_CONFIG_RE.test(String(ac))) fail('auth config kimligi bicimi gecersiz: ' + tk); } }
  if (cfg.manageConnections !== false) fail('manageConnections false olmali');
  if (!cfg.sandbox || cfg.sandbox.enable !== false) fail('sandbox kapali olmali');
  return cfg;
}

class Integrations {
  constructor({ eventBus, services }) { this.eventBus = eventBus; this.services = services; this.counts = COUNTS; }
  log(m) { this.eventBus && this.eventBus.emit('system:log', { message: '[BAGLANTILAR] ' + m }); }

  // Arac kayit kancalari (connectors.js / workspace.js cagirir)

  status(service) {
    const def = SERVICES[service]; const p = profile(service); const svc = this.services || {};
    const base = { lastSync: p.lastSync, lastError: p.lastError };
    const perms = def.perms; const lvl = p.level;
    // Veri yolu ve saglik (Faz 4): verinin nereden gectigi ve son testin sonucu acikca gosterilir
    const dataPath = def.provider === 'workspace' ? 'Bu bilgisayar <-> Google API (yerel workspace-mcp; Composio uzerinden gecmez)' : 'Bu bilgisayar -> Composio bulutu -> ' + def.label;
    const health = p.lastTest ? (p.lastTestOk ? 'ok' : 'error') : 'untested';
    const extra = { provider: def.provider === 'workspace' ? 'Yerel workspace-mcp (Google API)' : 'Composio', dataPath, health, level: lvl, perms, tools: this.counts[service] || 0, lastTest: p.lastTest, lastTestOk: p.lastTestOk };
    if (!p.enabled) return { ...MS.status(service, def.label, 'disabled', { ...base, detail: row(service) ? 'Yerel olarak kapatildi.' : 'Henuz acilmadi (varsayilan kapali).', nextStep: row(service) ? 'Acmak icin "Etkinlestir".' : 'Setup Center > Baglantilar > "Bagla" servisi acar ve izin sayfasini acar.' }), ...extra };
    if (def.ownApp && !authConfigOf(service)) return { ...MS.status(service, def.label, 'unconfigured', { ...base, detail: 'Composio bu platform icin hazir izin uygulamasi sunmuyor; kendi gelistirici uygulamanizla acilmis auth config kimligi gerekli.', nextStep: `Composio > Auth Configs > ${def.toolkit} icin kendi istemci kimliginizle bir auth config olusturun; kimligini (ac_...) Setup Center > Baglantilar satirina girin (${authConfigName(service)}).` }), ...extra };
    // Durum tek kuralla (module-status.connectionState): arac listesi yuklu olmasi hesap baglantisi demek DEGILDIR.
    // Bagli durumlar (connected-readonly / draft-only / approval-required) yalnizca gercek hesap dogrulamasiyla gosterilir.
    const verified = accountVerified(def, p);
    const mk = (state, opts = {}) => ({ ...MS.status(service, def.label, state, { ...base, verified, ...opts }), ...extra, accountVerified: verified });
    if (def.provider === 'workspace') {
      const W = svc.workspace; const st = W && W.status ? W.status() : { state: 'yok' };
      if (!st.installed) return mk('unconfigured', { detail: 'workspace-mcp kurulu degil.', nextStep: 'skills/workspace altina google_workspace_mcp kurulmali (kurulum betigi).' });
      if (!st.configured) return mk('unconfigured', { detail: 'Google OAuth istemcisi (Desktop app) yok.', nextStep: 'Kurulum > Google OAuth istemci kimligi ve sirri kasaya kaydedilmeli; sonra "Bagla" (onay ister).' });
      if (st.state === 'error') return mk('degraded', { detail: 'Yerel workspace-mcp sunucusu hata verdi.', nextStep: 'Loglari inceleyin; Mergen yeniden baslatilinca tekrar denenir.' });
      if (st.state !== 'ready') return mk('unconfigured', { detail: 'Yerel sunucu durumu: ' + st.state, nextStep: 'Mergen yeniden baslatilinca sunucu acilir; Google hesabi icin "Bagla".' });
      const state = MS.connectionState({ enabled: true, configured: true, available: !!this.counts[service], verified, level: lvl });
      return mk(state, state === 'available'
        ? { detail: `Yerel sunucu hazir, ${this.counts[service]} arac politika olarak yuklu. Google hesap baglantisi dogrulanmadi.`, nextStep: 'Hesap icin "Bagla" (kullanici onayi ister). Yerel sunucu testi hesabi dogrulamaz.' }
        : state === 'unconfigured' ? { detail: 'Yerel sunucu hazir ama bu servis icin arac yok.' } : { detail: 'Hesap baglantisi dogrulandi.' });
    }
    const C = svc.composio;
    if (!process.env.COMPOSIO_API_KEY) return mk('unconfigured', { detail: 'Composio API anahtari yok.', nextStep: 'composio.dev hesabi > API anahtari > Kurulum sayfasindan kasaya kaydedin (onay penceresi), sonra "Bagla".' });
    if (C && C.session && C.excluded && C.excluded[service]) return mk('degraded', { lastError: C.excluded[service], detail: 'Composio bu servisin arac adini reddetti; diger Composio servisleri calisiyor.', nextStep: 'Composio katalogundaki arac adlari degismis olabilir; hata metnini gelistiriciye iletin.' });
    if (C && !C.session && C.degraded) return mk('degraded', { lastError: C.err || base.lastError, detail: 'Composio oturumu baslatilamadi; Mergen diger modullerle calismaya devam ediyor.', nextStep: 'HUD > Baglantilar hatasini inceleyin; Mergen yeniden baslatilinca tekrar denenir.' });
    if (!C || !C.session) return mk('unconfigured', { lastError: (C && C.err) || base.lastError, detail: 'Composio oturumu hazir degil.', nextStep: 'Mergen yeniden baslatilinca oturum acilir.' });
    const state = MS.connectionState({ enabled: true, configured: true, available: !!this.counts[service], verified, level: lvl });
    if (state === 'unconfigured') return mk(state, { detail: 'Bu servis icin arac yuklenmedi.', nextStep: '"Bagla" (kullanici onayi ister).' });
    if (state === 'available') return mk(state, { detail: `${this.counts[service]} arac politika olarak yuklu (Composio oturumu hazir). Hesap baglantisi (OAuth) dogrulanmadi.`, nextStep: '"Bagla" (onay ister), sonra "Baglantiyi test et" hesabi dogrular.' });
    return mk(state, { detail: `Hesap baglantisi ${p.lastTest} tarihinde dogrulandi.` });
  }
  list() { return Object.keys(SERVICES).map(k => this.status(k)); }

  setLevel(service, level) { if (!SERVICES[service]) throw new Error('Bilinmeyen servis'); if (!LEVELS.includes(level)) throw new Error('Seviye: readonly | draft | approval'); upsert(service, { level }); audit('user', 'integration:level', service + ' ' + level); this.unregister(service); this.log(`${service} seviyesi: ${level} (yeniden baglaninca gecerli).`); return this.status(service); }
  setEnabled(service, on) { if (!SERVICES[service]) throw new Error('Bilinmeyen servis'); upsert(service, { enabled: !!on }); audit('user', 'integration:enabled', service + ' ' + !!on); if (!on) this.unregister(service); return this.status(service); }

  // Bu servisin araclarini bellekten kaldirir (hesap baglantisini Google/Composio tarafinda iptal ETMEZ)
  unregister(service) {
    const { tools, byName } = require('./core/tools'); let n = 0;
    for (const t of [...tools]) {
      const p = require('./core/tool-names').parse(t.name); const c = !p ? null : p.provider === 'workspace' ? classifyWorkspace(p.tool) : p.provider === 'composio' ? classifyComposio(p.tool) : null;
      if (c && c.service === service) { delete byName[t.name]; tools.splice(tools.indexOf(t), 1); n++; }
    }
    this.counts[service] = 0; return n;
  }
  disconnect(service) {
    this.setEnabled(service, false);
    if (SERVICES[service].provider === 'workspace' && Integrations.workspaceServices().every(s => !profile(s).enabled) && this.services.workspace) this.services.workspace.stop();
    this.log(`${service} baglantisi yerel olarak kesildi.`);
    return { ok: true, note: 'Araclar kaldirildi ve servis kapatildi. Hesap izni saglayici tarafinda hala gecerlidir; tamamen iptal icin Google/Composio hesap ayarlarindan uygulama erisimini kaldirin.' };
  }
  revokeLocal(service) {
    this.unregister(service);
    db.prepare('DELETE FROM integrations WHERE service=?').run(service);
    upsert(service, { enabled: false });
    let note = 'Yerel profil sifirlandi ve servis kapatildi.';
    if (SERVICES[service].provider === 'composio' && Object.keys(SERVICES).filter(k => SERVICES[k].provider === 'composio').every(k => !profile(k).enabled)) {
      try { db.prepare("DELETE FROM profile WHERE k='composio_session'").run(); note += ' Yerel Composio oturum kimligi silindi.'; } catch (e) {}
    }
    if (SERVICES[service].provider === 'workspace') note += ' Google kimlik dosyalari (data/google-creds) diskte duruyor; karantinaya almak icin onay kuyrugundaki istegi onaylayin.';
    audit('user', 'integration:revoke-local', service); this.log(`${service} yerel yapilandirmasi iptal edildi.`);
    return { ok: true, note };
  }

  // Kullanici tetikli, salt-okunur baglanti testi. Test modunda ag/surec yok.
  async test(service) {
    const def = SERVICES[service]; if (!def) throw new Error('Bilinmeyen servis');
    if (safety.TEST_MODE) return { ok: false, mode: 'test', message: '[TEST-MODE] Gercek baglanti testi yapilmadi. Durum: ' + this.status(service).state };
    let r;
    try {
      if (def.provider === 'workspace') {
        const W = this.services.workspace; if (!W || !W.client) r = { ok: false, message: 'Yerel workspace sunucusu hazir degil (' + (W ? W.state : 'yok') + ').' };
        else { const list = await W.client.tools(); r = { ok: true, message: `Yerel sunucu yanit verdi (${list.length} arac). Google hesabi yetkisi ilk okuma isteginde dogrulanir.` }; }
      } else {
        const C = this.services.composio; if (!process.env.COMPOSIO_API_KEY || !C || !C.session) r = { ok: false, message: 'Yapilandirilmamis: Composio anahtari/oturumu yok.' };
        else { const st = await C.status(); const app = (st.apps || []).find(a => a.slug === def.toolkit.toLowerCase()); r = { ok: !!(app && app.active), message: app && app.active ? 'Hesap bagli.' : 'Hesap bagli degil (OAuth gerekli).' }; }
      }
    } catch (e) { r = { ok: false, message: 'Test basarisiz: ' + String(e.message).slice(0, 160) }; }
    markTested(service, r.ok, r.message);
    return r;
  }

  // OAuth baslatma: yalnizca onay kuyrugundan (integration_connect araci) cagrilir
  async startOAuth(service) {
    safety.assertAllowed('OAuth baslatma'); const def = SERVICES[service]; if (!def) throw new Error('Bilinmeyen servis');
    // Varsayilan kapali ve hic ayarlanmamis Composio servisi: onaylanan baglanti istegi servisi acar (composio.link). Kullanici kapattiysa acmaz.
    if (!profile(service).enabled && !(def.provider === 'composio' && def.defaultEnabled === false && !row(service))) throw new Error('Servis kapali; once etkinlestirin.');
    if (def.provider === 'workspace') { const W = this.services.workspace; if (!W) throw new Error('Workspace modulu yok'); return W.auth(); }
    const C = this.services.composio; if (!C) throw new Error('Composio modulu yok'); const r = await C.link(def.toolkit.toLowerCase());
    // Onaydan sonra izin sayfasi bu bilgisayarda acilir (Google yolundaki gibi; 2026-10-18 oncesi adres donuyor ama acilmiyordu)
    if (r && r.url) { try { (this.openUrl || require('./core/tools').openInBrowser)(r.url); } catch (e) { this.log('izin sayfasi acilamadi: ' + e.message); } }
    return { ...r, note: r && r.url ? 'Izin sayfasi bilgisayardaki tarayicida acildi.' : 'Composio izin baglantisi donmedi.' };
  }
  draft(service, { target = '', text }) {
    if (!SERVICES[service] || !String(text || '').trim()) throw new Error('servis ve metin gerekli');
    const p = profile(service); if (!p.enabled || !LEVEL_ALLOWS[p.level].includes('draft')) throw new Error('Bu servis icin taslak izni kapali.');
    const id = Number(db.prepare('INSERT INTO integration_drafts(service,target,text) VALUES (?,?,?)').run(service, String(target).slice(0, 120), String(text).slice(0, 4000)).lastInsertRowid);
    return { id, status: 'draft', note: 'Taslak yalnizca Mergen icinde saklandi; gonderilmedi.' };
  }
  drafts(service) { try { return this._drafts(service); } catch (e) { return []; } }
  _drafts(service) { return db.prepare(`SELECT id,service,target,text,status,ts FROM integration_drafts ${service ? 'WHERE service=?' : ''} ORDER BY id DESC LIMIT 50`).all(...(service ? [service] : [])); }
}

Integrations.SERVICES = SERVICES; Integrations.LEVELS = LEVELS;
Integrations.classifyComposio = classifyComposio; Integrations.classifyWorkspace = classifyWorkspace;
Integrations.workspaceTool = workspaceTool; Integrations.composioTool = composioTool; Integrations.composioBlockReason = composioBlockReason; Integrations.composioToolkits = composioToolkits;
Integrations.noteTools = (service, n) => { COUNTS[service] = n; };
// Composio servisleri tek kaynaktan (2026-10-18: connectors.js sabit notion/github/slack listesi Gmail'i "0 arac" gosteriyordu)
Integrations.composioServices = () => Object.keys(SERVICES).filter(k => SERVICES[k].provider === 'composio');
// Borc haritasi 4: servis/toolkit listeleri SERVICES'ten turetilir (elle yazilan listeler yeni servisi unutuyordu)
Integrations.workspaceServices = () => Object.keys(SERVICES).filter(k => SERVICES[k].provider === 'workspace');
Integrations.composioToolkitNames = () => Integrations.composioServices().map(k => SERVICES[k].toolkit.toLowerCase());
Integrations.synced = (service, err) => { try { upsert(service, err ? { last_error: String(err).slice(0, 200) } : { last_sync: new Date().toISOString(), last_error: null }); } catch (e) {} };
Integrations.profile = profile; Integrations.accountVerified = accountVerified;
Integrations.markTested = markTested; Integrations.authConfigOf = authConfigOf; Integrations.authConfigName = authConfigName; Integrations.AUTH_CONFIG_RE = AUTH_CONFIG_RE;
// Toolkit adindan Composio servisi (ornek 'twitter' -> 'x'); bilinmeyen -> null
Integrations.composioServiceOf = toolkit => Object.keys(SERVICES).find(k => SERVICES[k].provider === 'composio' && SERVICES[k].toolkit.toLowerCase() === String(toolkit || '').toLowerCase()) || null;
// Kullanicinin "Bagla" tiklamasi (composio.link) varsayilan kapali servisi acar; ornegi olmadan da cagrilabilir. Seviye degismez.
Integrations.enable = service => { if (!SERVICES[service]) throw new Error('Bilinmeyen servis'); if (profile(service).enabled) return false; upsert(service, { enabled: true }); audit('user', 'integration:enabled', service + ' true (bagla)'); return true; };
// Hata metninde adi gecen allowlist slug'larinin servisleri (Composio reddi; servis bazli degrade icin). Bulunamazsa bos.
function composioServicesInError(msg) { const M = String(msg || '').toUpperCase(); return Object.entries(COMPOSIO_ALLOWLIST).filter(([, l]) => l.some(sl => M.includes(sl))).map(([k]) => k); }
Integrations.composioServicesInError = composioServicesInError;
Integrations.composioSessionConfig = composioSessionConfig; Integrations.validateComposioSessionConfig = validateComposioSessionConfig;
Integrations.COMPOSIO_ALLOWLIST = COMPOSIO_ALLOWLIST; Integrations.COMPOSIO_MAX_TOOLS = COMPOSIO_MAX_TOOLS;
Integrations.WORKSPACE_MAP = WORKSPACE_MAP; Integrations.READ_VERBS = READ_VERBS; Integrations.APPROVAL_VERBS = APPROVAL_VERBS; Integrations.CLASS_OVERRIDE = CLASS_OVERRIDE;
module.exports = Integrations;
