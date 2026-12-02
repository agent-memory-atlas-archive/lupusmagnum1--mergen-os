// Mergen OS - Hava Durumuna Gore Akilli Gardirop & Kiyafet Danismani (wardrobe-stylist/1).
// Gunun sicaklik, ruzgar ve yagis durumuna gore pratik giyim ve aksesuar tavsiyesi sunar.
const { audit } = require('../core/db');

class WardrobeStylist {
  getStyleAdvice({ temperatureC = 18, sky = 'parcali bulutlu', windKmh = 12, rainChance = 10, isFormal = false } = {}) {
    const temp = Number(temperatureC) || 18;
    const rain = Number(rainChance) || 0;
    const wind = Number(windKmh) || 10;

    let layers = [];
    let footwear = 'Rahat spor ayakkabı';
    let accessories = [];
    let summary = '';

    if (temp <= 8) {
      layers = ['Termal içlik / kalın tişört', 'Yün kazak / sweatshirt', 'Kalın kışlık mont / kaban'];
      footwear = 'Bot / su geçirmez ayakkabı';
      accessories.push('Bere', 'Atkı', 'Eldiven');
      summary = `Hava ${temp}°C, oldukça soğuk! Sıkı giyinin ve kalın bir mont tercih edin.`;
    } else if (temp <= 16) {
      layers = ['Uzun kollu gömlek / tişört', 'Hırka / hafif kazak', 'Mevsimlik mont / bomber ceket'];
      accessories.push('Hafif boyunluk');
      summary = `Hava ${temp}°C, serin ve ferah. Katmanlı giyinmek ve hafif bir ceket almak ideal.`;
    } else if (temp <= 24) {
      layers = isFormal ? ['Keten gömlek', 'Casual blazer'] : ['Pamuklu tişört', 'Gerekirse ince hırka'];
      summary = `Hava ${temp}°C, ılıman ve güzel. Rahat bir pamuklu giysi yeterli olacaktır.`;
    } else {
      layers = ['Hafif keten veya nefes alan kumaşlar', 'Kısa kollu tişört'];
      footwear = 'Nefes alan hafif ayakkabı / sandalet';
      accessories.push('Güneş gözlüğü', 'Şapka');
      summary = `Hava ${temp}°C, sıcak! Bol su tüketin ve nefes alan açık renkli kumaşlar giyin.`;
    }

    if (rain >= 40 || sky.includes('yagmur') || sky.includes('saganak')) {
      accessories.push('Şemsiye', 'Su geçirmez yağmurluk');
      summary += ' Yağış ihtimali yüksek; şemsiyenizi yanınıza almayı unutmayın!';
    }
    if (wind > 30) {
      accessories.push('Rüzgarlık');
      summary += ` Rüzgar ${wind} km/s hızında esiyor; rüzgar kesici dış giysi önerilir.`;
    }

    const advice = {
      temperatureC: temp,
      sky,
      windKmh: wind,
      rainChance: rain,
      recommendedLayers: layers,
      footwear,
      accessories,
      summary
    };

    try { audit('system', 'wardrobe_stylist:generated', `${temp}°C tavsiyesi`); } catch (e) {}
    return advice;
  }
}

const defaultStylist = new WardrobeStylist();

module.exports = {
  WardrobeStylist,
  wardrobeStylist: defaultStylist,
  getStyleAdvice: (...args) => defaultStylist.getStyleAdvice(...args)
};
