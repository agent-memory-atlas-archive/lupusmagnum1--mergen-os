'use strict';

/**
 * Mergen OS - Birim Cevirme Hizli Yolu (units/1, A8)
 *
 * Uzunluk, agirlik, sicaklik ve sure birimlerini modelsiz cevirir.
 */

const LENGTH = {
  km: 1000,
  kilometre: 1000,
  kilometer: 1000,
  m: 1,
  metre: 1,
  meter: 1,
  meters: 1,
  cm: 0.01,
  santimetre: 0.01,
  centimeter: 0.01,
  mm: 0.001,
  milimetre: 0.001,
  mil: 1609.344,
  mile: 1609.344,
  miles: 1609.344,
  inc: 0.0254,
  inç: 0.0254,
  inch: 0.0254,
  inches: 0.0254,
  fit: 0.3048,
  feet: 0.3048,
  ft: 0.3048,
  yarda: 0.9144,
  yard: 0.9144
};

const MASS = {
  kg: 1000,
  kilo: 1000,
  kilogram: 1000,
  g: 1,
  gr: 1,
  gram: 1,
  mg: 0.001,
  miligram: 0.001,
  ton: 1000000,
  t: 1000000,
  pound: 453.59237,
  libre: 453.59237,
  lb: 453.59237,
  lbs: 453.59237,
  ons: 28.3495231,
  oz: 28.3495231,
  ounce: 28.3495231
};

const TIME = {
  saniye: 1,
  sec: 1,
  second: 1,
  seconds: 1,
  sn: 1,
  dakika: 60,
  min: 60,
  minute: 60,
  minutes: 60,
  dk: 60,
  saat: 3600,
  hr: 3600,
  hour: 3600,
  hours: 3600,
  gun: 86400,
  gün: 86400,
  day: 86400,
  days: 86400,
  hafta: 604800,
  week: 604800,
  weeks: 604800,
  ay: 2592000, // 30 gun
  month: 2592000,
  yil: 31536000, // 365 gun
  yıl: 31536000,
  year: 31536000
};

const TEMP_ALIASES = {
  celsius: 'c',
  selsiyus: 'c',
  derece: 'c',
  c: 'c',
  '°c': 'c',
  fahrenheit: 'f',
  fahreneyt: 'f',
  f: 'f',
  '°f': 'f',
  kelvin: 'k',
  k: 'k'
};

function normUnit(u) {
  let s = String(u || '').toLowerCase().trim();
  s = s.replace(/['’]?(?:de|da|te|ta)$/u, ''); // gunde -> gun, saatte -> saat, haftada -> hafta
  return s;
}

function fmtNum(n, lang = 'tr') {
  if (Number.isInteger(n)) {
    return lang === 'tr' ? n.toLocaleString('tr-TR') : n.toLocaleString('en-US');
  }
  const rounded = Math.round(n * 10000) / 10000;
  if (lang === 'tr') {
    return String(rounded).replace('.', ',');
  }
  return String(rounded);
}

function convert(val, fromRaw, toRaw, lang = 'tr') {
  const from = normUnit(fromRaw);
  const to = normUnit(toRaw);

  // 1. Sicaklik
  const tFrom = TEMP_ALIASES[from];
  const tTo = TEMP_ALIASES[to];
  if (tFrom && tTo) {
    if (tFrom === tTo) return { val, res: val, from: fromRaw, to: toRaw };
    let c = val;
    if (tFrom === 'f') c = (val - 32) * 5 / 9;
    else if (tFrom === 'k') c = val - 273.15;

    let res = c;
    if (tTo === 'f') res = c * 9 / 5 + 32;
    else if (tTo === 'k') res = c + 273.15;

    return { val, res, from: fromRaw, to: toRaw, isTemp: true };
  }

  // 2. Uzunluk
  if (LENGTH[from] && LENGTH[to]) {
    const meters = val * LENGTH[from];
    const res = meters / LENGTH[to];
    return { val, res, from: fromRaw, to: toRaw };
  }

  // 3. Kutle / Agirlik
  if (MASS[from] && MASS[to]) {
    const grams = val * MASS[from];
    const res = grams / MASS[to];
    return { val, res, from: fromRaw, to: toRaw };
  }

  // 4. Zaman
  if (TIME[from] && TIME[to]) {
    const secs = val * TIME[from];
    const res = secs / TIME[to];
    return { val, res, from: fromRaw, to: toRaw, isTime: true };
  }

  return null;
}

const RX_TR = /^(?:hey\s+mergen[,\s]*)?(?:(\d+(?:[.,]\d+)?|bir)\s+)?([a-zçğıöşü°]+)(?:'?(?:de|da|te|ta))?\s+(?:kaç|kac|ne\s+kadar)\s+([a-zçğıöşü°]+)(?:\s*(?:eder|yapar|vardır|vardir))?\??$/iu;
const RX_EN = /^(?:hey\s+mergen[,\s]*)?(?:(?:how\s+many|what\s+is|convert)\s+)?(\d+(?:[.,]\d+)?|one|a)\s+([a-z°]+)\s+(?:in|to|into)\s+([a-z°]+)\??$/iu;

const BLACKLIST = /\b(dolar|dollar|euro|avro|tl|try|usd|eur|sterlin|pound\s+sterlin|hava|weather|alt[ıi]n|gold)\b/i;

function intent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 70 || s.includes('\n')) return null;
  if (BLACKLIST.test(s)) return null;

  let m = RX_TR.exec(s);
  let lang = 'tr';
  if (!m) {
    m = RX_EN.exec(s);
    lang = 'en';
  }
  if (!m) return null;

  const rawVal = m[1];
  let val = 1;
  if (rawVal) {
    const low = rawVal.toLowerCase();
    if (low === 'bir' || low === 'one' || low === 'a') val = 1;
    else {
      const parsed = parseFloat(rawVal.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed < 0) return null;
      val = parsed;
    }
  }

  const fromRaw = m[2];
  const toRaw = m[3];
  const conv = convert(val, fromRaw, toRaw, lang);
  if (!conv) return null;

  return { ...conv, lang };
}

function quick(it) {
  const vStr = fmtNum(it.val, it.lang);
  const rStr = fmtNum(it.res, it.lang);

  let reply;
  if (it.lang === 'en') {
    reply = `${vStr} ${it.from} is ${rStr} ${it.to}.`;
  } else {
    if (it.isTime && it.val === 1) {
      reply = `1 ${it.from} ${rStr} ${it.to} eder.`;
    } else {
      reply = `${vStr} ${it.from} ≈ ${rStr} ${it.to}.`;
    }
  }
  return reply;
}

module.exports = {
  intent,
  quick,
  convert,
  fmtNum
};
