'use strict';

/**
 * Mergen OS - Takvim ve E-Posta Hizli Okuma Yolu (inbox-cal-quick/1, A26–A29, A31)
 *
 * M0 salt-okunur takvim ve e-posta kontrolleri:
 *   - A26: Takvim bugun
 *   - A27: Takvim bu hafta
 *   - A28: Siradaki toplanti
 *   - A29: Yeni e-posta listesi (yalniz gonderen + konu + saat, en cok 5)
 *   - A31: Onemli e-posta listesi (kural kismi)
 *
 * Kurallar:
 *   - delegate_to KULLANILMAZ (0 model cagrisi).
 *   - E-posta govdesi M0'da asla okunmaz (guvenlik/karantina).
 *   - "Ozetle" istegi modele birakilir (null doner).
 *   - Bagli degilse "Hesaplar sayfasindan baglayabilirsiniz" denir.
 */

const TN = require('../core/tool-names');

const CAL_TOOL = TN.composioTool('GOOGLECALENDAR_EVENTS_LIST');
const MAIL_TOOL = TN.composioTool('GMAIL_FETCH_EMAILS');

const CAL_NOT_CONNECTED = 'Takvim bağlı değil, Hesaplar sayfasından bağlayabilirsiniz.';
const MAIL_NOT_CONNECTED = 'E-posta bağlı değil, Hesaplar sayfasından bağlayabilirsiniz.';

// Negatif kaliplar (yazma, olusturma, silme, ozetleme modele gider)
const CAL_NEGATIVES = /\b(?:olu[sş]tur|ekle\w*|sil\w*|iptal|ayarla|yaz\b|create|delete|cancel|add|schedule)\b/i;
const MAIL_NEGATIVES = /\b(?:[oö]zet\w*|summar\w*|g[oö]nder|send|yaz\b|draft|taslak|sil\w*|delete|ar[sş]ivle)\b/i;

function isToolAvailable(toolName, agent) {
  if (agent) {
    if (Array.isArray(agent.toolSpecs) && agent.toolSpecs.some(t => t.name === toolName)) return true;
    if (Array.isArray(agent.readSpecs) && agent.readSpecs.some(t => t.name === toolName)) return true;
  }
  try {
    const { byName } = require('../core/tools');
    if (byName && byName[toolName]) return true;
  } catch (e) {}
  return false;
}

const WARMING = 'Bağlantılar hâlâ hazırlanıyor (açılıştan sonra yaklaşık bir dakika sürer); birazdan tekrar sorun.';
// Arac hazir mi? Composio oturumu hala aciliyorsa (warming) en cok maxMs bekler; hazir degil ve acilis surerse 'warming' doner
// ("bagli degil" demek yanlis olumsuz olurdu). Dondurulen deger: true | false | 'warming'.
async function ensureTool(toolName, agent, { maxMs = 25000, stepMs = 500 } = {}) {
  if (isToolAvailable(toolName, agent)) return true;
  const c = agent && agent.services && agent.services.composio;
  const warming = () => { try { return !!(c && typeof c.warming === 'function' && c.warming()); } catch (e) { return false; } };
  if (!warming()) return false;
  const end = Date.now() + maxMs;
  while (Date.now() < end && warming()) {
    await new Promise(r => setTimeout(r, stepMs));
    if (isToolAvailable(toolName, agent)) return true;
  }
  if (isToolAvailable(toolName, agent)) return true;
  return warming() ? 'warming' : false;
}

// agent.runTool Composio sonucunu JSON METNI olarak dondurur ({"successful":true,"data":{"messages":[...]}}); liste iç içe olabilir
// (2026-11-11 test: eski surum yalniz ilk katmana bakiyordu, gercek yanitta liste hep bos geliyordu). Derinlik sinirli.
function parseItems(res, depth = 0) {
  if (res == null || depth > 4) return [];
  let d = res;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { return []; } }
  if (Array.isArray(d)) return d;
  if (typeof d !== 'object') return [];
  for (const k of ['items', 'events', 'messages', 'emails', 'data', 'response_data', 'result']) {
    if (d[k] != null) { const r = parseItems(d[k], depth + 1); if (r.length) return r; }
  }
  return [];
}

// Arac hata/engel/onay metni ya da {successful:false} dondurduyse liste bos degil OKUNAMADI demektir (2026-11-11 test: eskiden "gelen kutunuz bos" deniyordu)
function failureOf(raw) {
  if (raw == null) return 'yanıt yok';
  let d = raw;
  if (typeof d === 'string') {
    const t = d.trim(); if (!t) return 'yanıt yok';
    try { d = JSON.parse(t); } catch (e) { return t.replace(/s+/g, ' ').slice(0, 80); }
  }
  if (d && typeof d === 'object' && !Array.isArray(d) && (d.successful === false || (d.error && !d.data))) return String(d.error || 'başarısız').replace(/s+/g, ' ').slice(0, 80);
  return null;
}

// ---- Takvim Niyetleri (A26, A27, A28) ----

const CAL_TODAY_RX = /^(?:hey\s+mergen[,\s]*)?(?:bug[uü]n(?:k[uü])?\s+)?(?:takvimim(?:de)?(?:\s+ne\s+var)?|toplant[ıi]lar[ıi]m(?:\s+neler)?|toplant[ıi]m\s+var\s+m[ıi]|what(?:'s|\s+is)\s+on\s+my\s+calendar\s+today|my\s+calendar\s+today)\??$/iu;
const CAL_WEEK_RX = /^(?:hey\s+mergen[,\s]*)?(?:bu\s+hafta(?:k[uü])?\s+)?(?:neler\s+var|takvimim(?:de)?(?:\s+neler\s+var)?|haftal[ıi]k\s+takvimim|what(?:'s|\s+is)\s+on\s+my\s+calendar\s+this\s+week)\??$/iu;
const CAL_NEXT_RX = /^(?:hey\s+mergen[,\s]*)?(?:s[ıi]radaki|sonraki|ilk)\s+toplant[ıi]m?(?:\s+(?:ne\s+zaman|ka[cç]ta))?|(?:when\s+is\s+my\s+)?next\s+meeting\??$/iu;

function calendarIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 80 || s.includes('\n')) return null;
  if (CAL_NEGATIVES.test(s)) return null;

  if (CAL_NEXT_RX.test(s)) return { kind: 'cal_next', lang: /meeting/i.test(s) ? 'en' : 'tr' };
  if (CAL_WEEK_RX.test(s) && /hafta|week/i.test(s)) return { kind: 'cal_week', lang: /week/i.test(s) ? 'en' : 'tr' };
  if (CAL_TODAY_RX.test(s) && /takvim|toplant[ıi]|calendar/i.test(s)) return { kind: 'cal_today', lang: /calendar/i.test(s) ? 'en' : 'tr' };

  return null;
}

// ---- E-Posta Niyetleri (A29, A31) ----

const MAIL_IMPORTANT_RX = /^(?:hey\s+mergen[,\s]*)?[oö]nemli\s+(?:mail|e-?posta)(?:ler(?:im)?|lar[ıi]m)?(?:\s+var\s+m[ıi]|\s+neler)?\??$/iu;
const MAIL_LIST_RX = /^(?:hey\s+mergen[,\s]*)?(?:yeni\s+(?:mail|e-?posta)(?:\s+var\s+m[ıi])?|son\s+(?:mailler(?:im)?|e-?postalar(?:[ıi]m)?)(?:\s+neler)?|gelen\s+kutum(?:da\s+ne\s+var)?|(?:mailler[ıi]m[ıi]|e-?postalar[ıi]m[ıi])\s+oku|do\s+i\s+have\s+new\s+emails|check\s+my\s+emails)\??$/iu;

function emailIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 80 || s.includes('\n')) return null;
  if (MAIL_NEGATIVES.test(s)) return null; // "ozetle" modele gider!

  if (MAIL_IMPORTANT_RX.test(s)) return { kind: 'mail_important', lang: 'tr' };
  if (MAIL_LIST_RX.test(s)) return { kind: 'mail_list', lang: /email/i.test(s) ? 'en' : 'tr' };

  return null;
}

// A30: E-posta Ozeti (M0 salt-okunur baslik + gonderen + saat; govde okunmaz)
const MAIL_SUMMARY_RX = /^(?:hey\s+mergen[,\s]*)?(?:(?:son\s+)?(?:mailler(?:[ıi]m(?:[ıi])?)?|e-?postalar(?:[ıi]m(?:[ıi])?)?|gelen\s+kutum(?:u)?)\s+[oö]zetle|summarize\s+(?:my\s+)?(?:recent\s+)?(?:emails|inbox)|(?:recent\s+)?(?:email|inbox)\s+summary)\??$/iu;

function emailSummaryIntent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 80 || s.includes('\n')) return null;
  if (/\b(?:g[oö]nder|send|yaz\b|draft|taslak|sil\w*|delete|ar[sş]ivle|cevap|yanıt)\b/i.test(s)) return null;
  if (MAIL_SUMMARY_RX.test(s)) return { kind: 'mail_summary', lang: /email|inbox/i.test(s) ? 'en' : 'tr' };
  return null;
}

// ---- Calistirma ----

async function quickCalendar(it, agent, { channel = 'hud' } = {}) {
  const calAv = await ensureTool(CAL_TOOL, agent);
  if (calAv !== true) {
    return {
      reply: calAv === 'warming' ? WARMING : CAL_NOT_CONNECTED,
      tools: [],
      fast: 'calendar',
      trace: { tools: [], roles: [], specialistTools: [], fast: true }
    };
  }

  const now = new Date();
  let timeMin, timeMax;
  if (it.kind === 'cal_next') {
    timeMin = now.toISOString();
    timeMax = new Date(now.getTime() + 7 * 86400e3).toISOString();
  } else if (it.kind === 'cal_week') {
    timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    timeMax = new Date(now.getTime() + 7 * 86400e3).toISOString();
  } else {
    // Today
    timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0).toISOString();
    timeMax = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).toISOString();
  }

  const toolArgs = {
    calendarId: 'primary',
    calendar_id: 'primary',
    timeMin,
    time_min: timeMin,
    timeMax,
    time_max: timeMax,
    singleEvents: true,
    single_events: true,
    orderBy: 'startTime',
    order_by: 'startTime',
    maxResults: it.kind === 'cal_next' ? 1 : 15,
    max_results: it.kind === 'cal_next' ? 1 : 15
  };

  let raw;
  try {
    if (agent && typeof agent.runTool === 'function') {
      raw = await agent.runTool(CAL_TOOL, toolArgs, { channel });
    } else {
      const { byName } = require('../core/tools');
      raw = await byName[CAL_TOOL].run(toolArgs);
    }
  } catch (e) {
    return {
      reply: CAL_NOT_CONNECTED,
      tools: [CAL_TOOL],
      fast: 'calendar',
      trace: { tools: [CAL_TOOL], roles: [], specialistTools: [], fast: true }
    };
  }

  const calFail = failureOf(raw);
  if (calFail) return { reply: (it.lang === 'en' ? 'Could not read your calendar: ' : 'Takvim okunamadı: ') + calFail, tools: [CAL_TOOL], fast: 'calendar', trace: { tools: [CAL_TOOL], roles: [], specialistTools: [], fast: true } };
  const items = parseItems(raw);

  if (!items.length) {
    let reply;
    if (it.kind === 'cal_next') {
      reply = it.lang === 'en' ? 'You have no upcoming meetings.' : 'Yakın zamanda planlanmış bir toplantınız yok.';
    } else if (it.kind === 'cal_week') {
      reply = it.lang === 'en' ? 'Your calendar is free this week.' : 'Bu hafta takviminizde planlanmış bir etkinlik yok.';
    } else {
      reply = it.lang === 'en' ? 'Your calendar is free today.' : 'Bugün takviminizde planlanmış bir etkinlik yok.';
    }
    return { reply, tools: [CAL_TOOL], fast: 'calendar', trace: { tools: [CAL_TOOL], roles: [], specialistTools: [], fast: true } };
  }

  if (it.kind === 'cal_next') {
    const first = items[0];
    const summary = first.summary || first.title || 'İsimsiz toplantı';
    const startRaw = first.start && (first.start.dateTime || first.start.date);
    let timeStr = '';
    if (startRaw) {
      const d = new Date(startRaw);
      timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    const reply = it.lang === 'en'
      ? `Your next meeting is at ${timeStr}: ${summary}.`
      : `Sıradaki toplantınız saat ${timeStr}'de: ${summary}.`;
    return { reply, tools: [CAL_TOOL], fast: 'calendar', trace: { tools: [CAL_TOOL], roles: [], specialistTools: [], fast: true } };
  }

  const eventsSummary = items.slice(0, 5).map(ev => {
    const s = ev.summary || ev.title || 'Etkinlik';
    const startRaw = ev.start && (ev.start.dateTime || ev.start.date);
    let t = '';
    if (startRaw) {
      const d = new Date(startRaw);
      t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} `;
    }
    return `${t}${s}`.trim();
  }).join(', ');

  const label = it.kind === 'cal_week' ? 'Bu hafta' : 'Bugün';
  const reply = `${label} ${items.length} etkinliğiniz var: ${eventsSummary}.`;
  return { reply, tools: [CAL_TOOL], fast: 'calendar', trace: { tools: [CAL_TOOL], roles: [], specialistTools: [], fast: true } };
}

async function quickEmail(it, agent, { channel = 'hud' } = {}) {
  const mailAv = await ensureTool(MAIL_TOOL, agent);
  if (mailAv !== true) {
    return {
      reply: mailAv === 'warming' ? WARMING : MAIL_NOT_CONNECTED,
      tools: [],
      fast: 'email',
      trace: { tools: [], roles: [], specialistTools: [], fast: true }
    };
  }

  const query = it.kind === 'mail_important' ? 'is:important in:inbox' : 'in:inbox';
  const toolArgs = {
    query,
    q: query,
    max_results: 5,
    maxResults: 5
  };

  let raw;
  try {
    if (agent && typeof agent.runTool === 'function') {
      raw = await agent.runTool(MAIL_TOOL, toolArgs, { channel });
    } else {
      const { byName } = require('../core/tools');
      raw = await byName[MAIL_TOOL].run(toolArgs);
    }
  } catch (e) {
    return {
      reply: MAIL_NOT_CONNECTED,
      tools: [MAIL_TOOL],
      fast: 'email',
      trace: { tools: [MAIL_TOOL], roles: [], specialistTools: [], fast: true }
    };
  }

  const mailFail = failureOf(raw);
  if (mailFail) return { reply: (it.lang === 'en' ? 'Could not read your email: ' : 'E-postalar okunamadı: ') + mailFail, tools: [MAIL_TOOL], fast: 'email', trace: { tools: [MAIL_TOOL], roles: [], specialistTools: [], fast: true } };
  const items = parseItems(raw);
  if (!items.length) {
    const reply = it.kind === 'mail_important'
      ? 'Gelen kutunuzda önemli e-posta bulunmuyor.'
      : (it.kind === 'mail_summary'
        ? (it.lang === 'en' ? 'No recent emails to summarize in your inbox.' : 'Gelen kutunuzda özetlenecek yeni e-posta yok.')
        : (it.lang === 'en' ? 'No new emails in your inbox.' : 'Gelen kutunuzda yeni e-posta yok.'));
    return { reply, tools: [MAIL_TOOL], fast: it.kind === 'mail_summary' ? 'email_summary' : 'email', trace: { tools: [MAIL_TOOL], roles: [], specialistTools: [], fast: true } };
  }

  // YALNIZ gonderen + konu + saat, en cok 5. Govde OKUNMAZ!
  const listStr = items.slice(0, 5).map((m, idx) => {
    let from = String(m.sender || m.from || 'Bilinmeyen').replace(/<[^>]+>/g, '').trim();
    if (from.length > 25) from = from.slice(0, 25);
    // Konu satirinda dogrulama kodu olabilir ("KOD: 291050"): bildirim okuyucudaki ayni maskeleme (kod ve gizli deger gizlenir)
    let subRaw = String(m.subject || 'Konusuz');
    try { subRaw = require('./notifications').mask(subRaw); } catch (e) {}
    const sub = subRaw.slice(0, 40).trim();
    let time = '';
    const when = Number(m.internalDate) || m.messageTimestamp || m.date;   // Composio Gmail: messageTimestamp
    if (when) {
      const d = new Date(when);
      if (!isNaN(d.getTime())) time = ` (${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')})`;
    }
    return `${idx + 1}. ${from}: ${sub}${time}`;
  }).join('; ');

  const title = it.kind === 'mail_important'
    ? 'Önemli e-postalarınız'
    : (it.kind === 'mail_summary'
      ? (it.lang === 'en' ? 'Summary of recent emails' : 'Son e-postalarınızın özeti')
      : (it.lang === 'en' ? 'Son e-postalarınız' : 'Son e-postalarınız'));
  const reply = `${title} (${items.length} adet): ${listStr}.`;

  return {
    reply,
    tools: [MAIL_TOOL],
    fast: it.kind === 'mail_summary' ? 'email_summary' : 'email',
    trace: { tools: [MAIL_TOOL], roles: [], specialistTools: [], fast: true }
  };
}

module.exports = {
  CAL_TOOL,
  MAIL_TOOL,
  calendarIntent,
  emailIntent,
  emailSummaryIntent,
  quickCalendar,
  quickEmail,
  parseItems,
  ensureTool
};
