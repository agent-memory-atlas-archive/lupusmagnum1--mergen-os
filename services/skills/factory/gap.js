// Mergen OS - Skill Factory v2: yetenek boslugu ve niyet yardimcilari (Faz 4). SAF: dosya/ag/DB yok.
// Kullanici komutundan taslak istegini tanir, amaci guvenli bicimde normalize eder, oneri yetenegi ve risk notu turetir.
// "Ogrendim / artik yapabiliyorum" gibi iddialar uretilmez.
'use strict';
const crypto = require('crypto');

const STATUS_MESSAGE = ['Draft skill created.', 'Sandbox evaluation required.', 'Human promotion required before this skill can be used.'];
const FORBIDDEN_CLAIMS = /\b(skill (learned|activated)|ready for autonomous use|i (have )?learned|now i can|artik yapabiliyorum|ogrendim|öğrendim|etkinlestirildi|etkinleştirildi)\b/i;
// Taslak istegi: EN/TR kaliplari
const REQUEST = [/\b(create|build|make|draft|prepare)\b[^.]{0,40}\b(draft skill|skill draft)\b/i, /\bdraft skill\b/i, /\bskill draft\b/i, /\btaslak skill\b/i, /\bskill taslağı\b|\bskill taslagi\b/i, /\btaslak (bir )?(yetenek|beceri)\b/i];
// Yazma/dis/para niyetleri: yalniz risk notu + onay gereksinimi metadata'si; izin/arac EKLENMEZ
const RISKY = [
  [/\b(send|e-?mail|mail|message|dm|post|publish|upload|tweet|share|gönder|gonder|paylaş|paylas|yayınla|yayinla|yükle|yukle)/i, 'external', 'Sending/publishing/uploading is an external action: never part of a draft; would need a separate approval-gated tool.'],
  [/\b(buy|sell|trad(e|es|ing)|orders?|pay|payments?|wallets?|transfers?|satın al|satin al|al-sat|ödeme|odeme)\b/i, 'money', 'Money or trading actions are excluded from drafts.'],
  [/\b(delet|remov|overwrit|move|renam|writ|edit|modif|sil|taşı|tasi|üzerine yaz|duzenle|düzenle)/i, 'write', 'Writing or changing files is not granted to drafts (fsWrite=false).'],
  [/\b(install|download|clone|fetch|scrap|crawl|internet|web\b|http|api\b|indir|kur\b)/i, 'external', 'Network access, downloads and installs are not available to drafts or the sandbox.'],
  [/\b(python|pip|npm|powershell|shell|cmd|exe|binary)\b/i, 'external', 'Python, packages, shells and binaries need a future worker decision (separate approval).'],
];
const CAPS = [
  [/\bcsv\b/i, 'Read tabular rows from a provided synthetic/approved input and summarise them.'],
  [/\bpdf\b/i, 'Summarise text extracted from a provided document input (extraction itself is not available yet).'],
  [/\b(report|rapor|performance|performans|metrics|metrik)\b/i, 'Assemble a structured report object from provided inputs.'],
  [/\b(summar|özet|ozet)/i, 'Produce a short structured summary from provided inputs.'],
];
const STOP = new Set(['a', 'an', 'the', 'for', 'of', 'to', 'and', 'or', 'that', 'this', 'with', 'from', 'on', 'in', 'my', 'me', 'please', 'create', 'build', 'make', 'draft', 'skill', 'prepare', 'bir', 've', 'icin', 'için', 'bu', 'şu', 'su', 'taslak', 'olustur', 'oluştur', 'yap', 'gorevi', 'görevi', 'yapabilmen']);
const TR = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', Ö: 'o', Ş: 's', Ü: 'u' };

let redact = s => s; try { redact = require('../../core/secret-scanner').redact; } catch (e) {}
// Kaynak dosyalara yazilacak amac metni: gizli deger, URL, e-posta, yol, uzun kimlik maskelenir; tek satir; <=200 karakter
function safeText(s, max = 200) {
  let t = redact(String(s == null ? '' : s));
  t = t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>').replace(/\bhttps?:\/\/\S+/gi, '<url>').replace(/\bwww\.\S+/gi, '<url>')
    .replace(/(?:[A-Za-z]:\\|\\\\)[^\s"'<>|]*/g, '<path>').replace(/(?:^|\s)(?:\.{0,2}\/)?(?:[\w.-]+\/){1,}[\w.-]+/g, ' <path>')
    .replace(/\b[0-9a-f]{16,}\b/gi, '<id>').replace(/[`$<>{}]/g, m => (m === '<' || m === '>' ? m : '')).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/<(?!email>|url>|path>|id>|REDACTED)/g, '').replace(/(?<!<email|<url|<path|<id|REDACTED[^>]*)>/g, '');
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}
function isDraftRequest(text) { return REQUEST.some(r => r.test(String(text || ''))); }
function intentSha(text) { return crypto.createHash('sha256').update(String(text || '')).digest('hex'); }
function suggestName(text) {
  const words = safeText(text, 400).replace(/\[REDACTED[^\]]*\]/g, ' ').toLowerCase().replace(/[çğıöşüÇĞİÖŞÜ]/g, c => TR[c] || c).replace(/<[^>]*>/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOP.has(w));
  let n = words.slice(0, 4).join('-'); if (!n) n = 'custom';
  n = ('draft-' + n).replace(/-+/g, '-').slice(0, 44).replace(/-$/, '');
  return /^[a-z][a-z0-9-]{1,48}$/.test(n) ? n : 'draft-custom';
}
function classify(text) {
  const t = String(text || ''); const notes = []; const requested = new Set();
  for (const [rx, risk, note] of RISKY) if (rx.test(t)) { requested.add(risk); notes.push(note); }
  const capability = (CAPS.find(([rx]) => rx.test(t)) || [null, 'Read-only processing of provided inputs (to be specified by a human).'])[1];
  return { declaredRisk: 'read', capability, requestedRisks: [...requested], riskNotes: [...new Set(notes)], approvalNotes: requested.size ? ['Requested capability exceeds read/internal: any such tool would need its own approval-gated implementation and a separate promotion phase.'] : [] };
}
function hasForbiddenClaim(text) { return FORBIDDEN_CLAIMS.test(String(text || '')); }

module.exports = { STATUS_MESSAGE, FORBIDDEN_CLAIMS, safeText, isDraftRequest, intentSha, suggestName, classify, hasForbiddenClaim };
