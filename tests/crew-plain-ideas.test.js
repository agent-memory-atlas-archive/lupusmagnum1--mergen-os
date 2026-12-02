// Mergen OS - Basit "video fikri" istegi agir nis/format analizine gitmez (kullanici karari 2026-11-11; canli: 88 sn).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Crew = require('../services/crew');

test('basit fikir istegi plain sayilir; analiz/nis/format istegi sayilmaz', () => {
  for (const t of ['üç youtube video fikri ver', 'bu hafta icin uc video fikri cikar\n(Reply to the user in Turkish.)', 'give me 3 video ideas']) assert.equal(Crew.plainIdeaTask(t), true, t);
  for (const t of ['kripto nisinde format analizi yap ve fikir uret', 'longform video analizi', 'en iyi nisi sec', 'uzun video yap']) assert.equal(Crew.plainIdeaTask(t), false, t);
});

test('Nova basit fikir isteginde longform_analyze aracini gormez, analiz isteginde gorur', async () => {
  const has = async task => { const seen = []; const llm = { chat: async req => { seen.push(JSON.stringify(req.tools || []).includes('longform_analyze')); return { text: 'Tamam.', toolCalls: [] }; } };
    await new Crew({ eventBus: { emit() {} }, llm, services: {} }).delegate('studio', task, 'hud'); assert.ok(seen.length); return seen.some(Boolean); };
  assert.equal(await has('uc youtube video fikri ver'), false);
  assert.equal(await has('ai-income nisi icin format analizi yap'), true);
});

test('2026-11-10 canli tur 2: Nova gorsel isteginde image_generate kullanir (talimatta ve katalogda)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'crew.js'), 'utf8');
  const line = src.split('\n').find(l => /^\s*studio: \{ name: 'Nova/.test(l));
  assert.match(line, /still image request .*image_generate via tool_call/);
  assert.match(src, /studio: \['image_generate'/);
});
