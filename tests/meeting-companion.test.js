// Mergen OS - Sessiz Toplantı Eşlikçisi Testleri (meeting-companion.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const MC = require('../services/operator/meeting-companion');

test('Toplantı Eşlikçisi: oturum başlatma, konuşma besleme ve durum takibi', () => {
  // 1. Başlat
  const startRes = MC.startSession({ title: 'Haftalık Sprint Planlama', language: 'tr', mic: 'Ana Mikrofon' });
  assert.equal(startRes.ok, true);
  assert.ok(startRes.session);
  assert.equal(startRes.session.title, 'Haftalık Sprint Planlama');
  assert.equal(MC.status().isRecording, true);

  // 2. Normal konuşma besleme
  const feed1 = MC.feedTranscript('Herkese merhaba, bugünkü gündemimize başlayalım.', 'Yasin');
  assert.equal(feed1.ok, true);
  assert.ok(feed1.transcript);
  assert.equal(feed1.transcript.speaker, 'Yasin');
  assert.equal(feed1.newActions.length, 0);

  // 3. Aksiyon maddesi (To-Do) içeren konuşma
  const feed2 = MC.feedTranscript('Cuma gününe kadar yeni API dokümantasyonunu hazırlayalım ve ekiple paylaşalım.', 'Ahmet');
  assert.equal(feed2.ok, true);
  assert.ok(feed2.newActions.length >= 1);
  assert.match(feed2.newActions[0].text, /API dokümantasyonunu/i);
  assert.equal(feed2.newActions[0].applied, false);

  // 4. Soru / Fısıldama tetikleyen konuşma
  const feed3 = MC.feedTranscript('Projenin bütçesi ne kadar olacak ve deadline ne zaman?', 'Ayşe');
  assert.equal(feed3.ok, true);
  assert.ok(feed3.newWhispers.length >= 1);
  assert.match(feed3.newWhispers[0].hint, /bütçe|teslim/i);

  // 5. Oturumu sonlandırma
  const stopRes = MC.stopSession();
  assert.equal(stopRes.ok, true);
  assert.equal(stopRes.session.status, 'completed');
  assert.ok(stopRes.session.summary);
  assert.equal(MC.status().isRecording, false);
});

test('Toplantı Eşlikçisi: aksiyon maddesini to-do listesine uygulama', () => {
  const start = MC.startSession({ title: 'Tasarım İnceleme' });
  const feed = MC.feedTranscript('Landing page tasarımını yarına kadar revize edeceğim.', 'Tasarımcı');
  assert.ok(feed.newActions.length >= 1);
  const actId = feed.newActions[0].id;

  const applied = MC.applyAction(start.session.id, actId);
  assert.equal(applied.ok, true);
  assert.equal(applied.action.applied, true);

  MC.stopSession();
});

test('Toplantı Eşlikçisi: meeting_companion tool arayüzü', () => {
  const t = MC.TOOL;
  assert.equal(t.name, 'meeting_companion');
  assert.equal(t.risk, 'internal');

  // Status
  const st = t.run({ action: 'status' });
  assert.equal(typeof st.isRecording, 'boolean');

  // List
  const l = t.run({ action: 'list' });
  assert.equal(l.ok, true);
  assert.ok(Array.isArray(l.meetings));
});
