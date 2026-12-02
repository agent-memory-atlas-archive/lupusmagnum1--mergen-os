'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');

const { wins, base, adjusted } = require('../services/core/contextual-mind/memory-trust');
const { inspect } = require('../services/core/contextual-mind/memory-redaction');
const { assemble } = require('../services/core/contextual-mind/context-assembler');

test('memory-trust: wins kuralı kullanıcı onayı, güven puanı ve güncellik hiyerarşisini uygular', () => {
  // 1. Kullanıcı onaylı (user_confirmed: true) her zaman onaylanmamışı yener
  const confirmed = { id: 1, user_confirmed: true, confidence: 0.3, created: '2026-11-01' };
  const unconfirmedHigh = { id: 2, user_confirmed: false, confidence: 0.95, created: '2026-11-15' };
  assert.equal(wins(confirmed, unconfirmedHigh), confirmed, 'Kullanıcı onaylı hafıza yüksek güvenli onaylanmamışı yenmeli');
  assert.equal(wins(unconfirmedHigh, confirmed), confirmed, 'Kullanıcı onaylı hafıza sıra fark etmeksizin yenmeli');

  // 2. İkisi de aynı onay durumundaysa ve güven farkı > 0.1 ise yüksek güvenli yener
  const highConf = { id: 3, user_confirmed: false, confidence: 0.85, created: '2026-11-01' };
  const lowConf = { id: 4, user_confirmed: false, confidence: 0.65, created: '2026-11-15' };
  assert.equal(wins(highConf, lowConf), highConf, 'Güven farkı > 0.1 iken yüksek güven yener');
  assert.equal(wins(lowConf, highConf), highConf, 'Ters sırada da yüksek güven yener');

  // 3. Güven farkı <= 0.1 ise daha güncel (yeni) olan yener
  const older = { id: 5, user_confirmed: true, confidence: 0.80, created: '2026-11-01T10:00:00Z' };
  const newer = { id: 6, user_confirmed: true, confidence: 0.82, created: '2026-11-10T10:00:00Z' };
  assert.equal(wins(older, newer), newer, 'Güven farkı <= 0.1 iken yeni tarihli yener');
  assert.equal(wins(newer, older), newer, 'Ters sırada da yeni tarihli yener');
});

test('memory-trust: base ve adjusted kaynak güven puanlarını hesaplar', () => {
  assert.equal(base('user'), 0.85, 'user kaynak türü 0.85 olmalı');
  assert.equal(base('unknown_source'), 0.4, 'Bilinmeyen kaynak 0.4 varsayılan dönmeli');

  const rows = [
    { source_kind: 'agent', confirmations: 10, corrections: 0 },
    { source_kind: 'external', confirmations: 0, corrections: 10 }
  ];
  const adjAgent = adjusted('agent', rows);
  const adjExt = adjusted('external', rows);
  assert.ok(adjAgent > base('agent'), 'Onaylanan ajanın güveni artmalı');
  assert.ok(adjExt < base('external'), 'Düzeltme alan harici kaynağın güveni düşmeli');
});

test('memory-redaction: inspect hassas değerleri (parola, cookie, iban, API key) tespit eder ve engeller', () => {
  // Parola ifadesi
  const pwTest = inspect('benim şifrem: SuperSecret123!');
  assert.equal(pwTest.blocked, true, 'Parola ifadesi engellenmeli');
  assert.ok(pwTest.findings.some(f => f.rule === 'password-phrase'));
  assert.ok(pwTest.redacted.includes('[REDACTED:password-phrase]'));

  // Cookie/session
  const cookieTest = inspect('Session verisi sid=abcdef1234567890xyz');
  assert.equal(cookieTest.blocked, true, 'Cookie engellenmeli');
  assert.ok(cookieTest.findings.some(f => f.rule === 'cookie'));

  // IBAN
  const ibanTest = inspect('Banka TR33 0006 1005 1978 6457 8412 89 numaralı hesaba');
  assert.equal(ibanTest.blocked, true, 'IBAN engellenmeli');
  assert.ok(ibanTest.findings.some(f => f.rule === 'iban'));

  // Güvenli metin
  const cleanTest = inspect('Kullanıcı TypeScript ve Python projelerinde çalışmayı sever.');
  assert.equal(cleanTest.blocked, false, 'Temiz metin engellenmemeli');
  assert.equal(cleanTest.findings.length, 0);
  assert.equal(cleanTest.redacted, 'Kullanıcı TypeScript ve Python projelerinde çalışmayı sever.');
});

test('context-assembler: assemble bütçe, hassasiyet ve politika filtrelerini uygular', () => {
  const mockStore = {
    memories: () => [
      { id: 10, content: 'Kullanıcı Python sever', sensitivity: 'internal', user_confirmed: true, confidence: 0.95, source_kind: 'user' },
      { id: 20, content: 'Hassas Python iş stratejisi', sensitivity: 'sensitive', user_confirmed: false, confidence: 0.8, source_kind: 'agent' },
      { id: 30, content: 'API secret key Python', sensitivity: 'secret', user_confirmed: false, confidence: 0.9, source_kind: 'agent' },
      { id: 40, content: 'Düşük güvenli Python gözlem', sensitivity: 'internal', user_confirmed: false, confidence: 0.1, source_kind: 'agent' }
    ],
    legacyMemories: () => [],
    touch: () => {},
    logRetrieval: () => {}
  };

  // Bulut modunda hassas ve gizli öğeler hariç tutulmalı
  const cloudRes = assemble(mockStore, { query: 'Python', cloud: true, budgetChars: 2000 });
  assert.ok(cloudRes.selected_memory_ids.includes(10), 'Onaylı internal öğe seçilmeli');
  assert.ok(!cloudRes.selected_memory_ids.includes(20), 'Hassas öğe bulutta hariç tutulmalı');
  assert.ok(!cloudRes.selected_memory_ids.includes(30), 'Secret öğe her zaman hariç tutulmalı');
  assert.ok(!cloudRes.selected_memory_ids.includes(40), 'Düşük güvenli onaylanmamış hariç tutulmalı');

  assert.ok(cloudRes.excluded_memory_ids.some(e => e.id === 20 && e.reason === 'sensitive-cloud'));
  assert.ok(cloudRes.excluded_memory_ids.some(e => e.id === 30 && e.reason === 'secret'));
  assert.ok(cloudRes.excluded_memory_ids.some(e => e.id === 40 && e.reason === 'low-confidence'));

  // Yerel modda hassas öğe dahil edilir
  const localRes = assemble(mockStore, { query: 'Python', cloud: false, budgetChars: 2000 });
  assert.ok(localRes.selected_memory_ids.includes(20), 'Yerel modda sensitive öğe seçilmeli');
  assert.ok(!localRes.selected_memory_ids.includes(30), 'Yerel modda da secret hariç tutulmalı');

  // Bütçe aşımı durumunda kesinti
  const tinyBudgetRes = assemble(mockStore, { query: 'Python', cloud: false, budgetChars: 30 });
  assert.equal(tinyBudgetRes.truncation_reason, 'budget');
});
