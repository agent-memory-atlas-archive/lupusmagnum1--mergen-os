// Skill: meeting-to-action (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const S = require('../../services/core/secret-scanner');
const ACT = /^(?:[-*•]\s*)?(?:todo|yapilacak|yapılacak|aksiyon|action|karar)?[:\s]*(.+?)$/i;
const CUE = /(yapilacak|yapılacak|todo|aksiyon|action|hazirla|hazırla|gonder|gönder|kontrol et|takip|will|should|need to|yapacak|ilet)/i;
module.exports = { sample: { text: '- Ali: rapor hazirlayacak (cuma)' }, run(input = {}) {
  const lines = S.redact(String(input.text || '')).split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 2000);
  const items = lines.filter(l => CUE.test(l)).map(l => { const m = l.match(ACT); const body = (m ? m[1] : l).trim(); const owner = (body.match(/^@?([\p{L}][\p{L}.\-]{1,30})\s*:/u) || [])[1] || (body.match(/@([\w.-]{2,30})/) || [])[1] || null;
    const due = (body.match(/\b(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?|pazartesi|sali|salı|carsamba|çarşamba|persembe|perşembe|cuma|cumartesi|pazar|monday|tuesday|wednesday|thursday|friday)\b/i) || [])[1] || null;
    return { action: body.slice(0, 240), owner, due }; });
  return { draft: true, created: 0, items };
} };
