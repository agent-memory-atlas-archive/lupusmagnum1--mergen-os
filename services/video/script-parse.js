'use strict';
// Mergen OS - senaryo ayristirici (script-parse/1). Kullanicinin ya da modelin verdigi HAM senaryo metnini sahnelere cevirir.
// Gerekce (yeni dosya; 2026-11-12 canli render #463 ve #464): model longform_create / studio_create'e kendi tam senaryosunu verdi:
// "[Section 1: Hook]" basliklari, "Visual: ..." yonergeleri, "Voiceover: ..." satirlari, "Hook:"/"Point 1:" etiketleri. Hepsi duz anlatim
// sayildi: yonergeler ve etiketler SESLI OKUNDU, altyaziya girdi ve butun sahneler ayni baslik karti oldu.
// Saf fonksiyon: dosya, ag, model yok. Anlatim metni DEGISTIRILMEZ (yalniz etiket/yonerge/tirnak atilir); metin uydurulmaz.

const SCENE_LABEL = /^\s*(?:[-*•]\s*)?\**\s*(?:hook|intro|outro|conclusion|cta|call\s*to\s*action|point\s*\d+|scene\s*\d+|part\s*\d+|step\s*\d+|kanca|giriş|kapanış|eylem\s*çağrısı|nokta\s*\d+|sahne\s*\d+|bölüm\s*\d+)\s*[:：]\s*\**\s*/i;
const HEADING = /^\s*[[(]?\s*(?:section|chapter|part|act|segment|bölüm|bolum)\s*\d*\s*[:.\-–—]?\s*(.*?)\s*[\])]?\s*$/i;
const MD_HEADING = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/;
const BOLD_LINE = /^\s*\*\*([^*]{2,80})\*\*\s*:?\s*$/;
const VISUAL = /^\s*[[(]?\s*(?:visual|visuals|scene|shot|b-?roll|on[- ]screen|screen|video|animation|graphic|görsel|gorsel|ekran)\s*[:：]\s*(.*?)\s*$/i;
const VOICE = /^\s*(?:voice[- ]?over|vo|narrator|narration|speaker|host|seslendirme|anlatıcı|anlatici|anlatım|anlatim)\s*[:：]\s*(.*)$/i;
const STAGE = /^\s*[[(][^\])]{0,60}[\])]\s*$/;   // "[pause]", "(beat)", "[music]" gibi tek basina yonerge

const unquote = t => String(t || '').trim().replace(/^["“”«»'‘’]+/, '').replace(/["“”«»'‘’]+$/, '').trim();
function stripSceneLabel(line) { return String(line == null ? '' : line).replace(SCENE_LABEL, '').trim(); }

// Uzun anlatim paragrafini cumle sinirinda en cok maxWords kelimelik parcalara boler (sahne basina ~25-45 kelime)
function chunk(text, maxWords) {
  const sents = String(text).match(/[^.!?…]+[.!?…]+["”']?|[^.!?…]+$/g) || [String(text)];
  const out = []; let cur = [];
  for (const s of sents.map(x => x.trim()).filter(Boolean)) {
    const n = cur.join(' ').split(/\s+/).filter(Boolean).length + s.split(/\s+/).length;
    if (cur.length && n > maxWords) { out.push(cur.join(' ')); cur = []; }
    cur.push(s);
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}

// -> { scenes: [{ say, hint? , chapter }], chapters: [basliklar], dropped: n }
function parseScreenplay(text, { maxWords = 45 } = {}) {
  const lines = String(text == null ? '' : text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const scenes = [], chapters = []; let chapter = 0, pendingHint = '', dropped = 0;
  const push = (say, hint) => { const t = stripSceneLabel(say).trim(); if (!t) { dropped++; return; } for (const c of chunk(t, maxWords)) { scenes.push({ say: c.slice(0, 300), ...(hint ? { hint: hint.slice(0, 240) } : {}), chapter }); hint = ''; } };
  const title = t => { const c = unquote(t).replace(/^(?:section|chapter|part|act|segment|bölüm|bolum)\s*\d*\s*[:.\-–—]\s*/i, '').replace(/^[-–—:]\s*/, '').trim(); if (c) { chapters.push(c.slice(0, 90)); chapter = chapters.length - 1; } };
  for (const raw of lines) {
    let m;
    if (STAGE.test(raw) && !HEADING.test(raw.replace(/^[[(]\s*/, '')) ) { dropped++; continue; }
    if ((m = MD_HEADING.exec(raw))) { title(m[1]); continue; }
    if ((m = BOLD_LINE.exec(raw)) && !VOICE.test(m[1]) && !VISUAL.test(m[1])) { title(m[1]); continue; }
    if ((m = VISUAL.exec(raw))) { pendingHint = /^\s*[[(]/.test(raw) ? m[1].replace(/[\])]\s*$/, '') : m[1]; continue; }
    if ((m = HEADING.exec(raw)) && /^[[(]|^(?:section|chapter|bölüm|bolum)\b/i.test(raw) && !VOICE.test(raw)) { title(m[1] || ''); continue; }
    if ((m = VOICE.exec(raw))) { push(unquote(m[1]), pendingHint); pendingHint = ''; continue; }
    push(unquote(raw), pendingHint); pendingHint = '';
  }
  return { scenes, chapters, dropped };
}

module.exports = { parseScreenplay, stripSceneLabel, SCENE_LABEL };
