// Mergen OS - Senaryo kalitesi (script-quality/1, 2026-11-04 kullanici karari: "elestirmen de dahil baslayalim").
// Uzun video senaryosu yazildiktan sonra, gorsel planlamadan ve render'dan ONCE calisir:
//  1) profil: videonun amaci (social / explainer / presentation / personal / neutral). Kanca, acik uc ve tempo kurallari YALNIZ social'da;
//     kisisel ya da nötr videoya "ilk 5 sn vaat" eklenmez (kullanici uyarisi). Kalite kurallari (dolgu, tekrar, dinleme) her profilde.
//  2) yerel denetim (modelsiz): kalip/dolgu cumle listesi, son videolarla ayni acilis (YouTube seri uretim icerik politikasi riski).
//  3) elestirmen (tek model cagrisi): bolum basina puan, baslik vaadi teslim ediliyor mu, yeni bilgi vermeyen dolgu; en zayif en cok 3 bolum
//     sahne sayisi ve gorseller korunarak yalniz anlatimi yeniden yazilir. Olgu eklemek yasak (kaynak olgular disina cikilmaz).
//  4) dinleme testi (yerel ses + yerel tanima; buluta ses gitmez): her sahne seslendirilip geri yaziya dokulur; yanlis duyulan sozcuk
//     iceren sahnenin anlatimi bir kez yeniden ifade edilir (ornek: "the approval queue" -> "the crew" diye duyuluyordu, #345).
// Hata ya da eksik arac: senaryo dokunulmadan devam eder, rapor gunlukte ve storyboard.quality'de gorunur (sessiz degisiklik yok).
'use strict';

const VERSION = 'script-quality/1';
const PROFILES = Object.freeze({
  social: { hook: true, label: 'sosyal medya (kanal videosu)', rules: ['first 5 seconds: a concrete promise or surprising fact', 'an open question or teaser every 30-45 seconds', 'each chapter ends with a bridge to the next', 'one idea per sentence', 'numbers come with a concrete example'] },
  explainer: { hook: false, label: 'anlatim / egitim', rules: ['clear structure: what, why, how', 'step by step, one idea per sentence', 'short recap at the end', 'no teasers or cliffhangers'] },
  presentation: { hook: false, label: 'sunum / is', rules: ['plain and measured', 'facts only, no hype', 'one idea per sentence'] },
  personal: { hook: false, label: 'kisisel (ani, kutlama)', rules: ['warm and sincere', 'no promises, hooks or calls to subscribe', 'let moments breathe'] },
  neutral: { hook: false, label: 'notr', rules: ['clear and natural', 'one idea per sentence', 'no hooks or teasers unless asked'] },
});
const SOCIAL_CHANNELS = new Set(['explains', 'mergen', 'crypto', 'ai', 'shorts']);

// Profil: once kullanicinin acik sozu, sonra kanal. Belirsizse notr (guvenli varsayilan: kanca eklenmez).
function profileFor({ channel, title, angle, request, explicit } = {}) {
  if (explicit && PROFILES[explicit]) return explicit;
  const t = `${title || ''} ${angle || ''} ${request || ''}`.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, ch => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[ch]);   // Turkce harfte  calismaz: ASCII'ye indirilir
  if (/\b(no hook|hook olmasin|kancasiz|sade olsun)\b/.test(t)) return /\b(sunum|presentation|toplanti|meeting)\b/.test(t) ? 'presentation' : 'neutral';
  if (/\b(dogum gunu|birthday|dugun|wedding|ani videosu|memorial|anniversary|yildonumu|ailem|family)\b/.test(t)) return 'personal';
  if (/\b(sunum|presentation|toplanti|meeting|pitch|rapor|report)\b/.test(t)) return 'presentation';
  if (/\b(youtube|shorts|tiktok|instagram|reels|kanal|channel|sosyal medya|social media|viral)\b/.test(t)) return 'social';
  if (/\b(ders|egitim|tutorial|how to|nasil yapilir|ogret)\b/.test(t)) return 'explainer';
  return SOCIAL_CHANNELS.has(String(channel || '')) ? 'social' : 'neutral';
}

// Kalip / dolgu cumleler (YouTube "seri uretilmis icerik" algisi ve izleyici kaybi). Yerel, modelsiz.
const FILLER = [
  /\bin this video,? (we|i)('ll| will| are going to)\b/i, /\blet'?s dive (right )?in\b/i, /\bwithout further ado\b/i, /\bbuckle up\b/i,
  /\bin today'?s (fast-paced|digital) world\b/i, /\bgame[- ]changer\b/i, /\bunlock (the|your) (full )?potential\b/i, /\bit'?s no secret that\b/i,
  /\bat the end of the day\b/i, /\bstay tuned\b/i, /\bwelcome back\b/i, /\bhey (guys|everyone)\b/i, /\bdelve into\b/i, /\ba testament to\b/i,
  /\bin conclusion\b/i, /\bthe world of\b/i, /\brevolutioniz(e|ing) the way\b/i, /\bseamless(ly)?\b/i,
];
const scenesOf = sb => (sb.chapters || []).flatMap((c, ci) => (c.scenes || []).map((s, si) => ({ ci, si, s })));
const words = t => String(t || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
function jaccard(a, b) { const A = new Set(words(a)), B = new Set(words(b)); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / (A.size + B.size - n); }

function lint(sb, { profile = 'neutral', recentOpenings = [] } = {}) {
  const issues = []; const all = scenesOf(sb);
  for (const { ci, si, s } of all) for (const rx of FILLER) if (rx.test(s.say)) issues.push({ kind: 'filler', chapter: ci, scene: si, phrase: (String(s.say).match(rx) || [''])[0] });
  const opening = all.slice(0, 2).map(x => x.s.say).join(' ');
  const same = recentOpenings.map(o => jaccard(opening, o)).filter(x => x >= 0.45);
  if (same.length) issues.push({ kind: 'repeated_opening', similarity: +Math.max(...same).toFixed(2), note: 'Acilis son videolardan biriyle cok benzer (seri uretim riski)' });
  if (!PROFILES[profile].hook && all[0] && /\b(you won'?t believe|what if i told you|stick around|by the end of this video)\b/i.test(all[0].s.say)) issues.push({ kind: 'hook_in_non_social', chapter: 0, scene: 0 });
  return issues;
}

// Iki metin arasi sozcuk eslesmesi (LCS); eksik sozcukler doner
function compare(script, heard) {
  const A = words(script), B = words(heard); const n = A.length, m = B.length; if (!n) return { ratio: 1, missing: [] };
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const missing = []; let i = 0, j = 0; while (i < n && j < m) { if (A[i] === B[j]) { i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) missing.push(A[i++]); else j++; } while (i < n) missing.push(A[i++]);
  return { ratio: dp[0][0] / n, missing };
}
// Kucuk yazim farklari (sayi/sozcuk, birlesik yazim) yanlis alarm sayilmaz: 3 harften kisa ya da sayi iceren eksikler atlanir
const meaningful = miss => miss.filter(w => w.length > 3 && !/\d/.test(w));

async function listen(sb, { speak, transcribe, lang = 'en', log = () => {}, max = 80 } = {}) {
  const flagged = []; let checked = 0, sum = 0;
  for (const { ci, si, s } of scenesOf(sb).slice(0, max)) {
    let heard; try { const a = await speak(s.say, lang); heard = await transcribe(a, lang); } catch (e) { log(`dinleme testi durdu (${e.code || e.message})`); break; }
    const c = compare(s.say, heard); checked++; sum += c.ratio; const bad = meaningful(c.missing);
    if (bad.length >= 2 || (c.ratio < 0.9 && bad.length)) flagged.push({ chapter: ci, scene: si, ratio: +c.ratio.toFixed(2), misheard: bad.slice(0, 6), heard: String(heard).slice(0, 240) });
  }
  return { checked, avg: checked ? +(sum / checked).toFixed(3) : null, flagged };
}

const CRITIC_SYS = 'You are a strict script editor for narrated videos. You judge, you never invent facts.';
function criticPrompt(sb, profile) {
  const P = PROFILES[profile];
  const body = (sb.chapters || []).map((c, i) => `#${i} ${c.title}\n` + (c.scenes || []).map(s => s.say).join(' ')).join('\n\n').slice(0, 14000);
  return `Video title: "${sb.title}". Profile: ${profile} (${P.rules.join('; ')}).
Score each chapter 1-10 for this profile. Also check: (a) does the video deliver what the TITLE promises? (b) sentences that add no new information (filler).
${P.hook ? '' : 'This is NOT a social media video: do NOT ask for hooks, teasers or cliffhangers.\n'}Return JSON {"promise_delivered":true|false,"promise_note":"short","chapters":[{"i":0,"score":7,"problems":["max 3 short"],"filler":["exact sentence"]}]}
SCRIPT:
${body}`;
}
function rewritePrompt(sb, ch, problems, profile, facts) {
  const P = PROFILES[profile];
  return `Rewrite ONLY the narration of this chapter of "${sb.title}". Keep EXACTLY ${ch.scenes.length} scenes in the same order and meaning; same language; 25-45 words per scene.
Fix: ${problems.join('; ') || 'tighten, remove filler'}. Profile rules: ${P.rules.join('; ')}.${P.hook ? '' : ' No hooks, teasers or calls to subscribe.'}
Do not add facts, names or numbers that are not already in the chapter${facts ? ' or the source facts' : ''}. Never use these phrases: "let's dive in", "in this video", "game-changer", "delve", "seamless". ${require('../revenue/claims').WORDING_RULE}
Chapter "${ch.title}":
${ch.scenes.map((s, k) => `${k + 1}. ${s.say}`).join('\n')}
Return {"scenes":["scene 1 narration", "..."]}`;
}
function rephrasePrompt(say, misheard) {
  return `A text-to-speech voice reads this sentence and listeners mishear these words: ${misheard.join(', ')}.
Rephrase it with the SAME meaning and about the same length, avoiding those words (use plain, easily pronounced words). Keep names and numbers.
Sentence: ${say}
Return {"say":"..."}`;
}

// Ana akis. deps: { json(system,prompt) -> obj, speak(text,lang) -> Buffer, transcribe(buf,lang) -> text, recentOpenings, log, facts }
async function improve(sb, { profile, json, speak, transcribe, recentOpenings = [], log = () => {}, facts = '', listenOn = true } = {}) {
  const out = JSON.parse(JSON.stringify(sb)); profile = PROFILES[profile] ? profile : 'neutral';
  const report = { version: VERSION, profile, lint: lint(out, { profile, recentOpenings }), critic: null, rewritten: [], listen: null, rephrased: [] };
  // Dolgu cumleleri yerelde temizlenir (cumle silinir; sahne bos kalirsa dokunulmaz)
  for (const it of report.lint.filter(x => x.kind === 'filler')) { const s = out.chapters[it.chapter].scenes[it.scene];
    const kept = String(s.say).split(/(?<=[.!?])\s+/).filter(x => !FILLER.some(rx => rx.test(x))).join(' ').trim(); if (kept.split(/\s+/).length >= 8) s.say = kept; }
  if (typeof json === 'function') {
    try {
      const c = await json(CRITIC_SYS, criticPrompt(out, profile)); const rows = Array.isArray(c && c.chapters) ? c.chapters : [];
      report.critic = { promise_delivered: c && c.promise_delivered !== false, promise_note: String((c && c.promise_note) || '').slice(0, 200), scores: rows.map(r => ({ i: Number(r.i), score: Number(r.score) || null })) };
      const weak = rows.filter(r => Number.isInteger(Number(r.i)) && out.chapters[Number(r.i)] && Number(r.score) > 0 && Number(r.score) < 7).sort((a, b) => a.score - b.score).slice(0, 3);
      for (const r of weak) { const ch = out.chapters[Number(r.i)];
        const probs = [...(Array.isArray(r.problems) ? r.problems : []), ...(Array.isArray(r.filler) && r.filler.length ? ['remove filler: ' + r.filler.slice(0, 3).join(' / ')] : [])].map(x => String(x).slice(0, 160));
        try { const w = await json('You rewrite narration. You never invent facts.', rewritePrompt(out, ch, probs, profile, facts)); const ns = Array.isArray(w && w.scenes) ? w.scenes.map(x => String(x || '').trim()) : [];
          if (ns.length === ch.scenes.length && ns.every(x => x.split(/\s+/).length >= 8)) { ch.scenes.forEach((s, k) => { s.say = ns[k].slice(0, 400); }); report.rewritten.push({ chapter: Number(r.i), from: Number(r.score), problems: probs.slice(0, 3) }); }
          else log(`elestirmen: bolum ${r.i} yeniden yazimi kabul edilmedi (sahne sayisi tutmadi)`); } catch (e) { log(`elestirmen: bolum ${r.i} yeniden yazilamadi (${e.message})`); } }
      if (!report.critic.promise_delivered) log(`elestirmen: baslik vaadi tam karsilanmiyor: ${report.critic.promise_note}`);
    } catch (e) { log(`elestirmen calismadi (${e.message}); senaryo oldugu gibi`); }
    // Yayin kapisinin yasak sozcukleri (2026-11-05): kalan bolumler bir kez yeniden yazilir; yoksa render onayi VIDEO_CLAIM_SAFETY_FAILED ile durur
    const Claims = require('../revenue/claims'); report.claimFixed = [];
    for (const [i, ch] of out.chapters.entries()) { const hits = [...new Set(ch.scenes.flatMap(s => Claims.claims(s.say).map(c => c.match)))]; if (!hits.length) continue;
      if (report.claimFixed.length >= 3) { log(`yasak sozcuk kaldi: bolum ${i} (${hits.join(', ')})`); continue; }
      try { const w = await json('You rewrite narration. You never invent facts.', rewritePrompt(out, ch, ['replace disallowed wording: ' + hits.join(', ')], profile, facts)); const ns = Array.isArray(w && w.scenes) ? w.scenes.map(x => String(x || '').trim()) : [];
        if (ns.length === ch.scenes.length && ns.every(x => x.split(/\s+/).length >= 8)) { ch.scenes.forEach((s, k) => { s.say = ns[k].slice(0, 400); }); report.claimFixed.push({ chapter: i, words: hits }); }
        else log(`yasak sozcuk: bolum ${i} yeniden yazimi kabul edilmedi`); } catch (e) { log(`yasak sozcuk: bolum ${i} yeniden yazilamadi (${e.message})`); } }
    const left = out.chapters.flatMap(ch => ch.scenes.flatMap(s => Claims.claims(s.say).map(c => c.match)));
    if (left.length) log(`UYARI: senaryoda yayin kapisinin reddedecegi sozcukler kaldi: ${[...new Set(left)].join(', ')}`);
  }
  if (listenOn && typeof speak === 'function' && typeof transcribe === 'function') {
    report.listen = await listen(out, { speak, transcribe, lang: out.lang || 'en', log });
    if (typeof json === 'function') for (const f of report.listen.flagged.slice(0, 8)) { const s = out.chapters[f.chapter].scenes[f.scene];
      try { const r = await json('You rephrase one sentence for clear speech.', rephrasePrompt(s.say, f.misheard)); const ns = String((r && r.say) || '').trim();
        if (ns && ns.split(/\s+/).length >= Math.floor(s.say.split(/\s+/).length * 0.6)) { report.rephrased.push({ chapter: f.chapter, scene: f.scene, misheard: f.misheard, before: s.say.slice(0, 160), after: ns.slice(0, 160) }); s.say = ns.slice(0, 400); } } catch (e) { log(`dinleme duzeltmesi atlandi (${e.message})`); } }
  }
  out.profile = profile; out.quality = report;
  out.words = scenesOf(out).reduce((a, x) => a + x.s.say.split(/\s+/).length, 0); out.est_minutes = +(out.words / 150).toFixed(1);
  return out;
}

function summary(r) {
  if (!r) return 'senaryo kalitesi: calismadi';
  const sc = r.critic && r.critic.scores.length ? (r.critic.scores.reduce((a, x) => a + (x.score || 0), 0) / r.critic.scores.length).toFixed(1) : '-';
  return `senaryo kalitesi (${r.profile}): dolgu ${r.lint.filter(x => x.kind === 'filler').length}, elestirmen ort. ${sc}/10, yeniden yazilan bolum ${r.rewritten.length}` +
    `${r.critic && !r.critic.promise_delivered ? ', baslik vaadi ZAYIF' : ''}${r.listen ? `, dinleme %${Math.round((r.listen.avg || 0) * 100)} (${r.listen.flagged.length} sahne isaretli, ${r.rephrased.length} duzeltildi)` : ', dinleme yok'}` +
    `${r.lint.some(x => x.kind === 'repeated_opening') ? ', ACILIS TEKRARI' : ''}`;
}

module.exports = { VERSION, PROFILES, FILLER, profileFor, lint, compare, listen, improve, summary, criticPrompt };
