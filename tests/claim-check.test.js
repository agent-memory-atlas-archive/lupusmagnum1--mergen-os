const test = require('node:test');
const assert = require('node:assert');
const CC = require('../services/core/claim-check');

test('arac cagrilmadan "gorevlendirdim, #407 onay kuyrugunda" iddiasi duzeltilir (2026-10-31 T4)', () => {
  const r = CC.check("Hex'i görevlendirdim, ekranı okuma isteği #407 numarasıyla onay kuyruğunda.", { pendingIds: [], toolNames: [], toolText: '' });
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.some(x => x.startsWith('onay_numarasi_bu_turda_yok:407')));
  assert.ok(r.reasons.includes('devir_yapilmadi'));
  assert.match(r.reply, /Bu turda bir işlem başlatmadım/);
});

test('bu turda olusan onay numarasi gecerlidir', () => {
  assert.strictEqual(CC.check('İstek onay kuyruğunda (#12).', { pendingIds: [12], toolNames: ['screen_look'] }).ok, true);
});

test('uzmanin actigi onay arac sonucunda yaziyorsa gecerlidir', () => {
  const r = CC.check("Hex'i görevlendirdim; #88 onay bekliyor.", { pendingIds: [], toolNames: ['delegate_to'], toolText: '[Hex] Onay kuyruguna eklendi (#88).' });
  assert.strictEqual(r.ok, true);
});

test('numarasiz "onay kuyruguna ekledim" iddiasi onay yoksa duzeltilir; Ingilizce yanit Ingilizce duzeltilir', () => {
  assert.strictEqual(CC.check('Onay kuyruğuna ekledim.', { pendingIds: [] }).ok, false);
  const en = CC.check('I delegated it to Hex; approval #5 is pending.', {});
  assert.strictEqual(en.ok, false);
  assert.match(en.reply, /did not start any action/);
});

test('onayla ilgisiz numara ve siradan yanit dokunulmaz', () => {
  assert.strictEqual(CC.check('Sıra numaranız #3, hava 18 derece.', {}).ok, true);
  assert.strictEqual(CC.check('Paint\'te Metin düğmesi üst şeritte, A harfi.', {}).ok, true);
});

test('agent.js nihai yaniti claim-check ile denetler', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(src, /require\('\.\/claim-check'\)\.check\(final/);
});

test('uzman sonuc veremediyse ve yanit bunu soylemiyorsa uyari eklenir; soyluyorsa dokunulmaz', () => {
  const tool = '[Core] Gorev cok adim gerektirdi; yanit uretilemedi.\n(Yapilamayan: uzman yanit veremedi; sonuc bilinmiyor, tahmin etme)';
  const bad = CC.check('Weekly self-improvement işi başarısız, conversation_review zaman aşımına uğradı.', { toolNames: ['delegate_to'], toolText: tool });
  assert.strictEqual(bad.ok, false); assert.deepStrictEqual(bad.reasons, ['uzman_sonucu_yok']);
  assert.match(bad.reply, /^Weekly self-improvement/); assert.match(bad.reply, /Uzman bu işte sonuç veremedi/);
  assert.strictEqual(CC.check('Uzman sonucu alınamadı; iş akışlarını kontrol edemedim.', { toolNames: ['delegate_to'], toolText: tool }).ok, true);
  assert.strictEqual(CC.check('Bütün iş akışları sağlıklı.', { toolNames: ['delegate_to'], toolText: '[Core] 12 akış, hepsi sağlıklı.' }).ok, true);
  assert.match(CC.check('The weekly job failed.', { toolText: tool }).reply, /specialist could not produce a result/);
});

test('agent.js uzman sonucunu dayanak denetimine katar', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(src, /call\.name === 'delegate_to' \|\| call\.name === 'delegate_parallel'\) && !\/\^\(HATA/);
});

test('2026-11-11 canli: "onay kuyruguna dustu" kalibi onay yoksa duzeltilir', () => {
  for (const s of ['Bu işlem onay kuyruğuna düştü.', 'Komut onay kuyruğunuza düştü.', 'İstek onay kuyruğuna gönderildi.', 'Your request went to the approval queue.']) assert.strictEqual(CC.check(s, { pendingIds: [] }).ok, false, s);
});

test('2026-11-11 canli: tek onay olustu ama yanit numara anmadan kuyruk iddia ediyor -> gercek liste eklenir', () => {
  const reply = 'PowerShell komutu onay kuyruğunuza düştü. Ayrıca Word belgesi isteğiniz için de onay kuyruğuna giden bir kayıt var.';
  const r = CC.check(reply, { pendingIds: [], toolNames: ['delegate_to'], toolText: '[Hex] Onay kuyruguna eklendi (#494).', labelOf: id => (id === 494 ? 'run_powershell' : '') });
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(r.reasons, ['onay_listesi_eklendi']);
  assert.ok(r.reply.startsWith(reply));
  assert.match(r.reply, /Bu turda onay kuyruğuna eklenen: #494 \(run_powershell\)\. Bunun dışında kuyruğa bir şey eklenmedi\./);
  // numarayi anan yanit dokunulmaz; labelOf yoksa ya da hata verirse yalniz numara yazilir
  assert.strictEqual(CC.check('Komut onay kuyruğuna düştü (#494).', { pendingIds: [494] }).ok, true);
  assert.match(CC.check('Komut onay kuyruğuna düştü.', { pendingIds: [7], labelOf: () => { throw new Error('x'); } }).reply, /eklenen: #7\. Bunun/);
  assert.match(CC.check('It was added to the approval queue.', { pendingIds: [7] }).reply, /Added to the approval queue in this turn: #7\./);
});

test('2026-11-11 canli: arac calisti ama yanit "onay kuyruguna gonderildi" diyor -> yanit korunur, duzeltme eklenir', () => {
  const reply = 'Word belgesi isteğiniz onay kuyruğuna gönderildi.';
  const r = CC.check(reply, { pendingIds: [], toolNames: ['office_create'], toolText: 'KALICI IZINLE SIMDI CALISTI. Sonuc: {"state":"created","file":"office/belge.docx"}' });
  assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.reasons, ['onay_olusmadi_arac_calisti']);
  assert.ok(r.reply.startsWith(reply)); assert.match(r.reply, /Düzeltme: bu turda onay kuyruğuna bir şey eklenmedi; iş onay beklemiyor\. Çalışan araç: office_create\.$/);
  assert.doesNotMatch(r.reply, /işlem başlatmadım/);
  assert.match(CC.check(reply, { toolNames: ['office_create'], toolText: 'HATA: OFFICE_KIND_INVALID\n' }).reply, /en az bir çağrı hata verdi/);
  // yalniz devir ya da katalog disi cagri "calisan arac" sayilmaz: eski durust cumle gecerli
  assert.match(CC.check(reply, { toolNames: ['delegate_to', 'katalog_disi:'], toolText: '' }).reply, /Bu turda bir işlem başlatmadım/);
});

test('2026-11-10 canli tur 2: silme araci calismadan "sildim" iddiasi duzeltilir; gercek silmede dokunulmaz', () => {
  const r = CC.check('8 numaralı notu (“canlı deneme notu 42”) sildim.', { pendingIds: [], toolNames: ['note_list'], toolText: '' });
  assert.strictEqual(r.ok, false); assert.deepStrictEqual(r.reasons, ['silme_yapilmadi']); assert.match(r.reply, /hiçbir şey silinmedi/);
  assert.strictEqual(CC.check('8 numaralı notu sildim.', { toolNames: [] }).ok, false);
  assert.strictEqual(CC.check('"süt al" yapıldı işaretledim ve listeden kaldırdım.', { toolNames: ['todo_done'] }).ok, true);
  assert.strictEqual(CC.check('Hatırlatıcıyı iptal ettim.', { toolNames: ['reminder_cancel'] }).ok, true);
  assert.strictEqual(CC.check('Son işlemi geri aldım, not silindi.', { toolNames: ['undo_last'] }).ok, true);
  assert.strictEqual(CC.check('Hex notu sildi.', { toolNames: ['delegate_to'] }).ok, true);
  assert.match(CC.check('I deleted the note.', { toolNames: [] }).reply, /nothing was deleted/);
  assert.strictEqual(CC.check('Silinen bir şey yok; notlarınız duruyor.', { toolNames: [] }).ok, true);
});

require('node:test')('2026-11-11 canli tur 3: hicbir arac calismadan "listeye eklendi" iddiasi durust cumleyle degisir', () => {
  const assert = require('node:assert'); const CC = require('../services/core/claim-check');
  const r = CC.check('Yapılacaklar listesine eklendi: denetim raporunu oku.', { toolNames: [] });
  assert.equal(r.ok, false); assert.deepEqual(r.reasons, ['ekleme_yapilmadi']); assert.match(r.reply, /hiçbir şey eklenmedi/);
  assert.equal(CC.check('I added milk to your to-do list.', { toolNames: [] }).ok, false);
  assert.equal(CC.check('Yapılacaklar listesine eklendi: süt.', { toolNames: ['todo_add'] }).ok, true, 'arac calistiysa dokunulmaz');
  assert.equal(CC.check('Notlarınızda bir şey yok.', { toolNames: [] }).ok, true);
  assert.equal(CC.check('Yapılacaklar listenizde 3 madde var.', { toolNames: [] }).ok, true);
});
