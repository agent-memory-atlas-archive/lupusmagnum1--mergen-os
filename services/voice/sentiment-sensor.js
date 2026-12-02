// Mergen OS - Duyuş ve Aciliyet Sezgisi (Voice Sentiment & Urgency Sensor)
// Kullanıcının sesli ve metin komutlarındaki duygu durumunu (stres, aciliyet, memnuniyet, merak)
// sıfır gecikmeyle (yerel leksikon kuralı) analiz eder ve Mergen'in konuşma tonunu ve hızını uyarlar.

const URGENT_WORDS = [
  'acil', 'çabuk', 'hızlıca', 'hemen', 'acele', 'yetişmem lazım', 'derhal',
  'urgent', 'quickly', 'asap', 'hurry', 'fast', 'immediately', 'now'
];

const FRUSTRATED_WORDS = [
  'olmuyor', 'bozuldu', 'yine mi', 'anlamadın', 'hata verdi', 'çalışmıyor',
  'saçmalama', 'yanlış', 'bıktım', 'yeter', 'not working', 'broken', 'wrong', 'annoying'
];

const PLEASED_WORDS = [
  'harika', 'süper', 'muhteşem', 'teşekkürler', 'sağol', 'eline sağlık', 'aferin',
  'great', 'awesome', 'wonderful', 'thanks', 'thank you', 'good job', 'perfect'
];

const INQUISITIVE_WORDS = [
  'neden', 'nasıl', 'acaba', 'sebebi ne', 'mantığı nedir', 'açıklar mısın',
  'why', 'how', 'wonder', 'explain', 'tell me more'
];

class SentimentSensor {
  analyze(text) {
    if (!text || typeof text !== 'string') {
      return { urgency: 'normal', sentiment: 'neutral', voiceHint: '', speedModifier: 1.0 };
    }

    const t = text.toLowerCase().trim();
    let isUrgent = false;
    let isFrustrated = false;
    let isPleased = false;
    let isInquisitive = false;

    for (const w of URGENT_WORDS) {
      if (t.includes(w)) { isUrgent = true; break; }
    }
    for (const w of FRUSTRATED_WORDS) {
      if (t.includes(w)) { isFrustrated = true; break; }
    }
    for (const w of PLEASED_WORDS) {
      if (t.includes(w)) { isPleased = true; break; }
    }
    for (const w of INQUISITIVE_WORDS) {
      if (t.includes(w)) { isInquisitive = true; break; }
    }

    // Aciliyet ve duygu belirleme
    let urgency = isUrgent ? 'high' : 'normal';
    let sentiment = 'neutral';
    let speedModifier = 1.0;
    let voiceHint = '';

    if (isFrustrated) {
      sentiment = 'frustrated';
      speedModifier = 1.05;
      voiceHint = '\n(Duyuş: Kullanıcı bir aksaklık veya zorluk yaşıyor. Asla savunmaya geçme veya gereksiz özür dileme; son derece net, çözüm odaklı ve doğrudan sonuca yönelik konuş.)';
    } else if (isUrgent) {
      sentiment = 'urgent';
      speedModifier = 1.15;
      voiceHint = '\n(Duyuş: Kullanıcının acelesi var. Giriş veya nezaket cümlelerini tamamen atla; tek nefeste en net ve doğrudan yanıtı ver.)';
    } else if (isPleased) {
      sentiment = 'pleased';
      speedModifier = 1.0;
      voiceHint = '\n(Duyuş: Kullanıcı memnun. Samimi, enerjik ve doğal bir tonda yanıt ver.)';
    } else if (isInquisitive) {
      sentiment = 'curious';
      speedModifier = 0.95;
      voiceHint = '\n(Duyuş: Kullanıcı meraklı ve öğrenmek istiyor. Mantığı ve sebebi akıcı, öğretici ama yormayan bir dille anlat.)';
    }

    return {
      urgency,
      sentiment,
      speedModifier,
      voiceHint
    };
  }
}

module.exports = new SentimentSensor();
