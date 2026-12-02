// Akisli yanit: Gemini SSE ayristirma, ajan 'chat:delta' yayini, akisli ses. Gercek ag cagrisi YOK (sahte fetch), gercek anahtar YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const policy = require('../services/core/model-policy');
const LLM = require('../services/core/llm');
const VR = require('../apps/hud/assets/hud-voice-replies.js');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { let v = null; return { get: () => (v ? JSON.parse(JSON.stringify(v)) : null), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit() {} }; };
const sse = (events, split = 37) => { const all = Buffer.from(events.map(e => 'data: ' + JSON.stringify(e) + '\r\n\r\n').join(''), 'utf8'); const chunks = []; for (let i = 0; i < all.length; i += split) chunks.push(all.subarray(i, i + split)); return { ok: true, status: 200, body: (async function* () { for (const c of chunks) yield c; })() }; };

test('Gemini akisi: parcalar sirayla onText ile gelir; dusunme parcasi yayilmaz; sonuc bicimi akissiz yolla ayni; hata ayni bicimde firlar', async () => {
  policy.useStore(mem()); const keep = process.env.GOOGLE_API_KEY, f0 = global.fetch; process.env.GOOGLE_API_KEY = 'test-value-not-a-real-key'; const calls = [];
  try {
    const ev = [{ candidates: [{ content: { parts: [{ text: 'gizli dusunce', thought: true }] } }] }, { candidates: [{ content: { parts: [{ text: 'Merhaba, ' }] } }] }, { candidates: [{ content: { parts: [{ text: 'notunuz kaydedildi. Çok güzel.' }] } }] },
      { candidates: [{ content: { parts: [{ functionCall: { name: 'note_add', args: { text: 'x' } }, thoughtSignature: 'sig1' }] } }], usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 7, thoughtsTokenCount: 2 } }];
    global.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), headers: init.headers }); return sse(ev, 23); };
    const llm = new LLM({ emit() {} }); assert.equal(llm.provider.name, 'gemini'); const got = [];
    const r = await llm.provider.chat({ system: 's', messages: [{ role: 'user', content: 'selam' }], tools: [], onText: t => got.push(t) });
    assert.deepEqual(got, ['Merhaba, ', 'notunuz kaydedildi. Çok güzel.'], 'cok baytli harfler parca sinirinda bozulmaz'); assert.equal(r.text, 'Merhaba, notunuz kaydedildi. Çok güzel.'); assert.equal(r.toolCalls.length, 1); assert.equal(r.toolCalls[0].name, 'note_add');
    assert.equal(r.raw.parts.length, 4, 'parcalar aynen saklanir'); assert.equal(r.raw.parts[3].thoughtSignature, 'sig1', 'dusunme imzasi sonraki istege geri gider'); assert.deepEqual(r.usage, { in: 11, out: 9 });
    assert.match(calls[0].url, /:streamGenerateContent\?alt=sse$/); assert.ok(!calls[0].url.includes('test-value'), 'anahtar adreste degil'); assert.equal(calls[0].headers['x-goog-api-key'], 'test-value-not-a-real-key');
    global.fetch = async url => { calls.push({ url }); return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'tam' }] } }] }) }; };
    const plain = await llm.provider.chat({ messages: [{ role: 'user', content: 'x' }] }); assert.equal(plain.text, 'tam'); assert.match(calls[calls.length - 1].url, /:generateContent$/, 'onText yoksa akissiz yol');
    global.fetch = async () => ({ ok: false, status: 429, text: async () => 'quota' }); await assert.rejects(llm.provider.chat({ messages: [{ role: 'user', content: 'x' }], onText() {} }), /HTTP 429: quota/);
    global.fetch = async () => sse([{ candidates: [{ content: { parts: [{ text: 'a' }] } }] }]); assert.equal((await llm.provider.chat({ messages: [{ role: 'user', content: 'x' }], onText() { throw new Error('dinleyici hatasi'); } })).text, 'a', 'dinleyici hatasi yaniti bozmaz');
  } finally { if (keep === undefined) delete process.env.GOOGLE_API_KEY; else process.env.GOOGLE_API_KEY = keep; global.fetch = f0; }
});

test('ajan ve HUD kablolamasi: yalniz HUD kanali + kayitli + hassas olmayan tur akar; olay yalniz bu istemcinin bekleyen turuna uygulanir; nihai yanit degismez', () => {
  const a = src('services/core/agent.js'); assert.ok(a.includes("const streaming = persist && !localSensitive && channel === 'hud' && !!origin;"), 'hassas icerik ve kayitsiz tur akmaz');
  assert.ok(a.includes("this.eventBus.emit('chat:delta', { channel, origin, turn, step, text: String(t).slice(0, 4000) })")); assert.ok(a.includes('...(onText ? { onText } : {}) });'));
  assert.ok(a.includes(".run(channel, 'assistant', localSensitive ? HIDDEN_REPLY : final)"), 'kalici kayit nihai yanittir');
  assert.ok(src('services/hud-server.js').includes("'chat:message', 'chat:delta', 'reminder:due', 'content:ready'"));
  const idx = src('apps/hud/index.html'); assert.ok(idx.includes("if(!L||data.origin!==CLIENT||data.channel!=='hud'||typeof data.text!=='string') return;"), 'baska istemcinin akisi islenmez');
  assert.ok(idx.includes('if(data.step!==L.step){ L.step=data.step;'), 'yeni model adimi onceki taslagi siler'); assert.match(idx, /state\.live=null;\n[^\n]*\n[^\n]*\n    fill\(ph, j\.reply\|\|'Tamam\.', \{ pending: j\.pending, provider: activeProv \}\);/, 'nihai metin her zaman /command yanitindan yazilir');
  assert.ok(idx.includes("if(vs) vs.end(j.reply||''); else voiceReply(j.reply);")); assert.ok(idx.includes('finally{ state.live=null; window.__mergenVoiceStreaming=false;'));
  const l = src('services/core/llm.js'); assert.ok(l.includes('if (p.text && !p.thought) { try { onText(p.text); } catch (e) {} }')); assert.ok(l.includes('AbortSignal.timeout(TIMEOUT)'));
  assert.ok(src('apps/hud/assets/hud-voice-tr.js').includes('if (win.__mergenVoiceStreaming) return;'), 'cift ses olmaz');
});

function env({ status = 200 } = {}) { const calls = [], audios = [], revoked = [];
  class Audio { constructor(u) { this.url = u; audios.push(this); } play() { this.playing = true; return Promise.resolve(); } pause() { this.paused = true; } }
  return { calls, audios, revoked, Audio, AbortController, URL: { createObjectURL: () => 'blob:' + (audios.length + 1), revokeObjectURL: u => revoked.push(u) },
    fetch: (url, init) => { calls.push({ url, body: JSON.parse(init.body), signal: init.signal }); return Promise.resolve(status === 200 ? { ok: true, blob: async () => ({}) } : { ok: false, status, json: async () => ({}) }); } }; }
const tick = () => new Promise(r => setImmediate(r));

test('akisli ses: ilk cumle hazir olunca istek gider; kalan metin sonda; toplam sinir ve tek istek kurali korunur; yetkisiz acilmaz; iptal keser', async () => {
  const e = env(); const notes = []; const r = VR.create(e, { onNote: k => notes.push(k) });
  assert.equal(r.stream('en', 'switch', true), null, 'anahtar kapaliyken acilmaz'); assert.equal(r.stream('en', 'mic', false), null); assert.equal(r.stream('en', 'other', true), null);
  const s = r.stream('en', 'mic', true); assert.ok(s); assert.equal(r.busy(), true);
  s.push('Your note is saved'); await tick(); assert.equal(e.calls.length, 0, 'cumle bitmeden istek yok');
  const one = 'Your note is saved in the workspace folder under the name you asked for. '; s.push(one + 'I also added'); await tick(); await tick();
  assert.equal(e.calls.length, 1); assert.equal(e.calls[0].url, '/api/tts'); assert.equal(e.calls[0].body.text, one.trim()); assert.equal(e.calls[0].body.useContext, 'assistant_explicit_voice_reply'); assert.equal(e.audios.length, 1, 'metin surerken ses basladi');
  const full = one + 'I also added a reminder for tomorrow morning at nine so you do not miss it. The weekly review is ready.'; s.push(full); await tick(); await tick(); s.end(full); await tick(); await tick();
  for (let i = 0; i < 4; i++) { const a = e.audios[e.audios.length - 1]; if (a && a.onended) a.onended(); await tick(); await tick(); }
  assert.ok(e.calls.length >= 2 && e.calls.length <= 3, 'en cok uc parca'); assert.equal(e.calls.map(c => c.body.text).join(' '), full, 'metin kaybolmaz, tekrar edilmez');
  assert.equal(r.busy(), false); assert.deepEqual(notes, ['playing', 'done']); assert.equal(r.stats().played, 1);
  // Turkce metin yerel uca gider; uzun metin sinirda kesilir
  const e2 = env(); const r2 = VR.create(e2, {}); r2.set(true, true); const s2 = r2.stream('en', 'switch', true); const tr = 'Notunuz çalışma alanındaki klasöre istediğiniz adla kaydedildi ve hazır. '; s2.end(tr.repeat(12)); await tick(); await tick();
  assert.equal(e2.calls[0].url, '/api/voice-tr/speak'); assert.equal(e2.calls[0].body.lang, 'tr'); assert.ok(e2.calls[0].body.text.length <= VR.MAX_CHARS);
  // Iptal: bekleyen istek kesilir, yeni ses baslamaz
  const e3 = env(); const r3 = VR.create(e3, {}); const s3 = r3.stream('en', 'mic', true); s3.push(one + 'More text is coming'); assert.equal(r3.cancel(), true); await tick(); await tick(); assert.equal(e3.audios.length, 0); s3.end(one); await tick(); assert.equal(e3.calls.length, 1, 'iptalden sonra istek yok');
  // Hata: ilk parca reddedilirse metin kalir, ikinci uca gidilmez
  const e4 = env({ status: 403 }); const n4 = []; const r4 = VR.create(e4, { onNote: k => n4.push(k) }); const s4 = r4.stream('en', 'mic', true); s4.end('Hello there, this is a short reply.'); await tick(); await tick(); await tick();
  assert.equal(e4.calls.length, 1); assert.equal(e4.audios.length, 0); assert.deepEqual(n4, ['unavailable']); assert.equal(r4.busy(), false);
});

test('video sesi: sohbetle ayni ses (secili Supertonic sesi) render basinda bir kez secilir; bilet kurali once gelir; render ortasinda baska sese gecilmez', () => {
  const py = src('studio/studio.py'); const fn = py.slice(py.indexOf('def tts(text, voice, rate, out):'), py.indexOf('def duration(path):'));
  assert.ok(fn.indexOf('if _TICKET is not True:') < fn.indexOf('STUDIO_NARRATION_ENGINE'), 'bilet denetimi motor seciminden once'); assert.ok(fn.includes('if not vt.st_ready(): raise RuntimeError("NARRATION_ENGINE_MISSING'), 'kurulu degilse hata; sessiz gecis yok');
  assert.ok(fn.includes('vt.synth_st_expressive(wav, "en", text)'), 'video seslendirmesi yalniz Ingilizce (cumle bazinda ifadeli okuma, 2026-11-05)'); assert.ok(fn.includes('snap_to_script(text, align_words(wav), dur)'), 'kelime zamanlamasi korunur');
  // Kullanici karari (2026-10-17): butun videolar Mergen'in secili sesiyle (voice-style); Kokoro video secenegi yok, motor her zaman Supertonic
  const st = src('services/studio.js'); assert.ok(st.includes("narrationVoice() { return require('./voice/voice-style').get(); }")); assert.ok(st.includes("engine: 'supertonic', language: 'en' }"), 'Kokoro video secenegi yok');
  assert.ok(st.includes('STUDIO_NARRATION_ENGINE: narr.engine')); assert.ok(st.includes('MERGEN_VOICE_STYLE: narr.voice'), 'render secili sesi alir'); assert.ok(st.includes("if (x === 'KOKORO') throw new Error('NARRATION_VOICE_INVALID"));
  const t = require('../services/core/tools').byName.narration_voice; assert.ok(t); assert.equal(t.risk, 'internal'); assert.deepEqual(t.parameters.properties.voice.enum, ['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5']);
  const calls = []; const fake = { services: { studio: { narrationStatus: () => { calls.push('get'); return { voice: 'M5' }; }, setNarrationVoice: v => { calls.push('set:' + v); return { voice: v }; } } } };
  t.run({}, fake); t.run({ voice: 'F2' }, fake); assert.deepEqual(calls, ['get', 'set:F2']);
});

test('bos yanit: ayni modele en cok uc kez daha sorulur, ilk yeniden denemede kisa hatirlatma eklenir; kullanim toplanir; hepsi bossa bos doner', async () => {
  policy.useStore(mem()); const keep = process.env.GOOGLE_API_KEY, f0 = global.fetch; process.env.GOOGLE_API_KEY = 'test-value-not-a-real-key';
  const empty = { candidates: [{ content: { role: 'model' }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 0 } }; const full = { candidates: [{ content: { parts: [{ functionCall: { name: 'todo_add', args: { text: 'sut' } } }] } }], usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 8 } };
  try { const bodies = []; let n = 0; global.fetch = async (url, init) => { bodies.push(JSON.parse(init.body)); n++; return { ok: true, status: 200, text: async () => JSON.stringify(n < 3 ? empty : full) }; };
    const llm = new LLM({ emit() {} }); const r = await llm.provider.chat({ messages: [{ role: 'user', content: 'Listeme sut ekle' }], tools: [{ name: 'todo_add', description: 'x', parameters: { type: 'object', properties: {} } }] });
    assert.equal(n, 3); assert.equal(r.toolCalls[0].name, 'todo_add'); assert.equal(r.emptyRetries, 2); assert.deepEqual(r.usage, { in: 320, out: 8 }, 'bos denemeler de sayilir'); assert.equal(r.provider, 'gemini', 'ayni saglayici');
    assert.equal(bodies[0].contents.length, 1); assert.equal(bodies[1].contents.length, 2); assert.match(bodies[1].contents[1].parts[0].text, /onceki yanitin bos geldi/); assert.equal(bodies[2].contents.length, 2, 'hatirlatma bir kez eklenir');
    n = 0; global.fetch = async () => { n++; return { ok: true, status: 200, text: async () => JSON.stringify(empty) }; }; const e = await llm.provider.chat({ messages: [{ role: 'user', content: 'x' }] }); assert.equal(n, 4, 'ilk + uc yeniden deneme'); assert.equal(e.text, ''); assert.equal(e.emptyRetries, 3);
    n = 0; global.fetch = async () => { n++; return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Tamam.' }] } }] }) }; }; const ok = await llm.provider.chat({ messages: [{ role: 'user', content: 'x' }] }); assert.equal(n, 1); assert.equal(ok.emptyRetries, undefined, 'dolu yanitta yeniden deneme yok');
  } finally { if (keep === undefined) delete process.env.GOOGLE_API_KEY; else process.env.GOOGLE_API_KEY = keep; global.fetch = f0; }
});
