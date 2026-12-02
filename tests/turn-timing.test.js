'use strict';
const test = require('node:test'); const assert = require('node:assert');
const TM = require('../services/core/turn-timing');
const SR = require('../scripts/speed-report');

test('turn-timing: modelli tur satiri ve rapor ayrisimi', () => {
  TM._reset(); const t = TM.start('hud');
  const a = t.beforeModel(); t.model(a - 2000, a - 1500, 'openai_compat:openrouter/free', 7600); t.tool('reminder_set');
  const b = t.beforeModel(); t.model(b - 1000, null, 'openai_compat:openrouter/free', 7700);
  const rec = t.finish({ reply: 'ok', provider: 'x' });
  assert.strictEqual(rec.calls.length, 2); assert.strictEqual(rec.fast, null);
  const ln = TM.line(rec); assert.match(ln, /^\[HIZ\] toplam [\d.]+ sn \| hazirlik/); assert.match(ln, /model#2 /); assert.match(ln, /reminder_set/);
  const p = SR.parse('12:00:00 ' + ln); assert.strictEqual(p.calls.length, 2); assert.strictEqual(p.calls[0].model, 'openai_compat:openrouter/free'); assert.strictEqual(p.calls[0].first, 0.5); assert.strictEqual(p.calls[1].inTok, 7700);
  assert.match(SR.report([p]), /modelli 1/);
  assert.strictEqual(TM.recent().length, 1);
});

test('turn-timing: modelsiz yol ve metin saklanmaz', () => {
  TM._reset(); const t = TM.start('hud'); const rec = t.finish({ reply: 'gizli metin burada', fast: 'capture' });
  const ln = TM.line(rec); assert.match(ln, /hizli yol: capture/); assert.ok(!ln.includes('gizli'));
  assert.strictEqual(SR.parse(ln).fast, 'capture');
  assert.strictEqual(TM.line(TM.start('hud').finish({ reply: 'x' })).includes('modelsiz'), true);
});
