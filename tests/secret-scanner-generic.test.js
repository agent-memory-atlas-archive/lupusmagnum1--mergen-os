'use strict';
// Oneksiz API anahtari kurali (2026-11-04: sohbete yazilan Pexels anahtari gunluge ve modele gitmisti).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../services/core/secret-scanner');

const FAKE = 'Ab3' + 'xY9kLm2Qw8Rt5Zp1Vn7Hs4Jd6Gf0Ck3Bx8Mz2Nq5Wr9Ty1Ue4Io7Pa0Sd';   // sahte, karisik 56 karakter

test('oneksiz anahtar: duz metinde, tirnakta ve komutun icinde yakalanir ve redakte edilir', () => {
  for (const t of [FAKE + ' pexels api', 'KEY="' + FAKE + '"', 'anahtarim su: ' + FAKE]) assert.ok(S.scanText(t).some(f => (f.rule || f.id) === 'generic-api-token'), t.slice(0, 20));
  assert.equal(S.redact('anahtar ' + FAKE).includes(FAKE), false);
});

test('oneksiz anahtar: karmalar, UUID, base64, sha512 ve CamelCase basliklar takilmaz', () => {
  for (const t of ['720b907c1d3e5f7a9b0c2d4e6f8a1b3c5d7e9f01', '550e8400-e29b-41d4-a716-446655440000', 'HowIBuiltAnOSAloneIn49DaysTheMergenStory',
    'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=', '"integrity": "sha512-gAmrUZSGtKc3AiBL5iRJd7ZYe6Z4nTbYCx82yVvkmNy0ky2ZnLfQx+YN"'])
    assert.equal(S.scanText(t).filter(f => (f.rule || f.id) === 'generic-api-token').length, 0, t.slice(0, 24));
});
