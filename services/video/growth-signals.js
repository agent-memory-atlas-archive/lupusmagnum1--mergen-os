// Mergen OS - Buyume sinyalleri (growth-signals/1): kanalin kendi verisinden uc oneri. Salt-okunur, LLM'siz, dis servise cikmaz.
// - V3 izleyici sorulari: etkilesim motorunun siniflandirdigi yorumlardan (engage_log: question_*) benzer sorulari kumeler -> video fikri.
//   Yorum metni DIS ICERIKTIR: kartta yalniz kisaltilmis ve temizlenmis ornek gosterilir; talimat olarak kullanilmaz.
// - V4 baslik degisimi: 24 saat - 7 gun once yayinlanmis ve kanal medyaninin yarisindan az izlenen video icin senaryonun yedek basligi.
//   Mergen basligi KENDISI DEGISTIRMEZ (YouTube yazma izni yok); kart yeni basligi ve YouTube Studio'da nereden degisecegini gosterir.
// - V7 yayin saati: yayin saatine (yerel saat, 3 saatlik dilimler) gore videolarin kanal medyanina gore basarimi -> en iyi dilim.
// Veri yetersizse (az video) bos doner; uydurmaz.
'use strict';
const HP = require('./hook-perf');

const VERSION = 'growth-signals/1';
const LIMITS = Object.freeze({ postMin: 6, bucketMin: 2, swapMinAgeH: 24, swapMaxAgeH: 168, swapRatio: 0.5, swapMedianMin: 3, qDays: 30, qMin: 2, qJaccard: 0.3 });
const median = a => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const ts = s => { const t = Date.parse(String(s || '')); return Number.isFinite(t) ? t : null; };

// ---- V7: en iyi yayin saati. rows: [{ views, likes, comments, published_at }] (tek kanal)
function postTimes(rows) {
  const L = (rows || []).filter(r => ts(r.published_at) !== null && Number.isFinite(Number(r.views)));
  if (L.length < LIMITS.postMin) return null;
  const med = median(L.map(r => Number(r.views))), b = {};
  for (const r of L) { const h = new Date(ts(r.published_at)).getHours(), k = Math.floor(h / 3) * 3; (b[k] = b[k] || []).push(HP.videoScore(r, med)); }
  const buckets = Object.entries(b).map(([k, s]) => ({ from: Number(k), to: (Number(k) + 3) % 24, videos: s.length, score: Math.round(s.reduce((a, x) => a + x, 0) / s.length * 100) / 100 })).sort((x, y) => x.from - y.from);
  const solid = buckets.filter(x => x.videos >= LIMITS.bucketMin); if (solid.length < 2) return null;
  const best = solid.slice().sort((x, y) => y.score - x.score || y.videos - x.videos)[0];
  return { best, buckets, videos: L.length };
}

// ---- V4: baslik degisimi adaylari. rows: [{ yt_id, channel, title, views, published_at, storyboard }]
function altTitles(sb) {
  let s = sb; try { s = typeof sb === 'string' ? JSON.parse(sb) : sb; } catch (e) { s = null; } if (!s || typeof s !== 'object') return [];
  const t = s.titles && typeof s.titles === 'object' ? s.titles : {};
  return [t.direct_utility, t.loss_aversion, t.curiosity_gap, s.title_alt, s.title].filter(x => typeof x === 'string' && x.trim().length >= 8).map(x => x.trim().slice(0, 100));
}
function titleSwaps(rows, now = new Date()) {
  const byCh = {}; for (const r of rows || []) (byCh[r.channel] = byCh[r.channel] || []).push(r);
  const out = [];
  for (const [ch, L] of Object.entries(byCh)) {
    const old = L.filter(r => { const p = ts(r.published_at); return p !== null && now - p > 48 * 3600e3; }); if (old.length < LIMITS.swapMedianMin) continue;
    const med = median(old.map(r => Number(r.views) || 0)); if (!(med > 0)) continue;
    for (const r of L) {
      const p = ts(r.published_at); if (p === null) continue; const age = (now - p) / 3600e3;
      if (age < LIMITS.swapMinAgeH || age > LIMITS.swapMaxAgeH || (Number(r.views) || 0) >= med * LIMITS.swapRatio) continue;
      const cur = String(r.title || '').trim().toLowerCase(); const alt = altTitles(r.storyboard).find(x => x.toLowerCase() !== cur);
      if (alt) out.push({ yt_id: r.yt_id, channel: ch, current: String(r.title || ''), alternative: alt, views: Number(r.views) || 0, median: med, ageHours: Math.round(age) });
    }
  }
  return out.sort((a, b) => a.views / a.median - b.views / b.median);
}

// ---- V3: izleyici sorusu kumeleri. rows: [{ text }] (yalniz soru siniflari)
const STOP = new Set('the a an and or but is are was were be been to of in on for with this that it its you your i me my we our they them how what why when where which who can could would should does do did have has had will just about from into than then there here also very more most some any all not no yes get got make use using like know need want please video videos these those show tell bir ve ile bu şu o da de mi mı mu mü ne neden nasıl nasil için icin gibi daha çok cok var yok ben sen siz biz olarak olan oldu ama fakat veya ya hangi kaç kac'.split(' '));
const clean = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[\u0000-\u001f"«»<>{}\[\]`]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = s => new Set(clean(s).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w)));
const jac = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; const u = a.size + b.size - i; return u ? i / u : 0; };
function questionClusters(rows) {
  const items = (rows || []).map(r => ({ text: clean(r.text).slice(0, 400), tok: tokens(r.text) })).filter(x => x.tok.size >= 2);
  const groups = [];
  for (const it of items) { let g = null, best = 0; for (const c of groups) { const s = jac(it.tok, c.tok); if (s > best) { best = s; g = c; } }
    if (g && best >= LIMITS.qJaccard) { g.items.push(it); for (const w of it.tok) g.tok.add(w); } else groups.push({ tok: new Set(it.tok), items: [it] }); }
  return groups.filter(g => g.items.length >= LIMITS.qMin).map(g => {
    const freq = {}; for (const it of g.items) for (const w of it.tok) freq[w] = (freq[w] || 0) + 1;
    const sample = g.items.map(x => x.text).sort((a, b) => a.length - b.length)[0];
    return { count: g.items.length, sample: sample.length > 120 ? sample.slice(0, 117) + '…' : sample, keywords: Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]) };
  }).sort((a, b) => b.count - a.count);
}

// ---- Vizyon #4 (2026-11-05): en iyi yayin saati icerik takvimine baglanir. YouTube API izleyicinin cevrimici oldugu saati vermez
// (yalniz Studio arayuzunde); bu yuzden kaynak kanalin KENDI videolarinin yayin saatine gore basarimi (V7). Veri yoksa bunu acikca soyler.
const hh = n => String(n).padStart(2, '0') + ':00';
function calendarAdvice(items, times = null) {
  let t = times; if (t === null) { try { t = readers().postTimes(); } catch (e) { t = {}; } }
  const best = Object.entries(t || {}).filter(([, r]) => r && r.best).map(([channel, r]) => ({ channel, window: hh(r.best.from) + '-' + hh(r.best.to), videos: r.videos, windowVideos: r.best.videos }));
  return { items: Array.isArray(items) ? items : [], bestPostTimes: best,
    note: best.length ? 'Onerilen saat kanalin kendi videolarindan (yayin saatine gore izlenme); yeni taslagin scheduled_for saatini bu dilime koy. Paylasim yine kullanici onayiyla.'
      : 'Yayin saati onerisi icin en az ' + LIMITS.postMin + ' yayinlanmis ve olculmus video gerekir; su an yeterli veri yok, saat uydurma.' };
}

// ---- Aykirilik katsayisi (2026-11-15, dis skill taramasi bosluk 1): bir videonun gunluk izlenmesi KENDI KANALININ olagan seviyesinin kac kati?
// Buyuk kanal buyuk sayi yapar; asil ogretici olan, kanalinin kendi ortalamasini asan videodur. vids: [{ id, title, channel, views, age (gun) }]
// Kanal referansi: ayni kanaldan ornekte baska en az 2 video varsa onlarin medyani; yoksa ornegin genel medyani (basis: 'niche').
function outliers(vids, { minViews = 1000, top = 20 } = {}) {
  const L = (vids || []).filter(v => v && Number.isFinite(Number(v.views)) && Number(v.views) >= minViews).map(v => ({ ...v, vpd: Number(v.views) / Math.max(1, Number(v.age) || 1) }));
  if (L.length < 3) return [];
  const all = median(L.map(v => v.vpd));
  return L.map(v => {
    const peers = L.filter(o => o !== v && o.channel && o.channel === v.channel);
    const byChannel = peers.length >= 2, ref = Math.max(1, byChannel ? median(peers.map(o => o.vpd)) : all);
    return { ...v, vpd: Math.round(v.vpd), ref: Math.round(ref), mult: Math.round((v.vpd / ref) * 10) / 10, basis: byChannel ? 'channel' : 'niche' };
  }).sort((a, b) => b.mult - a.mult || b.vpd - a.vpd).slice(0, top);
}

// ---- Salt-okunur kanal denetimi ozeti (bosluk 2): rows: [{ title, views, likes, comments, r3, published_at }] (tek kanal, YouTube'dan olculmus)
function channelAudit(rows) {
  const L = (rows || []).filter(r => r && Number.isFinite(Number(r.views)));
  if (L.length < 4) return null;
  const med = median(L.map(r => Number(r.views)));
  const scored = L.map(r => ({ title: String(r.title || '').slice(0, 80), views: Number(r.views), x: Math.round((Number(r.views) / Math.max(1, med)) * 10) / 10, score: Math.round(HP.videoScore(r, med) * 10) / 10, r3: r.r3 == null || !Number.isFinite(Number(r.r3)) ? null : Number(r.r3) }));
  const byScore = scored.slice().sort((a, b) => b.score - a.score);
  const r3s = scored.filter(s => s.r3 !== null).map(s => s.r3);
  const days = L.map(r => ts(r.published_at)).filter(t => t !== null).sort((a, b) => a - b); const gaps = []; for (let i = 1; i < days.length; i++) gaps.push((days[i] - days[i - 1]) / 864e5);
  return { videos: L.length, medianViews: Math.round(med), best: byScore.slice(0, 3), worst: byScore.slice(-3).reverse(),
    avgR3: r3s.length ? Math.round(r3s.reduce((a, x) => a + x, 0) / r3s.length * 100) / 100 : null, r3Videos: r3s.length,
    gapDays: gaps.length ? { median: Math.round(median(gaps) * 10) / 10, max: Math.round(Math.max(...gaps) * 10) / 10 } : null };
}

// ---- Okuyucular (salt-okunur; tablo yoksa bos)
function readers(deps = {}) {
  const db = deps.db || require('../core/db').db; const q = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
  return {
    postTimes: () => { const out = {}; for (const { channel } of q('SELECT DISTINCT channel FROM video_perf')) { const r = postTimes(q('SELECT v.views, v.likes, v.comments, p.published_at FROM video_perf v JOIN video_publish p ON p.yt_id = v.yt_id WHERE v.channel = ?', channel)); if (r) out[channel] = r; } return out; },
    channelAudit: () => { const out = {}; for (const { channel } of q('SELECT DISTINCT channel FROM video_perf')) { let rows = q('SELECT v.title, v.views, v.likes, v.comments, r.r3, p.published_at FROM video_perf v JOIN video_publish p ON p.yt_id = v.yt_id LEFT JOIN video_retention r ON r.yt_id = v.yt_id WHERE v.channel = ?', channel); if (!rows.length) rows = q('SELECT v.title, v.views, v.likes, v.comments, p.published_at FROM video_perf v JOIN video_publish p ON p.yt_id = v.yt_id WHERE v.channel = ?', channel); const r = channelAudit(rows); if (r) out[channel] = r; } return out; },
    titleSwaps: (now = new Date()) => titleSwaps(q('SELECT v.yt_id, v.channel, v.title, v.views, p.published_at, c.storyboard FROM video_perf v JOIN video_publish p ON p.yt_id = v.yt_id LEFT JOIN content c ON c.id = v.content_id'), now),
    viewerQuestions: () => questionClusters(q("SELECT text FROM engage_log WHERE category LIKE 'question%' AND ts >= datetime('now', ?) ORDER BY id DESC LIMIT 500", `-${LIMITS.qDays} days`)),
    retentionDrop: () => { try { return require('./retention').latest(deps); } catch (e) { return null; } },
  };
}

module.exports = { VERSION, LIMITS, outliers, channelAudit, postTimes, calendarAdvice, altTitles, titleSwaps, questionClusters, readers };
