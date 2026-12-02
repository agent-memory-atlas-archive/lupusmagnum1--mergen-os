'use strict';
// Mergen OS - Ayar katalogu (settings-catalog/1). Plan: docs/AYARLAR-SADELESTIRME-PLANI.md (A1, kullanici onayi 2026-10-20).
// Tek kaynak: her ayarin adi, es anlamlilari, simdiki degeri ve nasil degistirilecegi. Degerleri MEVCUT kodlar degistirir
// (ops.setMode, guard, quiet-hours, media, HUD tercihleri); katalog yalniz onlari adresler. Yeni ayar sistemi DEGILDIR.
// Yerel eslesme (match) saf ve modelsizdir: dil modeli yokken de calisir, bedavadir.
// Yetki: 'free' = HUD'dan ve ajan aracindan degisir; 'hud' = yalniz kullanicinin HUD'daki istegiyle (ajan araci degistiremez);
// 'screen' = hicbir yoldan degismez, yalniz ilgili sayfaya/dugmeye goturulur (ornek: kill switch'i kapatmak).
// Gizli deger (anahtar, belirtec) bu katalogdan GECMEZ: baglanti satirlari yalniz durum okur, kurulum sayfasina goturur.

const VERSION = 'settings-catalog/1';

// Turkce harfleri katlar, aksanlari ve noktalamayi atar; Latin disi harfler (Kiril, Arap, CJK) korunur: "Temayı AÇ!" -> "temayi ac"
function fold(s) {
  return String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/̇/g, '').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/ö/g, 'o').replace(/ç/g, 'c').normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
// Bosluksuz yazilan diller (Cince, Japonca; Korecede ekler bitisik): ifade sozcuk basinda degil metnin icinde aranir
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
// Sozcuk eslesmesi: tam ayni ya da (en az 4 harfli kok icin) Turkce ek almis hali ("kapat" -> "kapatir", "kapatin")
const wordHit = (tokens, words) => tokens.some(t => words.some(w => t === w || (w.length >= 4 && t.startsWith(w) && t.length - w.length <= 4)));
const ON = ['ac', 'acar', 'acin', 'acsana', 'acik', 'on', 'enable', 'etkinlestir', 'aktiflestir', 'baslat', 'aktif',
  'activer', 'activar', 'attiva', 'attivare', 'ativar', 'aktivieren', 'einschalten', 'включи', 'включить'];
const OFF = ['kapat', 'kapali', 'off', 'disable', 'durdur', 'devre', 'iptal', 'kaldir', 'pasif',
  'desactiver', 'desactivar', 'disattiva', 'disattivare', 'desativar', 'deaktivieren', 'ausschalten', 'выключи', 'выключить', 'отключи'];
const Q = ['mi', 'mu', 'misin', 'midir', 'mudur', 'ne', 'nedir', 'nasil', 'neden', 'durum', 'durumu', 'status', 'what', 'is', 'how'];
// Sayfa satirlari: tek sozcuk ya da acma/gosterme istegi ("hafizayi ac"); "bunu hafizana kaydet" gibi is istekleri Mergen'e gider
const NAV = ['ac', 'acar', 'git', 'goster', 'sayfa', 'sayfasi', 'sayfasini', 'ayar', 'ayarlar', 'ayarlari', 'open', 'show', 'go', 'page', 'settings',
  'ouvrir', 'abrir', 'offne', 'oeffne', 'apri', 'открой'];
const isQuestion = (raw, tokens) => /\?/.test(String(raw || '')) || tokens.some(t => Q.includes(t));
function toggle(tokens) { if (wordHit(tokens, OFF)) return false; if (wordHit(tokens, ON)) return true; return undefined; }
const yesNo = { tr: v => (v ? 'Açık' : 'Kapalı'), en: v => (v ? 'On' : 'Off') };
const TOGGLE = [{ v: true, label: { tr: 'Açık', en: 'On' } }, { v: false, label: { tr: 'Kapalı', en: 'Off' } }];

// kind: 'client' (HUD tercihi; tarayicida uygulanir), 'server' (Mergen'de degisir), 'status' (yalniz okunur), 'page' (sayfaya goturur)
const ENTRIES = [
  { id: 'hud.theme', group: 'look', kind: 'client', pref: 'theme', can: 'free', go: '/', label: { tr: 'Tema', en: 'Theme' },
    words: ['tema', 'theme', 'koyu mod', 'dark mode', 'light mode', 'karanlik mod', 'aydinlik mod', 'thema', 'тема', 'テーマ', '테마', '主题', 'السمة'],
    values: [{ v: 'dark', label: { tr: 'Koyu', en: 'Dark' }, words: ['koyu', 'karanlik', 'dark', 'siyah', 'sombre', 'oscuro', 'dunkel', 'scuro', 'escuro', 'темная', 'темный', 'ダーク', '다크', '深色', 'داكن'] },
      { v: 'light', label: { tr: 'Açık', en: 'Light' }, words: ['acik', 'aydinlik', 'light', 'beyaz', 'clair', 'claro', 'hell', 'chiaro', 'светлая', 'светлый', 'ライト', '라이트', '浅色', 'فاتح'] },
      { v: 'system', label: { tr: 'Sistemle aynı', en: 'Follow system' }, words: ['sistem', 'system', 'otomatik', 'auto'] }] },
  { id: 'hud.view', group: 'look', kind: 'client', pref: 'view', can: 'free', go: '/', label: { tr: 'Görünüm', en: 'View' },
    words: ['gorunum', 'view', 'gelistirici gorunum', 'developer view', 'odak gorunum', 'sessiz gorunum', 'inceleme gorunum'],
    values: [{ v: 'normal', label: { tr: 'Normal', en: 'Normal' }, words: ['normal', 'standart', 'varsayilan', 'default'] },
      { v: 'focus', label: { tr: 'Odak', en: 'Focus' }, words: ['odak', 'focus'] },
      { v: 'quiet', label: { tr: 'Sessiz', en: 'Quiet' }, words: ['sessiz', 'sakin', 'quiet'] },
      { v: 'review', label: { tr: 'İnceleme', en: 'Review' }, words: ['inceleme', 'review'] },
      { v: 'developer', label: { tr: 'Geliştirici', en: 'Developer' }, words: ['gelistirici', 'developer', 'kod'] }] },
  { id: 'hud.density', group: 'look', kind: 'client', pref: 'density', can: 'free', go: '/', label: { tr: 'Yoğunluk', en: 'Density' },
    words: ['yogunluk', 'density', 'ekran yogun'],
    values: [{ v: 'calm', label: { tr: 'Ferah', en: 'Calm' }, words: ['ferah', 'sakin', 'calm', 'genis'] },
      { v: 'standard', label: { tr: 'Standart', en: 'Standard' }, words: ['standart', 'normal', 'standard'] },
      { v: 'dense', label: { tr: 'Sık', en: 'Dense' }, words: ['sik', 'dense', 'sikisik'] }] },
  { id: 'hud.motion', group: 'a11y', kind: 'client', pref: 'motion', can: 'free', go: '/', label: { tr: 'Animasyonlar', en: 'Animations' },
    words: ['animasyon', 'hareket', 'motion', 'animation'],
    values: [{ v: 'on', label: { tr: 'Açık', en: 'On' }, words: ON }, { v: 'reduced', label: { tr: 'Azaltılmış', en: 'Reduced' }, words: ['azalt', 'az', 'reduced', 'reduce'] },
      { v: 'off', label: { tr: 'Kapalı', en: 'Off' }, words: OFF }],
    parse: t => (wordHit(t, ['azalt', 'reduced', 'reduce']) ? 'reduced' : toggle(t) === true ? 'on' : toggle(t) === false ? 'off' : undefined) },
  // V6 (2026-10-25): Erisilebilirlik (Android gibi; her biri ayri, varsayilan kapali; HUD tercihi, apps/hud/assets/hud-a11y.js uygular)
  { id: 'hud.a11y.all', group: 'a11y', kind: 'client', pref: 'a11yAll', can: 'free', go: '/settings', label: { tr: 'Erişilebilirliğin hepsi (Ctrl+Alt+A)', en: 'All accessibility (Ctrl+Alt+A)' },
    words: ['erisilebilirlik', 'erisilebilirligi', 'accessibility', 'erisilebilirlik kisayolu', 'gorme engelli modu'], values: TOGGLE, parse: toggle },
  { id: 'hud.a11y.results', group: 'a11y', kind: 'client', pref: 'a11yResults', can: 'free', go: '/settings', label: { tr: 'Sesli sonuçlar', en: 'Spoken results' },
    words: ['sesli sonuc', 'sonuclari sesli', 'is bitince soyle', 'spoken results', 'speak results'], values: TOGGLE, parse: toggle },
  { id: 'hud.a11y.narrate', group: 'a11y', kind: 'client', pref: 'a11yNarrate', can: 'free', go: '/settings', label: { tr: 'Ekranı sesli anlat', en: 'Narrate the screen' },
    words: ['ekrani sesli anlat', 'ekran anlatici', 'sesli anlatim', 'narrate screen', 'screen narration', 'narrate the screen'], values: TOGGLE, parse: toggle },
  { id: 'hud.a11y.longer', group: 'a11y', kind: 'client', pref: 'a11yLonger', can: 'free', go: '/settings', label: { tr: 'Daha uzun süreler', en: 'Longer timeouts' },
    words: ['daha uzun sure', 'uzun sureler', 'bildirimler uzun', 'longer timeouts', 'longer time'], values: TOGGLE, parse: toggle },
  { id: 'hud.a11y.easy', group: 'a11y', kind: 'client', pref: 'a11yEasy', can: 'free', go: '/settings', label: { tr: 'Kolay okuma', en: 'Easy reading' },
    words: ['kolay okuma', 'yazilari buyut', 'buyuk yazi', 'yazi buyut', 'yuksek karsitlik', 'easy reading', 'bigger text', 'large text', 'high contrast', 'yazilari kucult', 'smaller text'], values: TOGGLE,
    parse: tk => { const v = toggle(tk); if (v !== undefined) return v; if (wordHit(tk, ['buyut', 'buyusun', 'bigger', 'larger', 'enlarge'])) return true; if (wordHit(tk, ['kucult', 'smaller'])) return false; return undefined; } },
  // V1 (2026-10-24): arayuz dili (HUD tercihi; butun sayfalar buna bagli)
  { id: 'hud.lang', group: 'look', kind: 'client', pref: 'lang', can: 'free', go: '/', label: { tr: 'Arayüz dili', en: 'Interface language' },
    words: ['arayuz dili', 'ekran dili', 'dil ayari', 'dili', 'dilini', 'language', 'langue', 'idioma', 'sprache', 'lingua', 'язык', '言語', '언어', '语言', 'اللغة'],
    values: [['en', 'English', ['ingilizce', 'english', 'anglais', 'ingles', 'englisch', 'inglese', 'английский', '英語', '영어', '英语']],
      ['tr', 'Türkçe', ['turkce', 'turkish', 'turc', 'turco', 'turkisch', 'турецкий', 'トルコ語', '터키어', '土耳其语']],
      ['es', 'Español', ['ispanyolca', 'spanish', 'espanol', 'espagnol', 'spanisch', 'spagnolo', 'испанский', 'スペイン語', '스페인어', '西班牙语']],
      ['fr', 'Français', ['fransizca', 'french', 'francais', 'frances', 'franzosisch', 'francese', 'французский', 'フランス語', '프랑스어', '法语']],
      ['de', 'Deutsch', ['almanca', 'german', 'allemand', 'aleman', 'deutsch', 'tedesco', 'alemao', 'немецкий', 'ドイツ語', '독일어', '德语']],
      ['it', 'Italiano', ['italyanca', 'italian', 'italien', 'italiano', 'italienisch', 'итальянский', 'イタリア語', '이탈리아어', '意大利语']],
      ['pt', 'Português', ['portekizce', 'portuguese', 'portugais', 'portugues', 'portugiesisch', 'portoghese', 'португальский', 'ポルトガル語', '포르투갈어', '葡萄牙语']],
      ['ru', 'Русский', ['rusca', 'russian', 'russe', 'ruso', 'russisch', 'russo', 'русский', 'ロシア語', '러시아어', '俄语']],
      ['ar', 'العربية', ['arapca', 'arabic', 'arabe', 'arabisch', 'arabo', 'арабский', 'العربية', 'アラビア語', '아랍어', '阿拉伯语']],
      ['ja', '日本語', ['japonca', 'japanese', 'japonais', 'japones', 'japanisch', 'giapponese', 'японский', '日本語', '일본어', '日语']],
      ['ko', '한국어', ['korece', 'korean', 'coreen', 'coreano', 'koreanisch', 'корейский', '韓国語', '한국어', '韩语']],
      ['zh-CN', '中文', ['cince', 'chinese', 'chinois', 'chino', 'chinesisch', 'cinese', 'китайский', '中国語', '중국어', '中文', '汉语']]]
      .map(([v, name, words]) => ({ v, label: { tr: name, en: name }, words })) },
  // V1: ekran yardimcisi (kosedeki orb / centik). Kapatmak ve acmak geri alinabilir; yardimci yalniz bu bilgisayardaki Mergen ile konusur.
  { id: 'companion.enabled', group: 'look', kind: 'server', can: 'free', go: '/', label: { tr: 'Ekran yardımcısı (çentik)', en: 'Screen helper (notch)' },
    words: ['centik', 'centigi', 'centige', 'ekran yardimcisi', 'kose orbu', 'orb', 'notch', 'screen helper', 'companion', 'encoche',
      'asistente de pantalla', 'bildschirmhelfer', 'assistente schermo', 'assistente de tela', 'помощник экрана', 'ノッチ', '노치', '屏幕助手'],
    values: TOGGLE, parse: toggle,
    get: ({ services }) => { if (services && services.companion) return services.companion.enabled();
      try { const r = require('./db').db.prepare('SELECT v FROM ops_state WHERE k=?').get('companion'); return !(r && JSON.parse(r.v).enabled === false); } catch (e) { return true; } },
    set: (v, { services }) => { if (!services || !services.companion) throw new Error('ekran yardimcisi hazir degil'); const p = services.companion.setEnabled(!!v); if (p && p.catch) p.catch(() => {}); } },
  // V1: Mergen'in yanit ve video sesi (Supertonic M5 varsayilan; yalniz kurulu sesler secilir)
  { id: 'voice.style', group: 'look', kind: 'server', can: 'free', go: '/welcome', label: { tr: 'Mergen\'in sesi', en: 'Mergen\'s voice' },
    words: ['yanit sesi', 'yanit sesini', 'mergen sesi', 'mergenin sesi', 'konusma sesi', 'ses tonu', 'sesini degistir', 'reply voice', 'voice style', 'mergen voice',
      'voix de mergen', 'stimme', 'voz de mergen', 'voce di mergen', 'голос', '声', '음성', 'الصوت'],
    values: ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5'].map(v => ({ v, label: { tr: (v[0] === 'F' ? 'Kadın sesi ' : 'Erkek sesi ') + v[1], en: (v[0] === 'F' ? 'Female voice ' : 'Male voice ') + v[1] } })),
    parse: t => {
      const g = wordHit(t, ['kadin', 'female', 'femme', 'frau', 'mujer', 'donna', 'mulher', 'женский']) ? 'F' : wordHit(t, ['erkek', 'male', 'homme', 'mann', 'hombre', 'uomo', 'homem', 'мужской']) ? 'M' : null;
      if (!g) return undefined; const N = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, one: 1, two: 2, three: 3, four: 4, five: 5 };
      const n = t.map(x => N[x] || Number(x)).find(x => x >= 1 && x <= 5); return g + (n || (g === 'M' ? 5 : 1));
    },
    available: v => require('../voice/voice-style').installed().includes(v), unavailable: { error: 'NOT_INSTALLED', go: '/voice-packs' },
    get: () => require('../voice/voice-style').get(), set: v => { require('../voice/voice-style').set(v); } },

  { id: 'ops.focus', group: 'work', kind: 'server', can: 'free', go: '/operator', label: { tr: 'Odak modu', en: 'Focus mode' },
    words: ['odak modu', 'odaklanma', 'focus mode', 'rahatsiz etme', 'gece modu', 'night mode', 'dnd', 'dikkat modu'],
    values: [{ v: 'normal', label: { tr: 'Normal', en: 'Normal' } }, { v: 'focus', label: { tr: 'Odak', en: 'Focus' } },
      { v: 'night', label: { tr: 'Gece', en: 'Night' } }, { v: 'dnd', label: { tr: 'Rahatsız etme', en: 'Do not disturb' } }],
    parse: t => (wordHit(t, OFF) || wordHit(t, ['normal']) ? 'normal' : wordHit(t, ['gece', 'night']) ? 'night' : wordHit(t, ['rahatsiz', 'dnd']) ? 'dnd'
      : wordHit(t, ON) || wordHit(t, ['odak', 'focus', 'odaklan']) ? 'focus' : undefined),
    get: ({ services }) => ((services && services.ops && services.ops.mode()) || {}).name || 'normal',
    set: (v, { services }) => { if (!services || !services.ops) throw new Error('ops hazir degil'); services.ops.setMode(v); } },
  { id: 'ops.quiet_hours', group: 'work', kind: 'server', can: 'free', go: '/operator', label: { tr: 'Sessiz saatler', en: 'Quiet hours' },
    words: ['sessiz saat', 'quiet hours', 'sessiz saatler'], values: TOGGLE, parse: toggle,
    get: () => !!require('../operator/quiet-hours').get().enabled,
    set: v => { require('../operator/quiet-hours').set({ enabled: !!v }); } },
  // Serbest metinli ayar (text): deger listeden degil kullanicinin yazdigindan gelir; koda sehir yazilmaz, "beni tani" profiline kaydedilir
  { id: 'profile.city', group: 'work', kind: 'server', can: 'free', go: '/welcome', label: { tr: 'Yaşadığın şehir', en: 'Your city' },
    words: ['sehrim', 'yasadigim sehir', 'yasadigim sehri', 'yasadigim yer', 'yasadigim yeri', 'konumum', 'sehir ayari', 'ev sehrim', 'my city', 'home city', 'my location'],
    text: { max: 60, test: v => /^[\p{L}][\p{L} .'-]{1,59}$/u.test(v) },
    parseRaw: raw => {
      const s = String(raw || '').replace(/[?!.]+$/g, '')
        .replace(/(şehrimi|şehrim|sehrimi|sehrim|yaşadığım (şehri|şehir|yeri|yer)|yasadigim (sehri|sehir|yeri|yer)|konumumu|konumum|ev şehrim|my city|home city|my location)(\s+(olarak|is|to))?/giu, ' ')
        .replace(/(^|\s)(yap|ayarla|değiştir|degistir|kaydet|olsun|olarak|set|change|=|:)(?=\s|$)/giu, ' ').replace(/\s+/g, ' ').trim();
      if (!s || /\b(ne|nedir|nerede|neresi|what|where)\b/i.test(s)) return undefined;
      return s.split(' ').map(w => w.charAt(0).toLocaleUpperCase('tr') + w.slice(1)).join(' ');
    },
    get: () => { try { const r = require('./db').db.prepare("SELECT v FROM ops_state WHERE k='homeCity'").get(); return r && r.v ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    set: v => { require('../operator/profile').set('city', v); } },
  { id: 'media.autopause', group: 'work', kind: 'server', can: 'free', go: '/', label: { tr: 'Müziği otomatik duraklat', en: 'Auto-pause music' },
    words: ['otomatik duraklat', 'muzigi duraklat', 'muzik duraklat', 'auto pause', 'autopause'], values: TOGGLE, parse: toggle,
    get: () => { const s = require('../operator/media').settings(); return !!(s.pauseOnVoice && s.pauseOnMeeting); },
    set: v => { require('../operator/media').setSettings({ pauseOnVoice: !!v, pauseOnMeeting: !!v }); } },
  { id: 'business.workdays', group: 'work', kind: 'server', can: 'free', go: '/business', label: { tr: 'Business iş günleri', en: 'Business workdays' },
    words: ['is gunleri', 'business workdays', 'calisma gunleri', 'workdays'],
    text: { max: 40, test: v => /^[0-6,\s;a-zA-ZçğıöşüÇĞİÖŞÜ]{1,40}$/.test(String(v || '')) },
    get: () => { try { const r = require('./db').db.prepare("SELECT v FROM ops_state WHERE k='business.workdays'").get(); return r && r.v ? JSON.parse(r.v) : '1,2,3,4,5'; } catch (e) { return '1,2,3,4,5'; } },
    set: v => { const { db } = require('./db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); const norm = require('../business/followups').normalizeWorkdays(v).join(','); db.prepare("INSERT INTO ops_state(k,v) VALUES ('business.workdays',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify(norm)); } },
  { id: 'business.activeCompany', group: 'work', kind: 'server', can: 'free', go: '/business', label: { tr: 'Aktif firma profili', en: 'Active company profile' },
    words: ['aktif firma', 'active company', 'business company', 'firma profili'],
    text: { max: 60, test: v => /^[a-z0-9_-]{1,60}$/i.test(String(v || '').trim()) },
    get: () => { try { const r = require('./db').db.prepare("SELECT v FROM ops_state WHERE k='business.activeCompany'").get(); return r && r.v ? JSON.parse(r.v) : ''; } catch (e) { return ''; } },
    set: v => { const { db } = require('./db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); db.prepare("INSERT INTO ops_state(k,v) VALUES ('business.activeCompany',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify(String(v || '').trim().toLowerCase())); } },
  { id: 'jobs.resourceGuard', group: 'work', kind: 'server', can: 'free', go: '/operator', label: { tr: 'Ağır iş öncesi kaynak yükü uyarısı', en: 'Pre-heavy job resource load warning' },
    words: ['kaynak yuk uyarisi', 'agir is yuk uyarisi', 'resource guard', 'load guard', 'cpu ram uyarisi'],
    values: TOGGLE, parse: toggle,
    get: () => {
      try {
        const { db } = require('./db');
        const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get('jobs:resourceGuard');
        return r ? JSON.parse(r.v) !== false : true;
      } catch (e) { return true; }
    },
    set: v => {
      try {
        const { db } = require('./db');
        db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run('jobs:resourceGuard', JSON.stringify(!!v));
      } catch (e) {}
    } },

  // Guvenlik: yerel modu ACMAK serbest; KAPATMAK veriyi yeniden buluta acar -> yalniz kullanicinin HUD istegiyle ('hud')
  { id: 'safety.local_only', group: 'safety', kind: 'server', can: 'hud', canTool: v => v === true, go: '/privacy', label: { tr: 'Sadece yerel mod', en: 'Local-only mode' },
    words: ['yerel mod', 'sadece yerel', 'local only', 'cevrimdisi mod', 'offline mode', 'buluta gonderme'], values: TOGGLE, parse: toggle,
    get: () => require('./guard').localOnly(), set: v => { require('./guard').setLocal(!!v, 'user'); } },
  // Kill switch: ACMAK her yoldan serbest; KAPATMAK yalniz HUD'daki kendi dugmesinden (tools.js kill_switch ile ayni kural)
  { id: 'safety.kill_switch', group: 'safety', kind: 'server', can: 'hud', confirm: true, canTool: v => v === true, canHud: v => v === true, go: '/safety', label: { tr: 'Acil durdurma (kill switch)', en: 'Kill switch' },
    words: ['kill switch', 'acil durdur', 'acil stop', 'her seyi durdur', 'emergency stop'], values: TOGGLE,
    parse: t => (wordHit(t, ['kapat', 'kaldir', 'off', 'disable', 'devre']) ? false : true),
    get: () => require('./guard').killed(), set: v => { require('./guard').setKill(!!v, 'user'); } },

  // V1: varsayilan dil modeli. Para ve veri yolunu degistirir -> riskli: HUD'da onay penceresi, ajan aracinda onay kuyrugu.
  // Yalniz anahtari girilmis saglayici secilir; yedekler korunur (yerel secimde buluta yedek dusurulur: yerelden buluta yedek yasak).
  { id: 'llm.default', group: 'models', kind: 'server', can: 'free', risky: () => true, go: '/llm', label: { tr: 'Varsayılan dil modeli', en: 'Default language model' },
    words: ['varsayilan model', 'varsayilan dil modeli', 'ana model', 'modeli', 'modelini', 'default model', 'ai model', 'modele gec', 'modele', 'modelo', 'modell', 'модель', 'モデル', '모델', '模型', 'النموذج'],
    values: [['gemini', 'Google Gemini', ['gemini', 'google']], ['openai', 'OpenAI', ['openai', 'gpt', 'chatgpt']], ['anthropic', 'Anthropic (Claude)', ['anthropic', 'claude']],
      ['openai_compat', 'OpenRouter / OpenAI uyumlu', ['openrouter', 'deepseek', 'uyumlu', 'compatible']], ['ollama', 'Ollama', ['ollama']], ['local', 'Yerel sunucu / Local server', ['yerel', 'local', 'lokal']]]
      .map(([v, name, words]) => ({ v, label: { tr: name, en: name }, words })),
    available: v => require('./model-policy').configured(v), unavailable: { error: 'NOT_CONFIGURED', go: '/llm' },
    get: () => { const s = require('./model-policy').selection(); return (s && s.default && s.default.provider) || 'gemini'; },
    set: v => {
      const MP = require('./model-policy'); const cur = MP.selection() || {}; if (cur.default && cur.default.provider === v) return;
      let fb = (cur.fallback || []).filter(x => x.provider !== v); if (MP.isLocal(v)) fb = fb.filter(x => MP.isLocal(x.provider));
      MP.setSelection({ default: { provider: v }, highReasoning: cur.highReasoning || null, sensitive: cur.sensitive || null, fallback: fb });
    } },
  // V1: harcama tavani (gunluk / haftalik / aylik, USD). Deger "llm-daily:2" bicimindedir. Dusurmek serbest; yukseltmek ya da ilk kez koymak riskli.
  // 2026-11-04: uzun videonun acilis gorselleri icin bulut gorsel modeli (services/video/cloud-image.js). Buluta yalniz sahne tarifi gider;
  // ucretlidir (gorsel basina ~0,04 $), bu yuzden yalniz yerel HUD'dan acilir/kapanir (ajan araci acamaz).
  { id: 'studio.cloudImages', group: 'models', kind: 'server', can: 'hud', go: '/settings', label: { tr: 'Bulut görseli (uzun video açılışı)', en: 'Cloud images (long video opening)' },
    words: ['bulut gorseli', 'bulut gorsel', 'bulutta gorsel', 'cloud image', 'cloud images', 'imagen', 'nano banana', 'gorsel kalitesi bulut'],
    values: TOGGLE, parse: toggle,
    get: () => require('../video/cloud-image').enabled(),
    set: v => { require('../video/cloud-image').setEnabled(!!v); } },
  { id: 'cost.limit', group: 'models', kind: 'server', can: 'free', go: '/llm', label: { tr: 'Harcama tavanı', en: 'Spending limit' },
    words: ['harcama tavani', 'harcama limiti', 'harcama siniri', 'butce limiti', 'butce tavani', 'maliyet tavani', 'maliyet limiti', 'gunluk butce', 'gunluk limit', 'gunluk tavan',
      'haftalik butce', 'haftalik limit', 'aylik butce', 'aylik limit', 'aylik tavan', 'spending limit', 'spend limit', 'budget limit', 'cost limit', 'daily budget', 'weekly budget',
      'monthly budget', 'spending cap', 'limite de gasto', 'presupuesto', 'plafond de depenses', 'ausgabenlimit', 'limite di spesa', 'limite de gastos', 'лимит расходов', '予算', '지출 한도', '예산', '预算', 'حد الإنفاق'],
    text: { max: 40, test: v => { const m = /^llm-(daily|weekly|monthly):(\d+(?:\.\d+)?)$/.exec(v); return !!m && Number(m[2]) >= 0.1 && Number(m[2]) <= 1000; } },
    parseRaw: raw => {
      const n = (String(raw || '').match(/(\d+(?:[.,]\d+)?)/) || [])[1]; if (!n) return undefined; const f = fold(raw);
      const scope = /haftalik|weekly|hebdo|wochen|semanal|settiman|недел|週|주간|每周|أسبوع/.test(f) ? 'llm-weekly' : /aylik|monthly|mensuel|monat|mensual|mensile|месяч|月|월|每月|شهر/.test(f) ? 'llm-monthly' : 'llm-daily';
      return scope + ':' + Number(n.replace(',', '.'));
    },
    coerce: v => { const s = String(v == null ? '' : v).trim(); return /^llm-(daily|weekly|monthly):/.test(s) ? s : (byId('cost.limit').parseRaw(s) || s); },
    fmt: (v, lang) => String(v || '').split(' · ').map(p => { const m = /^llm-(daily|weekly|monthly):(.+)$/.exec(p); if (!m) return p;
      const L = { daily: { tr: 'Günlük', en: 'Daily' }, weekly: { tr: 'Haftalık', en: 'Weekly' }, monthly: { tr: 'Aylık', en: 'Monthly' } }; return L[m[1]][lang === 'tr' ? 'tr' : 'en'] + ' $' + m[2]; }).join(' · '),
    beforeOf: v => { const scope = String(v).split(':')[0]; const b = require('../operator/cost-guard').budgets().find(x => x.scope === scope); return b ? scope + ':' + b.limit_usd : null; },
    risky: v => { const [scope, n] = String(v).split(':'); const b = require('../operator/cost-guard').budgets().find(x => x.scope === scope); return !b || Number(n) > Number(b.limit_usd); },
    get: () => require('../operator/cost-guard').budgets().map(b => b.scope + ':' + b.limit_usd).join(' · ') || null,
    set: v => { const [scope, n] = String(v).split(':'); require('../operator/cost-guard').setBudget(scope, Number(n)); } },
  { id: 'cost.status', group: 'models', kind: 'status', go: '/llm', label: { tr: 'Harcama ve bütçe', en: 'Spend and budget' },
    words: ['maliyet', 'harcama', 'butce', 'cost', 'spend', 'budget'],
    get: () => require('../operator/cost-guard').status().map(s => `${s.scope}: ~$${Number(s.spendUSD || 0).toFixed(2)}${s.limitUSD ? ' / $' + s.limitUSD : ''}`).join(' · ') },

  // Vizyon #14 (2026-11-05): OpenAI uyumlu yerel uc (services/openai-compat.js). Disaridan istemciye kapi actigi icin ACMAK yalniz
  // kullanicinin yerel HUD istegiyle; KAPATMAK ajan aracindan da serbest. Varsayilan kapali. Anahtar bu katalogdan gecmez (Kurulum sayfasi).
  { id: 'api.openai_compat', group: 'connections', kind: 'server', can: 'hud', canTool: v => v === false, go: '/setup', label: { tr: 'OpenAI uyumlu uç (diğer uygulamalar)', en: 'OpenAI-compatible endpoint (other apps)' },
    words: ['openai uyumlu uc', 'openai uyumlu api', 'openai compatible endpoint', 'openai compatible api', 'yerel api', 'local api', 'open webui', 'mergen api'],
    values: TOGGLE, parse: toggle,
    get: () => require('../openai-compat').enabled(), set: v => { require('../openai-compat').setEnabled(!!v); } },

  // Baglanti satirlari: connections-overview'dan yalniz DURUM okunur (deger yok); kurulum adimlari Setup Center'da
  ...[['llm', ['dil modeli', 'model anahtar', 'llm', 'yapay zeka model']], ['google', ['google baglanti', 'google hesab', 'gmail baglanti', 'takvim baglanti']],
    ['youtube', ['youtube baglanti', 'youtube bagli', 'youtube durum']], ['composio', ['composio', 'bagli uygulama']],
    ['telegram', ['telegram']], ['stock', ['stok gorsel', 'pexels', 'pixabay']]].map(([cid, words]) => ({
    id: 'connection.' + cid, group: 'connections', kind: 'status', connection: cid, words, askOnly: true })),

  { id: 'page.permissions', group: 'safety', kind: 'page', go: '/permissions', label: { tr: 'İzinler', en: 'Permissions' },
    words: ['izinler', 'izin ayar', 'yetkiler', 'permissions', 'guvenilir uygulama', 'guvenilir paket', 'trusted apps', 'kalici izin'] },
  { id: 'page.privacy', group: 'safety', kind: 'page', go: '/privacy', label: { tr: 'Gizlilik', en: 'Privacy' }, words: ['gizlilik', 'privacy', 'confidentialite', 'privacidad', 'datenschutz', 'конфиденциальность'] },
  { id: 'page.llm', group: 'models', kind: 'page', go: '/llm', label: { tr: 'Dil modeli seçimi', en: 'Language model choice' }, words: ['model sec', 'model degistir', 'dil modeli sec', 'change model'] },
  { id: 'page.voice', group: 'look', kind: 'page', go: '/voice-tr', label: { tr: 'Ses ayarları', en: 'Voice settings' }, words: ['ses ayar', 'voice settings', 'uyandirma sozcugu', 'hey mergen ayar', 'wake word'] },
  // V1: tepsideki her ayar sayfasina sesle de ulasilir ("hafizayi ac", "magaza"); tek sozcuk ya da acma istegi gerekir (NAV)
  ...[['mind', '/mind', 'Mergen\'in hatırladıkları', 'What Mergen remembers', 'safety', ['hafiza', 'hafizayi', 'hatirladiklarin', 'memory', 'what you remember']],
    ['accounts', '/accounts', 'Hesaplar ve parolalar', 'Accounts & passwords', 'safety', ['parolalar', 'sifreler', 'parola kasasi', 'hesap kasasi', 'passwords', 'password manager']],
    ['integrations', '/integrations', 'Hesaplar ve bağlantılar', 'Accounts & connections', 'connections', ['hesaplar ve baglantilar', 'hesap baglantilari', 'integrations', 'hesaplarim']],
    ['remote', '/remote', 'Telefon erişimi', 'Phone access', 'connections', ['telefon erisimi', 'telefondan erisim', 'uzaktan erisim', 'phone access']],
    ['pcuse', '/pcuse', 'Bilgisayar kullanımı', 'Computer use', 'safety', ['bilgisayar kullanimi', 'pc kullanimi', 'computer use', 'ekran kontrolu']],
    ['review', '/review', 'Özetler ve sessiz saatler', 'Summaries & quiet hours', 'work', ['ozetler', 'ozet ayar', 'gozden gecirme', 'summaries']],
    ['operator', '/operator', 'Günlük işler', 'Daily operations', 'work', ['gunluk isler', 'gunluk operasyon', 'daily operations']],
    ['skills', '/skills', 'Skill kütüphanesi', 'Skill library', 'work', ['skill kutuphanesi', 'skiller', 'beceriler', 'yetenekler', 'skill library', 'skills']],
    ['factory', '/factory', 'Skill atölyesi', 'Skill workshop', 'work', ['skill atolyesi', 'beceri atolyesi', 'skill workshop']],
    ['store', '/store', 'Mağaza', 'Store', 'work', ['magaza', 'store', 'marketplace']],
    ['automation', '/automation', 'Otomatikleşebilecek işler', 'Automatable tasks', 'work', ['otomasyon', 'otomasyonlar', 'automation', 'automatable']],
    ['devops', '/devops', 'Geliştirici araçları', 'Developer tools', 'work', ['gelistirici araclari', 'developer tools', 'devops']],
    ['voicepacks', '/voice-packs', 'Ses paketleri', 'Voice packs', 'look', ['ses paketleri', 'ses paketi', 'voice packs']],
    ['tour', '/tour', 'Mergen turu', 'Mergen tour', 'look', ['mergen turu', 'tanitim turu', 'tour']],
    ['capabilities', '/capabilities', 'Mergen neler yapabilir', 'What Mergen can do', 'look', ['yeteneklerin', 'neler yapabilirsin', 'what can you do', 'capabilities']],
    ['selftest', '/self-test', 'Deneme motoru', 'Self-test', 'work', ['deneme motoru', 'kendini test', 'self test', 'selftest']],
    ['welcome', '/welcome', 'Kurulum sihirbazı', 'Setup wizard', 'connections', ['kurulum sihirbazi', 'setup wizard']]]
    .map(([k, go, tr, en, group, words]) => ({ id: 'page.' + k, group, kind: 'page', go, label: { tr, en }, words })),
  { id: 'page.setup', group: 'connections', kind: 'page', go: '/setup', label: { tr: 'Bağlantılar ve kurulum', en: 'Connections and setup' }, words: ['baglantilar', 'kurulum', 'setup center', 'connections'] },
  { id: 'settings.index', group: 'index', kind: 'index', go: '/settings', label: { tr: 'Ayarlar', en: 'Settings' }, words: ['ayarlar', 'ayarlari', 'settings', 'tum ayar'] },
];
const GROUPS = { look: { tr: 'Görünüm ve ses', en: 'Look and voice' }, a11y: { tr: 'Erişilebilirlik', en: 'Accessibility' }, work: { tr: 'Çalışma düzeni', en: 'Work' }, safety: { tr: 'Güvenlik', en: 'Safety' },
  models: { tr: 'Model ve maliyet', en: 'Model and cost' }, connections: { tr: 'Bağlantılar', en: 'Connections' } };
const byId = id => ENTRIES.find(e => e.id === id) || null;
const MAX_WORDS = 7;   // uzun cumleler Mergen'e gider; yerel eslesme yalniz kisa komutlari yakalar
// Ifadeler ayni katlamadan gecer (aksanli yazilan "español" ile metin ayni bicime iner)
for (const e of ENTRIES) { e.words = e.words.map(fold); for (const o of e.values || []) if (o.words) o.words = o.words.map(fold); }
const phraseIn = (f, padded, w) => (UNSPACED.test(w) ? f.includes(w) : padded.includes(' ' + w));
// Degeri izinli bicime getirir (aractan metin gelir: 'true' -> true; harcama tavani "2" -> "llm-daily:2")
function normalize(e, value) {
  if ((value === 'true' || value === 'false') && e.values && e.values.some(o => typeof o.v === 'boolean')) return value === 'true';
  if (e.coerce) return e.coerce(value);
  if (e.text) return String(value == null ? '' : value).trim().slice(0, e.text.max);
  return value;
}
// Riskli degisiklik (para / veri yolu): HUD'da onay penceresi, ajan aracinda onay kuyrugu
function isRisky(e, value) { try { return !!(e && e.risky && e.risky(value)); } catch (er) { return true; } }

function connItem(cid, services) {
  try { const O = require('../connections-overview'); return O.overview(O.probe(services || {})).items.find(i => i.id === cid) || null; } catch (e) { return null; }
}
function labelOf(e, lang, services) {
  if (e.label) return e.label[lang] || e.label.en;
  if (e.connection) { try { const it = require('../connections-overview').ITEMS.find(i => i.id === e.connection); return it ? (it.label[lang] || it.label.en) : e.connection; } catch (er) { return e.connection; } }
  return e.id;
}
function valueLabel(e, v, lang) {
  if (e.fmt) return e.fmt(v, lang);
  const o = (e.values || []).find(x => x.v === v); if (o) return o.label[lang] || o.label.en;
  if (typeof v === 'boolean') return yesNo[lang === 'tr' ? 'tr' : 'en'](v);
  return v === undefined || v === null ? '' : String(v);
}
// Simdiki deger; client ayarlar sunucuda bilinmez (tarayici okur)
function current(e, ctx = {}) {
  if (e.kind === 'client' || e.kind === 'page' || e.kind === 'index') return null;
  if (e.connection) { const it = connItem(e.connection, ctx.services); return it ? it.status : 'missing'; }
  try { return e.get ? e.get(ctx) : null; } catch (er) { return null; }
}

// Saf yerel eslesme: { id, value?, question } ya da null. Yalniz kisa metin; en uzun ifade kazanir.
function match(text) {
  const f = fold(text); if (!f) return null; const tokens = f.split(' '); if (tokens.length > MAX_WORDS) return null;
  const padded = ' ' + f + ' '; let best = null;
  const scan = list => { for (const e of list) for (const w of e.words) if (phraseIn(f, padded, w) && (!best || w.length > best.w.length)) best = { e, w }; };
  scan(ENTRIES.filter(e => e.kind !== 'index')); if (!best) scan(ENTRIES.filter(e => e.kind === 'index'));   // "tema ayarlari" temaya gider, dizine degil
  if (!best) return null;
  const question = isQuestion(text, tokens), e = best.e;
  if (e.askOnly && !question) return null;   // "telegram botunu bagla" gibi komutlar Mergen'e gider; yalniz durum sorusu burada yanitlanir
  if (!e.values && !e.text && !question && tokens.length > 3) return null;   // "harcama raporu hazirla ve gonder" bir is istegidir, ayar degil
  // Sayfa satiri: ifadenin kendisinden fazlasi yazildiysa acma istegi aranir ("bunu hafizana kaydet" Mergen'e gider)
  if (e.kind === 'page' && !question && tokens.length > best.w.split(' ').length && !wordHit(tokens, NAV)) return null;
  let value;
  if (!question && e.text && e.parseRaw) value = e.parseRaw(text);
  else if (!question && e.values) {
    if (e.parse) value = e.parse(tokens);
    else {   // ifadenin kendi sozcukleri deger sayilmaz ("yogunluk" != "yogun"); ama ifadedeki tam deger sozcugu sayilir ("koyu mod")
      const pw = best.w.split(' '); const rest = tokens.filter(t => !pw.includes(t) || e.values.some(o => o.words && o.words.includes(t)));
      const hit = e.values.find(o => o.words && (wordHit(rest, o.words) || o.words.some(w => UNSPACED.test(w) && f.includes(w)))); value = hit ? hit.v : undefined;
    }
  }
  return { id: e.id, value, question };
}

// Kartta gosterilecek ozet (HUD ve arac ayni bilgiyi kullanir)
function describe(e, ctx = {}, lang = 'tr') {
  const cur = current(e, ctx); const out = { id: e.id, group: e.group, groupLabel: GROUPS[e.group] ? GROUPS[e.group][lang] || GROUPS[e.group].en : '', kind: e.kind, label: labelOf(e, lang, ctx.services), go: e.go || null };
  if (e.pref) out.pref = e.pref; if (e.confirm) out.confirm = true;
  if (cur !== null && cur !== undefined) { out.current = cur; out.currentLabel = e.connection ? statusLabel(cur, lang) : valueLabel(e, cur, lang); }
  if (e.connection) { const it = connItem(e.connection, ctx.services); if (it) { out.go = it.go; if (it.note) out.note = it.note[lang] || it.note.en || it.note; } }
  // Secenekler: yalniz kullanilabilir olanlar (anahtari girilmis model, kurulu ses); riskli secenek isaretlenir
  if (e.values) out.options = e.values.filter(o => { try { return !e.available || e.available(o.v); } catch (er) { return false; } })
    .map(o => ({ value: o.v, label: o.label[lang] || o.label.en, ...(isRisky(e, o.v) ? { risky: true } : {}) }));
  if (e.text) out.text = { max: e.text.max };
  return out;
}
function statusLabel(s, lang) {
  const L = { connected: { tr: 'Bağlı ✓', en: 'Connected ✓' }, partial: { tr: 'Yarım', en: 'Partly set up' }, missing: { tr: 'Bağlı değil', en: 'Not connected' } };
  return (L[s] || L.missing)[lang === 'tr' ? 'tr' : 'en'];
}
function catalog(ctx = {}, lang = 'tr') {
  return Object.keys(GROUPS).map(g => ({ group: g, label: GROUPS[g][lang] || GROUPS[g].en, items: ENTRIES.filter(e => e.group === g).map(e => describe(e, ctx, lang)) }));
}

// Degistirme: via = 'hud' (kullanici HUD'da yazdi/tikladi) ya da 'tool' (ajan araci). Deger katalogdaki izinli degerlerle sinanir.
// Riskli degisiklik: HUD'da confirmed (kullanici onay penceresinde "evet" dedi), aracta approved (onay kuyrugundan) olmadan yapilmaz.
function apply(id, value, { via = 'tool', services = null, confirmed = false, approved = false } = {}) {
  const e = byId(id); if (!e) return { ok: false, error: 'UNKNOWN_SETTING' };
  value = normalize(e, value);
  if (e.text) { if (!e.text.test(value)) return { ok: false, error: 'INVALID_VALUE' }; }
  else if (!e.values || !e.values.some(o => o.v === value)) return { ok: false, error: 'INVALID_VALUE' };
  if (e.kind !== 'server' && e.kind !== 'client') return { ok: false, error: 'READ_ONLY', go: e.go };
  const allowed = via === 'hud' ? (e.can === 'free' || e.can === 'hud') && (!e.canHud || e.canHud(value)) : e.can === 'free' || (!!e.canTool && e.canTool(value));
  if (!allowed) return { ok: false, error: 'SCREEN_ONLY', go: e.go };
  let usable = true; try { usable = !e.available || e.available(value); } catch (er) { usable = false; }
  if (!usable) return { ok: false, ...(e.unavailable || { error: 'UNAVAILABLE' }), go: (e.unavailable && e.unavailable.go) || e.go };
  if (isRisky(e, value) && !(via === 'hud' ? confirmed : approved)) {
    const summary = { tr: `${labelOf(e, 'tr')}: ${valueLabel(e, value, 'tr')}`, en: `${labelOf(e, 'en')}: ${valueLabel(e, value, 'en')}` };
    return { ok: false, error: via === 'hud' ? 'NEEDS_CONFIRM' : 'NEEDS_APPROVAL', value, summary, go: e.go };
  }
  const labels = { tr: valueLabel(e, value, 'tr'), en: valueLabel(e, value, 'en') };   // kart ve sesli ozet icin okunur deger
  if (e.kind === 'client') {
    try { const G = require('./guard'); if (via === 'tool' && G.eventBus) G.eventBus.emit('hud:pref', { key: e.pref, value }); } catch (er) {}
    return { ok: true, client: { pref: e.pref, value }, labels };
  }
  const before = e.beforeOf ? e.beforeOf(value) : current(e, { services });
  try { e.set(value, { services }); } catch (er) { return { ok: false, error: 'SET_FAILED', detail: String(er.message || er).slice(0, 200) }; }
  try { require('./db').audit(via === 'hud' ? 'user' : 'mergen', 'settings:set', `${id} ${JSON.stringify(before)} -> ${JSON.stringify(value)}`); } catch (er) {}
  return { ok: true, before, value, labels };
}

// Aracin riski cagriya gore: riskli ayar degisikligi (model, harcama tavanini yukseltmek) 'write' -> ajan onay kuyruguna koyar
function toolRisk(services, a) {
  if (!a || a.action !== 'set') return 'internal'; const e = byId(String(a.id || '')); if (!e) return 'internal';
  try { return isRisky(e, normalize(e, a.value)) ? 'write' : 'internal'; } catch (er) { return 'write'; }
}
const TOOLS = [{
  name: 'settings', risk: toolRisk,
  description: 'Mergen ve HUD ayarlarini bulur, gosterir, degistirir: tema, gorunum, arayuz dili, odak modu, sessiz saatler, muzigi otomatik duraklatma, ekran yardimcisi (centik), Mergen\'in sesi (F1-F5, M1-M5), varsayilan dil modeli (gemini, openai, anthropic, openai_compat, ollama, local), harcama tavani (deger "llm-daily:2", "llm-weekly:5", "llm-monthly:15"), sadece yerel mod, kill switch, harcama durumu, baglanti durumlari (Telegram, YouTube, Google...) ve ayar sayfalari. action=find query ile arar; get id ile simdiki degeri; set id+value ile degistirir. Model degistirmek ve harcama tavanini yukseltmek onay kuyruguna gider. Bazi ayarlar yalniz ekrandan degisir (kill switch kapatma, yerel modu kapatma): o zaman kullaniciyi go sayfasina yonlendir. Anahtar/belirtec ASLA bu aracla alinmaz; kurulum sayfasina yonlendir.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['find', 'get', 'set'] }, query: { type: 'string' }, id: { type: 'string' }, value: { type: 'string', description: 'yeni deger; acik/kapali ayarlarda true ya da false' } }, required: ['action'] },
  run: (a, c) => {
    const services = c && c.services; a = a || {};
    if (a.action === 'set') return JSON.stringify(apply(String(a.id || ''), a.value, { via: 'tool', services, approved: !!(c && c.approved) }));
    if (a.action === 'get') { const e = byId(String(a.id || '')); return JSON.stringify(e ? describe(e, { services }) : { error: 'UNKNOWN_SETTING' }); }
    const m = a.query ? match(a.query) : null;
    if (m) return JSON.stringify({ match: describe(byId(m.id), { services }), suggestedValue: m.value });
    const q = fold(a.query); const hits = q ? ENTRIES.filter(e => e.words.some(w => w.includes(q) || q.includes(w)) || fold(labelOf(e, 'tr')).includes(q)) : ENTRIES;
    return JSON.stringify({ results: hits.slice(0, 8).map(e => describe(e, { services })) });
  },
}];

module.exports = { VERSION, ENTRIES, GROUPS, fold, match, describe, catalog, apply, current, byId, isRisky, normalize, TOOLS };
