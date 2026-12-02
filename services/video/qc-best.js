// Mergen OS - Shorts QC en iyi deneme (2026-11-04, kullanici karari): yeniden render oncesi o ana kadarki en iyi deneme
// render klasorunun icindeki qc_best/ klasorune kopyalanir; son deneme daha dusuk puan alirsa en iyisinin dosyalari geri yuklenir.
// Neden: #338'de ilk render 9/10 aldi, iki duzeltme turunda 6'ya dustu ve dosyalar uzerine yazildigi icin en iyi surum kayboldu.
// Yalniz render klasorunun ust duzey dosyalari kopyalanir (alt klasorler, onbellek yok); hata olursa sessizce eski davranis.
'use strict';
const fs = require('fs');
const path = require('path');

const files = dir => fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name);

// prev: storyboard'daki _qc_best ({ attempt, score }); cur: { attempt, score, hook, qc, storyboard }. Doner: yeni _qc_best ozeti.
function saveIfBest(video, prev, cur) {
  try {
    if (!video || cur.score == null) return prev || null;
    if (prev && prev.score != null && prev.score >= cur.score) return prev;
    const dir = path.dirname(video); const best = path.join(dir, 'qc_best');
    fs.rmSync(best, { recursive: true, force: true }); fs.mkdirSync(best, { recursive: true });
    for (const f of files(dir)) fs.copyFileSync(path.join(dir, f), path.join(best, f));
    fs.writeFileSync(path.join(best, 'qc_best.json'), JSON.stringify({ attempt: cur.attempt, score: cur.score, hook: cur.hook, qc: cur.qc, storyboard: cur.storyboard }));
    return { attempt: cur.attempt, score: cur.score };
  } catch (e) { return prev || null; }
}

// Son puan en iyiden dusukse en iyinin dosyalarini geri yukler. Doner: { attempt, score, qc, storyboard, result } ya da null.
function restoreIfBetter(video, prev, lastScore) {
  try {
    if (!video || !prev || prev.score == null || (lastScore != null && lastScore >= prev.score)) return null;
    const dir = path.dirname(video); const best = path.join(dir, 'qc_best'); const meta = path.join(best, 'qc_best.json');
    if (!fs.existsSync(meta)) return null;
    const info = JSON.parse(fs.readFileSync(meta, 'utf8'));
    for (const f of files(best)) if (f !== 'qc_best.json') fs.copyFileSync(path.join(best, f), path.join(dir, f));
    let result = null; try { result = JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')); } catch (e) {}
    return { ...info, result };
  } catch (e) { return null; }
}

module.exports = { saveIfBest, restoreIfBetter };
