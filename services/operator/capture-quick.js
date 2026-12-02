// Mergen OS - Yakalama hizli yolu (capture-quick/1). Canli deneme 2026-11-09 (3. tur): ucretsiz model kullanicinin yazdigi
// metni degistiriyordu ("market alisverisi" -> "market satin alma", "disciyi aramami hatirlat" -> "Disciyi arayin") ve
// koseli parantezli etiketi ("[ajan denemesi]") dusuruyordu; ustelik 12-20 sn suruyordu.
// intent() yalniz KESIN cumleyi modelsiz tanir: "yapilacaklarima ekle: a, b" / "add X to my to-do list" ve
// "<zaman> <is> hatirlat" (tr; yarin/bugun, sabah/aksam, saat, N dakika/saat sonra). Metin kullanicinin sozcukleriyle
// kalir; yalniz "-mami/-memi" eki emir kipine iner (aramami -> ara) ve koseli parantezli etiketler korunur.
// Araclar agent.runTool ile calisir (risk sinifi, kill switch, geri alma gunlugu aynen). Belirsiz cumle modele gider.
'use strict';

const TAGS = /\s*\[[^\]\n]{1,60}\]/g;
const squash = s => String(s || '').replace(/\s+/g, ' ').trim();
const lower = s => String(s || '').toLocaleLowerCase('tr');

function splitTags(text) {
  const tags = (String(text).match(TAGS) || []).map(x => x.trim());
  return { body: squash(String(text).replace(TAGS, ' ')), tags };
}
const withTags = (s, tags) => squash([s, ...tags].join(' '));

// ---- yapilacaklar ----
const TODO_TR_HEAD = /^(?:mergen\s*[,:]?\s*)?(?:yapılacaklar(?:ım)?(?:\s+listem)?(?:a|e)|yapılacak\s+listem(?:e)|listem(?:e)|alışveriş\s+listem(?:e))\s+(?:şunları\s+|şunu\s+)?ekle\s*[:\-–]?\s*(.+)$/iu;
const TODO_TR_TAIL = /^(?:mergen\s*[,:]?\s*)?(.+?)\s*[:\-–]?\s+(?:yapılacaklar(?:ım)?(?:\s+listem)?(?:a|e)|yapılacak\s+listem(?:e)|listem(?:e))\s+ekle$/iu;
// 2026-11-11 canli: "yapılacaklara denetim raporunu oku ekle" (madde ortada) eslesmiyor, modele gidiyordu
const TODO_TR_MID = /^(?:mergen\s*[,:]?\s*)?(?:yapılacaklar(?:ım)?(?:\s+listem)?(?:a|e)|yapılacak\s+listem(?:e)|listem(?:e)|alışveriş\s+listem(?:e))\s+(.+?)\s+ekle$/iu;
const TODO_EN_HEAD = /^add\s+to\s+my\s+(?:to-?do(?:\s+list)?|todo\s+list|list|tasks)\s*[:\-–]?\s*(.+)$/i;
const TODO_EN_TAIL = /^add\s+(.+?)\s+to\s+my\s+(?:to-?do(?:\s+list)?|todo\s+list|list|tasks)$/i;

function todoIntent(body, tags) {
  let m, en = false;
  if ((m = TODO_TR_HEAD.exec(body)) || (m = TODO_TR_TAIL.exec(body)) || (m = TODO_TR_MID.exec(body))) en = false;
  else if ((m = TODO_EN_HEAD.exec(body)) || (m = TODO_EN_TAIL.exec(body))) en = true;
  else return null;
  const items = String(m[1]).split(/\s*[,;]\s*/).map(x => squash(x).replace(/[.!]+$/, '')).filter(x => x.length >= 2);
  if (!items.length || items.length > 10 || items.some(x => x.length > 160)) return null;
  return { kind: 'todo_add', en, items: items.map(x => withTags(x, tags)) };
}

// ---- hatirlatici ----
const pad = n => String(n).padStart(2, '0');
const DAYPART = '(?:sabah|öğlen|öğle|öğleden\\s+sonra|akşam|gece)';
const WHEN_TR = new RegExp('^(?:(bugün|yarın)\\s+)?(?:(' + DAYPART + ')\\s+)?(?:saat\\s+)?(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*\'?\\s*(?:da|de|ta|te))?\\s+', 'iu');
const AFTER_TR = /^(\d{1,3})\s*(dakika|dk|saat)\s+sonra\s+/iu;
const TAIL_TR = /\s+(?:diye\s+)?hatırlat(?:ır\s+mısın|\s+bana|ma\s+kur)?\s*[.!?]?$/iu;

function imperative(s) {
  // "disciyi aramami" -> "disciyi ara"; "ilac almami" -> "ilac al"; baska bicim aynen kalir.
  // "denetim toplantisini" -> "denetim toplantisi": yalniz son sozcukte, unluden sonraki iyelik + belirtme
  // (-sini/-sını/-sunu/-sünü). Baska ek kirpilmaz: yanlis kirpmak, eki birakmaktan kotudur ("kapiyi", "odevi" aynen).
  return s.replace(/(\p{L}{2,}?)m[ae]m[ıi]$/u, '$1')
    .replace(/(\p{L}{2,}[aeıioöuü])(s(?:ını|ini|unu|ünü))$/u, (m, a, e) => a + e.slice(0, 2));
}

function reminderIntent(body, tags, now) {
  const b = squash(body).replace(/^(?:mergen\s*[,:]?\s*)/iu, '');
  if (!TAIL_TR.test(b)) return null;
  let rest = b.replace(TAIL_TR, '');
  const a = AFTER_TR.exec(rest + ' ');
  if (a) {
    const n = Number(a[1]); const mins = /saat/iu.test(a[2]) ? n * 60 : n;
    const text = squash(imperative(rest.slice(a[0].length).trim()));
    if (mins < 1 || mins > 7 * 1440 || text.length < 2 || text.length > 200) return null;
    return { kind: 'reminder_set', en: false, text: withTags(text, tags), args: { inMinutes: mins } };
  }
  const w = WHEN_TR.exec(rest + ' ');
  if (!w || (!w[1] && !w[2] && !/saat|'|da|de|ta|te|[:.]/iu.test(w[0]))) return null;   // tek basina sayi zaman sayilmaz
  let h = Number(w[3]); const mi = w[4] ? Number(w[4]) : 0; const part = lower(w[2] || '');
  if (h > 23 || mi > 59) return null;
  if (/öğleden|akşam/.test(part) && h < 12) h += 12;
  if (/gece/.test(part) && h >= 7 && h < 12) h += 12;
  if (/öğle/.test(part) && !/öğleden/.test(part) && h < 6) h += 12;
  const text = squash(imperative(rest.slice(w[0].length).trim()));
  if (text.length < 2 || text.length > 200) return null;
  const day = lower(w[1] || '');
  let at;
  if (day === 'yarın') { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, mi, 0); at = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(h)}:${pad(mi)}`; }
  else if (day === 'bugün') { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, mi, 0); if (d <= now) return null; at = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(h)}:${pad(mi)}`; }
  else at = `${pad(h)}:${pad(mi)}`;
  return { kind: 'reminder_set', en: false, text: withTags(text, tags), args: { at } };
}

// ---- hatirlatici iptali ("disci hatirlaticisini iptal et, vazgectim"; "35 numarali hatirlaticiyi sil") ----
// Canli deneme: model 20 sn surdu ve yanitta "callariniz" yazdi. Kayit metninde arama yerel; birden cok eslesmede secim sorulur.
const CANCEL_TR = /^(?:mergen\s*[,:]?\s*)?(?:#?(\d{1,6})\s*(?:numaralı|nolu|no'lu)?\s+|(.{2,60}?)\s+)hatırlat(?:ıcı|ma)(?:sı)?(?:nı|ni|yı|yi)?\s+(?:iptal\s+et|sil|kaldır)(?:\s*[,.]?\s*(?:vazgeçtim|gerek\s+kalmadı|lütfen))?\s*[.!]?$/iu;
function cancelIntent(body) {
  const m = CANCEL_TR.exec(body); if (!m) return null;
  if (m[1]) return { kind: 'reminder_cancel', id: Number(m[1]) };
  const q = squash(m[2]).replace(/^(?:şu|o|bu)\s+/iu, ''); if (q.length < 2 || /^(?:bütün|tüm|hepsi)/iu.test(q)) return null;
  return { kind: 'reminder_cancel', query: q };
}
const stem = w => lower(w).replace(/[’']/g, '').replace(/(?:yı|yi|yu|yü|nı|ni|nu|nü|ı|i|u|ü|a|e)$/u, '');

function intent(text, { now = new Date() } = {}) {
  const raw = String(text || ''); if (!raw.trim() || raw.length > 400 || raw.includes('\n')) return null;
  const { body, tags } = splitTags(raw);
  if (body.length < 4) return null;
  return todoIntent(body, tags) || cancelIntent(body) || reminderIntent(body, tags, now);
}

const parse = out => { if (out && typeof out === 'object') return out; try { return JSON.parse(String(out)); } catch (e) { return null; } };
const failed = s => /^HATA|onay bekl|reddedildi|bulunamad|Kill switch|_INVALID|_REQUIRED|_TOO_MANY/i.test(s);

// agent: runTool(name, args, ctx) saglayan nesne. Hata firlatirsa cagiran yanit olarak raporlar.
async function quick(it, agent, { channel = 'hud', deps = {} } = {}) {
  const ctx = { channel, wait: true };
  if (it.kind === 'todo_add') {
    const done = [], bad = [];
    for (const t of it.items) {
      const out = await agent.runTool('todo_add', { text: t }, ctx); const s = typeof out === 'string' ? out : JSON.stringify(out || {});
      if (failed(s)) bad.push(t); else { const o = parse(out) || {}; done.push(o.id ? `${t} (#${o.id})` : t); }
    }
    const head = it.en ? 'Added to your to-do list:' : 'Yapılacaklarınıza eklendi:';
    const miss = bad.length ? '\n' + (it.en ? 'Could not add: ' : 'Eklenemedi: ') + bad.join(', ') : '';
    return { reply: (done.length ? head + '\n' + done.map(x => '- ' + x).join('\n') : '') + miss || (it.en ? 'Nothing was added.' : 'Hiçbir şey eklenemedi.'), ok: !bad.length };
  }
  if (it.kind === 'reminder_set') {
    const out = await agent.runTool('reminder_set', { text: it.text, ...it.args }, ctx); const s = typeof out === 'string' ? out : JSON.stringify(out || {});
    if (failed(s)) return { reply: 'Hatırlatıcı kurulamadı: ' + s.slice(0, 200), ok: false };
    const o = parse(out) || {};
    let when = ''; try { when = new Date(o.at).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { when = ''; }
    return { reply: `Hatırlatıcı kuruldu: “${o.text || it.text}”` + (when && when !== 'Invalid Date' ? ` — ${when}` : '') + (o.id ? ` (#${o.id})` : ''), ok: true };
  }
  if (it.kind === 'reminder_cancel') {
    let id = it.id;
    if (!id) {
      const open = (deps.reminderList || require('./daily-tools').reminderList)() || [];
      const words = it.query.split(/\s+/).map(stem).filter(w => w.length >= 2);
      const hit = open.filter(r => { const t = lower(r.text); return words.every(w => t.includes(w)); });
      if (!hit.length) return { reply: `“${it.query}” içeren bekleyen bir hatırlatıcı bulamadım.` + (open.length ? '\nBekleyenler:\n' + open.slice(0, 8).map(r => `- ${r.text} (#${r.id})`).join('\n') : ' Bekleyen hatırlatıcınız yok.'), ok: false };
      if (hit.length > 1) return { reply: 'Birden çok hatırlatıcı eşleşti; hangisini iptal edeyim? Numarasıyla söyleyin:\n' + hit.slice(0, 8).map(r => `- ${r.text} (#${r.id})`).join('\n'), ok: false };
      id = hit[0].id;
    }
    const out = await agent.runTool('reminder_cancel', { id }, ctx); const s = typeof out === 'string' ? out : JSON.stringify(out || {});
    if (failed(s) || /REMINDER_UNKNOWN/.test(s)) return { reply: `#${id} numaralı bekleyen bir hatırlatıcı bulamadım.`, ok: false };
    const o = parse(out) || {};
    return { reply: `Hatırlatıcı iptal edildi: “${o.text || ''}” (#${o.cancelled || id})`.replace('“” ', ''), ok: true };
  }
  throw new Error('CAPTURE_KIND');
}

module.exports = { VERSION: 'capture-quick/1', intent, quick, imperative };
