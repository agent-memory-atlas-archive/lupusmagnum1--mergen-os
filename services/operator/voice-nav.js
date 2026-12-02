'use strict';
// Mergen OS - Sesle gezinme ve okuma (voice-nav/1; docs/ARAYUZ-SADELESTIRME-PLANI.md §10 V3).
// "Onaylarımı oku", "önerileri oku", "rehberleri oku", "ayarları oku", "bu sayfada ne var", "Ayarlar'ı aç", "nerede kalmıştım",
// "ne yapabilirim" ve son okunan listede "ikinciyi aç / birinciyi oku / ayrıntı / geri" model cagrilmadan yerelde karsilanir.
// Yalniz okur ve sayfa acar/kapatir: onay VERMEZ (sesli onay V2: voice-approve.js), arac calistirmaz, ayar degistirmez. Rehber baslatmak
// rehber modulunun kendi start'iyla (kill switch orada da gecerli). Soz TAMAMEN bir komut olmalidir; "onaylarimi oku ve ..." eslesmez.
// Durum (son liste, HUD'da acik sayfa) yalniz bellekte; Mergen kapaninca duser. Yanitlar kisa, numarali, markdown'siz (sesle okunur).
// Gerekce (yeni dosya): rehber kontrol sozleri gibi modelsiz hizli yol; agent.js'i buyutmeden ayri, saf ve test edilebilir.
const VERSION = 'voice-nav/1';
const LIMITS = Object.freeze({ items: 5, ttlMs: 10 * 60 * 1000, maxLen: 60, label: 90, detail: 320 });

// Sesle acilabilen sayfalar: [yol, tr ad, en ad, tr kokler, en sozler, tr aciklama, en aciklama]. Kokler katlanmis (aksansiz) bicimde;
// Turkce ek alir ("ayarlari", "makbuzu", "galeriye"). Yeni sayfa sesle acilacaksa buraya yazilir.
const PAGES = [
  ['/settings', 'Ayarlar', 'Settings', ['ayar'], ['settings'], 'Bütün ayarlar gruplar halinde: görünüm, ses, dil modeli, harcama tavanı, bağlantılar.', 'All settings in groups: appearance, voice, language model, spending cap, connections.'],
  ['/approvals', 'Onaylar', 'Approvals', ['onay'], ['approvals'], 'Onayınızı bekleyen işler; her kartta ne olacağı ve geri alınıp alınamayacağı yazar.', 'Work waiting for your approval; each card says what will happen and whether it can be undone.'],
  ['/suggestions', 'Öneriler', 'Suggestions', ['oneri'], ['suggestions'], 'Mergen\'in yerel veriden çıkardığı öneri kartları; hiçbiri kendiliğinden çalışmaz.', 'Suggestion cards built from local data; none runs on its own.'],
  ['/receipt', 'Günlük makbuz', 'Daily receipt', ['makbuz'], ['receipt', 'daily receipt'], 'Bugün yapılan işlerin dökümü ve son işi geri alma.', 'What was done today and undoing the last action.'],
  ['/review', 'Gözden geçirme', 'Review', ['gozden gecir', 'ozet'], ['review', 'summary'], 'Sabah ve gün sonu özeti, haftalık gözden geçirme.', 'Morning and evening summary, weekly review.'],
  ['/permissions', 'İzinler', 'Permissions', ['izin'], ['permissions'], 'Kalıcı izinler, güvenilir uygulamalar ve programlar.', 'Standing permissions, trusted apps and programs.'],
  ['/llm', 'Dil modelleri', 'Language models', ['dil model', 'model'], ['models', 'language models'], 'Dil modeli seçimi, anahtarlar ve yedek sırası.', 'Model choice, keys and fallback order.'],
  ['/setup', 'Kurulum merkezi', 'Setup center', ['kurulum', 'baglanti'], ['setup', 'connections'], 'Bağlantılar ve hesaplar; her satırda "Bana eşlik et".', 'Connections and accounts; each row has "Guide me".'],
  ['/accounts', 'Hesaplar', 'Accounts', ['hesap', 'hesab', 'parola', 'sifre'], ['accounts', 'passwords'], 'Parolasız hesap takibi ve parola yöneticisi bağlantısı.', 'Password-free account tracking and password manager link.'],
  ['/store', 'Mağaza', 'Store', ['magaza'], ['store'], 'Skill\'ler, paketler ve hazır workflow\'lar.', 'Skills, packs and ready workflows.'],
  ['/gallery', 'Galeri', 'Gallery', ['galeri'], ['gallery'], 'Üretilen görseller ve videolar.', 'Generated images and videos.'],
  ['/backlog', 'Bekleyen fikirler', 'Backlog', ['bekleyen fikir', 'fikir'], ['backlog', 'ideas'], 'Ertelenen içerik fikirleri; yeniden onaya sunulabilir.', 'Postponed content ideas; can be resubmitted for approval.'],
  ['/longform', 'Uzun video', 'Long video', ['uzun video'], ['long video'], 'Uzun video hattı ve render sırası.', 'Long video pipeline and render queue.'],
  ['/operator', 'Operatör', 'Operator', ['operator'], ['operator'], 'Yedekler, sağlık taraması ve günlük operasyon.', 'Backups, health scan and daily operations.'],
  ['/safety', 'Güvenlik', 'Safety', ['guvenlik'], ['safety', 'security'], 'Kill switch, kalkanlar ve güvenlik bulguları.', 'Kill switch, shields and security findings.'],
  ['/privacy', 'Gizlilik', 'Privacy', ['gizlilik'], ['privacy'], 'Veri saklama, dışarı çıkan veri ve yalnız yerel kip.', 'Data retention, outgoing data and local-only mode.'],
  ['/voice-tr', 'Ses', 'Voice', ['ses ayar', 'yanit ses', 'ses sayfa'], ['voice', 'voice settings'], 'Yanıt sesi ve konuşma tanıma.', 'Reply voice and speech recognition.'],
  ['/self-test', 'Kendi kendini deneme', 'Self-test', ['deneme', 'test'], ['self test', 'self-test'], 'Mergen\'in kendini denediği tur ve sizin denemeniz gerekenler.', 'Mergen\'s self-test run and the checks for you.'],
  ['/skills', 'Skill\'ler', 'Skills', ['skill', 'yetenek'], ['skills'], 'Kurulu skill\'ler ve durumları.', 'Installed skills and their state.'],
  ['/automation', 'Otomasyon', 'Automation', ['otomasyon', 'workflow'], ['automation', 'workflows'], 'Zamanlanmış işler ve workflow\'lar.', 'Scheduled jobs and workflows.'],
  ['/operations', 'Gelir ve operasyon', 'Revenue & operations', ['gelir', 'operasyon'], ['revenue', 'operations'], 'Gelir, maliyet ve operasyon panosu.', 'Revenue, cost and operations board.'],
  ['/social', 'Sosyal', 'Social', ['sosyal'], ['social'], 'Sosyal medya taslakları; hiçbiri kendiliğinden paylaşılmaz.', 'Social drafts; nothing is posted on its own.'],
  ['/welcome', 'Hoş geldin', 'Welcome', ['hos geldin', 'karsilama'], ['welcome'], 'İlk kurulum sihirbazı.', 'First-run setup wizard.'],
];
const HOME = { tr: 'Ana ekran: ortada sohbet, iki yanda kartlar, üstte arama, köşede kill switch.', en: 'Main screen: chat in the middle, cards on both sides, search on top, kill switch in the corner.' };

const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).normalize('NFD').replace(/[̀-ͯ]/g, '');
function norm(t) { return fold(t).replace(/['’`]/g, '').replace(/[.,!?;:"…]+/g, ' ').replace(/\b(hey\s+)?mergen\b/g, ' ').replace(/\b(lutfen|please|bana|me)\b/g, ' ').replace(/\s+/g, ' ').trim(); }

// Sira sozleri ek alabilir ("ikinciyi"); sayi sozleri ("uc", "bir") yalniz tam haliyle ("uc numara"): "ucak" 3 sayilmaz.
const ORD = { tr: [['birinci', 'ilk'], ['ikinci'], ['ucuncu'], ['dorduncu'], ['besinci']], en: [['first', '1st', 'one'], ['second', '2nd', 'two'], ['third', '3rd', 'three'], ['fourth', '4th', 'four'], ['fifth', '5th', 'five']] };
const CARD_TR = ['bir', 'iki', 'uc', 'dort', 'bes'];
// Onay etiketi: uzmanin "[Iris · Mail & Calendar]" imzasi tek basina ne onaylanacagini soylemez (gece denemesi 2026-11-05) — imza atilir,
// geriye bir sey kalmazsa ne yapacagi ya da arac adi okunur
function approvalLabel(a) {
  const tag = /^\s*(\[[^\]]*\]\s*[·:-]?\s*)+/.exec(String(a.reason || ''));
  const rest = String(a.reason || '').slice(tag ? tag[0].length : 0).trim();
  return rest || a.whatItDoes || a.tool || '';
}
// Liste turleri: [tur, tr sozler, en sozler]. Tam soz eslesir ("onaylarimi oku", "read my approvals").
const LISTS = [
  ['approvals', /^((bekleyen )?onay(lar|larim|larimi|lari)( oku| neler| ne var| listele| say)?|ne(ler)? onay bekliyor|onay bekleyen(ler)? (ne|neler|var mi))$/, /^((read|list) )?(my )?(pending )?approvals( pending)?|what is (waiting|pending)( for approval)?|any (pending )?approvals$/],
  ['suggestions', /^(oneri(ler|leri|lerin|lerini|lerim)( oku| neler| ne var| listele)?|ne onerirsin|neler onerirsin)$/, /^((read|list) )?(my |the )?suggestions|what do you suggest$/],
  ['guides', /^(rehber(ler|leri)( oku| neler| ne var| listele)?|hangi rehberler var)$/, /^((read|list) )?(the )?guides|what guides are there$/],
  ['settings', /^(ayar(lar|lari|larim|larimi)( oku| neler| listele| ne)|hangi ayarlar var)$/, /^((read|list) )?(my |the )?settings( list)?|what settings are there$/],
];
const SINGLE = [
  // Kullanici karari 2026-11-11: "ekranda ne var" yalniz HUD'u anlatmasin; on plandaki ve acik pencereleri soylesin ('here'den ONCE eslesir).
  ['screen', /^(ekran(da|imda)? ne(ler)? (var|acik)|(su an |simdi )?ekran(da|imda) ne(ler)? (var|acik)|hangi pencere(ler)? acik|acik pencere(ler|leri)?( neler| ne)?|on planda ne(ler)? var)$/, /^(what(s| is) on (my |the )?screen|what(s| is) open( right now)?|(which|what) windows are open)$/],
  ['here', /^((bu )?(sayfa|ekran)(da|de)? ne(ler)? var|neredeyim|bu (sayfa|ekran) ne)$/, /^(what(s| is) (on )?(this )?(page|screen)|where am i)$/],
  ['resume', /^(nerede kalmistim|nerede kalmistik|kaldigim yer(i)?( neresi| ne)?)$/, /^(where was i|where did i (leave|stop)( off)?)$/],
  ['help', /^(ne(ler)? yapabilirim|ne(ler)? (soyleyebilirim|diyebilirim)|(sesli )?komutlar(i)?( neler)?)$/, /^(what can i (do|say)|(voice )?commands|help)$/],
  ['back', /^(geri|geri don|kapat|sayfayi kapat|ana ekran(a don)?)$/, /^(back|go back|close( it| this| page)?|home|main screen)$/],
  ['detail', /^(ayrinti|ayrintilar|ayrintisi|detay|detaylar|daha fazla)$/, /^(details?|more|tell me more)$/],
];

let last = null;   // { kind, lang, items: [{ label, detail, go, title, guide }], at, picked }
let here = { page: '/', at: 0 };

function langOfText(t) { return /[çğıöşü]/i.test(String(t || '')) ? 'tr' : null; }
function ordinal(word, lang) { const w = String(word || ''); if (/^[1-5]$/.test(w)) return Number(w); if (lang === 'tr' && CARD_TR.includes(w)) return CARD_TR.indexOf(w) + 1; const L = ORD[lang]; for (let i = 0; i < L.length; i++) if (L[i].some(s => lang === 'tr' ? w.startsWith(s) && w.length - s.length <= 4 : w === s)) return i + 1; return null; }
function pageOf(target, lang) {
  const t = String(target || '').replace(/ (sayfasi(ni|na)?|ekrani(ni|na)?|page|screen)$/, '').trim(); if (!t) return null;
  for (const p of PAGES) {
    if (lang === 'en' ? p[4].includes(t) || fold(p[2]) === t : p[3].some(s => t.startsWith(s) && t.length - s.length <= 6) || fold(p[1]) === t) return p;
  }
  return null;
}

// Sozun komutu (yoksa null): { kind, lang, n?, act?, page? }
function parse(text) {
  const t = norm(text); if (!t || t.length > LIMITS.maxLen) return null; const hint = langOfText(text);
  for (const [kind, tr, en] of LISTS) { if (tr.test(t)) return { kind: 'list', list: kind, lang: 'tr' }; if (en.test(t)) return { kind: 'list', list: kind, lang: 'en' }; }
  for (const [kind, tr, en] of SINGLE) { if (tr.test(t)) return { kind, lang: 'tr' }; if (en.test(t)) return { kind, lang: hint || 'en' }; }
  // Sira: "ikinciyi ac", "birinciyi oku", "ucuncu", "open the second one", "read number 2"
  let m = t.match(/^(\S+?)(yi|yu|yu|si|su|ni|nu|i|u)?( numara(yi|li)?)?( (ac|goster|git|baslat|oku|anlat|ayrinti(si)?|detay(i)?))?$/);
  if (m) { const n = ordinal(m[1], 'tr'); if (n && (!CARD_TR.includes(m[1]) || m[3])) return { kind: 'pick', n, act: /^(ac|goster|git|baslat)$/.test(m[6] || '') ? 'open' : 'detail', lang: 'tr' }; }
  m = t.match(/^(open|start|read|details?( of| on)?|show)? ?(the )?(number )?(\S+)( one)?$/);
  if (m) { const n = ordinal(m[5], 'en'); if (n && (m[1] || m[4] || m[6] || /^(first|second|third|fourth|fifth)$/.test(m[5]))) return { kind: 'pick', n, act: /^(open|start|show)$/.test(m[1] || '') ? 'open' : 'detail', lang: 'en' }; }
  // Sayfa acma: "ayarlari ac", "onaylar sayfasini ac", "galeriye git", "open settings", "go to the gallery"
  m = t.match(/^(.+?) (ac|goster|git|gec)$/); if (m) { const p = pageOf(m[1], 'tr'); if (p) return { kind: 'open', page: p[0], lang: 'tr' }; }
  m = t.match(/^(open|show|go to) (the |my )?(.+)$/); if (m) { const p = pageOf(m[3], 'en'); if (p) return { kind: 'open', page: p[0], lang: 'en' }; }
  return null;
}
// Sira ve ayrinti yalniz yeni okunmus bir liste varken gecerlidir; yoksa soz modele gider.
function fresh(now = Date.now()) { return last && now - last.at < LIMITS.ttlMs ? last : null; }
function match(text, { now = Date.now() } = {}) { const p = parse(text); if (!p) return null; if ((p.kind === 'pick' || p.kind === 'detail') && !fresh(now)) return null;
  if (p.kind === 'back' && here.page === '/') return null;   // ana ekranda "kapat/geri" baska bir seye (uygulama, rehber) yoneliktir: modele kalir
  return p; }

const short = (s, n) => { const x = String(s || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
const page = go => PAGES.find(p => p[0] === go) || null;
const title = (go, lang) => { const p = page(go); return p ? (lang === 'tr' ? p[1] : p[2]) : go; };
const W = {
  tr: { none: { approvals: 'Onay bekleyen iş yok.', suggestions: 'Şu an önerecek bir şey yok.', guides: 'Kayıtlı rehber yok.', settings: 'Ayar kataloğu okunamadı.' },
    head: { approvals: n => `${n} onay bekliyor.`, suggestions: n => `${n} öneri var.`, guides: n => `${n} rehber var.`, settings: n => `${n} ayar grubu var.` },
    more: n => `Ve ${n} tane daha.`, tip: '"İkinciyi aç", "birinciyi oku" ya da "geri" diyebilirsin.', approveTip: 'Sesle onaylamak için "Hey Mergen, birinciyi onayla" deyin.',
    noPick: n => `Listede ${n}. sıra yok.`, opened: t => `${t} açıldı.`, closed: 'Ana ekrana döndüm.', homeAlready: 'Zaten ana ekrandasın.', noOpen: 'Bunun açılacak bir sayfası yok.',
    here: (t, d) => `${t} sayfasındasın. ${d} Kapatmak için "geri" de.`, resumeNone: 'Kayıtlı bir çalışma izi yok; etkinlik örnekleme kapalı olabilir.',
    resume: w => `Nerede kalmıştın: ${w}. Geri kurmamı istersen "kaldığım yeri geri kur" de.`, guideOn: t => `Açık rehber: ${t}.`, pend: n => `${n} onay bekliyor.`,
    help: 'Şunları diyebilirsin: 1, "onaylarımı oku". 2, "önerileri oku". 3, "rehberleri oku". 4, "ayarları oku" ya da "Ayarlar\'ı aç". 5, "bu sayfada ne var", "nerede kalmıştım", "geri". Listeden sonra "ikinciyi aç" ya da "birinciyi oku".' },
  en: { none: { approvals: 'Nothing is waiting for approval.', suggestions: 'Nothing to suggest right now.', guides: 'No guides are installed.', settings: 'Could not read the settings catalog.' },
    head: { approvals: n => `${n} waiting for approval.`, suggestions: n => `${n} suggestions.`, guides: n => `${n} guides.`, settings: n => `${n} settings groups.` },
    more: n => `And ${n} more.`, tip: 'Say "open the second one", "read the first one" or "back".', approveTip: 'To approve by voice, say "Hey Mergen, approve the first one".',
    noPick: n => `There is no number ${n} in the list.`, opened: t => `${t} is open.`, closed: 'Back to the main screen.', homeAlready: 'You are already on the main screen.', noOpen: 'This has no page to open.',
    here: (t, d) => `You are on ${t}. ${d} Say "back" to close it.`, resumeNone: 'No recent work trail is recorded; activity sampling may be off.',
    resume: w => `Where you left off: ${w}. Say "restore where I left off" if you want it back.`, guideOn: t => `Open guide: ${t}.`, pend: n => `${n} waiting for approval.`,
    help: 'You can say: 1, "read my approvals". 2, "read suggestions". 3, "read guides". 4, "read settings" or "open settings". 5, "what is on this page", "where was I", "back". After a list, "open the second one" or "read the first one".' },
};

// Varsayilan okuyucular (testte deps ile degistirilir). Hepsi salt-okunur.
// "Ekranda ne var": yalniz pencere basligi ve uygulama adi (icerik okunmaz). Parola yoneticisi / kimlik pencereleri ve simge
// durumundakiler sayilmaz; Mergen'in kendi pencereleri ayri soylenir. Baslik dis icerik olabilir: tek satir, kisa, kontrol karakteri yok.
function screenText(wins, lang) {
  const tr = lang === 'tr'; const all = (Array.isArray(wins) ? wins : []).filter(w => w && w.title && !w.private && !w.minimized && !/overlay/i.test(String(w.title) + ' ' + String(w.app || '')));   // canli: NVIDIA / imlec katmanlari pencere sayiliyordu
  const own = w => /mergen|nixy/i.test(String(w.title)) || /^pythonw?$/i.test(String(w.app || ''));
  const name = w => { const t = short(String(w.title).replace(/[\u0000-\u001f\u007f]+/g, ' '), 60); const a = String(w.app || '').replace(/[^\w .-]/g, '').slice(0, 30); return a && !t.toLowerCase().includes(a.toLowerCase()) ? `${t} (${a})` : t; };
  const others = all.filter(w => !own(w)); const active = all.find(w => w.active) || null; const out = [];
  if (active && own(active)) out.push(tr ? 'Ön planda Mergen var.' : 'Mergen is in the foreground.');
  else if (active) out.push(tr ? `Ön planda: ${name(active)}.` : `In the foreground: ${name(active)}.`);
  const rest = others.filter(w => w !== active); const shown = rest.slice(0, 5).map(name);
  if (shown.length) out.push((tr ? (active && !own(active) ? 'Açık diğer pencereler: ' : 'Açık pencereler: ') : (active && !own(active) ? 'Other open windows: ' : 'Open windows: ')) + shown.join('; ') + (rest.length > shown.length ? (tr ? ` ve ${rest.length - shown.length} pencere daha` : ` and ${rest.length - shown.length} more`) : '') + '.');
  if (!out.length || (!shown.length && !(active && !own(active)))) out.push(tr ? 'Mergen dışında açık pencere yok.' : 'No other windows are open.');
  return out.join(' ');
}

function defaults(services = {}) {
  return {
    windows: () => require('./screen').list(),
    approvals: () => require('./approval-explainer').pending().filter(a => !a.error).map(a => ({ id: a.id, label: short(approvalLabel(a), LIMITS.label), detail: short([a.whatItDoes, a.effect, 'Geri alınır mı: ' + a.rollback].filter(Boolean).join(' '), LIMITS.detail), go: '/approvals' })),
    suggestions: () => require('./suggestions').build(services).cards.map(c => ({ label: short(c.title, LIMITS.label), detail: short(c.detail, LIMITS.detail), go: c.action && c.action.type === 'open' ? c.action.href : null })),
    guides: lang => require('./guides').list(lang).map(g => ({ label: short(g.title, LIMITS.label), detail: short(`${g.summary || ''} ${g.steps} ${lang === 'tr' ? 'adım' : 'steps'}${g.minutes ? `, ~${g.minutes} ${lang === 'tr' ? 'dk' : 'min'}` : ''}.`, LIMITS.detail), guide: g.id })),
    settings: lang => require('../core/settings-catalog').catalog({ services }, lang).filter(g => g.items.length).map(g => ({ label: short(g.label, LIMITS.label), detail: short(g.items.map(i => i.label + (i.currentLabel ? ': ' + i.currentLabel : '')).join(', '), LIMITS.detail), go: '/settings' })),
    resume: () => require('./context-restore').offer(),
    guideStatus: () => require('./guides').status(),
    pendingCount: () => require('../core/db').db.prepare("SELECT COUNT(*) n FROM approvals WHERE status='pending'").get().n,
    startGuide: (id, lang) => { const G = require('./guides'); return G.start(id, { lang, source: 'voice' }, G.depsFrom(services)); },
    emit: () => {},
  };
}

function nav(go, lang, d) { const t = title(go, lang); here = { page: go, at: Date.now() }; try { d.emit('hud:nav', { go, title: t }); } catch (e) {} return t; }
function read(kind, lang, d) {
  let items = []; try { items = (kind === 'guides' || kind === 'settings' ? d[kind](lang) : d[kind]()) || []; } catch (e) { items = []; }
  last = { kind, lang, items, at: Date.now(), picked: null }; const w = W[lang];
  if (!items.length) return w.none[kind];
  const shown = items.slice(0, LIMITS.items).map((it, i) => `${i + 1}: ${it.label}.`);
  return [w.head[kind](items.length), ...shown, items.length > LIMITS.items ? w.more(items.length - LIMITS.items) : '', w.tip, kind === 'approvals' ? w.approveTip : ''].filter(Boolean).join(' ');
}

// Komutu yerine getirir: { reply, nav? }. deps yoksa varsayilan okuyucular.
function run(cmd, deps = {}) {
  const d = { ...defaults(deps.services), ...deps }; const L = (cmd.kind === 'pick' || cmd.kind === 'detail') && last ? last.lang : cmd.lang; const lang = L === 'tr' ? 'tr' : 'en'; const w = W[lang];
  if (cmd.kind === 'list') return { reply: read(cmd.list, lang, d) };
  if (cmd.kind === 'help') return { reply: w.help };
  if (cmd.kind === 'open') return { reply: w.opened(nav(cmd.page, lang, d)), nav: cmd.page };
  if (cmd.kind === 'back') { if (here.page === '/') return { reply: w.homeAlready }; here = { page: '/', at: Date.now() }; try { d.emit('hud:nav', { go: '/' }); } catch (e) {} return { reply: w.closed, nav: '/' }; }
  if (cmd.kind === 'screen') return new Promise(res => res(d.windows())).then(r => ({ reply: screenText(r && r.windows, lang) }));   // tek async dal; cagiran await eder
  if (cmd.kind === 'here') { const p = page(here.page); return { reply: here.page === '/' || !p ? HOME[lang] : w.here(lang === 'tr' ? p[1] : p[2], lang === 'tr' ? p[5] : p[6]) }; }
  if (cmd.kind === 'resume') {
    const out = []; let o = null; try { o = d.resume(); } catch (e) { o = null; } out.push(o && o.what ? w.resume(o.what) : w.resumeNone);
    try { const g = d.guideStatus(); if (g && g.active) out.push(w.guideOn(g.title)); } catch (e) {}
    try { const n = Number(d.pendingCount()) || 0; if (n) out.push(w.pend(n)); } catch (e) {}
    return { reply: out.join(' ') };
  }
  if (cmd.kind === 'pick' || cmd.kind === 'detail') {
    const s = last; if (!s) return null; const n = cmd.kind === 'detail' ? (s.picked || 1) : cmd.n; const it = s.items[n - 1];
    if (!it) return { reply: w.noPick(n) }; s.picked = n; s.at = Date.now();
    if (cmd.act === 'open') {
      if (it.guide) { const r = d.startGuide(it.guide, lang); return { reply: String((r && r.text) || it.label) }; }
      if (!it.go) return { reply: `${n}: ${it.label}. ${it.detail} ${w.noOpen}`.replace(/\s+/g, ' ').trim() };
      return { reply: w.opened(nav(it.go, lang, d)), nav: it.go };
    }
    return { reply: `${n}: ${it.label}. ${it.detail || ''}`.replace(/\s+/g, ' ').trim() };
  }
  return null;
}

// HUD hangi sayfanin acik oldugunu bildirir ("bu sayfada ne var" icin). Yalniz bilinen yol bicimi; aksi ana ekran sayilir.
function setHere(go) { const g = String(go || '/').split(/[?#]/)[0]; here = { page: /^\/[a-z0-9-]{0,40}$/.test(g) ? g : '/', at: Date.now() }; return { page: here.page }; }
function where() { return here.page; }
// Son okunan liste (sesli onay "ikinciyi onayla" icin; services/operator/voice-approve.js). Yalniz tur ve onay kimlikleri.
function lastList(now = Date.now()) { const l = fresh(now); return l ? { kind: l.kind, ids: l.items.map(i => i.id) } : null; }
function reset() { last = null; here = { page: '/', at: 0 }; }

module.exports = { VERSION, LIMITS, PAGES, parse, match, run, setHere, where, lastList, reset, norm, approvalLabel, screenText };
