// Mergen OS - Akilli Seyahat & Bavul Hazirlik Asistani (trip-planner/1).
// Seyahat hedefine, gun sayisina ve amaca gore kisilestirilmis bavul kontrol listesi cikarir.
const { audit } = require('../core/db');

class TripPlanner {
  generatePackingPlan({ destination = 'İstanbul', days = 3, purpose = 'business', season = 'autumn' } = {}) {
    const d = Math.max(1, Number(days) || 3);
    const essentials = [
      'Kimlik / Pasaport & Ehliyet',
      'Cüzdan, Kredi Kartları & Nakit Para',
      'Telefon Şarj Aleti & Taşınabilir Powerbank (10.000+ mAh)',
      'Kişisel İlaçlar, Vitaminler & Ağrı Kesici',
      'Diş Fırçası, Diş Macunu & Mini Seyahat Boy Şampuan'
    ];

    const clothing = [
      `${d + 1} adet iç çamaşırı ve pamuklu çorap`,
      `${d} adet tişört / gömlek`,
      `${Math.ceil(d / 2)} adet pantolon / alt giyim`,
      '1 adet rahat pijama / ev giysisi',
      'Yedek rahat yürüyüş ayakkabısı'
    ];

    if (purpose === 'business') {
      clothing.push('1 adet ütülü takım elbise / blazer ceket & kravat', 'Deri ayakkabı & kemer');
      essentials.push('Dizüstü Bilgisayar & Şarj Adaptörü', 'Not defteri & kaliteli tükenmez kalem', 'HDMI / Projeksiyon dönüştürücü dongle');
    } else if (purpose === 'vacation') {
      clothing.push('Güneş gözlüğü & şapka', 'Rahat şort & mayo (mevsime göre)');
      essentials.push('Kitap / Kindle e-okuyucu', 'Kablosuz gürültü engelleyici kulaklık');
    }

    if (season === 'winter' || season === 'autumn') {
      clothing.push('Kalın mont / kaban', 'Termal içlik & yün atkı');
      essentials.push('Kompakt çanta şemsiyesi');
    }

    const plan = {
      destination,
      durationDays: d,
      purpose,
      season,
      checklist: {
        criticalDocumentsAndTech: essentials,
        clothingAndWearables: clothing,
        departureChecklist: [
          'Evdeki tüm prizleri ve ütüyü kontrol et',
          'Tüm pencereleri ve balkonu kilitle',
          'Su ve doğalgaz vanalarını güvenli konuma al',
          'Çöpü kapıya çıkar'
        ]
      },
      createdAt: Date.now()
    };

    try { audit('system', 'trip_planner:generated', `${destination} (${d} gün)`); } catch (e) {}
    return plan;
  }
}

const defaultTripPlanner = new TripPlanner();

module.exports = {
  TripPlanner,
  tripPlanner: defaultTripPlanner,
  generatePackingPlan: (...args) => defaultTripPlanner.generatePackingPlan(...args)
};
