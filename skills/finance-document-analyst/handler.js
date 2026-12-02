// Skill: finance-document-analyst (Faz 7). Varsayilan PASIF; etkinlestirilirse en fazla draft-only. Dogrudan ag, kabuk veya yayin yok.
const S = require('../../services/core/secret-scanner');
const AMOUNT = /(?:(?:USD|EUR|TRY|TL|\$|€|₺)\s?\d[\d.,]*|\d[\d.,]*\s?(?:USD|EUR|TRY|TL|\$|€|₺))/gi;
const DATE = /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g;
const mask = t => S.redact(t).replace(/\b(?:\d[ -]?){12,}\d\b/g, m => '****' + m.replace(/\D/g, '').slice(-4)).replace(/\bTR\d{2}[\d ]{10,}\b/gi, 'TR** **** (maskeli)');
module.exports = { sample: { text: 'Fatura 12.03.2026 toplam 1.250,00 TL' }, run(input = {}) { const t = mask(String(input.text || '')).slice(0, 20000);
  return { draft: true, amounts: [...new Set(t.match(AMOUNT) || [])].slice(0, 100), dates: [...new Set(t.match(DATE) || [])].slice(0, 100), masked: t.slice(0, 4000), note: 'Analiz taslagidir; yatirim veya vergi tavsiyesi degildir.' }; } };
