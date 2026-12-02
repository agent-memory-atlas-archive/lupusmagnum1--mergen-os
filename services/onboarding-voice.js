// Mergen OS - Sesle kurulum icin MODELSIZ cok dilli ayristirici (onboarding-voice/1; docs/LANSMAN-TASARIM-PLANI.md §1).
// Kurulum sihirbazi (apps/hud/welcome.html) yerel konusma tanimadan gelen metni burada anlar; dil modeli anahtari yokken de calisir.
// - 12 dil: en, tr, es, fr, de, it, pt, ru, ar, ja, ko, zh-CN. Her dilde evet/hayir/geri/tekrar/atla/devam/sesi kapat sozlugu,
//   "benim adim ... / my name is ..." kaliplari, saat ("dokuzda", "9 am", "21:00", "九点半") ve sayi ayristirma, seceneklerden en yakini.
// - Rehberli esligin modelsiz "tamam/geri/tekrar" sozlugu (services/operator/guides.js CONTROL) Turkce ve Ingilizce icin yeniden kullanilir.
// - Saf islevler: ag, dosya, veritabani, gunluk yok. Metin saklanmaz. API anahtari bu yoldan hic gecmez (sihirbaz o adimda dinlemez).
'use strict';
const { CONTROL: GUIDE } = require('./operator/guides');

const VERSION = 'onboarding-voice/1';
const LANGS = Object.freeze(['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN']);
const CJK = new Set(['ja', 'zh-CN']);   // bosluksuz yazilan diller: alt dizgi eslesmesi

// Sozluk: yes / no / back / repeat / skip / next / stop. Ingilizce her dilde yedek olarak da denenir ("ok", "yes" yaygin).
const WORDS = {
  en: { yes: ['yes', 'yeah', 'yep', 'sure', 'correct', 'right', 'that is right', "that's right", 'exactly', 'of course', 'ok', 'okay'], no: ['no', 'nope', 'not', 'wrong', 'incorrect', 'no thanks', 'not really'],
    back: ['back', 'go back', 'previous'], repeat: ['repeat', 'again', 'say again', 'say that again', 'pardon', 'what'], skip: ['skip', 'skip it', 'skip this', 'later', 'pass', 'not now'],
    next: ['next', 'continue', 'next step', 'go on', 'done'], stop: ['stop voice', 'stop listening', 'voice off', 'stop talking', 'be quiet'] },
  tr: { yes: ['evet', 'evt', 'doğru', 'dogru', 'aynen', 'tabii', 'tabi', 'olur', 'tamam', 'peki', 'elbette', 'kesinlikle', 'doğru evet'], no: ['hayır', 'hayir', 'yok', 'yanlış', 'yanlis', 'değil', 'degil', 'istemiyorum', 'olmaz'],
    back: ['geri', 'geri dön', 'geri don', 'önceki', 'onceki', 'önceki adım', 'onceki adim'], repeat: ['tekrar', 'tekrarla', 'tekrar söyle', 'tekrar soyle', 'bir daha', 'yeniden söyle', 'efendim', 'anlamadım', 'anlamadim'],
    skip: ['atla', 'geç', 'gec', 'boş ver', 'bos ver', 'sonra', 'şimdilik geç', 'simdilik gec', 'pas'], next: ['devam', 'devam et', 'ileri', 'sonraki', 'sonraki adım', 'sonraki adim', 'bitti', 'tamamdır', 'tamamdir'], stop: ['sesi kapat', 'sesli kurulumu durdur', 'dinlemeyi durdur', 'sus', 'sessiz ol'] },
  es: { yes: ['sí', 'si', 'claro', 'correcto', 'exacto', 'vale', 'de acuerdo', 'por supuesto', 'eso es'], no: ['no', 'incorrecto', 'para nada', 'no gracias'],
    back: ['atrás', 'atras', 'volver', 'anterior'], repeat: ['repite', 'repetir', 'otra vez', 'de nuevo', 'cómo', 'como'], skip: ['saltar', 'omitir', 'salta', 'luego', 'más tarde', 'mas tarde'],
    next: ['siguiente', 'continuar', 'sigue', 'adelante', 'listo'], stop: ['detener voz', 'para de escuchar', 'silencio', 'apagar voz'] },
  fr: { yes: ['oui', 'ouais', "d'accord", 'exact', 'exactement', 'correct', 'bien sûr', 'bien sur', "c'est ça", "c'est ca", 'tout à fait'], no: ['non', 'pas du tout', 'incorrect', 'non merci'],
    back: ['retour', 'revenir', 'précédent', 'precedent'], repeat: ['répète', 'repete', 'répéter', 'repeter', 'encore', 'pardon', 'quoi'], skip: ['passer', 'passe', 'ignorer', 'plus tard'],
    next: ['suivant', 'continuer', 'continue', 'étape suivante', 'etape suivante', 'terminé', 'termine'], stop: ['arrête la voix', 'arrete la voix', "arrête d'écouter", 'silence', 'couper la voix'] },
  de: { yes: ['ja', 'jawohl', 'genau', 'richtig', 'stimmt', 'klar', 'natürlich', 'naturlich', 'okay', 'passt', 'jep'], no: ['nein', 'nö', 'no', 'falsch', 'stimmt nicht', 'nicht', 'nein danke'],
    back: ['zurück', 'zuruck', 'vorherige', 'vorheriger schritt'], repeat: ['wiederholen', 'nochmal', 'noch einmal', 'wie bitte', 'bitte wiederholen'], skip: ['überspringen', 'uberspringen', 'später', 'spater', 'weglassen'],
    next: ['weiter', 'nächster', 'nachster', 'nächster schritt', 'fertig', 'fortfahren'], stop: ['sprache aus', 'stimme aus', 'hör auf zuzuhören', 'ruhe', 'stopp sprache'] },
  it: { yes: ['sì', 'si', 'certo', 'esatto', 'giusto', 'corretto', 'va bene', 'certamente', 'ok'], no: ['no', 'sbagliato', 'non è giusto', 'no grazie', 'per niente'],
    back: ['indietro', 'torna indietro', 'precedente'], repeat: ['ripeti', 'ripetere', 'di nuovo', 'ancora', 'come'], skip: ['salta', 'saltare', 'dopo', 'più tardi', 'piu tardi'],
    next: ['avanti', 'continua', 'prossimo', 'successivo', 'fatto'], stop: ['ferma la voce', 'smetti di ascoltare', 'silenzio', 'spegni la voce'] },
  pt: { yes: ['sim', 'claro', 'correto', 'certo', 'exato', 'isso', 'isso mesmo', 'pode ser', 'com certeza'], no: ['não', 'nao', 'errado', 'incorreto', 'não obrigado', 'de jeito nenhum'],
    back: ['voltar', 'volta', 'anterior'], repeat: ['repete', 'repetir', 'de novo', 'outra vez', 'como'], skip: ['pular', 'pula', 'saltar', 'depois', 'mais tarde'],
    next: ['próximo', 'proximo', 'continuar', 'continua', 'seguinte', 'pronto'], stop: ['parar voz', 'parar de ouvir', 'silêncio', 'silencio', 'desligar voz'] },
  ru: { yes: ['да', 'ага', 'верно', 'правильно', 'конечно', 'точно', 'хорошо', 'да верно', 'именно'], no: ['нет', 'неверно', 'неправильно', 'не', 'нет спасибо'],
    back: ['назад', 'вернуться', 'предыдущий'], repeat: ['повтори', 'повторить', 'ещё раз', 'еще раз', 'что'], skip: ['пропустить', 'пропусти', 'потом', 'позже', 'дальше без'],
    next: ['дальше', 'далее', 'продолжить', 'следующий', 'готово'], stop: ['выключи голос', 'хватит слушать', 'тихо', 'стоп голос'] },
  ar: { yes: ['نعم', 'أجل', 'اجل', 'صحيح', 'بالتأكيد', 'طبعا', 'طبعاً', 'تمام', 'حسنا', 'حسناً', 'ايوه', 'أيوه'], no: ['لا', 'كلا', 'خطأ', 'غير صحيح', 'لا شكرا'],
    back: ['رجوع', 'ارجع', 'السابق', 'عودة'], repeat: ['كرر', 'أعد', 'اعد', 'مرة أخرى', 'مرة اخرى', 'ماذا'], skip: ['تخطى', 'تخط', 'تجاوز', 'لاحقا', 'لاحقاً'],
    next: ['التالي', 'استمر', 'تابع', 'متابعة', 'انتهيت'], stop: ['أوقف الصوت', 'اوقف الصوت', 'توقف عن الاستماع', 'اسكت'] },
  ja: { yes: ['はい', 'ええ', 'うん', 'そうです', 'そう', '正しい', '合ってる', '合っています', 'オーケー', 'いいよ', 'いいです', 'お願いします'], no: ['そうじゃない', 'そうではない', 'いいえ', 'いや', 'ちがう', '違う', '違います', 'ちがいます', 'だめ', 'ダメ', 'いらない'],
    back: ['戻る', 'もどる', '前へ', '前に戻る'], repeat: ['もう一度', 'もういちど', '繰り返して', 'くりかえして', 'なに', '何'], skip: ['スキップ', '飛ばす', 'とばす', 'あとで', '後で'],
    next: ['次', 'つぎ', '次へ', '続ける', 'つづける', '進む', '完了'], stop: ['音声を止めて', '音声オフ', '聞くのをやめて', '静かに'] },
  ko: { yes: ['네', '예', '응', '맞아요', '맞아', '맞습니다', '그래요', '좋아요', '좋아', '물론', '오케이'], no: ['아니요', '아니오', '아니', '아뇨', '틀려요', '틀렸어요', '싫어요'],
    back: ['뒤로', '이전', '돌아가기', '이전 단계'], repeat: ['다시', '다시 말해', '다시 말해 주세요', '반복', '뭐라고요'], skip: ['건너뛰기', '건너뛰어', '넘어가', '나중에', '스킵'],
    next: ['다음', '계속', '다음 단계', '진행', '완료'], stop: ['음성 꺼', '음성 끄기', '듣기 중지', '조용히'] },
  'zh-CN': { yes: ['是', '是的', '对', '对的', '好', '好的', '没错', '可以', '行', '正确', '嗯'], no: ['不', '不是', '不对', '不要', '错', '错了', '不行', '没有'],
    back: ['返回', '后退', '上一步', '回去'], repeat: ['再说一遍', '重复', '再来一次', '什么'], skip: ['跳过', '以后再说', '稍后', '先不'],
    next: ['下一步', '继续', '下一个', '完成', '好了'], stop: ['关闭语音', '停止语音', '别听了', '安静'] },
};
// Rehberli eslik sozlugu (tamam/geri/tekrar) Turkce + Ingilizce icin aynen eklenir: iki ozellik ayni kelimeleri anlar.
for (const w of GUIDE.next) { const l = /[ıöüşçğ]|^(tamam|bitti|oldu|yaptim|sonraki|devam|ileri)/.test(w) ? 'tr' : 'en'; if (!WORDS[l].next.includes(w) && !WORDS[l].yes.includes(w)) WORDS[l].next.push(w); }
for (const k of ['back', 'repeat']) for (const w of GUIDE[k]) { const l = /^[a-z ]+$/.test(w) && !/^(geri|tekrar|bir daha|onceki)/.test(w) ? 'en' : 'tr'; if (!WORDS[l][k].includes(w)) WORDS[l][k].push(w); }

const FILLER = {
  en: ['please', 'mergen', 'hey', 'um', 'uh', 'well', 'thanks', 'thank you'], tr: ['lütfen', 'lutfen', 'mergen', 'hey', 'şey', 'sey', 'ee', 'yani', 'teşekkürler'], es: ['por favor', 'mergen', 'eh', 'bueno', 'gracias'],
  fr: ["s'il te plaît", "s'il vous plaît", 'mergen', 'euh', 'bon', 'merci'], de: ['bitte', 'mergen', 'äh', 'ähm', 'also', 'danke'], it: ['per favore', 'mergen', 'ehm', 'beh', 'grazie'],
  pt: ['por favor', 'mergen', 'bom','obrigado', 'obrigada'], ru: ['пожалуйста', 'мерген', 'mergen', 'э', 'ну', 'спасибо'], ar: ['من فضلك', 'لو سمحت', 'ميرغن', 'mergen', 'شكرا'],
  ja: ['ください', 'お願いします', 'mergen', 'メルゲン', 'えーと', 'あの'], ko: ['주세요', 'mergen', '메르겐', '저기'], 'zh-CN': ['请', 'mergen', '麦根', '那个', '啊'],
};

const lc = (s, lang) => String(s == null ? '' : s).normalize('NFC').toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en').replace(/[’‘`´]/g, "'");
function langOf(l) { l = String(l || ''); if (LANGS.includes(l)) return l; const b = l.split('-')[0].toLowerCase(); if (b === 'zh') return 'zh-CN'; return LANGS.includes(b) ? b : 'en'; }
// Rakamlar: Arapca-Hint, Farsca ve tam genislik rakamlar ASCII'ye
function digits(s) { return String(s).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0)).replace(/[０-９]/g, d => String(d.charCodeAt(0) - 0xff10)).replace(/：/g, ':'); }
function norm(text, lang) {
  lang = langOf(lang); let s = digits(lc(text, lang)).replace(/[“”"«»„()[\]{}…!?¿¡;,。、！？，．・「」『』؟،]+/g, ' ').replace(/(\D)\.(?!\d)/g, '$1 ').replace(/\s+/g, ' ').trim();
  for (const f of [...(FILLER[lang] || []), ...FILLER.en]) { const e = esc(f); s = CJK.has(lang) ? s.split(f).join(' ') : s.replace(new RegExp('(^|\\s)' + e + '(?=\\s|$)', 'g'), ' '); }
  return s.replace(/\s+/g, ' ').trim();
}
function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function wordsFor(lang, kind) { lang = langOf(lang); const own = (WORDS[lang] && WORDS[lang][kind]) || []; return lang === 'en' ? own : own.concat(WORDS.en[kind]); }

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d0 = new Uint8Array(n + 1);
  const d1 = new Uint8Array(n + 1);
  for (let j = 0; j <= n; j++) d0[j] = j;
  for (let i = 1; i <= m; i++) {
    d1[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      d1[j] = Math.min(d0[j] + 1, d1[j - 1] + 1, d0[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) d0[j] = d1[j];
  }
  return d0[n];
}

// Tam kontrol sozu mu? ("geri", "tekrar", "atla", "devam", "sesi kapat"). Cumle icinde gecen kelime kontrol sayilmaz.
// Tek sozcuklu yanitta komut sozcugune Levenshtein mesafesi <= 1 (4+ harfli sozcuklerde) ise komut sayilir ("giri" -> "back", "gery" -> "back", "tekrarr" -> "repeat").
function control(text, lang) {
  const t = norm(text, lang); if (!t || t.length > 40) return null;
  for (const k of ['stop', 'back', 'repeat', 'skip', 'next']) if (wordsFor(lang, k).some(w => lc(w, lang) === t)) return k;
  if (!t.includes(' ') && t.length >= 3) {
    for (const k of ['stop', 'back', 'repeat', 'skip', 'next']) {
      for (const w of wordsFor(lang, k)) {
        const lw = lc(w, lang);
        if (!lw.includes(' ') && lw.length >= 4 && Math.abs(t.length - lw.length) <= 1) {
          if (lev(t, lw) <= 1) return k;
        }
      }
    }
  }
  return null;
}
// Evet / hayir: tam eslesme ya da cumlenin ilk sozu ("evet dogru", "no, it's wrong"; CJK: basta). Bulunamazsa null.
function yesNo(text, lang) {
  lang = langOf(lang); const t = norm(text, lang); if (!t) return null;
  const starts = w => { w = lc(w, lang); if (t === w) return true; if (CJK.has(lang) || (lang === 'ko' && !w.includes(' '))) return t.startsWith(w); return t.startsWith(w + ' '); };
  const no = wordsFor(lang, 'no'), yes = wordsFor(lang, 'yes');
  // Uzun sozler once: "no thanks" > "no", "不是" > "不", "doğru evet" > "doğru"
  const order = arr => arr.slice().sort((a, b) => b.length - a.length);
  const n = order(no).find(starts), y = order(yes).find(starts);
  if (n && y) return n.length >= y.length ? false : true;
  if (n) return false; if (y) return true;
  return null;
}

// Ad kaliplari: yakalanan kisim ad. Kalip yoksa ve soz 1-3 kelimeyse sozun kendisi ad sayilir.
const NAME_RX = {
  en: [/^(?:my name is|my name's|the name is|i am|i'm|im|call me|it's|it is|this is|you can call me)\s+(.+)$/],
  tr: [/^(?:benim adım|benim adim|adım|adim|ismim|benim ismim|bana)\s+(.+?)(?:\s+(?:de|diyebilirsin|diye hitap et|diyebilirsiniz))?$/, /^(.+?)\s+(?:de|diyebilirsin|diyebilirsiniz)$/, /^ben\s+(.+)$/],
  es: [/^(?:me llamo|mi nombre es|soy|llámame|llamame|puedes llamarme)\s+(.+)$/],
  fr: [/^(?:je m'appelle|je m appelle|mon nom est|mon prénom est|mon prenom est|je suis|appelle-moi|appelle moi|tu peux m'appeler)\s+(.+)$/],
  de: [/^(?:ich heiße|ich heisse|mein name ist|ich bin|nenn mich|nenne mich|du kannst mich)\s+(.+?)(?:\s+nennen)?$/],
  it: [/^(?:mi chiamo|il mio nome è|il mio nome e|sono|chiamami|puoi chiamarmi)\s+(.+)$/],
  pt: [/^(?:meu nome é|meu nome e|me chamo|eu me chamo|eu sou|sou|pode me chamar de|me chame de)\s+(.+)$/],
  ru: [/^(?:меня зовут|моё имя|мое имя|зовите меня|зови меня|я)\s+(.+)$/],
  ar: [/^(?:أنا اسمي|انا اسمي|أنا اسمية|انا اسمية|اسمي|إسمي|اسمية|إسمية|اسميه|إسميه|اسمى|إسمى|أنا|انا|ناديني|نادني)\s+(.+)$/],
  ja: [/^(?:私の名前は|わたしの名前は|わたしのなまえは|僕の名前は|名前は|私は|わたしは|僕は|ぼくは)\s*(.+?)(?:です|だよ|と申します|といいます|と言います|と呼んでください|と呼んで)?$/, /^(.+?)(?:です|と申します|といいます|と言います|と呼んでください|と呼んで)$/],
  ko: [/^(?:제 이름은|내 이름은|저는|나는|전)\s*(.+?)(?:입니다|이에요|예요|이야|라고 합니다|라고 해요|라고 불러 주세요|라고 불러줘|라고 불러)?$/, /^(.+?)(?:입니다|이에요|예요|라고 합니다|라고 불러 주세요|라고 불러줘|라고 불러)$/],
  'zh-CN': [/^(?:我叫|我的名字是|我的名字叫|我是|叫我|你可以叫我)\s*(.+?)(?:吧)?$/],
};
function cap(s, lang) { return s.split(' ').map(w => w ? w[0].toLocaleUpperCase(lang === 'tr' ? 'tr' : 'en') + w.slice(1) : w).join(' '); }
const exactYesNo = (t, lang) => { const n = norm(t, lang); return ['yes', 'no'].some(k => wordsFor(lang, k).some(w => lc(w, lang) === n)); };
function name(text, lang) {
  lang = langOf(lang); const raw = String(text || '').trim(); let t = norm(raw, lang); if (!t) return null;
  let got = null; for (const rx of (NAME_RX[lang] || []).concat(lang === 'en' ? [] : NAME_RX.en)) { const m = t.match(rx); if (m && m[1]) { got = m[1]; break; } }
  if (!got) { const n = t.split(' ').length; if (CJK.has(lang) || lang === 'ko' ? t.length <= 8 : n <= 3) got = t; }
  if (!got) return null;
  got = got.replace(/['’](?:dır|dir|dur|dür|tır|tir|tur|tür|ım|im|um|üm|yım|yim)$/u, '').replace(/\s+(?:dır|dir)$/u, '').replace(/[.\s]+$/, '').trim();
  if (!got || got.length > 40 || (!CJK.has(lang) && got.split(' ').length > 3) || /\d/.test(got) || control(got, lang) || exactYesNo(got, lang)) return null;
  // Sozlukteki yazilisi korunur (buyuk harf): ham metinde ayni harflerle geciyorsa oradan alinir
  const i = lc(raw, lang).indexOf(got); const orig = i >= 0 ? raw.slice(i, i + got.length) : got;
  return /\p{Ll}/u.test(orig[0] || '') ? cap(orig, lang) : orig;
}

// Saat sozlukleri: kelime -> sayi (1-12), yarim, oglen/gece yarisi, ogleden sonra / sabah isaretleri
const NUM = {
  en: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 },
  tr: { 'on bir': 11, 'on iki': 12, onbir: 11, oniki: 12, bir: 1, iki: 2, 'üç': 3, uc: 3, 'dört': 4, dort: 4, 'beş': 5, bes: 5, 'altı': 6, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10 },
  es: { una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 },
  fr: { une: 1, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12 },
  de: { eins: 1, ein: 1, eine: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, 'zwölf': 12, zwolf: 12 },
  it: { una: 1, uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12 },
  pt: { uma: 1, um: 1, duas: 2, dois: 2, 'três': 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 },
  ru: { 'один': 1, 'час': 1, 'два': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10, 'одиннадцать': 11, 'двенадцать': 12 },
  ar: { 'الحادية عشرة': 11, 'الحادية عشر': 11, 'الثانية عشرة': 12, 'الثانية عشر': 12, 'الواحدة': 1, 'الثانية': 2, 'الثالثة': 3, 'الرابعة': 4, 'الخامسة': 5, 'السادسة': 6, 'السابعة': 7, 'الثامنة': 8, 'التاسعة': 9, 'العاشرة': 10,
    'واحدة': 1, 'اثنتين': 2, 'ثلاثة': 3, 'أربعة': 4, 'اربعة': 4, 'خمسة': 5, 'ستة': 6, 'سبعة': 7, 'ثمانية': 8, 'تسعة': 9, 'عشرة': 10 },
  ko: { '열한': 11, '열두': 12, '한': 1, '두': 2, '세': 3, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10 },
};
const TR_SUFFIX = ['', 'da', 'de', 'ta', 'te', "'da", "'de", "'ta", "'te", 'a', 'e', 'ya', 'ye', "'a", "'e", "'ya", "'ye", 'den', 'dan', 'ten', 'tan', "'den", "'dan", "'ten", "'tan"];
const HALF = { en: /\bhalf past (\d{1,2})\b/, tr: /\b(\d{1,2})\s*(?:'?(?:da|de|ta|te))?\s*buçuk|\b(\d{1,2})\s*(?:'?(?:da|de|ta|te))?\s*bucuk/, es: /\b(\d{1,2}) y media\b/, fr: /\b(\d{1,2})\s*(?:h|heures?)?\s*et demie?\b/, it: /\b(\d{1,2}) e mezz[ao]\b/, pt: /\b(\d{1,2}) e meia\b/,
  ru: /\b(\d{1,2})\s*(?:часов|часа|час)?\s*тридцать\b/, ar: /(\d{1,2})\s*(?:و\s*)?النصف|(\d{1,2})\s*ونص/, ja: /(\d{1,2})時半/, ko: /(\d{1,2})시\s*반/, 'zh-CN': /(\d{1,2})[点點]半/ };
const PM = { en: /\b(pm|p m|evening|tonight|night|afternoon)\b/, tr: /(akşam|aksam|öğleden sonra|ogleden sonra|gece)/, es: /\b(de la tarde|de la noche|pm)\b/, fr: /\b(du soir|de l'après-midi|de l apres-midi|de l'apres-midi|pm)\b/, de: /\b(abends|nachmittags|am abend|am nachmittag|pm)\b/,
  it: /\b(di sera|del pomeriggio|di notte|pm)\b/, pt: /\b(da tarde|da noite|pm)\b/, ru: /(вечера|вечером|дня|ночи)/, ar: /(مساء|مساءً|المساء|بعد الظهر|ليلا|ليلاً)/, ja: /(午後|夜|夕方)/, ko: /(오후|저녁|밤)/, 'zh-CN': /(下午|晚上|傍晚)/ };
const AM = { en: /\b(am|a m|morning)\b/, tr: /(sabah)/, es: /\b(de la mañana|am)\b/, fr: /\b(du matin|am)\b/, de: /\b(morgens|vormittags|am morgen|am)\b/, it: /\b(di mattina|del mattino|am)\b/, pt: /\b(da manhã|da manha|am)\b/,
  ru: /(утра|утром)/, ar: /(صباحا|صباحاً|الصباح)/, ja: /(午前|朝)/, ko: /(오전|아침)/, 'zh-CN': /(上午|早上|早晨)/ };
const NOON = { en: [/\bnoon\b/, /\bmidnight\b/], tr: [/öğle(?!den)|ogle(?!den)/, /gece yarısı|gece yarisi/], es: [/mediodía|mediodia/, /medianoche/], fr: [/\bmidi\b/, /minuit/], de: [/\bmittag\b/, /mitternacht/], it: [/mezzogiorno/, /mezzanotte/],
  pt: [/meio-dia|meio dia/, /meia-noite|meia noite/], ru: [/полдень/, /полночь/], ar: [/الظهيرة|^الظهر$/, /منتصف الليل/], ja: [/正午/, /真夜中|午前0時/], ko: [/정오/, /자정/], 'zh-CN': [/中午/, /午夜|半夜/] };

// Cince/Japonca rakam sozcukleri -> sayi (一..九十九)
const HAN = { 〇: 0, 零: 0, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function hanNum(s) { if (!/[十百]/.test(s)) return s.split('').reduce((n, c) => n * 10 + HAN[c], 0); let n = 0, cur = 0; for (const c of s) { if (c === '十') { n += (cur || 1) * 10; cur = 0; } else if (c === '百') { n += (cur || 1) * 100; cur = 0; } else cur = HAN[c]; } return n + cur; }
function hanDigits(s) { return s.replace(/[〇零一二两兩三四五六七八九十百]+/g, m => String(hanNum(m))); }

function wordsToDigits(t, lang) {
  if (lang === 'ja' || lang === 'zh-CN') return hanDigits(t);
  const map = NUM[lang]; if (!map) return t;
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  if (lang === 'ko') { for (const k of keys) t = t.replace(new RegExp('(^|\\s)' + esc(k) + '\\s*시', 'g'), (m, a) => a + map[k] + '시'); return t; }
  if (lang === 'tr') {
    for (const k of keys.filter(k => k.includes(' '))) t = t.replace(new RegExp('(^|\\s)' + esc(k) + "((?:'?[a-zçğıöşü]{0,3}))(?=\\s|$)", 'g'), (m, a, suf) => TR_SUFFIX.includes(suf) ? a + map[k] + suf : m);
    return t.split(' ').map(tok => { for (const k of keys) if (!k.includes(' ') && tok.startsWith(k) && TR_SUFFIX.includes(tok.slice(k.length))) return map[k] + tok.slice(k.length); return tok; }).join(' ');
  }
  for (const k of keys) t = t.replace(new RegExp('(^|\\s)' + esc(k) + '(?=\\s|$)', 'gu'), (m, a) => a + map[k]);
  return t;
}
const pad = n => String(n).padStart(2, '0');
// Saat: "HH:MM" ya da null
function time(text, lang) {
  lang = langOf(lang); let t = norm(text, lang); if (!t) return null;
  t = wordsToDigits(t, lang);
  const isPm = PM[lang] && PM[lang].test(t) || PM.en.test(t), isAm = AM[lang] && AM[lang].test(t) || AM.en.test(t);
  let h = null, m = 0, got = false;
  const nn = NOON[lang] || NOON.en; if (!/\d/.test(t)) { if (nn[0].test(t)) return '12:00'; if (nn[1].test(t)) return '00:00'; }
  const half = HALF[lang] && t.match(HALF[lang]);
  if (lang === 'de' && /\bhalb\s+(\d{1,2})\b/.test(t)) { const x = Number(t.match(/\bhalb\s+(\d{1,2})\b/)[1]); h = (x + 11) % 12 || 12; m = 30; got = true; }   // "halb zehn" = 9:30
  else if (half) { h = Number(half[1] || half[2]); m = 30; got = true; }
  if (!got) { const c = t.match(/(\d{1,2})\s*(?::|\.|h|uhr|heures?|ч|時|시|[点點])\s*(\d{2})(?!\d)/) || t.match(/(\d{1,2}):(\d{2})/); if (c) { h = Number(c[1]); m = Number(c[2]); got = true; } }
  if (!got) { const c = t.match(/(\d{1,2})\s*(?:時|시|[点點])\s*(\d{1,2})\s*(?:分|분)/); if (c) { h = Number(c[1]); m = Number(c[2]); got = true; } }
  if (!got) { const c = t.match(/(?:^|[^\d])(\d{1,2})(?!\d)/); if (c) { h = Number(c[1]); got = true; } }
  if (!got || h == null || h > 24 || m > 59) return null;
  if (h === 24) h = 0;
  if (isPm && h < 12) h += 12; else if (isAm && h === 12) h = 0;
  return pad(h) + ':' + pad(m);
}
// Sayi (saat ucreti gibi): rakamla yazilan sayi; binlik ayirici ("1.000", "1 000", "1,000") ve 二百五十 gibi CJK sayilar
function number(text, lang) {
  lang = langOf(lang); let t = digits(lc(text, lang)); if (CJK.has(lang)) t = hanDigits(t);
  const m = t.match(/\d{1,3}(?:[.,  ]\d{3})+(?![\d])|\d+(?:[.,]\d+)?/); if (!m) return null;
  let s = m[0]; if (/^\d{1,3}(?:[.,  ]\d{3})+$/.test(s)) s = s.replace(/[.,  ]/g, ''); else s = s.replace(',', '.');
  const n = Number(s); return Number.isFinite(n) ? n : null;
}

// Hepsi / hicbiri
const ALL = { en: ['all', 'all of them', 'everything'], tr: ['hepsi', 'hepsini', 'tümü', 'tumu', 'hepsi olsun'], es: ['todos', 'todo', 'todas'], fr: ['tous', 'tout', 'toutes'], de: ['alle', 'alles'], it: ['tutti', 'tutto', 'tutte'], pt: ['todos', 'tudo', 'todas'], ru: ['все', 'всё', 'всe'], ar: ['الكل', 'جميعها', 'كلها'], ja: ['全部', 'すべて', '全て'], ko: ['전부', '모두', '다'], 'zh-CN': ['全部', '都要', '所有'] };
const NONE = { en: ['none', 'nothing', 'none of them'], tr: ['hiçbiri', 'hicbiri', 'hiçbirini', 'hiç', 'hic'], es: ['ninguno', 'ninguna', 'nada'], fr: ['aucun', 'aucune', 'rien'], de: ['keine', 'keins', 'nichts'], it: ['nessuno', 'niente'], pt: ['nenhum', 'nenhuma', 'nada'], ru: ['ничего', 'никакие', 'ни одного'], ar: ['لا شيء', 'ولا واحد'], ja: ['なし', 'どれも', '何も'], ko: ['없음', '없어', '아무것도'], 'zh-CN': ['都不要', '都不', '没有'] };
const ORD = { en: ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'], tr: ['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci'], es: ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'séptimo'],
  fr: ['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième'], de: ['erste', 'zweite', 'dritte', 'vierte', 'fünfte', 'sechste', 'siebte'], it: ['primo', 'secondo', 'terzo', 'quarto', 'quinto', 'sesto', 'settimo'],
  pt: ['primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo'], ru: ['первый', 'второй', 'третий', 'четвёртый', 'пятый', 'шестой', 'седьмой'], ar: ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع'],
  ja: ['一番目', '二番目', '三番目', '四番目', '五番目', '六番目', '七番目'], ko: ['첫 번째', '두 번째', '세 번째', '네 번째', '다섯 번째', '여섯 번째', '일곱 번째'], 'zh-CN': ['第一', '第二', '第三', '第四', '第五', '第六', '第七'] };
const has = (t, w, lang) => { w = lc(w, lang); return CJK.has(lang) ? t.includes(w) : new RegExp('(^|\\s)' + esc(w) + '(?=\\s|$)', 'u').test(t); };

function tokens(s) { return s.split(/[\s&/·,+\-—–:]+/).filter(w => w.length >= 2); }
function bigrams(s) { s = s.replace(/\s+/g, ''); const out = new Set(); for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2)); return out; }
// Bir secenegin soze benzerligi (0..1+): etiket tamamen geciyorsa en yuksek; yoksa kelime kokleri (ilk 4 harf) ya da CJK iki-harf ortusmesi
function score(t, labels, lang, common) {
  let best = 0;
  for (const raw of labels || []) {
    const l = norm(raw, lang); if (!l) continue;
    if (t === l) return 2; if (t.includes(l) && l.length >= 2) { best = Math.max(best, 1 + Math.min(l.length, 40) / 100); continue; }
    if (CJK.has(lang) || lang === 'ko' || /[぀-鿿가-힯]/.test(l)) { const a = bigrams(l), b = bigrams(t); if (!a.size) continue; let k = 0; for (const x of a) if (b.has(x)) k++; best = Math.max(best, k / a.size); continue; }
    const lt = tokens(l).filter(w => !(common && common.has(w))); if (!lt.length) continue; const tt = tokens(t);
    let k = 0; for (const w of lt) if (tt.some(x => x === w || (w.length >= 4 && x.length >= 4 && x.slice(0, 4) === w.slice(0, 4)))) k++;
    best = Math.max(best, k / lt.length);
  }
  return best;
}
// Birden cok secenekte gecen kelime ("Mergen AI / Mergen OS" icindeki "mergen") ayirt etmez: kelime ortusmesinde sayilmaz
function commonTokens(opts, lang) {
  const seen = new Map(); opts.forEach((o, i) => { for (const l of o.labels || []) for (const w of tokens(norm(l, lang))) { if (!seen.has(w)) seen.set(w, new Set()); seen.get(w).add(i); } });
  return new Set([...seen].filter(([, s]) => s.size >= 2).map(([w]) => w));
}
function ordinal(t, lang, n) {
  const list = (ORD[lang] || []).concat(lang === 'en' ? [] : ORD.en);
  for (let i = 0; i < n; i++) { if (list.some((w, j) => j % 7 === i && has(t, w, lang))) return i; }
  const d = t.match(/^(?:\D*\s)?(\d)(?:\s\D*)?$/); if (d && Number(d[1]) >= 1 && Number(d[1]) <= n) return Number(d[1]) - 1;
  return -1;
}
// Tek secim: options = [{ value, labels: ['Dengeli', 'Balanced', ...] }]. En yakin deger ya da null (esitlik ya da cok zayif benzerlik).
function choice(text, lang, options) {
  lang = langOf(lang); const t = norm(text, lang); const opts = Array.isArray(options) ? options.slice(0, 20) : []; if (!t || !opts.length) return null;
  const common = commonTokens(opts, lang); const sc = opts.map(o => score(t, o.labels, lang, common));
  const max = Math.max(...sc); if (max >= 0.5 && sc.filter(x => x === max).length === 1) return opts[sc.indexOf(max)].value;
  const o = ordinal(t, lang, opts.length); return o >= 0 ? opts[o].value : null;
}
// Coklu secim: soylenen her secenek; "hepsi" -> hepsi, "hicbiri" -> bos dizi. Hicbir sey anlasilmazsa null.
function multi(text, lang, options) {
  lang = langOf(lang); const t = norm(text, lang); const opts = Array.isArray(options) ? options.slice(0, 20) : []; if (!t || !opts.length) return null;
  const any = (dict) => (dict[lang] || []).concat(lang === 'en' ? [] : dict.en).some(w => has(t, w, lang));
  if (any(NONE)) return []; if (any(ALL)) return opts.map(o => o.value);
  const common = commonTokens(opts, lang); const out = opts.filter(o => score(t, o.labels, lang, common) >= 0.5).map(o => o.value);
  return out.length ? out : null;
}
// Serbest metin (sehir gibi): bastaki "I live in / ben ... yasiyorum" gibi kaliplar atilmaz; yalniz noktalama ve dolgu temizlenir.
function freeText(text, lang) { const t = String(text || '').replace(/[.!?。！？]+$/u, '').replace(/\s+/g, ' ').trim(); return t && t.length <= 80 ? t : null; }

// Tek giris noktasi: { control } ya da { value } ya da { value: null } (anlasilmadi). expect: yesno | name | time | number | choice | multi | text | control
function understand(text, { lang = 'en', expect = 'control', options = [] } = {}) {
  lang = langOf(lang); const raw = String(text == null ? '' : text).slice(0, 400);
  const c = control(raw, lang);
  if (c && !(expect === 'yesno' && c === 'next' && yesNo(raw, lang) !== null)) return { control: c, value: null };
  let value = null;
  if (expect === 'yesno') value = yesNo(raw, lang);
  else if (expect === 'name') value = name(raw, lang);
  else if (expect === 'time') value = time(raw, lang);
  else if (expect === 'number') value = number(raw, lang);
  else if (expect === 'choice') value = choice(raw, lang, options);
  else if (expect === 'multi') value = multi(raw, lang, options);
  else if (expect === 'text') value = freeText(raw, lang);
  return { control: null, value };
}

module.exports = { VERSION, LANGS, WORDS, langOf, norm, control, yesNo, name, time, number, choice, multi, understand };
