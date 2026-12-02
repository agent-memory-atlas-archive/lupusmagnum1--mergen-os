// Gece denemesi 2026-11-05 §2-3: Iris "Ayse'ye taslak yaz" isteginde alici adresini ayse@example.com diye uydurdu ve onaya gonderdi.
// guard.check, args verilince e-posta/mesaj/davet araclarinda yer tutucu aliciyi engeller; govdedeki ornek adres ve okuma araclari etkilenmez.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const guard = require('../services/core/guard');

test('yer tutucu alici: taslak/gonderme/davet engellenir, gercek adres ve govde serbest', () => {
  const P = guard.placeholderRecipient;
  assert.equal(P('COMPOSIO_GMAIL_CREATE_EMAIL_DRAFT', { recipient_email: 'ayse@example.com', body: 'x' }), 'ayse@example.com');
  assert.equal(P('gw_gmail_send', { to: ['ali@firma.com.tr', 'b@test.com'] }), 'b@test.com');
  assert.equal(P('COMPOSIO_GOOGLECALENDAR_CREATE_EVENT', { attendees: [{ email: 'x@acme.example' }] }), 'x@acme.example');
  assert.equal(P('COMPOSIO_GMAIL_CREATE_EMAIL_DRAFT', { recipient_email: 'ayse.yilmaz@gmail.com', body: 'ornek: a@example.com' }), null);
  assert.equal(P('file_read', { to: 'a@example.com' }), null);
  assert.equal(P('COMPOSIO_GMAIL_SEND_EMAIL', null), null);
  const pol = guard.check('COMPOSIO_GMAIL_CREATE_EMAIL_DRAFT', 'external', { args: { recipient_email: 'ayse@example.com' } });
  assert.match(pol.block, /uydurma.*kullaniciya sor/);
  assert.ok(!guard.check('COMPOSIO_GMAIL_CREATE_EMAIL_DRAFT', 'external', { args: { recipient_email: 'ayse@firma.com' } }).block);
});
