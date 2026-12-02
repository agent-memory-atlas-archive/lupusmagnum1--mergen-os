// Mergen OS - Revenue Engine v1: metin guvenligi kontrolleri (saf; ag, DB, LLM, dosya yok).
// Yasak iddia, spam/etkilesim tuzagi, yer tutucu/istem sizintisi, Ingilizce kontrolu ve gizli deger taramasi.
// Yalniz karar uretir; metni degistirmez. Belirsizlik = bulgu (fail-closed).
const { scanText } = require('../core/secret-scanner');

const CLAIM_RULES = [
  ['income_guarantee', /\b(guarantee[ds]?|risk[- ]free|get rich|passive income|six[- ]figure|quit your job)\b/i],
  ['income_guarantee', /\b(earn|make|generate|bank)\s+(up to\s+|over\s+)?[$€£]\s?\d/i],
  ['income_guarantee', /[$€£]\s?\d[\d,.]*\s?k?\s*(\/|per|a|an|every)\s*(day|week|month|mo|year|hour)\b/i],
  ['performance_guarantee', /\b(go(es)? viral|viral growth|skyrocket|explode your|rank(s|ing)? #?1|\d+x (your|more|faster)|double your|triple your|overnight (success|results))\b/i],
  ['performance_guarantee', /\b\d+\s?%\s+(more|faster|increase|growth|higher|boost)\b/i],
  ['performance_guarantee', /\bsaves? (you )?\d+\s+(hours?|minutes?|days?)\b/i],
  ['fake_social_proof', /\b(trusted by|as seen (on|in)|best[- ]?selling|award[- ]winning|#1\b|5[- ]star|rated \d(\.\d)?)/i],
  ['fake_social_proof', /\b\d[\d,.]*\s?k?\+?\s+(happy |satisfied |paying )?(customers|creators|buyers|students|users|subscribers|downloads|sales)\b/i],
  ['fake_testimonial', /["“][^"”]{12,}["”]\s*[—–-]\s*[A-Z][a-z]+(\s+[A-Z]\.?|\s+[A-Z][a-z]+)/],
  ['fake_scarcity', /\b(only \d+ (left|spots?|copies|seats)|limited[- ]time|last chance|ends (tonight|today|soon|at midnight)|hurry|act now|before it'?s gone|price (goes|going) up|selling out|while supplies last)\b/i],
  ['unverified_financial_claim', /\b(roi|return on investment|profit(s|able|ability)?|investment (advice|tip)|buy signal|sell signal|guaranteed returns?)\b/i],
  ['affiliation_claim', /\b(official(ly)? (partner|endorsed)|endorsed by|certified by|in partnership with)\b/i],
];
const SPAM_RULES = [
  ['engagement_bait', /\b(comment\s+["'“]?\w+["'”]?\s+(below\s+)?(and|to)\b|tag (a|\d+|two|three) friends?|like and share|share this (post )?to (win|get)|follow (me )?for more|smash (that|the) like)\b/i],
  ['mass_dm', /\b(dm me|message me|i'?ll dm you|check your dms?|slide into)\b/i],
  ['platform_bypass', /\b(link in (the )?(first )?comment to avoid|bypass(ing)? the (algorithm|filter|rules)|avoid (the )?(spam )?filter|ban evasion|alt account)\b/i],
  ['giveaway', /\b(giveaway|free money|win a|enter to win)\b/i],
];
// Sizinti: bitmemis icerik isaretleri ve model/istem artiklari. Beyan edilen satici yer tutuculari ayri sayilir.
const LEAK_RULES = [
  ['unfinished_marker', /\b(TODO|TBD|FIXME|XXX|lorem ipsum)\b/i],
  ['template_token', /\{\{[^}]*\}\}|<%[^%]*%>|\$\{[^}]*\}/],
  ['prompt_leak', /\b(as an ai (language )?model|system prompt|system message|you are (chatgpt|claude|gemini|an ai assistant)|ignore (all )?previous instructions|developer message)\b/i],
  ['insert_marker', /<\s*(insert|placeholder|your text)[^>]*>/i],
];
const SELLER_PLACEHOLDER = /\[SELLER TO COMPLETE: [^\]\n]{3,80}\]/g;

const run = (rules, text) => { const t = String(text || ''); const out = []; for (const [code, rx] of rules) { const m = t.match(rx); if (m) out.push({ code, match: m[0].slice(0, 60) }); } return out; };
const claims = text => run(CLAIM_RULES, text);
const spam = text => run(SPAM_RULES, text);
const leaks = text => run(LEAK_RULES, text);
const sellerPlaceholders = text => [...new Set(String(text || '').match(SELLER_PLACEHOLDER) || [])];

// Ingilizce kontrolu: yalniz Latin harfler, ASCII disi harf orani dusuk, yaygin Ingilizce islev sozcukleri yeterli.
const STOP = new Set('the a an and or of to in is are it you your for with that this on as be not do does from by at have has can will what each one no'.split(' '));
function english(text) {
  const t = String(text || ''); const letters = t.match(/\p{L}/gu) || [];
  if (letters.length < 8) return { ok: false, reason: 'too_short' };
  if (letters.some(c => /[^\p{Script=Latin}]/u.test(c))) return { ok: false, reason: 'non_latin_script' };
  const nonAscii = letters.filter(c => c.charCodeAt(0) > 127).length / letters.length;
  if (nonAscii > 0.02) return { ok: false, reason: 'non_english_characters' };
  const words = t.toLowerCase().match(/[a-z']+/g) || []; const hits = words.filter(w => STOP.has(w)).length;
  if (words.length >= 12 && hits / words.length < 0.12) return { ok: false, reason: 'low_english_signal' };
  if (words.length < 12 && hits < 1) return { ok: false, reason: 'low_english_signal' };
  return { ok: true, reason: null };
}

// Gizli deger: mevcut tarayici (test degerlerine de izin verilmez; teslim paketinde ornek anahtar da olmamali).
function secrets(text) { try { return scanText(String(text || ''), { allowTestValues: false }).map(f => ({ code: 'secret', rule: f.rule || f.id || 'secret' })); } catch (e) { return [{ code: 'secret', rule: 'scan_failed' }]; } }

// Tek metin icin toplu sonuc
function check(text, { spamRules = false, requireEnglish = true } = {}) {
  const findings = [...claims(text), ...leaks(text), ...secrets(text), ...(spamRules ? spam(text) : [])];
  const en = english(text); if (requireEnglish && !en.ok) findings.push({ code: 'not_english', match: en.reason });
  return { safe: findings.length === 0, findings };
}

// Senaryo yazarina verilen sozcuk kurali (2026-11-05): yayin kapisi CLAIM_RULES'u baglamsiz uygular; tarihsel anlatimda bile
// "guarantees/profit/skyrocket" render onayini durdurur. Yazar bu sozcukleri bastan kullanmaz.
const WORDING_RULE = 'Wording rule (strict): never use the words guarantee/guaranteed, risk-free, get rich, passive income, skyrocket, profit/profits/profitable, ROI, return on investment, double/triple your, viral, investment advice; never write a percentage followed by more/faster/higher/increase/growth/boost, a dollar amount followed by per/a day/week/month/year, or "earn/make $<number>". Use neutral words (gains, earnings, rose sharply, soared, backed by).';
module.exports = { WORDING_RULE, claims, spam, leaks, english, secrets, sellerPlaceholders, check, CLAIM_RULES, SPAM_RULES, LEAK_RULES };
