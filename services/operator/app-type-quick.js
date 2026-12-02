'use strict';
// Hizli yol (canli deneme 2026-11-09, iki kez): "Not Defteri'ne sunu yaz: ..." istegini ucretsiz model, aciklama
// duzeltilmesine ragmen Mergen'in kendi not aracina (note_add) yonlendiriyordu. Kesin kaliptaki istek modele gitmez:
// app_open + ui_type, agent.runTool uzerinden (risk sinifi, onay, kill switch aynen gecerli). Belirsiz cumle modele gider.
// Yalniz Not Defteri: gundelik uygulama (K0, ui-act.js EVERYDAY_WORDS); baska uygulama icin genisletilmez.

const APPS = Object.freeze([
  { re: /\bnot\s*defter/, app: 'notepad', window: 'Not Defteri', label: 'Not Defteri' },
  { re: /\bnotepad\b/, app: 'notepad', window: 'Not Defteri', label: 'Not Defteri' },
]);

const MAX_TEXT = 2000;

function low(s) { return String(s || '').toLocaleLowerCase('tr-TR'); }

// Metni ayiklar: once tirnak icindeki ("..." / “...” / «...» / '...'), yoksa ilk iki noktadan sonrasi.
function payload(text) {
  const s = String(text || '');
  const q = s.match(/["“«]([^"”»]{1,2000})["”»]/);
  if (q) return q[1].trim();
  const i = s.indexOf(':');
  if (i >= 0) return s.slice(i + 1).trim();
  return '';
}

function intent(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > MAX_TEXT + 200 || raw.includes('\n')) return null;
  const l = low(raw);
  const app = APPS.find(a => a.re.test(l));
  if (!app) return null;
  // "yaz" fiili sart; "not al" / "notlarima ekle" gibi Mergen notu istekleri buraya girmez.
  if (!/\byaz(?:ar|ın|in|sana|abilir|\b|\s|:)/.test(l)) return null;
  // Yaz fiili uygulama adindan SONRA gelmeli ("Not Defteri'ne ... yaz"); "yazdigim not defteri" gibi cumleler elenir.
  const at = l.search(app.re);
  const yz = l.indexOf('yaz', at);
  if (yz < 0) return null;
  const body = payload(raw);
  if (!body || body.length > MAX_TEXT) return null;
  // 2026-11-18 (canli deneme): "...: elma, armut, muz. Sonra hepsini seç" tum cumleyi metin diye yaziyordu; ikinci komut (sonra/ardindan/ve ... et)
  // ya da satir sayisi istegi ("uc satir yaz:") kesin kalip degildir -> modele (cok adimli ajan) birakilir.
  if (!/["“«]/.test(raw) && /[.!?;]\s*(?:sonra|ard[ıi]ndan|daha sonra|ve sonra|sonrada|then)\b/.test(low(body))) return null;
  if (/\b(?:\d+|bir|iki|üç|uc|dört|dort|beş|bes)\s+sat[ıi]r\b|\bsat[ıi]r\s+sat[ıi]r\b|\bayr[ıi]\s+sat[ıi]r/.test(l.slice(0, l.indexOf(':') >= 0 ? l.indexOf(':') : l.length))) return null;
  return { kind: 'app_type', app: app.app, window: app.window, label: app.label, text: body };
}

// agent: runTool(name, args, ctx) saglayan nesne. Hata firlatirsa cagiran yanit olarak raporlar (modele dusmez:
// uygulama acilmis olabilir, ikinci kez acilmasin).
async function quick(it, agent, { channel = 'hud', wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const ctx = { channel, wait: true };
  const opened = String(await agent.runTool('app_open', { app: it.app }, ctx));
  await wait(1500);
  const typed = String(await agent.runTool('ui_type', { target: 'metin alanı', text: it.text, window: it.window }, ctx));
  const failed = /^HATA|onay bekl|reddedildi|bulunamad/i.test(typed);
  const reply = failed
    ? `${it.label} açıldı ama yazamadım: ${typed.slice(0, 300)}`
    : `${it.label} açıldı ve yazdım: “${it.text.slice(0, 300)}”`;
  return { reply, opened: opened.slice(0, 200), typed: typed.slice(0, 300), ok: !failed };
}

module.exports = { VERSION: 'app-type-quick/1', intent, quick, payload };
