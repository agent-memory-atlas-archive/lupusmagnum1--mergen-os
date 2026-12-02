'use strict';
// Hizli yol (canli deneme 2026-11-09): "Not Defteri'nde kaydet nerede, bana goster" istegini operator, yonergesi
// ("gostermek icin screen_read + point; screen_look asla") olmasina ragmen bulut ekran goruntusu (screen_look, onayli) ile
// cozmeye calisti. Kesin kaliptaki istek modele gitmez: app_open + screen_read {point, say}, agent.runTool uzerinden
// (yerel okuma; goruntu cihazdan cikmaz; tiklama yok). Yalniz gundelik uygulamalar (ui-act.js EVERYDAY_WORDS).

const APPS = Object.freeze([
  { re: /\bnot\s*defter[a-zçğıöşü']*|\bnotepad\b/, app: 'notepad', window: 'Not Defteri', label: 'Not Defteri', fileMenu: true },
  { re: /\bhesap\s*makine[a-zçğıöşü']*|\bcalculator\b/, app: 'calc', window: 'Hesap Makinesi', label: 'Hesap Makinesi', fileMenu: false },
  { re: /\bpaint[a-zçğıöşü']*/, app: 'mspaint', window: 'Paint', label: 'Paint', fileMenu: true },
  { re: /\bwordpad[a-zçğıöşü']*/, app: 'wordpad', window: 'WordPad', label: 'WordPad', fileMenu: true },
]);

// Metin uygulamalarinda Dosya menusunun icindeki ogeler: ilk gosterme bulamazsa "Dosya" gosterilir.
const FILE_MENU = /^(kaydet|farkl[ıi] kaydet|a[cç]|yeni|yeni sekme|yeni pencere|yazd[ıi]r|sayfa yap[ıi]s[ıi]|kapat)$/;
const FILLER = /\s+(tu[sş]u|d[uü][gğ]mesi|butonu|se[cç]ene[gğ]i|men[uü]s[uü]|ikonu|simgesi)$/;
const MAX_ITEM = 40;

const low = s => String(s || '').toLocaleLowerCase('tr-TR');
const cap = s => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

function intent(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 200 || raw.includes('\n')) return null;
  const l = low(raw);
  if (!/\bnerede\b/.test(l)) return null;
  const app = APPS.find(a => a.re.test(l));
  if (!app) return null;
  const m = l.match(app.re);
  const after = l.slice(m.index + m[0].length);
  const at = after.indexOf('nerede');
  let item = after.slice(0, at).replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').replace(FILLER, '').trim();
  if (!item || item.length > MAX_ITEM || /\b(dosya(m|lar[ıi]m)?|kaydetti[gğ]im|kaydedilen)\b/.test(item)) return null;   // "kaydettigim dosya nerede" dosya aramasidir
  return { kind: 'app_point', app: app.app, window: app.window, label: app.label, item, fileMenu: app.fileMenu && FILE_MENU.test(item) };
}

const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
const pointed = r => !!(r && r.tutor && r.tutor.pointed && !r.tutor.error);

async function quick(it, agent, { channel = 'hud', wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const ctx = { channel, wait: true };
  await agent.runTool('app_open', { app: it.app }, ctx);
  await wait(1500);
  const Item = cap(it.item);
  const first = parse(String(await agent.runTool('screen_read', { window: it.window, point: Item, say: `${Item} burada` }, ctx)));
  if (pointed(first)) return { ok: true, reply: `${it.label} açık; ${Item} ekranda çerçeveyle gösterildi. Tıklamadım, tıklamayı siz yapın.` };
  if (it.fileMenu) {
    const menu = parse(String(await agent.runTool('screen_read', { window: it.window, point: 'Dosya', say: `${Item} Dosya menüsünde` }, ctx)));
    if (pointed(menu)) return { ok: true, reply: `${Item} ${it.label}'nin Dosya menüsünde: Dosya'yı ekranda gösterdim, ona tıklayınca ${Item} listede çıkar (kısayol: ${it.item === 'kaydet' ? 'Ctrl+S' : 'menüde yazar'}).` };
  }
  const why = first && first.tutor && first.tutor.error ? ` (${String(first.tutor.error).slice(0, 120)})` : '';
  return { ok: false, reply: `${it.label} açık ama "${Item}" ekranda bulunamadı${why}. Öğenin adını farklı söyleyebilir misiniz?` };
}

module.exports = { VERSION: 'app-point-quick/1', intent, quick };
