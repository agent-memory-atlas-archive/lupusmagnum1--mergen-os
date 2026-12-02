'use strict';
// Zorluk olcum motoru (kullanici karari 2026-11-10: "uzunlukla olcmek sacma; isin ne kadar karmasik ve zor oldugunu belirleyen
// bir sistem yazalim, istekler ondan gecsin, sonra hangi dil modeline gidecegine karar verilsin").
// Modelsiz, kural tabanli, ~1 ms. Yedi boyut: akil yurutme derinligi, adim sayisi, is yuku (arastirma/kod/bilgisayar),
// beklenen cikti boyu, alan zorlugu, okunacak malzeme, sohbet sondurucu. Metnin uzunlugu tek basina zorluk degildir:
// yalniz "okunacak malzeme" olarak en cok 12 puan.
// Cikti: { level: low|medium|high, score 0-100, signals[], dims{}, steps }. Esikler: high >= 70, medium >= 35. Boyut tavanlari: akil 60 (ogretici 70), adim 45, is yuku 30, cikti -5..35, alan 15, malzeme 12.
// (akil boyutu iki derin isarette 70.)
// Model secimi bu dosyada YAPILMAZ: model-policy.arbitrate seviyeye gore kademe secer.

const HIGH = 70, MEDIUM = 35;
// Cagiranin acikca bildirdigi zor is turleri (onceki davranis korunur)
const HARD_KINDS = new Set(['self_improve', 'council', 'creator_sprint', 'longform']);

function norm(s) { return String(s || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i'); }
const count = (re, s) => (s.match(re) || []).length;

// Akil yurutme
const DEEP = /\b(?:mimari\w*|architect\w*|refactor\w*|yeniden yapilandir\w*|kok neden\w*|root cause|guvenlik denetim\w*|security audit|strateji\w*|strategy|trade[- ]?off|ispat\w*|kanitla\w*|prove|optimiz\w*|hata ayikla\w*|debug\w*|tasarla\w*|design\w*|konsey|munazara\w*|deliberat\w*|war room|karsilastir\w* ve sentezle\w*|derinlemesine|in[- ]depth|migration|migrate|uyum raporu)\b/g;
const EXPLICIT = /\b(?:karmasik\w*|complex\w*|kapsamli|comprehensive|zor bir|ayrintili analiz\w*|detayli analiz\w*|cok adimli|multi[- ]step)\b/g;
const ANALYTIC = /\b(?:analiz\w*|analy[sz]\w*|degerlendir\w*|evaluat\w*|karsilastir\w*|compare|kiyasla\w*|neden\b|niye\b|why\b|nasil calisir|how does|oner\w*|recommend\w*|yorumla\w*|incele\w*|inspect\w*|review\w*|acikla\w*|explain\w*|hata\w* bul\w*|sorunu bul\w*|neden calismi\w*|why (?:is|does)\w* not|elestir\w*|critique|plan(?:la\w*)?|planla|tahmin et\w*|forecast)\b/g;
const LIGHT = /\b(?:ozetle\w*|summari[sz]\w*|cevir\w*|translat\w*|listele\w*|siniflandir\w*|classify|duzelt\w*|proofread)\b/g;
// Adimlar: farkli eylem fiilleri + sira belirtecleri + madde isaretleri
const ACTIONS = /\b(?:arastir\w*|research\w*|ara\b|bul\b|bulup|search\w*|oku\b|okuyup|read\b|yaz\b|yazip|write\b|olustur\w*|create\b|hazirla\w*|prepare\b|gonder\w*|send\b|kaydet\w*|save\b|ac\b|acip|open\b|indir\w*|download\w*|yukle\w*|upload\w*|kur\b|kurup|install\w*|duzenle\w*|edit\b|ekle\w*|add\b|guncelle\w*|update\b|sil\b|silip|delete\b|ozetle\w*|summari[sz]e|listele\w*|list\b|karsilastir\w*|compare\b|cevir\w*|translate\b|analiz et\w*|analy[sz]e\b|hesapla\w*|calculate\b|test et\w*|test\b|calistir\w*|run\b|planla\w*|zamanla\w*|schedule\b|paylas\w*|share\b|tasi\b|move\b|cikar\w*|extract\b)\b/g;
const SEQ = /\b(?:then|after that|afterwards|first|second|finally|ardindan|sonrasinda|daha sonra|once|sonra|en son|son olarak|ayrica|bir de)\b/g;
// Is yuku
const RESEARCH = /\b(?:arastir\w*|research\w*|kaynak\w*|sources?|web'?de|internette|haberler\w*|news|literatur\w*)\b/;
const CODE = /\b(?:kod\w*|code|script\w*|betik\w*|fonksiyon\w*|function|regex|sql|api\b|program yaz\w*|uygulama yaz\w*|bug(?:s|lar\w*|i|u)?\b|derle\w*|compile\w*|javascript|python|typescript|repo\w*|commit\w*)\b/;
const PCOP = /\b(?:tikla\w*|click\w*|ekranda\w*|pencere\w*|uygulamada\w*|programda\w*|form doldur\w*|fill (?:in|out))\b/;
const WRITEOUT = /\b(?:dosya\w* (?:olustur|yaz|kaydet)\w*|belge\w* (?:olustur|hazirla)\w*|tablo\w* (?:olustur|hazirla)\w*|create (?:a )?(?:file|document|spreadsheet))\b/;
// Cikti boyu
const LONGOUT = /\b(?:rapor\w*|report\w*|makale\w*|article\w*|senaryo\w*|script for|sunum\w*|presentation\w*|e-?kitap\w*|ders notu\w*|tez\w*|essay\w*|whitepaper|uzun\w*|long\b|detayli|ayrintili|detailed|tam metin|full text)\b/;
const SHORTOUT = /\b(?:kisaca|kisa\b|tek cumle\w*|bir cumle\w*|briefly|short\b|in one sentence|tl;?dr|sadece|yalnizca|just\b)\b/;
const WORDCOUNT = /\b(\d{3,5})\s*(?:kelime\w*|sozcuk\w*|words?|sayfa\w*|pages?)\b/;
// Alan zorlugu
const DOMAIN = /\b(?:denklem\w*|equation\w*|integral\w*|turev\w*|derivative\w*|olasilik\w*|probability|istatistik\w*|statistic\w*|matris\w*|matrix|algoritma\w*|algorithm\w*|sozlesme\w*|contract\w*|hukuk\w*|legal\b|vergi\w*|tax\b|bilanco\w*|balance sheet|tibbi|medical|teshis\w*|diagnos\w*|kriptografi\w*|cryptograph\w*)\b/;
// Sohbet sondurucu: selam, tesekkur, onay ve kisa olgu sorulari
const CHAT = /^(?:hey\s+mergen[,\s]*|mergen[,\s]*)?(?:merhaba|selam|selamlar|gunaydin|iyi (?:aksamlar|geceler|gunler)|nasilsin\w*|naber|tesekkur\w*|sag ?ol\w*|eyvallah|tamam\w*|olur|evet|hayir|peki|anladim|hi\b|hello|hey\b|thanks?|thank you|ok(?:ay)?\b|yes\b|no\b|good (?:morning|night|evening))\b/;

function assess(text, { taskKind = null, tutorRe = null } = {}) {
  const raw = String(text || '').trim(); const s = norm(raw);
  const dims = { reasoning: 0, steps: 0, workload: 0, output: 0, domain: 0, input: 0, chat: 0 }; const signals = [];
  if (!s) return { level: 'low', score: 0, signals: ['empty'], dims, steps: 0 };

  // 1. Akil yurutme derinligi (en cok 60)
  const tutor = !!(tutorRe && tutorRe.test(s));
  if (tutor) { dims.reasoning = 70; signals.push('tutor'); }   // ogretici: zor gorev modeli (kullanici karari 2026-10-31)
  else {
    const deep = count(DEEP, s), exp = count(EXPLICIT, s), an = count(ANALYTIC, s), li = count(LIGHT, s);
    let r = 0;
    // Iki ayri derin isaret (ornek "mimariyi tasarla ve yeniden yapilandir") tek basina en zor kademeye yeter
    if (deep) { r += deep >= 2 ? 70 : 45; signals.push(deep >= 2 ? 'deep_reasoning:' + deep : 'deep_reasoning'); }
    if (exp) { r += 25; signals.push('explicit_complexity'); }
    if (an) { r += Math.min(25, 12 * an); signals.push('analytic'); }
    if (li) { r += Math.min(10, 5 * li); signals.push('light_transform'); }
    dims.reasoning = Math.min(deep >= 2 ? 70 : 60, r);
  }

  // 2. Adim sayisi (en cok 40): farkli eylem fiilleri + sira belirtecleri + madde isaretleri
  const acts = new Set((s.match(ACTIONS) || []).map(w => w.slice(0, 5)));
  const items = count(/(?:^|\n)\s*(?:\d+[.)]|[-*•])\s+/g, raw); const seq = count(SEQ, s);
  const steps = Math.max(acts.size, items) + Math.min(2, Math.floor(seq / 2));
  dims.steps = steps >= 5 ? 45 : steps === 4 ? 38 : steps === 3 ? 30 : steps === 2 ? 12 : 0;
  if (steps >= 2) signals.push('steps:' + steps);

  // 3. Is yuku (en cok 30)
  let w = 0;
  if (RESEARCH.test(s)) { w += 12; signals.push('research'); }
  if (CODE.test(s)) { w += 18; signals.push('code'); if (/\b(?:duzelt\w*|fix\w*|bul\w*|find\w*|yaz\w*|write\w*|ekle\w*|implement\w*|degistir\w*)\b/.test(s)) { dims.domain = 15; signals.push('code_change'); } }
  if (PCOP.test(s)) { w += 8; signals.push('pc_operation'); }
  if (WRITEOUT.test(s)) { w += 6; signals.push('artifact'); }
  dims.workload = Math.min(30, w);

  // 4. Beklenen cikti boyu (-10..25)
  const wc = WORDCOUNT.exec(s); let o = 0;
  if (wc && Number(wc[1]) >= 500) { o += Number(wc[1]) >= 1000 ? 35 : 25; signals.push('long_output:' + wc[1]); }
  else if (LONGOUT.test(s)) { o += 12; signals.push('long_output'); }
  if (SHORTOUT.test(s) && dims.reasoning < 60) { o -= 5; signals.push('short_output'); }   // kisa yanit derin isi kolaylastirmaz
  dims.output = Math.max(-5, Math.min(35, o));

  // 5. Alan zorlugu (en cok 15)
  if (DOMAIN.test(s)) { dims.domain = 15; signals.push('hard_domain'); }   // kod degisikligi de 15 (yukarida)

  // 6. Okunacak malzeme (en cok 12; uzunluk zorluk degil, yalniz okuma yuku)
  const len = raw.length; const att = /\[ek:[0-9a-f]{12}\s/.test(raw);
  dims.input = Math.min(12, (len > 3000 ? 10 : len > 1200 ? 6 : len > 500 ? 3 : 0) + (att ? 6 : 0));
  if (dims.input) signals.push('input_material');

  let score = dims.reasoning + dims.steps + dims.workload + dims.output + dims.domain + dims.input;

  // 7. Sohbet sondurucu: kisa selam/onay/olgu sorusu ve derin isaret yoksa en cok 10
  const words = s.split(/\s+/).filter(Boolean).length;
  if (!tutor && (CHAT.test(s) || (words <= 8 && /\?$/.test(raw) && dims.reasoning < 25 && dims.steps === 0 && dims.workload < 12))) { dims.chat = -1; score = Math.min(score, 10); signals.push('chat_or_fact'); }

  // Cagiranin bildirdigi zor is turu: taban 75
  if (taskKind && HARD_KINDS.has(String(taskKind))) { score = Math.max(score, 75); signals.push('task:' + taskKind); }
  if (tutor) score = Math.max(score, HIGH);

  score = Math.max(0, Math.min(100, Math.round(score)));
  const level = score >= HIGH ? 'high' : score >= MEDIUM ? 'medium' : 'low';
  if (!signals.length) signals.push('routine');
  return { level, score, signals, dims, steps };
}

function summary(a) { return `zorluk ${a.score}/100 (${a.signals.join(', ')})`; }

// Saf selamlasma/sohbet denetimi (H3 adim 3 + D1: yalniz selam/tesekkur/vedalasma; onay sozleri evet/tamam/olur/ok aracli kalir)
const PURE_CHAT_GREETINGS = /^(?:hey\s+mergen[,\s]*|mergen[,\s]*)?(?:merhaba|selam|selamlar|gunaydin|iyi\s+(?:aksamlar|geceler|gunler)|nasilsin\w*|naber|tesekkur\w*|sag\s*ol\w*|eyvallah|gorusuruz|gorusmek\s+uzere|hoscakal\w*|hi\b|hello\b|hey\b|thanks?\b|thank\s+you\b|good\s+(?:morning|night|evening|day)|bye\b|goodbye\b)/;
const TOOL_CLUES = /\b(?:hava\w*|weather|haber\w*|news|hatirlat\w*|remind\w*|not\b|notlar\w*|note\w*|ekle\w*|add\w*|cal\b|calin\w*|caliyor\w*|play\w*|oynat\w*|ac\b|acin\w*|acilsin\w*|open\w*|kapat\w*|close\w*|ara\b|arat\w*|arama\w*|arastir\w*|search\w*|bul\b|bulun\w*|find\w*|kur\b|kurulum\w*|set\w*|doviz\w*|altin\w*|dolar\w*|euro\w*|tl\b|usd\b|eur\b|try\b|para\b|fiyat\w*|kac\b|ne kadar|kimdir|nedir|bugun|yarin|dun|saat\w*|dakika\w*|saniye\w*|gun\b|hafta\w*|ay\b|yil\w*|pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar|today|tomorrow|yesterday|hour\w*|minute\w*|second\w*|day\b|week\w*|month\w*|year\w*|liste\w*|gorev\w*|todo\w*|task\w*|mail\w*|e-?posta\w*|video\w*|gorsel\w*|resim\w*|muzik\w*|sarki\w*|ses\b|sesi\b|sesini\b|volume\w*|pencere\w*|uygulama\w*|program\w*|hesap\w*|kasa\w*|sil\b|silinsin\w*|delete\w*|iptal\w*|cancel\w*|durdur\w*|stop\w*|geri al\w*|undo\w*|workflow\w*|skill\w*|otomasyon\w*)\b/;

function isPureChat(text, env = process.env) {
  if (env && env.MERGEN_CHAT_NO_TOOLS === '0') return false;
  const raw = String(text || '').trim();
  if (!raw || /[\?\d]/.test(raw)) return false;
  const s = norm(raw);
  if (!PURE_CHAT_GREETINGS.test(s)) return false;
  if (TOOL_CLUES.test(s)) return false;
  return true;
}

module.exports = { assess, summary, norm, CHAT, TOOL_CLUES, PURE_CHAT_GREETINGS, isPureChat, HIGH, MEDIUM, HARD_KINDS };
