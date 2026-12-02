// Mergen OS - Disari cikan veri sayaci (egress-log/1). "Bugun bilgisayarimdan ne cikti" dokumu icin gunluk sayaclar.
// Yalniz SAYAC tutar: hedef (servis adi), veri turu ve yaklasik boyut. Icerik, sorgu metni, adres ya da anahtar KAYDEDILMEZ.
// Kayit: ops_state 'egress:<gun>' (yeni tablo yok); 35 gunden eski gunler okunurken atlanir. Hata yutulur: sayac asil isi bozamaz.
'use strict';
const VERSION = 'egress-log/1';
// Veri turleri: kullaniciya gosterilen kisa aciklamalar
const KINDS = Object.freeze({ chat: 'sohbet ve arac baglami (model cagrisi)', screen_text: 'ekrandan yerelde okunan metin', search_query: 'arama sorgusu', page_fetch: 'sayfa adresi (icerik indirildi)', place_name: 'sehir adi (hava durumu)', news_feed: 'haber kaynagi istegi (veri gonderilmez)', update_check: 'paket adi ve surumu (guncelleme denetimi)', voice_local: 'yerel ses (disari cikmaz)', pwned_prefix: 'parola ozetinin ilk 5 karakteri (sizinti kontrolu)', breach_domain: 'site alan adi (sizinti listesi)', image_prompt: 'gorsel tarifi (bulut gorseli, yalniz sahne tarifi)', fx_rates: 'doviz kuru dosyasi istegi (veri gonderilmez)' });
const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function dbStore() { const { db } = require('./db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }, put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)) }; }
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
const clean = (s, n) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9._:-]/g, '').slice(0, n);
// channel: 'llm' | 'web' | 'api'; dest: servis adi (ornek gemini, duckduckgo, open-meteo); kind: KINDS anahtari; size: yaklasik karakter sayisi
function record(channel, dest, kind, size = 0, { now = new Date() } = {}) {
  try { const k = 'egress:' + dayOf(now); const cur = S().get(k) || {}; const id = clean(channel, 12) + '|' + clean(dest, 40) + '|' + (KINDS[kind] ? kind : 'other'); const e = cur[id] || { n: 0, chars: 0 };
    e.n++; e.chars += Math.max(0, Math.min(1e7, Number(size) || 0)); cur[id] = e; if (Object.keys(cur).length <= 200) S().put(k, cur); return true; } catch (e) { return false; }
}
function day(d = dayOf()) { const cur = (/^\d{4}-\d{2}-\d{2}$/.test(d) && S().get('egress:' + d)) || {};
  const rows = Object.entries(cur).map(([id, e]) => { const [channel, dest, kind] = id.split('|'); return { channel, dest, kind, what: KINDS[kind] || 'diger', requests: e.n, approxChars: e.chars }; }).sort((a, b) => b.requests - a.requests);
  return { version: VERSION, day: d, total: rows.reduce((a, r) => a + r.requests, 0), rows, note: 'Counts only: no content, query text, addresses or keys are stored. Local voice, local OCR and local image generation never leave this computer.' }; }
module.exports = { VERSION, KINDS, record, day, useStore };
