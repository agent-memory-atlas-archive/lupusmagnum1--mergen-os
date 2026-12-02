// Mercury 2 + 6 (kullanici karari 2026-11-05): Token Saver (butce uyari esiginde zor is bir kademe asagi, kisa gecmis, /butce)
// ve anahtari reddedilen saglayicinin otomatik zincirde atlanmasi (kullanicinin kendi secimi atlanmaz; saglik taramasinda gorunur).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('Token Saver: yalniz uyari esiginde acilir; /butce metni donemleri ve durumu soyler', () => {
  const CG = require('../services/operator/cost-guard');
  const st = [{ scope: 'llm-daily', spendUSD: 0.9, limitUSD: 1, ratio: 0.9, state: 'warning' }, { scope: 'llm-monthly', spendUSD: 3, limitUSD: 20, ratio: 0.15, state: 'ok' }];
  const ts = CG.tokenSaver(st);
  assert.equal(ts.on, true); assert.equal(ts.pct, 90); assert.match(ts.note, /günlük/);
  assert.equal(CG.tokenSaver([{ scope: 'llm-daily', spendUSD: 0, limitUSD: null, state: 'no-budget' }]).on, false);   // butce yoksa hic devreye girmez
  const t = CG.budgetText(st);
  assert.match(t, /günlük: ~\$0\.9 \/ \$1 \(%90, uyarı\)/); assert.match(t, /Token Saver açık/);
  assert.match(CG.budgetText([{ scope: 'llm-daily', spendUSD: 0, limitUSD: null, state: 'no-budget' }]), /Tavan tanımlı değil/);
});

test('Token Saver: zor is Pro yerine bir kademe asagi; cagiranin acik high_reasoning istegi korunur', () => {
  const P = require('../services/core/model-policy'); const CG = require('../services/operator/cost-guard');
  const keys = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'OPENAI_COMPAT_API_KEY', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'VERTEX_API_KEY', 'GOOGLE_PAID_API_KEY'];
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]])); const oldTs = CG.tokenSaver;
  P.useStore({ get: () => null, put() {}, audit() {} });
  Object.assign(process.env, { GEMINI_API_KEY: 'x', GOOGLE_PAID_API_KEY: 'x' });
  try {
    const hard = { text: 'Konsey munazarasi baslat', taskKind: 'council' };
    assert.equal(P.classifyComplexity(hard.text, { taskKind: 'council' }).level, 'high');
    CG.tokenSaver = () => ({ on: false });
    assert.equal(P.arbitrate(hard).layer, 'google_paid');
    CG.tokenSaver = () => ({ on: true, note: 'Token Saver açık: günlük bütçenin %85i kullanıldı' });
    const a = P.arbitrate(hard);
    assert.notEqual(a.layer, 'google_paid'); assert.match(a.reason, /Token Saver/);
    assert.equal(P.arbitrate({ ...hard, tier: 'high_reasoning' }).layer, 'google_paid');
  } finally { CG.tokenSaver = oldTs; for (const k of keys) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } P.useStore(null); }
});

test('Token Saver: sohbet gecmisi kisalir; /butce modelsiz yanitlanir', async () => {
  const { db } = require('../services/core/db'); const Agent = require('../services/core/agent'); const CG = require('../services/operator/cost-guard');
  const ins = db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)');
  for (let i = 0; i < 14; i++) ins.run('hud', i % 2 ? 'assistant' : 'user', 'saver-' + i);
  const oldTs = CG.tokenSaver;
  try {
    CG.tokenSaver = () => ({ on: false }); assert.equal(Agent.prototype.history.call({}, 'hud').length, 12);
    CG.tokenSaver = () => ({ on: true }); assert.equal(Agent.prototype.history.call({}, 'hud').length, 6);
  } finally { CG.tokenSaver = oldTs; }
  const r = await Agent.prototype.handle.call({ services: {} }, '/bütçe');
  assert.equal(r.command, 'budget'); assert.equal(r.provider, null); assert.match(r.reply, /Token Saver/);
});

test('bozuk anahtar: 401/403 alan aday anahtar degisene kadar isaretli kalir; kullanici secimi atlanmaz', () => {
  const L = require('../services/core/llm');
  const old = process.env.GOOGLE_PAID_API_KEY; process.env.GOOGLE_PAID_API_KEY = 'eski';
  try {
    const pol = { provider: 'gemini', model: 'gemini-2.5-pro', selectedBy: 'paid_tier' };
    L._markBadKey(pol, 401);
    assert.ok(L._badKey(pol)); assert.equal(L.badKeys().find(b => b.id === 'gemini:paid').status, 401);
    assert.equal(L._badKey({ provider: 'gemini', model: 'gemini-2.5-flash' }), null);   // ayni saglayicinin ucretsiz anahtari ayri
    assert.equal(L._badKey(pol, Date.now() + 7 * 3600 * 1000), null);   // 6 saat sonra yeniden denenir
    L._markBadKey(pol, 403); process.env.GOOGLE_PAID_API_KEY = 'yeni';
    assert.equal(L._badKey(pol), null);   // anahtar degisti: hemen yeniden denenir
    assert.ok(!JSON.stringify(L.badKeys()).includes('yeni'));   // anahtar degeri tutulmaz
  } finally { if (old === undefined) delete process.env.GOOGLE_PAID_API_KEY; else process.env.GOOGLE_PAID_API_KEY = old; }
  const s = src('services/core/llm.js');
  assert.match(s, /const bk = pol !== this\.policy && i < chain\.length - 1 \? badKey\(pol\) : null;/);
  assert.match(s, /\(e\.status === 401 \|\| e\.status === 403\) && !local\) markBadKey/);
});

test('bozuk anahtar: saglik taramasinda gorunur', async () => {
  const L = require('../services/core/llm'); const H = require('../services/operator/health-scan');
  const probe = H.defaultProbes({}).llmKeys;
  L._markBadKey({ provider: 'anthropic', model: 'x' }, 401);
  const r = await probe();
  assert.equal(r.state, 'warn'); assert.match(r.detail, /\(401\)/); assert.ok(r.fix);
});
