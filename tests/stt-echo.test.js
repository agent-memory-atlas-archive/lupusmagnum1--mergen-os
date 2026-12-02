// Bulut ses tanima: talimat dokume yankilanmaz, dil onyargisi yok (kullanici bildirdi 2026-10-17: "Hey Mergen, what's the weather like today?"
// sorusunun dokumune talimat metni eklenmis ve yanit olarak gorunmustu). Sahte fetch; ag yok.
require('./helpers/env');
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const LLM = require('../services/core/llm');

test('yanki temizligi: eski Turkce ve yeni Ingilizce talimat cumleleri cikar, soylenen metin kalir', () => {
  const c = LLM.cleanTranscript;
  assert.equal(c("What's the weather like today? Bu ses kaydını olduğu gibi yazıya dök. Dil büyük ihtimalle Türkçe. Sadece söylenen metni yaz; açıklama, tırnak veya zaman damgası ekleme. Konuşma yoksa boş yanıt ver."), "What's the weather like today?");
  assert.equal(c('"Bugün hava nasıl?" Transcribe the audio verbatim in the language actually spoken. Do not translate.'), 'Bugün hava nasıl?');
  assert.equal(c('Konuşma yoksa boş yanıt ver.'), ''); assert.equal(c('Yarın sabah toplantıyı hatırlat'), 'Yarın sabah toplantıyı hatırlat');
});

test('istek: talimat sistem talimatinda, kullanici parcasinda yalniz ses; Turkce onyargisi yok; sonuc temizlenir', async (t) => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services/core/llm.js'), 'utf8');
  assert.ok(!src.includes('Dil büyük ihtimalle Türkçe') || /const ECHO = \[[^\n]*dil büyük ihtimalle/.test(src), 'eski talimat yalniz temizlik listesinde');
  assert.match(LLM.TRANSCRIBE_SYSTEM, /language actually spoken\. Do not translate\./);
  assert.match(src, /systemInstruction: \{ parts: \[\{ text: TRANSCRIBE_SYSTEM \}\] \}, contents: \[\{ role: 'user', parts: \[\{ inlineData:[^\]]+\}\] \}\]/);
  assert.match(src, /return cleanTranscript\(/);
});

test('metin olarak yazilan arac cagrisi: etiket gosterilmez; bilinen ad gercek cagri olur, bilinmeyen atilir; yerel cagri varsa dokunulmaz', () => {
  const T = [{ name: 'screen_read' }, { name: 'weather' }], f = LLM.textToolCalls;
  const a = f({ text: 'Tamam, tamam — ben yeniden deniyorum. Pencereyi kontrol edeyim ve metni yazayım.<tool_call>operator_screen_read</tool_call>', toolCalls: [] }, T);
  assert.equal(a.text, 'Tamam, tamam — ben yeniden deniyorum. Pencereyi kontrol edeyim ve metni yazayım.'); assert.deepEqual(a.toolCalls, [], 'bilinmeyen ad cagrilmaz');
  const b = f({ text: 'Bakıyorum. <tool_call>{"name": "weather", "arguments": {"city": "Denizli"}}</tool_call>', toolCalls: [] }, T);
  assert.equal(b.text, 'Bakıyorum.'); assert.deepEqual(b.toolCalls, [{ id: 'txt_1', name: 'weather', args: { city: 'Denizli' } }]);
  const c = f({ text: 'x <tool_call>screen_read', toolCalls: [] }, T); assert.equal(c.text, 'x'); assert.equal(c.toolCalls[0].name, 'screen_read', 'kapanmamis etiket');
  const n = [{ id: '1', name: 'weather', args: {} }]; assert.equal(f({ text: '<tool_call>screen_read</tool_call>', toolCalls: n }, T).toolCalls, n);
  const plain = { text: 'merhaba', toolCalls: [] }; assert.equal(f(plain, T), plain);
});

test('sohbet gecmisi: yalniz kirli kayit temizlenir, temiz mesajin satir yapisi korunur', () => {
  const s = LLM.scrubHistory;
  assert.equal(s("What's the weather like today? Bu ses kaydını olduğu gibi yazıya dök. Dil büyük ihtimalle Türkçe."), "What's the weather like today?");
  assert.equal(s('Tamam.<tool_call>operator_screen_read</tool_call>'), 'Tamam.');
  assert.equal(s('Satır 1\n\nSatır 2'), 'Satır 1\n\nSatır 2'); assert.equal(s(null), '');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services/core/agent.js'), 'utf8'), /content: require\('\.\/llm'\)\.scrubHistory\(r\.content\)/);
});

test('kod blogu olarak yazilan arac cagrisi (2026-10-17 canli deneme): bilinen ad + arguments gercek cagri olur; ornek JSON ve bilinmeyen ad metinde kalir', () => {
  const T = [{ name: 'web_search' }], f = LLM.textToolCalls;
  const a = f({ text: '```json\n{\n  "name": "web_search",\n  "arguments": { "query": "AI assistant features", "max": 5 }\n}\n```', toolCalls: [] }, T);
  assert.equal(a.text, ''); assert.deepEqual(a.toolCalls, [{ id: 'txt_1', name: 'web_search', args: { query: 'AI assistant features', max: 5 } }]);
  const ex = { text: 'Ornek ayar:\n```json\n{"name": "Mergen", "theme": "dark"}\n```', toolCalls: [] }; assert.equal(f(ex, T), ex, 'arac olmayan JSON dokunulmaz');
  const unk = { text: '```json\n{"name":"rm_rf","arguments":{}}\n```', toolCalls: [] }; assert.equal(f(unk, T), unk, 'sunulmayan arac cagrilmaz');
  const nat = { text: '```json\n{"name":"web_search","arguments":{}}\n```', toolCalls: [{ id: '1', name: 'web_search', args: {} }] }; assert.equal(f(nat, T), nat, 'yerel cagri varsa dokunulmaz');
});
