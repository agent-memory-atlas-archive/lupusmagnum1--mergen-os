'use strict';
// Mergen OS - Ay sonu fatura paketi (invoice-pack/1). Kullanici karari 2026-10-23 (4. oneri listesi 3).
// Ayin faturalarini (Indirilenler, Belgeler, Masaustu; adinda fatura/invoice/makbuz/receipt/dekont/e-arsiv gecen pdf/xml/goruntu) ve
// abonelik listesindeki o ayin odemelerini bulur; "Belgeler\Mergen Faturalar\YYYY-AA" klasorune KOPYALAYIP ozet tablo (CSV) yazan hazir
// bir plan dondurur. Plan tek onayla calisir (plan_run; file_change kopya + yazma, yedekli ve geri alinabilir); kendi basina hicbir
// dosyaya dokunmaz. Muhasebeciye gonderme ayrica ve birebir onayli. E-posta ekleri indirilmez (yalniz diskteki dosyalar).
// Dosya icerigi okunmaz; yalniz ad, boyut, tarih. Yasak klasorler files.js kuraliyla atlanir.
// Gerekce (yeni dosya): tarama + plan uretimi; arac yeni ad almaz (life_tracker action 'invoices').
const fs = require('fs');
const os = require('os');
const path = require('path');

const VERSION = 'invoice-pack/1';
const LIMITS = Object.freeze({ files: 7, depth: 2, perDir: 400 });
const NAME = /fatura|invoice|makbuz|receipt|dekont|e-?ar[sş]iv|e-?fatura|bill(?!board)/i;
const EXT = /\.(pdf|xml|png|jpe?g|html?)$/i;
const pad = n => String(n).padStart(2, '0');
const monthOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const roots = () => ['Downloads', 'Documents', 'Desktop'].map(d => require('../core/paths').userFolder(d));

function walk(dir, depth, out, month, skip) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }).slice(0, LIMITS.perDir); } catch (e) { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth > 0 && !e.name.startsWith('.') && !skip(p)) walk(p, depth - 1, out, month, skip); continue; }
    if (!e.isFile() || !EXT.test(e.name) || !NAME.test(e.name)) continue;
    let st; try { st = fs.statSync(p); } catch (x) { continue; }
    if (monthOf(st.mtime) === month) out.push({ path: p, name: e.name, size: st.size, date: st.mtime.toISOString().slice(0, 10) });
  }
}

// Ayin faturalari + plan. month: YYYY-MM (varsayilan bu ay; ayin ilk 5 gunundeyse gecen ay)
function find({ month = null, now = new Date(), dirs = null } = {}) {
  const m = /^\d{4}-\d{2}$/.test(String(month || '')) ? month : monthOf(now.getDate() <= 5 ? new Date(now.getFullYear(), now.getMonth() - 1, 15) : now);
  const target = path.join(require('../core/paths').userFolder('Documents'), 'Mergen Faturalar', m);
  const skip = p => { try { return !!require('./files').denied(p, 'read'); } catch (e) { return true; } };   // yasak klasorler (kasa, .ssh, parola yoneticisi)
  const files = []; for (const d of dirs || roots()) walk(d, LIMITS.depth, files, m, skip);
  const uniq = [...new Map(files.filter(f => !f.path.startsWith(target)).map(f => [f.name.toLowerCase() + f.size, f])).values()].sort((a, b) => a.date.localeCompare(b.date));
  let subs = []; try { subs = require('./life-trackers').list('subscriptions').filter(s => s.amount != null && (String(s.nextDate || '').startsWith(m) || s.cycle === 'monthly')).map(s => ({ name: s.name, amount: s.amount, currency: s.currency || 'TRY' })); } catch (e) {}
  const csv = ['tur;ad;tarih;tutar;para birimi'].concat(uniq.map(f => `dosya;${f.name.replace(/;/g, ',')};${f.date};;`), subs.map(s => `abonelik;${String(s.name).replace(/;/g, ',')};;${s.amount};${s.currency}`)).join('\n');
  const take = uniq.slice(0, LIMITS.files);
  const steps = take.map(f => ({ tool: 'file_change', args: { action: 'copy', from: f.path, to: path.join(target, f.name) }, why: 'faturayı pakete kopyala' }))
    .concat([{ tool: 'file_change', args: { action: 'write', path: path.join(target, 'ozet.csv'), content: csv, overwrite: true }, why: 'özet tablo' }]);
  return { version: VERSION, month: m, target, files: uniq.map(f => ({ name: f.name, date: f.date, kb: Math.round(f.size / 1024) })), subscriptions: subs,
    more: Math.max(0, uniq.length - take.length), plan: uniq.length || subs.length ? { title: `${m} fatura paketi`, steps } : null,
    note: (uniq.length || subs.length ? 'Paketi kurmak için bu planı plan_run ile tek onaya sunun (kopyalar; asıl dosyalar yerinde kalır).' : 'Bu ay için diskte fatura dosyası bulunamadı.') +
      (uniq.length > take.length ? ` ${uniq.length - take.length} dosya tek planı aşıyor; kalanlar için ikinci plan.` : '') + ' E-posta ekleri indirilmez; muhasebeciye gönderme ayrıca onaylı.' };
}

function cards({ now = new Date() } = {}) {
  const d = now.getDate(), last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  if (!(d >= last - 1 || d <= 3)) return [];
  let r; try { r = find({ now }); } catch (e) { return []; } if (!r.plan || r.files.length < 2) return [];
  return [{ id: 'invoices:' + r.month, kind: 'invoice_pack', priority: 3, title: `${r.month} faturaları: ${r.files.length} dosya`, detail: `Belgeler\\Mergen Faturalar\\${r.month} klasörüne kopyalayıp özet tablo çıkarabilirim; asıl dosyalar yerinde kalır.`,
    action: { type: 'ask', prompt: `life_tracker action=invoices ile ${r.month} fatura paketini hazırla ve dönen planı plan_run ile tek onayıma sun.`, label: 'Paketi hazırla' } }];
}

module.exports = { VERSION, LIMITS, NAME, find, cards };
