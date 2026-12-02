// Mergen OS - Hesap kasasi 1. asama: hesap takibi (accounts/1). Kullanici karari 2026-10-23: "1Password benzeri hesap kasasi";
// uc asama: (1) hesap takibi + sizinti kontrolu, (2) 1Password/Bitwarden komut satiri, (3) etiketle doldurma (K4 degisikligi, ayrica teyit).
// Kurallar (1. asama):
//   - PAROLA SAKLANMAZ, alinmaz, modele gitmez. Parola/sifre/token adli alan ya da gizli deger bicimi tasiyan kayit reddedilir.
//   - Kayit yalniz ust bilgidir: site, etiket, giris adi, parolanin nerede durdugu, iki adimli dogrulama, son degisim tarihi.
//   - Sizinti kontrolleri dis istektir ve YALNIZ HUD'dan kullanicinin tiklamasiyla (yerel uc) yapilir; arac (model) dis istek atamaz.
//     Parola kontrolu k-anonimlik: tarayici parolanin SHA-1 ozetini kendisi hesaplar, sunucuya yalniz ilk 5 karakter gelir;
//     sunucu bu oneki api.pwnedpasswords.com'a sorar, donen sonek listesini tarayici karsilastirir. Mergen parolayi da tam ozeti de gormez.
//     Site kontrolu: haveibeenpwned.com acik sizinti listesine yalniz alan adi gider (anahtarsiz uc).
//   - Arac ciktisinda giris adi maskelenir (ya***@ornek.com); tam hali yalniz yerel HUD'da.
//   - Kayit dosyasi data/accounts.json (tracker-store: atomik yazma, test modunda yazmaz). Yeni tablo yok.
'use strict';
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'accounts/1';
const FILE = () => path.join(DATA_DIR, 'accounts.json');
const MAX_ITEMS = 1000;
const DAY = 86400000;
const OLD_DAYS = 365;
const STORES = ['mergen_vault', '1password', 'bitwarden', 'browser', 'memory', 'paper', 'other', 'unknown'];
const TWO_FA = ['none', 'app', 'sms', 'email', 'key', 'unknown'];
const FIELDS = ['site', 'label', 'login', 'store', 'twoFactor', 'passwordChangedAt', 'note'];
const SECRET_KEY =/pass|parola|sifre|şifre|secret|token|pin|otp|cvv|kart|card|key/i;

const str = (v, n = 120) => String(v == null ? '' : v).trim().slice(0, n);
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const parseDate = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d) ? null : d; };
const err = (code, msg) => Object.assign(new Error(msg || code), { code });

// Alan adi: https://www.github.com/login -> github.com
function domainOf(v) {
  let s = str(v, 200).toLowerCase(); if (!s) return '';
  try { if (!/^[a-z]+:\/\//.test(s)) s = 'https://' + s; s = new URL(s).hostname; } catch (e) { return ''; }
  s = s.replace(/^www\./, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : '';
}
function maskLogin(v) {
  const s = str(v, 120); if (!s) return '';
  const at = s.indexOf('@');
  if (at > 0) return s.slice(0, Math.min(2, at)) + '***' + s.slice(at);
  return s.length <= 2 ? '***' : s.slice(0, 2) + '***';
}

function list() { const r = Store.readJson(FILE()); return Array.isArray(r) ? r : []; }
function save(items) { return Store.writeJson(FILE(), items.slice(0, MAX_ITEMS)); }

// Parola ya da gizli deger tasiyan girdi reddedilir (fail-closed)
function guard(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw err('ACCOUNT_BAD_INPUT', 'Hesap bilgisi nesne olmali');
  for (const k of Object.keys(item)) if (!FIELDS.includes(k) && SECRET_KEY.test(k)) throw err('ACCOUNT_NO_PASSWORD', 'Parola veya gizli deger kaydedilmez; yalniz parolanin nerede durdugunu yazin');
  const { looksSensitive } = require('../core/model-policy');
  for (const v of Object.values(item)) if (typeof v === 'string' && looksSensitive(v)) throw err('ACCOUNT_NO_PASSWORD', 'Metinde gizli deger bicimi var; kaydedilmedi');
}
function normalize(item, prev = {}) {
  const out = { ...prev };
  if ('site' in item) { const d = domainOf(item.site); if (!d) throw err('ACCOUNT_SITE', 'Gecerli bir site adresi gerekli (ornek github.com)'); out.site = d; }
  if ('label' in item) out.label = str(item.label, 80);
  if ('login' in item) out.login = str(item.login, 120);
  if ('store' in item) out.store = STORES.includes(item.store) ? item.store : 'other';
  if ('twoFactor' in item) out.twoFactor = TWO_FA.includes(item.twoFactor) ? item.twoFactor : 'unknown';
  if ('passwordChangedAt' in item) { if (item.passwordChangedAt && !parseDate(item.passwordChangedAt)) throw err('ACCOUNT_DATE', 'Tarih YYYY-AA-GG olmali'); out.passwordChangedAt = item.passwordChangedAt ? str(item.passwordChangedAt, 10) : null; }
  if ('note' in item) out.note = str(item.note, 200);
  return out;
}

function add(item = {}) {
  guard(item);
  if (!item.site) throw err('ACCOUNT_SITE', 'site gerekli');
  const items = list(); if (items.length >= MAX_ITEMS) throw err('ACCOUNT_FULL', 'En cok ' + MAX_ITEMS + ' hesap');
  const now = new Date().toISOString();
  const rec = normalize(item, { id: Store.newId('acc'), label: '', login: '', store: 'unknown', twoFactor: 'unknown', passwordChangedAt: null, note: '', createdAt: now });
  rec.updatedAt = now;
  if (items.some(x => x.site === rec.site && (x.login || '') === (rec.login || ''))) throw err('ACCOUNT_DUP', 'Bu site ve giris adi zaten kayitli');
  items.push(rec); save(items);
  return { ok: true, account: rec };
}
function update(id, item = {}) {
  guard(item);
  const items = list(); const i = items.findIndex(x => x.id === id); if (i < 0) throw err('ACCOUNT_NOT_FOUND', 'Hesap bulunamadi');
  const rec = normalize(item, items[i]); rec.updatedAt = new Date().toISOString();
  // Parola degisti denirse eski parola sizinti sonucu gecersiz olur
  if ('passwordChangedAt' in item && item.passwordChangedAt !== items[i].passwordChangedAt) delete rec.passwordCheck;
  items[i] = rec; save(items);
  return { ok: true, account: rec };
}
// 3. asama: site basina tek onay. Yalniz yerel HUD ucundan (kullanicinin tiklamasi); arac/model bu alani degistiremez
// (normalize FIELDS listesinde yok). Parola yoneticisinde kayitli olmayan hesapta acilamaz.
function setAutofill(id, on) {
  const items = list(); const i = items.findIndex(x => x.id === id); if (i < 0) throw err('ACCOUNT_NOT_FOUND', 'Hesap bulunamadi');
  if (on && !['mergen_vault', '1password', 'bitwarden'].includes(items[i].store)) throw err('ACCOUNT_AUTOFILL_STORE', 'Otomatik doldurma yalniz Mergen Kasa, 1Password ya da Bitwarden\'da kayitli hesaplarda acilir');
  items[i] = { ...items[i], autofill: Boolean(on), autofillApprovedAt: on ? new Date().toISOString() : null, updatedAt: new Date().toISOString() }; save(items);
  try { require('../core/db').audit('user', on ? 'accounts:autofill_on' : 'accounts:autofill_off', items[i].site); } catch (e) {}
  return { ok: true, autofill: Boolean(on) };
}
function remove(id) {
  const items = list(); const left = items.filter(x => x.id !== id);
  if (left.length === items.length) throw err('ACCOUNT_NOT_FOUND', 'Hesap bulunamadi');
  save(left); return { ok: true, removed: id };
}

// Durum: eski parola, iki adimsiz hesap, yalniz SMS, sizintida gorulen parola, parola degisiminden sonra sizinti yasamis site
function findings(a, now = today()) {
  const f = [];
  const changed = parseDate(a.passwordChangedAt);
  if (!changed) f.push('password_age_unknown'); else if ((now - changed) / DAY > OLD_DAYS) f.push('password_old');
  if (a.twoFactor === 'none') f.push('no_2fa'); else if (a.twoFactor === 'sms') f.push('sms_2fa');
  if (a.passwordCheck && a.passwordCheck.pwnedCount > 0) f.push('password_pwned');
  const breaches = (a.siteCheck && a.siteCheck.breaches) || [];
  if (breaches.some(b => !changed || (parseDate(b.date) && parseDate(b.date) >= changed))) f.push('site_breached_after_change');
  return f;
}
const ADVICE = {
  password_pwned: 'Parola bilinen bir sizinti listesinde: hemen degistirin.',
  site_breached_after_change: 'Site, parolanizi son degistirdiginizden sonra sizinti yasamis: parolayi degistirin.',
  no_2fa: 'Iki adimli dogrulama acik degil.',
  sms_2fa: 'Iki adimli dogrulama yalniz SMS: dogrulayici uygulama ya da guvenlik anahtari daha guvenli.',
  password_old: 'Parola bir yildan eski.',
  password_age_unknown: 'Parolanin ne zaman degistigi bilinmiyor.',
};
const ORDER = Object.keys(ADVICE);
function status() {
  const items = list();
  const rows = items.map(a => ({ id: a.id, site: a.site, label: a.label, login: maskLogin(a.login), store: a.store, twoFactor: a.twoFactor, passwordChangedAt: a.passwordChangedAt, autofill: a.autofill === true, findings: findings(a) }));
  const count = k => rows.filter(r => r.findings.includes(k)).length;
  const urgent = rows.filter(r => r.findings.some(k => k === 'password_pwned' || k === 'site_breached_after_change'));
  return { version: VERSION, count: rows.length, summary: Object.fromEntries(ORDER.map(k => [k, count(k)])),
    urgent: urgent.map(r => ({ site: r.site, login: r.login, why: r.findings.filter(k => ADVICE[k]).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map(k => ADVICE[k]) })),
    rows, note: 'Parola saklanmaz. Sizinti kontrolleri yalniz Hesaplar sayfasindan (/accounts) sizin tiklamanizla yapilir.' };
}

// ---- Dis istekler (yalniz yerel HUD ucundan, kullanicinin tiklamasiyla)
async function pwnedRange(prefix, { fetchFn = globalThis.fetch } = {}) {
  const p = String(prefix || '').toUpperCase();
  if (!/^[0-9A-F]{5}$/.test(p)) throw err('ACCOUNT_PREFIX', 'Onek 5 onaltilik karakter olmali');
  const r = await fetchFn('https://api.pwnedpasswords.com/range/' + p, { headers: { 'Add-Padding': 'true', 'User-Agent': 'Mergen-OS' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw err('ACCOUNT_REMOTE', 'Sizinti servisi yanit vermedi (HTTP ' + r.status + ')');
  try { require('../core/egress-log').record('api', 'pwnedpasswords', 'pwned_prefix', 5); } catch (e) {}
  const text = await r.text();
  // Dolgu satirlari (sayi 0) atilir; yalniz sonek ve sayi doner
  return { prefix: p, suffixes: text.split(/\r?\n/).map(l => l.trim().split(':')).filter(x => /^[0-9A-F]{35}$/i.test(x[0]) && Number(x[1]) > 0).map(x => [x[0].toUpperCase(), Number(x[1])]) };
}
function recordPasswordCheck(id, pwnedCount) {
  const n = Math.max(0, Math.min(1e9, Math.floor(Number(pwnedCount) || 0)));
  const items = list(); const i = items.findIndex(x => x.id === id); if (i < 0) throw err('ACCOUNT_NOT_FOUND', 'Hesap bulunamadi');
  items[i] = { ...items[i], passwordCheck: { checkedAt: new Date().toISOString(), pwnedCount: n } }; save(items);
  return { ok: true, pwnedCount: n };
}
async function siteBreaches(id, { fetchFn = globalThis.fetch } = {}) {
  const items = list(); const i = items.findIndex(x => x.id === id); if (i < 0) throw err('ACCOUNT_NOT_FOUND', 'Hesap bulunamadi');
  const d = domainOf(items[i].site); if (!d) throw err('ACCOUNT_SITE', 'Gecersiz site');
  const r = await fetchFn('https://haveibeenpwned.com/api/v3/breaches?domain=' + encodeURIComponent(d), { headers: { 'User-Agent': 'Mergen-OS' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw err('ACCOUNT_REMOTE', 'Sizinti listesi yanit vermedi (HTTP ' + r.status + ')');
  try { require('../core/egress-log').record('api', 'haveibeenpwned', 'breach_domain', d.length); } catch (e) {}
  const arr = await r.json().catch(() => []);
  const breaches = (Array.isArray(arr) ? arr : []).slice(0, 20).map(b => ({ name: str(b.Title || b.Name, 80), date: /^\d{4}-\d{2}-\d{2}$/.test(String(b.BreachDate || '')) ? b.BreachDate : null, data: Array.isArray(b.DataClasses) ? b.DataClasses.slice(0, 8).map(x => str(x, 40)) : [] }));
  items[i] = { ...items[i], siteCheck: { checkedAt: new Date().toISOString(), breaches } }; save(items);
  return { ok: true, site: d, breaches, findings: findings(items[i]) };
}

const TOOL = {
  name: 'accounts', risk: 'internal',
  description: 'Hesap kasasi (1. asama, hesap takibi): kullanicinin hesaplarini PAROLASIZ izler: site, etiket, giris adi, parolanin nerede durdugu (store: 1password|bitwarden|browser|memory|paper|other), iki adimli dogrulama (twoFactor: none|app|sms|email|key), son parola degisimi (passwordChangedAt YYYY-AA-GG). status: eski parola, iki adimsiz ve sizintili hesaplar. ASLA parola isteme veya yazma; kullanici parola verirse kaydetme. Sizinti kontrolu bu aracla yapilamaz: kullaniciyi /accounts sayfasina yonlendir. managers: 1Password/Bitwarden komut satiri kurulu ve acik mi (yalniz durum; kasadan aktarma da /accounts sayfasinda kullanicinin tiklamasiyla).',
  parameters: { type: 'object', properties: {
    action: { type: 'string', enum: ['status', 'add', 'update', 'remove', 'managers'] }, id: { type: 'string' },
    item: { type: 'object', description: 'site, label, login, store, twoFactor, passwordChangedAt, note (parola alani YOK)' } } },
  run: (a = {}) => {
    const act = a.action || 'status';
    const masked = r => r && r.account ? { ...r, account: { ...r.account, login: maskLogin(r.account.login) } } : r;
    if (act === 'add') return masked(add(a.item || {}));
    if (act === 'update') return masked(update(String(a.id || ''), a.item || {}));
    if (act === 'remove') return remove(String(a.id || ''));
    if (act === 'managers') return require('./password-managers').status();
    return status();
  },
};

module.exports = { VERSION, STORES, TWO_FA, TOOL, list, add, update, remove, setAutofill, status, findings, domainOf, maskLogin, pwnedRange, recordPasswordCheck, siteBreaches };
