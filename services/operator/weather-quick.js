'use strict';

/**
 * Mergen OS - Hava Durumu Hizli Yolu (weather-quick/1, A3/A4)
 *
 * Open-Meteo verisini modelsiz, dogrulanmis sayilarla sablona doker.
 * Sehir yoksa profil sehrine (profile.city / homeCity) bakar; o da yoksa
 * modele birakir (null doner).
 */

const NEGATIVES = /\b(?:uygulama\w*|app\w*|yaz\b|programla\w*|kodla\w*|havaland[ıi]rma\w*|bilet\w*|u[cç]ak\w*|harp\s+okulu|yast[ıi][gğ][ıi]|nereden|nerede\s+sat[ıi]l[ıi]r)\b/i;

function getHomeCity(deps = {}) {
  try {
    if (deps.db) {
      const r = deps.db.prepare("SELECT v FROM ops_state WHERE k='homeCity'").get();
      if (r && r.v) {
        const v = JSON.parse(r.v);
        if (typeof v === 'string' && v.trim()) return v.trim();
      }
    }
  } catch (e) {}
  try {
    const P = require('./profile');
    const p = P.get();
    if (p && p.city && typeof p.city === 'string' && p.city.trim()) return p.city.trim();
  } catch (e) {}
  return null;
}

function cleanPlace(p) {
  if (!p) return null;
  // 2026-11-18: eskiden kesmesiz son 'a'/'e'/'ya'/'ta' da silinip "Ankara" -> "Ankar", "Antalya" -> "Antal" oluyordu. Kesmeli ek her zaman; kesmesiz yalniz -da/-de (kok >= 4 harf).
  const t = String(p).trim();
  if (/['’]/.test(t)) return t.replace(/['’](?:da|de|ta|te|ye|ya|e|a|dan|den|tan|ten)$/iu, '').trim();
  const m = /^(.{4,})(?:da|de)$/iu.exec(t); return m ? m[1] : t;
}

const CITY_RX = /([A-ZÇĞİÖŞÜa-zçğıöşü]{3,30})(?:['’]?(?:da|de|ta|te|ye|ya|e|a))?\s+(?:(?:bug[uü]n|yar[ıi]n|hafta\s+sonu)\s+)?(?:hava|d[ıi][sş]ar[ıi]s[ıi])/iu;
const WEATHER_KW = /\b(?:hava\s+durum\w*|hava\s+nas[ıi]l|d[ıi][sş]ar[ıi]s[ıi]\s+ka[cç]\s+derece|hava\s+ka[cç]\s+derece|hava\s+nas[ıi]lm[ıi][sş]|weather|forecast)\b/i;
const UMBRELLA_KW = /(?:^|\s|[.,!?])[sş]emsiye\s*(?:gerekir\s*mi|laz[ıi]m\s*m[ıi]|alay[ıi]m\s*m[ıi]|almal[ıi]\s*m[ıi]y[ıi]m|al[ıi]n[ıi]r\s*m[ıi])|\bumbrella\b/iu;

function intent(text, ctx = {}) {
  const s = String(text || '').trim();
  if (!s || s.length > 100 || s.includes('\n')) return null;
  if (NEGATIVES.test(s)) return null;

  // D5 (denetim 2026-11-11): "istanbul hava" kisa bicimi; sifat + hava ("temiz hava") eslesmez
  const shortForm = /^([A-ZÇĞİÖŞÜa-zçğıöşü]{3,30})(?:['’]?(?:da|de|ta|te))?\s+hava$/iu.exec(s);
  const isShort = !!shortForm && !/^(?:temiz|a[cç][ıi]k|s[ıi]cak|so[gğ]uk|g[uü]zel|k[oö]t[uü]|taze|kuru|nemli|bas[ıi]n[cç]l[ıi]|bug[uü]n|yar[ıi]n|hafta|bu|iyi|serin|kirli)$/iu.test(shortForm[1]);
  const isWeather = WEATHER_KW.test(s) || isShort;
  const isUmbrella = UMBRELLA_KW.test(s);
  if (!isWeather && !isUmbrella) return null;

  const isEn = /\b(?:weather|forecast|umbrella|tomorrow|today)\b/i.test(s);
  const isTomorrow = /\b(?:yar[ıi]n|tomorrow)\b/i.test(s);
  const isWeekend = /\b(?:hafta\s+sonu|weekend)\b/i.test(s);

  // Sehir tespiti
  let place = null;
  const cm = CITY_RX.exec(s);
  if (cm && !/^(?:bugun|bugün|yarin|yarın|hafta|suan|şu\s*an)$/i.test(cm[1])) {
    place = cleanPlace(cm[1]);
  }

  // "İzmir hava durumu" veya "Ankara hava"
  if (!place) {
    const mPrefix = /^([A-ZÇĞİÖŞÜa-zçğıöşü]{3,30})(?:['’]?(?:da|de|ta|te))?\s+(?:hava\s+durumu|hava|weather)$/iu.exec(s);
    if (mPrefix && !/^(?:bugun|bugün|yarin|yarın|hafta)$/i.test(mPrefix[1])) {
      place = cleanPlace(mPrefix[1]);
    }
  }

  // 2026-11-11 canli tur 3: "what's the weather in Berlin tomorrow" sehri yakalamiyor, kayitli sehre dusuyordu
  if (!place) {
    const mEn = /\b(?:weather|forecast|umbrella)\b[^?]*?\b(?:in|for|at)\s+([A-Za-zÇĞİÖŞÜçğıöşü]{3,30})\b/i.exec(s);
    if (mEn && !/^(?:the|today|tomorrow|tonight|this|next|weekend|now)$/i.test(mEn[1])) place = mEn[1];
  }

  // 2026-11-18 canli deneme: "bugun hava nasil Istanbul" (sehir sonda) kayitli sehre (Denizli) dusup yanlis sehri soyledi
  if (!place) {
    const mTail = /\b(?:hava\s+nas[ıi]l|hava\s+durumu|hava|weather)\s+(?:bug[uü]n\s+|yar[ıi]n\s+|today\s+|tomorrow\s+)?(?:in\s+)?([A-ZÇĞİÖŞÜa-zçğıöşü]{3,30})\s*[?!.]?$/iu.exec(s);
    if (mTail && !/^(?:bug[uü]n|yar[ıi]n|nas[ıi]l|durumu|nedir|ne|ka[cç]|derece|today|tomorrow|now|the|var|m[ıi]|mi|mu|m[uü])$/iu.test(mTail[1])) place = cleanPlace(mTail[1]);
  }

  // Profil sehrine bak
  if (!place) {
    place = getHomeCity(ctx.deps || ctx);
  }

  // Sehir hic yoksa modele birak
  if (!place) return null;

  return {
    place,
    day: isTomorrow ? 'tomorrow' : isWeekend ? 'weekend' : 'today',
    umbrella: isUmbrella,
    lang: isEn ? 'en' : 'tr'
  };
}

async function quick(it, agent, { channel = 'hud' } = {}) {
  let rep;
  if (agent && typeof agent.runTool === 'function') {
    const r = await agent.runTool('weather', { place: it.place }, { channel });
    const o = (typeof r === 'string' ? (() => { try { return JSON.parse(r); } catch (e) { return r; } })() : r); rep = (o && o.data) ? o.data : o;   // agent.runTool nesneyi JSON metni olarak dondurur (canli 2026-11-11)
  } else {
    const T = require('../core/tools').byName.weather;
    rep = await T.run({ place: it.place });
  }

  if (!rep || typeof rep !== 'object') {
    throw new Error('Hava durumu verisi alinamadi');
  }

  const pName = rep.place || it.place;
  const now = rep.now || {};
  const days = rep.days || [];
  const targetDay = it.day === 'tomorrow' ? (days[1] || days[0]) : (it.day === 'weekend' ? (days[2] || days[1] || days[0]) : days[0]);

  const temp = (it.day === 'tomorrow' || it.day === 'weekend')
    ? (targetDay && targetDay.max != null ? targetDay.max : now.temperatureC)
    : now.temperatureC;
  const rain = (targetDay && targetDay.rainChance != null) ? targetDay.rainChance : (days[0] ? days[0].rainChance : 0);
  const sky = (targetDay && targetDay.sky) ? targetDay.sky : (now.sky || 'açık');

  let reply;
  if (it.lang === 'en') {
    const dayLabel = it.day === 'tomorrow' ? 'Tomorrow' : it.day === 'weekend' ? 'This weekend' : 'Today';
    const umbrellaNote = rain >= 40 ? ' Take an umbrella.' : ' No umbrella needed.';
    reply = `${dayLabel} in ${pName}: ${temp}°, ${sky}; rain chance ${rain}%.${it.umbrella ? umbrellaNote : (rain >= 50 ? umbrellaNote : '')}`;
  } else {
    const dayLabel = it.day === 'tomorrow' ? 'Yarın' : it.day === 'weekend' ? 'Hafta sonu' : 'Bugün';
    const umbrellaNote = rain >= 40 ? ' Şemsiye almanız önerilir.' : ' Şemsiyeye gerek yok.';
    if (it.umbrella) {
      if (rain >= 40) {
        reply = `Evet, ${dayLabel.toLowerCase()} ${pName}'de yağmur olasılığı %${rain} (${temp}°, ${sky}); şemsiye alın.`;
      } else {
        reply = `Hayır, ${dayLabel.toLowerCase()} ${pName}'de yağmur beklenmiyor (olasılık %${rain}, ${temp}°, ${sky}); şemsiyeye gerek yok.`;
      }
    } else {
      const extraUmbrella = rain >= 50 ? ' Şemsiye almanız önerilir.' : '';
      reply = `${dayLabel} ${pName} ${temp}°, ${sky}; yağmur olasılığı %${rain}.${extraUmbrella}`;
    }
  }

  return {
    reply: reply.trim(),
    tools: ['weather'],
    fast: 'weather',
    trace: { tools: ['weather'], roles: [], specialistTools: [], fast: true }
  };
}

module.exports = {
  intent,
  quick,
  getHomeCity
};
