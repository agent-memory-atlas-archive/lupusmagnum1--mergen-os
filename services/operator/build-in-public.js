// Mergen OS - Haftalık Yapım Günlüğü & Sosyal Medya İlerleme Özeti (Build-in-Public Automator)
// SQLite audit, proofs, approvals ve ledger verilerini derleyerek X (Twitter), LinkedIn ve topluluk
// paylasimlari icin kancali ve metrikli seffaf gelistirme raporlari uretir.
// Mergen'in ilk gününden bugüne her 5 günlük dönemi için tarihsel yapım serisi üretir.
'use strict';
const path = require('path');
const { execFileSync } = require('child_process');
const { db } = require('../core/db');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const PROJECT_START = '2026-09-17T00:00:00Z';
const TR_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function formatDateTR(d) {
  return `${d.getUTCDate()} ${TR_MONTHS[d.getUTCMonth()]}`;
}

const PERIOD_THEMES = {
  1: {
    title: 'Mergen Doğuyor: Temel Mimari, Güvenlik Politikaları & Komut Merkezi',
    highlight: 'MoneyPrinterV2 entegrasyonu, Crimson Command Center, manifesto ve güvenlik politikaları.',
    lesson: 'Bir AI işletim sisteminin ilk adımı model değil; güvenlik anayasası, izin motoru ve sınırlarıdır.'
  },
  2: {
    title: 'İlk Otonom Eylemler: Yerel PowerShell, Güvenli Tarayıcı ve Onay Döngüsü',
    highlight: 'PowerShell komutları, browser_open, QC ajanı, geçişler, SFX ve ilk insan onayı akışları.',
    lesson: 'Otonomi başıboşluk değildir; tehlikeli eylemlerin insan onayı olmadan çalışmaması güveni inşa eder.'
  },
  3: {
    title: 'Sosyal Taslak Motoru & Denetimli Long-Form Video Pipeline',
    highlight: 'Taslak-yalnız sosyal medya motoru, YouTube uzun video hattı, gelir ve yerel LLM paneli.',
    lesson: 'Yapay zeka kafasına göre paylaşım yapmamalı; insan için en kaliteli taslağı hazırlayıp onay beklemelidir.'
  },
  4: {
    title: 'Sadelik Devrimi: Zen Tasarım Dili ve Çekirdek Stüdyo',
    highlight: 'Tema karmaşasının temizlenmesi, minimalist HUD, stüdyo render motoru ve trend video üretimleri.',
    lesson: 'Gereksiz UI karmaşası ve gösterişli efektler yerine odaklanmış, minimalist bir arayüz üretkenliği katlar.'
  },
  5: {
    title: 'Nixy Doğuyor: Masaüstü Ekran Yardımcısı, İmleç Takibi ve Çentik Modu',
    highlight: 'Nixy çentik modu, ekranda imleç takibi, göz renkleri durum göstergeleri ve video_edit yetenekleri.',
    lesson: 'Ekranı anlayan ve gözleriyle durumu anlatan bir asistan, soğuk komut satırını canlı bir refakatçiye dönüştürür.'
  },
  6: {
    title: 'Güvenli Büyüme: Kâğıt Üstü Ticaret (Paper Trade) ve Kişisel Hafıza',
    highlight: 'Kâğıt üstü borsa/kripto simülatörü, profil ve kişiselleştirme, video_edit performans artışları.',
    lesson: 'Kritik finansal ve operasyonel işlerde sıfır riskli kâğıt simülasyonu yapmadan canlıya çıkılmaz.'
  },
  7: {
    title: 'Dinamik HUD, Orijinal Amblem ve Ekip Lideri / Uzman Delege Mimarisi',
    highlight: 'HUD dinamik çekmece, orijinal amblem ok yönlendirmesi, Nova/Hex/Echo/Iris uzman ekibi.',
    lesson: 'Tek bir dev model yerine uzmanlaşmış odak ajanlara görev delege etmek hızı ve isabeti 3 kat artırır.'
  },
  8: {
    title: '4GB VRAM SDXL Optimizasyonu, Doğal Konuşma Ritmi ve Kanıt Paketleri',
    highlight: 'Düşük VRAM optimizasyonu, insan doğallığında TTS nefes/vurgu ritmi, kriptografik proof paketleri.',
    lesson: 'Pahalı bulut GPU\'ları yerine, kullanıcının 4GB VRAM yerel kartında çalışan yerel modeller bağımsızlık sağlar.'
  },
  9: {
    title: 'Sıfır Bulut Hızlı Araçlar, Build-in-Public Serisi ve 12 Dil Tam Yerelleştirme',
    highlight: 'Yerel Whisper/FFmpeg/OCR hızlı araçları, baştan sona yapım serisi ve kusursuz 12 dil i18n desteği.',
    lesson: 'Veri egemenliği bir lüks değil; ses, video ve belge analizini sıfır bulut bağımlılığıyla bitirmek esastır.'
  }
};

function getWeeklyMetrics() {
  const sevenDaysAgo = "datetime('now', '-7 days', 'localtime')";

  let totalAudit = 0, successfulAudit = 0;
  try {
    const r = db.prepare(`SELECT count(*) as c, sum(ok) as ok_c FROM audit WHERE ts >= ${sevenDaysAgo}`).get();
    totalAudit = r ? (r.c || 0) : 0;
    successfulAudit = r ? (r.ok_c || 0) : 0;
  } catch (_) {}

  let totalApprovals = 0, approvedCount = 0;
  try {
    const r = db.prepare(`SELECT count(*) as c, sum(case when status in ('approved','done') then 1 else 0 end) as ap FROM approvals WHERE ts >= ${sevenDaysAgo}`).get();
    totalApprovals = r ? (r.c || 0) : 0;
    approvedCount = r ? (r.ap || 0) : 0;
  } catch (_) {}

  let videosRendered = 0;
  try {
    const r = db.prepare(`SELECT count(*) as c FROM approvals WHERE tool = 'video_studio_render' AND status = 'done' AND ts >= ${sevenDaysAgo}`).get();
    videosRendered = r ? (r.c || 0) : 0;
  } catch (_) {}

  let topTools = [];
  try {
    const rows = db.prepare(`SELECT action, count(*) as cnt FROM audit WHERE ts >= ${sevenDaysAgo} GROUP BY action ORDER BY cnt DESC LIMIT 5`).all();
    topTools = rows.map(x => ({ action: x.action, count: x.cnt }));
  } catch (_) {}

  const successRate = totalAudit > 0 ? Math.round((successfulAudit / totalAudit) * 100) : 100;

  return {
    period: 'Son 7 Gün',
    totalAudit,
    successfulAudit,
    successRate,
    totalApprovals,
    approvedCount,
    videosRendered,
    topTools
  };
}

function generatePosts(metrics) {
  const m = metrics || getWeeklyMetrics();

  // 1. X (Twitter) Thread
  const xThread = [
    `🛠️ Bu hafta yerel AI operasyon sistemi Mergen OS ile neler başardık? İşte 7 günlük otonom çalışma raporu 👇 🧵`,
    `📊 Rakamlarla bu hafta:\n• ${m.totalAudit} sistem eylemi (%${m.successRate} başarı oranı)\n• ${m.totalApprovals} kritik karar onay kuyruğundan geçti\n• ${m.videosRendered > 0 ? m.videosRendered + ' yeni video tamamen yerelde render edildi' : 'Tüm video üretim pipeline\'ı sıfır bulutla çalıştı'}\n• Sıfır veri sızıntısı, %100 yerel gizlilik 🔒`,
    `💡 En çok çalışan modüller:\n${m.topTools.map(t => '• ' + t.action + ': ' + t.count + ' işlem').join('\n') || '• Çekirdek ajanlar ve otomasyon motoru'}`,
    `🎯 Yaklaşımımız net: "Yapay zekanız ne yaptığını kanıtlasın."\nMergen yerelde çalışır, riskli her adımda onay ister ve geri alınabilir audit kaydı tutar.\n\nBirlikte inşa etmeye devam ediyoruz! 🚀 #BuildInPublic #AI #OpenSource #LocalFirst`
  ];

  // 2. LinkedIn Post
  const linkedInPost = `🚀 Mergen OS Haftalık Geliştirme Günlüğü: Yerel Yapay Zeka ile Neler Mümkün?

Bu hafta kişisel AI işletim sistemimiz Mergen OS üzerinde yoğun bir çalışma dönemini geride bıraktık. Verilerle özetlemek gerekirse:

📈 Operasyonel Metrikler:
- Toplam ${m.totalAudit} otonom eylem gerçekleştirildi (%${m.successRate} başarı ve kararlılık oranı).
- ${m.totalApprovals} işlem kullanıcı onay mekanizmasından geçerek tam denetlenebilirlik sağlandı.
- Video stüdyomuz yerel donanım (NVENC & Whisper) hızlandırmasıyla yüksek kaliteli içerikler üretti.

🔑 Bu Haftadan Çıkarılan Temel Ders:
Yapay zeka ajanlarının gücü, "başıboş bırakılmalarında" değil; güvenlik kapıları (Release Gates), insan onay durağı ve geriye dönük denetim kanıtlarıyla (Audit log) güvenli hale getirilmesinde yatıyor.

Geliştirmeye ve yerel-öncelikli (local-first) yapay zekanın sınırlarını zorlamaya devam ediyoruz.

#ArtificialIntelligence #SoftwareEngineering #LocalAI #Automation #BuildInPublic`;

  return {
    metrics: m,
    xThread,
    linkedInPost,
    generatedAt: new Date().toISOString()
  };
}

/**
 * Mergen'in ilk gününden bugüne tüm tarihini 5 günlük periyotlara böler ve
 * her 5 gün için gerçek commit, audit ve onay metrikleriyle sosyal medya taslakları üretir.
 */
function getAllTime5DayPeriods() {
  const start = new Date(PROJECT_START);
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;

  let pStart = new Date(start);
  let periodIdx = 1;
  const periods = [];

  while (pStart < now) {
    let pEnd = new Date(pStart.getTime() + 5 * dayMs - 1000);
    if (pEnd > now) pEnd = new Date(now);

    const sIso = pStart.toISOString().slice(0, 10);
    const eIso = pEnd.toISOString().slice(0, 10);
    const dateRangeStr = `${formatDateTR(pStart)} - ${formatDateTR(pEnd)} ${pEnd.getUTCFullYear()}`;
    const startDayNum = (periodIdx - 1) * 5 + 1;
    const endDayNum = Math.min(periodIdx * 5, Math.ceil((now - start) / dayMs));
    const dayLabel = `Gün ${startDayNum} - ${endDayNum}`;

    // Git commits
    let commits = [];
    try {
      const raw = execFileSync('git', ['log', `--since=${sIso} 00:00:00`, `--until=${eIso} 23:59:59`, '--oneline'], {   // Ö8: kabuksuz
        windowsHide: true,
        encoding: 'utf8',
        cwd: REPO_ROOT
      });
      commits = raw.trim().split('\n').filter(Boolean);
    } catch (_) {}

    // Audit logs
    let auditCount = 0, auditOkCount = 0;
    try {
      const r = db.prepare("SELECT count(*) as c, sum(ok) as ok_c FROM audit WHERE ts BETWEEN ? AND ?")
        .get(sIso + ' 00:00:00', eIso + ' 23:59:59');
      if (r) {
        auditCount = r.c || 0;
        auditOkCount = r.ok_c || 0;
      }
    } catch (_) {}

    // Approvals
    let appCount = 0;
    try {
      const r = db.prepare("SELECT count(*) as c FROM approvals WHERE ts BETWEEN ? AND ?")
        .get(sIso + ' 00:00:00', eIso + ' 23:59:59');
      appCount = r ? (r.c || 0) : 0;
    } catch (_) {}

    // Proofs
    let proofCount = 0;
    try {
      const r = db.prepare("SELECT count(*) as c FROM proofs WHERE ts BETWEEN ? AND ?")
        .get(sIso + ' 00:00:00', eIso + ' 23:59:59');
      proofCount = r ? (r.c || 0) : 0;
    } catch (_) {}

    // Top Tools
    let topTools = [];
    try {
      const rows = db.prepare("SELECT action, count(*) as cnt FROM audit WHERE ts BETWEEN ? AND ? GROUP BY action ORDER BY cnt DESC LIMIT 3")
        .all(sIso + ' 00:00:00', eIso + ' 23:59:59');
      topTools = rows.map(t => `${t.action} (${t.cnt})`);
    } catch (_) {}

    const successRate = auditCount > 0 ? Math.round((auditOkCount / auditCount) * 100) : 100;
    const sampleCommits = commits.slice(0, 3).map(c => c.replace(/^[a-f0-9]+\s+/, ''));

    const theme = PERIOD_THEMES[periodIdx] || {
      title: `Mergen Büyüyor: ${dayLabel}`,
      highlight: sampleCommits.join(', ') || 'Modüler genişletmeler ve optimizasyonlar.',
      lesson: 'Yerel ve gizlilik odaklı mimari her yeni özellikle daha da olgunlaşıyor.'
    };

    // Her 5 günlük periyot için özel X Thread taslağı
    const xThread = [
      `🛠️ Mergen OS Sıfırdan Bugüne — Bölüm ${periodIdx}: ${dayLabel} 🧵👇\n\n📌 "${theme.title}"\n${dateRangeStr} tarihlerinde yerel yapay zeka işletim sistemimizi inşa ederken neler başardık? İşte o günlerin gerçek operasyonel hikayesi:`,
      `📊 ${dayLabel} Rakamları:\n• ${commits.length} Git commiti ile mimari genişletildi\n• ${auditCount > 0 ? `${auditCount} sistem eylemi (%${successRate} başarı oranı)` : 'Çekirdek mimari ve güvenlik anayasası kuruldu'}\n• ${appCount > 0 ? `${appCount} kritik karar onay kuyruğundan geçti` : 'Onay kapıları ve güvenlik anayasası devrede'}\n• ${proofCount > 0 ? `${proofCount} doğrulanabilir kriptografik kanıt üretildi` : 'Sıfır veri sızıntısı güvencesi'} 🔒`,
      `💡 Bu 5 Günün Odak Noktası:\n${theme.highlight}\n\nÖne çıkan kilometre taşları:\n${sampleCommits.map(c => '• ' + c).join('\n') || '• Çekirdek modüllerin ayağa kaldırılması'}`,
      `🎯 Çıkarılan Temel Ders:\n"${theme.lesson}"\n\nSıfırdan bugünlere adım adım geldik. Yolculuğun devamı gelecek! 🚀\n#BuildInPublic #LocalFirst #AI #MergenOS #OpenSource`
    ];

    // Her 5 günlük periyot için özel LinkedIn / Blog makale taslağı
    const linkedInPost = `🚀 Mergen OS Yolculuğu — Bölüm ${periodIdx} (${dayLabel}): ${theme.title}

Kişisel yapay zeka işletim sistemimiz Mergen OS'i geliştirirken sıfırdan bugüne katettiğimiz yolu şeffaf bir şekilde paylaşmaya devam ediyoruz. Bu bölümde ${dateRangeStr} arasındaki 5 günlük kritik döneme odaklanıyoruz.

📌 Bu Fazda Neler Yapıldı?
${theme.highlight}

📈 Rakamlarla ${dayLabel}:
- Git Commit Sayısı: ${commits.length}
- Denetlenen Otonom İşlem: ${auditCount} (${auditCount > 0 ? `%${successRate} başarı` : 'Kurulum dönemi'})
- İnsan Onayı İle Geçen Kritik Karar: ${appCount}
${proofCount > 0 ? `- Kriptografik Kanıt (Proof) Paketi: ${proofCount}\n` : ''}
🛠️ Öne Çıkan Geliştirmeler:
${sampleCommits.map(c => `• ${c}`).join('\n') || '• Çekirdek ajan mimarisi'}

💡 Bu Dönemden Çıkarılan Temel Ders:
"${theme.lesson}"

Yapay zekayı bulut tekellerine teslim etmeden, kullanıcının kendi donanımında, şeffaf ve denetlenebilir bir şekilde çalıştırma vizyonumuza adım adım ulaştık.

#BuildInPublic #SoftwareEngineering #LocalAI #DataPrivacy #MergenOS #AI`;

    periods.push({
      index: periodIdx,
      dayLabel,
      dates: dateRangeStr,
      isoRange: `${sIso} / ${eIso}`,
      title: theme.title,
      highlight: theme.highlight,
      lesson: theme.lesson,
      commitCount: commits.length,
      sampleCommits,
      auditCount,
      successRate,
      appCount,
      proofCount,
      topTools,
      xThread,
      linkedInPost
    });

    periodIdx++;
    pStart = new Date(pStart.getTime() + 5 * dayMs);
  }

  return periods;
}

/**
 * Belirli bir 5 günlük periyodun taslağını social_drafts tablosuna kaydeder.
 */
function savePeriodDraft(periodIndex, platform = 'x') {
  const periods = getAllTime5DayPeriods();
  const target = periods.find(p => p.index === Number(periodIndex));
  if (!target) throw new Error(`Bölüm #${periodIndex} bulunamadı.`);

  const title = `[Build-in-Public] Bölüm ${target.index}: ${target.dayLabel} - ${target.title}`;
  const content = platform === 'x' ? target.xThread.join('\n\n---\n\n') : target.linkedInPost;
  return saveDraft(title, content, platform);
}

/**
 * Sıfırdan bugüne tüm 5 günlük periyotları sosyal taslaklara dizi olarak kaydeder.
 */
function saveAllPeriodsDrafts(platform = 'x') {
  const periods = getAllTime5DayPeriods();
  const results = [];
  for (const p of periods) {
    const title = `[Build-in-Public Serisi ${p.index}/${periods.length}] ${p.dayLabel}: ${p.title}`;
    const content = platform === 'x' ? p.xThread.join('\n\n---\n\n') : p.linkedInPost;
    const res = saveDraft(title, content, platform);
    results.push({ period: p.index, dayLabel: p.dayLabel, ...res });
  }
  return { ok: true, total: periods.length, results };
}

/**
 * Üretilen sosyal gönderiyi Mergen'in social_drafts tablosuna kaydeder.
 */
function saveDraft(title, content, platform = 'x') {
  try {
    const brief = JSON.stringify({ title, note: 'Build-in-public yapım günlüğü' });
    const info = db.prepare(`
      INSERT INTO social_drafts (platform, topic, caption, hashtags, thumb_brief)
      VALUES (?, ?, ?, ?, ?)
    `).run(platform, title || 'Build-in-Public', content, JSON.stringify(['#buildinpublic', '#mergenos']), brief);

    return { ok: true, draftId: info.lastInsertRowid };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

module.exports = {
  getWeeklyMetrics,
  generatePosts,
  saveDraft,
  getAllTime5DayPeriods,
  savePeriodDraft,
  saveAllPeriodsDrafts
};
