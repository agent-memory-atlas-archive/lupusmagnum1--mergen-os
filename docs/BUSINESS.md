# Mergen OS — Business Modülü Kullanım Rehberi

Business modülü Mergen OS'a **çok firmalı bir ihracat ve B2B satış katmanı** ekler. Mevcut `crm_contacts`/`crm_events`, `files-index`, `social-drafts`, `suggestions`, `flows` ve `revenue/goals` servislerini genişletir; ikinci bir CRM, zamanlayıcı veya veritabanı kurmaz.

## Güvenlik ve Gizlilik İlkeleri

- **Hiçbir şey kendiliğinden dışarı gönderilmez.** Tüm araçlar `read` veya `internal` risk sınıfındadır (`external`/`money` yok).
- **Firma verisi git'e girmez.** Profil, kişi, fiyat ve teklif kayıtları yalnız yerel SQLite (`biz_*` tabloları) ve `data/exports/business/` altında tutulur.
- **Kaynak klasör (`assets_dir`) salt-okunurdur.** Modül kaynak klasöre yazmaz, taşımaz, silmez.
- **Doğrulanmamış fiyat teklife girmez.** İçe aktarılan fiyat kalemleri `verified=0` başlar; teklif (`biz_quote_draft`) yalnız `verified=1` kalemleri kabul eder.
- **Uzak oturum koruması:** Yazma, içe aktarma, fiyat doğrulama ve dışa aktarma uçları `{ local: true }` olarak işaretlidir. Uzak oturumlara kişi e-posta ve telefon bilgisi gönderilmez.

## Temel Kullanım Akışı

1. **Firma Profili:** `biz_company_set` veya `/business` sayfasından aktif firma profilini oluşturun.
2. **İçe Aktarma (Kuru Çalıştırma Önce):** `biz_import` (`mode: assets_dir | markdown | csv`) varsayılan olarak `dryRun` çalışır. Raporu gördükten sonra `apply: true` ile uygulayın.
3. **Fiyat Doğrulama:** `/business` → **Fiyatlar** sekmesinden kalemleri kontrol edip **Doğrula** düğmesine basın.
4. **CRM & Pipeline:** Hesaplar (`biz_account_upsert`), kişiler (`biz_contact_upsert` → `crm_contacts` + `biz_contact_links`) ve fırsatlar (`biz_deal_upsert`, `biz_stage_set`).
5. **İş Günü Brifingi & Takipler:** `business.workdays` ayarı (ör. `2,4`) üzerinden takip tarihleri bir sonraki iş gününe yuvarlanır. `biz_brief` ve `biz_followups` ile günün listesini alın; öneri kartları `/suggestions` sayfasında görünür.
6. **Taslaklar:** `biz_draft` (`invite_note` ≤300 karakter, `dm`, `followup`, `email`, `post`, `quote_cover`). Kişisel telefon/e-posta sızıntısı ve kayıtsız rakamlar kalite kapısından reddedilir. LinkedIn şirket postları `social_drafts` tablosuna yazılır.
7. **Teklif & Datasheet Paketi:** `biz_quote_draft` ve `biz_datasheet_pack` çıktıları yalnız `data/exports/business/<firma>/` altına yazar.
8. **Pazar, Fuar ve Rapor:** `biz_market_set`, `biz_market_brief` (Atlas'a devir; kaynaksız not kaydedilmez), `biz_event_upsert`, `biz_report` ve `GET /api/business/export.csv` (yalnız yerel).

## Etkileşimli Komuta Merkezi (`/business` — G5)

`/business` ekranı **Satış**, **Katalog** ve **Analiz** grupları altında 11 etkileşimli sekmeden oluşur:

- **Satış:**
  - **Özet (Komuta Merkezi):** Sıfır olmayan uyarılar şeridi (doğrulanmamış fiyat, 60 gün içinde dolan sertifika, yarıda kalan işler), 6 tıklanabilir KPI kartı (**Ağırlıklı $X · Toplam $Y** ikili pipeline göstergesi dahil), 3 kütüphanesiz SVG grafik (`hud-biz-charts.js`: kişi bazlı temas hunisi, ülke dağılımı, son 8 hafta aktivite + erişilebilir metin açıklamaları), **Bugün Yapılacaklar** eylem tablosu (`Yapıldı`, `Ertele ▾`, `Taslak yaz`, `Hesaba git`), Son Aktiviteler ve Öncelikli Pazarlar şeridi.
  - **Takipler:** `Tümü`, `Bugün + Geciken`, `Geciken`, `Bugün` süzgeçleri; sekme rozetinde `bugün + geciken` ipucu; satır içi `Yapıldı` ve `Ertele ▾` (`+1 iş günü`, `+3 iş günü`) menüsü.
  - **Hesaplar & Sağdan Açılan Detay Çekmecesi:** Canlı arama, `+ Yeni Hesap` formu; satıra tıklayınca açılan çekmecede hesap notu/öncelik düzenleme, `+ Kişi` (aynı LinkedIn URL'si için tekilleştirme uyarısı), `+ Fırsat`, `Taslak yaz`, güvenli LinkedIn dış bağlantısı, 5 hızlı aktivite düğmesi (*Davet attım / Kabul etti / DM attım / Yanıt geldi / Katalog gönderdim*) ve kişi bağlantı durumu seçicisi.
  - **Fırsatlar (Kanban):** `pipeline.js` aşama sözlüğüyle 6 sütun (`Lead`, `Temas`, `Nitelikli`, `Teklif`, `Pazarlık`, `Sonuç`); hem sürükle-bırak hem klavye `<select>` menüsüyle aşama geçişi; `Kayıp (lost)` seçiminde zorunlu kayıp nedeni kutusu.
  - **Taslaklar (Taslak Stüdyosu):** Kişi, tür, dil (`EN/TR/AR/FR/RU`; Arapçada otomatik `dir="rtl"`) seçimi, canlı `≤300` karakter sayacı, `Üret`, `Kaydet`, `Kopyala`, `/social` kısayolu ve durum filtreli (`draft`, `approved`, `sent_manual`, `discarded`) kayıtlı taslaklar tablosu.
  - **Teklifler:** SKU arama, yalnız `verified=1` fiyatlarla satır ekleme (doğrulanmamış kalemlerde `Doğrula` kısayolu), Incoterm/para birimi seçimi, canlı toplam, **Teklif Taslağı Oluştur** ve **Datasheet Paketi** üretimi.
- **Katalog:**
  - **Katalog:** Güvenli `/api/business/asset` küçük resimleri, sertifika ve fiyat özetiyle ürün kartları.
  - **Sertifikalar:** Satır içi numara/kurum düzenleme; süresi geçen (`bad`) ve 60 gün içinde dolacak (`warn`) sertifika vurgusu.
  - **Fiyatlar:** `Tümü / Doğrulanmamış / Doğrulandı` filtresi; satır içi tutar düzeltme (otomatik `verified=0`'a döner); `MergenDialog.confirm` onaylı **Toplu Doğrula**.
- **Analiz:**
  - **Pazarlar & Fuarlar:** Düzenlenebilir ülke pazar kartları ve etkinlik bazlı **Görüşme Listesi**.
  - **Rapor:** Dönem seçici (`7d / 30d / 90d / all`), yerel **CSV İndir** bağlantısı ve **İçe Aktarma Sihirbazı** (`Önizleme (dryRun)` → `MergenDialog.confirm` → `Uygula`).

### Klavye Kısayolları ve Görsel Taslaklar
- **`/`**: Arama kutusuna odaklan · **`N`**: Yeni kayıt formu aç · **`?`**: Kısayol yardım penceresi · **`Esc`**: Açık çekmece/menü/pencereyi kapat.
- Görsel referanslar: `docs/mockups/business-v2.html`, `docs/mockups/business-v2-dark.png`, `docs/mockups/business-v2-light.png`, `docs/mockups/business-v2-drawer.png`, `docs/mockups/business-v2-kanban.png`, `docs/mockups/business-v2-drafts.png`, `docs/mockups/business-v2-followups.png`.

## Hazır Workflow Şablonları

- `marketplace/flows/business-new-lead.json`
- `marketplace/flows/business-weekly-followup.json`
- `marketplace/flows/business-quote.json`

Her şablon onay durağı (`approve`) içerir ve hiçbir mesajı otomatik göndermez.
