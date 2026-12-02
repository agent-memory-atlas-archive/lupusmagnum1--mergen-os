'use strict';
// Mergen OS - Tarayicidan Mergen Kasa'ya parola aktarma (browser-import/1). Kullanici karari 2026-10-31:
// "bu yeni ozellik sayilmaz, kasa ozelliginin eksigini kapatiyoruz" (dondurma icinde kasanin tamamlanmasi).
// Kurallar:
//   - Tarayicinin sifreli parola deposu (Chrome/Edge DPAPI + app-bound sifreleme, Firefox key4.db) ASLA dogrudan cozulmez:
//     bu parola calan zararli yazilimlarin yontemidir, Windows guvenlik sinirini asar. Yalniz kullanicinin tarayicinin kendi
//     "Parolalari disa aktar" dugmesiyle (tarayici Windows Hello / parola sorar) aldigi CSV okunur.
//   - Uclar yalniz yerel HUD'dan (local: true); arac, model, zamanlayici, Telegram, uzak oturum cagiramaz. Arac kaydi yok.
//   - Parola istemciye, dil modeline, gunluge gitmez. On izlemede yalniz site, giris adi ve durum doner; parolalar
//     sunucu belleginde kisa omurlu bir oturumda (10 dk) durur, aktarim ya da vazgecince birakilir.
//   - CSV yalniz bilinen klasorlerin (Indirilenler, Masaustu, Belgeler) ust duzeyinde bilinen adla aranir ya da HUD'dan
//     icerik olarak gelir. Rastgele yol okunmaz.
//   - Aktarimdan sonra CSV yalniz kullanicinin tiklamasiyla Geri Donusum Kutusu'na atilir (kalici silme yok).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VERSION = 'browser-import/1';
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 10000;
const SESSION_MS = 10 * 60 * 1000;
// Chrome/Edge/Brave/Opera/Vivaldi: "<Tarayici> Passwords.csv" (Turkce: "... Şifreleri.csv"), Firefox: "logins.csv"
const KNOWN = /^(?:(?:google )?chrome|microsoft edge|edge|brave|opera(?: gx)?|vivaldi|firefox)?[ _-]?(?:passwords?|şifreleri|sifreleri|parolaları|parolalari|şifreler|parolalar)(?: ?\(\d+\))?\.csv$|^logins(?: ?\(\d+\))?\.csv$/i;
const BROWSER = [[/edge/i, 'Edge'], [/brave/i, 'Brave'], [/opera/i, 'Opera'], [/vivaldi/i, 'Vivaldi'], [/firefox|^logins/i, 'Firefox'], [/chrome|passwords|şifre|sifre|parola/i, 'Chrome']];
const COLS = { site: ['url', 'login_uri', 'website', 'origin', 'web site'], login: ['username', 'login_username', 'user', 'login', 'email'], password: ['password', 'login_password'], label: ['name', 'title'] };

const err = (code, msg) => Object.assign(new Error(msg || code), { code });
const sessions = new Map();
let dirsOverride = null; let recycler = null;
function useDirs(d) { dirsOverride = d || null; }
function useRecycler(fn) { recycler = fn || null; }
function dirs() {
  if (dirsOverride) return dirsOverride;
  const P = require('../core/paths');
  return ['Downloads', 'Desktop', 'Documents'].map(k => ({ kind: k, dir: P.userFolder(k) }));
}
const fileId = p => crypto.createHash('sha256').update(path.resolve(p).toLowerCase()).digest('hex').slice(0, 16);
const browserOf = name => (BROWSER.find(([re]) => re.test(name)) || [, 'Tarayıcı'])[1];

// RFC 4180: tirnakli alan, "" kacisi, alan icinde satir sonu; BOM ve CRLF
function parseCsv(text) {
  const s = String(text || '').replace(/^﻿/, ''); const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x !== '')) rows.push(row); row = []; if (rows.length > MAX_ROWS + 1) break; }
    else f += c;
  }
  row.push(f); if (row.some(x => x !== '')) rows.push(row);
  return rows;
}

// CSV -> kayitlar. Parola alani olmayan dosya parola disa aktarimi sayilmaz.
function toEntries(text) {
  const rows = parseCsv(text); if (rows.length < 1) throw err('BI_EMPTY', 'Dosya boş');
  const head = rows[0].map(h => h.trim().toLowerCase());
  const col = k => head.findIndex(h => COLS[k].includes(h));
  const ix = { site: col('site'), login: col('login'), password: col('password'), label: col('label') };
  if (ix.site < 0 || ix.password < 0) throw err('BI_FORMAT', 'Bu dosya tarayıcı parola dışa aktarımına benzemiyor (adres ve parola sütunu yok)');
  if (rows.length - 1 > MAX_ROWS) throw err('BI_TOO_MANY', 'En çok ' + MAX_ROWS + ' kayıt aktarılabilir');
  const domainOf = require('./accounts').domainOf; const seen = new Map(); const out = [];
  rows.slice(1).forEach((r, n) => {
    const raw = String(r[ix.site] || '').trim(); const password = String(r[ix.password] || '');
    const login = ix.login >= 0 ? String(r[ix.login] || '').trim().slice(0, 120) : '';
    const site = /^https?:\/\//i.test(raw) || !/^[a-z][a-z0-9+.-]*:/i.test(raw) ? domainOf(raw) : '';
    const label = (ix.label >= 0 ? String(r[ix.label] || '').trim() : '') || site;
    const e = { i: n, site, login, label: label.slice(0, 80), password, reason: '' };
    if (!site) e.reason = /^android:/i.test(raw) ? 'uygulama kaydı (web sitesi değil)' : 'geçersiz adres';
    else if (!password) e.reason = 'parola boş';
    if (!e.reason) { const k = site + '\n' + login; if (seen.has(k)) out[seen.get(k)].reason = 'dosyada yinelenen (sonraki kullanılır)'; seen.set(k, out.length); }
    out.push(e);
  });
  return out;
}

function findExports() {
  const found = [];
  for (const { kind, dir } of dirs()) {
    let names = []; try { names = fs.readdirSync(dir); } catch (e) { continue; }
    for (const name of names) {
      if (!KNOWN.test(name)) continue;
      const p = path.join(dir, name); let st; try { st = fs.statSync(p); } catch (e) { continue; }
      if (!st.isFile() || st.size > MAX_BYTES) continue;
      found.push({ id: fileId(p), name, folder: kind, browser: browserOf(name), size: st.size, modified: st.mtime.toISOString(), _path: p });
    }
  }
  return found.sort((a, b) => b.modified.localeCompare(a.modified));
}
const publicFile = f => { const { _path, ...rest } = f; return rest; };
function listExports() { return { version: VERSION, files: findExports().map(publicFile) }; }

function sweep() { const now = Date.now(); for (const [t, s] of sessions) if (s.expires < now) sessions.delete(t); }

// On izleme: kasa acik olmali (karsilastirma ve aktarim icin). Donuste parola yok.
function preview({ fileId: id, text, name } = {}) {
  sweep();
  const vault = require('./local-vault');
  if (!vault.isUnlocked()) throw err('VAULT_LOCKED', 'Önce Mergen Kasa\'nın kilidini açın');
  let src = null, body;
  if (id) {
    src = findExports().find(f => f.id === String(id)); if (!src) throw err('BI_NOT_FOUND', 'Dosya bulunamadı; yeniden tarayın');
    body = fs.readFileSync(src._path, 'utf8');
  } else {
    body = String(text || ''); if (!body) throw err('BI_EMPTY', 'Dosya seçilmedi');
    if (Buffer.byteLength(body) > MAX_BYTES) throw err('BI_TOO_BIG', 'Dosya çok büyük');
  }
  const entries = toEntries(body); body = null;
  const rows = entries.map(e => ({ i: e.i, site: e.site, login: e.login, label: e.label, status: e.reason ? 'skip' : vault.compareItem(e.site, e.login, e.password), reason: e.reason }));
  const token = crypto.randomBytes(16).toString('hex');
  sessions.set(token, { entries, rows, file: src, expires: Date.now() + SESSION_MS });
  const counts = ['new', 'changed', 'same', 'skip'].reduce((o, k) => (o[k] = rows.filter(r => r.status === k).length, o), {});
  return { version: VERSION, token, source: src ? publicFile(src) : { name: String(name || 'yüklenen dosya').slice(0, 120), browser: browserOf(String(name || '')) }, total: rows.length, counts, rows };
}

// Aktarim: yalniz secilen ve aktarilabilir (yeni / degismis) kayitlar; oturum her durumda birakilir
function importSelected(token, ids = []) {
  sweep();
  const s = sessions.get(String(token || '')); if (!s) throw err('BI_SESSION', 'Ön izleme süresi doldu; dosyayı yeniden açın');
  const want = new Set((Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger));
  if (!want.size) throw err('BI_NOTHING', 'Seçili kayıt yok');
  const ok = new Set(s.rows.filter(r => r.status === 'new' || r.status === 'changed').map(r => r.i));
  const pick = s.entries.filter(e => want.has(e.i) && ok.has(e.i));
  sessions.delete(String(token));
  const r = require('./local-vault').addItems(pick.map(e => ({ site: e.site, login: e.login, label: e.label, password: e.password })));
  try { require('../core/db').audit('user', 'vault:browser_import', `${s.file ? s.file.browser : 'yuklenen'}: ${r.added} yeni, ${r.updated} guncel`, true); } catch (e) {}
  return { ok: true, added: r.added, updated: r.updated, skipped: r.skipped, file: s.file ? publicFile(s.file) : null };
}

function discard(token) { sessions.delete(String(token || '')); return { ok: true }; }

// Disa aktarilan CSV parolalari duz metin tutar: kullanicinin tiklamasiyla Geri Donusum Kutusu'na (kalici silme yok)
async function recycleExport(id) {
  const f = findExports().find(x => x.id === String(id || '')); if (!f) throw err('BI_NOT_FOUND', 'Dosya bulunamadı');
  const fn = recycler || require('./self-heal').recycleOne;
  const ok = await fn(f._path);
  try { require('../core/db').audit('user', 'vault:browser_export_recycle', `${f.name}: ${ok ? 'geri donusum kutusunda' : 'atilamadi'}`, ok); } catch (e) {}
  if (!ok) throw err('BI_RECYCLE', 'Dosya Geri Dönüşüm Kutusu\'na atılamadı; elle silin: ' + f.folder + ' → ' + f.name);
  return { ok: true, recycled: f.name, note: 'Geri Dönüşüm Kutusu\'nda; oradan da boşaltmanız önerilir.' };
}

module.exports = { VERSION, KNOWN, parseCsv, toEntries, listExports, preview, importSelected, discard, recycleExport, useDirs, useRecycler };
