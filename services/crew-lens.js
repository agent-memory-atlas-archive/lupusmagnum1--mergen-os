// Mergen OS - Lens (Verifier) ve Proaktif Ajan Isbirligi Motoru (crew-lens/1)
// 1. Kendi Kendine Gorev Denetimi: Bir uzman ajanin gorevini tamamlamasinin ardindan,
//    uretilen ciktilari, calistirilan araclari ve iddialari bagimsiz olarak denetler (Lens · Verifier).
// 2. Proaktif Ajan Isbirligi: Ajanlarin gorev zincirlerini (ornek: Atlas arastirir -> Nova kurgular -> Echo paylasir)
//    kullanicinin adim adim dikte etmesine gerek kalmadan otonom olarak birbirine devretmesini saglar.
'use strict';

const { audit } = require('./core/db');

// Eylem gerektiren ve bos soz yerine gercek arac calistirmasi zorunlu olan uzmanlar
const STRICT_ACTION_ROLES = new Set(['operator', 'studio', 'markets', 'revenue', 'mail']);

// Kanit esasli denetim: karar uzmanin METNINE degil, bu turda calisan araclarin SONUCUNA dayanir (evidence: crew.js'te her arac
// cagrisi icin { name, risk, ok, why }). Puan, basarili kanitin denenen araclara oranidir; kanit yoksa "dogrulandi" denmez.
// Durumlar: VERIFIED (iddia var ve basarili yazma/eylem araci kaniti var, ya da bilgi yanitinda basarili okuma kaynagi var),
// PENDING (onay bekleyen arac var), PARTIAL (bazi araclar basarisiz), UNVERIFIED (hic arac sonucu yok; model bilgisinden yanit),
// FAILED (eylem iddiasi var ama basarili eylem kaniti yok).
const CLAIM_RE = /(?<!\p{L})(yaptım|yaptim|tamamladım|tamamladim|oluşturdum|olusturdum|gönderdim|gonderdim|yayınladım|yayinladim|kaydettim|yazdım|yazdim|ekledim|sildim|taşıdım|tasidim|başlattım|baslattim|kurdum|ayarladım|ayarladim|render ettim|paylaştım|paylastim|done|sent|created|saved|posted|published)(?!\p{L})/iu;

// Dayanak denetimi (2026-11-04, kullanici karari "dogrulayici kuralini sikilastir"): Iris eksik e-postalari uydurdu, Lens yine
// "dogrulandi" dedi. Basarili okuma araclarinin metni (evidence[].text) varsa yanittaki somut bilgiler orada aranir. Kesin olgular
// (e-posta adresi, adres, 3+ haneli sayi) bulunmazsa tek basina yeter; ozel adlar (yalniz cumle ortasindaki buyuk harfli sozcuk) ve tirnakli metin (ceviri olabilir) gurultulu oldugundan en az 3 ve
// orani %40'tan fazlaysa sayilir. Tarih/saat bicimleri ve yillar atlanir (yazim farki yuzunden yanlis alarm verir).
// ı/i birlestirilir: Ingilizce kaynaktaki "Iran" tr kucultmede "ıran" olur, Turkce yanittaki "İran" "iran" (gece denemesi 2026-11-05 §2-9)
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/\s+/g, ' ');
// Kaynak Ingilizce, yanit Turkce ise (e-posta ozeti) ozel ad ve tirnakli metin ceviridir; yalniz kesin olgular denetlenir
const stop = (s, re) => (fold(s).match(re) || []).length;
const EN_STOP = /(?<![\p{L}])(the|and|of|to|for|with|is|are|this|that|from|your|you)(?![\p{L}])/gu;
const TR_STOP = /(?<![\p{L}])(ve|bir|bu|için|ile|olarak|ama|çok|şu|gibi|daha)(?![\p{L}])/gu;
const crossLang = (text, src) => stop(src, EN_STOP) > 2 * stop(src, TR_STOP) + 3 && stop(text, TR_STOP) > stop(text, EN_STOP) + 2;
const SKIP_NAMES = new Set(['mergen', 'gmail', 'google', 'lens', 'verifier', 'kanit', 'kanıt', 'kaynak', 'not', 'konu', 'gönderen', 'gonderen', 'tarih', 'özet', 'ozet', 'onay', 'evet', 'hayır', 'hayir', 'tamam']);
// Gun-ay tarihleri ("11 Kasım", "Nov 11") kesin olgudur (canli deneme 2026-11-05: uzman 2-9 Kasim'i sorguladi, orkestrator "bu hafta (11-17 Kasim)"
// yazdi; iki haneli gunler sayi denetimine girmiyordu). Kaynakta ya da istekte ayni gun-ay (yazi, ISO -AA-GG, GG.AA, GG/AA) yoksa ve bugunden
// 3 gunden uzaksa eksik sayilir; bugune yakin tarihler ("bugun 5 Kasim", hafta basi/sonu) kaynak gerektirmeden hesaplanabilir.
const MONTHS = { ocak: 1, subat: 2, şubat: 2, mart: 3, nisan: 4, mayis: 5, mayıs: 5, haziran: 6, temmuz: 7, agustos: 8, ağustos: 8, eylul: 9, eylül: 9, ekim: 10, kasim: 11, kasım: 11, aralik: 12, aralık: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MON = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
function dayMonths(t) {
  const out = []; const s = String(t || '').toLocaleLowerCase('tr');
  const push = (text, d, m) => { d = Number(d); if (m && d >= 1 && d <= 31) out.push({ text, d, m }); };
  // "11 Kasım", "11-17 Kasım" (ilk gun de ayni aya aittir), "Nov 11"
  for (const m of s.matchAll(new RegExp(`(?<![\\p{L}\\d])(\\d{1,2})(?:\\s*[-–]\\s*(\\d{1,2}))?\\.?\\s+(${MON})(?![\\p{L}])`, 'gu'))) { push(m[0].trim(), m[1], MONTHS[m[3]]); if (m[2]) push(m[0].trim(), m[2], MONTHS[m[3]]); }
  for (const m of s.matchAll(new RegExp(`(?<![\\p{L}])(${MON})\\.?\\s+(\\d{1,2})(?![\\d])`, 'gu'))) push(m[0].trim(), m[2], MONTHS[m[1]]);
  return out;
}
function dateKnown({ d, m, text }, src, task, now) {
  const dd = String(d).padStart(2, '0'), mm = String(m).padStart(2, '0'); const hay = src + ' ' + task;
  if (hay.includes(fold(text)) || new RegExp(`-${mm}-${dd}(?!\\d)|(?<!\\d)0?${d}[./]0?${m}(?![\\d])|(?<!\\d)${mm}/${dd}(?!\\d)`).test(hay)) return true;
  for (const nm of Object.keys(MONTHS)) if (MONTHS[nm] === m && new RegExp(`(?<![\\p{L}\\d])0?${d}\\.?\\s+${nm}(?![\\p{L}])|(?<![\\p{L}])${nm}\\.?\\s+0?${d}(?![\\d])`, 'u').test(hay)) return true;
  const base = new Date(now || Date.now()); const day0 = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const mon = new Date(day0); mon.setDate(day0.getDate() - ((day0.getDay() + 6) % 7));   // bu haftanin pazartesisi
  for (const y of [base.getFullYear() - 1, base.getFullYear(), base.getFullYear() + 1]) { const x = new Date(y, m - 1, d);
    if (Math.abs(x - day0) <= 3 * 864e5 || (x >= mon && x - mon < 7 * 864e5)) return true; }   // bugune 3 gun ya da bu hafta
  return false;
}
// opts.hardOnly: yalniz kesin olgular (ana sohbetin kisa yanitlari; ozel ad ve tirnak kisa yanitta gurultu yapar)
function groundingCheck(text, sources, task, opts = {}) {
  const src = fold(sources.join('\n')); const srcDigits = new Set((src.match(/\d[\d.,]*\d|\d+/g) || []).map(n => n.replace(/[.,]/g, '')));
  const t = String(text || ''); const tk = fold(task); const has = s => src.includes(fold(s)) || tk.includes(fold(s));
  const hard = [], names = [], seen = new Set();
  const add = (arr, v) => { if (!seen.has(v)) { seen.add(v); arr.push(v); } };
  for (const m of t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []) add(hard, m);
  for (const m of t.match(/https?:\/\/[^\s)\]>"']+/g) || []) add(hard, m.replace(/[.,;:!?]+$/, ''));
  for (const m of t.matchAll(/["“«]([^"”»\n]{4,80})["”»]/g)) add(names, m[1].trim());
  const noDates = t.replace(/https?:\/\/\S+|[\w.+-]+@\S+/g, ' ').replace(/\b\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b|\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');
  for (const m of noDates.match(/\d[\d.,]*\d|\d{3,}/g) || []) { const d = m.replace(/[.,]/g, ''); if (d.length >= 3 && !/^(19|20)\d\d$/.test(d)) add(hard, m); }
  for (const d of dayMonths(t)) if (!dateKnown(d, src, tk, opts.now)) add(hard, d.text);
  const plain = t.replace(/["“«][^"”»\n]{4,80}["”»]/g, ' ');   // tirnakli metin yukarida tek oge sayildi
  for (const m of plain.matchAll(/(?<=(?:^|[\s(])(?:[\p{Ll}\d][\p{L}\d]*,?|[\p{L}\d]+,)[ \t]+)(\p{Lu}\p{Ll}{2,})(?:['’]\p{L}+)?/gu)) { const w = m[1]; if (!SKIP_NAMES.has(fold(w))) add(names, w); }
  const missHard = hard.filter(v => { if (has(v)) return false; const d = v.replace(/[.,]/g, ''); return !(/^\d+$/.test(d) && srcDigits.has(d)); });
  const missNames = names.filter(w => !has(w) && !(w.length >= 5 && !/\s/.test(w) && has(w.slice(0, Math.max(4, w.length - 3)))));
  if (opts.hardOnly || crossLang(t, sources.join('\n'))) return { flagged: missHard.length > 0, missing: missHard.slice(0, 6), checked: hard.length };
  const flagged = missHard.length > 0 || (missNames.length >= 3 && missNames.length / names.length > 0.4);
  return { flagged, missing: flagged ? missHard.concat(missNames).slice(0, 6) : [], checked: hard.length + names.length };
}

function auditTaskOutcome({ role, task, responseText, usedCount = 0, fails = new Map(), evidence = [], pending = [], quiet = false }) {
  const notes = [];
  const text = String(responseText || '');
  const ok = evidence.filter(e => e.ok);
  const bad = evidence.filter(e => !e.ok && !/^onay bekliyor/.test(String(e.why || '')));
  const okActions = ok.filter(e => e.risk && e.risk !== 'read');
  const okReads = ok.filter(e => e.risk === 'read');
  // Arac ciktisinda da gecen sozcuk iddia sayilmaz (2026-11-04: e-posta ozetindeki konu "... posted ..." FAILED gosterdi)
  const srcText = fold(ok.filter(e => typeof e.text === 'string').map(e => e.text).join('\n'));
  const claimRe = new RegExp(CLAIM_RE.source, 'giu');
  const claims = [...text.matchAll(claimRe)].some(m => !srcText || !srcText.includes(fold(m[1])));
  const isAction = STRICT_ACTION_ROLES.has(role);
  const score = evidence.length ? Math.round((ok.length / evidence.length) * 100) : 0;
  const list = arr => [...new Set(arr.map(e => e.name))].slice(0, 6).join(', ');
  let status;

  if (pending && pending.length) {
    status = 'PENDING';
    notes.push(`Onay bekliyor: ${pending.map(p => '#' + p.id + ' ' + p.tool).join(', ')}.`);
  } else if (claims && !okActions.length && (isAction || evidence.length)) {
    status = 'FAILED';
    notes.push(evidence.length ? 'Yapildi deniyor ama basarili calisan bir eylem araci yok.' : 'Yapildi deniyor ama hicbir arac calismadi.');
  } else if (!evidence.length) {
    status = isAction ? 'FAILED' : 'UNVERIFIED';
    notes.push(isAction ? 'Eylem uzmani hicbir arac calistirmadi.' : 'Arac sonucu yok; yanit modelin kendi bilgisinden.');
  } else if (bad.length) {
    status = 'PARTIAL';
    notes.push(`Basarisiz: ${bad.map(e => e.name + (e.why ? ' (' + String(e.why).slice(0, 60) + ')' : '')).join('; ')}.`);
  } else {
    status = 'VERIFIED';
  }
  let grounding = null;
  const sources = ok.filter(e => typeof e.text === 'string' && e.text).map(e => e.text);
  if (sources.length && (status === 'VERIFIED' || status === 'PARTIAL')) {
    grounding = groundingCheck(text, sources, task);
    if (grounding.flagged) { status = 'UNGROUNDED'; notes.push(`Arac ciktisinda olmayan bilgi: ${grounding.missing.join(', ')}.`); }
  }
  if (okActions.length) notes.push(`Kanit (eylem): ${list(okActions)}.`);
  if (okReads.length) notes.push(`Kaynak (okuma): ${list(okReads)}.`);

  const head = {
    VERIFIED: `✅ Doğrulandı (${ok.length}/${evidence.length} araç sonucu)`,
    PENDING: '⏳ Onay bekliyor; henüz yapılmadı',
    PARTIAL: `⚠️ Kısmen doğrulandı (${ok.length}/${evidence.length} araç başarılı)`,
    UNVERIFIED: 'ℹ️ Kanıt yok (araç çalışmadı)',
    UNGROUNDED: '⚠️ Yanıt araç çıktısıyla uyuşmuyor',
    FAILED: '❌ Doğrulanamadı',
  }[status];
  const badge = `🔍 [Lens · Verifier] ${head}: ${notes.join(' ')}`;

  if (!quiet) audit('lens_verifier', `audit:${role}`, `Durum: ${status}, Skor: ${score}, Kanit: ${evidence.length}, Notlar: ${notes.join(' | ')}`.slice(0, 600), status !== 'FAILED');
  return { verified: status === 'VERIFIED', status, score, badge, notes, evidence: evidence.length, usedCount, missing: grounding && grounding.flagged ? grounding.missing : [] };
}

// Proaktif Isbirligi: Bir sonraki mantiksal ajani sez ve hazirla
function detectHandoff({ role, task, responseText, toolCalls = [] }) {
  const tLow = String(task || '').toLowerCase();
  const rLow = String(responseText || '').toLowerCase();

  // 1. Arastirma (Atlas) bitti ve icerik/video/makale uretim konusu netlesti -> Nova (Studio)
  if (role === 'research' && (tLow.includes('video') || tLow.includes('kurgu') || tLow.includes('senaryo') || rLow.includes('video fikri') || rLow.includes('görsel'))) {
    return {
      nextRole: 'studio',
      nextRoleName: 'Nova · Video Studio',
      reason: 'Araştırma bulgularını görsel senaryo ve kurgu taslağına dönüştürme',
      prompt: `Atlas'ın tamamladığı araştırma bulgularını temel alarak uygulanabilir görsel ve video storyboard kurgusunu hazırla:\n\n${responseText.slice(0, 1500)}`
    };
  }

  // 2. Studio (Nova) gorsel veya video hazirladi -> Echo (Social)
  if (role === 'studio' && (tLow.includes('paylaş') || tLow.includes('sosyal') || tLow.includes('youtube') || rLow.includes('video hazır') || rLow.includes('render'))) {
    return {
      nextRole: 'social',
      nextRoleName: 'Echo · Social',
      reason: 'Tamamlanan stüdyo içeriği için sosyal medya paylaşım ve başlık optimizasyonu',
      prompt: `Nova tarafından üretilen video/içerik için optimize edilmiş YouTube ve sosyal medya başlık, açıklama ve etiket taslağını oluştur:\n\n${responseText.slice(0, 1500)}`
    };
  }

  // 3. Firsat / Gelir (Mint) potansiyel sponsor/is ortagi tespit etti -> Sage (Sales)
  if (role === 'revenue' && (rLow.includes('sponsor') || rLow.includes('iş ortağı') || rLow.includes('müşteri') || tLow.includes('crm'))) {
    return {
      nextRole: 'sales',
      nextRoleName: 'Sage · Personal & CRM',
      reason: 'Tespit edilen gelir fırsatını CRM takibine alma ve iletişim taslağı oluşturma',
      prompt: `Mint tarafından tespit edilen fırsatı CRM sistemine ekle ve takip e-postası taslağı hazırla:\n\n${responseText.slice(0, 1500)}`
    };
  }

  return null;
}

module.exports = {
  auditTaskOutcome,
  groundingCheck,
  detectHandoff
};
