'use strict';
// Uzman uzerinden dusen onay karti tur yanitinin 'pending' alaninda gorunur (canli tur 4 #5).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const TC = require('../services/core/turn-context');

test('turn-context.noteApproval: tur icinde dusen onay toplanir; tur disinda ve yinelenende bir sey olmaz', async () => {
  const sink = [];
  TC.noteApproval({ id: 1, tool: 'x' });   // tur yok: sessiz
  await TC.run({ text: 'dosya yaz', userFacing: true, approvals: sink }, async () => {
    TC.noteApproval({ id: 7, tool: 'file_change' });
    await new Promise(r => setTimeout(r, 1));
    TC.noteApproval({ id: 7, tool: 'file_change' });   // ayni kart iki kez yazilmaz
    // is seridi: baglam yeniden kurulunca ayni liste tasinir
    const tcx = TC.get(); await TC.run(tcx, async () => { TC.noteApproval({ id: 8, tool: 'send_email' }); });
    TC.noteApproval(null); TC.noteApproval({ tool: 'kimliksiz' });
  });
  assert.deepEqual(sink.map(a => a.id), [7, 8]);
  await TC.run({ text: 'liste yok' }, async () => { TC.noteApproval({ id: 9 }); });   // liste verilmediyse toplanmaz
  assert.equal(sink.length, 2);
});

test('ajan: requestApproval tur baglamina yazar ve tur sonunda pending ile birlesir', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(src, /noteApproval\(item\)/);
  assert.match(src, /approvals: nested \}/);
  assert.match(src, /for \(const a of nested\) if \(a && !pending\.some/);
});

test('ajan: kalici izinle calisan arac da tur baglami icinde cagrilir', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(src, /turn-context'\)\.run\(\{[^}]*approvals: nested \}, \(\) => this\.runTool\(call\.name, call\.args, \{ approved: true, standing: true, channel \}\)\)/);
});
