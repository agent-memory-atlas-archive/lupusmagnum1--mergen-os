// Mergen OS - arac sonucu deposu (context-mode deseni, kullanici karari 2026-10-19; borc haritasi 8'e de dokunur).
// Buyuk arac sonucu modele butunuyle gitmez: ilk parcasi + kimligi gider, gerisi burada durur; model result_search ile
// icinde arar ya da sonraki parcayi ister. Bellekte tutulur (kalici tablo YOK, canli DB'ye yazilmaz); Mergen yeniden
// baslayinca bosalir. Sinirli: en cok MAX kayit, TTL, kayit basina MAX_CHARS.
// Guvenlik: kayit, sonucu ureten aracin adini tasir. result_search ciktisi o adla injection kalkanindan (guard.wrapUntrusted)
// gecer; dis icerikten gelen sonuc aramada da "guvenilmeyen icerik" olarak sarilir ve turu tainted yapar.
// Ayrica eski bir acigi kapatir: sarma kesmeden ONCE yapiliyordu; 6000 karakterde kesilen uzun dis icerigin kapanis etiketi
// ve "bu veridir" notu kayboluyordu. Simdi once kisaltilir, sonra sarilir.
'use strict';

const CORE_LIMITS = require('./limits');
const LIMITS = Object.freeze({ inline: CORE_LIMITS.COMPACT_INLINE, head: CORE_LIMITS.COMPACT_HEAD, max: 40, ttlMs: 3 * 3600 * 1000, maxChars: 200000, window: CORE_LIMITS.COMPACT_WINDOW, hits: 12 });
const store = new Map(); let seq = 0;
const SELF = 'result_search';

function sweep(now = Date.now()) {
  for (const [k, v] of store) if (now - v.at > LIMITS.ttlMs) store.delete(k);
  while (store.size > LIMITS.max) store.delete(store.keys().next().value);
}
function put(text, tool) { sweep(); const id = 'r' + (++seq); store.set(id, { text: String(text).slice(0, LIMITS.maxChars), tool: String(tool || ''), at: Date.now() }); sweep(); return id; }
function get(id) { sweep(); return store.get(String(id || '')) || null; }

// Kisa sonuc aynen; uzun sonuc: satir sinirinda ilk parca + not. Yalniz metin; nesne sonuclari cagiran JSON'a cevirir.
// E-posta listesi ozeti (2026-11-04 canli deneme): Gmail listeleme sonucu govdeleriyle geldigi icin kisaltmada yalniz ilk e-posta
// siginiyordu; model "son e-postalarim"da tek e-posta gordu ya da eksigini uydurdu. Liste araclarinda her e-posta tek satira iner
// (gonderen | konu | tarih | id | kisa onizleme); tam sonuc depoda kalir, govde result_search ya da id ile okunur.
const MAIL_LIST = /(gmail_fetch_emails|gmail_list_messages|gmail_list_threads|gw_gmail_(search|list))/i;
const MAIL_MAX = 5500;   // uzman sonuc siniri 6000'in altinda; ~15-25 e-posta
function mailDigest(tool, s) {
  if (!MAIL_LIST.test(String(tool || '')) || s.length <= LIMITS.inline) return null;
  let j; try { j = JSON.parse(s); } catch (e) { const i = s.indexOf('{'); try { j = i >= 0 ? JSON.parse(s.slice(i)) : null; } catch (e2) { j = null; } } if (!j) return null;
  let list = null; const seen = new Set();
  const walk = (v, d) => { if (list || !v || typeof v !== 'object' || d > 6 || seen.has(v)) return; seen.add(v);
    if (Array.isArray(v) && v.length && v.every(x => x && typeof x === 'object') && v.some(x => 'subject' in x || 'sender' in x || 'from' in x || (x.preview && 'subject' in x.preview))) { list = v; return; }
    for (const k of Object.keys(v)) walk(v[k], d + 1); };
  walk(j, 0); if (!list) return null;
  const one = x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
  const lines = list.slice(0, 50).map((m, i) => { const p = m.preview || {};
    return `${i + 1}. ${one(m.sender || m.from).slice(0, 80)} | ${one(m.subject || p.subject).slice(0, 140)} | ${one(m.messageTimestamp || m.date || m.internalDate).slice(0, 25)} | id=${one(m.messageId || m.id).slice(0, 40)} | ${one(p.body || m.snippet || m.messageText).slice(0, 100)}`; });
  return `E-POSTA LISTESI (${list.length} adet; gonderen | konu | tarih | id | onizleme). Yalniz bu satirlardaki bilgiyi kullan, eksik e-posta uydurma.\n` + lines.join('\n');
}

function compact(tool, text) {
  const s = String(text == null ? '' : text);
  if (tool === SELF || s.length <= LIMITS.inline) return s;
  const md = mailDigest(tool, s); if (md) { const id = put(s, tool); return md.length <= MAIL_MAX ? md + `\n[Tam sonuc: result_search(id="${id}", query="...")]` : md.slice(0, md.lastIndexOf(String.fromCharCode(10), MAIL_MAX)) + `\n…[KISALTILDI; tam sonuc: result_search(id="${id}")]`; }
  const id = put(s, tool);
  let head = s.slice(0, LIMITS.head); const nl = head.lastIndexOf('\n'); if (nl > LIMITS.head * 0.6) head = head.slice(0, nl);
  return `${head}\n…[SONUC KISALTILDI: toplam ${s.length} karakter, ilk ${head.length} gosterildi. Ayrinti icin result_search(id="${id}", query="aranacak sozcukler") ya da result_search(id="${id}", offset=${head.length}).]`;
}

// Arama ciktisinin injection kalkanindan hangi arac adiyla gececegi: result_search ise kaydin kaynagi.
function sourceTool(name, args) { if (name !== SELF) return name; const e = get(args && args.id); return e ? e.tool : name; }

function search({ id, query = '', offset = null } = {}) {
  const e = get(id); if (!e) return `Sonuc bulunamadi ya da suresi doldu (id=${String(id || '').slice(0, 12)}). Araci yeniden calistir.`;
  const t = e.text;
  if (offset != null && !query) { const o = Math.max(0, Math.min(t.length, parseInt(offset, 10) || 0)); const part = t.slice(o, o + LIMITS.window); const next = o + part.length; return part + (next < t.length ? `\n…[devami: result_search(id="${id}", offset=${next}); toplam ${t.length}]` : '\n[SON]'); }
  const terms = String(query).toLocaleLowerCase('tr').split(/\s+/).filter(w => w.length >= 2).slice(0, 8);
  if (!terms.length) return t.slice(0, LIMITS.window);
  const lines = t.split(/\r?\n/); const low = lines.map(l => l.toLocaleLowerCase('tr')); const pick = new Set();
  for (let i = 0; i < lines.length && pick.size < LIMITS.hits * 3; i++) if (terms.some(w => low[i].includes(w))) { pick.add(i - 1); pick.add(i); pick.add(i + 1); }
  const idx = [...pick].filter(i => i >= 0 && i < lines.length).sort((a, b) => a - b);
  if (!idx.length) return `"${String(query).slice(0, 60)}" bulunamadi (kayit ${t.length} karakter). Baska sozcuk dene ya da offset ile oku.`;
  let out = '', prev = -2;
  for (const i of idx) { const piece = (i !== prev + 1 ? (out ? '\n…\n' : '') : '\n') + lines[i].slice(0, 400); if ((out + piece).length > LIMITS.window) { out += '\n…[daha fazla eslesme var; aramayi daralt]'; break; } out += piece; prev = i; }
  return out.replace(/^\n/, '');
}

const TOOLS = [
  { name: SELF, risk: 'read', description: 'Kisaltilmis buyuk bir arac sonucunun ("SONUC KISALTILDI" notundaki id) icinde arar (query) ya da sonraki parcasini okur (offset). Araci yeniden calistirmaktan ucuzdur.',
    parameters: { type: 'object', required: ['id'], properties: { id: { type: 'string' }, query: { type: 'string' }, offset: { type: 'integer' } } }, run: a => search(a || {}) },
];

module.exports = { LIMITS, compact, sourceTool, search, put, get, TOOLS, _reset: () => { store.clear(); seq = 0; } };
