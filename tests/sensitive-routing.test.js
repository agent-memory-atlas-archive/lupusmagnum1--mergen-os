// Hassas icerik yonlendirmesi: kullanici yerel bir "hassas icerik" modeli tanimladiysa gizli deger iceren mesaj buluta gitmez,
// yerel modele yonlendirilir ve gercek metin gecmise/hafizaya yazilmaz. Kural yoksa eski davranis (engelle). Sahte model; ag yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db } = require('../services/core/db');
require('../services/core/llm');
const policy = require('../services/core/model-policy');
const Agent = require('../services/core/agent');
const mem = () => { let v = null; return { get: () => (v ? JSON.parse(JSON.stringify(v)) : null), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: () => {} }; };
const SECRET_MSG = 'token=abcdef123456 ile giris yapan betigi acikla';
const fakeLlm = () => { const calls = []; return { calls, last: 'local:test', isCloud: () => true, chat: async req => { calls.push(JSON.parse(JSON.stringify({ sensitive: req.sensitive, messages: req.messages, system: req.system }))); return { text: 'Yerel yanit: betik bir oturum aciyor.', toolCalls: [] }; } }; };
const rows = ch => db.prepare('SELECT role, content FROM messages WHERE channel=? ORDER BY id').all(ch);

test('yerel hassas kural varken: istek yerel role gider, bulut onayi istenmez; gercek metin gecmise, komut kaydina ve hafizaya yazilmaz', async () => {
  policy.useStore(mem()); policy.setSelection({ default: 'gemini', sensitive: 'local' });
  try { const llm = fakeLlm(); const seen = []; const mind = { observe: t => seen.push(t), assemble: a => { seen.push(['assemble', a.query, a.cloud]); return { text: null }; } };
    const a = new Agent({ llm, eventBus: bus(), services: { mind } }); const ch = 'sens-a';
    const r = await a.handle(SECRET_MSG, { channel: ch });
    assert.deepEqual([r.blocked, r.routed, r.storedInHistory, r.reply], [undefined, 'local_sensitive', false, 'Yerel yanit: betik bir oturum aciyor.']);
    assert.equal(llm.calls.length, 1); assert.equal(llm.calls[0].sensitive, true, 'istek hassas rolle isaretlenir'); const last = llm.calls[0].messages[llm.calls[0].messages.length - 1]; assert.deepEqual([last.role, last.content], ['user', SECRET_MSG], 'yerel model gercek metni gorur');
    const stored = rows(ch); assert.equal(stored.length, 2); assert.ok(stored.every(m => !m.content.includes('abcdef123456')), 'gecmiste gizli deger yok'); assert.match(stored[0].content, /^\[Hassas mesaj: yerel modelde islendi/); assert.match(stored[1].content, /^\[Hassas mesajin yaniti/);
    assert.ok(!db.prepare('SELECT text FROM commands WHERE channel=?').all(ch).some(c => c.text.includes('abcdef123456')));
    assert.deepEqual(seen, [['assemble', '', false]], 'hafizaya gozlem yazilmaz; baglam bulut-disi derlenir');
    // Sonraki siradan mesaj: gecmis yer tutucularla gider, gizli deger tasimaz; hassas rol kullanilmaz
    await a.handle('bugun hava nasil', { channel: ch }); const next = llm.calls[1]; assert.equal(next.sensitive, undefined); assert.ok(!JSON.stringify(next.messages).includes('abcdef123456'), 'sonraki (bulut) istek gizli degeri gormez'); assert.ok(JSON.stringify(next.messages).includes('Hassas mesaj: yerel modelde islendi'));
    // Kullanicinin "hassas" isaretledigi, gizli deger bicimi tasimayan mesaj da ayni yoldan gider
    const r3 = await a.handle('saglik raporumu ozetle', { channel: 'sens-b', sensitivity: 'sensitive' }); assert.equal(r3.routed, 'local_sensitive'); assert.ok(rows('sens-b').every(m => !m.content.includes('saglik raporumu')));
    // Acik bulut onayi varsa eski davranis: secili modele gider, gecmise yazilir
    const r4 = await a.handle(SECRET_MSG, { channel: 'sens-c', cloudConsent: true }); assert.equal(r4.routed, undefined); assert.equal(llm.calls[llm.calls.length - 1].sensitive, undefined); assert.ok(rows('sens-c')[0].content.includes('abcdef123456'));
  } finally { policy.useStore(null); }
});

test('kural yokken veya yerel model hazir degilken eski davranis: mesaj gonderilmez ve engellenir', async () => {
  policy.useStore(mem());
  try { const llm = fakeLlm(); const a = new Agent({ llm, eventBus: bus(), services: {} });
    const r = await a.handle(SECRET_MSG, { channel: 'sens-d' }); assert.equal(r.blocked, 'sensitive'); assert.equal(llm.calls.length, 0); assert.equal(rows('sens-d').length, 0);
    policy.setSelection({ default: 'gemini' }); assert.equal((await a.handle(SECRET_MSG, { channel: 'sens-d' })).blocked, 'sensitive', 'hassas kural tanimli degil');
    // Hassas kural bulut olamaz (politika reddeder); boylece yonlendirme hicbir zaman buluta gitmez
    assert.throws(() => policy.setSelection({ default: 'gemini', sensitive: 'anthropic' }));
    // Secili model zaten yerelse engel de yonlendirme de gerekmez
    const local = fakeLlm(); local.isCloud = () => false; const b = new Agent({ llm: local, eventBus: bus(), services: {} }); const r2 = await b.handle(SECRET_MSG, { channel: 'sens-e' }); assert.deepEqual([r2.blocked, r2.routed], [undefined, undefined]); assert.equal(local.calls[0].sensitive, undefined);
  } finally { policy.useStore(null); }
});

test('kaynak: bulut kapisi korunur; yonlendirme yalniz yerel ve hazir saglayiciya', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(s, /if \(rule && P\.isLocal\(rule\.provider\) && P\.configured\(rule\.provider\)\) \{ localSensitive = true;/); assert.match(s, /if \(!localSensitive && cloudConsent !== true && \(!this\.llm\.isCloud \|\| this\.llm\.isCloud\(\)\)/);
  assert.match(s, /sensitive: localSensitive \? true : undefined/); assert.match(s, /run\(channel, 'assistant', localSensitive \? HIDDEN_REPLY : final\)/);
});
