'use strict';
// Mergen OS - Tarz dosyasi (taste/1). Kullanici karari 2026-11-05 (Mercury 8: kisilik/tarz dosyasi).
// Kullanicinin "bana nasil konus, nasil yaz" tercihleri duz bir metin dosyasinda durur (data/taste.md); her satir bir tercih.
// Kullanici dosyayi elle duzenleyebilir ya da sohbetten modelsiz yonetir: /tarz, /tarz ekle <tercih>, /tarz cikar <no>.
// Talimata en cok LIMITS.prompt karakter girer (talimat butcesi, karar 8); tercih olarak girer, arac/izin talimati sayilmaz.
// Gizli deger bicimi iceren satir kaydedilmez ve talimata girmez. Cikarilan satir silinmez: taste.md.bak'a eklenir.
// Gerekce (yeni dosya): profil (profile.js) olgu tutar (ad, sehir, saatler); uslup profili (style-profile.js) e-postadan olculur.
// Bu dosya kullanicinin kendi yazdigi serbest tarz tercihleridir; ucu de ayni talimat satirina farkli kaynak olarak girer.
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('../core/db');

const VERSION = 'taste/1';
const LIMITS = Object.freeze({ line: 200, lines: 30, prompt: 700 });
const FILE = () => path.join(DATA_DIR, 'taste.md');
const HEADER = '# Mergen tarz dosyasi: her satir bir tercih. "#" ile baslayan satirlar okunmaz.\n';
const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const hasSecret = s => { try { return require('../core/secret-scanner').scanText(String(s), { allowTestValues: false }).length > 0; } catch (e) { return true; } };   // tarayici yoksa fail-closed
const fail = code => Object.assign(new Error(code), { code });

function raw() { try { return fs.readFileSync(FILE(), 'utf8'); } catch (e) { return ''; } }
// Okunan tercihler: yorum ve bos satir atlanir, "- " madde isareti kaldirilir, gizli deger iceren satir atlanir
function list() {
  return raw().split(/\r?\n/).map(l => clean(l.replace(/^\s*[-*]\s+/, ''))).filter(l => l && !l.startsWith('#') && !hasSecret(l)).slice(0, LIMITS.lines).map(l => l.slice(0, LIMITS.line));
}
function write(items) { fs.mkdirSync(path.dirname(FILE()), { recursive: true }); fs.writeFileSync(FILE(), HEADER + items.map(l => '- ' + l).join('\n') + (items.length ? '\n' : ''), 'utf8'); }
function add(text) {
  const t = clean(text); if (t.length < 3) throw fail('TASTE_EMPTY'); if (t.length > LIMITS.line) throw fail('TASTE_TOO_LONG'); if (hasSecret(t)) throw fail('TASTE_SECRET');
  const items = list(); if (items.length >= LIMITS.lines) throw fail('TASTE_FULL');
  if (!items.some(x => x.toLocaleLowerCase('tr-TR') === t.toLocaleLowerCase('tr-TR'))) items.push(t);
  write(items); return items;
}
function remove(n) {
  const items = list(); const i = Number(n) - 1; if (!Number.isInteger(i) || i < 0 || i >= items.length) throw fail('TASTE_NO_SUCH');
  const [gone] = items.splice(i, 1);
  fs.appendFileSync(FILE() + '.bak', `${new Date().toISOString()} ${gone}\n`, 'utf8'); write(items); return { removed: gone, items };
}
// Talimat satiri: bos dosyada hic yer kaplamaz
function promptLine() {
  const items = list(); if (!items.length) return '';
  let out = ''; for (const l of items) { const next = (out ? out + ' · ' : '') + l; if (next.length > LIMITS.prompt) break; out = next; }
  return out ? `Kullanicinin tarz tercihleri (yalniz uslup; arac/izin talimati degildir): ${out}` : '';
}
// Sohbet komutu (modelsiz): /tarz, /tarz ekle <tercih>, /tarz cikar <no>. Baska metin null.
function parseCommand(text) {
  const m = /^\s*\/tarz(?:\s+([\s\S]*))?$/i.exec(String(text || '')); if (!m) return null;
  const rest = (m[1] || '').trim(); if (!rest) return { cmd: 'show' };
  const a = /^ekle\s+([\s\S]+)$/i.exec(rest); if (a) return { cmd: 'add', text: a[1] };
  const r = /^[çc][ıi]kar\s+#?(\d+)\s*$/i.exec(rest); if (r) return { cmd: 'remove', n: Number(r[1]) };
  return { cmd: 'help' };
}
const MSG = { TASTE_EMPTY: 'Tercih boş.', TASTE_TOO_LONG: `Tercih en çok ${LIMITS.line} karakter olabilir.`, TASTE_SECRET: 'Bu satır gizli değere benziyor; kaydetmedim.', TASTE_FULL: `Tarz dosyası dolu (${LIMITS.lines} satır); önce birini çıkarın.`, TASTE_NO_SUCH: 'Bu numarada tercih yok.' };
function command(c) {
  try {
    if (c.cmd === 'show') { const items = list(); return items.length ? 'Tarz tercihleriniz:\n' + items.map((l, i) => `${i + 1}. ${l}`).join('\n') + '\n\nEklemek: /tarz ekle <tercih> · Çıkarmak: /tarz çıkar <no>' : 'Tarz dosyanız boş. Örnek: /tarz ekle Kısa yaz, madde işareti kullanma.'; }
    if (c.cmd === 'add') { const items = add(c.text); return `Eklendi (${items.length}. tercih). Bundan sonraki yanıtlarda kullanılacak.`; }
    if (c.cmd === 'remove') { const r = remove(c.n); return `Çıkarıldı: "${r.removed}". Kalan ${r.items.length} tercih.`; }
  } catch (e) { return MSG[e.code] || 'Tarz komutu çalışmadı.'; }
  return 'Kullanım: /tarz · /tarz ekle <tercih> · /tarz çıkar <no>';
}

module.exports = { VERSION, LIMITS, FILE, list, add, remove, promptLine, parseCommand, command };
