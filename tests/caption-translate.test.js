// Cok dilli altyazi (vizyon #1): SRT ayristirma, parcali ceviri, yapi dogrulamasi, dosya yazimi, yukleme dili. Ag yok: sahte dil modeli, sahte YouTube.
const { tmp } = require('./helpers/env');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const CT = require('../services/video/caption-translate');

let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; throw new Error('ag yasak'); };
test.after(() => { global.fetch = prevFetch; });

const SRT = ['1', '00:00:00,000 --> 00:00:02,500', 'Hello world.', '', '2', '00:00:02,500 --> 00:00:05,000', 'The Moon is 384,400 km away.', 'Second line.', '',
  '3', '00:00:05,000 --> 00:00:07,000', 'Goodbye.', ''].join('\r\n');
// Sahte model: istekteki JSON'u alir, her degerin basina dil etiketi koyar
const fakeLlm = (mut = x => x) => { const calls = []; return { calls, chat: async req => { calls.push(req); const m = req.messages[0].content; const o = JSON.parse(m.slice(m.indexOf('{')));
  const out = {}; for (const [k, v] of Object.entries(o)) out[k] = '[T] ' + v; return { text: JSON.stringify(mut(out, calls.length)) }; } }; };

test('parseSrt: CRLF/BOM normalize; numara ve zaman birebir; bozuk SRT hata verir', () => {
  const c = CT.parseSrt('﻿' + SRT); assert.equal(c.length, 3); assert.equal(c[1].time, '00:00:02,500 --> 00:00:05,000'); assert.deepEqual(c[1].lines, ['The Moon is 384,400 km away.', 'Second line.']);
  assert.equal(CT.buildSrt(c).split('\n\n').length, 3);
  assert.throws(() => CT.parseSrt(''), /SRT_EMPTY/); assert.throws(() => CT.parseSrt('x\n00:00:00,000 --> 00:00:01,000\nA'), /SRT_BAD_INDEX/);
  assert.throws(() => CT.parseSrt('1\n00:00 --> 00:01\nA'), /SRT_BAD_TIME/); assert.throws(() => CT.parseSrt('1\n00:00:00,000 --> 00:00:01,000\n'), /SRT_EMPTY_TEXT/);
});

test('translateSrt: yalniz metin cevrilir, iskelet ayni; desteklenmeyen dil ve bozuk model yaniti o dili basarisiz sayar', async () => {
  const llm = fakeLlm(); const r = await CT.translateSrt(SRT, ['es', 'tr', 'xx'], { llm });
  assert.deepEqual(Object.keys(r.ok), ['es', 'tr']); assert.deepEqual(r.failed, [{ lang: 'xx', reason: 'CAPTION_LANG_UNSUPPORTED' }]);
  const es = CT.parseSrt(r.ok.es); assert.ok(CT.sameStructure(CT.parseSrt(SRT), es)); assert.equal(es[0].lines[0], '[T] Hello world.'); assert.deepEqual(es[1].lines, ['[T] The Moon is 384,400 km away.', 'Second line.']);
  assert.match(llm.calls[0].system, /Spanish/); assert.doesNotMatch(llm.calls[0].messages[0].content, /-->/, 'zaman damgasi modele gitmez');
  // Anahtar eksik -> bir kez yeniden dener, yine bozuksa dil basarisiz
  const bad = fakeLlm(o => { delete o['2']; return o; }); const b = await CT.translateSrt(SRT, ['de'], { llm: bad });
  assert.deepEqual(b.ok, {}); assert.equal(b.failed[0].reason, 'CAPTION_KEYS_MISMATCH'); assert.equal(bad.calls.length, 2);
  // Zaman damgasi sokulursa reddedilir
  const ts = await CT.translateSrt(SRT, ['fr'], { llm: fakeLlm(o => ({ ...o, 1: '00:00:00,000 --> 00:00:09,000' })) }); assert.equal(ts.failed[0].reason, 'CAPTION_TEXT_HAS_TIMESTAMP');
  // Ilk deneme bozuk, ikinci saglam -> kabul
  const heal = fakeLlm((o, n) => (n === 1 ? { 1: '' } : o)); const h = await CT.translateSrt(SRT, ['ja'], { llm: heal }); assert.ok(h.ok.ja); assert.equal(heal.calls.length, 2);
  await assert.rejects(() => CT.translateCues(CT.parseSrt(SRT), 'es', {}), /CAPTION_LLM_MISSING/);
});

test('parcali ceviri: uzun SRT birden cok cagriya bolunur; hepsi birlesince iskelet ayni', async () => {
  const big = Array.from({ length: 95 }, (_, i) => `${i + 1}\n00:00:${String(i % 60).padStart(2, '0')},000 --> 00:00:${String(i % 60).padStart(2, '0')},900\nLine ${i + 1}`).join('\n\n');
  const llm = fakeLlm(); const r = await CT.translateSrt(big, ['pt'], { llm }); assert.equal(llm.calls.length, 3); assert.equal(CT.parseSrt(r.ok.pt).length, 95);
});

test('translateFile + tracks + uploadTracks: dosya yazilir, yapisi bozuk ceviri listelenmez, dil parametresiyle yuklenir', async () => {
  const dir = path.join(tmp, 'videos', '7'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'captions.srt'), SRT);
  const r = await CT.translateFile(path.join(dir, 'captions.srt'), ['es', 'ar'], { llm: fakeLlm() });
  assert.deepEqual(r.written.map(x => x.lang), ['es', 'ar']); assert.ok(fs.existsSync(path.join(dir, 'captions.es.srt')));
  fs.writeFileSync(path.join(dir, 'captions.de.srt'), '1\n00:00:00,000 --> 00:00:02,500\nHallo');   // eksik blok: yuklenmez
  assert.deepEqual(CT.tracks(dir).map(t => t.lang), ['en', 'es', 'ar']);
  const ups = []; const yt = { uploadCaptions: async (vid, file, slot, lang, name) => { if (lang === 'ar') throw new Error('quota'); ups.push({ vid, file: path.basename(file), slot, lang, name }); } };
  const u = await CT.uploadTracks(yt, 'abcDEF12345', dir, 'mergen'); assert.deepEqual(u.done, ['en', 'es']); assert.equal(u.failed[0].lang, 'ar');
  assert.deepEqual(ups[1], { vid: 'abcDEF12345', file: 'captions.es.srt', slot: 'mergen', lang: 'es', name: 'Español' });
  const only = await CT.uploadTracks({ uploadCaptions: async () => {} }, 'v', dir, null, { langs: ['es'] }); assert.deepEqual(only.done, ['es']);
  await assert.rejects(() => CT.translateFile(path.join(dir, 'yok.srt'), ['es'], { llm: fakeLlm() }), /CAPTION_SOURCE_MISSING/);
});

test('youtube.uploadCaptions: dil parametresi geriye uyumlu (varsayilan en/English); ceviri parcasi yerel adla gider', async () => {
  const YouTube = require('../services/youtube'); const f = path.join(tmp, 'c.srt'); fs.writeFileSync(f, SRT);
  const sent = []; global.fetch = async (url, o) => { sent.push(String(o.body)); return { ok: true, text: async () => '' }; };
  try {
    const y = Object.create(YouTube.prototype); y.token = async () => 't';
    await y.uploadCaptions('vid', f, null); await y.uploadCaptions('vid', f, null, 'tr'); await y.uploadCaptions('vid', f, null, 'bad lang!');
  } finally { global.fetch = async () => { netCalls++; throw new Error('ag yasak'); }; }
  assert.match(sent[0], /"language":"en","name":"English"/); assert.match(sent[1], /"language":"tr","name":"Türkçe"/); assert.match(sent[2], /"language":"en"/);
});

test('araclar: ceviri yerel (internal), yukleme dis risk ve onay ister; uzmanlara ve yetenek dokumune atanmis', async () => {
  const { byName } = require('../services/core/tools');
  assert.equal(byName.subtitle_translate.risk, 'internal'); assert.equal(byName.youtube_captions_upload.risk, 'external');
  assert.ok(require('../services/core/risk').APPROVAL_RISKS.has('external'));
  const Crew = require('../services/crew'); assert.ok(Crew.SPECIALISTS.studio.tools.includes('subtitle_translate')); assert.ok(Crew.SPECIALISTS.social.tools.includes('youtube_captions_upload'));
  const content = { 1: { id: 1, channel: 'mergen', platform_ids: '{}', video_url: path.join(tmp, 'x.mp4') } };
  const c = { services: { content: { get: id => content[id] }, youtube: { connected: () => true, uploadCaptions: async () => {} } } };
  await assert.rejects(() => byName.youtube_captions_upload.run({ id: 1 }, c), /YT_NOT_PUBLISHED/);
  content[1].platform_ids = JSON.stringify({ youtube: 'abcDEF12345' }); c.services.youtube.connected = () => false;
  await assert.rejects(() => byName.youtube_captions_upload.run({ id: 1 }, c), /YOUTUBE_NOT_CONNECTED/);
  await assert.rejects(() => byName.subtitle_translate.run({ id: 1 }, c), /CAPTION_SOURCE_MISSING/);
  assert.equal(netCalls, 0);
});
