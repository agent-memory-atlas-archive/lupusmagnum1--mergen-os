// Mergen OS - dikte temizleme (kullanici karari 2026-10-19; Hitodama'dan alinan fikir): "dokuz... yok on" -> "on".
// YEREL ve kural tabanli: dil modeli cagrilmaz, metin bilgisayardan cikmaz. Yalniz guvenli kaliplar:
//  - dolgu sesleri (ııı, eee, hmm, um, uh) atilir;
//  - art arda yinelenen sozcuk tekillestirilir ("ben ben" -> "ben");
//  - kendini duzeltme: SAYI/SAAT/GUN + duzeltme sozcugu (yok, hayir, pardon, no, I mean, sorry, aslinda) + ayni turden deger -> yalniz son deger;
//  - ilk harf buyuk, sonda noktalama yoksa nokta.
// Belirsiz durumda metne dokunulmaz (anlam degistirmektense ham metin).
'use strict';

const FILLERS = /(^|\s)(ı+|ıı+m*|e{2,}|ee+m+|hı+|hmm+|ehm+|um+|uh+|uhm+|erm+)(?=[\s,.!?…]|$)/giu;
const NUM_WORDS = ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on', 'on bir', 'on iki', 'yirmi', 'otuz', 'kırk', 'elli',
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'twenty', 'thirty', 'forty', 'fifty'];
const DAYS = ['pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi', 'pazar', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'yarın', 'bugün', 'tomorrow', 'today'];
const FIX = ['yok', 'hayır', 'pardon', 'aslında', 'no', 'i mean', 'sorry'];   // 'yani' bilerek yok: Turkcede dolgu olarak da kullanilir

// Deger turu: sayi/saat ya da gun; degilse null (duzeltme uygulanmaz)
function kind(v) {
  const s = String(v || '').toLowerCase().replace(/['’](da|de|ta|te|ya|ye|a|e|ı|i|u|ü)$/u, '');
  if (/^\d{1,2}([:.]\d{2})?$/.test(s) || /^\d+$/.test(s)) return 'num';
  if (NUM_WORDS.includes(s)) return 'num';
  if (DAYS.includes(s)) return 'day';
  return null;
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const VAL = '(\\d{1,2}(?:[:.]\\d{2})?(?:[\'’][a-zçğıöşü]{1,3})?|' + NUM_WORDS.concat(DAYS).sort((a, b) => b.length - a.length).map(esc).join('|') + ')';
const B = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';   // sozcuk siniri ("telefon yok on" -> "on" degil)
const CORR = new RegExp(B + VAL + '\\s*[,.…]*\\s*(?:' + FIX.map(esc).join('|') + ')\\s*[,.…]*\\s*' + VAL + E, 'giu');

function clean(text) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  t = t.replace(FILLERS, '$1').replace(/\s+/g, ' ').replace(/\s+([,.!?…])/g, '$1').replace(/^[,.\s]+/, '').trim();
  // "dokuz... yok on" -> "on" (yalniz ayni turden iki deger arasinda)
  for (let i = 0; i < 3; i++) { const n = t.replace(CORR, (m, a, b) => (kind(a) && kind(a) === kind(b) ? b : m)); if (n === t) break; t = n; }
  t = t.replace(/\b(\p{L}+)(\s+\1\b)+/giu, '$1');
  t = t.replace(/\s+([,.!?…])/g, '$1').replace(/,{2,}/g, ',').trim();
  if (!t) return '';
  t = t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
  if (!/[.!?…:;]$/.test(t)) t += '.';
  return t;
}

module.exports = { clean, kind };
