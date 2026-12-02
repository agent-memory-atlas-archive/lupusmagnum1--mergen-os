// Mergen OS - Uretilmis gorsel kipi (generated-visuals/1): bir Studio storyboard'unun sahne gorsellerini STOK yerine Mergen'in
// kendi urettigi gorsellere cevirir. SAF donusum: ag, model, dosya veya DB YOK. Uretimin kendisi render sirasinda, onayli render
// biletiyle ve yerel FLUX ile yapilir (studio/studio.py); bu modul yalniz storyboard'u hazirlar.
//   stock     : bugunku davranis (stok video/fotograf; en cok 2 uretilmis gorsel).
//   generated : gorsel tasiyan HER sahne uretilmis gorsel olur; stok arama ve stok yedegi YOKTUR (uretilemeyen sahne marka kartina duser).
//   mixed     : gorsel sahnelerin yarisi uretilmis, yarisi stok.
// Kart sahneleri (baslik, rakam, liste, grafik, ekran goruntusu, logo ...) hicbir kipte degismez: onlar zaten yerelde cizilir.
// Uretilmis gorsel HAREKETLI VIDEO DEGILDIR: yavas yakinlasma/kayma ile canlandirilan tek karedir.
'use strict';

const VERSION = 'generated-visuals/1';
const MODES = Object.freeze(['auto', 'stock', 'generated', 'mixed']);   // auto: karar motoru sahne sahne secer (services/video/visual-planner.js)
const STOCK_TYPES = Object.freeze(['stock', 'video', 'photo', 'image']);
const CARD_TYPES = Object.freeze(['title', 'stat', 'list', 'chart', 'diagram', 'logo', 'quote', 'timeline', 'chapter', 'kinetic', 'code_anim', 'audiogram', 'screen_tutorial']);
const LOCAL_TYPES = CARD_TYPES;
const LIMITS = Object.freeze({ promptMax: 200, sayMax: 120, maxImages: 12, mixedMax: 6, stockDefault: 2, minutesPerImage: 3 });
const fail = code => Object.assign(new Error(code), { code });
const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f"]/g, ' ').replace(/\s+/g, ' ').trim();

const FORBIDDEN_CODE_PATTERN = /(https?:|ftp:|\/\/|fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|<script[^>]+src|<iframe|<link[^>]+href|@import|\bimport\s+|require\s*\(|import\s*\(|<\/?object|<\/?embed|\beval\s*\(|\bFunction\s*\(|setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`])/i;
const MAX_CODE_ANIM_BYTES = 61440; // 60 KB limit

// Sahne tarifi (Ingilizce): varsa yazarin tarifini kullan; yoksa stok aramasi + anlatim cumlesinden kur. Gorselde YAZI istenmez (uretici zaten ekler).
// Konu baglami (2026-11-05): soyut anlatim ("it still had no visual identity") tek basina istem olunca model konu disi sahne
// ciziyordu (kisisel OS videosunda oturma odasi). Istemin sonuna videonun konusu eklenir; sorgu basindaki dolgu sozcukleri atilir.
const FILLER = /^(?:(?:still|just|also|even|really|now|then|so|very|actually|finally|basically)\s+)+/i;
function promptFor(visual = {}, say = '', title = '') {
  const own = clean(visual.prompt); if (own) return own.slice(0, LIMITS.promptMax);
  const q = clean(visual.query).replace(FILLER, ''), t = clean(title).slice(0, 60);
  const subject = q || t || 'abstract technology concept';
  const tail = t && subject !== t ? `; topic: ${t}` : '';
  const head = `${subject}, cinematic scene illustrating: `;
  const s = clean(say).slice(0, Math.max(30, Math.min(LIMITS.sayMax, LIMITS.promptMax - head.length - tail.length)));
  return (s ? `${head}${s}${tail}` : `${subject}, cinematic scene${tail}`).slice(0, LIMITS.promptMax);
}
const isVisual = v => !!v && (STOCK_TYPES.includes(v.type) || v.type === 'ai_image');
const isCard = v => !!v && CARD_TYPES.includes(v.type);
const isLocal = isCard;

// Storyboard'u kipe gore donusturur (kopya dondurur; girdi degismez).
function apply(sb, mode = 'stock') {
  if (!MODES.includes(mode) || mode === 'auto') throw fail('VISUALS_MODE_INVALID');   /* auto bu donusumle degil karar motoruyla uygulanir */ if (!sb || !Array.isArray(sb.scenes)) throw fail('VISUALS_STORYBOARD_INVALID');
  const out = { ...sb, scenes: sb.scenes.map(s => ({ ...s, visual: s.visual ? { ...s.visual, ...(s.visual.bg ? { bg: { ...s.visual.bg } } : {}) } : s.visual })) };
  if (mode === 'stock') { out.visuals = 'stock'; out.max_ai_images = LIMITS.stockDefault; return out; }
  let made = 0, turn = 0; const cap = mode === 'generated' ? LIMITS.maxImages : LIMITS.mixedMax;
  for (const s of out.scenes) { const v = s.visual; if (!v) continue;
    if (v.type === 'hook' && v.bg && (v.bg.prompt || v.bg.query)) { if (mode === 'generated' || v.bg.prompt) { if (made < cap) { v.bg = { prompt: promptFor(v.bg, s.say, sb.title) }; made++; } else if (mode === 'generated') delete v.bg; } continue; }
    if (!isVisual(v)) continue;
    const want = mode === 'generated' || v.type === 'ai_image' || (turn++ % 2 === 0);
    if (want && made < cap) { const prompt = promptFor(v, s.say, sb.title); s.visual = mode === 'generated' ? { type: 'ai_image', prompt } : { type: 'ai_image', prompt, ...(v.query ? { query: v.query } : {}) }; made++; }
    else if (mode === 'generated') s.visual = { type: 'title', text: clean(sb.title).slice(0, 60) || 'Mergen' };   // tavan asildi: stok yerine kart
    else if (v.type === 'ai_image') s.visual = { type: 'stock', query: clean(v.query) || clean(v.prompt).slice(0, 60) };
  }
  out.visuals = mode; out.max_ai_images = made; out.generated_images = made; out.estimated_image_minutes = made * LIMITS.minutesPerImage; return out;
}
// Ozet (kullaniciya gosterilecek durust tahmin)
function summary(sb) { const scenes = Array.isArray(sb && sb.scenes) ? sb.scenes : []; const ai = scenes.filter(s => s.visual && (s.visual.type === 'ai_image' || (s.visual.type === 'hook' && s.visual.bg && s.visual.bg.prompt))).length, stock = scenes.filter(s => s.visual && STOCK_TYPES.includes(s.visual.type)).length;
  return { mode: (sb && sb.visuals) || 'stock', scenes: scenes.length, generatedImages: ai, stockScenes: stock, cardScenes: scenes.length - ai - stock, estimatedImageMinutes: ai * LIMITS.minutesPerImage, motion: 'still image with slow zoom and pan (not generated video)' }; }

// Storyboard yazarina (dil modeli) ek talimat
const PROMPT_NOTE = Object.freeze({
  generated: '\nGORSEL KIPI: URETILMIS. "stock", "photo" ve "video" KULLANMA. Gorsel gereken her sahnede {"type":"ai_image","prompt":"INGILIZCE detayli sahne tarifi: konu, ortam, isik, kamera acisi; YAZI YOK"} kullan. Ayni videodaki tarifler ortak bir gorsel dili paylassin (ayni renk havasi ve cizim tarzi). Kart sahneleri (title, stat, list, chart, diagram, logo) serbest.',
  mixed: '\nGORSEL KIPI: KARISIK. Gorsel sahnelerin yaklasik yarisinda {"type":"ai_image","prompt":"INGILIZCE sahne tarifi; YAZI YOK","query":"yedek stok arama"}, kalaninda "stock" kullan.',
  stock: '',
  auto: '\nGORSEL KIPI: OTOMATIK. Her gorsel sahne icin en uygun kaynagi sen oner: gercek dunyada cekilmis olabilecek somut sahnelerde "stock"; soyut, kavramsal veya stokta bulunmayacak sahnelerde {"type":"ai_image","prompt":"INGILIZCE sahne tarifi; YAZI YOK","query":"yedek stok arama"}. 6 ozel video turu:\n' +
    ' - Kinetik yazi: kilit vurgu, slogan veya acilis/kapanis cumlesinde {"type":"kinetic","text":"..."}\n' +
    ' - Hareketli grafik / sayac: sayisal, metrik, yuzde ve para verilerinde {"type":"chart","kind":"bar|line|pie","series":[...],"labels":[...]} veya {"type":"stat","big":"...","small":"..."}\n' +
    ' - Sema anlatimi: surec, mimari, is akisi ve adim adim baglantilarda {"type":"diagram","nodes":[...],"edges":[...]}\n' +
    ' - Kod animasyonu: algoritma, kod mantigi veya soyut konseptlerde kum havuzunda {"type":"code_anim","code":"<svg>...","prompt":"..."}\n' +
    ' - Podcast ses karti: konusmaci ses dosyasi ve kayan altyazida {"type":"audiogram","audio":"...","speaker":"..."}\n' +
    ' - Ekran ogreticisi: yazilim veya web arayuzu rehberlerinde {"type":"screen_tutorial","mode":"web|desktop","steps":[...]}\n' +
    'Gercek kisileri ai_image ile tarif ETME. Son karari Mergen verir (sure ve yetenek sinirlarina gore).' });

function validateChart(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'chart') return { valid: false, error: 'visual.type must be "chart"' };
  if (!['bar', 'line', 'pie'].includes(v.kind)) {
    return { valid: false, error: 'chart.kind must be "bar", "line", or "pie"' };
  }
  if (!Array.isArray(v.series) || v.series.length < 2 || v.series.length > 12) {
    return { valid: false, error: 'chart.series must be an array with 2 to 12 items' };
  }
  for (const item of v.series) {
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) return { valid: false, error: 'chart.series numbers must be finite' };
    } else if (item && typeof item === 'object') {
      if (typeof item.value !== 'number' || !Number.isFinite(item.value)) {
        return { valid: false, error: 'chart.series item object must have finite numeric "value"' };
      }
    } else {
      return { valid: false, error: 'chart.series elements must be numbers or objects with value' };
    }
  }
  if (v.labels !== undefined) {
    if (!Array.isArray(v.labels) || v.labels.length !== v.series.length) {
      return { valid: false, error: 'chart.labels must be an array matching series length' };
    }
    if (!v.labels.every(l => typeof l === 'string')) {
      return { valid: false, error: 'chart.labels elements must be strings' };
    }
  }
  if (v.unit !== undefined && (typeof v.unit !== 'string' || v.unit.length > 10)) {
    return { valid: false, error: 'chart.unit must be a string up to 10 characters' };
  }
  if (v.title !== undefined && (typeof v.title !== 'string' || v.title.length > 60)) {
    return { valid: false, error: 'chart.title must be a string up to 60 characters' };
  }
  return { valid: true };
}

function validateStat(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'stat') return { valid: false, error: 'visual.type must be "stat"' };
  if (typeof v.big !== 'string' || v.big.trim().length === 0) {
    return { valid: false, error: 'stat.big must be a non-empty string' };
  }
  if (typeof v.small !== 'string' || v.small.trim().length === 0) {
    return { valid: false, error: 'stat.small must be a non-empty string' };
  }
  if (v.small.length > 80) {
    return { valid: false, error: 'stat.small exceeds 80 characters limit' };
  }
  if (v.start !== undefined && (typeof v.start !== 'number' || !Number.isFinite(v.start))) {
    return { valid: false, error: 'stat.start must be a finite number' };
  }
  if (v.target !== undefined && (typeof v.target !== 'number' || !Number.isFinite(v.target))) {
    return { valid: false, error: 'stat.target must be a finite number' };
  }
  if (v.format !== undefined && !['percent', 'currency', 'integer', 'decimal', 'number'].includes(v.format)) {
    return { valid: false, error: 'stat.format must be "percent", "currency", "integer", "decimal", or "number"' };
  }
  return { valid: true };
}

function validateDiagram(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'diagram') return { valid: false, error: 'visual.type must be "diagram"' };
  if (v.heading !== undefined && (typeof v.heading !== 'string' || v.heading.length > 60)) {
    return { valid: false, error: 'diagram.heading must be a string up to 60 characters' };
  }
  if (!Array.isArray(v.nodes) || v.nodes.length < 2 || v.nodes.length > 12) {
    return { valid: false, error: 'diagram.nodes must be an array with 2 to 12 items' };
  }
  for (const n of v.nodes) {
    if (typeof n === 'string') {
      if (n.trim().length === 0) return { valid: false, error: 'diagram node string cannot be empty' };
    } else if (n && typeof n === 'object') {
      if (typeof n.id !== 'string' || n.id.trim().length === 0) {
        return { valid: false, error: 'diagram node object must have a non-empty string "id"' };
      }
      if (typeof n.label !== 'string' || n.label.trim().length === 0) {
        return { valid: false, error: 'diagram node object must have a non-empty string "label"' };
      }
    } else {
      return { valid: false, error: 'diagram node must be a string or { id, label } object' };
    }
  }
  if (v.edges !== undefined) {
    if (!Array.isArray(v.edges)) return { valid: false, error: 'diagram.edges must be an array' };
    for (const e of v.edges) {
      if (!Array.isArray(e) || e.length < 2 || typeof e[0] !== 'string' || typeof e[1] !== 'string') {
        return { valid: false, error: 'diagram edge must be [fromId, toId, label?]' };
      }
    }
  }
  if (v.steps !== undefined) {
    if (!Array.isArray(v.steps) || !v.steps.every(s => Array.isArray(s))) {
      return { valid: false, error: 'diagram.steps must be an array of step arrays' };
    }
  }
  return { valid: true };
}

function validateCodeAnim(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'code_anim') return { valid: false, error: 'visual.type must be "code_anim"' };
  if (typeof v.code !== 'string' || v.code.trim().length === 0) {
    return { valid: false, error: 'code_anim.code must be a non-empty string' };
  }
  const bytes = Buffer.byteLength(v.code, 'utf8');
  if (bytes > MAX_CODE_ANIM_BYTES) {
    return { valid: false, error: `code_anim.code exceeds 60 KB limit (${bytes} bytes > ${MAX_CODE_ANIM_BYTES})` };
  }
  if (FORBIDDEN_CODE_PATTERN.test(v.code)) {
    return { valid: false, error: 'code_anim.code contains forbidden external URLs, network calls, dynamic scripts, or eval' };
  }
  if (v.duration !== undefined && (typeof v.duration !== 'number' || v.duration <= 0 || !Number.isFinite(v.duration))) {
    return { valid: false, error: 'code_anim.duration must be a positive finite number' };
  }
  if (v.aspect !== undefined && !['9:16', '16:9'].includes(v.aspect)) {
    return { valid: false, error: 'code_anim.aspect must be "9:16" or "16:9"' };
  }
  return { valid: true };
}

function validateAudiogram(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'audiogram') return { valid: false, error: 'visual.type must be "audiogram"' };
  if (typeof v.audio !== 'string' || v.audio.trim().length === 0) {
    return { valid: false, error: 'audiogram.audio must be a non-empty string path' };
  }
  if (v.speaker !== undefined && (typeof v.speaker !== 'string' || v.speaker.length > 60)) {
    return { valid: false, error: 'audiogram.speaker must be a string up to 60 characters' };
  }
  if (v.title !== undefined && (typeof v.title !== 'string' || v.title.length > 100)) {
    return { valid: false, error: 'audiogram.title must be a string up to 100 characters' };
  }
  if (v.cover !== undefined && (typeof v.cover !== 'string' || v.cover.trim().length === 0)) {
    return { valid: false, error: 'audiogram.cover must be a non-empty string path' };
  }
  if (v.aspect !== undefined && !['9:16', '16:9'].includes(v.aspect)) {
    return { valid: false, error: 'audiogram.aspect must be "9:16" or "16:9"' };
  }
  if (v.waveformColor !== undefined && typeof v.waveformColor !== 'string') {
    return { valid: false, error: 'audiogram.waveformColor must be a string' };
  }
  return { valid: true };
}

function validateScreenTutorial(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'screen_tutorial') return { valid: false, error: 'visual.type must be "screen_tutorial"' };
  if (!['web', 'desktop'].includes(v.mode)) {
    return { valid: false, error: 'screen_tutorial.mode must be "web" or "desktop"' };
  }
  if (v.mode === 'web') {
    if (typeof v.url !== 'string' || v.url.trim().length === 0) {
      return { valid: false, error: 'screen_tutorial web mode requires a non-empty string "url"' };
    }
  } else if (v.mode === 'desktop') {
    if (typeof v.windowTitle !== 'string' || v.windowTitle.trim().length === 0) {
      return { valid: false, error: 'screen_tutorial desktop mode requires a non-empty string "windowTitle"' };
    }
  }
  if (!Array.isArray(v.steps) || v.steps.length < 1) {
    return { valid: false, error: 'screen_tutorial.steps must be a non-empty array' };
  }
  for (const step of v.steps) {
    if (!step || typeof step !== 'object') {
      return { valid: false, error: 'screen_tutorial step must be an object' };
    }
    if (step.title !== undefined && typeof step.title !== 'string') {
      return { valid: false, error: 'step.title must be a string' };
    }
    if (step.say !== undefined && typeof step.say !== 'string') {
      return { valid: false, error: 'step.say must be a string' };
    }
    if (step.point !== undefined) {
      if (Array.isArray(step.point)) {
        if (step.point.length !== 4 || !step.point.every(Number.isFinite)) {
          return { valid: false, error: 'step.point array must contain 4 finite numbers [x, y, w, h]' };
        }
      } else if (typeof step.point === 'object' && step.point !== null) {
        const { x, y, w, h } = step.point;
        if (![x, y, w, h].every(Number.isFinite)) {
          return { valid: false, error: 'step.point object must contain finite numeric x, y, w, h' };
        }
      } else {
        return { valid: false, error: 'step.point must be an array [x,y,w,h] or object {x,y,w,h}' };
      }
    }
  }
  return { valid: true };
}

module.exports = { VERSION, MODES, STOCK_TYPES, CARD_TYPES, LOCAL_TYPES, LIMITS, PROMPT_NOTE, promptFor, apply, summary, isVisual, isCard, isLocal, validateChart, validateStat, validateDiagram, validateCodeAnim, validateAudiogram, validateScreenTutorial, FORBIDDEN_CODE_PATTERN, MAX_CODE_ANIM_BYTES };
