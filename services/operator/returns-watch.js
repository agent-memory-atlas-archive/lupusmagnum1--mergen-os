'use strict';
// Mergen OS - Iade ve garanti bekcisi (returns-watch/1). Kullanici karari 2026-10-23 (4. oneri listesi 2: "4. listeyi uygula").
// Kargo listesindeki (life-trackers 'packages'; e-postadan mail_insights_scan ya da elle) TESLIM EDILMIS urunler icin:
//   - iade (cayma) son gunu = teslim + returnDays (varsayilan 14: mesafeli satista cayma hakki) -> son 2 gunde durtme
//   - garanti bitisi = teslim + warrantyMonths (varsayilan 24 ay) -> son 30 gunde kart
// Tarihler tahmindir: saticinin kendi kosullari farkli olabilir; kullanici her urunde returnDays/warrantyMonths'u degistirebilir.
// Hicbir sey gonderilmez ya da iade baslatilmaz; yalniz okur ve hatirlatir. Ag yok, model yok.
// Gerekce (yeni dosya): money-leaks deseniyle saf tarama; kartlar proactive.js'te, arac life_tracker action 'returns'.
const VERSION = 'returns-watch/1';
const LIMITS = Object.freeze({ returnLeadDays: 2, warrantyLeadDays: 30 });
const DAY = 864e5;
const at0 = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const parse = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addMonths = (d, n) => { const x = new Date(d); x.setMonth(x.getMonth() + n); return x; };

// Saf: paket listesi -> aktif pencereler
function windows(items = [], { now = new Date() } = {}) {
  const today = at0(now); const out = [];
  for (const p of items) {
    if (!p || p.delivered !== true) continue;
    const got = parse(p.deliveredAt) || parse(p.updatedAt) || null; if (!got) continue;
    const name = String(p.description || p.trackingNumber || 'ürün').slice(0, 80);
    const rd = Number.isFinite(Number(p.returnDays)) ? Number(p.returnDays) : 14, wm = Number.isFinite(Number(p.warrantyMonths)) ? Number(p.warrantyMonths) : 24;
    const returnBy = new Date(got.getTime() + rd * DAY); const rLeft = Math.round((returnBy - today) / DAY);
    if (rd > 0 && rLeft >= 0) out.push({ kind: 'return', id: p.id, name, until: iso(returnBy), daysLeft: rLeft, urgent: rLeft <= LIMITS.returnLeadDays });
    const wEnd = addMonths(got, wm); const wLeft = Math.round((wEnd - today) / DAY);
    if (wm > 0 && wLeft >= 0 && wLeft <= LIMITS.warrantyLeadDays) out.push({ kind: 'warranty', id: p.id, name, until: iso(wEnd), daysLeft: wLeft, urgent: true });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}
const text = w => w.kind === 'return'
  ? `İade süresi ${w.daysLeft === 0 ? 'bugün bitiyor' : w.daysLeft + ' gün sonra bitiyor'}: ${w.name} (${w.until}). Memnun değilseniz şimdi karar verin.`
  : `Garanti ${w.daysLeft} gün sonra bitiyor: ${w.name} (${w.until}). Bir sorun varsa servise şimdi başvurun.`;

function scan({ now = new Date(), items = null } = {}) {
  const list = items || (() => { try { return require('./life-trackers').list('packages'); } catch (e) { return []; } })();
  return windows(list, { now }).map(w => ({ ...w, text: text(w) }));
}
function report({ now = new Date() } = {}) {
  const all = scan({ now });
  return { version: VERSION, open: all.length, items: all, note: 'Tarihler tahmindir (cayma 14 gün, garanti 24 ay varsayılan); ürün başına life_tracker update ile returnDays / warrantyMonths / deliveredAt değiştirilebilir. İade başlatılmaz, yalnız hatırlatılır.' };
}
// Oneri kartlari (proactive.js)
function cards({ now = new Date() } = {}) {
  return scan({ now }).filter(w => w.urgent).slice(0, 3).map(w => ({ id: `${w.kind}:${w.id}:${w.until}`, kind: w.kind === 'return' ? 'return_window' : 'warranty_end', priority: w.kind === 'return' ? 1 : 2,
    title: w.kind === 'return' ? `İade süresi doluyor: ${w.name}` : `Garanti bitiyor: ${w.name}`, detail: w.text,
    action: { type: 'ask', prompt: w.kind === 'return' ? `${w.name} için iade adımlarını bul (satıcının iade sayfasını ara); hiçbir şey gönderme.` : `${w.name} için garanti/servis başvurusu nasıl yapılır, bul; hiçbir şey gönderme.`, label: 'Nasıl yapılır' } }));
}

module.exports = { VERSION, LIMITS, windows, scan, report, cards };
