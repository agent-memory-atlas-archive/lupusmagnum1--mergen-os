// Mergen OS - Sesli sohbet akisi (voice-dialog/1): yanittan sonraki 8 sn dinleme penceresinde duyulan sozun Mergen'e soylenip
// soylenmedigine YEREL karar verir (kullanici karari 2026-10-16: "once yerel suzgec"; size yonelik gorunmeyen soz hicbir yere gonderilmez),
// araya girildiginde modele giden notu ve "dur / sus" gibi durdurma sozlerini tanir. Saf mantik: ag, dosya, model yok.
'use strict';

const VERSION = 'voice-dialog/1';
const FOLLOWUP_SEC = 8;   // kullanici karari 2026-10-16
const THRESHOLD = 2;

const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[’']/g, '').replace(/[^\p{L}\p{N}?\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const words = s => fold(s).replace(/\?/g, ' ').split(' ').filter(Boolean);

const NAMES = ['mergen', 'nixy', 'merdan'];   // "Merdan": tanima hatasi (stt-corrections)
const STOP = new Set(['dur', 'sus', 'yeter', 'kes', 'dur artık', 'tamam dur', 'sus artık', 'stop', 'stop it', 'enough', 'be quiet', 'quiet', 'shut up', 'cancel', 'iptal', 'vazgeç', 'boşver', 'boş ver']);
const SHORT_OK = new Set(['evet', 'hayır', 'tamam', 'olur', 'peki', 'devam', 'devam et', 'tekrar', 'tekrarla', 'teşekkürler', 'teşekkür ederim', 'sağ ol', 'sağol', 'eyvallah', 'harika', 'süper',
  'yes', 'no', 'okay', 'ok', 'sure', 'go on', 'continue', 'again', 'repeat', 'thanks', 'thank you', 'great', 'nice']);
const REQUEST = [/\b\p{L}+(?:r|ar|er|ır|ir|ur|ür|abilir|ebilir)\s+m[ıiuü](?:s[ıiuü]n|s[ıiuü]n[ıiuü]z)\b/u, /\blütfen\b/, /\bplease\b/, /\b(?:can|could|would|will) you\b/, /\b(?:tell|show|give|remind|read|play|open|find|send) me\b/, /\blet me know\b/];
const VERBS = new Set(['aç', 'kapat', 'çal', 'durdur', 'söyle', 'anlat', 'göster', 'bul', 'yaz', 'hatırlat', 'ekle', 'oku', 'ara', 'gönder', 'kaydet', 'başlat', 'tekrarla', 'özetle', 'çevir', 'açıkla', 'hesapla', 'listele', 'sor', 'kur', 'ayarla', 'aç', 'geç',
  'open', 'close', 'play', 'pause', 'stop', 'tell', 'show', 'find', 'write', 'remind', 'add', 'read', 'search', 'send', 'save', 'start', 'repeat', 'summarize', 'translate', 'explain', 'calculate', 'list', 'set']);
const CONNECT = [/^peki\b/, /^ya\b/, /^bir de\b/, /^o zaman\b/, /^ayrıca\b/, /^bunun yerine\b/, /^onun yerine\b/, /^hayır\b/, /^yok\b/, /^and\b/, /^what about\b/, /^how about\b/, /^also\b/, /^then\b/, /^instead\b/, /^no\b/];
const DEIXIS = new Set(['onu', 'bunu', 'şunu', 'onları', 'bunları', 'onun', 'bunun', 'orası', 'orayı', 'burayı', 'bu', 'şu', 'it', 'that', 'this', 'those', 'these', 'there']);
const WH = new Set(['ne', 'neden', 'niye', 'nasıl', 'kaç', 'hangi', 'hangisi', 'nerede', 'nereye', 'ne zaman', 'kim', 'what', 'why', 'how', 'when', 'where', 'which', 'who']);
const QPART = /(?<![\p{L}\p{N}])m[ıiuü](?:y[ıiuü]m|s[ıiuü]n|y[ıiuü]z|d[ıiuü]r|yd[ıiuü])?(?![\p{L}\p{N}])/u;   // mi, mı, mu, mü (+ ekler); Turkce harflerde \b calismaz
const ME = new Set(['bana', 'benim', 'beni', 'bende', 'bizim', 'me', 'my', 'mine']);
const WE_SUGGEST = [/\b\p{L}+(?:elim|alım|yelim|yalım)\b/u, /\blets\b/, /\blet us\b/];   // birbirine oneri: "ne yiyelim", "let's go"
const INTERJ = new Set(['peki', 'evet', 'hayır', 'tamam', 'bak', 'hey', 'ok', 'okay', 'yes', 'no', 'well', 'so', 'mergen', 'nixy', 'merdan']);
const stem = w => w.slice(0, 5);

function isStop(text) { const f = fold(text).replace(/\?/g, '').trim(); return STOP.has(f) || STOP.has(f.replace(/^(?:mergen|nixy)\s+/, '')); }

/** Dinleme penceresinde duyulan soz Mergen'e mi? Donus: { addressed, score, reasons[] }. Metin hicbir yere yazilmaz. */
function addressed(text, { lastReply = '' } = {}) {
  const raw = String(text || ''); const f = fold(raw); const ws = words(raw); const reasons = []; let score = 0;
  const add = (n, r) => { score += n; reasons.push(r); };
  if (!ws.length) return { addressed: false, score: 0, reasons: ['empty'] };
  if (isStop(raw)) return { addressed: false, score: 0, reasons: ['stop'], stop: true };
  if (ws.some(w => NAMES.includes(w))) add(3, 'name');
  const flat = ws.join(' ');
  if (SHORT_OK.has(flat)) add(3, 'short-reply');
  if (REQUEST.some(r => r.test(f))) add(2, 'request');
  if (VERBS.has(ws[0]) || VERBS.has(ws[ws.length - 1]) || (ws[0] === 'devam' && ws[1] === 'et')) add(2, 'imperative');
  if (CONNECT.some(r => r.test(flat))) add(2, 'connector');
  if (ws.some(w => DEIXIS.has(w))) add(1, 'deixis');
  const question = /\?\s*$/.test(raw.trim()) || ws.some(w => WH.has(w)) || /\bne zaman\b/.test(flat) || QPART.test(flat);
  if (question) add(1, 'question');
  if (ws.some(w => ME.has(w)) || (question && ws.some(w => w.length > 4 && /(?:ım|im|um|üm)$/.test(w)))) add(1, 'about-me');
  const prev = new Set(words(lastReply).filter(w => w.length >= 5).map(stem));
  const overlap = new Set(ws.filter(w => w.length >= 5 && prev.has(stem(w))).map(stem)).size;
  if (overlap) add(Math.min(2, overlap), 'same-topic');
  if (WE_SUGGEST.some(r => r.test(flat))) add(-3, 'talking-to-others');
  const lead = /^\s*([\p{L}]{2,12})\s*,/u.exec(raw);
  if (lead && !INTERJ.has(fold(lead[1]))) add(-3, 'calls-someone-else');
  if (ws.length === 1 && !SHORT_OK.has(flat) && !NAMES.includes(flat) && !VERBS.has(flat)) add(-1, 'single-word');
  return { addressed: score >= THRESHOLD, score, reasons };
}

const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };

/** Araya girildiginde modele eklenen not: yanitin ne kadarinin soylendigi. */
function interruptHint(spoken, lang = 'tr') {
  const s = clip(spoken, 300);
  if (lang === 'tr') return '(Kullanıcı önceki sesli yanıtını keserek konuştu. ' + (s ? 'Yanıtının yalnız şu kısmı söylenebildi: "' + s + '". ' : 'Yanıtın daha başında kesildi. ') + 'Söylenemeyen kısmı tekrar etme; kullanıcının yeni sözüne göre yanıtını düzelt, kısalt ya da konuyu değiştir.)';
  return '(The user interrupted your previous spoken reply. ' + (s ? 'Only this part was spoken: "' + s + '". ' : 'It was cut off at the very start. ') + 'Do not repeat the unspoken part; adjust, shorten or change course based on what the user just said.)';
}

/** Konusma basladiktan sonra gecen sureye gore soylenmis kismi kestirir (cumle sinirinda). */
function spokenPart(reply, elapsedSec, totalSec) {
  const t = String(reply || '').replace(/[*#`_>]/g, '').trim(); if (!t || !(totalSec > 0)) return '';
  const k = Math.max(0, Math.min(1, elapsedSec / totalSec)); const cut = Math.floor(t.length * k);
  const parts = t.split(/(?<=[.!?…])\s+/); let acc = ''; for (const p of parts) { if ((acc + ' ' + p).trim().length > cut + 8) break; acc = (acc + ' ' + p).trim(); }
  return acc || t.slice(0, cut).replace(/\s+\S*$/, '');
}

module.exports = { VERSION, FOLLOWUP_SEC, THRESHOLD, addressed, isStop, interruptHint, spokenPart, fold };
