'use strict';
// Metnin dili (on iki dil): sesli yanitin hangi dilde seslendirilecegini secer. Kullanici karari (2026-10-16):
// soru hangi dildeyse sesli yanit o dilde. HUD'daki sezgiyle ayni yontem (apps/hud/assets/hud-voice-replies.js detect).
// Yazi sistemi ayirt ediciyse dogrudan o dil; Latin alfabeli dillerde sik sozcukler + o dile ozgu harfler. Donus: dil kodu.

const WORDS = {
  en: ' the and is are you your for with this that have was not what will can from it of to in on how why when where who please do does my me open play stop show tell read today weather notifications search write ',
  tr: ' ve bir bu için icin değil evet hayır tamam merhaba nasıl şu ama çok var yok ile daha gibi mi mı ne neden nerede kim lütfen benim bana et yap olan olarak kadar sonra önce onay onayla aktif aktive çalıştır göster getir ara bul oku aç ac kapat kur kurulum yükle yukle kaldır kaldir sil ekle listele al defteri defterini hesap makinesi makinesini dosya klasor masaustu indirilenler belgeler hatirlat hatirlatici zamanlayici uygulama program ',
  de: ' der die das und ist nicht ich sie mit ein eine für auf den dem zu wir auch es von haben wird sind wie was warum bitte mein mir ',
  es: ' el la los las y es no un una para con que por del está como más pero su al lo se qué cómo por favor mi me ',
  fr: ' le la les et est pas un une pour avec que dans des du vous je il elle ce qui au sur ne en comment pourquoi mon moi quel quelle fait ',
  it: ' il la e è non un una per con che di del della sono come più ma lo gli le si anche perché cosa mio mi ',
  pt: ' o a os as e é não um uma para com que de do da em está como mais mas se por ao na no você meu ',
};
const HINTS = { tr: /[ğışİçöü]/gi, de: /[äßöü]/gi, es: /[ñ¿¡]/gi, fr: /[êëœù]/gi, it: /[ìò]/gi, pt: /[ãõ]/gi };
const LANGS = Object.freeze(['tr', 'en', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN', 'hi']);

function guess(text, fallback = 'tr') {   // kanit yoksa varsayilan dil (Turkce): "Bildirimleri oku." Ingilizce sanilmasin
  const t = String(text || '');
  if (/[؀-ۿ]/.test(t)) return 'ar';
  if (/[가-힯ᄀ-ᇿ]/.test(t)) return 'ko';
  if (/[぀-ヿ]/.test(t)) return 'ja';
  if (/[Ѐ-ӿ]/.test(t)) return 'ru';
  if (/[ऀ-ॿ]/.test(t)) return 'hi';
  if (/[一-鿿]/.test(t)) return 'zh-CN';
  if (/[ğışİĞİŞ]/.test(t)) return 'tr';   // Turkceye ozgu harfler: tartismasiz Turkce
  const words = t.toLowerCase().split(/[^a-zà-ÿğışœ]+/).filter(Boolean);
  let best = null, top = 0, tie = false;
  for (const l of Object.keys(WORDS)) {
    let n = 0; for (const w of words) if (WORDS[l].includes(' ' + w + ' ')) n++;
    if (HINTS[l]) n += (t.match(HINTS[l]) || []).length * 2;
    if (n > top) { top = n; best = l; tie = false; } else if (n === top && n > 0) tie = true;
  }
  if (best && !tie) return best;
  if (/[çğışöüÇĞİŞÖÜ]/.test(t)) return 'tr';   // eski kural: Turkce harf varsa Turkce
  return LANGS.includes(fallback) ? fallback : 'tr';
}

module.exports = { guess, LANGS };
