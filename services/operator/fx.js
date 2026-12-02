'use strict';
// Mergen OS - Doviz cevirme (fx/1). Vizyon genisletme #8 (kullanici onayi 2026-11; docs/VIZYON-GENISLETME-2026-11.md).
// Neden: 2026-11-05 canli denemede "1250 euro kac TL" 107 sn surdu (arac yoktu; Markets web'de 10 kez aradi). Bu modul tek arac
// cagrisiyla resmi referans kurundan cevirir:
//   - ECB gunluk referans kurlari (eurofxref-daily.xml; EUR tabanli, anahtarsiz)
//   - TCMB gosterge kurlari (today.xml; TRY tabanli, anahtarsiz). TRY iceren ciftte once TCMB (alis/satis ortasi), olmazsa ECB.
// Altin/ons: bu kaynaklar yayimlamaz -> "kaynak yok" (FX_NO_SOURCE); deger UYDURULMAZ.
// Salt-okunur: yalniz kur dosyasi indirilir, disari kullanici verisi gitmez (egress-log 'fx_rates'). Gun ici onbellek (ayni gun, en cok 6 saat).
// Hizli yol: intent() kesin "<tutar> <para> kac <para>" cumlesini modelsiz tanir (agent.js medya hizli yolunun yaninda).
// Gerekce (yeni dosya): kur kaynaklari, ayristirma ve onbellek tek yerde; tools.js'e yalniz TOOLS kaydi eklenir.
const VERSION = 'fx/1';
const SOURCES = Object.freeze({
  ecb: { url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', name: 'ECB (European Central Bank) daily reference rates' },
  tcmb: { url: 'https://www.tcmb.gov.tr/kurlar/today.xml', name: 'TCMB (Central Bank of the Republic of Türkiye) indicative rates' },
  // Altin (2026-11-06, kopya oturumdan alindi): ECB/TCMB yayimlamaz; anahtarsiz yaklasik kaynak 1 ons altina bagli PAXG tokeninin USDT fiyati
  gold: { url: 'https://api.binance.com/api/v3/ticker/price?symbol=PAXGUSDT', name: 'Binance PAXG/USDT (token backed by 1 troy ounce of gold; approximate)' },
});
const CACHE_MS = 6 * 3600e3, GOLD_CACHE_MS = 5 * 60e3, OZ_GRAMS = 31.1034768;
const HEDGE_MS = Math.max(200, Number(process.env.MERGEN_FX_HEDGE_MS) || 2500);   // TCMB bu surede gelmezse ECB ile yaris (2026-11-11)
const GOLD = /(alt[ıi]n|gold|\bons\b|\bxau\b|\bxag\b|g[üu]m[üu]ş|silver)/i;
const SILVER = /(g[üu]m[üu]ş|silver|\bxag\b)/i;
const OUNCE = /(\bons\b|ounce|\boz\b|\bxau\b)/i;
// Para birimi adlari (kucuk harf, Turkce ekler icin onek eslesmesi)
const ALIASES = [
  ['TRY', ['try', 'tl', 'lira', 'türk lira', 'turk lira', 'turkish lira', '₺']], ['EUR', ['eur', 'euro', 'avro', '€']], ['USD', ['usd', 'dolar', 'dollar', 'amerikan dolar', 'us dollar', '$']],
  ['GBP', ['gbp', 'sterlin', 'pound', 'İngiliz sterlin', 'ingiliz sterlin', '£']], ['CHF', ['chf', 'isviçre frang', 'isvicre frang', 'frank', 'franc', 'swiss franc']], ['JPY', ['jpy', 'yen', '¥']],
  ['CNY', ['cny', 'yuan', 'renminbi']], ['RUB', ['rub', 'ruble', 'rubl']], ['SAR', ['sar', 'riyal']], ['AUD', ['aud', 'avustralya dolar', 'australian dollar']], ['CAD', ['cad', 'kanada dolar', 'canadian dollar']],
  ['SEK', ['sek', 'isveç kron', 'isvec kron', 'swedish krona']], ['NOK', ['nok', 'norveç kron', 'norvec kron', 'norwegian krone']], ['DKK', ['dkk', 'danimarka kron', 'danish krone']],
  ['PLN', ['pln', 'zloti', 'zloty']], ['AZN', ['azn', 'manat']], ['AED', ['aed', 'dirhem', 'dirham']], ['KWD', ['kwd', 'kuveyt dinar']], ['BGN', ['bgn', 'leva', 'lev']], ['RON', ['ron', 'romen ley', 'leu']],
];
const lower = s => String(s == null ? '' : s).toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
// Kod ya da ad -> ISO kodu (bilinmiyorsa null). Uzun ad once: "kanada dolari" USD'ye dusmesin.
function code(v) {
  const s = lower(v).replace(/[.?!]+$/, ''); if (!s) return null;
  if (/^[a-z]{3}$/.test(s) && ALIASES.some(([c]) => c.toLowerCase() === s)) return s.toUpperCase();
  const all = []; for (const [c, names] of ALIASES) for (const n of names) all.push([c, lower(n)]);
  all.sort((a, b) => b[1].length - a[1].length);
  for (const [c, n] of all) if (s === n || (n.length >= 3 && s.startsWith(n) && s.length - n.length <= 6)) return c;
  if (/^[a-z]{3}$/.test(s)) return s.toUpperCase();   // ECB/TCMB'de varsa cevrilir; yoksa FX_CURRENCY_UNKNOWN
  return null;
}
// "1.250", "1,250.50", "1250,5", "5 bin", "2k" -> sayi
function amountOf(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = lower(v).replace(/\s+/g, ''); let mul = 1;
  const m = s.match(/(bin|k|milyon|million|m)$/); if (m) { mul = /^(bin|k)$/.test(m[1]) ? 1e3 : 1e6; s = s.slice(0, -m[1].length); }
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const dot = s.lastIndexOf('.'), com = s.lastIndexOf(',');
  if (dot >= 0 && com >= 0) s = dot > com ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (dot >= 0) s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s;
  else if (com >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  const n = Number(s) * mul; return Number.isFinite(n) ? n : null;
}

// ---- Ayristiricilar (saf)
function parseEcb(xml) {
  const x = String(xml || ''); const d = x.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/); const rates = { EUR: 1 };
  for (const m of x.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) { const r = Number(m[2]); if (r > 0) rates[m[1]] = r; }
  if (!d || Object.keys(rates).length < 2) throw new Error('FX_SOURCE_BAD: ECB dosyasi okunamadi.');
  return { source: 'ecb', date: d[1], perEur: rates };
}
function parseTcmb(xml) {
  const x = String(xml || ''); const d = x.match(/Tarih=["'](\d{2})\.(\d{2})\.(\d{4})["']/); const rates = { TRY: { buy: 1, sell: 1, mid: 1 } };
  for (const m of x.matchAll(/<Currency[^>]*CurrencyCode=["']([A-Z]{3})["'][^>]*>([\s\S]*?)<\/Currency>/g)) {
    const tag = t => { const r = m[2].match(new RegExp('<' + t + '>\\s*([\\d.]+)\\s*</' + t + '>')); return r ? Number(r[1]) : null; };
    const unit = tag('Unit') || 1, buy = tag('ForexBuying'), sell = tag('ForexSelling'); if (!(buy > 0) || !(sell > 0)) continue;
    rates[m[1]] = { buy: buy / unit, sell: sell / unit, mid: (buy + sell) / 2 / unit };
  }
  if (!d || Object.keys(rates).length < 2) throw new Error('FX_SOURCE_BAD: TCMB dosyasi okunamadi.');
  return { source: 'tcmb', date: `${d[3]}-${d[2]}-${d[1]}`, perTry: rates };
}

// ---- Onbellek + indirme
const cache = {};
const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
async function load(src, { now = Date.now() } = {}) {
  const c = cache[src]; if (c && dayOf(c.at) === dayOf(now) && now - c.at < (src === 'gold' ? GOLD_CACHE_MS : CACHE_MS)) return { ...c.data, cached: true };
  try { require('../core/egress-log').record('api', src, 'fx_rates', 0); } catch (e) {}
  const r = await fetch(SOURCES[src].url, { headers: { 'User-Agent': 'MergenOS' }, signal: AbortSignal.timeout(12000) });
  if (!r || !r.ok) throw new Error('FX_SOURCE_DOWN: ' + src.toUpperCase() + ' ' + (r ? r.status : '') + ' dondu.');
  const data = src === 'ecb' ? parseEcb(await r.text()) : src === 'gold' ? parseGold(await r.json()) : parseTcmb(await r.text());
  cache[src] = { at: now, data }; return { ...data, cached: false };
}
function parseGold(j) { const p = Number(j && j.price); if (!(p > 100 && p < 1e6)) throw new Error('FX_SOURCE_BAD: altin fiyati okunamadi.'); return { source: 'gold', usdPerOz: p }; }
function _reset() { for (const k of Object.keys(cache)) delete cache[k]; }

const round = n => (Math.abs(n) >= 100 ? Math.round(n * 100) / 100 : Math.round(n * 1e4) / 1e4);
const fmtN = (n, lang) => Number(n).toLocaleString(lang === 'en' ? 'en-US' : 'tr-TR', { maximumFractionDigits: Math.abs(n) >= 100 ? 2 : 4 });

// Cevirme: { amount, from, to } -> sonuc. Hata kodlari: FX_NO_SOURCE (altin), FX_CURRENCY_UNKNOWN, FX_AMOUNT_INVALID, FX_SOURCE_DOWN
async function convert({ amount = 1, from, to = 'TRY', lang = 'tr' } = {}, { now = Date.now() } = {}) {
  if (SILVER.test(String(from || '')) || SILVER.test(String(to || ''))) return { ok: false, error: 'FX_NO_SOURCE', note: lang === 'en'
    ? 'No source: ECB and TCMB daily files do not publish silver prices, so I will not make one up. I can search the web and quote a named source with its time if you want.'
    : 'Kaynak yok: ECB ve TCMB günlük kur dosyaları gümüş fiyatı yayımlamıyor; değer uydurmuyorum. İsterseniz web\'de arayıp kaynağı ve saatiyle söylerim.' };
  if (GOLD.test(String(from || '')) || GOLD.test(String(to || ''))) return gold({ amount, from, to, lang }, { now });
  const amt = amountOf(amount); if (amt == null || amt < 0 || amt > 1e12) throw new Error('FX_AMOUNT_INVALID: tutar okunamadi.');
  const f = code(from), t = code(to); if (!f || !t) throw new Error('FX_CURRENCY_UNKNOWN: para birimi taninmadi (' + (f ? to : from) + ').');
  if (f === t) return { ok: true, amount: amt, from: f, to: t, result: amt, rate: 1, source: null, rateDate: null, text: `${fmtN(amt, lang)} ${f} = ${fmtN(amt, lang)} ${t}` };
  let out = null, firstErr = null;
  if (f === 'TRY' || t === 'TRY') {
    // Canli 2026-11-11: TCMB gunun ilk cagrisinda 9 sn yanit verdi. HEDGE_MS icinde gelmezse ECB ile yarisir; hangisi once gelirse o kullanilir,
    // gec gelen TCMB yine onbellege yazilir (sonraki soru hizli ve resmi TCMB). ECB'de TRY yoksa ya da ECB duserse TCMB beklenir.
    const tc = load('tcmb', { now }); tc.catch(() => {});
    const early = await Promise.race([tc.then(() => true, () => true), new Promise(r => { const h = setTimeout(() => r(false), HEDGE_MS); if (h.unref) h.unref(); })]);
    if (!early) {
      try { const s = await Promise.any([tc.then(() => null), load('ecb', { now }).then(e => (e.perEur[f] && e.perEur[t] ? e : Promise.reject(new Error('ecb'))))]);
        if (s) out = { rate: s.perEur[t] / s.perEur[f], source: 'ecb', rateDate: s.date, cached: s.cached }; } catch (e) {}
    }
    if (!out) try { const s = await tc; const a = s.perTry[f], b = s.perTry[t];
      if (a && b) { const rate = a.mid / b.mid; out = { rate, source: 'tcmb', rateDate: s.date, cached: s.cached, spread: f === 'TRY' || t === 'TRY' ? { buy: round((f === 'TRY' ? 1 / b.sell : a.buy)), sell: round((f === 'TRY' ? 1 / b.buy : a.sell)) } : null }; } }
    catch (e) { firstErr = e; }
  }
  if (!out) {
    try { const s = await load('ecb', { now }); const a = s.perEur[f], b = s.perEur[t];
      if (!a || !b) throw new Error('FX_CURRENCY_UNKNOWN: ' + (!a ? f : t) + ' ECB/TCMB listesinde yok.');
      out = { rate: b / a, source: 'ecb', rateDate: s.date, cached: s.cached }; }
    catch (e) { throw (/FX_CURRENCY_UNKNOWN/.test(e.message) || !firstErr) ? e : firstErr; }
  }
  const result = round(amt * out.rate), rate = round(out.rate);
  const src = SOURCES[out.source].name; const sp = out.spread ? (lang === 'en' ? `; buy ${fmtN(out.spread.buy, lang)} / sell ${fmtN(out.spread.sell, lang)}` : `; alış ${fmtN(out.spread.buy, lang)} / satış ${fmtN(out.spread.sell, lang)}`) : '';
  const text = lang === 'en'
    ? `${fmtN(amt, lang)} ${f} ≈ ${fmtN(result, lang)} ${t} (1 ${f} = ${fmtN(rate, lang)} ${t}${out.source === 'tcmb' ? ', mid of buy/sell' : ''}${sp}). Source: ${src}, rate date ${out.rateDate}. Official reference rate; banks and exchange offices differ.`
    : `${fmtN(amt, lang)} ${f} ≈ ${fmtN(result, lang)} ${t} (1 ${f} = ${fmtN(rate, lang)} ${t}${out.source === 'tcmb' ? ', alış/satış ortası' : ''}${sp}). Kaynak: ${src}, kur tarihi ${out.rateDate}. Resmi referans kurdur; banka ve döviz bürosu fiyatı farklı olabilir.`;
  return { ok: true, amount: amt, from: f, to: t, result, rate, source: out.source, sourceName: src, rateDate: out.rateDate, cached: out.cached, ...(out.spread ? { buy: out.spread.buy, sell: out.spread.sell } : {}), text };
}

// Altin: gram (varsayilan) ya da ons; ons fiyati USD, para birimine resmi kurla (TCMB/ECB) cevrilir. Has altin; kuyumcu fiyati farklidir.
async function gold({ amount = 1, from, to = 'TRY', lang = 'tr' } = {}, { now = Date.now() } = {}) {
  const fromGold = GOLD.test(String(from || '')); const unitText = fromGold ? from : to; const money = fromGold ? to : from;
  if (GOLD.test(String(money || ''))) throw new Error('FX_CURRENCY_UNKNOWN: altindan altina cevrilmez.');
  const ounce = OUNCE.test(String(unitText || '')); const amt = amountOf(amount); if (amt == null || amt < 0 || amt > 1e12) throw new Error('FX_AMOUNT_INVALID: tutar okunamadi.');
  const m = code(money || 'TRY'); if (!m) throw new Error('FX_CURRENCY_UNKNOWN: para birimi taninmadi (' + money + ').');
  let g; try { g = await load('gold', { now }); } catch (e) { return { ok: false, error: 'FX_SOURCE_DOWN', note: lang === 'en' ? 'Gold price source did not respond; I will not make up a price.' : 'Altın fiyatı kaynağı yanıt vermedi; fiyat uydurmuyorum.' }; }
  const usd = m === 'USD' ? { ok: true, rate: 1, sourceName: null, rateDate: null } : await convert({ amount: 1, from: 'USD', to: m, lang });
  const perUnit = g.usdPerOz * usd.rate / (ounce ? 1 : OZ_GRAMS); const unit = ounce ? (lang === 'en' ? 'troy ounce of gold' : 'ons altın') : (lang === 'en' ? 'gram of gold' : 'gram altın');
  const result = round(fromGold ? amt * perUnit : amt / perUnit);
  const src = SOURCES.gold.name + (usd.sourceName ? ' + ' + usd.sourceName + (usd.rateDate ? ' (' + usd.rateDate + ')' : '') : '');
  const head = fromGold ? `${fmtN(amt, lang)} ${unit} ≈ ${fmtN(result, lang)} ${m}` : `${fmtN(amt, lang)} ${m} ≈ ${fmtN(result, lang)} ${unit}`;
  const text = lang === 'en' ? `${head} (1 ${unit} ≈ ${fmtN(round(perUnit), lang)} ${m}). Source: ${src}. Approximate pure-gold value; jewellers' prices differ (workmanship, spread).`
    : `${head} (1 ${unit} ≈ ${fmtN(round(perUnit), lang)} ${m}). Kaynak: ${src}. Yaklaşık has altın değeridir; kuyumcu fiyatı işçilik ve makas nedeniyle farklıdır.`;
  return { ok: true, gold: true, unit: ounce ? 'oz' : 'g', amount: amt, money: m, perUnit: round(perUnit), result, source: 'gold', sourceName: src, cached: g.cached, text };
}

// ---- Hizli yol: kesin cumle -> { amount, from, to, lang } ya da null. Belirsiz cumle eslesmez (modele gider). Altin eslesmez.
const CUR = '([a-zçğıöşü₺€$£¥ ]{1,24}?)';
const TR_RX = new RegExp('^(?:(\\d[\\d.,]*\\s*(?:bin|k|milyon)?)\\s*)?' + CUR + '\\s*(?:kaç|kac|ne kadar|kaç para|kac para|=|->|eder mi)\\s*' + CUR + '(?:\\s*(?:eder|yapar|ediyor|olur|eder mi))?\\s*\\??$', 'u');
// Hedefsiz soru ("dolar ne kadar", "euro kac"): TL'ye cevrilir (canli olcum 2026-11-11: modele gidip 9 sn suruyordu)
const SOLO_RX = new RegExp('^' + CUR + '\\s*(?:kuru\\s*)?(?:bugün\\s*|bugun\\s*)?(?:ne kadar|kaç para|kac para|kaç tl|kac tl|kaç lira|kac lira|kaç|kac)(?:\\s*oldu)?\\s*\\??$', 'u');
const EN_RX = new RegExp('^(?:how much is|what is|convert)\\s+(\\d[\\d.,]*\\s*(?:k|million)?)\\s*' + CUR + '\\s+(?:in|to|into)\\s+' + CUR + '\\s*\\??$', 'u');
function intent(text) {
  const s = lower(text); if (!s || s.length > 80 || GOLD.test(s) || /\n/.test(String(text))) return null;
  let m = s.match(EN_RX), lang = 'en'; if (!m) { m = s.match(TR_RX); lang = 'tr'; } if (!m) { const o = s.match(SOLO_RX); if (o) m = [o[0], null, o[1], 'tl']; } if (!m) return null;
  const from = code(m[2]), to = code(m[3]); if (!from || !to || from === to) return null;
  if (![from, to].every(c => ALIASES.some(([k]) => k === c))) return null;   // hizli yol yalniz bilinen adlarda
  const amount = m[1] ? amountOf(m[1]) : 1; if (amount == null || amount <= 0) return null;
  return { amount, from, to, lang };
}
async function quick(i) { const r = await convert(i); return r.ok ? r.text : r.note; }

const TOOLS = [{
  name: 'fx_convert', risk: 'read',
  description: 'Doviz ve altin kuru cevirici (TCMB/ECB); do NOT web_search exchange rates. Ornek: 100 dolar kac TL, gram altin.',
  parameters: { type: 'object', properties: { amount: { type: 'number', description: 'Tutar (varsayilan 1)' }, from: { type: 'string', description: 'Kaynak para birimi/altin (EUR, USD, gram altin)' }, to: { type: 'string', description: 'Hedef para birimi (varsayilan TRY)' } }, required: ['from'] },
  run: a => convert(a || {}),
}];

module.exports = { VERSION, SOURCES, ALIASES, OZ_GRAMS, code, amountOf, parseEcb, parseTcmb, parseGold, convert, gold, intent, quick, load, _reset, TOOLS };
