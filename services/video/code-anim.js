// Mergen OS - Kodla cizilen animasyon sahnesi ureticisi (code-anim/1).
// Sahne icin secili dil modeliyle (services/core/llm.js) tek dosyalik SVG animasyonu uretir.
// Maliyet tavani, marka paleti, tuval boyutu ve dis kaynak yasaklari zorunludur.
'use strict';

const LLM = require('../core/llm');
const GV = require('./generated-visuals');
const Rubric = require('./style-rubric');

const CODE_ANIM_SYSTEM_PROMPT = `You are an expert SVG animation designer for Mergen OS video production.
Your task is to write clean, standalone, self-contained SVG animation code for a video scene.

STRICT CONSTRAINTS (VIOLATIONS WILL BE REJECTED):
1. NO EXTERNAL RESOURCES:
   - Do NOT include any external URLs (no http:, https:, ftp:, //).
   - Do NOT include xmlns attributes containing http: or https: (e.g. do NOT write xmlns="http://..."). Simply use <svg viewBox="...">.
   - Do NOT use <script src="...">, <link href="...">, <iframe>, <object>, <embed>.
   - Do NOT use @import, import, require(), fetch(), XMLHttpRequest, WebSocket, EventSource, sendBeacon.
   - Do NOT use eval(), Function(), setTimeout with string, or setInterval with string.
2. DETERMINISTIC TIMING:
   - Animations MUST use CSS @keyframes or SVG SMIL (<animate>, <animateTransform>).
   - The animation duration is {DURATION}s. The animation should loop smoothly or resolve cleanly within {DURATION}s.
3. CANVAS & PALETTE:
   - Aspect ratio: {ASPECT} ({WIDTH}x{HEIGHT}). Root element must be: <svg viewBox="0 0 {WIDTH} {HEIGHT}" width="100%" height="100%">
   - Use CSS variables for brand colors:
     --accent: {ACCENT} (cyan brand accent)
     --accent2: {ACCENT2} (rose/red brand accent)
     --bg: {BG} (deep dark background)
4. SIZE LIMIT:
   - Total code size must be under 60 KB (61,440 bytes).
5. OUTPUT FORMAT:
   - Return ONLY the executable SVG code element.
   - Do not include conversational text, notes, or markdown explanations.`;

// styleBlock (2026-11-09, video stil kutuphanesi): verilirse sistem isteminin SONUNA eklenir; verilmezse istem birebir eskisi.
function buildSystemPrompt({ duration = 6.0, aspect = '9:16', accent = '#28d9ec', accent2 = '#ff3056', bg = '#080c14', styleBlock = '' } = {}) {
  const isHoriz = aspect === '16:9';
  const width = isHoriz ? 1920 : 1080;
  const height = isHoriz ? 1080 : 1920;
  const base = CODE_ANIM_SYSTEM_PROMPT
    .replace(/{DURATION}/g, Number(duration || 6.0).toFixed(1))
    .replace(/{ASPECT}/g, aspect)
    .replace(/{WIDTH}/g, String(width))
    .replace(/{HEIGHT}/g, String(height))
    .replace(/{ACCENT}/g, accent)
    .replace(/{ACCENT2}/g, accent2)
    .replace(/{BG}/g, bg);
  return styleBlock ? base + '\n\n' + styleBlock : base;
}

function sanitizeSvg(raw) {
  let s = String(raw || '').trim()
    .replace(/^```(?:html|xml|svg)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  // Strip any xmlns containing http: or https: to prevent triggering offline security scanner
  s = s.replace(/\s*xmlns(?::\w+)?="https?:[^"]*"/gi, '');
  // Ensure <filter> elements use userSpaceOnUse so horizontal/vertical <line> elements with 0 bbox height/width are not clipped
  s = s.replace(/<filter\b(?![^>]*\bfilterUnits\s*=)/gi, '<filter filterUnits="userSpaceOnUse"');
  return s;
}

// style: services/video/style-library.js kimligi ya da 'auto'. Stil yoksa/uymazsa stilsiz uretilir (eski davranis), sessizce baska stil secilmez.
function resolveStyle(style, { prompt, channel, aspect }) {
  if (!style || style === 'none') return null;
  try {
    const SL = require('./style-library');
    const id = SL.pick({ say: prompt }, { style, channel, type: 'code_anim', aspect });
    const st = id && SL.get(id);
    return st ? { id: st.id, block: SL.promptBlockFor(st.id), source: { ...st.source } } : null;
  } catch (e) { return null; }
}

async function generateCodeAnim(prompt, { duration = 6.0, aspect = '9:16', channel = 'ai', brand = {}, llm = null, maxRetries = 1, style = null } = {}) {
  // Maliyet tavani kontrolu (Cost Guard)
  try {
    const costGuard = require('../operator/cost-guard');
    if (costGuard && typeof costGuard.check === 'function') {
      const budget = costGuard.check();
      if (budget && !budget.allow) {
        return { ok: false, fallback: true, error: budget.reason || 'Cost ceiling reached', code: null };
      }
    }
  } catch (e) {
    // Test ortami veya costGuard yoksa devam et
  }

  const l = llm || new LLM();
  const accent = (brand && brand.accentHex) || '#28d9ec';
  const accent2 = (brand && brand.accent2Hex) || '#ff3056';
  const bg = (brand && brand.bgHex) || '#080c14';

  const st = resolveStyle(style, { prompt, channel, aspect });
  const system = buildSystemPrompt({ duration, aspect, accent, accent2, bg, styleBlock: st ? st.block : '' });
  const userMsg = `Generate an animated SVG scene for: ${prompt}. Aspect: ${aspect}, Duration: ${duration}s. Output only the <svg> element with zero external resources.`;

  let lastCode = '', lastErr = '', qualityFix = '', good = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const messages = [{ role: 'user', content: userMsg }];
    if (attempt > 0) {
      messages.push({ role: 'assistant', content: lastCode });
      messages.push({ role: 'user', content: qualityFix || `Your previous code failed security validation: ${lastErr}. Fix it immediately: ensure NO external URLs, NO xmlns with http/https, NO scripts, under 60 KB.` });
    }
    qualityFix = '';

    try {
      const resp = await l.chat({ system, messages });
      const rawText = resp && resp.text;
      const cleanCode = sanitizeSvg(rawText);
      lastCode = cleanCode;

      const validation = GV.validateCodeAnim({
        type: 'code_anim',
        code: cleanCode,
        duration,
        aspect
      });

      if (validation.valid) {
        const modelName = (resp && resp.provider && resp.model)
          ? `${resp.provider}:${resp.model}`
          : (resp && resp.model) || l.last || (typeof l.describe === 'function' ? l.describe() : 'unknown');
        // Modelsiz kalite denetimi (rubric). Duzeltme turu yalniz stil secildiyse ve tur hakki kaldiysa: stilsiz uretim birebir eskisi.
        const quality = Rubric.check(cleanCode, { aspect, duration, bg });
        good = {
          ok: true,
          code: cleanCode,
          model: modelName,
          provider: (resp && resp.provider) || null,
          duration,
          aspect,
          prompt,
          style: st ? st.id : null,
          styleSource: st ? st.source : null,
          quality
        };
        if (st && quality.failed.length && attempt < maxRetries) { qualityFix = Rubric.fixMessage(quality); continue; }
        return good;
      }
      lastErr = validation.error || 'Invalid code_anim';
    } catch (err) {
      lastErr = err.message || 'LLM call failed';
    }
  }
  if (good) return good;   // kalite turu guvenlik denetimini gecemediyse onceki gecerli kod kullanilir

  return { ok: false, fallback: true, error: lastErr, code: null, style: st ? st.id : null };
}

// Uzun video planinda kodu olmayan (yer tutucu) code_anim sahnelerini gercek uretimle doldurur. Sinirli sayida (maliyet tavani + sure); uretilemezse
// yer tutucu kalir (eski davranis). Onayli render biletinden ONCE, senaryo asamasinda calisir; yayin/ag yok, ciktidan once sanitizeSvg uygulanir.
async function fillPlaceholders(sb, { generate = generateCodeAnim, style = null, max = 3, signal = null, log = () => {} } = {}) {
  if (!sb || !Array.isArray(sb.chapters)) return { sb, filled: 0, tried: 0 };
  const PH = require('./visual-planner').PLACEHOLDER_CODE_ANIM; let tried = 0, filled = 0;
  for (const c of sb.chapters) for (const sc of (c.scenes || [])) {
    const v = sc && sc.visual; if (!v || v.type !== 'code_anim' || (v.code && v.code !== PH)) continue;
    if (tried >= max) return { sb, filled, tried };
    if (signal && signal.aborted) return { sb, filled, tried };
    tried++;
    try {
      const r = await generate(v.prompt || sc.say || 'Algorithm animation', { aspect: '16:9', duration: 6, channel: sb.channel || 'ai', style });
      if (r && r.ok && r.code) { v.code = r.code; v.generated = true; filled++; } else log('code_anim uretilemedi, yer tutucu kaldi: ' + String((r && r.error) || '').slice(0, 100));
    } catch (e) { log('code_anim hatasi: ' + String(e.message).slice(0, 100)); }
  }
  return { sb, filled, tried };
}

module.exports = {
  fillPlaceholders,
  CODE_ANIM_SYSTEM_PROMPT,
  buildSystemPrompt,
  sanitizeSvg,
  generateCodeAnim,
  resolveStyle
};
