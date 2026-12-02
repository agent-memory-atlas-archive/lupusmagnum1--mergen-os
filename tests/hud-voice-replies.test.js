// HUD Voice replies: oturumluk, varsayilan kapali, acik niyetli sesli yanit. Sahte fetch/Audio; gercek sentez ve ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const VR = require('../apps/hud/assets/hud-voice-replies.js');
const I = require('../apps/hud/assets/hud-i18n.js');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const SRC = fs.readFileSync(path.join(HUD, 'assets', 'hud-voice-replies.js'), 'utf8').replace(/[/][*][^]*?[*][/]/, '').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');   // yorumlar haric kod
function env({ status = 200, code = null, delay = 0 } = {}) {
  const calls = [], audios = [], revoked = [];
  class Audio { constructor(u) { this.url = u; this.paused = false; audios.push(this); } play() { this.playing = true; return Promise.resolve(); } pause() { this.paused = true; } }
  const e = { calls, audios, revoked, Audio, AbortController, URL: { createObjectURL: () => 'blob:' + (audios.length + 1), revokeObjectURL: u => revoked.push(u) },
    fetch: (url, init) => new Promise((res, rej) => { calls.push({ url, init, body: JSON.parse(init.body) });
      const done = () => res(status === 200 ? { ok: true, blob: async () => ({ size: 10 }) } : { ok: false, status, json: async () => ({ code }) });
      if (init.signal) init.signal.addEventListener('abort', () => rej(new Error('aborted')), { once: true });
      delay ? setTimeout(done, delay) : done(); }) };
  return e;
}
const mk = o => { const e = env(o); const notes = []; const r = VR.create(e, { onNote: (k, c) => notes.push(c ? k + ':' + c : k) }); return { e, r, notes }; };

test('varsayilan KAPALI; yalniz acik kullanici eylemiyle acilir; kapaliyken hicbir istek yok; durum yalniz bellekte', async () => {
  const { e, r } = mk(); assert.equal(r.isOn(), false);
  assert.equal(await r.reply('Hello there, your note is saved.', 'en', true), 'off'); assert.equal(e.calls.length, 0);
  assert.equal(r.set(true), false, 'acik niyet olmadan acilmaz'); assert.equal(r.set(true, false), false); assert.equal(r.set('yes', true), false);
  assert.equal(r.set(true, true), true); assert.equal(r.isOn(), true);
  const fresh = VR.create(env()); assert.equal(fresh.isOn(), false, 'yeni oturum = kapali (kalici tercih yok)');
  assert.doesNotMatch(SRC, /localStorage|sessionStorage|indexedDB|document\.cookie|MergenPrefs\.save/, 'kalici yazim yok');
  assert.doesNotMatch(SRC, /speechSynthesis|https?:\/\/|setInterval|addEventListener\('(visibilitychange|message|focus)'/, 'tarayici sesi, dis adres veya arka plan tetikleyici yok');
});

test('acikken: yalniz kullanicinin baslattigi yanit, asistan baglami ve dogru dil ile /api/tts; baska tetikleyici ses baslatamaz', async () => {
  const { e, r } = mk(); r.set(true, true);
  for (const ui of [false, undefined, null, 'true', 1]) assert.equal(await r.reply('Hello there.', 'en', ui), 'off', String(ui));
  assert.equal(e.calls.length, 0, 'kullanici baslatmadiysa (gecmis, bildirim, arac ciktisi, baska oturum) istek yok');
  assert.equal(await r.reply('Hello there, your note is saved.', 'en', true), 'playing');
  assert.equal(e.calls.length, 1); assert.equal(e.calls[0].url, '/api/tts'); assert.equal(e.calls[0].init.method, 'POST');
  assert.deepEqual(e.calls[0].body, { text: 'Hello there, your note is saved.', locale: 'en-US', source: 'assistant_reply', useContext: 'assistant_explicit_voice_reply', explicitUserIntent: true });
  assert.deepEqual(Object.keys(e.calls[0].body).sort(), ['explicitUserIntent', 'locale', 'source', 'text', 'useContext'], 'saglayici, ses, oturum kimligi veya ek alan gonderilmez');
  const map = { en: 'en-US', es: 'es', fr: 'fr', it: 'it', pt: 'pt-BR', ja: 'ja', 'zh-CN': 'zh-CN' };
  for (const [lang, loc] of Object.entries(map)) { const x = mk(); x.r.set(true, true); await x.r.reply('ok text', lang, true); assert.equal(x.e.calls[0].body.locale, loc, lang); }
  assert.equal(e.audios.length, 1); assert.equal(e.audios[0].playing, true); assert.equal(r.stats().played, 1);
});

test('dil yanit metnine gore secilir: tr/de/ru/ar/ko yerel ses ucuna, digerleri /api/tts ucuna; taninmayan dil metinde kalir', async () => {
  // Kullanici karari (2026-10-10, kisisel kullanim): on iki dilin hepsi seslendirilir; arayuz dili yalniz esitlik bozar
  for (const [t, lang] of [['Merhaba, notunuz kaydedildi. Bugün nasılsın?', 'tr'], ['تم حفظ ملاحظتك.', 'ar'], ['Ваша заметка сохранена.', 'ru'], ['메모를 저장했습니다.', 'ko'], ['Die Straße ist groß und das Wetter ist schön.', 'de']]) { const { e, r, notes } = mk(); r.set(true, true);
    assert.equal(await r.reply(t, 'en', true), 'playing', t); assert.equal(e.calls.length, 1); assert.equal(e.calls[0].url, '/api/voice-tr/speak'); assert.deepEqual(e.calls[0].body, { text: t, lang }, 'yerel uca yalniz metin ve dil gider'); assert.deepEqual(notes, ['playing']); }
  // Arayuz Turkce olsa bile Ingilizce yanit Ingilizce sesle okunur
  { const { e, r } = mk(); r.set(true, true); assert.equal(await r.reply('Hello there, your note is saved and the weekly review is ready for you.', 'tr', true), 'playing'); assert.equal(e.calls[0].url, '/api/tts'); assert.equal(e.calls[0].body.locale, 'en-US'); }
  for (const [t, hud, want] of [['You have two meetings today.', 'tr', 'en'], ['Bugün iki toplantınız var.', 'en', 'tr'], ['Tu nota está guardada y la revisión está lista.', 'en', 'es'], ['La tua nota è stata salvata e la revisione è pronta.', 'en', 'it'], ['メモを保存しました。', 'en', 'ja'], ['您的笔记已保存。', 'en', 'zh-CN'], ['ok text', 'fr', 'fr'], ['OK', 'xx', 'en']]) assert.equal(VR.detect(t, hud), want, t);
  assert.deepEqual(VR.LOCAL, ['tr', 'de', 'ru', 'ar', 'ko']); assert.deepEqual(VR.TEXT_ONLY, []); for (const l of VR.LOCAL) assert.equal(VR.route(l), 'local'); for (const l of ['en', 'es', 'fr', 'it', 'pt', 'ja', 'zh-CN', 'hi']) assert.equal(VR.route(l), 'tts', l);
  assert.equal(VR.route('xx'), null); assert.equal(VR.route('__proto__'), null); assert.equal(VR.localeFor('tr'), null, 'Kokoro esleme tablosu degismedi'); assert.equal(VR.localeFor('__proto__'), null);
  // Yerel uc hata verirse: metin kalir, diger uca GECILMEZ
  { const { e, r, notes } = mk({ status: 409, code: 'TR_VOICE_BUSY' }); r.set(true, true); assert.equal(await r.reply('Bugün iki toplantınız var.', 'en', true), 'unavailable'); assert.equal(e.calls.length, 1); assert.equal(e.calls[0].url, '/api/voice-tr/speak'); assert.deepEqual(notes, ['unavailable:TR_VOICE_BUSY']); }
});

test('mikrofonla sorulan sorunun yaniti: anahtar kapaliyken de okunur, ama yalniz micInitiated === true ise', async () => {
  const { e, r } = mk(); assert.equal(r.isOn(), false);
  for (const v of [false, undefined, null, 'true', 1]) assert.equal(await r.spoken('Hello there, your note is saved.', 'en', v), 'off', String(v)); assert.equal(e.calls.length, 0);
  assert.equal(await r.spoken('Hello there, your note is saved.', 'tr', true), 'playing'); assert.equal(e.calls[0].url, '/api/tts'); assert.deepEqual(e.calls[0].body, { text: 'Hello there, your note is saved.', locale: 'en-US', source: 'assistant_reply', useContext: 'assistant_explicit_voice_reply', explicitUserIntent: true });
  assert.equal(r.isOn(), false, 'anahtar durumu degismez');
});

test('hata yollari: saglayici kapali, politika reddi, belirsiz dil, ag hatasi -> metin kalir, yedek cagrilmaz', async () => {
  for (const [status, code] of [[503, 'VOICE_TRANSPORT_NOT_CONNECTED'], [403, 'VOICE_LOCALE_AMBIGUOUS'], [403, 'VOICE_LOCALE_NOT_SUPPORTED'], [503, 'VOICE_PREVIEW_TIMEOUT'], [403, 'VOICE_KILL_SWITCH_ACTIVE'], [404, null]]) {
    const { e, r, notes } = mk({ status, code }); r.set(true, true);
    assert.equal(await r.reply('Hello there.', 'en', true), 'unavailable'); assert.equal(e.calls.length, 1, 'tek istek; yeniden deneme veya yedek yok'); assert.equal(e.audios.length, 0);
    assert.deepEqual(notes, ['unavailable:' + (code || 'VOICE_ADAPTER_FAILED')]); assert.ok(e.calls.every(c => c.url === '/api/tts')); }
  const bad = env(); bad.fetch = () => Promise.reject(new Error('down')); const notes = []; const r = VR.create(bad, { onNote: (k, c) => notes.push(k + ':' + c) }); r.set(true, true);
  assert.equal(await r.reply('Hello there.', 'en', true), 'unavailable'); assert.deepEqual(notes, ['unavailable:VOICE_TRANSPORT_NOT_CONNECTED']);
  const none = VR.create({}, {}); none.set(true, true); assert.equal(await none.reply('Hello there.', 'en', true), 'unavailable', 'ses altyapisi yoksa sessizce metinde kalir');
  assert.doesNotMatch(SRC, /edge|chatterbox|kokoro|provider\s*:/i, 'istemci saglayici secmez'); assert.equal((SRC.match(/env\.fetch\(/g) || []).length, 1, 'tek istek noktasi: uc dile gore bir kez secilir, hata halinde ikinci uca gidilmez');
});

test('kapatma: bekleyen istek iptal edilir, gecici ses temizlenir, yeni istek baslamaz; yeni yanit oncekini iptal eder', async () => {
  const { e, r, notes } = mk({ delay: 40 }); r.set(true, true);
  const p = r.reply('Hello there, this one is cancelled.', 'en', true); assert.equal(r.busy(), true);
  r.set(false, true); assert.equal(r.isOn(), false); assert.equal(await p, 'cancelled'); assert.equal(e.calls[0].init.signal.aborted, true); assert.equal(e.audios.length, 0); assert.ok(notes.includes('cancelled'));
  assert.equal(await r.reply('Hello again.', 'en', true), 'off'); assert.equal(e.calls.length, 1);
  const b = mk(); b.r.set(true, true); await b.r.reply('First reply.', 'en', true); assert.equal(b.e.audios.length, 1);
  b.r.set(false, true); assert.equal(b.e.audios[0].paused, true); assert.deepEqual(b.e.revoked, ['blob:1'], 'gecici ses temizlendi'); assert.equal(b.r.busy(), false);
  const c = mk({ delay: 30 }); c.r.set(true, true); const p1 = c.r.reply('First.', 'en', true); const p2 = c.r.reply('Second.', 'en', true); assert.equal(await p1, 'cancelled'); assert.equal(await p2, 'playing'); assert.equal(c.e.audios.length, 1);
});

test('READ dugmesi: tek seferlik acik onizleme baglami; anahtardan bagimsiz; acik niyet olmadan istek yok; uzun metin kesilir', async () => {
  const { e, r } = mk(); assert.equal(await r.read('Hello there.', 'en', false), 'off'); assert.equal(await r.read('Hello there.', 'en'), 'off'); assert.equal(e.calls.length, 0);
  assert.equal(await r.read('Hello there.', 'en', true), 'playing'); assert.equal(e.calls[0].body.useContext, 'explicit_user_hud_preview'); assert.equal(e.calls[0].body.source, 'hud_preview'); assert.equal(r.isOn(), false);
  const long = 'This is a sentence. '.repeat(40); assert.ok(VR.clip(long).length <= 400 && VR.clip(long).endsWith('.')); assert.equal(VR.clip('short'), 'short');
  r.set(true, true); await r.reply('**Bold** `code` # heading > quote\n\nnext line', 'en', true); assert.equal(e.calls[1].body.text, 'Bold code heading quote next line', 'bicim isaretleri temizlenir');
  await r.reply(long, 'en', true); assert.ok(e.calls[2].body.text.length <= 400);
  assert.equal(await r.reply('   ', 'en', true), 'empty'); assert.equal(e.calls.length, 4, 'uzun yanit: ilk parca + calarken hazirlanan ikinci parca');
});

test('ayarlar satiri ve HUD kablolamasi: metinler, i18n 12 dil, oturumluk durum, otomatik tetikleyici yok', () => {
  const el = { innerHTML: '', _b: { onclick: null, textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }, querySelector() { return this._b; } };
  const r = VR.create(env()); const out = VR.render(el, { T: s => s, replies: r, lang: 'xx' });
  for (const t of ['Voice replies', 'Off by default', 'Only for this active session', 'Local voice only', 'Text-only for this language', 'Video, publishing, workflows, and automation are not enabled here']) assert.ok(el.innerHTML.includes(t), t);
  assert.match(el.innerHTML, /role="switch" aria-checked="false">Off<\/button>/); assert.equal(out.textOnly, true);
  el._b.onclick(); assert.equal(r.isOn(), true); assert.equal(el._b.attrs['aria-checked'], 'true'); assert.equal(el._b.textContent, 'On'); el._b.onclick(); assert.equal(r.isOn(), false);
  const en = { innerHTML: '', querySelector() { return { setAttribute() {} }; } }; VR.render(en, { T: s => s, replies: r, lang: 'en' }); assert.ok(!en.innerHTML.includes('Text-only for this language'));
  for (const k of ['Voice replies', 'Off by default', 'Only for this active session', 'Local voice only', 'Text-only for this language', 'Voice unavailable — text reply remains available', 'Video, publishing, workflows, and automation are not enabled here', 'On', 'Off']) { const row = I.ROWS.find(x => x[0] === k); assert.ok(row && row.length === 12 && row.every(Boolean), k); }
  assert.equal(I.t('Voice replies', 'tr'), 'Sesli yanıtlar'); assert.equal(I.t('Text-only for this language', 'ar'), 'نص فقط لهذه اللغة'); assert.equal(I.t('Voice unavailable — text reply remains available', 'tr'), 'Ses kullanılamıyor — metin yanıtı kullanılabilir');
  const idx = fs.readFileSync(path.join(HUD, 'index.html'), 'utf8'); const vn = fs.readFileSync(path.join(HUD, 'assets', 'hud-vnext.js'), 'utf8');
  assert.match(idx, /<script src="\/assets\/hud-voice-replies\.js"><\/script>/); assert.match(idx, /tts:false,/);
  const sendFn = idx.slice(idx.indexOf('async function send(text){'), idx.indexOf('async function loadHistory(){')); assert.match(sendFn, /voiceReply\(j\.reply\);/);
  const rest = idx.replace(sendFn, ''); assert.equal((rest.match(/voiceReply\(/g) || []).length, 1, 'tanim disinda baska cagri yok'); assert.doesNotMatch(rest.slice(rest.indexOf("if(ev==='chat:message')"), rest.indexOf("if(ev==='chat:message')") + 200), /speak|voiceReply/, 'baska oturumdan gelen mesaj ses baslatmaz');
  const hist = idx.slice(idx.indexOf('async function loadHistory(){'), idx.indexOf('const input=$(')); assert.doesNotMatch(hist, /speak|voiceReply/, 'gecmis yuklenirken ses yok');
  assert.match(vn, /window\.MergenVoiceReplies\.render\(\$\('hxVoiceRepliesRow'\), \{ T: T, esc: esc, replies: window\.VR\(\), lang: prefs\.lang \|\| 'en' \}\);/);
  // kullanici karari 2026-11-01: telefonda yalniz mikrofonla sorulan sorunun yaniti seslendirilir (spoken + micInitiated); yazili soru yazili kalir
  const mob = fs.readFileSync(path.join(HUD, 'm.html'), 'utf8');
  assert.match(mob, /if \(viaVoice === true && VR && \(data\.reply \|\| data\.text\)\) VR\.spoken\(/, 'mobilde yalniz sesli sorunun yaniti seslenir');
  assert.match(mob, /\$\('btnSend'\)\.onclick\(null, true\)/); assert.doesNotMatch(mob, /VR\.set\(|VR\.reply\(/, 'yazili soruda ses yok');
});

test('cumle cumle seslendirme: kisa metin tek parca; uzun metin en cok uc parca, toplam sinir ayni; sonraki parca onceki calarken hazirlanir', async () => {
  assert.deepEqual(VR.segments('Short reply.'), ['Short reply.']);
  const long = 'Your note is saved in the workspace folder under the name you asked for. I also added a reminder for tomorrow morning at nine so you do not miss it. The weekly review is ready whenever you want to sit down and read it.';
  const segs = VR.segments(long); assert.equal(segs.length, 3); assert.equal(segs.join(' '), long, 'metin kaybolmaz, sirasi degismez'); for (const s of segs) assert.ok(s.length >= 60, s);
  const big = VR.segments('This is a sentence. '.repeat(40)); assert.ok(big.length <= 3); assert.ok(big.join(' ').length <= VR.MAX_CHARS, 'toplam 400 karakter siniri korunur');
  assert.equal(VR.segments('x'.repeat(300)).length, 1, 'cumle siniri yoksa tek parca');
  const { e, r, notes } = mk(); r.set(true, true); assert.equal(await r.reply(long, 'en', true), 'playing');
  assert.equal(e.calls.length, 2, 'ilk parca caliyor, ikinci hazirlaniyor; ucuncu henuz istenmedi'); assert.deepEqual(e.calls.map(c => c.body.text), segs.slice(0, 2)); assert.equal(e.audios.length, 1); assert.equal(r.stats().played, 1);
  await new Promise(s => setImmediate(s)); e.audios[0].onended(); await new Promise(s => setImmediate(s));
  assert.equal(e.audios.length, 2, 'ilk bitince ikinci calar'); assert.equal(e.calls.length, 3); assert.equal(r.busy(), true);
  await new Promise(s => setImmediate(s)); e.audios[1].onended(); await new Promise(s => setImmediate(s)); assert.equal(e.audios.length, 3); e.audios[2].onended();
  assert.equal(r.busy(), false); assert.deepEqual(notes, ['playing', 'done'], 'tek "caliyor" ve tek "bitti" bildirimi'); assert.equal(r.stats().played, 1); assert.equal(e.revoked.length, 3, 'her parcanin gecici sesi temizlenir');
  for (const c of e.calls) assert.deepEqual(Object.keys(c.body).sort(), ['explicitUserIntent', 'locale', 'source', 'text', 'useContext']);
});

test('araya girme: calarken iptal sonraki parcalari da durdurur; sonraki parca hata verirse ses sessizce biter', async () => {
  const long = 'Your note is saved in the workspace folder under the name you asked for. I also added a reminder for tomorrow morning at nine so you do not miss it. The weekly review is ready whenever you want to sit down and read it.';
  const { e, r, notes } = mk({ delay: 20 }); r.set(true, true); await r.reply(long, 'en', true); assert.equal(e.calls.length, 2); assert.equal(r.busy(), true);
  assert.equal(r.cancel(), true); assert.equal(e.audios[0].paused, true); assert.equal(e.calls[1].init.signal.aborted, true, 'hazirlanan parca da iptal edilir'); assert.equal(r.busy(), false);
  await new Promise(s => setTimeout(s, 50)); assert.equal(e.audios.length, 1, 'iptalden sonra yeni ses baslamaz'); assert.equal(e.calls.length, 2); assert.ok(notes.includes('cancelled'));
  // Sonraki parca reddedilirse: ilk parca calar, sonra sessizce biter; "kullanilamiyor" uyarisi verilmez
  let n = 0; const x = env(); const base = x.fetch; x.fetch = (u, i) => (++n === 1 ? base(u, i) : Promise.resolve({ ok: false, status: 403, json: async () => ({ code: 'VOICE_LOCALE_AMBIGUOUS' }) }));
  const xn = []; const xr = VR.create(x, { onNote: (k, c) => xn.push(c ? k + ':' + c : k) }); xr.set(true, true); assert.equal(await xr.reply(long, 'en', true), 'playing');
  await new Promise(s => setImmediate(s)); x.audios[0].onended(); await new Promise(s => setImmediate(s)); assert.equal(x.audios.length, 1); assert.deepEqual(xn, ['playing', 'done']); assert.equal(xr.busy(), false); assert.equal(n, 2, 'yeniden deneme yok');
  const idx = fs.readFileSync(path.join(HUD, 'index.html'), 'utf8'); assert.match(idx, /function voiceBargeIn\(\)\{ const r=window\.__mergenVR; if\(r&&r\.busy\(\)\) r\.cancel\(\); \}/);
  assert.match(idx, /input\.addEventListener\('input',\(\)=>voiceBargeIn\(\)\);/); assert.match(idx, /async function startRec\(\)\{\s*voiceBargeIn\(\);/); assert.match(idx, /if\(!text\) return; if\(state\.busy\)\{ if\(window\.MergenJobs&&window\.MergenJobs\.isCommand\(text\)\) aside\(text\); return; \} voiceBargeIn\(\);/);
});
