// Sesli ilk kurulum (voice-setup/1, V7): eksik adima gore rehber, Telegram secimi, profil sorulari, gec/bitir, ajan baglantisi.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const VS = require('../services/operator/voice-setup');

function deps(probe) {
  const saved = {}, guides = [];
  const FIELDS = [{ id: 'name', ask: 'Size nasil hitap edeyim?' }, { id: 'hoursStart', ask: 'Saat kacta baslarsiniz?', time: true }, { id: 'style', ask: 'Kisa mi ayrintili mi?', pick: ['kisa', 'ayrintili'] }];
  const profile = { FIELDS, missing: () => FIELDS.filter(f => saved[f.id] === undefined).map(f => f.id),
    set: (f, v) => { if (f === 'hoursStart' && !/^\d\d:\d\d$/.test(v)) throw Object.assign(new Error('x'), { code: 'PROFILE_TIME_INVALID' }); saved[f] = v; } };
  return { d: { probe, guide: id => { guides.push(id); return { text: 'Adım 1.' }; }, profile }, saved, guides };
}
const say = (t, d) => { const m = VS.match(t); return m ? VS.run(m, d) : null; };

test('voice-setup: dil modeli yoksa rehber, sonra Telegram secimi, sonra profil; gec ve bitir', () => {
  VS.reset(); let p = { llmReady: false, telegram: {} }; const { d, saved, guides } = deps(() => p);
  assert.equal(VS.match('evet'), null, 'kurulum yokken "evet" modele kalir'); assert.equal(VS.match('Ahmet'), null);
  assert.match(say('Hey Mergen, sesli kurulum', d).reply, /dil modeli/); assert.deepEqual(guides, ['llm-openrouter']);
  assert.equal(VS.match('Ahmet'), null, 'rehber adiminda serbest metin yanit sayilmaz');
  p = { llmReady: true, telegram: { paired: false } };
  assert.match(say('kuruluma devam', d).reply, /Telegram/);
  assert.match(say('evet', d).reply, /Telegram rehberi/); assert.deepEqual(guides, ['llm-openrouter', 'telegram-bot']);
  assert.match(say('kuruluma devam', d).reply, /hitap/);
  assert.match(say('Ahmet', d).reply, /Tamam\. Saat/); assert.equal(saved.name, 'Ahmet');
  assert.match(say('dokuz', d).reply, /Kisa mi/); assert.equal(saved.hoursStart, '09:00', 'sozlu saat');
  assert.match(say('geç', d).reply, /Kurulum tamam/); assert.equal(VS.state(), null);
  VS.reset(); say('sesli kurulum', d); assert.match(say('kurulumu bitir', d).reply, /durdurdum/); assert.equal(VS.state(), null);
});

test('voice-setup: gecersiz yanit yeniden sorulur; soru cumlesi ve uzun metin yanit sayilmaz; bagli adim atlanir', () => {
  VS.reset(); const { d, saved } = deps(() => ({ llmReady: true, telegram: { paired: true } }));
  assert.match(say('start setup', d).reply, /get to know you/); say('Ayşe', d);
  assert.match(say('sabah', d).reply, /time like/); assert.equal(saved.hoursStart, undefined);
  assert.equal(VS.match('bugün hava nasıl?'), null, 'soru modele gider'); assert.equal(VS.match('x'.repeat(300)), null);
  assert.equal(VS.spokenTime('saat on yedi'), '17:00');
});

test('voice-setup: ajan baglantisi rehber kontrolunden sonra, gezinmeden once', () => {
  const ag = fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  const a = ag.indexOf('G.parseControl(text)'), b = ag.indexOf("require('../operator/voice-setup')"), c = ag.indexOf("require('../operator/voice-nav')");
  assert.ok(a > 0 && a < b && b < c); assert.match(ag, /'\[kurulum yaniti\]'/, 'profil yaniti sohbet gecmisine acik yazilmaz');
});

test('voice-setup: Ingilizce kurulumda profil sorulari ve secenekler Ingilizce; Ingilizce yanit Turkce degere eslenir', () => {
  const P = require('../services/operator/profile');
  for (const f of P.FIELDS) { const q = P.askOf(f.id, 'en'); assert.ok(q.question && q.question !== f.ask, f.id + ' Ingilizce soru');
    if (f.pick) assert.equal(q.choices.length, f.pick.length, f.id + ' secenek sayisi'); }
  assert.equal(P.askOf('style', 'tr').question, P.FIELDS.find(f => f.id === 'style').ask);
  assert.equal(P.normalize('address', 'formal'), 'siz'); assert.equal(P.normalize('address', 'casual please'), 'sen');
  assert.equal(P.normalize('style', 'detailed'), 'ayrintili'); assert.equal(P.normalize('style', 'concise'), 'kisa'); assert.equal(P.normalize('style', 'kisa'), 'kisa');
  VS.reset(); const saved = {}; const FIELDS = P.FIELDS.filter(f => ['name', 'style', 'hoursStart'].includes(f.id));
  const profile = { FIELDS, askOf: P.askOf, missing: () => FIELDS.filter(f => saved[f.id] === undefined).map(f => f.id), set: (f, v) => { saved[f] = P.normalize(f, v); } };
  const d = { probe: () => ({ llmReady: true, telegram: { paired: true } }), guide: () => ({}), profile };
  assert.match(say('start setup', d).reply, /What should I call you/);
  assert.match(say('Sam', d).reply, /Got it\. What time do you usually start/);
  assert.match(say('nine am', d).reply, /short and to the point.*\(short \/ detailed\)/); assert.equal(saved.hoursStart, '09:00');
  assert.match(say('detailed', d).reply, /Setup is complete/); assert.equal(saved.style, 'ayrintili');
  assert.equal(VS.spokenTime('at seven pm'), '19:00'); assert.equal(VS.spokenTime('seventeen'), '17:00'); assert.equal(VS.spokenTime('sabah'), 'sabah');
});
