// J4: mergen-doctor bicimleyici, cikis kodu ve gizli deger redaksiyonu testleri (sahte girdi)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Doctor = require('../scripts/mergen-doctor');

test('J4: saglikli snapshot cikis=0, uyarili cikis=1, hatali cikis=2 doner', () => {
  const now = new Date('2026-11-21T10:00:00Z');
  const ok = Doctor.evaluateSnapshot({
    status: { ok: true, guard: { killSwitch: false, paused: false } },
    jobs: { running: [], queued: [] },
    interrupted: [],
    testReport: { pass: 2345, fail: 0, generatedAt: '2026-11-21T05:00:00Z' },
    backup: { dir: '2026-11-21-once', created: '2026-11-21T04:00:00Z', snapshot: { integrity: 'ok' } },
    filesIndex: { indexedFiles: 100, queued: 0 },
    business: { slug: 'demo', counts: { products: 5, certificates: 2, unverifiedPriceItems: 0 } },
    logErrors: [],
    freeDiskGb: 50,
    gitDirty: 0,
  }, { now });
  assert.equal(ok.exitCode, 0);
  const txt = Doctor.formatText(ok);
  assert.match(txt, /\[TAMAM\]/);
  assert.match(txt, /çıkış=0/);

  const warn = Doctor.evaluateSnapshot({
    status: null,
    interrupted: [{ id: 'int:1' }],
    testReport: { pass: 10, fail: 0, generatedAt: '2026-11-21T05:00:00Z' },
    backup: { dir: 'old', created: '2026-11-01T00:00:00Z', snapshot: { integrity: 'ok' } },
    logErrors: [],
    freeDiskGb: 8,
    gitDirty: 2,
  }, { now });
  assert.equal(warn.exitCode, 1);

  const err = Doctor.evaluateSnapshot({
    status: { ok: true },
    testReport: { pass: 10, fail: 2, generatedAt: '2026-11-21T05:00:00Z' },
    backup: { dir: 'bad', created: '2026-11-21T04:00:00Z', snapshot: { integrity: 'corrupt' } },
    logErrors: [],
    freeDiskGb: 1.2,
    gitDirty: 0,
  }, { now });
  assert.equal(err.exitCode, 2);
});

test('J4: log satirlari 120 karaktere kisaltilir ve gizli degerler redakte edilir', () => {
  const fakeKey = 'sk-' + 'proj-' + 'z'.repeat(32);
  const red = Doctor.redactLine(`HATA API call failed with key ${fakeKey} ` + 'x'.repeat(200));
  assert.ok(red.length <= 120);
  assert.ok(!red.includes(fakeKey), 'gizli deger doctor ciktisinda gorunmemeli');
});

test('J4: tests satiri test-report.js semasi, eksik rapor, fail/failed ve zaman yedeklerini dogrular', () => {
  const now = new Date('2026-11-21T10:00:00Z');
  const base = testReport => ({
    status: { ok: true, guard: { killSwitch: false, paused: false } },
    jobs: { running: [], queued: [] },
    interrupted: [],
    testReport,
    backup: { dir: '2026-11-21-once', created: '2026-11-21T04:00:00Z', snapshot: { integrity: 'ok' } },
    filesIndex: { indexedFiles: 100, queued: 0 },
    business: { slug: 'demo', counts: { products: 5, certificates: 2, unverifiedPriceItems: 0 } },
    logErrors: [],
    freeDiskGb: 50,
    gitDirty: 0,
  });
  const getTests = r => r.checks.find(c => c.id === 'tests');

  // 1. testReport: null -> UYARI, "Son test sonucu", "npm run test:report", exitCode=1
  const missing = Doctor.evaluateSnapshot(base(null), { now });
  assert.equal(missing.exitCode, 1);
  const missingCheck = getTests(missing);
  assert.equal(missingCheck.level, 'UYARI');
  assert.match(missingCheck.detail, /Son test sonucu/);
  assert.match(missingCheck.detail, /npm run test:report/);
  assert.match(Doctor.formatText(missing), /\[UYARI\] tests\s+Son test sonucu/);

  // Non-object / array testReport -> UYARI
  for (const bad of ['invalid', true, ['not-an-object']]) {
    const badRes = Doctor.evaluateSnapshot(base(bad), { now });
    assert.equal(badRes.exitCode, 1);
    assert.equal(getTests(badRes).level, 'UYARI');
    assert.match(getTests(badRes).detail, /Son test sonucu bulunamadı/);
  }

  // 2. Gercek scripts/test-report.js semasi: finished zamani secilir, (bilinmiyor) olmaz
  const realOk = Doctor.evaluateSnapshot(base({
    started: '2026-11-21T09:50:00.000Z',
    finished: '2026-11-21T09:55:12.345Z',
    node: 'v24.21.0',
    tests: 2360,
    pass: 2360,
    fail: 0,
    skipped: 0,
    failed: [],
    exitCode: 0,
  }), { now });
  assert.equal(realOk.exitCode, 0);
  const realCheck = getTests(realOk);
  assert.equal(realCheck.level, 'TAMAM');
  assert.ok(!realCheck.detail.includes('bilinmiyor'));
  assert.equal(realCheck.detail, 'Son test sonucu (2026-11-21T09:55): 2360 geçti, 0 başarısız.');

  // 3. fail > 0 ama failed: [] -> HATA, exitCode=2 ([]?.length === 0 regresyonu)
  const failCountOnly = Doctor.evaluateSnapshot(base({
    finished: '2026-11-21T09:55:00.000Z',
    pass: 8,
    fail: 2,
    failed: [],
  }), { now });
  assert.equal(failCountOnly.exitCode, 2);
  assert.equal(getTests(failCountOnly).level, 'HATA');
  assert.equal(getTests(failCountOnly).detail, 'Son test sonucu (2026-11-21T09:55): 8 geçti, 2 başarısız.');

  // 4. fail: 0 ama failed dizisi dolu -> HATA, exitCode=2
  const failedArrOnly = Doctor.evaluateSnapshot(base({
    finished: '2026-11-21T09:55:00.000Z',
    pass: 9,
    fail: 0,
    failed: ['broken test'],
  }), { now });
  assert.equal(failedArrOnly.exitCode, 2);
  assert.equal(getTests(failedArrOnly).level, 'HATA');
  assert.equal(getTests(failedArrOnly).detail, 'Son test sonucu (2026-11-21T09:55): 9 geçti, 1 başarısız.');

  // 5. Sayisal olmayan fail/pass -> NaN uretmez
  const nonNum = Doctor.evaluateSnapshot(base({
    finished: '2026-11-21T09:55:00.000Z',
    pass: 'not-a-number',
    fail: 'bad',
    failed: null,
  }), { now });
  assert.equal(nonNum.exitCode, 0);
  assert.ok(!getTests(nonNum).detail.includes('NaN'));
  assert.equal(getTests(nonNum).detail, 'Son test sonucu (2026-11-21T09:55): 0 geçti, 0 başarısız.');

  // 6. Zaman damgasi yedekleri: generatedAt, ts, started, hicbiri yokken bilinmiyor
  assert.equal(
    getTests(Doctor.evaluateSnapshot(base({ pass: 100, fail: 0, generatedAt: '2026-11-21T05:00:00Z' }), { now })).detail,
    'Son test sonucu (2026-11-21T05:00): 100 geçti, 0 başarısız.'
  );
  assert.equal(
    getTests(Doctor.evaluateSnapshot(base({ pass: 50, fail: 0, ts: '2026-11-20T18:30:00Z' }), { now })).detail,
    'Son test sonucu (2026-11-20T18:30): 50 geçti, 0 başarısız.'
  );
  assert.equal(
    getTests(Doctor.evaluateSnapshot(base({ pass: 5, fail: 0, started: '2026-11-21T08:15:00Z' }), { now })).detail,
    'Son test sonucu (2026-11-21T08:15): 5 geçti, 0 başarısız.'
  );
  assert.equal(
    getTests(Doctor.evaluateSnapshot(base({ pass: 5, fail: 0 }), { now })).detail,
    'Son test sonucu (bilinmiyor): 5 geçti, 0 başarısız.'
  );
});

test('J4: readLatestTestReport gecici dizinde var/yok/bozuk durumlarini dogru okur', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-doctor-test-'));
  try {
    assert.equal(Doctor.readLatestTestReport(tmpDir), null);

    const reportDir = path.join(tmpDir, 'data', 'reports');
    fs.mkdirSync(reportDir, { recursive: true });
    const reportPath = path.join(reportDir, 'tests-latest.json');

    const payload = {
      started: '2026-11-21T09:50:00.000Z',
      finished: '2026-11-21T09:55:12.345Z',
      tests: 12,
      pass: 12,
      fail: 0,
      failed: [],
      exitCode: 0,
    };
    fs.writeFileSync(reportPath, JSON.stringify(payload), 'utf8');
    assert.deepEqual(Doctor.readLatestTestReport(tmpDir), payload);

    fs.writeFileSync(reportPath, '{corrupt-json', 'utf8');
    assert.equal(Doctor.readLatestTestReport(tmpDir), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
