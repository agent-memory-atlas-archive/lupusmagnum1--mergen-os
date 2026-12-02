#!/usr/bin/env node
// Mergen OS - Video stil kutuphanesi ice aktarma (bir kerelik gelistirici adimi; docs/VIDEO-STYLE-LIBRARY-PLAN.md adim 2).
// Kullanim: node scripts/import-video-styles.js <klon-klasoru> [--dry]
//   <klon-klasoru> icinde "lemo-opuscar" ve "mg-styles-15" (git clone --depth 1) bulunur.
// - Yalniz METIN tarifleri okunur (STYLE.md, style.json, prompts/*.md). Cizim kodu, render duzenegi, gorsel/ses dosyasi alinmaz.
// - promptBlock kurallarla kisaltilir (model yok); ses/altyazi/render ayrintisi atilir; CJK karakterleri ayiklanir.
// - Her cikti dosyasina kaynak depo, yol, commit ve lisans (MIT, telif satiri) yazilir; iki deponun LICENSE dosyasi kopyalanir.
// - Kalkan (injection-firewall) ve gizli deger taramasi (secret-scanner) burada da calisir: temiz olmayan stil yazilmaz.
// - Ag yok; klonlama bu betigin isi degildir.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const FW = require('../services/core/injection-firewall');
const SS = require('../services/core/secret-scanner');

const OUT = path.join(__dirname, '..', 'marketplace', 'video-styles');
const MAX_BLOCK = 1200;

// lemo-opuscar: 2B vektore / SVG'ye uyan 20 stil (3B, fotograf, boya dokusu agirlikli olanlar alinmadi). Turkce adlar burada.
const LEMO = {
  'blueprint': { tr: 'Mavi kopya teknik çizim', fits: ['code_anim', 'diagram'] },
  'swiss-motion': { tr: 'İsviçre hareketli tipografi', fits: ['code_anim', 'kinetic'] },
  'art-deco': { tr: 'Art Deco', fits: ['code_anim', 'kinetic'] },
  'ascii-crt': { tr: 'ASCII tüplü ekran', fits: ['code_anim'] },
  'chalkboard': { tr: 'Kara tahta', fits: ['code_anim', 'diagram'] },
  'circuit-board': { tr: 'Devre kartı', fits: ['code_anim', 'diagram'] },
  'countdown': { tr: 'Geri sayım', fits: ['code_anim', 'kinetic', 'stat'] },
  'dark-keynote': { tr: 'Koyu sunum sahnesi', fits: ['code_anim', 'kinetic', 'stat'] },
  'dataviz': { tr: 'Veri görselleştirme', fits: ['code_anim', 'chart'] },
  'hologram-hud': { tr: 'Hologram arayüz', fits: ['code_anim'] },
  'iso-infographic': { tr: 'İzometrik bilgi grafiği', fits: ['code_anim', 'chart', 'diagram'] },
  'one-line': { tr: 'Tek çizgi', fits: ['code_anim'] },
  'pictogram-motion': { tr: 'Hareketli piktogram', fits: ['code_anim', 'chart'] },
  'pixel-rpg': { tr: 'Piksel oyun', fits: ['code_anim'] },
  'risograph': { tr: 'Risograf baskı', fits: ['code_anim', 'kinetic'] },
  'silkscreen-poster': { tr: 'Serigrafi afiş', fits: ['code_anim', 'kinetic'] },
  'spy-titles': { tr: 'Casus filmi jeneriği', fits: ['code_anim', 'kinetic'] },
  'transit-map': { tr: 'Metro haritası', fits: ['code_anim', 'diagram'] },
  'whiteboard': { tr: 'Beyaz tahta', fits: ['code_anim', 'diagram'] },
  'halftone-dossier': { tr: 'Yarım ton dosya', fits: ['code_anim'] },
};
// mg-styles-15: 15 hareketli grafik stilinin tamami.
const MG = {
  '01-flat-vector': { id: 'flat-vector', tr: 'Düz vektör', fits: ['code_anim', 'kinetic'] },
  '02-line-art': { id: 'line-art', tr: 'Çizgi animasyon', fits: ['code_anim'] },
  '03-isometric': { id: 'isometric', tr: 'İzometrik 2.5B', fits: ['code_anim', 'diagram'] },
  '04-3d-render': { id: '3d-render', tr: '3B görünüm', fits: ['kinetic'] },
  '05-cel-boil': { id: 'cel-boil', tr: 'Kare kare çizim', fits: ['code_anim'] },
  '06-collage': { id: 'collage', tr: 'Kolaj', fits: ['code_anim', 'kinetic'] },
  '07-liquid': { id: 'liquid', tr: 'Sıvı akış', fits: ['code_anim'] },
  '08-morph': { id: 'morph', tr: 'Şekil dönüşümü', fits: ['code_anim'] },
  '09-bauhaus': { id: 'bauhaus', tr: 'Bauhaus geometrik', fits: ['code_anim', 'kinetic'] },
  '10-synthwave': { id: 'synthwave', tr: '80\'ler synthwave', fits: ['code_anim', 'kinetic'] },
  '12-aurora-glass': { id: 'aurora-glass', tr: 'Aurora cam', fits: ['code_anim', 'kinetic'] },
  '18-hanazi': { id: 'variety-captions', tr: 'Şov altyazısı', fits: ['kinetic', 'code_anim'] },
  '19-paperclip': { id: 'sticker-explainer', tr: 'Kalın hatlı çıkartma anlatım', fits: ['code_anim', 'diagram'] },
  '20-pixel': { id: 'pixel-8bit', tr: 'Piksel 8-bit', fits: ['code_anim'] },
  '22-hud': { id: 'cyber-hud', tr: 'Siberpunk arayüz', fits: ['code_anim'] },
};

// Modele gitmeyecek konular: ses, muzik, altyazi zamanlamasi, render/dosya ayrintisi, gercek kisi/marka atiflari.
const DROP = /\b(sound|music|audio|foley|voice|whisper|subtitle|caption|LUFS|dBTP|narrat|score|mix\b|Blender|ffmpeg|GSAP|three\.js|p5\.js|shader|mipmap|buffer|document\.fonts|headless|render(?:ed|ing)? at|fps\b|CREDITS|licen[cs]e|trademark|benchmark)/i;
const CJK = /[　-〿぀-ヿ㐀-䶿一-鿿＀-￯「」『』]/g;

function md(s) {
  return String(s || '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]+/g, '')
    .replace(CJK, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
// Gercek kanal/kisi/marka atiflarini ayiklar ("PaperClip-style" gibi); stil tarifi kimseyi taklit etmez.
const REFS = /\b(?:Motion-Ocean|Google|Monty-Python|Terry Gilliam|PaperClip|Lin Chao|Apple|Disney|Pixar|Marvel|NASA|Kandinsky|Buck|ManvsMachine)\b[\/-]?/g;
function noRef(s) { return String(s).replace(/\([^)]*\bhomage\b[^)]*\)/gi, '').replace(REFS, '').replace(/\b[A-Z][A-Za-z]*-style\s*/g, '').replace(/\be\.g\.\s*\.\s*/g, '').replace(/\s+/g, ' ').trim(); }
function sentences(s) { return md(s).split(/(?<=[.!?;])\s+(?=[A-Z0-9"'(])/).map(x => x.trim()).filter(Boolean); }
function clip(s, n) {
  const ss = sentences(s).filter(x => !DROP.test(x));
  let out = '';
  for (const x of ss) { if ((out + ' ' + x).trim().length > n) break; out = (out + ' ' + x).trim(); }
  if (!out && ss[0]) out = ss[0].slice(0, n).replace(/\s+\S*$/, '') + '…';
  return out;
}
function sections(text) {
  const out = {}; const parts = String(text).split(/^##\s+/m).slice(1);
  for (const p of parts) { const nl = p.indexOf('\n'); out[p.slice(0, nl).trim()] = p.slice(nl + 1); }
  return out;
}
function find(secs, rx) { const k = Object.keys(secs).find(x => rx.test(x)); return k ? secs[k] : ''; }
function bullets(text) { return String(text || '').split(/\r?\n/).filter(l => /^\s*-\s+/.test(l)).map(l => l.replace(/^\s*-\s+/, '')); }
function hexes(text) { return [...new Set((String(text).match(/#[0-9A-Fa-f]{6}\b/g) || []).map(h => h.toUpperCase()))]; }
function lum(h) { const n = parseInt(h.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function palette(text) {
  const hs = hexes(text).slice(0, 8); if (hs.length < 2) return null;
  // Ilk anilan renk zemin (kagit/yuzey) kabul edilir; yazi rengi zeminle en yuksek parlaklik farki olan.
  const bg = hs[0], fg = hs.slice(1).sort((a, b) => Math.abs(lum(b) - lum(bg)) - Math.abs(lum(a) - lum(bg)))[0];
  return { bg, fg, accent: hs.filter(h => h !== bg && h !== fg).slice(0, 4) };
}
function joinBlock(parts) {
  let s = parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (s.length <= MAX_BLOCK) return s;
  s = s.slice(0, MAX_BLOCK); const cut = s.lastIndexOf('. ');
  return (cut > 600 ? s.slice(0, cut + 1) : s.replace(/\s+\S*$/, '') + '…');
}
function commitOf(dir) { return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim(); }
function copyright(dir) { const m = fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8').match(/^Copyright.*$/m); return m ? m[0].trim() : ''; }

function fromLemo(root, slug, meta, commit, cr) {
  const dir = path.join(root, 'styles', slug);
  const style = fs.readFileSync(path.join(dir, 'STYLE.md'), 'utf8');
  const j = JSON.parse(fs.readFileSync(path.join(dir, 'style.json'), 'utf8'));
  const secs = sections(style);
  const lead = md((style.match(/^>\s*(.+)$/m) || [])[1] || j.line || '');
  const essence = bullets(find(secs, /essence/i));
  const colour = bullets(find(secs, /colou?r/i));
  const motion = bullets(find(secs, /motion/i));
  const type = bullets(find(secs, /^\d+\.\s*type/i));
  const camera = md(find(secs, /camera|editing/i).split(/\r?\n/).find(l => l.trim() && !/^\|/.test(l)) || '');
  const pitfalls = bullets(find(secs, /pitfall/i));
  const notLine = md((style.match(/^Not [^\n]+$/m) || [])[0] || '');
  const essPara = find(secs, /essence/i).split(/\r?\n/).filter(l => l.trim() && !/^\s*-/.test(l) && !/^Not /.test(l)).join(' ');
  const doList = (essence.length ? essence.map(b => clip(b, 200)) : sentences(essPara).filter(x => !DROP.test(x)).slice(0, 3)).filter(Boolean).slice(0, 4);
  const avoid = [clip(notLine, 200), ...pitfalls.map(b => clip(b, 200))].filter(Boolean).slice(0, 4);
  const block = joinBlock([
    lead.endsWith('.') ? lead : lead + '.',
    'Look: ' + doList.slice(0, 3).join(' '),
    'Colour: ' + colour.map(b => clip(b, 220)).filter(Boolean).slice(0, 2).join(' '),
    'Motion: ' + motion.map(b => clip(b, 200)).filter(Boolean).slice(0, 3).join(' '),
    avoid.length ? 'Avoid: ' + avoid.slice(0, 2).join(' ') : '',
  ]);
  return {
    id: 'lemo-' + slug,
    name: { tr: meta.tr, en: j.en || slug },
    family: 'cinematic',
    category: String(j.category_en || '').trim() || null,
    fitsTypes: meta.fits,
    aspect: ['9:16', '16:9'],
    palette: palette(find(secs, /colou?r/i)) || palette(style),
    motion: motion.map(b => clip(b, 200)).filter(Boolean).slice(0, 3).join(' '),
    camera: clip(camera, 240),
    typography: type.map(b => clip(b, 200)).filter(Boolean).slice(0, 2).join(' '),
    do: doList,
    avoid,
    uses: Array.isArray(j.uses) ? j.uses.slice(0, 5).map(md) : [],
    promptBlock: block,
    source: { repo: 'lemomo-ai/lemo-opuscar', path: 'styles/' + slug + '/STYLE.md', commit, license: 'MIT', copyright: cr },
  };
}

function fromMg(root, file, meta, commit, cr) {
  const text = fs.readFileSync(path.join(root, 'prompts', file + '.md'), 'utf8');
  const body = (text.match(/```text\r?\n([\s\S]*?)```/) || [])[1] || '';
  const heads = {}; const parts = body.split(/^#\s+/m).slice(1);
  for (const p of parts) { const nl = p.indexOf('\n'); heads[p.slice(0, nl).trim()] = p.slice(nl + 1); }
  // "# Style" satiri: Cince ad + Ingilizce ad; Ingilizce kisim son CJK parcasindan sonra gelir.
  const styleLine = String(heads.Style || '').trim().split(/\r?\n/)[0].split(/[　-〿぀-ヿ㐀-䶿一-鿿＀-￯]+/).pop()
    .replace(/\([^)]*style\)/i, '').replace(/^[^A-Za-z0-9]+/, '').replace(/\s+/g, ' ').trim();
  const seed = heads['Creative seed'] || '';
  const seedLines = seed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const idea = noRef(md(seedLines[0] || ''));
  // Madde satirlari + "Rules:/Ease:" gibi kural satirlari. 10 sn'lik ozgun filmin zaman damgalari ("0–2s HOOK:") atilir, gorsel tarif kalir.
  const seedRaw = seed.split(/\r?\n/).filter(l => /^\s*-\s+/.test(l) || /^\s*(Rules?|Ease|Easing|Palette|Look|Colou?rs?|Motion)\s*:/i.test(l)).map(l => l.replace(/^\s*-\s+/, ''));
  const seedBullets = seedRaw.map(md).map(b => b.replace(/^\d+(\.\d+)?\s*[–-]\s*\d+(\.\d+)?\s*s\b[^:]{0,24}:\s*/, '').replace(/^\d+(\.\d+)?\s*[–-]\s*\d+(\.\d+)?\s*s\s*/, '')).map(noRef)
    .filter(b => b && !/^topic\b/i.test(b) && !/^sound\b/i.test(b) && !DROP.test(b.split(/[;:]/)[0]));
  const route = md((heads['Suggested technical route'] || '').split(/\r?\n/)[0] || '');
  const doList = seedBullets.map(b => b.length > 260 ? b.slice(0, 260).replace(/\s+\S*$/, '') + '…' : b).slice(0, 4);
  const motionB = seedBullets.filter(b => /eas|motion|beat|move|rotate|slide|loop|spring|overshoot|timing|frame/i.test(b));
  const block = joinBlock([
    styleLine ? styleLine + '.' : '',
    idea ? 'Idea: ' + idea : '',
    'Look: ' + doList.join(' '),
    route && !DROP.test(route) ? 'Route: ' + route + '.' : '',
  ]);
  return {
    id: 'mg-' + meta.id,
    name: { tr: meta.tr, en: styleLine || meta.id },
    family: meta.id === 'variety-captions' ? 'kinetic' : 'motion',
    category: 'Motion graphics',
    fitsTypes: meta.fits,
    aspect: ['9:16', '16:9'],
    palette: palette(seed),
    motion: motionB.slice(0, 2).join(' ').slice(0, 400),
    camera: '',
    typography: seedBullets.filter(b => /type|font|sans|serif|letter|text/i.test(b)).slice(0, 1).join(' ').slice(0, 300),
    do: doList,
    avoid: [],
    uses: [],
    promptBlock: block,
    source: { repo: 'Vincentwei1021/mg-styles-15', path: 'prompts/' + file + '.md', commit, license: 'MIT', copyright: cr },
  };
}

function check(st) {
  const all = JSON.stringify(st);
  const fw = FW.analyze(all, 'video-style:' + st.id);
  if (fw.verdict !== 'clean') return 'FIREWALL_' + fw.verdict + ':' + fw.hits.join(',');
  if (SS.scanText(all).length) return 'SECRET_FOUND';
  if (!st.promptBlock || st.promptBlock.length < 120) return 'PROMPT_BLOCK_SHORT';
  return null;
}

function main() {
  const root = process.argv[2]; const dry = process.argv.includes('--dry');
  if (!root) { console.error('Kullanim: node scripts/import-video-styles.js <klon-klasoru> [--dry]'); process.exit(2); }
  const lemo = path.join(root, 'lemo-opuscar'), mg = path.join(root, 'mg-styles-15');
  const lc = commitOf(lemo), mc = commitOf(mg), lcr = copyright(lemo), mcr = copyright(mg);
  const styles = [], skipped = [];
  for (const [slug, meta] of Object.entries(LEMO)) { const st = fromLemo(lemo, slug, meta, lc, lcr); const bad = check(st); bad ? skipped.push([st.id, bad]) : styles.push(st); }
  for (const [file, meta] of Object.entries(MG)) { const st = fromMg(mg, file, meta, mc, mcr); const bad = check(st); bad ? skipped.push([st.id, bad]) : styles.push(st); }
  if (!dry) {
    fs.mkdirSync(path.join(OUT, 'LICENSES'), { recursive: true });
    for (const st of styles) fs.writeFileSync(path.join(OUT, st.id + '.json'), JSON.stringify(st, null, 2) + '\n');
    fs.copyFileSync(path.join(lemo, 'LICENSE'), path.join(OUT, 'LICENSES', 'lemo-opuscar.LICENSE.txt'));
    fs.copyFileSync(path.join(mg, 'LICENSE'), path.join(OUT, 'LICENSES', 'mg-styles-15.LICENSE.txt'));
  }
  console.log(JSON.stringify({ written: styles.length, skipped, commits: { 'lemo-opuscar': lc, 'mg-styles-15': mc }, dry }, null, 1));
}

if (require.main === module) main();
module.exports = { md, clip, sections, bullets, palette, joinBlock, DROP };
