// Mergen OS - Offer Builder (Faz 5) — VARSAYILAN DRAFT-ONLY. Mevcut urun/nis verisinden teklif TASLAGI hazirlar.
// Fiyat yalnizca "aralik onerisi" (garanti yok); hicbir platformda listeleme/odeme/yayin yapilmaz.
const { db } = require('../core/db');
require('./repurposer'); // content_derivatives tablosu

const PRICE_BANDS = { ebook: [7, 19], template: [9, 29], course: [29, 99], checklist: [3, 9], default: [5, 25] };

function build({ productId = null, niche = '', audience = '', kind = 'ebook', problem = '' } = {}) {
  let p = null; if (productId) { p = db.prepare('SELECT id, kind, niche, title, subtitle, price, outline FROM products WHERE id=?').get(Number(productId)); if (!p) throw new Error('Urun bulunamadi'); }
  const k = (p && p.kind) || kind; const band = PRICE_BANDS[k] || PRICE_BANDS.default; const title = (p && p.title) || `${niche || 'Konu'} icin pratik ${k}`;
  let outline = []; try { outline = p && p.outline ? (JSON.parse(p.outline).chapters || JSON.parse(p.outline)).map(x => x.title || x).slice(0, 8) : []; } catch (e) {}
  const draft = { title, subtitle: (p && p.subtitle) || `${audience || 'Hedef kitle'} icin ${problem || 'somut bir sorunu'} cozen rehber`,
    valueProp: `${audience || 'Okur'}: ${problem || 'zaman kazandiran, uygulanabilir adimlar'}.`, bullets: outline.length ? outline : ['Net adimlar', 'Ornekler', 'Kontrol listesi'],
    priceSuggestion: { minUSD: band[0], maxUSD: band[1], note: 'Oneri araligi; garanti degil. Gercek fiyat sizin karariniz.' }, guarantee: null,
    compliance: ['Gelir/sonuc garantisi verilmez', 'Yatirim tavsiyesi icermez', 'Gorsel/metin lisanslari kontrol edilmeli'], status: 'draft' };
  const id = Number(db.prepare("INSERT INTO content_derivatives(source_kind,source_id,kind,title,body) VALUES ('product',?, 'offer', ?, ?)").run(p ? p.id : null, draft.title, JSON.stringify(draft)).lastInsertRowid);
  return { id, ...draft, note: 'TASLAK: listeleme, odeme veya yayin yapilmadi. Yayin icin ayri onay gerekir.' };
}

// X4: Sifirdan Urune Otonom Atolye (Trend/Firsat -> Urun Taslagi -> Teklif -> 5 Sahneli Tanitim Videosu Senaryosu -> Sosyal Lansman Paketi).
// Tamami TASLAK (draft-only) olarak uretilir; hicbir dis platforma yukleme veya yayin yapmaz.
function launchSprint({ productId = null, niche = '', audience = '', kind = 'template', problem = '', title = '' } = {}) {
  let resolvedNiche = String(niche || '').trim();
  let resolvedProblem = String(problem || '').trim();
  let topOpp = null;
  if (!resolvedNiche || !resolvedProblem) {
    try {
      const scan = require('./opportunity-radar').scan();
      topOpp = (scan && scan.opportunities && scan.opportunities[0]) || null;
      if (!resolvedNiche) resolvedNiche = (topOpp && (topOpp.niche || topOpp.title)) || 'AI Otomasyon';
      if (!resolvedProblem) resolvedProblem = (topOpp && topOpp.why) || 'Tekrarlayan gunluk isleri hatasiz otomatiklestirme';
    } catch (e) {
      if (!resolvedNiche) resolvedNiche = 'AI Otomasyon';
      if (!resolvedProblem) resolvedProblem = 'Tekrarlayan gunluk isleri hatasiz otomatiklestirme';
    }
  }
  const resolvedAudience = String(audience || '').trim() || 'Gelistiriciler ve dijital ureticiler';
  let prodId = productId ? Number(productId) : null;
  if (!prodId) {
    try {
      db.exec("CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, kind TEXT, niche TEXT, title TEXT, subtitle TEXT, price REAL, outline TEXT, file_path TEXT, status TEXT DEFAULT 'draft', sales INTEGER DEFAULT 0, revenue REAL DEFAULT 0, ts TEXT DEFAULT (datetime('now','localtime')))");
      const prodTitle = String(title || '').trim() || `${resolvedNiche} Hizli Baslangic Paketi`;
      const prodSub = `${resolvedAudience} icin ${resolvedProblem}`;
      const outlineObj = { chapters: ['Hizli Kurulum ve Mimari', 'Adim Adim Uygulama Sablonlari', 'Kontrol Listesi ve Dogrulama'] };
      prodId = Number(db.prepare("INSERT INTO products(kind,niche,title,subtitle,price,outline,status) VALUES (?,?,?,?,?,?,'draft')").run(kind, resolvedNiche, prodTitle, prodSub, 19, JSON.stringify(outlineObj)).lastInsertRowid);
    } catch (e) { prodId = null; }
  }
  const offer = build({ productId: prodId, niche: resolvedNiche, audience: resolvedAudience, kind, problem: resolvedProblem });
  const Studio = require('../studio');
  const promo = Studio.promoTemplate({
    product: String(title || '').trim() || offer.title,
    audience: resolvedAudience,
    problem: resolvedProblem,
    solution: offer.valueProp,
    proof: offer.bullets,
  });
  const socialPack = {
    x: String(promo.socialDraft || '').slice(0, 275),
    linkedin: `${promo.socialDraft || ''}\n\n#AI #Otomasyon #Uretkenlik`,
    raw: String(promo.socialDraft || ''),
  };
  const pack = {
    version: 'creator-sprint/1',
    productId: prodId,
    niche: resolvedNiche,
    audience: resolvedAudience,
    problem: resolvedProblem,
    opportunitySource: topOpp ? topOpp.title : null,
    offer,
    promoStoryboard: promo.storyboard,
    socialDraft: socialPack,
    status: 'draft',
  };
  const sprintId = Number(db.prepare("INSERT INTO content_derivatives(source_kind,source_id,kind,title,body) VALUES ('product',?, 'launch_sprint', ?, ?)").run(prodId, offer.title, JSON.stringify(pack)).lastInsertRowid);
  return {
    sprintId,
    ...pack,
    note: 'TASLAK LANSMAN PAKETI: urun, teklif, 5 sahneli tanitim videosu storyboard ve sosyal paylasim paketi hazirlandi; hicbir platformda yayinlanmadi.',
  };
}

module.exports = { build, launchSprint, PRICE_BANDS };
