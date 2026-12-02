// Doviz: TCMB yavas kalirsa ECB ile yaris (canli 2026-11-11: TCMB ilk cagrida 9 sn). Sahte fetch; gercek ag yok.
require('./helpers/env');
process.env.MERGEN_FX_HEDGE_MS = '200';
const test = require('node:test');
const assert = require('node:assert/strict');
const FX = require('../services/operator/fx');

const ECB = `<Cube><Cube time='2026-11-04'><Cube currency='USD' rate='1.1000'/><Cube currency='TRY' rate='40.0000'/></Cube></Cube>`;
const TCMB = `<Tarih_Date Tarih="05.11.2026"><Currency CurrencyCode="USD"><Unit>1</Unit><ForexBuying>36.00</ForexBuying><ForexSelling>36.20</ForexSelling></Currency></Tarih_Date>`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fake = tcmbMs => { global.fetch = async u => { u = String(u);
  if (u.includes('tcmb')) { await sleep(tcmbMs); return { ok: true, text: async () => TCMB }; }
  if (u.includes('ecb.europa.eu')) return { ok: true, text: async () => ECB }; throw new Error('beklenmeyen ' + u); }; };

test('TCMB hizliysa TCMB kullanilir', async () => {
  FX._reset(); fake(10);
  const r = await FX.convert({ amount: 1, from: 'USD', to: 'TRY' }); assert.equal(r.source, 'tcmb');
});

test('TCMB yavassa ECB yanit verir, gec gelen TCMB onbellege yazilir', async () => {
  FX._reset(); fake(800);
  const t0 = Date.now(); const r = await FX.convert({ amount: 1, from: 'USD', to: 'TRY' });
  assert.equal(r.source, 'ecb'); assert.ok(Date.now() - t0 < 700, 'ECB beklenmeden donmeli');
  await sleep(900);
  const r2 = await FX.convert({ amount: 1, from: 'USD', to: 'TRY' }); assert.equal(r2.source, 'tcmb'); assert.equal(r2.cached, true);
});

test('ECB para birimini bilmiyorsa yavas TCMB beklenir', async () => {
  FX._reset(); fake(400); global.fetch = (orig => async u => String(u).includes('ecb') ? { ok: true, text: async () => ECB.replace("<Cube currency='USD' rate='1.1000'/>", '') } : orig(u))(global.fetch);
  const r = await FX.convert({ amount: 1, from: 'USD', to: 'TRY' }); assert.equal(r.source, 'tcmb');
});
