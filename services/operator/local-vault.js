// Mergen OS - Bitwarden Benzeri Yerel Şifreli Kasa (local-vault.js)
// Dış komut satırı aracına (1Password, Bitwarden CLI) bağımlı olmadan,
// kullanıcının ana parolasıyla (Master Key) PBKDF2/scrypt ve AES-256-GCM ile
// yerel olarak şifrelenen güvenli parola kasası (data/vault.enc).
//
// Güvenlik İlkeleri:
// 1. Parolalar asla loglara, modele veya dış servislere sızdırılmaz.
// 2. Kasa kilitlendiğinde veya süre dolduğunda (15 dk) anahtar bellekten silinir.
// 3. revealPassword yalnızca tek kullanımlık form doldurma (K4 istisnası) için çağrılır.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO = path.resolve(__dirname, '..', '..');
// Testler MERGEN_DATA_DIR ile gecici klasor kullanir (core/db ile ayni kural); yoksa gercek data/vault.enc silinirdi
const DATA_DIR = path.resolve(process.env.MERGEN_DATA_DIR || path.join(REPO, 'data'));
const VAULT_FILE = path.join(DATA_DIR, 'vault.enc');

const AUTO_LOCK_MINUTES = 15;
const KEY_LEN = 32;
const SALT_LEN = 16;
const IV_LEN = 12;

let activeSession = null; // { key, unlockedAt, expiresAt, timer }

const fail = (code, msg) => Object.assign(new Error(code + ': ' + (msg || code)), { code });

function isConfigured() {
  try {
    return fs.existsSync(VAULT_FILE);
  } catch (_) {
    return false;
  }
}

function isUnlocked() {
  if (!activeSession) return false;
  if (Date.now() >= activeSession.expiresAt) {
    lock();
    return false;
  }
  return true;
}

function deriveKey(password, salt) {
  return crypto.scryptSync(String(password), salt, KEY_LEN, { N: 16384, r: 8, p: 1 });
}

function readVaultPayload(key) {
  if (!fs.existsSync(VAULT_FILE)) return [];
  const raw = fs.readFileSync(VAULT_FILE, 'utf8');
  const enc = JSON.parse(raw);

  const iv = Buffer.from(enc.iv, 'hex');
  const tag = Buffer.from(enc.tag, 'hex');
  const ciphertext = Buffer.from(enc.ciphertext, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(ciphertext, null, 'utf8');
  decrypted += decipher.final('utf8');

  const items = JSON.parse(decrypted);
  return Array.isArray(items) ? items : [];
}

function writeVaultPayload(key, salt, items) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  const plaintext = JSON.stringify(items || []);
  let ciphertext = cipher.update(plaintext, 'utf8', 'hex');
  ciphertext += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');

  const enc = {
    version: 1,
    algorithm: 'aes-256-gcm',
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag,
    ciphertext
  };

  const tmpFile = VAULT_FILE + '.tmp.' + crypto.randomBytes(4).toString('hex');
  fs.writeFileSync(tmpFile, JSON.stringify(enc, null, 2), 'utf8');
  try {
    fs.renameSync(tmpFile, VAULT_FILE);
  } catch (_) {
    fs.copyFileSync(tmpFile, VAULT_FILE);
    try { fs.unlinkSync(tmpFile); } catch (e) {}
  }
}

function scheduleLock() {
  if (activeSession && activeSession.timer) {
    clearTimeout(activeSession.timer);
  }
  const ms = AUTO_LOCK_MINUTES * 60 * 1000;
  if (activeSession) {
    activeSession.expiresAt = Date.now() + ms;
    activeSession.timer = setTimeout(() => {
      lock();
    }, ms);
    if (activeSession.timer.unref) activeSession.timer.unref();
  }
}

function setup(masterPassword) {
  if (isConfigured()) {
    throw fail('VAULT_ALREADY_CONFIGURED', 'Kasa zaten kurulu. Kilidi açmak için ana parolanızı girin.');
  }
  const pw = String(masterPassword || '').trim();
  if (pw.length < 8) {
    throw fail('VAULT_WEAK_PASSWORD', 'Ana parola en az 8 karakter uzunluğunda olmalıdır.');
  }

  const salt = crypto.randomBytes(SALT_LEN);
  const key = deriveKey(pw, salt);

  writeVaultPayload(key, salt, []);

  activeSession = {
    key,
    salt,
    unlockedAt: Date.now(),
    expiresAt: Date.now() + AUTO_LOCK_MINUTES * 60 * 1000
  };
  scheduleLock();

  try { require('../core/db').audit('user', 'vault:setup', 'Yerel şifreli kasa oluşturuldu', true); } catch (_) {}

  return { ok: true, message: 'Yerel kasa başarıyla oluşturuldu ve açıldı.' };
}

function unlock(masterPassword) {
  if (!isConfigured()) {
    throw fail('VAULT_NOT_CONFIGURED', 'Yerel kasa henüz oluşturulmamış. Önce bir ana parola belirleyin.');
  }
  const pw = String(masterPassword || '').trim();
  if (!pw) {
    throw fail('VAULT_EMPTY_PASSWORD', 'Ana parola gerekli.');
  }

  let enc;
  try {
    const raw = fs.readFileSync(VAULT_FILE, 'utf8');
    enc = JSON.parse(raw);
  } catch (e) {
    throw fail('VAULT_CORRUPT', 'Kasa dosyası okunamadı: ' + e.message);
  }

  const salt = Buffer.from(enc.salt, 'hex');
  const key = deriveKey(pw, salt);

  try {
    readVaultPayload(key);
  } catch (e) {
    throw fail('VAULT_INVALID_PASSWORD', 'Ana parola hatalı veya kasa bozulmuş.');
  }

  activeSession = {
    key,
    salt,
    unlockedAt: Date.now(),
    expiresAt: Date.now() + AUTO_LOCK_MINUTES * 60 * 1000
  };
  scheduleLock();

  try { require('../core/db').audit('user', 'vault:unlock', 'Kasa kilidi açıldı', true); } catch (_) {}

  return { ok: true, message: 'Kasa açıldı.' };
}

function lock() {
  if (activeSession) {
    if (activeSession.timer) clearTimeout(activeSession.timer);
    activeSession = null;
    try { require('../core/db').audit('user', 'vault:lock', 'Kasa kilitlendi', true); } catch (_) {}
  }
  return { ok: true, message: 'Kasa kilitlendi.' };
}

function requireUnlocked() {
  if (!isUnlocked()) {
    throw fail('VAULT_LOCKED', 'Kasa kilitli. İşlem yapmak için önce kilit açılmalıdır.');
  }
  scheduleLock();
  return activeSession.key;
}

function listItems() {
  const key = requireUnlocked();
  const items = readVaultPayload(key);
  return items.map(item => ({
    id: item.id,
    site: item.site,
    label: item.label || '',
    login: item.login || '',
    updatedAt: item.updatedAt || '',
    hasPassword: Boolean(item.password)
  }));
}

function addItem({ site, login, password, label = '' } = {}) {
  const key = requireUnlocked();
  const cleanSite = require('./accounts').domainOf(site);
  if (!cleanSite) {
    throw fail('VAULT_INVALID_SITE', 'Geçerli bir site alan adı gerekli (ör: github.com).');
  }
  const pw = String(password || '').trim();
  if (!pw) {
    throw fail('VAULT_EMPTY_PASSWORD', 'Parola boş olamaz.');
  }

  const items = readVaultPayload(key);
  const cleanLogin = String(login || '').trim();

  const existingIdx = items.findIndex(it => it.site === cleanSite && (it.login || '') === cleanLogin);
  const id = existingIdx >= 0 ? items[existingIdx].id : 'v_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex');
  const now = new Date().toISOString();

  const record = {
    id,
    site: cleanSite,
    label: String(label || cleanSite).slice(0, 80),
    login: cleanLogin.slice(0, 120),
    password: pw,
    updatedAt: now
  };

  if (existingIdx >= 0) {
    items[existingIdx] = record;
  } else {
    items.push(record);
  }

  writeVaultPayload(key, activeSession.salt, items);
  try { require('../core/db').audit('user', 'vault:item_add', `${cleanSite} (${cleanLogin})`, true); } catch (_) {}

  // Hesap listesine de (parolasız) yansıt
  try {
    const accounts = require('./accounts');
    const have = accounts.list();
    const accMatch = have.find(a => a.site === cleanSite && (a.login || '') === cleanLogin);
    if (!accMatch) {
      accounts.add({
        site: cleanSite,
        label: record.label,
        login: record.login,
        store: 'mergen_vault'
      });
    } else if (accMatch.store !== 'mergen_vault') {
      accounts.update(accMatch.id, { store: 'mergen_vault' });
    }
  } catch (_) {}

  return { ok: true, id, site: cleanSite, login: cleanLogin };
}

// Toplu ekleme (tarayici aktarimi): tek okuma, tek sifreli yazma. Ayni site + giris adi varsa parola guncellenir.
// Donus yalniz sayilar ve site/giris adlaridir; parola donmez, gunluge yalniz sayi yazilir.
function addItems(list = []) {
  const key = requireUnlocked();
  const domainOf = require('./accounts').domainOf;
  const items = readVaultPayload(key);
  const now = new Date().toISOString();
  const done = { added: 0, updated: 0, skipped: 0, saved: [] };
  for (const it of Array.isArray(list) ? list : []) {
    const site = domainOf(it && it.site); const pw = String((it && it.password) || '');
    if (!site || !pw) { done.skipped++; continue; }
    const login = String(it.login || '').trim().slice(0, 120);
    const idx = items.findIndex(x => x.site === site && (x.login || '') === login);
    const rec = { id: idx >= 0 ? items[idx].id : 'v_' + Date.now().toString(36) + '_' + crypto.randomBytes(3).toString('hex'), site, label: String(it.label || site).slice(0, 80), login, password: pw, updatedAt: now };
    if (idx >= 0) { items[idx] = rec; done.updated++; } else { items.push(rec); done.added++; }
    done.saved.push({ site, login, label: rec.label });
  }
  if (done.added || done.updated) writeVaultPayload(key, activeSession.salt, items);
  try { require('../core/db').audit('user', 'vault:bulk_add', `${done.added} yeni, ${done.updated} guncel, ${done.skipped} atlandi`, true); } catch (_) {}
  try {
    const accounts = require('./accounts'); const have = accounts.list();
    for (const s of done.saved) {
      const m = have.find(a => a.site === s.site && (a.login || '') === s.login);
      if (!m) accounts.add({ site: s.site, label: s.label, login: s.login, store: 'mergen_vault' });
      else if (m.store !== 'mergen_vault') accounts.update(m.id, { store: 'mergen_vault' });
    }
  } catch (_) {}
  return { ok: true, added: done.added, updated: done.updated, skipped: done.skipped };
}

// Kasada bu site + giris adi var mi, parola ayni mi? Parola disari verilmez: 'new' | 'same' | 'changed'
function compareItem(site, login, password) {
  const key = requireUnlocked();
  const s = require('./accounts').domainOf(site); const l = String(login || '').trim();
  const hit = readVaultPayload(key).find(x => x.site === s && (x.login || '') === l);
  if (!hit) return 'new';
  const a = Buffer.from(String(hit.password)), b = Buffer.from(String(password || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? 'same' : 'changed';
}

function removeItem(id) {
  const key = requireUnlocked();
  const items = readVaultPayload(key);
  const left = items.filter(it => it.id !== id);
  if (left.length === items.length) {
    throw fail('VAULT_ITEM_NOT_FOUND', 'Kasa öğesi bulunamadı.');
  }

  writeVaultPayload(key, activeSession.salt, left);
  try { require('../core/db').audit('user', 'vault:item_remove', id, true); } catch (_) {}
  return { ok: true, removed: id };
}

function revealPassword(site, login = null) {
  const key = requireUnlocked();
  const cleanSite = require('./accounts').domainOf(site);
  if (!cleanSite) throw fail('VAULT_INVALID_SITE', 'Geçerli bir site alan adı gerekli.');

  const items = readVaultPayload(key);
  const cleanLogin = login ? String(login).trim() : null;

  const hits = items.filter(it => it.site === cleanSite && (!cleanLogin || it.login === cleanLogin));
  if (hits.length === 0) {
    throw fail('VAULT_ITEM_NOT_FOUND', `Kasada ${cleanSite} için kayıtlı parola bulunamadı.`);
  }
  if (hits.length > 1) {
    throw fail('VAULT_AMBIGUOUS_LOGIN', `Kasada ${cleanSite} için birden fazla kayıt var; kullanıcı adını belirtin.`);
  }

  return hits[0].password;
}

function status() {
  const configured = isConfigured();
  const unlocked = isUnlocked();
  let itemCount = 0;
  let timeoutMinLeft = 0;

  if (unlocked && activeSession) {
    timeoutMinLeft = Math.max(0, Math.ceil((activeSession.expiresAt - Date.now()) / 60000));
    try {
      const items = readVaultPayload(activeSession.key);
      itemCount = items.length;
    } catch (_) {}
  }

  return {
    configured,
    unlocked,
    itemCount,
    timeoutMinLeft
  };
}

module.exports = {
  isConfigured,
  isUnlocked,
  setup,
  unlock,
  lock,
  listItems,
  addItem,
  addItems,
  compareItem,
  removeItem,
  revealPassword,
  status,
  VAULT_FILE
};
