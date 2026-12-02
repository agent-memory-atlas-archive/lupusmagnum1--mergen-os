# Modelsiz otomasyon planı (hız + maliyet)

Kullanıcı kararı (2026-11-10): "Olabildiğince çok görevi modele göndermeden kendi içinde yapan bir otomasyon motoru; 50–100 iş belirleyelim; herkesin her gün kullandığı ortak işleri (hava, e-posta özeti, günlük brifing) ayıralım."
Ürün planı bağlantısı: `docs/URUN-PLANI.md` §9.1 H2 (genişletildi: 30 → ~80 iş).
Ölçüm aracı: `node scripts/automation-usage-report.js [db]` (salt-okunur; içerik dışarı gitmez).

## 1. Veri ne diyor (canlı DB, 2026-09-26 → 2026-11-10)

- **Canlı tur (HUD + Telegram): 1.435.** Araçsız 715 (çoğu sohbet, deneme cümlesi, onay sözü), tek araçlı 273, çok araçlı 447.
- **`delegate_to` 353 turda** (uzmana devir). Her devir en az 2–4 model çağrısı demek: en pahalı ve en yavaş kalıp. Örnek: "son e-postalarımı özetle" = Gmail aracı + mail uzmanı + devir (3 çağrı).
- **Zamanlanmış işler (workflow): ~1.770 tur, hepsi modelden geçiyor.** Sabah brifingi, gelen kutusu, CRM takibi, yorum turu, gün sonu, fırsat taraması, günlük videolar: **her gün aynı istem, aynı araçlar**. Modelsiz akışa en kolay ve en büyük kazanç burada.
- Veri az ve tek kullanıcılı (çoğu deneme cümlesi). Bu yüzden liste **yalnız veriden değil**, "herkesin günlük işi" katalogundan + veriden kuruldu. Veri, her iş için kanıt sütununda.
- Eski bir kaçak: 2026-10-01'de "canlı piyasa güncellemesi" bir günde ~950 kez modele gitti (döngü). Bugün yok; motor kurulurken zamanlanmış işe **günlük çalışma tavanı** konmalı.

## 2. Seviyeler

| Seviye | Ne | Model |
|---|---|---|
| **M0** | Kalıp eşleşir → araç → hazır şablonla yanıt | Yok (0 sn model, 0 $) |
| **M1** | Kalıp eşleşir → araç(lar) modelsiz çalışır → **tek, araçsız, kısa** model çağrısı yalnız özet/yorum için | 1 çağrı, ~300–800 tok (şimdi 3–4 çağrı, ~4.000 tok her biri) |
| **M2** | Zamanlanmış iş → sabit adımlı akış (`services/operator/flows.js`); adımlar araç, model yalnız son özet adımında ya da hiç | 0–1 çağrı |
| **M3** | Kullanıcının kendi tekrarı → Mergen önerir → kullanıcı onaylar → kural olur (`services/automation/candidate-engine.js` + `automation_candidates` tablosu zaten var) | 0 |

Kurallar (değişmez): yalnız okuma ve geri alınabilir işler onaysız (M0/M1). Gönderme, silme, ödeme, yayın her zaman onay kartından geçer; kalıp yalnız kartı **hazırlar**. Kalıp **kesin** cümleyi tanır, şüphede modele gider (mevcut `list-quick` / `capture-quick` deseni). Kill switch, test modu, denetim ve kanıt aynen. Her yanıt markdown'sız, sesle okunabilir.

## 3. A grubu — herkesin her gün kullandığı ortak işler (42)

Durum: **var** = modelsiz yol bugün çalışıyor; **yok** = yapılacak.

| # | İş | Örnek söz | Araç | Seviye | Durum | Kanıt (canlı) |
|---|---|---|---|---|---|---|
| A1 | Saat | "saat kaç" | yerel saat | M0 | **var** | `time` |
| A2 | Tarih / gün | "bugün ayın kaçı", "hangi gündeyiz" | yerel | M0 | **var** | `date` |
| A3 | Hava şimdi | "hava nasıl", "dışarısı kaç derece" | `weather` (profil şehri) | M0 | **var** | `weather-quick` |
| A4 | Hava yarın / şehir | "İstanbul'da yarın hava", "şemsiye gerekir mi" | `weather` | M0 | **var** | `weather-quick` |
| A5 | Döviz | "dolar kaç TL", "100 euro kaç lira" | `fx_convert` | M0 | **var** | `fx` |
| A6 | Altın / kripto fiyatı | "bitcoin kaç dolar", "gram altın" | piyasa aracı | M0 | **var** | `market-quick` |
| A7 | Hesap | "15 çarpı 23", "yüzde 18 KDV" | `calc-quick` | M0 | **var** | |
| A8 | Birim çevirme | "5 mil kaç km", "bir günde kaç saniye" | yerel | M0 | **var** | `units` |
| A9 | Hatırlatıcı kur | "yarın 9'da ... hatırlat" | `reminder_set` | M0 | **var** | `capture-quick` |
| A10 | Hatırlatıcıları göster | "hatırlatıcılarım" | `reminder_list` | M0 | **var** | `list-quick` |
| A11 | Hatırlatıcı iptal | "3. hatırlatıcıyı sil" | `reminder_cancel` | M0 (geri alınır) | yok | |
| A12 | Yapılacak ekle | "yapılacaklarıma ekle: süt" | `todo_add` | M0 | **var** | |
| A13 | Yapılacakları göster | "yapılacaklarım" | `todo_list` | M0 | **var** | todo_list 11 |
| A14 | Yapılacak bitti | "sütü tamamladım", "2'yi bitirdim" | `todo_done` | M0 | **var** | `system-quick` |
| A15 | Not al | "not al: ..." | `note_add` | M0 | **var** | `system-quick` |
| A16 | Notları göster | "notlarım" | `note_list` | M0 | **var** | |
| A17 | Zamanlayıcı / sayaç | "10 dakika sayaç kur" | `reminder_set` | M0 | **var** | `timer` |
| A18 | Alarm | "yarın 7'de uyandır" | `reminder_set` | M0 | **var** | `alarm` |
| A19 | Müzik / medya | "durdur", "sonraki şarkı", "sesi aç" | `media_control` | M0 | **var** | `media` |
| A20 | Ne çalıyor | "bu şarkı ne" | `media_now_playing` | M0 | **var** | |
| A21 | Program aç | "Not Defteri'ni aç", "Chrome'u aç" | `app_open` | M0 | kısmen | app_open 26 |
| A22 | Uygulamaya yaz | "Not Defteri'ne şunu yaz" | `ui_type` | M0 | **var** | `app-type-quick` |
| A23 | Web'de ara | "internette ... ara" | tarayıcı arama sayfası | M0 | yok | web_search 43 |
| A24 | Site aç | "youtube'u aç" | `browser_open` | M0 | **var** | `system-quick` |
| A25 | Haber başlıkları | "bugünün haberleri" | `news_headlines` | M0 (başlık listesi) | yok | |
| A26 | Takvim bugün | "bugün takvimimde ne var" | Google Takvim okuma | M0 | **var** | `inbox-cal-quick` |
| A27 | Takvim bu hafta | "bu hafta neler var" | takvim okuma | M0 | **var** | `inbox-cal-quick` |
| A28 | Sıradaki toplantı | "sıradaki toplantım ne zaman" | takvim okuma | M0 | **var** | `inbox-cal-quick` |
| A29 | Yeni e-posta sayısı / listesi | "yeni mail var mı" | Gmail okuma | M0 (gönderen + konu) | **var** | `inbox-cal-quick` |
| A30 | **E-posta özeti** | "son e-postalarımı özetle" | Gmail okuma → kısa özet | M1 | yok | 11+ tur, 3 çağrı/tur |
| A31 | Önemli e-posta | "önemli mail var mı" | Gmail okuma + kural (kişi listesi, etiket) | M0/M1 | **var** (kural) | `inbox-cal-quick` |
| A32 | **Günlük brifing** | "güne başla", "sabah brifingi" | `day_start` / `morning_digest` (takvim+hava+hatırlatıcı+onay) | M0 şablon, istenirse M1 | kısmen | day_start/morning_digest 15+ |
| A33 | Gün sonu özeti | "günümü özetle" | `evening_digest` | M0 şablon | yok | |
| A34 | Bekleyen onaylar | "onaylarımı oku" | onay kuyruğu | M0 | **var** | `voice-nav` |
| A35 | Sesle onay | "birinciyi onayla" | onay kuyruğu | M0 (kart) | **var** | `voice-approve` |
| A36 | Sistem durumu | "sistem durumu", "bilgisayar yavaş mı" | `system_status` | M0 | **var** | `system-quick` |
| A37 | Pil / disk / ağ | "pil kaç", "disk dolu mu", "internet var mı" | salt-okunur sistem | M0 | **var** | `system-quick` |
| A38 | Dosya bul | "dün indirdiğim pdf nerede" | `file_find` | M0 | **var** | `system-quick` |
| A39 | Son dosyalar / indirilenler | "son indirdiklerim" | dosya listesi | M0 | **var** | `system-quick` |
| A40 | Ekranı oku | "ekranımda ne var" | `screen_read` (yerel OCR) | M0 okuma, M1 açıklama | yok | 2 tur, devir |
| A41 | Bildirimleri oku | "bildirimlerimi oku" | `notifications` | M0 | **var** | `system-quick` |
| A42 | Odak / sessiz | "odak modunu aç", "rahatsız etme" | `focus_mode` / sessiz saatler | M0 | **var** | `system-quick` |

## 4. B grubu — Mergen'e ve bu kullanıcıya özgü işler (24)

| # | İş | Örnek söz | Seviye | Durum | Kanıt |
|---|---|---|---|---|---|
| B1 | Hangi model / LLM | "hangi LLM'i kullanıyorsun" | M0 (ayardan oku) | yok | 4+ tur |
| B2 | Bütçe / harcama | "bugün ne kadar harcadım" | M0 (`llm_usage`) | yok | 3 tur |
| B3 | Kasa durumu | "Mergen Kasa kilitli mi" | M0 | yok | 2 tur |
| B4 | Kasa listesi | "kasada neler var" (adlar) | M0 | yok | vault_list 14 |
| B5 | Ne yapabilirsin | "neler yapabilirsin" | M0 (`capabilities` şablonu) | kısmen | 11 tur |
| B6 | Ayar değiştir | "sesi kapat", "temayı aç yap" | M0 (ayar kataloğu) | kısmen | settings |
| B7 | Geri al | "son yaptığını geri al" | M0 (`undo_last`) | yok | |
| B8 | Kill switch | "dur", "her şeyi durdur" | M0 | kısmen | |
| B9 | İş durumu | "video ne oldu", "render bitti mi" | M0 (`jobs` / `studio_status`) | kısmen (`/sıra`) | 4+ tur |
| B10 | İçerik hattı | "içerik hattında ne var" | M0 (`content_list`) | yok | 48 tur |
| B11 | Gelir durumu | "gelir durumu", "bu ay ne kazandık" | M0 (`ledger_summary`) | yok | |
| B12 | Trade durumu | "trade durumu" | M0 (`trade_status`) | yok | 11 tur |
| B13 | Zamanlanmış işlerim | "zamanlanmış işlerimi göster" | M0 (`schedule_list`) | yok | 30 tur |
| B14 | Kanıt listesi | "son kanıtlar" | M0 (`proof_list`) | yok | 13 tur |
| B15 | Hafıza ara | "... hakkında ne biliyorsun" | M0 liste, M1 yanıt | yok | memory_search 25 |
| B16 | Hafızaya yaz | "bunu hatırla: ..." | M0 (`memory_save`, kalkan) | yok | memory_save 35 |
| B17 | Unut | "bunu unut" | M0 | **var** | `forget-quick` |
| B18 | Önceki sonuç ara | "dünkü özet neydi" | M0 (`result_search`) | yok | 37 tur |
| B19 | Kaldığım yer | "nerede kalmıştım" | M0 | **var** | `voice-nav` |
| B20 | Sağlık taraması | "kendini kontrol et" | M0 (rapor şablonu) | yok | |
| B21 | Kurulum rehberi | "... nasıl kurulur" | M0 (rehber) | **var** | `guide`, `setup` |
| B22 | Sesle gezinme | "Ayarlar'ı aç" | M0 | **var** | `voice-nav` |
| B23 | Ses kaydını yazıya dök | ekli ses + "yazıya dök" | M0 (yerel STT; model yok) | yok | **12 tur, 6 gün** |
| B24 | Çeviri (kısa) | "şunu İngilizceye çevir" | M1 (araçsız tek çağrı) | yok | 2 tur |

## 5. C grubu — zamanlanmış işler → sabit adımlı akış (M2) (14)

Bugün her biri her gün tam ajan turu (araç listesi + çoğu devir) olarak modelden geçiyor.

| # | Zamanlanmış iş | Yaklaşık çalışma (45 gün) | Akış | Model |
|---|---|---|---|---|
| C1 | Sabah brifingi | 16 / 14 gün | sistem + takvim + hava + hatırlatıcı + onay → şablon | 0 (istenirse 1 özet) |
| C2 | Gelen kutusu taraması | 15 / 14 gün | Gmail okuma → kurala göre sınıf → liste | 0–1 |
| C3 | CRM takibi | ~40 / 19 gün | `crm_list due=true` → liste | 0 |
| C4 | Yorum turu (engage sweep) | ~33 / 17 gün | `engage_sweep` → taslaklar onay kartına | 1 (taslak metni) |
| C5 | Gün sonu yansıtma | 19 / 18 gün | günün kayıtları → şablon | 0–1 |
| C6 | Fırsat taraması | 22 / 20 gün | piyasa verisi → eşik kuralı | 0 |
| C7 | Günlük grid / paper trade | 15 / 13 gün | trade aracı (paper) → rapor | 0 |
| C8 | Canlı piyasa / band güncellemesi | ~50 | veri çek → band | 0 (+ günlük tavan) |
| C9 | Günlük video fikirleri (4 kanal) | ~70 / 15–19 gün | `studio_create` doğrudan (senaryo modeli zaten Studio'da) | ajan turu 0 |
| C10 | Haftalık affiliate içerik | 17 / 15 gün | doğrudan araç | ajan turu 0 |
| C11 | Hesap makinesi serbest çalışma | 59 / 7 gün | gerekli mi? kapatma adayı | 0 |
| C12 | Haftalık gözden geçirme | haftalık | `review.js` (zaten LLM'siz) → bildirim | 0 |
| C13 | Sağlık taraması | haftalık | `health-scan` → bildirim | 0 |
| C14 | Yedek / bakım | günlük | betik | 0 |

## 6. Uygulama sırası (öneri)

1. **Ortak motor (diğer ajan):** bütün hızlı yolları tek kayıt tablosunda toplamak (`services/operator/quick-intents.js` benzeri: `{ id, intent(text), run(), template, level }`), `agent.js`'teki tek tek `if` blokları bu tabloya bağlanır (davranış aynı, testler aynı). Yeni iş = tabloya bir satır + test.
2. **A grubu M0 (en büyük kullanıcı kazancı):** A1–A4, A6, A8, A14–A15, A17–A18, A23–A29, A36–A39, A41–A42. Her biri ~1–2 sn → 0 sn.
3. **C grubu M2 (en büyük maliyet kazancı):** zamanlanmış istemleri `flows.js` akışlarına çevirmek; ajan turu yerine akış çalışır. Günlük çalışma tavanı.
4. **M1 işleri:** A30 e-posta özeti, A32 brifing yorumu, A40, B15, B24: araçlar modelsiz, tek küçük araçsız çağrı.
5. **B grubu M0.**
6. **M3 öğren-öner-onayla:** `candidate-engine` canlı turlardaki tekrarı (aynı kalıp + aynı tek araç, ≥3 gün) bulur, "bundan sonra modelsiz yapayım mı?" kartı; onaylanan kalıp kullanıcıya özel kural olur, HUD'da kazanılan süre/para görünür, tek tıkla kaldırılır.

## 7. Başarı ölçütü

- `speed-report`: modelsiz tur oranı (bugün düşük; H1 ölçümünde 8 turda 1) → **%40+**; kullanıcı turu medyanı < 1 sn.
- `llm_usage`: zamanlanmış işlerin model çağrısı **en az %70 düşük**; `delegate_to` sayısı yarıya.
- Yanlış eşleşme: canlı denemede 0 (her kalıbın "eşleşmemeli" testleri var).
