// F5: Sosyal medya taslak/analiz. Platform API'si ve paylasim YOK; LLM sahte.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');

require('../services/content-engine'); require('../services/perf'); require('../services/studio');
const SocialDrafts = require('../services/social-drafts');
const { db } = require('../services/core/db');

const llmReturning = obj => ({ chat: async () => ({ text: JSON.stringify(obj), toolCalls: [] }) });

test('durumlar: entegrasyonu olmayan platformlar unconfigured + gereken adim; hicbiri active degil', () => {
  const s = new SocialDrafts({ eventBus: bus(), llm: {}, services: { youtube: { connected: () => false } } });
  for (const p of s.platforms()) { assert.notEqual(p.state, 'active'); assert.equal(p.state, 'unconfigured', p.id); assert.ok(p.nextStep); }
  const s2 = new SocialDrafts({ eventBus: bus(), llm: {}, services: { youtube: { connected: () => true } } });
  // Kayitli OAuth belirteci hesap dogrulamasi degildir: dogrulanmadan en fazla 'available'
  assert.equal(s2.status('youtube').state, 'available');
  assert.match(s2.status('youtube').detail, /dogrulanmadi/);
});

test('X taslagi 280 karakterle ve hashtag sinirlariyla dogrulanir; asla paylasilmaz', async () => {
  const s = new SocialDrafts({ eventBus: bus(), llm: llmReturning({ caption: 'a'.repeat(400), hashtags: ['ai', '#ml', 'x y', 'dort', 'bes'] }), services: {} });
  const d = await s.generate({ platform: 'x', topic: 'Yerel AI' });
  assert.equal(d.caption.length, 280); assert.equal(d.hashtags.length, 3); assert.ok(d.hashtags.every(h => h.startsWith('#') && !/\s/.test(h)));
  assert.equal(d.status, 'draft'); assert.match(d.note, /PAYLASMAZ/); assert.ok(d.warnings.length);
});

test('takvim yalnizca plan; arsiv; gecersiz tarih reddedilir', async () => {
  const s = new SocialDrafts({ eventBus: bus(), llm: llmReturning({ caption: 'Merhaba', hashtags: [] }), services: {} });
  const d = await s.generate({ platform: 'instagram', topic: 'Test' });
  const when = new Date(Date.now() + 864e5).toISOString().slice(0, 16);
  const p = s.schedule(d.id, when); assert.equal(p.status, 'planned'); assert.match(p.note, /otomatik paylasim YAPILMAZ/);
  assert.ok(s.calendar().some(c => c.id === d.id));
  assert.throws(() => s.schedule(d.id, 'yarin aksam'), /Gecersiz tarih/);
  assert.equal(s.archive(d.id).status, 'archived');
});

test('bozuk LLM yaniti taslak olusturmaz; konu zorunlu; icerikten taslak', async () => {
  const s = new SocialDrafts({ eventBus: bus(), llm: { chat: async () => ({ text: 'uzgunum', toolCalls: [] }) }, services: {} });
  await assert.rejects(s.generate({ platform: 'tiktok', topic: 'x' }), /uretilemedi/);
  await assert.rejects(s.generate({ platform: 'tiktok' }), /Konu veya icerik gerekli/);
  await assert.rejects(s.generate({ platform: 'facebook', topic: 'x' }), /Platform/);
  const cid = Number(db.prepare("INSERT INTO content(title, description, status) VALUES ('Uzun video', 'Aciklama', 'ready')").run().lastInsertRowid);
  let seen = ''; const s2 = new SocialDrafts({ eventBus: bus(), llm: { chat: async ({ messages }) => { seen = messages[0].content; return { text: '{"caption":"ok"}', toolCalls: [] }; } }, services: {} });
  await s2.generate({ platform: 'youtube', contentId: cid }); assert.match(seen, /Uzun video/);
});

test('analiz veri yoksa uydurmaz; araclar taslak/okuma siniflarinda', () => {
  const s = new SocialDrafts({ eventBus: bus(), llm: {}, services: {} });
  const a = s.analytics(); assert.equal(a.youtube.data, 'veri bagli degil'); assert.equal(a.tiktok.data, 'veri bagli degil');
  const { byName } = require('../services/core/tools');
  assert.equal(byName.social_draft_create.risk, 'internal'); assert.equal(byName.social_calendar.risk, 'read');
  for (const n of ['youtube_publish', 'youtube_reply', 'instagram_reply', 'instagram_dm', 'product_publish']) assert.equal(byName[n].risk, 'external', n);
});
