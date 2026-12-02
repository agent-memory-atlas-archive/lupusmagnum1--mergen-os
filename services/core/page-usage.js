'use strict';
// Mergen OS - Sayfa kullanim sayaci (page-usage/1; docs/AYARLAR-SADELESTIRME-PLANI.md A4, olcme parcasi).
// Amac: System Hub'i tahminle degil gercek kullanima gore sadelestirmek. Yalniz BU bilgisayarda, yalniz sayi tutar:
// gun -> sayfa adi -> acilma sayisi; ust kutudaki ayar eslesmeleri de ayar kimligiyle sayilir. Icerik, adres parametresi,
// kullanici metni, IP veya oturum bilgisi TUTULMAZ; disari gonderilmez. 60 gunden eski gunler silinir. Yeni tablo yok (ops_state).

const VERSION = 'page-usage/1';
const KEY = 'pageUsage';
const KEEP_DAYS = 60;
const PAGE_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const SETTING_RE = /^[a-z]+\.[a-z0-9_]{1,40}$/;
const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

function dbStore() {
  const { db } = require('./db'); try { db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); } catch (e) {}
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } },
    put: v => { try { db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)); } catch (e) {} } };   // test modunda salt-okunur DB: sessizce gecer
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }

// Gun kaydi: { pages: {ad: n}, settings: {kimlik: n} }. Bilinmeyen bicimdeki ad sayilmaz.
function bump(kind, name, now = new Date()) {
  const re = kind === 'settings' ? SETTING_RE : PAGE_RE; name = String(name || '').toLowerCase(); if (!re.test(name)) return false;
  const all = S().get(); const d = dayOf(now); const day = all[d] || (all[d] = { pages: {}, settings: {} }); const bag = day[kind] || (day[kind] = {});
  bag[name] = (bag[name] || 0) + 1;
  const cut = dayOf(new Date(now.getTime() - KEEP_DAYS * 864e5)); for (const k of Object.keys(all)) if (k < cut) delete all[k];
  S().put(all); return true;
}
// HUD sunucusundaki dosya yolundan sayfa adi: /apps/hud/permissions.html -> 'permissions'. Gomulu (?embed=1) acilis da sayilir.
function hitFile(filePath) { try { const base = require('path').basename(String(filePath || '')); if (!/\.html$/i.test(base)) return false; return bump('pages', base.replace(/\.html$/i, '')); } catch (e) { return false; } }
const hitSetting = id => { try { return bump('settings', id); } catch (e) { return false; } };

// Rapor: son N gunde sayfa ve ayar toplamlari; hic acilmayan HUD sayfalari (klasordeki .html listesiyle)
function report({ days = 7, now = new Date(), pagesOnDisk = null } = {}) {
  const all = S().get(); const cut = dayOf(new Date(now.getTime() - (days - 1) * 864e5)); const pages = {}, settings = {}; let activeDays = 0;
  for (const [d, rec] of Object.entries(all)) { if (d < cut) continue; activeDays++;
    for (const [k, n] of Object.entries(rec.pages || {})) pages[k] = (pages[k] || 0) + n; for (const [k, n] of Object.entries(rec.settings || {})) settings[k] = (settings[k] || 0) + n; }
  const sort = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  let disk = pagesOnDisk; if (!disk) { try { const fs = require('fs'); disk = fs.readdirSync(require('path').resolve(__dirname, '..', '..', 'apps', 'hud')).filter(f => /\.html$/.test(f)).map(f => f.replace(/\.html$/, '')); } catch (e) { disk = []; } }
  const firstDay = Object.keys(all).sort()[0] || null;
  return { version: VERSION, days, activeDays, since: firstDay, pages: sort(pages), settings: sort(settings), neverOpened: disk.filter(p => p !== 'index' && !pages[p]).sort(), localOnly: true };
}

module.exports = { VERSION, KEY, KEEP_DAYS, bump, hitFile, hitSetting, report, useStore };
