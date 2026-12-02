// Telegram koprusu: iki adimli onay ve sesli komut. Sahte Bot API ve sahte konusma tanima; gercek ag cagrisi ve gercek bot yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const TelegramBridge = require('../services/telegram-bridge');
const bus = () => ({ h: {}, on(e, f) { this.h[e] = f; }, emit() {} });
function make({ stt = null } = {}) {
  const calls = [], decided = [], handled = []; const agent = { decide: async (id, ok) => { decided.push([id, ok]); return { status: ok ? 'done' : 'rejected' }; }, handle: async t => { handled.push(t); return { reply: 'tamam: ' + t }; } };
  const t = new TelegramBridge({ eventBus: bus(), agent, stt }); t.running = true; t.allowed = '42'; t.api = async (method, body) => { calls.push([method, body]); return method === 'getFile' ? { ok: true, result: { file_path: 'voice/file_1.oga' } } : { ok: true }; };
  return { t, calls, decided, handled, cb: (data, chat = 42) => t.handle({ callback_query: { id: 'q1', data, message: { chat: { id: chat }, message_id: 7 } } }) };
}

test('onay: geri alinamaz is iki dokunus ister; ilk dokunus hicbir sey calistirmaz', async () => {
  const x = make(); const m = x.t.approvalMessage({ id: 5, tool: 'youtube_publish', twoStep: true, reason: 'yayin', args: { title: 'x' } }); assert.match(m.text, /iki adım/); assert.equal(m.markup.inline_keyboard[0][0].callback_data, 'ok:5');
  await x.cb('ok:5'); assert.deepEqual(x.decided, [], 'ilk dokunus onaylamaz'); const edit = x.calls.find(c => c[0] === 'editMessageReplyMarkup'); assert.equal(edit[1].reply_markup.inline_keyboard[0][0].callback_data, 'ok2:5');
  await x.cb('ok2:5'); assert.deepEqual(x.decided, [[5, true]]);
  const y = make(); await y.cb('no:5'); assert.deepEqual(y.decided, [[5, false]], 'ret tek dokunus');
});

test('onay: tek adimli is tek dokunusla onaylanir; bilinmeyen onay iki adimli sayilir; yabanci sohbet ve bozuk veri yok sayilir', async () => {
  const x = make(); x.t.approvalMessage({ id: 9, tool: 'image_generate', twoStep: false, args: {} }); await x.cb('ok:9'); assert.deepEqual(x.decided, [[9, true]]);
  const y = make(); await y.cb('ok:77'); assert.deepEqual(y.decided, [], 'kayitta olmayan onay icin ikinci adim istenir (fail-closed)');
  const z = make(); z.t.approvalMessage({ id: 3, tool: 'image_generate', twoStep: false, args: {} }); await z.cb('ok:3', 999); await z.cb('ok2:abc'); await z.cb('sil:3'); await z.cb('ok:3;drop'); assert.deepEqual(z.decided, []);
  const s = make(); const m = s.t.approvalMessage({ id: 1, tool: 'file_write', args: { token: 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8' } }); assert.ok(!m.text.includes('a1B2c3D4e5F6'), 'gizli deger Telegram mesajina yazilmaz');
});

test('sesli komut: yerelde yaziya cevrilir, taninan metin gosterilir ve komut olarak islenir; uzun ve bos ses reddedilir', async () => {
  const sent = []; const fetches = []; const real = global.fetch; global.fetch = async url => { fetches.push(String(url).replace(/bot[^/]*\//, 'bot***/')); return { ok: true, arrayBuffer: async () => new Uint8Array(2000).buffer }; };
  try { const stt = async (buf, mime) => { assert.equal(mime, 'audio/ogg'); assert.equal(buf.length, 2000); return ' yarin dokuzda toplanti hatirlat '; };
    const x = make({ stt }); x.t.send = t => sent.push(String(t)); await x.t.handle({ message: { chat: { id: 42 }, voice: { file_id: 'f1', duration: 4, file_size: 2000 } } });
    assert.deepEqual(x.handled, ['yarin dokuzda toplanti hatirlat']); assert.match(sent[0], /^🎙 yarin dokuzda/); assert.equal(sent[1], 'tamam: yarin dokuzda toplanti hatirlat'); assert.equal(fetches.length, 1);
    const long = make({ stt }); long.t.send = t => sent.push(String(t)); await long.t.handle({ message: { chat: { id: 42 }, voice: { file_id: 'f1', duration: 500 } } }); assert.deepEqual(long.handled, []); assert.match(sent[sent.length - 1], /çok uzun/);
    const empty = make({ stt: async () => '' }); empty.t.send = t => sent.push(String(t)); await empty.t.handle({ message: { chat: { id: 42 }, voice: { file_id: 'f1', duration: 3 } } }); assert.deepEqual(empty.handled, []);
    const stranger = make({ stt }); await stranger.t.handle({ message: { chat: { id: 7 }, voice: { file_id: 'f1', duration: 3 } } }); assert.deepEqual(stranger.handled, [], 'eslesmemis sohbetin sesi islenmez'); assert.equal(fetches.length, 2);
    const none = make(); none.t.send = t => sent.push(String(t)); await none.t.handle({ message: { chat: { id: 42 }, voice: { file_id: 'f1', duration: 3 } } }); assert.match(sent[sent.length - 1], /hazır değil/);
  } finally { global.fetch = real; }
});
