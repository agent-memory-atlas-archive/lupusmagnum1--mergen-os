// Mergen OS - medya kumandasi (media/1). Kullanici karari 2026-10-11: muzik ve video uygulamalari PowerShell olmadan yonetilir.
// Is, tek seferlik calisan sidecars/media_ctl.py betigine verilir (Windows medya oturumu + medya tuslari + ses karistirici).
// Bu modul: (1) iki arac (media_control, media_now_playing), (2) "Mergen dinlerken/konusurken ve toplanti kaydinda muzigi duraklat"
// kancalari. Yalniz KENDI duraklattigini geri baslatir. Kabuk yok; komut metni disaridan gelmez (sabit betik + JSON istek).
// Ag YALNIZ "sunu cal" icin: YouTube ve Dailymotion'da ilk sonucun kimligi okunur (resolveDirect); baska ag cagrisi yok.
// Pencereyi one alan klavye yolu (sidecars/focus_keys.py) yalniz kullanici acikca sarma ya da calma istediginde calisir.
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const REPO = path.resolve(__dirname, '..', '..');
const SCRIPT = path.join(REPO, 'sidecars', 'media_ctl.py');
const FOCUS_SCRIPT = path.join(REPO, 'sidecars', 'focus_keys.py');
const KEY = 'media:settings', DEFAULTS = Object.freeze({ pauseOnVoice: true, pauseOnMeeting: true });
const ACTIONS = Object.freeze({ play_pause: 'toggle', play: 'play', pause: 'pause', next: 'next', previous: 'previous', stop: 'stop', volume_up: 'volume_up', volume_down: 'volume_down', mute: 'mute',
  volume_set: 'volume_set', app_volume: 'app_volume', app_mute: 'app_mute', app_unmute: 'app_mute', volume_list: 'volume_list', seek_forward: 'seek', seek_back: 'seek', seek_to: 'seek_to', play_query: 'play_query', output_list: 'output_list', output_set: 'output_set' });
const fail = (code, message) => Object.assign(new Error(message || code), { code });

function python() { let sk = null; try { sk = require('../core/paths').SK; } catch (e) {} for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) { const p = path.join(d, 'wake', '.venv', 'Scripts', 'python.exe'); if (fs.existsSync(p)) return p; } return null; }

// Saf: arac girdisi -> betik istegi. Bilinmeyen eylem ve sinir disi deger reddedilir.
function request(args = {}) {
  const a = String(args.action || ''); if (!Object.prototype.hasOwnProperty.call(ACTIONS, a)) throw fail('MEDIA_ACTION', 'Bilinmeyen medya eylemi: ' + a);
  if (a === 'play_query') return { action: 'play_query', ...playUrl(args.query, args.service) };
  const req = { action: ACTIONS[a] }; const app = args.app == null ? '' : String(args.app).trim().slice(0, 40);
  if (app) { if (!/^[\p{L}\p{N} ._-]+$/u.test(app)) throw fail('MEDIA_APP', 'Uygulama adi gecersiz.'); req.app = app; }
  if (a === 'seek_forward' || a === 'seek_back') { const s = Math.min(3600, Math.max(1, Number(args.seconds) || 10)); req.seconds = a === 'seek_back' ? -s : s; }
  if (a === 'seek_to') { const s = Number(args.seconds); if (!Number.isFinite(s) || s < 0 || s > 86400) throw fail('MEDIA_SECONDS', 'seek_to icin saniye gerekli.'); req.seconds = s; }
  if (a === 'volume_set' || a === 'app_volume') { const l = Number(args.level); if (!Number.isFinite(l) || l < 0 || l > 100) throw fail('MEDIA_LEVEL', 'Ses duzeyi 0-100 olmali.'); req.level = Math.round(l); }
  if ((a === 'app_volume' || a === 'app_mute' || a === 'app_unmute') && !req.app) throw fail('MEDIA_APP', 'Bu eylem icin uygulama adi gerekli (ornek: spotify, chrome).');
  if (a === 'app_mute') req.mute = true; if (a === 'app_unmute') req.mute = false;
  if (a === 'output_set') { const d = String(args.device == null ? '' : args.device).trim().slice(0, 60); if (d.length < 2 || !/^[\p{L}\p{N} ()._+&'-]+$/u.test(d)) throw fail('MEDIA_DEVICE', 'Ses cikisi adi gerekli (once output_list ile adlara bak).'); req.device = d; }
  if (a === 'volume_up' || a === 'volume_down') req.times = Math.min(25, Math.max(1, Math.round(Number(args.steps) || 5)));
  return req;
}

function run(req, { exec = execFile, py = python(), timeout = 8000, script = SCRIPT } = {}) {
  return new Promise((resolve, reject) => {
    const safety = require('../core/safety'); if (safety.blocked('medya kumandasi')) return reject(fail('TEST_MODE', '[TEST-MODE] Medya kumandasi calistirilmadi.'));
    if (!py || !fs.existsSync(script)) return reject(fail('MEDIA_NOT_INSTALLED', 'Medya kumandasi icin Python ortami bulunamadi.'));
    exec(py, ['-u', script, JSON.stringify(req)], { env: safety.childEnv({ extra: { PYTHONIOENCODING: 'utf-8' } }), windowsHide: true, timeout, maxBuffer: 1 << 20 }, (err, stdout) => {
      let out = null; try { out = JSON.parse(String(stdout || '').trim().split('\n').pop()); } catch (e) {}
      if (!out) return reject(fail('MEDIA_FAILED', 'Medya betigi yanit vermedi' + (err ? ': ' + String(err.message).slice(0, 120) : '.')));
      resolve(out);
    });
  });
}

const clock = s => { s = Math.max(0, Math.round(Number(s) || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const appName = id => String(id || '').replace(/\.exe$/i, '').replace(/^.*!/, '').split(/[._]/)[0] || 'uygulama';
// Saf: betik yaniti -> modele ve kullaniciya kisa metin
function describeNow(out) {
  const ss = (out && out.sessions) || []; if (!ss.length) return 'Su an medya oturumu acik degil (calan bir sey yok ya da uygulama Windows\'a bildirmiyor).';
  return ss.map(s => `${s.playing ? 'CALIYOR' : s.status === 'paused' ? 'DURAKLATILDI' : s.status.toUpperCase()} · ${appName(s.app)}: ${s.title || '(baslik yok)'}${s.artist ? ' — ' + s.artist : ''}${s.album ? ' [' + s.album + ']' : ''}` +
    (s.durationSec ? ` · ${clock(s.positionSec)} / ${clock(s.durationSec)}` : '') + (s.canSeek ? '' : ' · sarma desteklenmiyor')).join('\n');
}
function describeAction(action, out) {
  const why = { SEEK_UNSUPPORTED: 'Bu uygulama ileri-geri sarmayi Windows uzerinden desteklemiyor.', SEEK_REFUSED: 'Uygulama sarma istegini reddetti.', REFUSED: 'Uygulama istegi reddetti.', NO_MEDIA_SESSION: 'Acik bir medya oturumu yok.', WINDOW_NOT_FOUND: 'Bu uygulama sarmayi Windows uzerinden desteklemiyor; klavye yedegi icin oynatici penceresi de bulunamadi.', FOCUS_REFUSED: 'Bu uygulama sarmayi desteklemiyor; oynatici penceresi one alinamadigi icin klavye yedegi de kullanilamadi.',
    SESSION_API_MISSING: 'Medya oturumu paketi kurulu degil.', APP_NOT_PLAYING_AUDIO: 'Bu adla ses calan bir uygulama yok. Ses calanlar: ' + ((out && out.apps) || []).join(', '), UNKNOWN_ACTION: 'Bilinmeyen eylem.', OUTPUT_NOT_FOUND: 'Bu adla etkin bir ses cikisi yok. Etkin cikislar: ' + ((out && out.devices) || []).map(d => d.name).join('; '), OUTPUT_AMBIGUOUS: 'Birden fazla cikis eslesti, daha acik bir ad gerekli: ' + ((out && out.devices) || []).map(d => d.name).join('; '), OUTPUT_REFUSED: 'Windows varsayilan ses cikisini degistirmedi.' };
  if (!out || out.ok === false) return 'YAPILAMADI: ' + (why[out && out.code] || (out && (out.error || out.code)) || 'bilinmeyen hata');
  if (action === 'output_list') return 'Ses cikislari: ' + ((out.devices || []).map(d => d.name + (d.default ? ' (su anki)' : '')).join('; ') || 'etkin cikis yok');
  if (action === 'output_set') return out.already ? `Ses cikisi zaten: ${out.device}` : `Tamam: ses cikisi -> ${out.device}`;
  if (action === 'volume_list') return 'Ses calan uygulamalar: ' + (out.apps || []).map(a => `${appName(a.app)} %${a.level}${a.muted ? ' (sessiz)' : ''}`).join(', ');
  if (out.via === 'keyboard') return `Tamam: ${action} -> klavye kisayoluyla yaklasik ${Math.abs(out.approxSec || 0)} sn (oynatici penceresi one alindi; uygulamanin tepki verdigi dogrulanamaz)`;
  const tail = out.via === 'key' ? ' (medya tusuyla; uygulamanin tepki verdigi dogrulanamaz)' : out.app ? ` (${appName(out.app)}${out.title ? ': ' + out.title : ''})` : out.apps ? ` (${out.apps.map(appName).join(', ')})` : '';
  return 'Tamam: ' + action + (out.positionSec != null ? ' -> ' + clock(out.positionSec) : '') + (out.level != null ? ' -> %' + out.level : '') + tail;
}

// ---- "sunu cal": servisin arama sayfasini acar (calmaya baslatmaz; ilk sonuca kullanici ya da sonraki komut basar). Sorgu yalniz URL icinde, kabuk yok.
const SERVICES = Object.freeze({ spotify: q => 'spotify:search:' + q, youtube_music: q => 'https://music.youtube.com/search?q=' + q, youtube: q => 'https://www.youtube.com/results?search_query=' + q, deezer: q => 'https://www.deezer.com/search/' + q, dailymotion: q => 'https://www.dailymotion.com/search/' + q });
function playUrl(query, service) {
  const q = String(query || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120); if (!q) throw fail('MEDIA_QUERY', 'Ne calinacagi belirtilmedi.');
  const s = Object.prototype.hasOwnProperty.call(SERVICES, service) ? service : 'youtube_music'; return { service: s, url: SERVICES[s](encodeURIComponent(q)), query: q };
}
// Dogrudan baglanti: aramanin ILK sonucunun kimligi okunur; sayfadan yalniz bicimi dogrulanan kimlik alinir (baska hicbir metin kullanilmaz).
const DIRECT = Object.freeze({ youtube: 'https://www.youtube.com/watch?v=', youtube_music: 'https://music.youtube.com/watch?v=', dailymotion: 'https://www.dailymotion.com/video/' });
async function resolveDirect(p, { fetchImpl = globalThis.fetch, timeoutMs = 6000 } = {}) {
  if (!DIRECT[p.service] || typeof fetchImpl !== 'function') return null; const q = encodeURIComponent(p.query), signal = AbortSignal.timeout(timeoutMs);
  try {
    if (p.service === 'dailymotion') { const r = await fetchImpl('https://api.dailymotion.com/videos?fields=id&limit=1&search=' + q, { signal }); if (!r.ok) return null; const j = await r.json(); const id = String((j && j.list && j.list[0] && j.list[0].id) || ''); return /^[a-z0-9]{5,12}$/i.test(id) ? DIRECT.dailymotion + id : null; }
    const r = await fetchImpl('https://www.youtube.com/results?sp=EgIQAQ%253D%253D&search_query=' + q, { headers: { 'accept-language': 'en' }, signal }); if (!r.ok) return null;
    const m = /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"/.exec(await r.text()); return m ? DIRECT[p.service] + m[1] : null;
  } catch (e) { return null; }
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// "sunu cal": (1) YouTube / YouTube Music / Dailymotion: ilk sonucun kendi adresi acilir; kendiliginden baslamazsa oynat kisayolu gonderilir; (2) Spotify: arama acilir,
// pencerede Enter denenir; (3) Deezer ve bulunamayan sonuc: arama acilir. Sonra calmanin basladigi medya oturumundan DOGRULANIR; dogrulanamazsa acikca soylenir.
async function playQuery(query, service, { exec = execFile, fetchImpl, runImpl = run, sleep = wait, tries = 6 } = {}) {
  const p = playUrl(query, service); const safety = require('../core/safety'); if (safety.blocked('medya arama')) throw fail('TEST_MODE', '[TEST-MODE] Medya aramasi acilmadi.');
  try { require('../core/egress-log').record('web', p.service, 'search_query', p.query.length); } catch (e) {}   // arama sozcugu o servise gider: disari cikan veri sayacina yazilir
  const playing = async () => { try { return (((await runImpl({ action: 'now' })) || {}).sessions || []).filter(x => x.playing).map(x => String(x.title || '')); } catch (e) { return []; } };
  const before = await playing(); const direct = await resolveDirect(p, { fetchImpl });
  exec('rundll32.exe', ['url.dll,FileProtocolHandler', direct || p.url], { env: safety.childEnv(), windowsHide: true, timeout: 15000 }, () => {});
  let how = direct ? 'ilk sonuc dogrudan acildi' : 'arama acildi';
  if (!direct && p.service === 'spotify') { await sleep(3500); try { const k = await runImpl({ action: 'confirm' }, { script: FOCUS_SCRIPT }); if (k && k.ok) how = 'arama acildi ve Enter ile ilk sonuc denendi'; } catch (e) {} }
  for (let i = 0; i < tries; i++) { await sleep(2000); const now = (await playing()).find(t => t && !before.includes(t));
    // Tarayici disaridan acilan sekmede otomatik oynatmayi engelleyebilir: iki bakista baslamadiysa pencereye BIR KEZ oynat kisayolu gonderilir.
    if (!now && direct && i === 1) { try { const k = await runImpl({ action: 'start', service: p.service }, { script: FOCUS_SCRIPT }); if (k && k.ok) how = 'ilk sonuc acildi ve oynat kisayolu gonderildi'; } catch (e) {} }
    if (now) return `${p.service}: "${p.query}" icin ${how}. CALIYOR: ${now.slice(0, 120)}`; }
  return `${p.service}: "${p.query}" icin ${how}, ama calmanin basladigi DOGRULANAMADI (medya oturumu yeni bir parca bildirmedi). Kullaniciya bunu soyle; isterse delegate_to role=operator ile ekrana bakip ilk sonucun oynat dugmesine tiklanabilir.`;
}

// Sarma yedegi: medya oturumu sarmayi desteklemiyorsa oynatici penceresi one alinip ok tuslari gonderilir. YALNIZ acik ileri/geri sarma isteginde
// (seek_to haric: klavyeyle kesin konuma gidilemez). Pencere, calan parcanin basligindan ya da uygulama adindan bulunur.
async function seekFallback(a, out, { runImpl = run } = {}) {
  if (!out || out.code !== 'SEEK_UNSUPPORTED' || (a.action !== 'seek_forward' && a.action !== 'seek_back')) return out;
  let title = ''; try { const ss = ((await runImpl({ action: 'now' })) || {}).sessions || []; const hit = ss.find(x => x.app === out.app) || ss.find(x => x.playing); title = hit ? String(hit.title || '') : ''; } catch (e) {}
  const s = Math.min(300, Math.max(5, Number(a.seconds) || 10));
  try { return await runImpl({ action: 'seek', title: title.slice(0, 80), app: appName(out.app).slice(0, 40), seconds: a.action === 'seek_back' ? -s : s }, { script: FOCUS_SCRIPT }); } catch (e) { return out; }
}

// ---- modelsiz hizli yol: YALNIZ kesin medya komutlari. Belirsiz olan ("devam et", "durdur", "dur") modele birakilir.
const fold = s => String(s || '').toLowerCase().replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/[.!?,;:"']/g, ' ').replace(/\s+/g, ' ').trim();
const OBJ = '(?:muzigi|muzik|sarkiyi|sarki|parcayi|parca|videoyu|video|filmi|calani)';
const INTENTS = [
  [new RegExp('^(?:su an |simdi )?(?:hangi|ne) (?:sarki |parca |muzik |video )?caliyor(?: su an)?$|^calan (?:sarki|parca|muzik|video) (?:ne|hangisi|nedir)$|^what(?:s| is) playing$'), () => ({ now: true })],
  [new RegExp('^(?:sonraki|siradaki|bir sonraki) (?:sarki|parca|video)(?:ya gec| gec)?$|^(?:sarkiyi|parcayi|videoyu) (?:gec|degistir)$|^next (?:song|track|video)$'), () => ({ action: 'next' })],
  [new RegExp('^(?:onceki|bir onceki) (?:sarki|parca|video)(?:ya don| don)?$|^previous (?:song|track|video)$'), () => ({ action: 'previous' })],
  [new RegExp('^' + OBJ + ' (?:duraklat|durdur|beklet)$|^pause (?:the )?(?:music|song|video)$'), () => ({ action: 'pause' })],
  [new RegExp('^' + OBJ + ' (?:devam ettir|oynat|baslat|ac)$|^(?:muzige|sarkiya|videoya|parcaya) devam(?: et)?$|^(?:resume|play) (?:the )?(?:music|song|video)$'), () => ({ action: 'play' })],
  [/^sesi (?:kis|azalt|dusur)$|^sesi biraz (?:kis|azalt)$|^volume down$/, () => ({ action: 'volume_down' })],
  [/^sesi (?:yukselt|artir|arttir)$|^sesi biraz (?:ac|yukselt|artir)$|^volume up$/, () => ({ action: 'volume_up' })],
  [/^sessize al$|^sesi kapat$|^sesi kes$|^mute$/, () => ({ action: 'mute' })],
  [/^sesi (?:yuzde |%) ?(\d{1,3})(?: yap| e getir| a getir)?$/, m => ({ action: 'volume_set', level: Number(m[1]) })],
  [/^(?:(\d{1,4}) saniye )?ileri(?: sar| al)?$/, m => ({ action: 'seek_forward', seconds: Number(m[1]) || 10 })],
  [/^(?:(\d{1,4}) saniye )?geri(?: sar| al)?$/, m => ({ action: 'seek_back', seconds: Number(m[1]) || 10 })],
  [new RegExp('^(?:' + OBJ + ' )?basa (?:sar|don|al)$'), () => ({ action: 'seek_to', seconds: 0 })],
];
// Saf: metin -> { action,... } | { now:true } | null. Yalniz ILK satira bakar (sesli komutta ikinci satir yanit ipucudur).
function intent(text) {
  const t = fold(String(text || '').split('\n')[0]).replace(/^(?:hey )?mergen /, '').replace(/^lutfen | lutfen$/g, '').trim(); if (!t || t.length > 60) return null;
  for (const [re, make] of INTENTS) { const m = re.exec(t); if (m) { const r = make(m); if (r.level != null && r.level > 100) return null; return r; } }
  return null;
}
async function quick(it, { runImpl = run } = {}) { if (it.now) return describeNow(await runImpl({ action: 'now' })); return describeAction(it.action, await seekFallback(it, await runImpl(request(it)), { runImpl })); }

// ---- ayarlar ve otomatik duraklatma
function settings() { try { const { db } = require('../core/db'); const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return { ...DEFAULTS, ...(r ? JSON.parse(r.v) : {}) }; } catch (e) { return { ...DEFAULTS }; } }
function setSettings(patch) { const s = settings(); for (const k of Object.keys(DEFAULTS)) if (typeof patch[k] === 'boolean') s[k] = patch[k]; const { db } = require('../core/db'); db.prepare('INSERT OR REPLACE INTO ops_state(k,v) VALUES (?,?)').run(KEY, JSON.stringify(s)); return s; }

class Holder {   // neden -> duraklatilan uygulamalar. Ayni uygulamayi iki neden tutuyorsa ikisi de birakmadan baslatilmaz.
  constructor({ runImpl = run, settingsImpl = settings, log = () => {} } = {}) { this.run = runImpl; this.settings = settingsImpl; this.log = log; this.held = {}; this.timer = null; }
  enabled(reason) { const s = this.settings(); return reason === 'meeting' ? s.pauseOnMeeting : s.pauseOnVoice; }
  async hold(reason) {
    if (this.held[reason] || !this.enabled(reason)) return []; this.held[reason] = [];
    try { const out = await this.run({ action: 'hold' }); const apps = (out && out.held) || []; if (this.held[reason]) this.held[reason] = apps; if (apps.length) this.log(`[MEDYA] ${reason}: ${apps.length} oturum duraklatildi.`); return apps; } catch (e) { delete this.held[reason]; return []; }
  }
  async release(reason) {
    const apps = this.held[reason]; if (!apps) return []; delete this.held[reason];
    const still = new Set(Object.values(this.held).flat()); const free = apps.filter(a => !still.has(a)); if (!free.length) return [];
    try { const out = await this.run({ action: 'release', apps: free }); return (out && out.released) || []; } catch (e) { return []; }
  }
  // Uyandirma akisi: dinlemeye gecince duraklat; bosa donunce birak. Yanit HUD'da okunuyorsa (play=hud) okuma suresi kadar beklenir.
  onWake(ev) {
    const st = ev && ev.state; if (st === 'listening') { clearTimeout(this.timer); this.hold('voice'); }
    else if (st === 'speaking') { this.speakMs = ev.play === 'hud' && ev.reply ? Math.min(25000, 1500 + String(ev.reply).length * 65) : 0; }
    else if (st === 'idle') { clearTimeout(this.timer); const ms = this.speakMs || 0; this.speakMs = 0; if (ms) { this.timer = setTimeout(() => this.release('voice'), ms); if (this.timer.unref) this.timer.unref(); } else this.release('voice'); }
  }
}
const holder = new Holder({ log: m => { try { holder.bus && holder.bus.emit('system:log', { message: m }); } catch (e) {} } });
function attach(eventBus) { if (!eventBus || holder.bus) return holder; holder.bus = eventBus; eventBus.on('voice:wake', ev => { try { holder.onWake(ev); } catch (e) {} }); return holder; }

const os = require('os');
const MEDIA_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.avi', '.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac', '.opus']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac', '.opus']);

function findLocal(query, explicitPath) {
  if (explicitPath && fs.existsSync(explicitPath) && fs.statSync(explicitPath).isFile()) {
    const ext = path.extname(explicitPath).toLowerCase();
    if (MEDIA_EXTS.has(ext)) return { path: path.resolve(explicitPath), name: path.basename(explicitPath), kind: AUDIO_EXTS.has(ext) ? 'audio' : 'video' };
  }
  if (!query) return null;
  const raw = String(query).trim();
  if (fs.existsSync(raw) && fs.statSync(raw).isFile()) {
    const ext = path.extname(raw).toLowerCase();
    if (MEDIA_EXTS.has(ext)) return { path: path.resolve(raw), name: path.basename(raw), kind: AUDIO_EXTS.has(ext) ? 'audio' : 'video' };
  }
  const target = raw.toLowerCase();
  const searchDirs = [
    path.join(os.homedir(), 'Videos'),
    path.join(os.homedir(), 'Music'),
    require('../core/paths').userFolder('Downloads'),
    require('../core/paths').userFolder('Desktop'),
    path.join(REPO, 'data', 'outputs'),
    'E:\\MERGEN\\mergen-os\\data\\outputs',
    'E:\\'
  ];
  const stopWords = new Set(['filmi', 'film', 'filmini', 'şarkısı', 'şarkı', 'şarkısını', 'videosu', 'video', 'videoyu', 'aç', 'çal', 'oynat', 'izle', 'dinle', 'bir', 'bu', 'şu']);
  const words = target.replace(/[^a-z0-9ğüşöçıİ\s]/gi, ' ').split(/\s+/).filter(w => w.length >= 2 && !stopWords.has(w));

  for (const dir of searchDirs) {
    try {
      if (!fs.existsSync(dir)) continue;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const ent of entries) {
        if (ent.isFile()) {
          const ext = path.extname(ent.name).toLowerCase();
          if (MEDIA_EXTS.has(ext)) {
            const fname = ent.name.toLowerCase();
            if (words.length === 0 || words.every(w => fname.includes(w))) {
              return { path: path.join(dir, ent.name), name: ent.name, kind: AUDIO_EXTS.has(ext) ? 'audio' : 'video' };
            }
          }
        }
      }
    } catch (_) {}
  }
  return null;
}

function stream(req, res, targetPath) {
  if (!targetPath) { res.writeHead(400, { 'Content-Type': 'text/plain' }); return res.end('Path required'); }
  const full = path.resolve(targetPath);
  const ext = path.extname(full).toLowerCase();
  const MIME_TYPES = {
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac',
    '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.opus': 'audio/opus'
  };
  const mime = MIME_TYPES[ext];
  if (!mime) { res.writeHead(400, { 'Content-Type': 'text/plain' }); return res.end('Unsupported media format'); }
  if (!fs.existsSync(full)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('File not found'); }
  const stat = fs.statSync(full);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunksize = (end - start) + 1;
    const file = fs.createReadStream(full, { start, end });
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': mime,
    });
    file.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': mime,
      'Accept-Ranges': 'bytes'
    });
    fs.createReadStream(full).pipe(res);
  }
}

const TOOLS = [
  { name: 'media_play', risk: 'read', internalOnly: true, description: 'Kullanıcının bilgisayarında kayıtlı bir video veya ses/müzik dosyasını bulup Mergen HUD içindeki yerel medya oynatıcıda (video veya ses oynatıcı) açar. "x filmini aç", "x şarkısını çal", "x videosunu oynat" gibi isteklerde çağrılır.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Film, video veya şarkı adı / arama kelimeleri' }, path: { type: 'string', description: 'Doğrudan dosya yolu (varsa)' } }, required: ['query'] },
    run: async (a, c) => {
      const q = a.query || a.path;
      const found = findLocal(q, a.path);
      if (!found) return `Diskte "${q}" ile eşleşen bir medya dosyası bulunamadı. Lütfen tam dosya yolunu belirtin.`;
      const bus = (c && c.services && c.services.eventBus) || (c && c.eventBus) || (holder && holder.bus);
      if (bus) bus.emit('media:play', { kind: found.kind, url: '/api/media/stream?path=' + encodeURIComponent(found.path), title: found.name, path: found.path });
      return `Mergen HUD ${found.kind === 'audio' ? 'Ses' : 'Video'} Oynatıcı'da açıldı: ${found.name}`;
    } },
  { name: 'media_control', risk: 'internal', description: 'Muzik/video oynatma ve ses kumandasi (Spotify, YouTube, yerel oynaticilar). play_pause, seek, volume_set, output_set, play_query.',
    parameters: { type: 'object', properties: { action: { type: 'string', enum: Object.keys(ACTIONS) }, seconds: { type: 'number' }, level: { type: 'number' }, app: { type: 'string' }, device: { type: 'string' }, steps: { type: 'number' }, query: { type: 'string' }, service: { type: 'string', enum: Object.keys(SERVICES) } }, required: ['action'] },
    run: async a => { if (a && a.action === 'play_query') return playQuery(a.query, a.service); const req = request(a); return describeAction(a.action, await seekFallback(a, await run(req))); } },
  { name: 'media_now_playing', risk: 'read', description: 'Su an ne caliyor: uygulama, parca/video basligi, sanatci, album, konum ve sure. "Hangi sarki caliyor", "bu video kacinci dakikada" gibi sorular icin.',
    parameters: { type: 'object', properties: {} }, run: async () => describeNow(await run({ action: 'now' })) },
  { name: 'media_settings', risk: 'internal', description: 'Otomatik duraklatma ayarlari: pauseOnVoice (Mergen dinlerken ve konusurken calan muzigi duraklat, bitince devam ettir), pauseOnMeeting (toplanti kaydi sirasinda duraklat). Deger verilmezse ayarlari gosterir.',
    parameters: { type: 'object', properties: { pauseOnVoice: { type: 'boolean' }, pauseOnMeeting: { type: 'boolean' } } }, run: async a => JSON.stringify(a && (typeof a.pauseOnVoice === 'boolean' || typeof a.pauseOnMeeting === 'boolean') ? setSettings(a) : settings()) },
];

module.exports = { VERSION: 'media/2', SERVICES, playUrl, playQuery, resolveDirect, seekFallback, DIRECT, FOCUS_SCRIPT, intent, quick, INTENTS, ACTIONS, DEFAULTS, TOOLS, request, run, describeNow, describeAction, settings, setSettings, Holder, holder, attach, python, SCRIPT, findLocal, stream };
