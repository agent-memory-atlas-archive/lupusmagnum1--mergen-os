// Mergen OS - Dijital temizlik taramasi (digital-declutter/2). 2026-10-23: eski surum diske hic bakmadan sabit "1,25 GB kurulum
// dosyasi, 65 WhatsApp medyasi" donuyordu. Simdi Indirilenler, Masaustu ve Resimler\Ekran Goruntuleri klasorlerini GERCEKTEN tarar.
// Salt-okunur: hicbir dosyayi silmez/tasimaz. Temizlik yalniz file_delete ile (Geri Donusum Kutusu, her seferinde onay) yapilir.
// Yasak klasorler (kasa, parola yoneticisi, .ssh...) files.js kurali ile atlanir. Icerik okunmaz; yalniz ad, boyut, tarih.
// Kopya tespiti: once boyut, sonra yalniz ayni boyuttakiler icin ilk 64 KB + son 64 KB ozeti (tam dosya okunmaz).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const LIMITS = Object.freeze({ maxFiles: 20000, maxDepth: 3, oldDays: 30, bigMB: 500, listTop: 10 });
const INSTALLER = /\.(exe|msi|msix|appx|dmg|iso|zip|7z|rar)$/i;
const SHOT = /^(screenshot|ekran görüntüsü|ekran goruntusu|screen shot|capture|snip)/i;

function roots() {
  const U = require('../core/paths').userFolder;
  return [['İndirilenler', U('Downloads')], ['Masaüstü', U('Desktop')], ['Ekran görüntüleri', path.join(U('Pictures'), 'Screenshots')]]
    .filter(([, p]) => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } });
}

function walk(dir, depth, out, denied) {
  if (out.length >= LIMITS.maxFiles || depth > LIMITS.maxDepth) return;
  let entries = []; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of entries) {
    if (out.length >= LIMITS.maxFiles) return;
    const p = path.join(dir, e.name);
    if (denied(p)) continue;
    if (e.isDirectory()) walk(p, depth + 1, out, denied);
    else if (e.isFile()) { try { const s = fs.statSync(p); out.push({ path: p, name: e.name, size: s.size, mtime: s.mtimeMs }); } catch (x) {} }
  }
}

function headTailHash(p, size) {
  const fd = fs.openSync(p, 'r'); const n = 65536; const h = crypto.createHash('sha1');
  try { const a = Buffer.alloc(Math.min(n, size)); fs.readSync(fd, a, 0, a.length, 0); h.update(a);
    if (size > n) { const b = Buffer.alloc(Math.min(n, size - n)); fs.readSync(fd, b, 0, b.length, size - b.length); h.update(b); } }
  finally { fs.closeSync(fd); }
  return h.update(String(size)).digest('hex');
}

const MB = b => Math.round(b / 1048576 * 10) / 10;
function scan({ dirs = null, now = Date.now() } = {}) {
  let denied = () => false; try { const F = require('./files'); if (typeof F.denied === 'function') denied = p => !!F.denied(p, 'read'); } catch (e) {}
  const list = dirs || roots(); const files = [];
  for (const [, p] of list) walk(p, 0, files, denied);
  const old = now - LIMITS.oldDays * 86400000;
  const pick = (arr, label, why) => ({ category: label, why, count: arr.length, sizeMB: MB(arr.reduce((a, f) => a + f.size, 0)),
    top: arr.sort((a, b) => b.size - a.size).slice(0, LIMITS.listTop).map(f => ({ path: f.path, sizeMB: MB(f.size), modified: new Date(f.mtime).toISOString().slice(0, 10) })) });
  const installers = files.filter(f => INSTALLER.test(f.name) && f.mtime < old);
  const shots = files.filter(f => SHOT.test(f.name) && f.mtime < old);
  const big = files.filter(f => f.size >= LIMITS.bigMB * 1048576);
  // Kopyalar: ayni boyut + ayni bas/son ozeti; her grupta en eskisi "asil" sayilir, digerleri aday
  const bySize = new Map(); for (const f of files) if (f.size > 1024) { const k = f.size; bySize.set(k, (bySize.get(k) || []).concat(f)); }
  const dupes = [];
  for (const group of bySize.values()) if (group.length > 1) {
    const byHash = new Map(); for (const f of group) { try { const h = headTailHash(f.path, f.size); byHash.set(h, (byHash.get(h) || []).concat(f)); } catch (e) {} }
    for (const g of byHash.values()) if (g.length > 1) { g.sort((a, b) => a.mtime - b.mtime); dupes.push(...g.slice(1)); }
  }
  const categories = [
    pick(installers, 'Eski kurulum/arşiv dosyaları', `${LIMITS.oldDays} günden eski .exe/.msi/.zip/.iso`),
    pick(shots, 'Eski ekran görüntüleri', `${LIMITS.oldDays} günden eski`),
    pick(dupes, 'Kopya dosyalar', 'Aynı boyut ve içerik özeti; en eski kopya korunur'),
    pick(big, 'Büyük dosyalar', `${LIMITS.bigMB} MB ve üstü (yalnız bilgi)`),
  ].filter(c => c.count);
  const reclaim = new Set([...installers, ...shots, ...dupes].map(f => f.path));
  const reclaimMB = MB(files.filter(f => reclaim.has(f.path)).reduce((a, f) => a + f.size, 0));
  const out = { at: new Date(now).toISOString(), scanned: files.length, truncated: files.length >= LIMITS.maxFiles, folders: list.map(([l]) => l), reclaimableMB: reclaimMB, categories,
    note: 'Hiçbir dosya silinmedi. Silmek isterseniz dosya adını söyleyin; Geri Dönüşüm Kutusu\'na atılır ve her seferinde onay istenir.' };
  try { require('../core/db').audit('mergen', 'declutter:scan', `${files.length} dosya, ${reclaimMB} MB aday`); } catch (e) {}
  return out;
}

// Indirilenler duzenleyici (4. liste 8, 2026-10-23): Indirilenler'in KOK klasorundeki 2 gunden eski dosyalari turune gore alt klasore
// (Belgeler, Gorseller, Videolar, Ses, Arsivler, Kurulumlar) TASIYAN hazir bir plan dondurur; kendi basina hicbir dosyaya dokunmaz.
// Plan tek onayla calisir (plan_run; file_change move yedekli, undo_last geri alir); en cok 8 tasima, kalani sonraki plan.
const KINDS = [
  ['Belgeler', /\.(pdf|docx?|xlsx?|pptx?|odt|ods|txt|md|csv|rtf)$/i],
  ['Görseller', /\.(png|jpe?g|gif|webp|heic|svg|bmp)$/i],
  ['Videolar', /\.(mp4|mkv|mov|avi|webm)$/i],
  ['Ses', /\.(mp3|wav|flac|m4a|ogg)$/i],
  ['Arşivler', /\.(zip|7z|rar|tar|gz)$/i],
  ['Kurulumlar', /\.(exe|msi|msix|appx|iso)$/i],
  ['Kod Dosyaları', /\.(js|ts|py|json|html|css|java|c|cpp|cs|go|rs|sql|sh|bat|ps1|yml|yaml|xml|jsx|tsx|vue|php|rb)$/i]
];

function organize({ dir = null, target = null, now = Date.now(), minAgeDays = 2, deny = null } = {}) {
  let denied = () => true; try { const F = require('./files'); if (typeof F.denied === 'function') denied = p => !!F.denied(p, 'write'); } catch (e) {}   // tasima yazmadir: yazma kurali
  if (typeof deny === 'function') denied = deny;
  const paths = require('../core/paths');
  let targetDirs = [];
  if (dir) {
    targetDirs = [dir];
  } else if (target === 'desktop') {
    targetDirs = [paths.userFolder('Desktop')];
  } else if (target === 'downloads') {
    targetDirs = [paths.userFolder('Downloads')];
  } else {
    targetDirs = [paths.userFolder('Desktop'), paths.userFolder('Downloads')].filter(p => {
      try { return fs.statSync(p).isDirectory(); } catch (e) { return false; }
    });
  }

  const loose = [];
  for (const d of targetDirs) {
    let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of ents) {
      if (!e.isFile() || /^(desktop\.ini|thumbs\.db)$/i.test(e.name) || /\.(crdownload|part|tmp)$/i.test(e.name)) continue;
      const p = path.join(d, e.name); if (denied(p)) continue;
      let st; try { st = fs.statSync(p); } catch (x) { continue; } if (now - st.mtimeMs < minAgeDays * 864e5) continue;
      const k = KINDS.find(([, re]) => re.test(e.name));
      if (k) loose.push({ name: e.name, from: p, to: path.join(d, k[0], e.name), group: k[0], mtime: st.mtimeMs, folder: path.basename(d) });
    }
  }

  loose.sort((a, b) => a.mtime - b.mtime);
  const free = loose.filter(x => { try { return !fs.existsSync(x.to); } catch (e) { return false; } });
  const maxTake = targetDirs.length > 1 ? 16 : 8;
  const take = free.slice(0, maxTake);
  const groups = {}; for (const x of free) groups[x.group] = (groups[x.group] || 0) + 1;
  const title = targetDirs.length > 1 ? 'Masaüstü ve İndirilenler düzeni' : (path.basename(targetDirs[0] || 'İndirilenler') + ' düzeni');
  return {
    ok: true,
    folder: targetDirs.length === 1 ? targetDirs[0] : 'Masaüstü & İndirilenler',
    folders: targetDirs,
    loose: free.length,
    groups,
    items: free.map(x => ({ name: x.name, from: x.from, to: x.to, group: x.group, folder: x.folder })),
    plan: take.length ? {
      title,
      steps: take.map(x => ({ tool: 'file_change', args: { action: 'move', from: x.from, to: x.to }, why: x.group + ' klasörüne' }))
    } : null,
    note: take.length
      ? 'Taşımak için bu planı plan_run ile tek onaya sunun (yedekli; geri almak için undo_last).' + (free.length > take.length ? ` Kalan ${free.length - take.length} dosya için ikinci plan.` : '')
      : 'Düzenlenecek eski dosya yok.'
  };
}
function cards({ now = new Date() } = {}) {
  if (now.getDay() !== 6) return [];   // cumartesi
  let r; try { r = organize({ now: now.getTime() }); } catch (e) { return []; } if (!r.ok || r.loose < 15) return [];
  return [{ id: 'downloads_tidy:' + now.toISOString().slice(0, 10), kind: 'downloads_tidy', priority: 3, title: `İndirilenler'de ${r.loose} dağınık dosya`, detail: Object.entries(r.groups).map(([g, n]) => `${g} ${n}`).join(', ') + '. Türüne göre alt klasörlere taşıyabilirim; silinmez.',
    action: { type: 'ask', prompt: 'digital_declutter_scan action=organize ile İndirilenler düzen planını hazırla ve plan_run ile tek onayıma sun.', label: 'Düzenle' } }];
}

const TOOL = {
  name: 'digital_declutter_scan', risk: 'read',
  description: 'Indirilenler, Masaustu ve Ekran Goruntuleri klasorlerini gercekten tarar: eski kurulum/arsiv dosyalari, eski ekran goruntuleri, kopya dosyalar, buyuk dosyalar. Salt-okunur; silme yalniz file_delete ile (Geri Donusum Kutusu, onayli). action=organize: Masaustu ve Indirilenler kokundeki eski dosyalari turune gore alt klasore tasiyan hazir plan (dokunmaz; plan_run ile tek onay). target: all|downloads|desktop.',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['scan', 'organize'] },
      target: { type: 'string', enum: ['all', 'downloads', 'desktop'] },
      minAgeDays: { type: 'number' }
    }
  },
  run: (a = {}) => (a && a.action === 'organize' ? organize({ target: a.target, minAgeDays: a.minAgeDays !== undefined ? a.minAgeDays : 2 }) : scan()),
};

module.exports = { scan, organize, cards, LIMITS, TOOL };
