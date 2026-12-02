// Mergen OS - Harness² Deneyim Bankası (Recursive Self-Improvement & Meta-Learning)
// Google Research "Harness^2: Recursive Agent Harnessing for an Open World" (arXiv:2610.14224)
// prensiplerine dayanır. Model ağırlıklarını değiştirmeden, sistemin çözdüğü sorunlardan ve
// geri bildirimlerden kalıcı meta-dersler çıkarır; benzer görevlerde sistem promptuna enjekte eder.

const { db, audit } = require('./db');
const path = require('path');
const fs = require('fs');

class ExperienceBank {
  constructor() {
    this._initTable();
    this._seedFoundationalLessons();
  }

  _initTable() {
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS experience_bank (
          id INTEGER PRIMARY KEY,
          pattern TEXT NOT NULL,
          lesson TEXT NOT NULL,
          domain TEXT DEFAULT 'general',
          source TEXT DEFAULT 'self_healing',
          confidence REAL DEFAULT 1.0,
          hit_count INTEGER DEFAULT 0,
          created_at TEXT DEFAULT (datetime('now','localtime')),
          last_hit TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_exp_domain ON experience_bank(domain);
      `);
    } catch (e) {
      console.error('[HARNESS²] Deneyim bankası tablosu başlatılamadı:', e.message);
    }
  }

  _seedFoundationalLessons() {
    const existing = db.prepare('SELECT COUNT(*) as c FROM experience_bank').get();
    if (existing && existing.c > 0) return;

    const seeds = [
      {
        pattern: 'video_bütçe_content_preflight',
        lesson: 'İçerik stüdyosu ve video üretiminde bütçe limiti kaldırılmak istendiğinde değer null yapılmamalı, yüksek bir tavan ($100+) verilmelidir. Fail-closed politikalar null bütçeyi unconfigured sayarak üretimi durdurur.',
        domain: 'video',
        source: 'foundational'
      },
      {
        pattern: 'duvar_kağıdı_ekolayzır_lively_ses',
        lesson: 'Lively Wallpaper ekolayzırı tüm Windows ses çıkışını (WASAPI loopback) yakalar (YouTube Music, Spotify, oyunlar). Lively ayarlarında "Başka uygulama ses çalarken -> Hiçbir şey yapma" ve "Ses Görselleştirici: Açık" olmalıdır.',
        domain: 'system',
        source: 'foundational'
      },
      {
        pattern: 'mobil_hud_senkronizasyon_mesaj',
        lesson: 'Mobil HUD mesajları sunucudan çekerken sıralamayı tersine çevirmemeli (ASC), ?since=ID ile artımlı çekmeli ve SSE chat:message olaylarını dinleyerek çift eklemeyi data-mid ile engellemelidir.',
        domain: 'hud',
        source: 'foundational'
      },
      {
        pattern: 'windows_powershell_komut_yollari',
        lesson: 'Windows üzerinde çalıştırılan Node ve PowerShell scriptlerinde ters slash (\\) karakterleri kaçış dizisi oluşturabileceğinden path.join veya tek tırnaklı yollar tercih edilmelidir.',
        domain: 'devops',
        source: 'foundational'
      }
    ];

    for (const s of seeds) {
      this.record(s);
    }
  }

  /**
   * Yeni bir tecrübe/kural kaydeder veya mevcut olanı pekiştirir
   */
  record({ pattern, lesson, domain = 'general', source = 'self_healing', confidence = 1.0 }) {
    if (!pattern || !lesson) return false;
    try {
      const cleanPat = String(pattern).trim().toLowerCase();
      const cleanLesson = String(lesson).trim();
      const existing = db.prepare('SELECT id, hit_count, confidence FROM experience_bank WHERE pattern = ?').get(cleanPat);

      if (existing) {
        db.prepare(`
          UPDATE experience_bank 
          SET lesson = ?, confidence = MIN(1.0, confidence + 0.1), hit_count = hit_count + 1, last_hit = datetime('now','localtime') 
          WHERE id = ?
        `).run(cleanLesson, existing.id);
      } else {
        db.prepare(`
          INSERT INTO experience_bank (pattern, lesson, domain, source, confidence)
          VALUES (?, ?, ?, ?, ?)
        `).run(cleanPat, cleanLesson, domain, source, Math.min(1.0, confidence));
      }

      audit('harness2', 'experience_record', `${cleanPat}: ${cleanLesson.slice(0, 100)}`, true);
      this._syncExperienceFile();
      return true;
    } catch (e) {
      console.error('[HARNESS²] Tecrübe kaydedilemedi:', e.message);
      return false;
    }
  }

  /**
   * Verilen sorgu/görev için en alakalı kazanılmış dersleri getirir
   */
  recall(query, { domain = null, limit = 3 } = {}) {
    if (!query || typeof query !== 'string') return [];
    try {
      const words = query.toLowerCase().replace(/[^a-z0-9çğıöşü\s]/gi, ' ').split(/\s+/).filter(w => w.length >= 3);
      if (!words.length && !domain) return [];

      const all = db.prepare('SELECT id, pattern, lesson, domain, confidence, hit_count FROM experience_bank ORDER BY confidence DESC, hit_count DESC').all();
      
      const scored = [];
      for (const row of all) {
        let score = 0;
        const pat = row.pattern.toLowerCase();
        const les = row.lesson.toLowerCase();

        if (domain && row.domain === domain) score += 2.5;

        for (const w of words) {
          if (pat.includes(w)) score += 3.0;
          else if (les.includes(w)) score += 1.0;
        }

        if (score > 1.5) {
          scored.push({ ...row, matchScore: score });
        }
      }

      scored.sort((a, b) => b.matchScore - a.matchScore);
      const top = scored.slice(0, limit);

      // İsabet alan kayıtların hit_count'ını güncelle
      for (const t of top) {
        try {
          db.prepare("UPDATE experience_bank SET hit_count = hit_count + 1, last_hit = datetime('now','localtime') WHERE id = ?").run(t.id);
        } catch (_) {}
      }

      return top;
    } catch (e) {
      return [];
    }
  }

  /**
   * Agent sistem promptuna enjekte edilecek kompakt blok
   */
  promptBlock(query, domain = null) {
    const hits = this.recall(query, { domain, limit: 3 });
    if (!hits.length) return '';

    const lines = hits.map(h => `- [${h.domain.toUpperCase()}] ${h.lesson}`);
    return `\n[KAZANILMIŞ DENEYİMLER (HARNESS² RECURSIVE LESSONS)]:\n${lines.join('\n')}\n`;
  }

  /**
   * Tüm tecrübeleri diskte data/EXPERIENCE.md dosyasına senkronize eder (Harness² formatı)
   */
  _syncExperienceFile() {
    if (require('./safety').blocked('experience_bank dosya yazimi')) return;
    try {
      const rows = db.prepare('SELECT * FROM experience_bank ORDER BY domain, id').all();
      let md = '# Mergen OS — Harness² Kalıcı Deneyim ve Meta-Öğrenme Kütüphanesi\n\n';
      md += '> Bu dosya Google Research Harness² (arXiv:2610.14224) ilkeleri doğrultusunda Mergen OS tarafından otonom olarak üretilir ve güncellenir.\n\n';

      let curDom = '';
      for (const r of rows) {
        if (r.domain !== curDom) {
          curDom = r.domain;
          md += `\n### Alan: ${curDom.toUpperCase()}\n\n`;
        }
        md += `- **Tetikleyici (` + r.pattern + `):** ${r.lesson} *(Güven: ${r.confidence}, Kullanım: ${r.hit_count})*\n`;
      }

      const outPath = path.resolve(process.env.MERGEN_DATA_DIR || path.join(process.cwd(), 'data'), 'EXPERIENCE.md');
      fs.writeFileSync(outPath, md, 'utf-8');
    } catch (_) {}
  }

  list() {
    try {
      return db.prepare('SELECT * FROM experience_bank ORDER BY id DESC').all();
    } catch (e) {
      return [];
    }
  }
}

module.exports = new ExperienceBank();
