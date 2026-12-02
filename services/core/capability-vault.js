// Mergen OS - Yetenekler Kasasi & Evrim Kayit Defteri (capability-vault/1).
// Sistem guncellemeleri veya yeni eklenen yetenekleri kaydeder; yeni ve eski ozellikleri ayirt eder.
const fs = require('fs');
const path = require('path');
const { DATA_DIR, audit } = require('./db');

const VAULT_FILE = path.join(DATA_DIR, 'capability-vault.json');

const INITIAL_CAPABILITIES = [
  {
    id: 'core_orchestrator',
    name: 'Orkestrator & 12 Uzman Ajan Ekibi',
    category: 'ai_cognition',
    description: 'Atlas, Nova, Echo, Kara, Mint, Sage, Hex, Core, Vera, Lens, Iris gibi 12 uzman arasinda coklu gorev dagitimi ve paralel calisma.',
    tools: ['delegate_to', 'delegate_parallel', 'capabilities'],
    version: '1.0.0',
    addedAt: '2026-09-01T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'video_studio',
    name: 'Video Studio & Otonom YouTube Shorts / Uzun Format Uretim',
    category: 'media',
    description: 'YouTube Shorts ve 8-10 dakikalik uzun format video senaryo, gorsel, seslendirme ve render hatti.',
    tools: ['studio_create', 'longform_create', 'content_plan'],
    version: '2.0.0',
    addedAt: '2026-10-01T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'voice_supertonic',
    name: 'Kokoro Supertonic 3 Yerel Ses & 11 Dil TTS',
    category: 'voice',
    description: 'Tamamen yerel, GPU/CPU uzerinde calisan Turkce ve 11 dilde sifir gecikmeli ses motoru.',
    tools: ['media_control', 'narration_voice'],
    version: '2.5.0',
    addedAt: '2026-10-15T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'hud_vnext',
    name: 'Cyberpunk HUD v3 & Moduler Surukle-Birak Arayuz',
    category: 'ui',
    description: 'Surukle-birak kart mimarisi, Canli Bellek, Oneriler paneli ve Gelismis Video Studyosu.',
    tools: ['system_snapshot_create'],
    version: '3.0.0',
    addedAt: '2026-10-20T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'desktop_wallpaper',
    name: 'Masaustu Canli Cyberpunk Duvar Kagidi (Lively Wallpaper)',
    category: 'ui',
    description: 'Windows masaustunde veya Lively Wallpaper ile calisan saydam, gercek zamanli interaktif HUD ve ses reaktif orb.',
    tools: [],
    version: '3.2.0',
    addedAt: '2026-10-21T09:45:00.000Z',
    status: 'new'
  },
  {
    id: 'second_brain',
    name: 'Ikinci Beyin & Semantik Bilgi Grafigi',
    category: 'ai_cognition',
    description: 'Kullanicinin kavram, proje ve notlarini iliskisel graf uzerinde saklayip semantik olarak hatirlama.',
    tools: ['second_brain_remember', 'second_brain_recall'],
    version: '3.1.0',
    addedAt: '2026-10-21T09:30:00.000Z',
    status: 'new'
  },
  {
    id: 'council_debate',
    name: 'Konsey Munazarasi & Seytanin Avukati',
    category: 'decision',
    description: 'Kritik kararlarda Kara ve Vera ajanlariyla anti-tez, risk matrisi ve en kotu senaryo simulasyonu.',
    tools: ['council_debate'],
    version: '3.1.0',
    addedAt: '2026-10-21T09:30:00.000Z',
    status: 'new'
  },
  {
    id: 'focus_shield',
    name: 'Proaktif Odak Kalkani & Tukenmislik Korumasi',
    category: 'lifestyle',
    description: 'Kesintisiz ekran suresi takibi, Pomodoro/odak bloklari ve 90+ dk yorgunluk/mola alarmlari.',
    tools: ['focus_shield_status', 'focus_shield_session'],
    version: '3.1.0',
    addedAt: '2026-10-21T09:30:00.000Z',
    status: 'new'
  },
  {
    id: 'smart_home',
    name: 'Egemen Yerel Akilli Ev & Edge Entegratoru',
    category: 'iot',
    description: 'Home Assistant ve yerel ag IoT cihazlariyla cevrimdisi sahneler (focus, sleep, wake, media, away).',
    tools: ['smart_home_scene'],
    version: '3.1.0',
    addedAt: '2026-10-21T09:30:00.000Z',
    status: 'new'
  },
  {
    id: 'agentic_fleet',
    name: 'Headless Hayalet Web Iscileri Filosu',
    category: 'automation',
    description: 'Arka planda ekrani mesgul etmeden fiyat, airdrop, randevu ve teknoloji radari tarayan izole isciler.',
    tools: ['agentic_fleet_watch', 'agentic_fleet_list'],
    version: '3.2.0',
    addedAt: '2026-10-21T09:45:00.000Z',
    status: 'new'
  },
  {
    id: 'handoff',
    name: 'Zero-Touch Masaustu Mobil Devir',
    category: 'lifestyle',
    description: 'PC basindan kalkildiginda calisma baglamini, sesli ozeti ve acik gorevleri telefona otomatik aktarma.',
    tools: ['handoff_push', 'handoff_pull'],
    version: '3.2.0',
    addedAt: '2026-10-21T09:45:00.000Z',
    status: 'new'
  },
  {
    id: 'attention_firewall',
    name: 'Dikkat Guvenlik Duvari & Bildirim Filtresi',
    category: 'lifestyle',
    description: 'WhatsApp ve masaustu bildirimlerini kisisel aciliyet skoruna gore suzen dikkat kalkani.',
    tools: ['focus_shield_status', 'focus_shield_session'],
    version: '2.9.0',
    addedAt: '2026-10-19T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'secret_shield',
    name: 'Gizli Deger & Guvenlik Kalkani',
    category: 'system',
    description: 'Gercek guvenlik oz-denetimi: yapilandirma kaymasi, bilinen prompt injection metinlerine karsi kalkan testi, arac izin siniflarinin tutarliligi.',
    tools: ['security_selfcheck', 'guard_status'],
    version: '2.5.0',
    addedAt: '2026-10-14T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'winget_manager',
    name: 'Windows Winget Paket & Yazilim Yoneticisi',
    category: 'operator',
    description: 'Windows uygulamalarini guvenli sekilde arama, kurma, guncelleme ve kaldirma.',
    tools: ['program_info', 'program_install', 'program_uninstall'],
    version: '2.7.0',
    addedAt: '2026-10-17T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'mail_iris',
    name: 'Iris E-Posta & Iletisim Ajanı',
    category: 'automation',
    description: 'Gelen kutusu analizi, spam suzgeci, taslak hazirlama ve guvenli e-posta gonderimi.',
    tools: ['inbox_triage_auto', 'mail_send_draft', 'calendar_conflict_check'],
    version: '2.0.0',
    addedAt: '2026-10-05T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'verifier_lens',
    name: 'Lens Bilgi & Iddia Dogrulama Motoru',
    category: 'decision',
    description: 'Haber, iddia ve verilerin capraz kaynaklarla dogrulugunu arastiran teyit mekanizmasi.',
    tools: ['proof_list', 'trust_report'],
    version: '2.2.0',
    addedAt: '2026-10-10T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'market_kara',
    name: 'Kara Piyasa & Kripto / Borsa Finansal Radari',
    category: 'revenue',
    description: 'Kripto para birimleri, gas ucretleri, hisse senetleri ve arbitraj firsatlari takibi.',
    tools: ['crypto_price', 'trade_status', 'trade_backtest'],
    version: '2.1.0',
    addedAt: '2026-10-08T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'social_echo',
    name: 'Echo Trend Avcisi & Sosyal Medya Radari',
    category: 'media',
    description: 'Twitter/X, YouTube ve sosyal trendleri izleyerek viral icerik stratejileri olusturma.',
    tools: ['trend_scan', 'social_draft_create', 'social_calendar'],
    version: '2.0.0',
    addedAt: '2026-10-05T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'sales_sage',
    name: 'Sage Satis & CRM Lead Skorlama Motoru',
    category: 'revenue',
    description: 'Musteri adaylarini analiz etme, boru hatti takibi ve satis hunisi optimizasyonu.',
    tools: ['crm_add', 'crm_list', 'crm_update'],
    version: '2.0.0',
    addedAt: '2026-10-06T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'revenue_mint',
    name: 'Mint Finans & Gelir Akis Analitigi',
    category: 'revenue',
    description: 'Faturalandirma, gelir ozetleri ve finansal saglik gostergelerinin yonetimi.',
    tools: ['ledger_summary', 'revenue_goal_report', 'revenue_forecast'],
    version: '2.0.0',
    addedAt: '2026-10-06T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'system_hex',
    name: 'Hex Sistem & Terminal / Kod Operasyonlari',
    category: 'operator',
    description: 'Hex uzmani ekrani okur, uygulama icinde ogeye tiklar/yazar ve dosya bulur; riskli adimlar onaya duser.',
    tools: ['screen_read', 'ui_click', 'ui_type', 'file_find'],
    version: '1.5.0',
    addedAt: '2026-09-15T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'research_atlas',
    name: 'Atlas Derin Web & Arastirma Motoru',
    category: 'ai_cognition',
    description: 'Canli web aramasi, akademik dokuman ve PDF icerik cikarimi, derin arastirma.',
    tools: ['web_search', 'web_fetch', 'attachment_read'],
    version: '1.2.0',
    addedAt: '2026-09-10T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'vision_ocr',
    name: 'Ekran & Gorsel Cok Modlu Analiz (Vision & OCR)',
    category: 'ai_cognition',
    description: 'Ekran goruntulerini ve gorselleri OCR ve yerel modelle cozumleme yetenegi.',
    tools: ['screen_read', 'image_read_text'],
    version: '2.6.0',
    addedAt: '2026-10-16T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'cron_scheduler',
    name: 'Otonom Arka Plan Gorev Cizelgeleyici',
    category: 'automation',
    description: 'Sabah ozetleri, gece bakimlari ve periyodik gorevlerin otonom yurutulmesi.',
    tools: ['schedule_create', 'schedule_list'],
    version: '2.3.0',
    addedAt: '2026-10-12T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'standing_approvals',
    name: 'Anayasa & Iki Adimli Guvenli Infaz Duvari',
    category: 'system',
    description: 'Geri alinamaz veya yuksek riskli sistem eylemlerinde insan onayini zorunlu kilan fail-closed mekanizma.',
    tools: ['approval_history', 'plan_run'],
    version: '1.0.0',
    addedAt: '2026-09-01T00:00:00.000Z',
    status: 'stable'
  },
  {
    id: 'vitality_coach',
    name: 'Kisisel Biyolojik Ritim & Vitality Kocu',
    category: 'lifestyle',
    description: 'Su ve mola kocu: yalniz kullanicinin su kayitlari ve Odak Kalkani oturum suresi; olculmeyen deger uydurulmaz.',
    tools: ['vitality_coach'],
    version: '3.4.0',
    addedAt: '2026-10-21T10:50:00.000Z',
    status: 'new'
  },
  {
    id: 'digital_declutter',
    name: 'Dijital Detoks & Medya Temizleyicisi',
    category: 'system',
    description: 'Gecici dosyalar, gereksiz ekran kesitleri ve cop medya kalintilarini analiz eder.',
    tools: ['digital_declutter_scan'],
    version: '3.4.0',
    addedAt: '2026-10-21T10:50:00.000Z',
    status: 'new'
  },
  {
    id: 'wardrobe_stylist',
    name: 'Akilli Gardirop & Kiyafet Danismani',
    category: 'lifestyle',
    description: 'Gunun hava sicakligi, ruzgar ve yagis durumuna gore pratik giysi tavsiyeleri verir.',
    tools: ['wardrobe_stylist_status'],
    version: '3.5.0',
    addedAt: '2026-10-21T11:00:00.000Z',
    status: 'new'
  },
  {
    id: 'trip_planner',
    name: 'Akilli Seyahat & Bavul Hazirlik Asistani',
    category: 'lifestyle',
    description: 'Gidilecek sehir, gun sayisi ve mevsime gore bavul kontrol listesi cikarir.',
    tools: ['trip_planner_status'],
    version: '3.5.0',
    addedAt: '2026-10-21T11:00:00.000Z',
    status: 'new'
  },
  {
    id: 'life_trackers',
    name: 'Kisisel Takip Listeleri',
    category: 'productivity',
    description: 'Abonelik, kiler, bakim, ozel gunler, evcil hayvan, kargo, butce, ekstre ve randevu: dokuz liste tek aracla (life_tracker); ornek veri yok, yalniz kullanicinin girdikleri.',
    tools: ['life_tracker'],
    version: '3.3.0',
    addedAt: '2026-10-23T00:00:00.000Z',
    status: 'new'
  },
  {
    id: 'mail_insights',
    name: 'E-postadan Abonelik ve Kargo Bekcisi',
    category: 'productivity',
    description: 'Bagli Gmail kutusunda abonelik yenilemelerini ve kargo bildirimlerini bulur, takip listelerine onerir. E-posta icerigi dis veridir.',
    tools: ['mail_insights_scan'],
    version: '3.3.0',
    addedAt: '2026-10-23T00:00:00.000Z',
    status: 'new'
  },
  {
    id: 'code_health',
    name: 'Kod Sagligi',
    category: 'security',
    description: 'Son test raporu (basarisiz testler, rapor yasi) ve arac/uzman kayit denetimi. Salt-okunur.',
    tools: ['code_health'],
    version: '3.3.0',
    addedAt: '2026-10-23T00:00:00.000Z',
    status: 'new'
  },
  {
    id: 'revenue_forecast',
    name: 'Gelir Tahmini ve Haftalik Kanal Karnesi',
    category: 'revenue',
    description: 'Defter kayitlarindan gelir egilimi ve kanal bazinda haftalik karne; yalniz gercek kayitlar.',
    tools: ['revenue_forecast', 'channel_report'],
    version: '3.3.0',
    addedAt: '2026-10-23T00:00:00.000Z',
    status: 'new'
  },
  {
    id: 'meeting_actions',
    name: 'Toplantidan Ise',
    category: 'productivity',
    description: 'Toplanti dokumunden yapilacaklari, sorumlulari ve tarihleri cikarir; yapilacaklar listesine onerir.',
    tools: ['meeting_actions'],
    version: '3.3.0',
    addedAt: '2026-10-23T00:00:00.000Z',
    status: 'new'
  },
  {
    id: 'context_reminder',
    name: 'Baglamli Hatirlatici',
    category: 'productivity',
    description: 'Hatirlatici kurulurken acik pencereyi kaydeder; zamani gelince o pencereyi one getirir.',
    tools: ['reminder_set', 'reminder_resume'],
    version: '3.3.0',
    addedAt: '2026-10-23T00:00:00.000Z',
    status: 'new'
  }
].filter(c => require('./edition').tradeEnabled || !c.tools.some(t => require('./edition').isTradeTool(t)));   // acik depoda trade yok

class CapabilityVault {
  constructor(filePath = VAULT_FILE) {
    this.filePath = filePath;
    this.items = [];
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.items = parsed;
          let changed = false;
          for (const init of INITIAL_CAPABILITIES) {
            const exIdx = this.items.findIndex(i => i.id === init.id);
            if (exIdx === -1) {
              this.items.push(init);
              changed = true;
            } else {
              // Guncel alanlari esitle. Yerlesik kaydin arac listesi koddan gelir (2026-10-23: yanlis arac adlari duzeltildi;
              // eski dosyadaki liste kalirsa live() kaydi gizlerdi).
              if (JSON.stringify(this.items[exIdx].tools || []) !== JSON.stringify(init.tools)) {
                this.items[exIdx].tools = init.tools;
                this.items[exIdx].description = init.description;
                changed = true;
              }
              if (!this.items[exIdx].description) {
                this.items[exIdx].description = init.description;
                changed = true;
              }
            }
          }
          if (changed) this.save();
          return;
        }
      }
    } catch (e) {}
    this.items = [...INITIAL_CAPABILITIES];
    this.save();
  }

  save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.items, null, 2), 'utf8');
      return true;
    } catch (e) {
      return false;
    }
  }

  register({ id, name, category = 'feature', description = '', tools = [], version = '3.2.0' }) {
    if (!id || !name) throw new Error('ID_AND_NAME_REQUIRED');
    const existingIdx = this.items.findIndex(i => i.id === id);
    const item = {
      id: String(id),
      name: String(name).slice(0, 100),
      category: String(category).slice(0, 50),
      description: String(description || '').slice(0, 400),
      tools: Array.isArray(tools) ? tools : [],
      version: String(version),
      addedAt: existingIdx >= 0 ? this.items[existingIdx].addedAt : new Date().toISOString(),
      status: 'new'
    };

    if (existingIdx >= 0) {
      this.items[existingIdx] = item;
    } else {
      this.items.push(item);
    }
    this.save();
    try { audit('system', 'capability_vault:registered', `#${id} (${name})`); } catch (e) {}
    return item;
  }

  // Yalniz gercekten kayitli araclara dayanan yetenekler gosterilir: araclari kaldirilmis (2026-10-23 temizligi gibi) kayit dusulur,
  // arac listesi kayitli olanlarla sinirlanir. Boylece kasa olmayan bir yetenegi "var" diye anlatmaz.
  live(items = this.items) {
    let byName = null; try { byName = require('./tools').byName; } catch (e) {}
    if (!byName) return [...items];
    return items.map(i => { const tools = (i.tools || []).filter(t => byName[t]); return (i.tools || []).length && !tools.length ? null : { ...i, tools }; }).filter(Boolean);
  }

  list() {
    return this.live();
  }

  getRecent(days = 14) {
    const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
    return this.live().filter(i => {
      if (i.status === 'new') return true;
      const ts = new Date(i.addedAt).getTime();
      return !isNaN(ts) && ts >= cutoff;
    });
  }

  promptLine() {
    const recent = this.getRecent(14);
    if (!recent.length) return '';
    const names = [];
    for (const fixed of ['Ikinci Beyin', 'Konsey Munazarasi']) {
      if (recent.some(r => r.name.includes(fixed) || r.id.includes(fixed))) names.push(fixed);
    }
    for (let i = recent.length - 1; i >= 0 && names.length < 5; i--) {
      const n = recent[i].name.split('&')[0].trim();
      if (!names.some(x => n.includes(x) || x.includes(n))) {
        names.push(n);
      }
    }
    return `YENI EKLENEN YETENEKLER: ${names.join(', ')} (+tum ${this.live().length} yetenek icin capability_vault_list). Soruldugunda bilerek cevap ver.`;
  }
}

const defaultVault = new CapabilityVault();

module.exports = {
  CapabilityVault,
  capabilityVault: defaultVault,
  INITIAL_CAPABILITIES,
  register: (...args) => defaultVault.register(...args),
  list: () => defaultVault.list(),
  getRecent: (...args) => defaultVault.getRecent(...args),
  promptLine: () => defaultVault.promptLine()
};
