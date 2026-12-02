'use strict';
// Hizli yol (canli deneme 2026-11-09): "Hesap Makinesi'ni ac ve 125 carpi 8 yap" isteginde operator 3 kez ekran okudu,
// metin alani olmayan Hesap Makinesi'ne ui_type ile yazmaya calisti (ekran "0" kaldi) ve adim sinirinda sonucu okumadan bitti.
// Kesin kalip (tek dort islem) modele gitmez: app_open + screen_read + dugmelere ADIYLA ui_click + screen_read, agent.runTool ile
// (gundelik uygulama: K0, ui-act.js freeAction). Ekrandaki sonuc yerel hesapla karsilastirilir; uyusmazsa acikca soylenir.
// Dugme adlari Windows'un Turkce arayuzundendir (canlida okundu); bulunamazsa yanit hatayi soyler, model tahmin etmez.

const DIGIT = ['Sıfır', 'Bir', 'İki', 'Üç', 'Dört', 'Beş', 'Altı', 'Yedi', 'Sekiz', 'Dokuz'];
const OPS = Object.freeze({ '+': 'Artı', '-': 'Eksi', '*': 'Çarpılacağı sayı', '/': 'Bölüneceği sayı' });
const SIGN = { '+': '+', '-': '−', '*': '×', '/': '÷' };
const WORD_OP = [[/\s*(?:çarpı|carpi|kere|x|×|\*)\s*/i, '*'], [/\s*(?:bölü|bolu|÷|\/)\s*/i, '/'], [/\s*(?:artı|arti|\+)\s*/i, '+'], [/\s*(?:eksi|−|-)\s*/i, '-']];
const NUM = '(\\d{1,9}(?:[.,]\\d{1,6})?)';
const MAX_DIGITS = 12;

const low = s => String(s || '').toLocaleLowerCase('tr-TR');

function intent(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 200 || raw.includes('\n')) return null;
  const l = low(raw);
  if (!/hesap\s*makine|calculator/.test(l)) return null;
  for (const [rx, op] of WORD_OP) {
    const m = l.match(new RegExp(NUM + rx.source + NUM, 'i'));
    if (!m) continue;
    const a = m[1].replace(',', '.'), b = m[2].replace(',', '.');
    if ((a + b).replace('.', '').length > MAX_DIGITS) return null;
    return { kind: 'calc', a, b, op, label: 'Hesap Makinesi' };
  }
  return null;
}

function expected(it) {
  const a = Number(it.a), b = Number(it.b);
  const v = it.op === '+' ? a + b : it.op === '-' ? a - b : it.op === '*' ? a * b : (b === 0 ? null : a / b);
  return v == null ? null : Math.round(v * 1e6) / 1e6;
}

// "1.000" (binlik nokta), "12,5" (ondalik virgul), "-3" ve Unicode eksi.
function displayNumber(text) {
  const m = String(text || '').match(/Ekran de[gğ]eri\s+([−\-]?[\d.,\s  ]+)/);
  if (!m) return null;
  const n = Number(m[1].replace(/[\s  .]/g, '').replace(',', '.').replace('−', '-'));
  return Number.isFinite(n) ? n : null;
}

const keysFor = s => [...s].map(ch => (ch === '.' ? 'Ondalık ayırıcı' : DIGIT[Number(ch)]));

async function quick(it, agent, { channel = 'hud', wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const ctx = { channel, wait: true };
  const W = 'Hesap Makinesi';
  await agent.runTool('app_open', { app: W }, ctx);
  await wait(1500);
  await agent.runTool('screen_read', { window: W }, ctx);   // ui_click ogeleri bu okumadan cozer
  const seq = ['Temizle', ...keysFor(it.a), OPS[it.op], ...keysFor(it.b), 'Eşittir'];
  const r = String(await agent.runTool('ui_click', { targets: seq, window: W }, ctx));
  if (!/"done":\s*"clicked"/.test(r)) return { ok: false, reply: `Hesap Makinesi açıldı ama tuşlara basamadım: ${r.slice(0, 160)}` };
  await wait(300);
  const read = String(await agent.runTool('screen_read', { window: W }, ctx));
  let shown = null; try { shown = displayNumber(JSON.parse(read).text); } catch (e) { shown = displayNumber(read); }
  const exp = expected(it);
  const expr = `${it.a.replace('.', ',')} ${SIGN[it.op]} ${it.b.replace('.', ',')}`;
  if (shown == null) return { ok: false, reply: `Hesap Makinesi'nde ${expr} işlemini girdim ama ekrandaki sonucu okuyamadım.` };
  const fmt = n => n.toLocaleString('tr-TR', { maximumFractionDigits: 6 });
  if (exp != null && Math.abs(shown - exp) > 1e-6 * Math.max(1, Math.abs(exp))) return { ok: false, reply: `Hesap Makinesi ${expr} için ${fmt(shown)} gösteriyor; benim hesabım ${fmt(exp)}. Bir düğme yanlış basılmış olabilir.` };
  return { ok: true, reply: `Hesap Makinesi'nde ${expr} = ${fmt(shown)} (ekrandan okundu).` };
}


// Duz hesap (plan A7, canli olcum 2026-11-11: "125 carpi 4 kac eder" modele gidiyordu): uygulama ACILMAZ, yerelde hesaplanir.
// Yalniz cumlenin TAMAMI tek dort islemse; "hesap makinesi" gecen cumle yukaridaki uygulama yoluna gider.
const MATH_TAIL = '(?:\\s*(?:kaç\\s+eder|kac\\s+eder|kaç\\s+yapar|kac\\s+yapar|kaçtır|kactir|kaç|kac|ne\\s+eder|eder|nedir|yapar))?\\s*[?=]?\\s*';
function mathIntent(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 80 || raw.includes('\n')) return null;
  const l = low(raw).replace(/^(?:hey\s+mergen[,\s]*)?(?:hesapla\s*[:\-]?\s*)?/, '');
  if (/hesap\s*makine|calculator/.test(l)) return null;
  for (const [rx, op] of WORD_OP) {
    const m = l.match(new RegExp('^' + NUM + rx.source + NUM + MATH_TAIL + '$', 'i'));
    if (!m) continue;
    const a = m[1].replace(',', '.'), b = m[2].replace(',', '.');
    if ((a + b).replace('.', '').length > MAX_DIGITS) return null;
    return { kind: 'math', a, b, op };
  }
  return null;
}

function mathReply(it) {
  const v = expected(it);
  if (v == null) return 'Sıfıra bölme tanımsızdır.';
  const fmt = n => String(n).replace('.', ',');
  return `${fmt(Number(it.a))} ${SIGN[it.op]} ${fmt(Number(it.b))} = ${fmt(v)}`;
}

module.exports = { VERSION: 'calc-quick/1', mathIntent, mathReply, intent, quick, expected, displayNumber, keysFor };
