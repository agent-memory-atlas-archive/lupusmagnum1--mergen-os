// Mergen OS - Content Quality Gate (Faz 5). Kaynak, telif/lisans, dogruluk, marka tonu, format ve clickbait riskini kontrol eder.
// YALNIZCA okur ve rapor uretir; icerigi degistirmez/yayinlamaz. Karar: pass | review | block.
const fs = require('fs');
const path = require('path');
const OUT_ROOT = () => process.env.STUDIO_OUT || path.join(__dirname, '..', '..', 'data', 'videos');

const CLICKBAIT = [/\b(you won'?t believe|shocking|mind[- ]?blowing|insane|secret they|nobody tells you|this changes everything)\b/i, /(inanamayacaksınız|şok edici|sok edici|kimse söylemiyor|herkes bunu)/i, /!{2,}/, /\b(100%|guaranteed|garantili|kesin kazanç|kesin kazanc)\b/i];
const BRAND_FORBIDDEN = [/\b(yatırım tavsiyesi|financial advice|get rich quick|zengin ol|hemen al|buy now before)\b/i, /\b(fiyat (kesin|kesinlikle) (yükselecek|yukselecek)|price will (definitely|surely) (go up|moon))\b/i];
const NUMBER_CLAIM = /\b\d+([.,]\d+)?\s?(%|percent|yüzde|milyon|million|billion|milyar|x\b)/i;

// Saf degerlendirme: { title, description, tags, minutes, script (metin), sources[], media{media[],music}, claimsToVerify[] }
function evaluate(c) {
  const checks = []; const add = (area, level, msg) => checks.push({ area, level, msg }); // level: ok|warn|block
  const title = String(c.title || ''); const desc = String(c.description || ''); const text = `${title}\n${desc}\n${c.script || ''}`;
  // Kaynaklar
  const src = c.sources || [];
  if (!src.length) add('sources', 'block', 'Kaynak listesi yok: kaynaksiz icerik yayina hazir sayilmaz.');
  else if (src.some(s => !s.license)) add('sources', 'warn', 'Lisans bilgisi olmayan kaynak var.'); else add('sources', 'ok', `${src.length} kaynak, lisans etiketli.`);
  // Telif/lisans (medya manifestosu)
  const media = (c.media && c.media.media) || []; const review = media.filter(m => m.risk === 'review');
  if (c.media && c.media.music && c.media.music.risk === 'review') add('license', 'warn', 'Muzik lisansi bilinmiyor: yayin oncesi dogrulayin.');
  if (review.length) add('license', 'warn', `${review.length} medya ogesi incelenmeli (ekran goruntusu vb.).`);
  if (!c.media) add('license', 'warn', 'Medya manifestosu yok (render oncesi normal).'); else if (!review.length) add('license', 'ok', 'Medya lisanslari etiketli.');
  // Dogruluk
  const unverified = (c.claimsToVerify || []).length; if (unverified) add('accuracy', 'warn', `${unverified} iddia yayin oncesi dogrulanmali.`);
  if (NUMBER_CLAIM.test(text) && !src.length) add('accuracy', 'block', 'Sayisal iddia var ama kaynak yok.'); else if (!unverified) add('accuracy', 'ok', 'Dogrulanacak acik iddia isaretlenmedi.');
  // Kaynakca eslesmesi (vizyon #2): senaryodaki sayi/tarih/ozel ad hicbir kaynak metniyle eslesmiyorsa UYARI (engellemez)
  if (src.length && c.script) { let w = null; try { w = require('../video/source-credits').qcWarning(c.script, src); } catch (e) {}
    let can = true; try { can = require('../video/source-credits').canCheck(src); } catch (e) {}
    if (w) checks.push({ area: 'citations', level: 'warn', msg: w.msg, items: w.items.slice(0, 20) }); else add('citations', 'ok', can ? 'Senaryodaki olgu iddialari kaynaklarda geciyor.' : 'Kaynaklarin tam metni kayitli degil; olgu eslesmesi denetlenmedi (yalniz baslik/adres).'); }
  // Marka tonu
  const brand = BRAND_FORBIDDEN.filter(r => r.test(text)); if (brand.length) add('brand', 'block', 'Marka/uyum ihlali: yatirim tavsiyesi veya garanti ifadesi.'); else add('brand', 'ok', 'Ton uygun.');
  // Clickbait
  const cb = CLICKBAIT.filter(r => r.test(title)); const caps = title.replace(/[^A-ZÇĞİÖŞÜ]/g, '').length / Math.max(1, title.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '').length);
  if (cb.length || caps > 0.6) add('clickbait', 'warn', 'Baslikta clickbait sinyali (abartili ifade, buyuk harf, unlem).'); else add('clickbait', 'ok', 'Baslik olculu.');
  // Format
  if (!title || title.length > 70) add('format', 'warn', `Baslik ${title.length} karakter (en fazla 70).`);
  if (c.minutes != null && (c.minutes < 6 || c.minutes > 14)) add('format', 'warn', `Sure ${c.minutes} dk (uzun video hedefi 8-10).`);
  if ((c.tags || []).length > 15) add('format', 'warn', 'Etiket sayisi 15\'ten fazla.');
  if (!checks.some(x => x.area === 'format')) add('format', 'ok', 'Format uygun.');
  const verdict = checks.some(x => x.level === 'block') ? 'block' : checks.some(x => x.level === 'warn') ? 'review' : 'pass';
  const score = Math.max(0, 100 - checks.filter(x => x.level === 'warn').length * 8 - checks.filter(x => x.level === 'block').length * 35);
  return { verdict, score, checks };
}

// Uzun video hatti isinden degerlendirme
function forPipelineJob(job) {
  const d = job.data || {}; const sb = d.script || {}; let media = null;
  if (job.content_id) { const mf = path.join(OUT_ROOT(), String(job.content_id), 'media_manifest.json'); try { if (fs.existsSync(mf)) media = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch (e) {} }
  return evaluate({ title: (d.metadata && d.metadata.titles && d.metadata.titles[0]) || sb.title || job.title, description: (d.metadata && d.metadata.description) || sb.description, tags: sb.tags,
    minutes: (d.scriptSummary && d.scriptSummary.estMinutes) || job.minutes, script: (sb.chapters || []).map(ch => ch.scenes.map(s => s.say).join(' ')).join('\n'),
    sources: d.sources, media, claimsToVerify: d.research && d.research.claimsToVerify });
}
module.exports = { evaluate, forPipelineJob };
