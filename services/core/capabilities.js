// Mergen OS - Yetenek dokumu (capability-index/1). SAF: ag, DB yazimi, LLM yok.
// Amac: ana Mergen ekip lideri kipinde yalniz gorev dagitma araclarini gorur; uzmanlardaki yetenekleri (web, ekran, video...) bilmedigi icin
// "boyle bir aracim yok" diyordu. Bu modul GERCEK arac kaydindan ve ekipten kisa bir dizin uretir: her yetenek, kimde oldugu ve onay isteyip istemedigi.
// Dizin kayittan uretildigi icin eskimez; arac yoksa satir cikmaz. Ayrinti icin `capabilities` araci ayni veriyi dondurur.
'use strict';
const VERSION = 'capability-index/1';
const APPROVAL = require('./risk').APPROVAL_RISKS;   // tek kaynak (borc haritasi 2)
const Edition = require('./edition');
// Yetenek gruplari: etiket + bu yetenegi saglayan arac adlari (ya da dinamik onek). Sira = dokumdeki sira.
const GROUPS = Object.freeze([
  { id: 'web', label: 'internette arama, sayfa/besleme okuma, haber, hava durumu', tools: ['web_search', 'web_fetch', 'news_headlines', 'weather', 'feed_read', 'youtube_transcript'] },
  { id: 'screen', label: 'ekranı görme (ekran görüntüsü)', tools: ['screen_look', 'pcuse_propose_screenshot'] },
  { id: 'media', label: 'müzik/video kumandası ("ne çalıyor", oynat/duraklat/ses)', tools: ['media_control', 'media_now_playing'] },
  { id: 'notifications', label: 'Windows bildirimlerini okuma', tools: ['notifications_read'] },
  { id: 'pc', label: 'bilgisayar/tarayıcı kullanma, uygulama açma, dosya okuma/yazma, otonom web gezinme', tools: ['app_open', 'app_list', 'window_list', 'screen_read', 'window_focus', 'ui_click', 'ui_type', 'ui_session_start', 'ui_session_end', 'window_control', 'file_find', 'browser_open', 'browser_navigate_goal', 'browser_safe_click', 'file_read', 'file_change', 'file_delete', 'program_info', 'program_install', 'file_write', 'desktop_click', 'pcuse_propose_edit'] },
  { id: 'notes', label: 'hatırlatıcı, not, yapılacaklar, zamanlama', tools: ['reminder_set', 'note_add', 'todo_add', 'schedule_create'] },
  { id: 'video', label: 'kısa/uzun video (senaryo, görsel, ses, render)', tools: ['studio_create', 'longform_create', 'subtitle_translate', 'audiogram_make'] },
  { id: 'image', label: 'görsel üretme/düzenleme, görselden yazı okuma', tools: ['image_generate', 'image_edit', 'image_thumbnail', 'image_regenerate', 'image_read_text'] },
  { id: 'docs', label: 'eklenen belgede soru yanıtlama, toplantı dökümü', tools: ['attachment_search', 'attachment_section', 'meeting_transcript'] },
  { id: 'files', label: 'dosya içeriğinde arama ve soru', tools: ['files_ask'] },
  { id: 'social', label: 'sosyal medya kartı, YouTube istatistik/yorum/yayın', tools: ['social_visual_create', 'youtube_stats', 'youtube_comments', 'youtube_publish', 'social_calendar', 'youtube_captions_upload'] },
  { id: 'money', label: 'gelir hedefi, kasa, affiliate, ürün taslağı', tools: ['revenue_goal_report', 'affiliate_list', 'product_ideas'] },
  ...(Edition.tradeEnabled ? [{ id: 'markets', label: 'piyasa fiyatı, geri test, kâğıt işlem (gerçek emir YOK)', tools: ['crypto_price', 'trade_backtest', 'trade_status'] }] : []),
  { id: 'mail', label: 'e-posta (Gmail: Composio ya da yerel Google), takvim, görevler, Drive', dynamic: 'gw_' },
  { id: 'apps', label: 'bağlı uygulamalar (Composio: Notion, GitHub, Slack, sosyal hesaplar; paylaşım onaylı)', dynamic: 'cx_' },
  { id: 'review', label: 'sabah/akşam özeti, haftalık değerlendirme, onay geçmişi', tools: ['morning_digest', 'evening_digest', 'weekly_review', 'approval_history'] },
  { id: 'connections', label: 'hesap/bağlantı durumu: Telegram, YouTube, Gmail, Composio bağlı mı (settings find "telegram")', tools: ['settings'] },
  { id: 'cost', label: 'dil modeli harcaması ve bütçe (gün/hafta/ay, kalan)', tools: ['cost_status'] },
  { id: 'receipt', label: 'günlük makbuz, son işlemi geri alma', tools: ['daily_receipt', 'undo_last'] },
  { id: 'memory', label: 'kalıcı hafıza (kaydet, ara, unut)', tools: ['memory_save', 'memory_search', 'memory_forget'] },
  { id: 'profile', label: 'kullanıcıyı tanıma ve profil', tools: ['know_me'] },
  { id: 'self', label: 'kendi kodunu değiştirme (kum havuzu testi + onay), skill önerme', tools: ['self_improve', 'skill_suggest', 'skill_use'] },
  { id: 'companion', label: 'ekran yardımcısı Nixy (çentik, dikte, seçili metin)', tools: ['companion'] },
  { id: 'safety', label: 'kill switch, yedek, zaman makinesi, güvenlik', tools: ['kill_switch', 'backup_now', 'time_machine', 'guard_status'] },
  { id: 'vault', label: 'Mergen Kasa (parola kasası) kilitli mi, kaç kayıt (değer göstermez)', tools: ['vault_status'] },
  { id: 'readlater', label: 'sonra oku listesi (telefondan paylaşılan link/PDF/video; /oku; haftalık "okumaya değer mi" özeti)', tools: ['read_later'] },
  { id: 'health', label: 'sağlık taraması, kendini sınama, güncellemeler', tools: ['health_scan', 'component_updates', 'live_trial'] },
  { id: 'fx', label: 'döviz çevirme ("1250 euro kaç TL"; ECB/TCMB resmi kur, kaynak ve tarihle; web araması gerekmez)', tools: ['fx_convert'] },
  { id: 'price', label: 'fiyat alarmı: ürün sayfası hedef fiyatın altına inince haber (günde bir okur; satın almaz)', tools: ['price_watch'] },
  { id: 'deadlines', label: 'e-posta ve eklerdeki son ödeme/teslim tarihleri → hatırlatıcı önerisi (kendiliğinden kurmaz)', tools: ['deadlines'] },
  { id: 'business', label: 'ihracat/B2B satış (katalog, sertifika, fiyat, CRM, takip, taslak, teklif)', tools: ['biz_brief', 'biz_ask', 'biz_account_list', 'biz_deal_list'] },
]);
// Ilk tur yonlendirme kurali (gece denemesi 2026-11-05 §4-1: yanlis araca/yanlis uzmana giden isler uydurdu): her alanin ilk turda kime gittigi
// tek yerde; 'self' = orkestrator kendisi. Yetenek listesinde bu sahip ilk yazilir ve "(ilk)" isareti alir. Yeni GROUPS alani buraya da yazilir;
// audit kuralsiz alani (GROUP_UNROUTED), bilinmeyen rolu (ROUTE_ROLE_UNKNOWN) ve alanin aracina sahip olmayan kurali (ROUTE_NOT_OWNER) bildirir.
const ROUTE = Object.freeze({ web: 'self', screen: 'operator', media: 'self', notifications: 'operator', pc: 'operator', notes: 'self', video: 'studio', image: 'studio',
  docs: 'self', files: 'research', cost: 'review', connections: 'self', social: 'social', money: 'revenue', ...(Edition.tradeEnabled ? { markets: 'markets' } : {}), mail: 'mail', apps: 'relay', review: 'self', receipt: 'self', memory: 'self',
  profile: 'self', self: 'system', companion: 'system', safety: 'self', vault: 'self', health: 'system', readlater: 'research', fx: 'self', price: 'sales', deadlines: 'sales', business: 'sales' });
// Arac OLMAYAN ozellikler: kayittan uretilemez, elle tutulur. Yeni bir komut, sayfa ya da kendiliginden calisan davranis eklenince buraya bir satir yazilir
// (tests/capabilities.test.js komutlarin ve sayfalarin kodda gercekten var oldugunu denetler).
const FEATURES = Object.freeze([
  { id: 'commands', needs: ['/btw', '/dur', '/sonra', '/hafıza', '/oku'], text: 'sohbet komutlari: /sira isler, /dur [no] iptal, /sonra <istek> bitince, /btw <soru> ara soru, /hafiza [bakim|unut no], /oku <adres> sonra oku listesi' },
  { id: 'background', needs: ['ARKA PLANDA BASLADI'], text: 'agir isler arka planda ("ARKA PLANDA BASLADI"/"SIRAYA GIRDI"): beklemeden basladigini soyle' },
  { id: 'setup-help', needs: ['/api/first-steps', '/api/bug-report', '/api/app-update'], text: 'Ilk 5 dk; hata raporu /self-test; guncelleme /setup' },
  { id: 'gallery', needs: ['/gallery'], text: 'uretilenler sohbette ve Galeri (/gallery)' },
  { id: 'autopause', needs: ['pauseOnVoice'], text: 'dinlerken/kayitta muzik duraklar (media_settings)' },
  { id: 'voice-dialog', needs: ['VD.isStop', 'followupSec'], text: 'sesli sohbet: araya girilebilir; yanittan sonra 8 sn dinler; "dur" susturur' },
  { id: 'pages', needs: ['/permissions', '/receipt', '/review', '/suggestions', '/llm', '/backlog', '/setup', '/store', 'voice-nav'], text: 'Izinler (/permissions), Makbuz (/receipt), Ozet (/review), Oneriler (/suggestions), Modeller (/llm), Fikirler (/backlog), Kurulum (/setup), Magaza (/store)' },
  { id: 'proactive', needs: ['success-paths', 'event-rules', 'context-restore'], text: 'proaktif kart; onay molada' },
  { id: 'phone', needs: ['/api/webauthn/status', 'plainCard'], text: 'telefon uygulamasi /m: ustte Simdi karti; Sohbet, Onaylar (sade kart, parmak iziyle onay, son kararlar), Bugun (kredi, gecen hafta gorseli), Gecmis; dosya Nixy\'ye birakilir' },
  { id: 'script-quality', needs: ['this.quality(sb'], text: 'uzun video senaryosu render oncesi denetlenir: amaca gore profil (kanca yalniz sosyal medyada), dolgu cumle, elestirmen, yerel dinleme testi' },
  { id: 'openai-api', needs: ['/v1/chat/completions'], text: 'OpenAI uyumlu yerel uc /v1 (diger uygulamalar Mergen\'i model gibi kullanir; varsayilan kapali, Ayarlar; anahtar Kurulum sayfasinda)' },
  { id: 'agent-import', needs: ['/api/store/agent-import'], text: 'baska asistandan gecis: Claude Code/Codex/OpenClaw/Hermes hafiza ve skill\'leri onizlemeli ice aktarma; skill disa aktarma agentskills.io (Magaza /store)' },
  { id: 'goals', needs: ['/goal'], text: 'kalici hedef: /goal <hedef> arka planda adim adim (adim ve maliyet siniri, dis adim onayli), /goal durum, /goal iptal' },
  { id: 'video-types', needs: ['video_studio_render', 'audiogram_make', 'visual-planner'], text: '6 yeni video türü: kinetik yazı, hareketli grafik, şema anlatımı, kod animasyonu (kum havuzu), podcast ses kartı, ekran öğreticisi' },
  { id: 'video-styles', needs: ['style-library'], text: 'video stil kutuphanesi: kod animasyonu icin 35 acik lisansli stil tarifi (MIT; kaynak/commit/lisans kayitli); uzun video sayfasinda Kod animasyonu stili secilir (yok / otomatik / belirli), marka renkleri once gelir; uretimden sonra modelsiz kalite denetimi' },
  { id: 'business', needs: ['/business'], text: 'ihracat/B2B satis (/business): katalog, sertifika, fiyat dogrulama, CRM, takip, taslak, teklif' },
]);
const LIMITS = Object.freeze({ orchestrator: 34, specialist: 40, catalog: 60 });   // catalog: cekirdek + katalog toplami (tool_call enum'u)
// Uzman bu dinamik araci gorur mu (onek listesi + haric tutulanlar; crew.js dynTools ile ayni kural)
const ownsDyn = (s, n) => [].concat(s.dynamic || []).some(p => n.startsWith(p)) && ![].concat(s.exclude || []).some(p => n.startsWith(p));
const short = n => String(n || '').split(/\s*[·:]\s*/)[0].trim();

// tools: [{name, risk, internalOnly}], specialists: {role: {name, tools[], dynamic?}}, orchestrator: [arac adlari], dynamicNames: yuklu dinamik arac adlari
function build({ tools = [], specialists = {}, orchestrator = [], dynamicNames = [], services = null } = {}) {
  const by = Object.fromEntries(tools.map(t => [t.name, t])); const riskOf = t => { try { return typeof t.risk === 'function' ? t.risk(services) : t.risk; } catch (e) { return 'external'; } };
  const rows = [];
  for (const g of GROUPS) {
    let present = [], owners = new Set(), connected = true;
    if (g.dynamic) { const role = Object.keys(specialists).find(r => [].concat(specialists[r].dynamic || []).includes(g.dynamic)); if (!role) continue; owners.add(short(specialists[role].name)); present = dynamicNames.filter(n => ownsDyn(specialists[role], n)); connected = present.length > 0; }
    else { present = g.tools.filter(n => by[n] && !by[n].internalOnly); if (!present.length) continue;
      for (const n of present) { if (orchestrator.includes(n)) owners.add('sen'); for (const r of Object.keys(specialists)) if ((specialists[r].tools || []).includes(n)) owners.add(short(specialists[r].name)); } }
    if (!owners.size) continue;
    const risks = present.map(n => (by[n] ? riskOf(by[n]) : 'external')); const need = risks.filter(r => APPROVAL.has(r)).length;
    const approval = !present.length ? 'unknown' : need === 0 ? 'none' : need === present.length ? 'all' : 'some';
    const rr = ROUTE[g.id]; const first = rr === 'self' ? 'sen' : specialists[rr] ? short(specialists[rr].name) : null;
    const own = [...owners]; const lead = first && owners.has(first) ? first : null;
    rows.push({ id: g.id, label: g.label, owners: lead ? [lead, ...own.filter(o => o !== lead)] : own, first: lead, approval, connected, tools: present });
  }
  // Kesin dokum: kim hangi araca sahip (kayitta olmayan ad yazilmaz)
  const have = list => (list || []).filter(n => by[n] && !by[n].internalOnly);
  const roster = [{ role: 'sen', name: 'sen (uzmana gerek yok)', tools: have(orchestrator) }].concat(Object.keys(specialists).map(r => ({ role: r, name: short(specialists[r].name), title: String(specialists[r].name || '').split(/\s*·\s*/)[1] || '', tools: have(specialists[r].tools), dynamic: specialists[r].dynamic ? dynamicNames.filter(n => ownsDyn(specialists[r], n)).length : null })));
  return { version: VERSION, rows, roster };
}
// Denetim (SAF): bosta arac, kayitta olmayan ad, asiri kalabalik liste, bilinmeyen agir is, eskimis yetenek grubu, hic kullanilmayan arac.
// used: son donemde cagrilan arac adlari (Set) ya da null. Donus: { ok, problems:[{level,code,detail}], stats }
// core: tam semayla giden orkestrator araclari (core/tool-catalog.js; 2026-10-19). Verilirse sinir yalniz ona uygulanir; katalog sinirsiz degil: catalog ust siniri.
function audit(opts) {   // route: ROUTE (gercek kayitla cagiranlar verir)
  let { tools, specialists, orchestrator, core = null, heavy, used = null, limits = LIMITS, route = null } = opts || {};
  if (!tools && !specialists && !orchestrator) {
    try {
      tools = require('./tools').tools;
      const Crew = require('../crew');
      specialists = Crew.SPECIALISTS;
      orchestrator = Crew.ORCHESTRATOR_TOOLS;
      heavy = Object.keys(require('./jobs').HEAVY);
      route = ROUTE;
    } catch (e) {}
  }
  tools = tools || [];
  specialists = specialists || {};
  orchestrator = orchestrator || [];
  heavy = heavy || [];
  const by = Object.fromEntries(tools.map(t => [t.name, t])); const visible = tools.filter(t => !t.internalOnly && !require('./tool-names').isDynamic(t.name)).map(t => t.name);
  const owned = new Set(orchestrator); const per = {}; for (const r of Object.keys(specialists)) { const l = specialists[r].tools || []; per[r] = l.length; for (const n of l) owned.add(n); }
  const problems = []; const add = (level, code, list) => { if (list.length) problems.push({ level, code, detail: list.slice(0, 12).join(', ') + (list.length > 12 ? ' (+' + (list.length - 12) + ')' : '') }); };
  add('bad', 'ORPHAN_TOOL', visible.filter(n => !owned.has(n)));
  add('bad', 'GHOST_TOOL', [...owned].filter(n => !by[n]));
  add('bad', 'HEAVY_UNKNOWN', heavy.filter(n => !by[n]));
  if (core === null) { try { const Crew = require('../crew'); if (orchestrator === Crew.ORCHESTRATOR_TOOLS && require('./tool-catalog').enabled()) core = Crew.ORCHESTRATOR_CORE; } catch (e) {} }   // gercek kadro: katalog aciksa sinir cekirdege
  const full = core || orchestrator; if (full.length > limits.orchestrator) add('bad', 'ORCHESTRATOR_TOO_LONG', [String(full.length) + ' > ' + limits.orchestrator]);
  if (core && orchestrator.length > limits.catalog) add('bad', 'CATALOG_TOO_LONG', [String(orchestrator.length) + ' > ' + limits.catalog]);
  if (new Set(orchestrator).size !== orchestrator.length) add('bad', 'ORCHESTRATOR_DUPLICATE', orchestrator.filter((n, i) => orchestrator.indexOf(n) !== i));
  add('warn', 'SPECIALIST_CROWDED', Object.keys(per).filter(r => per[r] > limits.specialist).map(r => r + ':' + per[r]));
  add('warn', 'GROUP_STALE', GROUPS.flatMap(g => (g.tools || []).filter(n => !by[n]).map(n => g.id + ':' + n)));
  // ilk tur yonlendirme kurali (2026-11-05 §4-1): her alanin kurali olmali, kural gercek bir role gitmeli ve o rol alanin aracina sahip olmali
  if (route) add('warn', 'GROUP_UNROUTED', GROUPS.filter(g => !route[g.id]).map(g => g.id));
  if (route) add('bad', 'ROUTE_ROLE_UNKNOWN', Object.entries(route).filter(([, r]) => r !== 'self' && !specialists[r]).map(([g, r]) => g + ':' + r));
  if (route) add('warn', 'ROUTE_NOT_OWNER', GROUPS.filter(g => { const r = route[g.id]; if (!r || (r !== 'self' && !specialists[r])) return false;
    if (g.dynamic) return r === 'self' || ![].concat(specialists[r].dynamic || []).includes(g.dynamic);
    const list = r === 'self' ? orchestrator : specialists[r].tools || []; return !(g.tools || []).some(n => list.includes(n) && by[n]); }).map(g => g.id + ':' + route[g.id]));
  const unused = used ? visible.filter(n => !used.has(n)) : null;
  return { ok: !problems.some(p => p.level === 'bad'), problems, stats: { tools: visible.length, orchestrator: (core || orchestrator).length, catalog: orchestrator.length, perSpecialist: per, unused } };
}
// Sistem talimatina giren kisa metin (satir basina bir yetenek)
function text(index) {
  const mark = r => (!r.connected ? ' [hesap yok]' : r.approval === 'all' ? ' [onay]' : r.approval === 'some' ? ' [kısmen onay]' : '');
  return (index.rows || []).map(r => `- ${r.label} -> ${r.owners.map(o => (o === r.first && r.owners.length > 1 ? o + ' (ilk)' : o)).join(', ')}${mark(r)}`).join('\n');
}
// Kimlik ve davranis kurali: sabit metin (onbellek dostu olsun diye talimatin BASINDA durur)
const IDENTITY = `KIMLIK: Sen Mergen'sin. Dil modeli yalnizca motorun; "ben bir dil modeliyim", "internete erisimim yok", "ekrani goremem" gibi cumleler KURMA. Kimsin sorusuna: bu bilgisayarda calisan, araclari ve uzman ekibi olan kisisel asistan.
YETENEK KURALI: Bir is istenince YETENEKLER listesine bak. Varsa yapabilirsin: "sen" ise kendi aracinla, degilse o uzmana delegate_to ile. [onay]: "Yapabilirim; onayiniza dusecek" de ve baslat. [hesap yok]: neyin baglanacagini soyle. Baglantilar degisebilir: sohbetteki eski "bagli degil/izin gerekli" yanitina dayanma, isi yine uzmana devret. Listede yoksa uydurma: yapamadigini ve en yakin secenegi soyle; emin degilsen capabilities aracini cagir.`;
// Arac adlarini ortak onekle sikistirir (sira korunur): web_search, web_fetch -> web_{search,fetch}. Liste eksiksiz kalir; talimat kisalir.
function packNames(names) {
  const groups = []; const at = {};
  for (const n of names) { const k = n.includes('_') ? n.slice(0, n.indexOf('_') + 1) : n; if (at[k] === undefined) { at[k] = groups.length; groups.push([k, []]); } groups[at[k]][1].push(n); }
  return groups.map(([k, l]) => l.length > 1 && k.endsWith('_') ? k + '{' + l.map(n => n.slice(k.length)).join(',') + '}' : l.join(', ')).join(', ');
}
// Kesin dokum: yalniz uzmanlar ("sen" araclari modele zaten arac tanimi olarak gider; tekrar yazilmaz).
// Talimata giren kisa hali (kullanici karari 2026-11-05: talimat butcesi asiliyordu, ~3,5 KB): rol + ad + tek satir gorev; arac listesi uzmanin kendi isteminde.
function rosterShort(index) { return (index.roster || []).filter(r => r.role !== 'sen' && (r.tools.length || r.dynamic != null)).map(r => `${r.role}=${r.name}${r.title ? ' (' + r.title + ')' : ''}${r.dynamic === 0 ? ' [hesap yok]' : ''}`).join(', '); }
function rosterText(index) { return (index.roster || []).filter(r => r.role !== 'sen' && (r.tools.length || r.dynamic != null)).map(r => `- ${r.role} (${r.name}): ${packNames(r.tools)}` + (r.dynamic != null ? (r.tools.length ? ', ' : '') + (r.dynamic ? r.dynamic + ' bagli uygulama araci' : 'hesap bagli degil') : '')).join('\n'); }
function featureText() { return FEATURES.map(f => '- ' + f.text).join('\n'); }
function promptBlock(index) { const t = text(index), r = rosterShort(index);
  return IDENTITY + (t ? '\nYETENEKLER (yetenek -> kimde):\n' + t : '') + (r ? '\nUZMANLAR (delegate_to role=<rol>; araclarini uzman bilir): ' + r : '') + '\nARAC OLMAYAN OZELLIKLER:\n' + featureText(); }
module.exports = { VERSION, GROUPS, ROUTE, FEATURES, LIMITS, APPROVAL, build, text, rosterText, rosterShort, packNames, featureText, promptBlock, audit, IDENTITY };
