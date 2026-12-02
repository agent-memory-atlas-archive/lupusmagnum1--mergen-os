// Mergen OS - Gorsel karar motoru (visual-planner/1). Kullanici bir gorsel kipi BELIRTMEDIGINDE, bir videonun her gorsel sahnesi icin
// kaynagi secer: stok goruntu, Mergen'in urettigi gorsel veya (varsa) Mergen'in urettigi kisa video. SAF ve DETERMINISTIK: dil modeli,
// ag, dosya veya DB yok; ayni storyboard + ayni yetenekler = ayni plan. Her karar bir neden koduyla kaydedilir (izlenebilirlik).
// Kullanicinin acik secimi (stock / generated / mixed) her zaman ustundur; bu motor yalniz 'auto' kipinde calisir.
//
// Kurallar (oncelik sirasiyla):
//  1. Kart sahneleri (baslik, rakam, liste, grafik, ekran, logo ...) degismez.
//  2. GERCEK KISI: anlatimda veya tarifte kisi adi geciyorsa goruntu URETILMEZ (uydurma tasvir riski): stok, o da yoksa kart.
//  3. Yetenek: stok yoksa (anahtar yok) uretim; uretici yoksa stok; ikisi de yoksa kart.
//  4. Icerik: soyut / kavramsal / stokta bulunmayacak sahne -> uretim; somut, gercek dunyada cekilmis olabilecek sahne -> stok.
//     Storyboard yazarinin ai_image secimi bir isarettir ama 2. ve 5. kurali asamaz.
//  5. Butce: uretilmis gorsel ve video sayisi sureye gore sinirlidir (otomatik uretimde varsayilan en cok 4 gorsel, 1 video klibi).
//     Tavan dolunca kalan sahneler stoka (yoksa karta) doner; en yuksek puanli sahneler onceliklidir.
//  6. Kanca (ilk gorsel sahne) ozgunluk icin uretime onceliklidir; video uretimi varsa tek klip ona verilir.
'use strict';
const GV = require('./generated-visuals');

const VERSION = 'visual-planner/1';
const SOURCES = Object.freeze(['stock', 'ai_image', 'ai_video', 'card']);
const LOCAL_VISUAL_TYPES = Object.freeze(['title', 'stat', 'list', 'chart', 'diagram', 'logo', 'quote', 'timeline', 'chapter', 'kinetic', 'code_anim', 'audiogram', 'screen_tutorial']);
const isLocalVisual = v => !!v && (LOCAL_VISUAL_TYPES.includes(v.type) || (GV.CARD_TYPES && GV.CARD_TYPES.includes(v.type)));
const DEFAULTS = Object.freeze({ maxImages: 4, maxVideoClips: 1, imageMinutes: 3, videoMinutes: 12, maxMinutes: 20 });
const LIMITS = Object.freeze({ maxImages: 20, maxVideoClips: 3 });
const RENDER_COST_MINUTES = Object.freeze({
  ai_image: 3.0,
  ai_video: 12.0,
  code_anim: 0.8,
  audiogram: 1.5,
  screen_tutorial: 1.5,
  kinetic: 0.05,
  chart: 0.05,
  diagram: 0.05,
  card: 0.02,
  stock: 0.05
});
function renderCostOf(type) {
  if (type === 'ai_video') return RENDER_COST_MINUTES.ai_video;
  if (type === 'ai_image') return RENDER_COST_MINUTES.ai_image;
  if (type === 'code_anim') return RENDER_COST_MINUTES.code_anim;
  if (type === 'audiogram') return RENDER_COST_MINUTES.audiogram;
  if (type === 'screen_tutorial') return RENDER_COST_MINUTES.screen_tutorial;
  if (type === 'kinetic') return RENDER_COST_MINUTES.kinetic;
  if (type === 'chart' || type === 'stat') return RENDER_COST_MINUTES.chart;
  if (type === 'diagram') return RENDER_COST_MINUTES.diagram;
  if (GV.STOCK_TYPES.includes(type)) return RENDER_COST_MINUTES.stock;
  return RENDER_COST_MINUTES.card;
}
const REASONS = Object.freeze({
  CARD: 'Card scene: drawn locally, no footage needed.',
  KINETIC: 'Kinetic typography scene: animated text synced with voice.',
  CHART: 'Infographic chart scene: animated data visualization.',
  STAT: 'Infographic stat scene: animated numeric counter.',
  DIAGRAM: 'Diagram scene: animated boxes, arrows and workflow.',
  CODE_ANIM: 'Code animation scene: sandboxed code animation.',
  AUDIOGRAM: 'Audiogram scene: audio waveform with speaker and subtitles.',
  SCREEN_TUTORIAL: 'Screen tutorial scene: UI walkthrough and highlight boxes.',
  REAL_PERSON: 'Mentions a real person: no generated depiction; stock or card only.',
  NO_STOCK: 'Stock footage is not available (no key): generated instead.',
  NO_GENERATOR: 'The local generator is not installed: stock instead.',
  NO_SOURCE: 'Neither stock nor generator is available: card instead.',
  ABSTRACT: 'Abstract or conceptual scene that stock footage rarely covers: generated.',
  CONCRETE: 'Concrete real-world scene: stock footage is faster and more realistic.',
  AUTHOR_CHOICE: 'The storyboard asked for a generated image and nothing argues against it.',
  HOOK: 'Opening scene: a unique generated visual.',
  HOOK_VIDEO: 'Opening scene: the one generated video clip goes here.',
  BUDGET: 'Generation budget is used up: stock instead.',
  BUDGET_CARD: 'Generation budget is used up and stock is not available: card instead.',
  CHANNEL_STYLE: 'This channel uses a consistent illustrated look: generated.',
  DEFAULT_STOCK: 'No strong signal either way: stock (faster).',
});
const RX_AUDIO = /\.(mp3|wav|m4a|aac|ogg|flac|opus)\b/i;
const RX_TUTORIAL = /\b(tutorial|how to (use|open|click|navigate|install|configure)|click (on|the)|button|menu|settings|window|screen|interface|dialog|tab|browser|ui|desktop app|step \d|in this tutorial|follow these steps)\b/i;
// Sahne kodu yoksa konulan yer tutucu; uzun video hatti bunu gercek uretimle degistirir (code-anim.fillPlaceholders).
const PLACEHOLDER_CODE_ANIM = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="currentColor"/></svg>';
const RX_CODE = /\b(code|algorithm|function|pseudocode|syntax|script|loop|array|data structure|binary tree|sorting|recursion|html|css|javascript|python|svg anim|sandbox|simulate|visualize algorithm)\b/i;
const RX_DIAGRAM = /\b(process|architecture|workflow|pipeline|steps?|flowchart|lifecycle|hierarchy|component diagram|data flow|system design|block diagram|state machine)\b/i;
const RX_CHART_STAT = /(?:\d+(?:\.\d+)?%|\$\s*\d+|\b\d+\s*(?:percent|dollars|euro|usd|btc|eth|users|billion|million|trillion|k|m|x)\b|\b(?:chart|graph|infographic|statistic|metric|growth|increased by|decreased by|rose to|fell to|quarterly|revenue|market share)\b)/i;
const RX_SLOGAN = /\b(takeaway|key takeaway|remember this|bottom line|slogan|the truth|never forget|listen closely|punchline|motto)\b/i;

function extractBigStat(text) {
  const m = String(text || '').match(/(\$\s*\d+(?:\.\d+)?(?:\s*[KkMmBbTt])?|\d+(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?\s*(?:billion|million|trillion|percent|users|dollars|euro|usd|x)\b)/i);
  return m ? m[0].trim() : '100%';
}

function inferVisualType(scene, opts = {}) {
  if (!scene) return null;
  const say = String(scene.say || '').trim();
  const meta = scene.metadata || {};
  const v = scene.visual || {};
  const index = typeof opts.index === 'number' ? opts.index : 0;
  const total = typeof opts.total === 'number' ? opts.total : 1;
  const words = say.split(/\s+/).filter(Boolean);

  // 1. Audio file provided with speech -> audiogram
  if (scene.audio || scene.audioFile || v.audio || meta.audio || (RX_AUDIO.test(scene.audio || say) && /\b(podcast|audiogram|audio|interview|episode)\b/i.test(say))) {
    const audio = scene.audio || scene.audioFile || v.audio || meta.audio || 'audio.mp3';
    const speaker = scene.speaker || v.speaker || headline(say, 'Speaker');
    const title = scene.title || opts.title || 'Podcast Audiogram';
    return { type: 'audiogram', audio, speaker, title, ...(v.cover ? { cover: v.cover } : {}) };
  }

  // 2. Software/UI tutorial -> screen_tutorial (Audit Item 8: url yoksa web kipine girme; mergen.local kaldirildi)
  if (scene.steps || scene.windowTitle || scene.url || v.mode || v.windowTitle || v.steps || RX_TUTORIAL.test(say)) {
    const hasExplicitUrl = Boolean(scene.url || v.url);
    const mode = hasExplicitUrl ? 'web' : 'desktop';
    const steps = scene.steps || v.steps || [{ title: headline(say, 'Step 1'), say }];
    return {
      type: 'screen_tutorial',
      mode,
      ...(mode === 'desktop'
        ? { windowTitle: scene.windowTitle || v.windowTitle || 'Not Defteri' }
        : { url: scene.url || v.url || ('ht' + 'tp://127.0.0.1:3000/') }),
      steps
    };
  }

  // 3. Conceptual/abstract/algorithm/code -> code_anim
  if (scene.code || v.code || RX_CODE.test(say)) {
    const code = scene.code || v.code || PLACEHOLDER_CODE_ANIM;
    return { type: 'code_anim', code, prompt: headline(say, 'Algorithm Animation') };
  }

  // 4. Process/architecture/workflow/steps -> diagram
  if (scene.nodes || scene.edges || v.nodes || v.edges || RX_DIAGRAM.test(say)) {
    const nodes = scene.nodes || v.nodes || ['Input', 'Process', 'Output'];
    const edges = scene.edges || v.edges || [['Input', 'Process'], ['Process', 'Output']];
    return { type: 'diagram', heading: headline(say, 'Process Flow'), nodes, edges };
  }

  // 5. Numerical/metric/percentage/currency data -> 'stat' or 'chart'
  if (scene.series || scene.chart || v.series || v.big || RX_CHART_STAT.test(say)) {
    if (scene.series || v.series || /\b(chart|graph|trend|comparison|distribution|breakdown)\b/i.test(say)) {
      return {
        type: 'chart',
        kind: (scene.kind || v.kind || 'bar'),
        series: scene.series || v.series || [25, 55, 90],
        labels: scene.labels || v.labels || ['A', 'B', 'C'],
        title: headline(say, 'Data Chart')
      };
    }
    return {
      type: 'stat',
      big: extractBigStat(say),
      small: headline(say, 'Metric')
    };
  }

  // 6. Short punchy slogan/opening/closing key takeaway -> kinetic
  if (scene.kinetic === true || v.type === 'kinetic' || RX_SLOGAN.test(say) || ((index === 0 || index === total - 1) && words.length > 0 && words.length <= 7 && !mentionsPerson(say) && !CONCRETE.test(say))) {
    return { type: 'kinetic', text: say || 'Key Takeaway', highlight: [words[0] || ''] };
  }

  // Generic fallback if inference was asked for
  return { type: 'stock', query: keywords(say) || headline(say, opts.title || '') };
}
const ABSTRACT = /\b(concept|conceptual|abstract|future|futuristic|imagine|metaphor|inside (a|an|the)|brain|neural|algorithm|data flow|network of|invisible|universe|dream|surreal|robot|robots|artificial|hologram|holographic|digital world|virtual|blockchain|cyber|quantum|glowing|floating|symbolic|illustration|diagram of|time travel|microscopic|atoms?|molecules?)\b/i;
const CONCRETE = /\b(person|people|man|woman|men|women|hands?|typing|office|city|street|traffic|phone|smartphone|laptop|computer|money|cash|coins?|store|shop|shopping|cooking|kitchen|nature|ocean|beach|forest|crowd|meeting|walking|running|driving|car|factory|team|students?|classroom|doctor|hospital|trading floor|stock exchange|building|skyline|keyboard|desk|coffee)\b/i;
// Kisi adi sezgisi: unvan + ad, veya cumle basinda olmayan ard arda iki buyuk harfli kelime (bilinen yer/urun adlari haric)
const TITLE = /\b(CEO|President|Commissioner|Senator|Minister|Chairman|Chairwoman|Founder|Mr\.?|Mrs\.?|Ms\.?|Dr\.?|Prof\.?)\s+[A-Z][a-z]+/;
const NOT_PERSON = new Set(['New York', 'San Francisco', 'Los Angeles', 'United States', 'United Kingdom', 'Wall Street', 'Silicon Valley', 'Hong Kong', 'Mergen AI', 'Mergen OS', 'Mergen Markets', 'Mergen Explains', 'Open Source', 'Artificial Intelligence', 'Machine Learning', 'Fear Greed', 'Federal Reserve', 'European Union', 'South Korea', 'North America', 'Black Friday', 'Google Cloud', 'Apple Watch']);
// Buyuk harfle baslasa da ad olmayan yaygin kelimeler (cumle basi ve baslik duzeni yanlis alarm vermesin). Yanlis alarm guvenli yondedir: uretim yerine stok secilir.
const COMMON = new Set(('The Then This That These Those Are Is Was Were And But For With From When While After Before Here There Why How What Who Most Many Some Every Each Our Your His Her Its Their According Follow Inside Picture Imagine New Old Big Small First Last Next Today Tomorrow Yesterday Now Markets Prices People Teams Experts Analysts Investors Users Companies Scientists Researchers ' +
  'January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday Bitcoin Ethereum Solana Google Apple Microsoft Amazon Meta Tesla Nvidia OpenAI Anthropic YouTube Instagram TikTok Binance Mergen Volatile Breaking Trending').split(' '));
function mentionsPerson(text) {
  const s = String(text || ''); if (TITLE.test(s)) return true; const cap = w => /^[A-Z][a-z]{2,}$/.test(w) && !COMMON.has(w);
  const words = s.split(/\s+/).map(w => w.replace(/[^A-Za-z'-]/g, '').replace(/'s$/, ''));
  for (let i = 0; i < words.length - 1; i++) if (cap(words[i]) && cap(words[i + 1]) && !NOT_PERSON.has(words[i] + ' ' + words[i + 1])) return true;
  return false;
}
const textOf = s => [s.say, s.visual && s.visual.query, s.visual && s.visual.prompt, s.visual && s.visual.bg && (s.visual.bg.query || s.visual.bg.prompt)].filter(Boolean).join(' ');
const clampInt = (v, d, lo, hi) => (Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : d);

// Yedek kart (2026-11-04, #345: ayni genel baslik karti 5 kez tekrarlandi). Kart artik sahnenin kendi anlatimindan kurulur ve turu donusumlu
// degisir (baslik / alinti); video Mergen'in kendisini anlatiyorsa ve sahne bir HUD sayfasina denk dusuyorsa kart yerine o sayfanin goruntusu.
// MERGEN_PAGES: kisisel veri gostermeyen sayfalar (studio/longform.py MERGEN_PAGES ile ayni liste; test esitligi denetler).
// 2026-11-04: 'safety' cikti — canli guvenlik gunlugu (bulgu turu, tarih) ve yedek listesi videoya giriyordu (#347)
const MERGEN_PAGES = Object.freeze({ capabilities: /\b(capabilit\w*|features?|what (it|mergen) can do)\b/i, store: /\b(store|marketplace|catalog(ue)?)\b/i, skills: /\bskills?\b/i, tools: /\btools?\b/i, privacy: /\b(privacy|private|local[- ]first|offline)\b/i, 'self-test': /\b(tests?|self[- ]test|health)\b/i, tour: /\b(tour|walkthrough|first run|onboarding)\b/i });
const sentences = say => String(say || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
function headline(say, fallback) { const w = (sentences(say)[0] || '').replace(/[.!?,;:]+$/, '').split(' ').filter(Boolean); return (w.length ? w.slice(0, 7).join(' ') + (w.length > 7 ? '…' : '') : String(fallback || 'Mergen')).slice(0, 60); }
function quoteOf(say) { const ss = sentences(say); const pick = ss.find(x => { const n = x.split(' ').length; return n >= 5 && n <= 18; }) || ss[0] || ''; return pick.split(' ').slice(0, 20).join(' ').slice(0, 160); }
const aboutMergen = sb => /\bmergen\b/i.test(String(sb.title || '') + ' ' + String(sb.angle || ''));
// Anlatimdan stok arama sozcukleri: ilk cumlenin en cok 4 icerik sozcugu (zamir, yardimci fiil, tarih ve sayilar atilir)
const STOP = new Set('i me my we our you your he she it its they them their a an the and or but so of to in on at for with from by as is was were be been being am are have had has do did does this that these those there here then than just very really also into over about after before when while what which who how why not no yes all any some every each more most much many would could should will can weren wasn didn don doesn isn aren couldn wouldn shouldn won one two first last day days week weeks month months year years time january february march april may june july august september october november december'.split(' '));
function keywords(say) { const w = String(sentences(say)[0] || '').toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/\s+/).filter(x => x.length > 2 && !STOP.has(x) && !/(ed|ly)$/.test(x)); return [...new Set(w)].slice(0, 4).join(' '); }
function mergenPage(text) { for (const [page, rx] of Object.entries(MERGEN_PAGES)) if (rx.test(text)) return page; return null; }
function fallbackCard(scene, sb, n) { const say = scene.say || '';
  if (aboutMergen(sb)) { const page = mergenPage(say); if (page) return { type: 'mergen_screen', page }; }
  const q = quoteOf(say); if (n % 2 === 1 && q.split(' ').length >= 5) return { type: 'quote', text: q };
  return { type: 'title', text: headline(say, sb.title) }; }

// Tek sahne icin tercih (butce uygulanmadan once). Donus: { want: 'stock'|'ai_image', reason, score }
function prefer(scene, index, firstVisual, { channel, caps }) {
  const v = scene.visual || {}, t = textOf(scene);
  if (mentionsPerson(t)) return caps.stock ? { want: 'stock', reason: 'REAL_PERSON', score: 0 } : { want: 'card', reason: 'REAL_PERSON', score: 0 };
  if (!caps.stock && !caps.image) return { want: 'card', reason: 'NO_SOURCE', score: 0 };
  if (!caps.image) return { want: 'stock', reason: 'NO_GENERATOR', score: 0 };
  if (!caps.stock) return { want: 'ai_image', reason: 'NO_STOCK', score: 5 };
  const abs = ABSTRACT.test(t), con = CONCRETE.test(t);
  if (index === firstVisual) return { want: 'ai_image', reason: 'HOOK', score: 9 };
  if (abs && !con) return { want: 'ai_image', reason: 'ABSTRACT', score: 7 };
  if (v.type === 'ai_image' && !con) return { want: 'ai_image', reason: 'AUTHOR_CHOICE', score: 6 };
  if (channel === 'explains' && !con) return { want: 'ai_image', reason: 'CHANNEL_STYLE', score: 4 };
  if (con) return { want: 'stock', reason: 'CONCRETE', score: 0 };
  if (v.type === 'ai_image') return { want: 'ai_image', reason: 'AUTHOR_CHOICE', score: 3 };
  return { want: 'stock', reason: 'DEFAULT_STOCK', score: 0 };
}

// Storyboard'u planlar. caps: { stock, image, video }. opts: { maxImages, maxVideoClips, maxMinutes }
const STYLE_TYPES = Object.freeze(['code_anim']);   // stil tarifini su an yalniz code_anim kullanir (kinetik/grafik sonra)
let SL = null; function styleLib() { return SL || (SL = require('./style-library')); }
function plan(sb, caps = {}, opts = {}) {
  if (!sb || !Array.isArray(sb.scenes)) throw Object.assign(new Error('PLANNER_STORYBOARD_INVALID'), { code: 'PLANNER_STORYBOARD_INVALID' });
  const C = { stock: caps.stock === true, image: caps.image === true, video: caps.video === true && caps.image === true };
  let maxImages = clampInt(opts.maxImages, DEFAULTS.maxImages, 0, LIMITS.maxImages), maxClips = C.video ? clampInt(opts.maxVideoClips, DEFAULTS.maxVideoClips, 0, LIMITS.maxVideoClips) : 0;
  const maxMinutes = typeof opts.maxMinutes === 'number' && opts.maxMinutes > 0 ? opts.maxMinutes : DEFAULTS.maxMinutes, clipMin = typeof caps.videoMinutes === 'number' && caps.videoMinutes > 0 ? caps.videoMinutes : DEFAULTS.videoMinutes;
  while (maxClips > 0 && maxClips * clipMin > maxMinutes) maxClips--;                                     // sure butcesi: once video klipleri
  maxImages = Math.max(0, Math.min(maxImages, Math.floor((maxMinutes - maxClips * clipMin) / DEFAULTS.imageMinutes)));
  const totalScenes = sb.scenes.length;
  const out = {
    ...sb,
    scenes: sb.scenes.map((s, i) => {
      let v = s.visual ? { ...s.visual, ...(s.visual.bg ? { bg: { ...s.visual.bg } } : {}) } : null;
      if (!v || v.type === 'auto' || v === 'auto' || v.type === 'infer' || opts.autoVisualTypes === true) {
        const inf = inferVisualType(s, { index: i, total: totalScenes, title: sb.title });
        if (inf) v = inf;
      }
      // Video stil kutuphanesi (2026-11-09): stil yalniz istenirse (sahne.style > storyboard style > opts.style; 'auto' ya da kimlik).
      // Istenmezse sahne birebir eskisi; uymayan kimlik sessizce baska stile cevrilmez.
      if (v && STYLE_TYPES.includes(v.type) && !v.style) {
        const want = s.style || sb.style || opts.style;
        if (want && want !== 'none') { const id = styleLib().pick({ ...s, visual: v }, { style: want, channel: sb.channel || 'ai', type: v.type, aspect: opts.aspect || sb.aspect || null }); if (id) v = { ...v, style: id }; }
      }
      return { ...s, visual: v };
    })
  };
  const isVis = s => !!s.visual && (GV.STOCK_TYPES.includes(s.visual.type) || s.visual.type === 'ai_image' || (s.visual.type === 'hook' && s.visual.bg && (s.visual.bg.query || s.visual.bg.prompt)));
  // Kart dengesi (2026-11-04, #345: senaryo yazari "about 50% real footage" talimatina ragmen 45 sahnenin 18'ini duz baslik karti secti, QC %69 kart).
  // opts.minVisualShare verilirse ve kaynak varsa, gorsel sahne orani hedefin altindaysa DUZ baslik kartlari esit aralikla gorsel sahneye doner;
  // kartin yazisi ust baslik (overlay) olarak kalir. Bilgi tasiyan kartlar (stat/list/diagram/timeline/quote) ve ekran sahneleri degismez.
  let rebalanced = 0;
  if (typeof opts.minVisualShare === 'number' && (C.stock || C.image)) {
    const need = Math.ceil(opts.minVisualShare * out.scenes.length) - out.scenes.filter(isVis).length;
    const titles = out.scenes.map((s, i) => (s.visual && s.visual.type === 'title' ? i : -1)).filter(i => i >= 0);
    const take = Math.min(Math.max(0, need), titles.length);
    for (let k = 0; k < take; k++) { const i = titles[Math.floor((k * titles.length) / take)], s = out.scenes[i];
      let text = String(s.visual.text || '').trim(); if (!text || text.toLowerCase() === String(sb.title || '').trim().toLowerCase()) text = headline(s.say, '');   // video basligini tekrarlayan kart sahnenin kendi cumlesini alir
      s.visual = { type: 'stock', query: keywords(s.say) || text, ...(text ? { overlay: { type: 'title', text } } : {}) }; rebalanced++; }
  }
  const firstVisual = out.scenes.findIndex(isVis);
  const decisions = out.scenes.map((s, i) => (isVis(s) ? { scene: i, ...prefer(s, i, firstVisual, { channel: sb.channel, caps: C }) } : { scene: i, want: 'card', reason: 'CARD', score: -1, fixed: true }));
  // Butce: en yuksek puanli uretim istekleri kazanir; kalanlar stoka (yoksa karta)
  const wants = decisions.filter(d => d.want === 'ai_image').sort((a, b) => b.score - a.score || a.scene - b.scene); wants.forEach((d, k) => { if (k >= maxImages + maxClips) { d.want = C.stock ? 'stock' : 'card'; d.reason = C.stock ? 'BUDGET' : 'BUDGET_CARD'; } });
  if (maxClips > 0) { const hook = decisions.find(d => d.scene === firstVisual && d.want === 'ai_image'); const order = [hook, ...wants.filter(d => d !== hook && d.want === 'ai_image')].filter(Boolean); order.slice(0, maxClips).forEach(d => { d.want = 'ai_video'; if (d.reason === 'HOOK') d.reason = 'HOOK_VIDEO'; }); }
  let images = 0, clips = 0, stock = 0, cards = 0;
  for (const d of decisions) { if (d.fixed) continue; const s = out.scenes[d.scene], v = s.visual, hook = v.type === 'hook';
    const prompt = GV.promptFor(hook ? v.bg : v, s.say, sb.title), query = String((hook ? v.bg.query : v.query) || '').trim() || prompt.split(',')[0].slice(0, 60);
    if (d.want === 'ai_image' || d.want === 'ai_video') { if (d.want === 'ai_video') clips++; else images++;
      if (hook) v.bg = d.want === 'ai_video' ? { video_prompt: prompt, prompt } : { prompt };
      else s.visual = { ...(d.want === 'ai_video' ? { type: 'ai_video', prompt, ...(C.stock ? { query } : {}) } : { type: 'ai_image', prompt, ...(C.stock ? { query } : {}) }), ...(v.overlay ? { overlay: v.overlay } : {}) }; }
    else if (d.want === 'stock') { stock++; const ov = v.overlay ? { overlay: v.overlay } : {};
      if (hook) v.bg = { query }; else if (d.reason === 'REAL_PERSON') s.visual = { type: 'photo', query, ...ov }; else if (v.type === 'ai_image') s.visual = { type: 'stock', query, ...ov }; else if (!String(v.query || '').trim()) v.query = query; }   // gercek kisi: fotograf yolu (Wikimedia Commons / Openverse adaylari)
    else { if (hook) delete v.bg; else s.visual = fallbackCard(s, sb, cards++); }
    d.source = d.want; delete d.want; delete d.score; }
  const log = decisions.map(d => ({ scene: d.scene, source: d.fixed ? 'card' : d.source, reason: d.reason, why: REASONS[d.reason] || REASONS.CARD }));
  let totalRenderMinutes = 0;
  for (const s of out.scenes) {
    const v = s.visual;
    if (!v) { totalRenderMinutes += RENDER_COST_MINUTES.card; continue; }
    if (v.type === 'hook') {
      if (v.bg && v.bg.video_prompt) totalRenderMinutes += RENDER_COST_MINUTES.ai_video;
      else if (v.bg && v.bg.prompt) totalRenderMinutes += RENDER_COST_MINUTES.ai_image;
      else if (v.bg && v.bg.query) totalRenderMinutes += RENDER_COST_MINUTES.stock;
      else totalRenderMinutes += RENDER_COST_MINUTES.card;
    } else {
      totalRenderMinutes += renderCostOf(v.type);
    }
  }
  const estRenderMin = Number(totalRenderMinutes.toFixed(2));
  out.visuals = 'auto'; out.max_ai_images = images + clips; out.generated_images = images; out.generated_clips = clips;
  out.estimated_image_minutes = images * DEFAULTS.imageMinutes + clips * clipMin;
  out.estimated_render_minutes = estRenderMin;
  out.visual_plan = { version: VERSION, caps: C, budget: { maxImages, maxVideoClips: maxClips, maxMinutes }, counts: { stock, ai_image: images, ai_video: clips, card: log.filter(l => l.source === 'card').length, ...(rebalanced ? { rebalanced } : {}) }, decisions: log, estimated_render_minutes: estRenderMin };
  return out;
}

// Uzun video: bolumlerdeki sahneler tek liste olarak planlanir, karar bolum bilgisiyle geri yazilir. Butce daha genis (varsayilan 16 gorsel, 60 dakika).
// Uzun video render'i uretilmis video klibi desteklemez; bu yuzden video yetenegi burada her zaman kapalidir.
const LONG_DEFAULTS = Object.freeze({ maxImages: 16, maxMinutes: 60, minVisualShare: 0.5 });   // 2026-11-04: 8 -> 16 (SDXL-Lightning GTX 1650'de gorsel basina ~1 dk; gece render'i icin uygun)
function planLong(sb, caps = {}, opts = {}) {
  if (!sb || !Array.isArray(sb.chapters)) throw Object.assign(new Error('PLANNER_STORYBOARD_INVALID'), { code: 'PLANNER_STORYBOARD_INVALID' });
  const flat = [], where = []; sb.chapters.forEach((c, ci) => (Array.isArray(c.scenes) ? c.scenes : []).forEach((s, si) => { flat.push(s); where.push([ci, si]); }));
  const p = plan({ title: sb.title, angle: sb.angle, channel: sb.channel, ...(sb.style ? { style: sb.style } : {}), scenes: flat }, { ...caps, video: false }, { aspect: '16:9', ...(opts.style ? { style: opts.style } : {}), maxImages: Number.isInteger(opts.maxImages) ? opts.maxImages : LONG_DEFAULTS.maxImages, maxMinutes: typeof opts.maxMinutes === 'number' && opts.maxMinutes > 0 ? opts.maxMinutes : LONG_DEFAULTS.maxMinutes, minVisualShare: typeof opts.minVisualShare === 'number' ? opts.minVisualShare : LONG_DEFAULTS.minVisualShare });
  const chapters = sb.chapters.map(c => ({ ...c, scenes: [] })); p.scenes.forEach((s, i) => { chapters[where[i][0]].scenes.push(s); });
  const visual_plan = { ...p.visual_plan, decisions: p.visual_plan.decisions.map(d => ({ ...d, chapter: where[d.scene][0], sceneInChapter: where[d.scene][1] })) };
  return { ...sb, chapters, visuals: 'auto', max_ai_images: p.max_ai_images, generated_images: p.generated_images, generated_clips: 0, estimated_image_minutes: p.estimated_image_minutes, estimated_render_minutes: p.estimated_render_minutes, visual_plan };
}

// Yetenekler (yan etkisiz okuma). Video yetenegi yalniz model dosyalari varsa VE olculmus bir deneme kaydi "kullanilabilir" diyorsa aciktir.
function capabilities({ env = process.env, exists = require('fs').existsSync, sdDir = null, videoState = null } = {}) {
  const path = require('path'); let dir = sdDir; if (!dir) { let sk = null; try { sk = require('../core/paths').SK; } catch (e) {} for (const d of [env.SDCPP_DIR, sk && path.join(sk, 'sdcpp'), path.resolve(__dirname, '..', '..', '..', 'skills', 'sdcpp')].filter(Boolean)) { if (exists(path.join(d, 'bin'))) { dir = d; break; } } }
  const image = !!dir && ['sd-cli.exe', 'sd.exe', 'sd'].some(n => exists(path.join(dir, 'bin', n))) && exists(path.join(dir, 'models', 'flux1-schnell-Q4_0.gguf'));
  const wan = !!dir && ['wan2.1_t2v_1.3B_fp16.safetensors', 'wan_2.1_vae.safetensors', 'umt5-xxl-encoder-Q4_K_M.gguf'].every(f => exists(path.join(dir, 'models', 'wan', f)));
  let vs = videoState; if (vs === null) { try { const { db } = require('../core/db'); const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get('videoGen'); vs = r ? JSON.parse(r.v) : null; } catch (e) { vs = null; } }
  const usable = !!(vs && vs.usable === true && typeof vs.minutesPerClip === 'number');
  return { stock: !!(env.PEXELS_API_KEY || env.PIXABAY_API_KEY), image, video: image && wan && usable, videoInstalled: wan, videoMinutes: usable ? vs.minutesPerClip : null, videoNote: wan ? (usable ? 'measured and enabled' : 'installed; not enabled (no successful benchmark recorded)') : 'not installed' };
}

const { validateChart, validateStat, validateDiagram, validateCodeAnim, validateAudiogram, validateScreenTutorial } = GV;

module.exports = { PLACEHOLDER_CODE_ANIM, VERSION, SOURCES, LOCAL_VISUAL_TYPES, isLocalVisual, DEFAULTS, LONG_DEFAULTS, LIMITS, REASONS, MERGEN_PAGES, RENDER_COST_MINUTES, renderCostOf, inferVisualType, headline, quoteOf, fallbackCard, mentionsPerson, prefer, plan, planLong, capabilities, validateChart, validateStat, validateDiagram, validateCodeAnim, validateAudiogram, validateScreenTutorial };
