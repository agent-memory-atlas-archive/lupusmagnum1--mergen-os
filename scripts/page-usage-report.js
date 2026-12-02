#!/usr/bin/env node
// Mergen OS - Sayfa kullanim raporu (page-usage/1; plan A4). Canli DB'yi SALT-OKUNUR acar (MERGEN_TEST_MODE=1), hicbir sey yazmaz.
// Kullanim: node scripts/page-usage-report.js [gun]   (varsayilan 7, en cok 60)
process.env.MERGEN_TEST_MODE = '1';
const days = Math.min(60, Math.max(1, Number(process.argv[2]) || 7));
const r = require('../services/core/page-usage').report({ days });
console.log(`Sayfa kullanimi - son ${r.days} gun (kayitli gun: ${r.activeDays}, ilk kayit: ${r.since || 'yok'})`);
console.log('\nSayfalar:'); for (const p of r.pages) console.log(String(p.count).padStart(5) + '  ' + p.name);
console.log('\nUst kutudan ayarlar:'); for (const s of r.settings) console.log(String(s.count).padStart(5) + '  ' + s.name);
console.log('\nHic acilmayan sayfalar (' + r.neverOpened.length + '): ' + r.neverOpened.join(', '));
