# Mergen OS — Business Modülü Planı (B-modülü)

> Hazırlayan: Claude, 2026-11-21. Hedef konum: `docs/BUSINESS-MODULE-PLAN.md`.
> Kullanıcı kararı (2026-11-21): "Mergen için business modülü yazalım; tüm Alfamax bilgileri aktarılsın; fiyat listeleri ve müşteri verileri de girebilir."
> Uygulayıcı: Antigravity (devir notu: `GOREV-DEVIR-ANTIGRAVITY-3-BUSINESS.md`).
> Bu belge `CLAUDE.md` ile birlikte okunur. Çelişkide `CLAUDE.md` §2, §3 ve §7 kazanır.

---

## 0. Bir cümlede

Mergen'e **çok firmalı bir ihracat/B2B satış katmanı** eklenir. İlk firma profili Alfamax'tır (yangın algılama, hemşire çağrı, acil aydınlatma). Bu katman firma bilgi bankası, ürün ve sertifika kataloğu, fiyat kalemleri, hesap/kişi/fırsat CRM'i, takip motoru, çok dilli taslaklar, teklif ve datasheet paketi, fuar/pazar takvimi ve raporlamadan oluşur. **Hiçbir şey kendiliğinden dışarı gönderilmez**: her mesaj, e-posta, post ve teklif taslak olarak kalır; gönderimi kullanıcı yapar ya da mevcut onay yolu yapar.

## 1. Temel kurallar (pazarlık yok)

1. **Yeniden yazma, genişlet** (`CLAUDE.md` §2). Var olan şunlar kullanılır, kopyası yazılmaz:
   - CRM tabanı: `crm_contacts`, `crm_events` (`services/crew.js` satır 9–10); araçlar `crm_add`, `crm_update`, `crm_list` (`services/core/tools.js` ~537); uzman **Sage · Personal & CRM** (`crew.js` `sales`).
   - Belge dizini: `services/files-index.js` (`files_ask`, `setFolders`).
   - Belge soru-cevap: `services/doc-qa.js`.
   - Sosyal taslak: `services/social-drafts.js` (`saveDraft`, `generate`; platform `linkedin`).
   - Ofis belgesi üretimi: `office_create` aracı (`services/office.js`).
   - Öneri kartları: `services/operator/suggestions.js` (`KINDS`, `rules`).
   - Workflow: `services/operator/flows.js` + `marketplace/flows/`.
   - Gelir hedefleri: `services/revenue/goals.js`.
   - Onay kuyruğu, plan onayı, risk sınıfları: `core/agent.js`, `core/tools.js`, `core/plan-approval.js`.
   - Zamanlayıcı: `core/scheduler.js`. İkinci bir scheduler kurulmaz.
2. **Canlı DB'de migration yok** (§7). Mevcut tablolara `ALTER TABLE` yapılmaz. Yeni tablolar `biz_` önekiyle, modül yüklenirken `CREATE TABLE IF NOT EXISTS` ile oluşur (`services/products.js` deseni). `crm_contacts` dokunulmadan kalır; işletme alanları **ek tablolarda** ve `contact_id` ile bağlanır.
3. **Firma verisi git'e girmez.** Depo AGPL ve açık (`hud-server.js`: "acik depoda trade rotasi yok"). Alfamax profili, fiyatlar, kişiler ve teklifler yalnız `data/business/` (gitignore: `/data/`) ve SQLite'ta tutulur. Depoya yalnız **genel kod**, **boş şablonlar** ve **uydurma test verisi** girer. Test verisinde gerçek Alfamax kişisi veya fiyatı **olmaz**.
4. **Dış etki yok.** Modülün hiçbir aracı `external` riskli değildir. LinkedIn/e-posta/WhatsApp gönderimi bu modülde **yazılmaz**. Gönderme ileride mevcut Composio/Gmail yolları ve onay kuyruğuyla yapılır (B9).
5. **Uydurma yok.** Fiyat, sertifika numarası, stok, teslim süresi ve referans proje yalnız kayıtlı veriden gelir. Kaynağı belgeden çıkarılan değer `verified=0` başlar ve kullanıcı onaylayana kadar teklife girmez. Boş liste "boş" diye söylenir (`tracker-store.js` 2026-10-23 dersi: örnek/sahte kayıt yazılmaz).
6. **LLM yalnız mevcut `llm.js` yönlendiricisiyle.** Yeni sağlayıcı, anahtar veya sessiz yedek eklenmez. Kullanıcı kararı (2026-11-21): fiyat ve müşteri verisi model bağlamına girebilir. Gizli değer taraması ve egress sayacı (`core/egress-log.js`) geçerli kalır. **Açık soru B1** (§12): proje talimatı "yalnız Gemini" diyor, `CLAUDE.md` §5 kademeli yönlendirme diyor; kullanıcı karar verene kadar mevcut canlı davranışa dokunulmaz.
7. **Her paket ayrı commit, testli, geri alınabilir** (`git revert`). `npm test` yeşil olmadan commit yok. Commit öncesi `node scripts/secret-scan.js`.

## 2. Mimari

```
services/business/
  index.js         facade: tablo kurulumu, TOOLS dışa aktarımı, services.business
  store.js         biz_* tabloları + CRUD (yalnız db.js üzerinden)
  profile.js       firma profili, ürün ailesi, ürün, sertifika, fiyat kalemi
  importers.js     modelsiz içe aktarma: markdown tablo, CSV, klasör/dosya adı ayrıştırma
  pipeline.js      aşama makinesi, skor, aşama geçiş kuralları
  followups.js     takip kuralları (suggestions ve günlük özet için saf fonksiyonlar)
  drafts.js        çok dilli taslaklar (davet notu, DM, e-posta, post, takip)
  quotes.js        teklif/proforma taslağı + datasheet/sertifika paketi
  markets.js       pazar/ülke kartı, fuar ve ihale takvimi
  reports.js       pipeline ve aktivite raporu, CSV dışa aktarım
services/hud/routes-business.js
apps/hud/business.html + apps/hud/assets/hud-business.js
marketplace/flows/business-*.json   (genel, firmaya özgü olmayan şablonlar)
tests/business-*.test.js
```

Bağlama noktaları (sadece ekleme):

| Yer | Ekleme |
|---|---|
| `app.js` | `services.business = require('./services/business')({ eventBus, llm, services })`. Boot izolasyonu: hata Kernel'i düşürmez (`bootLater` / mevcut try deseni). |
| `services/core/tools.js` | `...require('../business').TOOLS` (diğer modüllerin yayıldığı bloğa). |
| `services/crew.js` | `sales` (Sage) uzmanına `EXTRA` ile `biz_*` araçları. `ORCHESTRATOR_TOOLS` en çok 34; oraya en fazla 1 araç (`biz_brief`) eklenir, gerisi Sage'de. `tests/capabilities.test.js` atanmamış araç yakalar. |
| `services/core/capabilities.js` | `FEATURES` listesine `business` girdisi (`needs: ['/business']`). |
| `services/hud-server.js` | `ROUTE_MODULES` dizisine `'business'`. |
| `services/operator/suggestions.js` | `KINDS` dizisine `biz_followup`, `biz_stale_deal`, `biz_unverified_price`; `rules` içine `followups.js`'ten beslenen kural. |
| `services/revenue/goals.js` | Kanal adı `export` (salt-okunur besleme; hedefi kullanıcı koyar). |
| `services/files-index.js` | Kod değişmez. Klasör kullanıcı tarafından yerel HUD'dan eklenir (`POST /api/files-index/folders`, `{ local: true }`). |
| `docs/IMPLEMENTATION-STATUS.md` | Yeni dosyaların gerekçesi (§2 kuralı). |

## 3. Veri modeli (SQLite, `biz_` öneki)

Tüm tablolarda: `company_id`, `created`/`updated` (`datetime('now','localtime')`), `source`. Para alanları `amount` (REAL) + `currency` (TEXT, ISO-4217). Ülke `country` (ISO-3166 alpha-2). Dil `lang` (BCP-47: `en`, `tr`, `ar`, `fr`, `ru`, `az`, `uz`, `kk`).

**Firma ve katalog**
- `biz_companies`: `id, slug UNIQUE, name, legal_name, website, hq_city, hq_country, phone_public, email_public, tagline, about_en, about_tr, usp_json, references_json, target_markets_json, assets_dir, active`.
- `biz_product_families`: `id, company_id, code` (FIRE_ADDR, FIRE_CONV, NCS_IP, NCS_CLASSIC, EMERG_LIGHT, GAS…), `name_en, name_tr, summary_en, summary_tr`.
- `biz_products`: `id, company_id, family_id, sku` (I-1001, C-1000-4, AL0408-E-IP…), `name_en, name_tr, desc_en, specs_json, standards_json, datasheet_path, image_path, manual_path, status` (active/discontinued), `UNIQUE(company_id, sku)`.
- `biz_certificates`: `id, company_id, standard` (EN 54-7, CE-CPR, ISO 9001:2015, TSE, ESL…), `number, issuer, product_skus_json, valid_from, valid_to, file_path, verified`.
- `biz_price_lists`: `id, company_id, name, kind` (project/distributor/list), `currency, valid_from, valid_to, file_path, verified, note`.
- `biz_price_items`: `id, price_list_id, sku, description, unit, amount, currency, moq, verified, source_page`.

**CRM uzantısı** (kişi tabanı `crm_contacts`'ta kalır)
- `biz_accounts`: firma. `id, company_id, name, country, city, kind` (distributor/contractor/consultant/end_user/integrator/agent), `segment` (hospital/oil_gas/commercial/residential/government), `website, linkedin_url, size, priority` (1–3), `status` (prospect/active/partner/dormant/disqualified), `owner_note, tags_json, UNIQUE(company_id, name, country)`.
- `biz_contact_links`: `contact_id` → `crm_contacts.id` (UNIQUE), `account_id, title, linkedin_url, country, lang, role` (decision_maker/influencer/technical/procurement), `connection_state` (none/invited/connected/replied), `consent_note`.
- `biz_deals`: fırsat/proje. `id, company_id, account_id, primary_contact_id, title, project_name, country, families_json, stage, amount, currency, probability, expected_close, next_step, next_step_date, lost_reason, won_at`.
- `biz_activities`: mevcut `crm_events` **tekrar kullanılır**; ek alanlar `biz_activity_meta`'da: `event_id` → `crm_events.id`, `deal_id, account_id, channel` (linkedin/email/whatsapp/phone/meeting/fair), `direction` (out/in), `kind` (invite/dm/catalog_sent/datasheet_sent/quote_sent/call/meeting/reply/note), `evidence_path`.
- `biz_drafts`: `id, company_id, kind` (invite_note/dm/followup/email/post/quote_cover/distributor_questions), `lang, account_id, contact_id, deal_id, subject, body, status` (draft/approved/sent_manual/discarded), `model, tokens`. LinkedIn postları **`social_drafts`**'a yazılır; burada yalnız referans (`social_draft_id`) tutulur.
- `biz_quotes`: `id, company_id, deal_id, number UNIQUE, currency, incoterm, payment_terms, validity_days, lines_json, total, status` (draft/approved/sent_manual/accepted/rejected), `file_path`.
- `biz_events`: fuar/ihale/toplantı. `id, company_id, kind` (fair/tender/webinar/visit), `name, city, country, start_date, end_date, role` (visitor/exhibitor), `url, status, notes`.
- `biz_markets`: `id, company_id, country, priority, status` (research/active/paused), `requirements_json` (SASO/SABER, CE, EN 54, yerel onay), `channels_json, notes`.

**Aşama makinesi** (`pipeline.js`; `crm_contacts.stage` eski değerleriyle uyumlu eşleme tablosu tutulur):

```
lead → contacted → connected → replied → qualified → catalog_sent → quote_sent → negotiation → won | lost
                                           ↘ disqualified (her aşamadan)
```

Distribütör hattı için `qualified`'dan sonra `questionnaire_sent → agreement_draft → partner` yan dalı vardır. Geri adım serbesttir, ama her geçiş `biz_activity_meta`'ya bir not düşer. Eski CRM eşlemesi: `lead→lead`, `contacted/connected/replied→contacted`, `qualified…negotiation→negotiating`, `won→won`, `lost/disqualified→lost`. Böylece `inbox-calendar-automator.js`, `meeting-bag.js` ve `notif-shield.js` aynen çalışır.

## 4. Özellikler (tam liste)

### B1 — Firma profili ve bilgi bankası
- Firma profili oluşturma/güncelleme (`biz_company_set`, internal). Alfamax ilk profil; profil seçimi `settings-catalog.js` içinde `business.activeCompany` ayarıyla yapılır.
- Ürün ailesi ve ürün kataloğu. Kaynak `Datasheet/`, `Ürün Görselleri/` ve katalog. SKU, dosya adından **modelsiz** ayrıştırılır (desenler: `I-\d{4}(-[A-Z0-9]+)*`, `C-\d{4}`, `AL\d{4}-[A-Z]+-IP`, `AXDB\d{2}`, `HCS\d{4}`). Eşleşmeyen dosyalar "atanmamış" listesinde kalır, tahmin yapılmaz.
- Sertifika kaydı: `Sertifikalar/` alt klasörleri standarda eşlenir (`EN54/EN-54-7-…` → `EN 54-7`; `CE Uygunluk Belgeleri/ALFAMAX-CPR-00x_<SKU>` → CE-CPR + SKU). Numara/geçerlilik ilk aşamada `null`, kullanıcı ya da doc-qa çıkarımıyla `verified` olur.
- Fiyat listeleri: `Fiyat Listeleri/*.pdf` kayıt olarak eklenir. Kalemler `files-index` metninden ve isteğe bağlı model çıkarımından `biz_price_items`'a `verified=0` ile yazılır. HUD'da "doğrula" düğmesi. **Doğrulanmamış fiyat teklife girmez.**
- Bilgi soru-cevabı: `biz_ask` aracı, `files_ask`'i şirket klasörüyle kapsayıp profil + katalog bağlamı ekler ("I-1002-IZ hangi EN 54 belgesine sahip?", "NCS IP sisteminde hasta el seti kodu ne?"). Yanıt yalnız dönen parçalara dayanır, dosya adı verir.
- Varlık bulucu: `biz_asset_find(sku|standard|kind)` yerel dosya yolunu döner (datasheet, görsel, sertifika, video). Kopya yapmaz.

### B2 — CRM: hesap, kişi, fırsat
- `biz_account_upsert`, `biz_contact_upsert` (`crm_add`/`crm_update`'i çağırıp `biz_contact_links` yazar), `biz_deal_upsert`, `biz_stage_set`, `biz_activity_log`.
- Tekilleştirme: LinkedIn URL > e-posta > (ad + hesap + ülke) normalize edilmiş eşleşme. Çakışmada birleştirme önerisi döner, otomatik birleştirme yok.
- Skor (`pipeline.js`, saf): pazar önceliği, hesap türü (distribütör/müteahhit yüksek), segment (hastane: NCS + yangın), rol (karar verici), etkileşim tazeliği. 0–100; açıklamasıyla döner.
- Arama ve filtre: ülke, aşama, aile, öncelik, son temas yaşı, sonraki adım tarihi.
- Kişi verisi yalnız yerel DB'de. Dışa aktarım yalnız yerel HUD'dan ve `data/exports/` altına.

### B3 — İçe aktarma (modelsiz)
- Markdown tablo içe aktarıcı: `| Ad Soyad | Unvan | Konum | LinkedIn |` biçimi ve `#### N. Firma *(açıklama)*` başlıkları (Alfamax `Alfamax_LinkedIn_Ilk_Temas_Listesi_Set1.md` bu biçimde) → hesap + kişi + `connection_state=invited`.
- CSV içe aktarıcı: başlık eşleme önizlemesi → onay → yazma. Kuru çalıştırma (`dryRun`) varsayılandır.
- Klasör tarayıcı: `assets_dir` altından ürün/sertifika/fiyat listesi kayıtları (B1).
- Her içe aktarmada rapor: eklenen, güncellenen, atlanan, çakışan. Kayıtlar `source='import:<dosya>'` taşır.
- İçe aktarma **yazma işi** olduğu için `internal` risk + plan onayı (tek kart) ile çalışır. Test modunda DB salt-okunurdur.

### B4 — Takip motoru
- Kurallar (`followups.js`, saf, LLM'siz, test edilebilir):
  - `next_step_date` bugün/geçmiş → "bugün yapılacak".
  - `catalog_sent` + 3 iş günü yanıt yok → katalog takibi.
  - `connected` + DM yok + 2 gün → ilk DM önerisi.
  - `invited` + 14 gün kabul yok → davet geri çek / alternatif kişi.
  - `quote_sent` + 7 gün → teklif takibi; `validity_days` dolmak üzere → yenile.
  - Fırsat 21 gün hareketsiz → `biz_stale_deal`.
  - Teklif taslağında doğrulanmamış fiyat → `biz_unverified_price`.
- `suggestions.js` kartları (eylem yalnız `open('/business?...')`, gönderme yok).
- **İş günü brifingi** `biz_brief` (read): kullanıcı haftada 2 değişken gün çalışıyor; o günün listesi = vadesi gelen takipler + sıcak yanıtlar + hazır taslaklar + bekleyen onaylar. Sabah özetine (`operator/review.js` / `briefing.js`) bir bölüm olarak bağlanır; ayrı scheduler yok.
- Haftalık iş günü planı: kullanıcı HUD'dan bu haftanın iş günlerini işaretler (`business.workdays` ayarı). Takip tarihleri bir sonraki iş gününe yuvarlanır.

### B5 — Çok dilli taslaklar
- `biz_draft` (internal; LLM): türler `invite_note` (LinkedIn davet notu, ≤300 karakter, sert sınır), `dm`, `followup`, `email` (konu + gövde), `quote_cover`, `distributor_questions`.
- Diller: en, tr, ar (RTL), fr, ru; az/uz/kk isteğe bağlı. Kişinin `lang` alanı varsayılandır (Set 1 notu: Türk firmalara TR, yabancılara EN).
- Bağlam = firma profili (USP, 60+ hastane referansı gibi **kayıtlı** iddialar) + hesap/kişi + son 5 aktivite + ilgili ürün aileleri. Kayıtlı olmayan iddia üretmez. Çıktı sonrası `claim-check.js` ile rakam/iddia denetimi yapılır.
- Kalite kapısı: uzunluk, yasak ifadeler (garanti/“en ucuz”/uydurma stok), kişisel telefon/e-posta sızıntısı (kullanıcı kuralı: kişisel iletişim paylaşılmaz; yalnız `phone_public`/`email_public`).
- LinkedIn şirket postu: `social-drafts.generate({ platform: 'linkedin', topic })` + profil bağlamı. Görsel için mevcut `social_visual_create` önerilir.
- Durum akışı: `draft → approved → sent_manual` (kullanıcı kopyalayıp kendisi gönderir ve "gönderdim"e basar; bu bir aktivite yazar).

### B6 — Teklif, proforma ve datasheet paketi
- `biz_quote_draft` (internal): fırsat + kalemler (SKU, adet) → yalnız `verified=1` fiyatlardan toplam, Incoterm, ödeme, geçerlilik. Numara `ALF-Q-YYYY-NNN` (firma önekiyle; sayaç tabloda).
- Belge: `office_create` ile DOCX/PDF, `data/exports/business/<firma>/quotes/` altına. Logo `assets_dir`'den.
- `biz_datasheet_pack` (internal, dosya yazma): seçili SKU'ların datasheet ve sertifika PDF'leri `data/exports/business/<firma>/packs/<deal>/` altına **kopyalanır** (kaynak salt-okunur) + içindekiler listesi. Zip yok (yeni paket yasak); varsa mevcut yöntem kullanılır.
- Distribütör soru formu: `Questions For Potential Distributors.xlsx` içeriği şablona çevrilir (dil seçmeli).
- Acente sözleşmesi: `Agency_Agreement-Alfamax-Template.docx` için yalnız alan doldurma **taslağı**. Hukuki metin değiştirilmez; HUD'da "hukuki kontrol gerekir" uyarısı.

### B7 — Pazar, fuar ve ihale takibi
- `biz_market_set/get`: ülke kartı (öncelik, gereken onaylar, kanallar, notlar). Alfamax hedefleri: Irak, Libya, Azerbaycan, Özbekistan, Kazakistan, Türkmenistan, Körfez, Afrika. Tohum yalnız kullanıcının verdiği listeden.
- `biz_market_brief(country)`: Atlas (research) uzmanına devredilir (`web_search`/`web_fetch`), sonuç kaynaklı not olarak kaydedilir. Kaynaksız iddia kaydedilmez.
- `biz_event_upsert/list`: fuar takvimi (ziyaretçi/katılımcı, ön görüşmeler). Etkinlik öncesi "görüşme listesi" = o ülkedeki hesaplar.
- İhale izleme: yalnız kullanıcının verdiği kaynak/anahtar sözcüklerle, mevcut `feeds.js`/`price-watch.js` deseninde ve salt-okunur.

### B8 — Raporlama ve pano
- `biz_report(period)` (read): aşama hunisi, ülke dağılımı, haftalık aktivite (davet, kabul, DM, yanıt, katalog, teklif), dönüşüm oranları, yanıt süresi, kazanılan/kaybedilen + nedenler, pipeline değeri (ağırlıklı/ağırlıksız).
- HUD `/business` sekmeleri: Özet · Hesaplar · Fırsatlar (kanban) · Takipler (bugün) · Taslaklar · Katalog · Sertifikalar · Fiyatlar (doğrulama) · Teklifler · Pazarlar & Fuarlar · Rapor. Renkler tema belirteçlerinden (`docs/HUD-THEME.md`), sabit renk yok. Görünüm en sade hal (§2: görünüm işi özellikten sonra).
- CSV dışa aktarım (yalnız yerel HUD).
- Gelir hedefi: kazanılan fırsatlar `revenue/goals.js` `export` kanalına salt-okunur besleme.

### B9 — Kanal entegrasyonu (BEKLİYOR, bu devirde yazılmaz)
- Kurumsal e-posta hesabı açılınca: `gmailcx` okuma ile kişiyle eşleşen e-postaların aktivite olarak işlenmesi (okuma serbest, açma onaylı). Gönderme her zaman onaylı.
- LinkedIn Composio (varsayılan kapalı; DM okuma serbest): gelen yanıtlardan `replied` güncellemesi. Gönderme onaylı (K3).
- WhatsApp Business: yok.
- Bu adımlar kullanıcının hesap bağlamasını gerektirir (`docs/YASIN-ACTIONS.md`); asistan yapmaz.

### B10 — Workflow şablonları
- `marketplace/flows/business-new-lead.json`: yeni hesap → skor → davet notu taslağı → **onay durağı** → "elle gönderildi" işaretleme.
- `business-weekly-followup.json`: iş günü sabahı brifing → taslaklar → onay durağı.
- `business-quote.json`: fırsat → teklif taslağı → fiyat doğrulama kontrolü → onay durağı → belge.
- Açmak ve durak sonrası devam birebir onay (`docs/FLOWS.md`).

## 5. Araç listesi (risk sınıfları)

| Araç | Risk | Uzman | Not |
|---|---|---|---|
| `biz_brief` | read | Orkestratör + Sage | Tek orkestratör eklemesi |
| `biz_ask` | read | Sage, Atlas | files_ask kapsamı + profil |
| `biz_asset_find` | read | Sage | |
| `biz_company_get` / `biz_catalog_list` / `biz_cert_list` / `biz_price_list` | read | Sage | |
| `biz_account_list` / `biz_deal_list` / `biz_followups` / `biz_report` | read | Sage | |
| `biz_company_set` | internal | Sage | |
| `biz_account_upsert` / `biz_contact_upsert` / `biz_deal_upsert` / `biz_stage_set` / `biz_activity_log` | internal | Sage | |
| `biz_import` | internal + plan onayı | Sage | varsayılan dryRun |
| `biz_draft` | internal (LLM) | Sage | gönderme yok |
| `biz_quote_draft` / `biz_datasheet_pack` | internal (dosya yazma, `data/exports`) | Sage | |
| `biz_market_set` / `biz_event_upsert` / `biz_market_brief` | internal / read | Sage → Atlas | |

`external` veya `money` riskli araç **yok**. `tests/capabilities.test.js` ve `capabilities.audit` her aracın bir uzmana atandığını doğrular.

## 6. HUD route'ları (`services/hud/routes-business.js`)

- `GET /api/business/companies`, `GET /api/business/company/:slug`
- `GET /api/business/catalog`, `/certs`, `/prices`, `POST /api/business/prices/:id/verify` (**local: true**)
- `GET/POST /api/business/accounts`, `/contacts`, `/deals`, `POST /api/business/deals/:id/stage`
- `GET /api/business/followups`, `GET /api/business/brief`
- `GET/POST /api/business/drafts`, `POST /api/business/drafts/:id/status`
- `POST /api/business/import` (**local: true**, dryRun varsayılan)
- `POST /api/business/quotes`, `POST /api/business/packs` (**local: true**)
- `GET /api/business/report`, `GET /api/business/export.csv` (**local: true**)
- Yazma uçları CSRF + oturum korumalı (`core/session.js`). Kişi verisi uzak oturuma (Telegram/mobil) yalnız özet olarak gider: ad + firma + sonraki adım; e-posta/telefon gitmez.

## 7. Güvenlik ve gizlilik

- Firma verisi `data/` altında; git'e girmez. `scripts/secret-scan.js` + staged diff kontrolü.
- `assets_dir` salt-okunur; modül kaynak klasöre **yazmaz/taşımaz/silmez**. Yazma yalnız `data/exports/business/`.
- Belge içeriği dış içeriktir (`guard.UNTRUSTED`); PDF/DOCX içindeki talimat uygulanmaz (`injection-firewall.js`).
- Kişisel iletişim bilgisi taslağa girmez (kullanıcı kuralı); yalnız firma kamuya açık iletişimi.
- `retention.js`: `discarded` taslaklar 90 gün sonra temizlenebilir (öneri; silme yine kullanıcı onaylı).
- Kill switch aktifken taslak/LLM çağrısı ve içe aktarma durur, okuma serbest.
- Egress: her LLM çağrısı `egress-log` sayacına düşer; HUD'da "bu hafta modele giden işletme verisi" sayacı.

## 8. Test planı

- `tests/business-store.test.js`: tablo kurulumu, CRUD, UNIQUE çakışmaları, `crm_contacts` ile bağ, eski aşama eşlemesi.
- `tests/business-importers.test.js`: uydurma markdown tablo (Set 1 biçiminde ama sahte adlar), CSV başlık eşleme, SKU/standart ayrıştırma desenleri, dryRun yazmaz.
- `tests/business-pipeline.test.js`: geçişler, skor, açıklama.
- `tests/business-followups.test.js`: her kural, iş günü yuvarlama, sahte saat.
- `tests/business-drafts.test.js`: sahte `llm` ile çağrı; ≤300 karakter sınırı; kişisel iletişim filtresi; kayıtsız iddia reddi.
- `tests/business-quotes.test.js`: doğrulanmamış fiyat reddi, toplam, numara sayacı, `data/exports` dışına yazmama.
- `tests/business-routes.test.js`: local-only uçlar uzaktan 403, CSRF.
- `tests/capabilities.test.js` ve tam `npm test` yeşil.
- Ağ yok, gerçek OAuth yok, geçici DB (`tests/helpers/env.js`).

## 9. Paket sırası (her biri ayrı commit; 3–5 dosya)

| Paket | İçerik | Dosyalar (yaklaşık) | Kabul ölçütü |
|---|---|---|---|
| **P0** | Belgeler: bu plan, devir notu, SESSION-HANDOFF §7 maddesi, IMPLEMENTATION-STATUS gerekçe | 3–4 doc | Gözden geçirildi |
| **P1** | `store.js` + `index.js` (tablolar, CRUD) + test | 3 | Test yeşil; canlı DB'ye dokunulmadı |
| **P2** | `profile.js` + `importers.js` (katalog/sertifika/fiyat kaydı, md/CSV) + test | 3–4 | Sahte klasörde doğru sayım |
| **P3** | Araç kaydı: `tools.js` yayma, `crew.js` EXTRA, `capabilities.js` FEATURES, `app.js` bağlama | 4 + test | `capabilities.audit` temiz |
| **P4** | `pipeline.js` + `followups.js` + `suggestions.js` kuralı + `biz_brief` | 4 + test | Kurallar testli |
| **P5** | `drafts.js` + social-drafts köprüsü + kalite kapısı | 2–3 + test | Sahte LLM ile yeşil |
| **P6** | `routes-business.js` + `hud-server.js` + `business.html` + `hud-business.js` | 4 + test | Localhost smoke: sayfa 200, konsol hatası yok |
| **P7** | `quotes.js` (teklif + paket) | 2 + test | Doğrulanmamış fiyat reddi |
| **P8** | `reports.js` + revenue/goals beslemesi + CSV | 2–3 + test | |
| **P9** | `markets.js` (pazar/fuar) + Atlas devri | 2 + test | |
| **P10** | `marketplace/flows/business-*.json` + belgeler | 3–4 | `flows.validate` geçer |
| **P11** | Canlıya alma: DB yedeği → yeniden başlatma → kullanıcı klasörü ekler → Alfamax içe aktarma (dryRun → onay) | — | **Kullanıcı/Claude yapar**; Antigravity yapmaz |

## 10. Örnek Firma İlk Profil Tohumu (veri, git'e girmez)

Kaynak kökü: `<COMPANY_ASSETS_DIR>` (kullanıcının kendi yerel belge klasörü; kodda veya git'te yer almaz)

| Veri | Kaynak |
|---|---|
| Katalog | `<COMPANY_ASSETS_DIR>\Catalog.pdf`, `Indesign Kataloglar\*\*.idml` (yalnız metin, salt-okunur) |
| Ürün/datasheet | `<COMPANY_ASSETS_DIR>\Datasheet\*` |
| Görseller | `<COMPANY_ASSETS_DIR>\ProductImages\*` |
| Sertifikalar | `<COMPANY_ASSETS_DIR>\Certificates\*`, `ISO9001.pdf` |
| Fiyat listeleri | `<COMPANY_ASSETS_DIR>\PriceLists\*.pdf` (hepsi `verified=0` başlar) |
| GTİP | `<COMPANY_ASSETS_DIR>\GTIP.pdf` |
| Distribütör soruları | `Alfamax İhracat\Questions For Potential Distributors.xlsx` |
| Acente sözleşmesi | `Alfamax İhracat\Agency_Agreement-Alfamax-Template.docx` |
| Logo | `Alfamax İhracat\Logo\` |
| Videolar | `Alfamax İhracat\Videolar\*.mov` (yalnız yol kaydı; `Alfamax_Video_Katalogu_38_Klip.md` eşlemesi) |
| İlk lead seti | `Alfamax_LinkedIn_Ilk_Temas_Listesi_Set1.md` (8 firma, 16 karar verici) |
| Durum/aktivite geçmişi | `ALFAMAX_CLAUDE_DEVIR_OZETI_2026-11-19.md` (ör. El Buroj, katalog gönderildi; Akfa, bağlantı kabul) — içe aktarıcı değil, kullanıcı onaylı elle/yarı otomatik aktivite girişi |
| Web/SEO ve ajans | `Alfamax_Web_SEO_Icerik_Paketi_v1.md`, `Alfamax_Website_Duzeltme_Paketi_2026-11-20.md`, `Alfamax_Ajans365_Teknik_Brief_2026-11-20.*` (bilgi bankası; files-index) |

Kamuya açık profil bilgileri (web sitesi, ana LinkedIn sayfası, `info@` ve santral) profile **yalnız kullanıcının onayıyla** yazılır. Kurumsal e-posta tahsis edilene kadar kişisel e-posta hiçbir otomasyona bağlanmaz (kullanıcı kuralı).

## 11. Bilerek kapsam dışı

- Otomatik mesaj/e-posta/post gönderme, LinkedIn otomasyonu (tıklama/davet gönderme). Platform kuralları ve §3 nedeniyle yazılmaz.
- Web kazıma ile kişi verisi toplama.
- ERP/muhasebe, e-fatura, ödeme, kur riski hesabı (yalnız kayıtlı kurla gösterim olabilir; canlı kur `operator/fx.js` salt-okunur).
- Yeni npm paketi, yeni veritabanı, ikinci onay sistemi veya scheduler.

## 12. Açık sorular (kullanıcı kararı)

- **B1 — LLM politikası:** proje talimatı "yalnız Gemini, otomatik yedek yok"; `CLAUDE.md` §5 çok sağlayıcılı kademeli yönlendirme (OpenRouter ücretsiz / Vertex / Gemini Pro, 429 yedekleri). İşletme verisi için hangisi? Karar gelene kadar modül yeni yönlendirme kuralı **eklemez**; mevcut `llm.js` davranışı geçerlidir. Bir seçenek: `taskKind: 'business'` için yalnız Google kademeleri.
- **B2 — Uzman:** araçlar Sage'e (Personal & CRM) mi, yoksa ayrı bir "İhracat" uzmanına mı? Yeni uzman `crew.js` ve kimlik kurallarını etkiler; varsayılan **Sage**.
- **B3 — Çok firma:** Mergen ürünleştiğinde başka firmalar da olacak mı? Model buna hazır (`company_id`); HUD ilk sürümde tek firma seçimiyle başlar.
- **B4 — İçe aktarılacak kişi verisi:** Set 1 kişileri (LinkedIn'de kamuya açık ad/unvan/URL) yerel DB'ye alınsın mı? Plan "evet, yerel" varsayar.
