// Mergen OS - Yerel Şifreli Kasa Testleri (local-vault.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vault = require('../services/operator/local-vault');
const accounts = require('../services/operator/accounts');
const pm = require('../services/operator/password-managers');

const testVaultFile = vault.VAULT_FILE;

test.beforeEach(() => {
  vault.lock();
  if (fs.existsSync(testVaultFile)) {
    try { fs.unlinkSync(testVaultFile); } catch (_) {}
  }
});

test.after(() => {
  vault.lock();
  if (fs.existsSync(testVaultFile)) {
    try { fs.unlinkSync(testVaultFile); } catch (_) {}
  }
});

test('Yerel Kasa: kurulum, kilit açma, parola ekleme ve AES-256-GCM ile şifreleme', () => {
  assert.equal(vault.isConfigured(), false);
  assert.equal(vault.isUnlocked(), false);

  // Zayıf parola reddedilmeli
  assert.throws(() => vault.setup('123'), /VAULT_WEAK_PASSWORD/);

  // Başarılı kurulum
  const setupRes = vault.setup('SuperSecretMasterKey123!');
  assert.equal(setupRes.ok, true);
  assert.equal(vault.isConfigured(), true);
  assert.equal(vault.isUnlocked(), true);

  // Kasa dosyası kontrolü (AES-256-GCM alanları)
  const rawEnc = JSON.parse(fs.readFileSync(testVaultFile, 'utf8'));
  assert.equal(rawEnc.algorithm, 'aes-256-gcm');
  assert.ok(rawEnc.salt);
  assert.ok(rawEnc.iv);
  assert.ok(rawEnc.tag);
  assert.ok(rawEnc.ciphertext);

  // Öğe ekle
  const item1 = vault.addItem({ site: 'github.com', login: 'developer@mergen.ai', password: 'GhSecretPassword456!' });
  assert.equal(item1.ok, true);
  assert.equal(item1.site, 'github.com');

  // Listelemede parola düz metin olarak gelmemeli
  const list = vault.listItems();
  assert.equal(list.length, 1);
  assert.equal(list[0].site, 'github.com');
  assert.equal(list[0].login, 'developer@mergen.ai');
  assert.equal(list[0].hasPassword, true);
  assert.equal(list[0].password, undefined);

  // Parola açığa çıkarma (yalnızca kilit açıkken)
  const revealed = vault.revealPassword('github.com', 'developer@mergen.ai');
  assert.equal(revealed, 'GhSecretPassword456!');

  // Kilitleme
  vault.lock();
  assert.equal(vault.isUnlocked(), false);
  assert.throws(() => vault.listItems(), /VAULT_LOCKED/);
  assert.throws(() => vault.revealPassword('github.com'), /VAULT_LOCKED/);

  // Yanlış ana parola ile açma denemesi
  assert.throws(() => vault.unlock('WrongPassword!'), /VAULT_INVALID_PASSWORD/);

  // Doğru ana parola ile yeniden açma
  const unlockRes = vault.unlock('SuperSecretMasterKey123!');
  assert.equal(unlockRes.ok, true);
  assert.equal(vault.isUnlocked(), true);
  assert.equal(vault.revealPassword('github.com'), 'GhSecretPassword456!');
});

test('Yerel Kasa: accounts.js ve password-managers.js revealPassword entegrasyonu', async () => {
  vault.setup('MyMasterPassword999!');
  vault.addItem({ site: 'gitlab.com', login: 'secops@mergen.ai', password: 'GitLabPassword789#' });

  // accounts listesinde mergen_vault olarak görünmeli
  const accList = accounts.list();
  const acc = accList.find(a => a.site === 'gitlab.com');
  assert.ok(acc);
  assert.equal(acc.store, 'mergen_vault');

  // Otomatik doldurma izni verilebilmeli
  const afRes = accounts.setAutofill(acc.id, true);
  assert.equal(afRes.ok, true);
  assert.equal(afRes.autofill, true);

  // password-managers.revealPassword entegrasyonu
  const pw = await pm.revealPassword(acc);
  assert.equal(pw, 'GitLabPassword789#');
});
