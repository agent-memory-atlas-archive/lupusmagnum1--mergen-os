# Antigravity görev notu — beş küçük boşluk (A–E)

Tarih: 2026-11-15. Hazırlayan: Claude oturumu (dal `ajan/2026-11-11`). Kaynak: Mergen'in kendi "eksikler" listesi, koda karşı taranıp süzüldü. Kayıt: `docs/SESSION-HANDOFF.md` §7 madde (42).

## 0. Önce oku (bağlayıcı)

1. `CLAUDE.md`, `docs/SESSION-HANDOFF.md` §1–§3 ve §7 başı, `docs/IMPLEMENTATION-STATUS.md`.
2. **Yeniden yazma, yalnız ekle/genişlet** (CLAUDE.md §2). İkinci scheduler, onay sistemi, event bus, DB, vault, LLM router, HUD sunucusu kurulmaz. Yeni npm paketi yok.
3. **Bu beş işin hiçbiri otomatik eylem yapmaz.** Hepsi kullanıcıya gösterir/önerir; onay vermez, araç başlatmaz, izin açmaz, ayar değiştirmez (CLAUDE.md §3 ve §5 ile uyumlu). Salt-okunur ve LLM'siz tasarla.
4. Yeni dosya açarsan gerekçesini `docs/IMPLEMENTATION-STATUS.md`'ye yaz. Mümkünse mevcut dosyaya ekle.
5. Görsel iş yok: yalnız mevcut kart/sayfa kalıpları. Yeni ekran tasarlama (CLAUDE.md §2: görünüm özelliklerden sonra). Kartlar `suggestions.js`'in mevcut biçimiyle çıkar.
6. Canlı DB'de migration yok; gerekirse `CREATE TABLE IF NOT EXISTS`, yeniden başlatmada oluşur. Çalışan Mergen'i yeniden başlatma: bu kullanıcı onayı ister (§3); yalnız `docs/YASIN-ACTIONS.md`'ye yaz.
7. Her faz: `node --check`, ilgili test, sonra `npm test`. Commit öncesi staged diff'te secret taraması. Faz başına ayrı commit; sonuna `Co-Authored-By` satırı. `git reset --hard`, `git clean`, force push yok.
8. Windows kabuğu notları: JS düzenlemede ters eğik çizgi/şablon dizesi bozulursa Edit aracını kullan; satır sonu CRLF/LF mevcut dosyadakini koru.
9. Bitince `docs/SESSION-HANDOFF.md` §4/§7'yi güncelle ve kullanıcıdan istenecek adımları (varsa) `docs/YASIN-ACTIONS.md`'ye yaz.

**Önerilen sıra:** A → B → C → D → E. E en riskli (jobs.js), en sona.

> Aşağıdaki satır numaraları ve fonksiyon adları 2026-11-15'te doğrulandı; kodu yine de aç ve doğrula, çelişki olursa kod üstündür.

---

## A. "Neden bekliyorum" kartı (tıkanan iş görünürlüğü)

**Sorun:** Arka plan işi kredi bitti, bağlantı yok ya da onay bekliyor diye durduğunda kullanıcı sormadıkça haber almıyor. `suggestions.js` bugün onay (`approvals_stale`, `approvals_pending`), maliyet (`cost_warning`), video incelemesi, Mergen Code önerisi vb. için kart üretiyor ama "şu iş şu yüzden tıkandı" kartı yok.

**Mevcut yapı (genişlet):**
- `services/operator/suggestions.js`: `card(kind, key, priority, title, detail, action)` (satır ~47) ve `build(services, {now, io, includeSnoozed})` (satır ~116). Yeni kart türü aynı kalıpla eklenir; `open(...)`/`ask(...)` eylem yardımcıları var.
- `services/core/jobs.js`: iş şeritleri; bekleyen/koşan işler `HEAVY` ve `Jobs` sınıfından okunur (`tickets`, durum `running`/sırada). Bu modül kendi eylem yapmaz.
- Kredi/402 bilgisi: `services/core/credit-notice.js`; maliyet durumu `d.cost` (`state: warning|blocked`).
- Onay kuyruğu `io.pending()`.

**Yapılacak:**
1. `suggestions.js`'e `blocked_work` türü kartlar ekle: (a) şeritte `blocked`/sırada uzun süre kalan iş (eşik makul, örn. 10+ dk; sabit değeri üstte sabit olarak tanımla), (b) maliyet `blocked` iken bekleyen iş, (c) bağlantı eksikliğinden başarısız son iş (B ile birleştirilebilir), (d) onay bekleyen iş için mevcut onay kartına "şu iş bu yüzden duruyor" detayı.
2. Kart metni üç parça: ne duruyor, neden (tek cümle), kullanıcının tek adımlık çözümü ("Onaylar'ı aç", "Operatör'den bütçeyi değiştir", "Bağlantılar'ı aç"). Eylem yalnız `open(...)`; kart hiçbir şeyi kendi çözmez.
3. Aynı iş için tekrar tekrar kart üretme: `id` = `blocked_work:<iş kimliği>`; mevcut ertele (snooze) mekanizmasını kullan.
4. Bildirim kanalı için yeni kanal yok: kartlar zaten HUD/Telegram öneri akışına düşüyorsa orada görünür; yeni push mekanizması ekleme. Quiet-hours (`services/operator/quiet-hours.js`) kuralına uy.

**Test:** `tests/suggestions.test.js`'e ekle: sahte `services` ile tıkanan iş → kart üretir; tıkanma yoksa üretmez; aynı iş iki kez kart olmaz; snooze edilmiş gösterilmez.

**Bitti sayılır:** kart yalnız okur, LLM çağırmaz, aracı tetiklemez.

---

## B. Bağlantı ve kota sağlığı (önceden uyarı)

**Sorun:** `services/operator/health-scan.js` ve `services/composio.js` içinde token süresi / rate limit / bağlantı kopması için proaktif kontrol YOK (grep: `connector|composio|token|401` health-scan'de 0 eşleşme). Kopuş ancak işlem sırasında fark ediliyor.

**Mevcut yapı:**
- `health-scan.js`: `scan({services, probes, now})` (satır ~47), `defaultProbes`, `defaultChecks`, `grade`, `weekly`, `due`, `start`. Yeni kontrol **probe** olarak eklenir; ayrı bir tarayıcı kurma.
- Bağlantılar: `services/integrations.js`, `services/workspace.js`, `services/connectors.js`, `services/composio.js`. Her biri durum bildirir (`unconfigured`, bağlı vb.); mevcut durum alanlarını oku.
- `services/core/module-status.js`: modül durum sözlüğü.
- LLM sağlayıcı durumu ve 402/429 izleri `services/core/llm.js` ve günlükte.

**Yapılacak:**
1. Yeni probe: bağlı olduğu söylenen her bağlantı için **salt-okunur, yan etkisiz** sağlık sorgusu (zaten var olan durum/ping uçlarını kullan; yoksa "bilinmiyor" döndür, yeni dış çağrı **ekleme**: dışarı veri gönderme kuralı §3). Son başarılı/başarısız çağrı zamanı ve art arda hata sayısı kayıtlı veriden hesaplanabilir.
2. Rate limit / kota: son N saatte aynı bağlantıdan alınan 429/limit hatalarını (günlük/olay kaydı) say; eşik aşılırsa "yaklaşıyor" uyarısı. Token son kullanma tarihi bilgisi varsa (Google/Composio oturum alanı) süresine X gün kala uyar; bilgi yoksa uydurma, "belirsiz" de.
3. Sonuç `health-scan`'in mevcut `grade` ve rapor yapısına girer; ayrıca A'daki gibi `suggestions.js`'e `connection_health` kartı: "X bağlantısı N gündür hata veriyor / süresi dolmak üzere; Bağlantılar'ı aç". Anahtar/token **değeri** hiçbir yerde raporlanmaz, yalnız bağlantı adı ve durum (CLAUDE.md §5).
4. Yeniden bağlama, anahtar yenileme, OAuth: **yapılmaz**, yalnız kullanıcıya yönlendirilir (§3).

**Test:** `tests/health-scan*.test.js` kalıbıyla sahte probe/sahte durum: sağlıklı → uyarı yok; art arda hata → uyarı; belirsiz → "belirsiz", çökme yok; çıktıda secret deseni yok (secret-scanner ile).

---

## C. Haftalık hafıza temizliği raporu

**Sorun:** `services/core/contextual-mind/memory-maintenance.js` bugün tekrar eden kayıtları birleştiriyor (`mergeDuplicates`, Jaccard 0,85) ve 120 gün dokunulmayan düşük kullanımlı çıkarımları eskitiyor (`decay`, `DECAY_DAYS=120`, `DECAY_MAX_USE=3`). Sessiz çalışıyor; **kullanıcıya "bu kurallar çelişiyor/eskidi, kaldıralım mı" diye sormuyor** ve çelişki (aynı konuda zıt kural) tespit etmiyor.

**Mevcut yapı:**
- `memory-maintenance.js`: `run(mind, {db, audit, nowMs})`, `due`, `lastRun`, `summary(mind, {top})`, `parseCommand`. Günlük `memory:maintenance` olayı yazıyor.
- Contextual Mind politikası (CLAUDE.md §6): çelişen eski bilgi silinmez, `superseded`/`stale` işaretlenir; **kullanıcının onayladığı tercih model çıkarımından üstündür**; kalıcı silme ikinci onay ister; "unut" isteği tombstone + denetim kaydı bırakır.
- Haftalık tur altyapısı: `health-scan.weekly` ve gözden geçirme `services/operator/review.js` (haftalık gözden geçirme, salt-okunur, LLM'siz).

**Yapılacak:**
1. `memory-maintenance.js`'e salt-okunur `weeklyReport(mind, {nowMs})`: (a) **olası çelişkiler**: aynı konuda (anahtar kelime/etiket örtüşmesi yüksek) zıt anlamlı kural çiftleri; sezgisel, modelsiz (olumsuzluk ekleri "yapma/asla/her zaman" vb. örtüşme + zıt kutup). Kesin değil, "olası" diye işaretle. (b) **eskiyen kurallar**: uzun süredir hiç kullanılmamış (`use_count`, son kullanım) ve kullanıcı onaylamamış olanlar. (c) Yeni eskitilenler özeti (`decay` sonucu).
2. Rapor `review.js` haftalık gözden geçirmeye bir bölüm olarak eklenir (yeni sayfa yok) + `suggestions.js`'e `memory_cleanup` kartı: "N kural çiftiniz çelişiyor görünüyor, M kural 3+ aydır kullanılmıyor".
3. **Kullanıcı yanıtı**: "kaldıralım mı" onayı mevcut hafıza komutları/onay akışıyla yürür (`parseCommand` ve "unut" yolu). Rapor hiçbir kaydı kendi silmez/eskitmez/değiştirmez. Kullanıcı onaylı (`user_confirmed`) kayıtları **asla** "kaldırılabilir" diye önerme; yalnız "çelişiyor, hangisi geçerli?" diye sor.
4. Hassas hafıza içeriği raporda gösterilmez (özet + kimlik); bulut bağlamına girmez.

**Test:** `tests/memory-maintenance.test.js`'e ekle: çelişen çift tespit edilir, aynı yönlü çift edilmez; `user_confirmed` kayıt silme önerisine girmez; rapor DB'yi değiştirmez (önce/sonra sayım eşit); boş hafızada çökmez.

---

## D. Anti-library ("yapılmayacaklar" kalıcı kuralı)

**Sorun:** `services/operator/receipt.js` onaylardan öğreniyor: son 30 günde bir araç `rejectMin`+ kez reddedildiyse ve reddi onaydan fazlaysa `kind: 'rule'` önerisi üretiyor ("bu işi artık önermemem için kural ekleyebilirim") ve nedenleri (`reasons`) topluyor. Ama (1) bu yalnız **araç düzeyinde**, strateji/yol düzeyinde değil, (2) öneriden sonra kalıcı, aranabilir bir **"yapılmayacaklar" kaydı** ve (3) yeni bir plan/öneri o yola yaklaşırken uyarı **yok**.

**Mevcut yapı:**
- `receipt.js` satır ~58–63: `by[tool] = {approved, rejected, reasons[]}` ve `grant`/`rule` önerileri.
- Contextual Mind: kullanıcı tercihi kalıcı hafıza türü (procedural/semantic); kural kaydı için mevcut `memory_save` / politika kural yolunu kullan, yeni tablo açma.
- Plan/öneri üretimi: `agent.js`, `services/core/plan-approval.js`, `suggestions.js`.

**Yapılacak:**
1. Kullanıcı bir `rule` önerisini kabul ettiğinde (veya bir işi nedenle reddettiğinde) kayıt mevcut hafıza yoluyla `negatif/anti` etiketli `procedural` kayıt olarak yazılır: ne denendi, neden reddedildi/başarısız oldu, tarih. Kullanıcı onayı olmadan yazılmaz (önerilir, onaylanınca yazılır; hafıza yazma kuralları §6'ya tabi, secret redakte).
2. Yeni öneri/plan üretilirken (kart üretimi ve `plan-approval` ön kontrolü) anti kayıtlarla anahtar kelime/araç eşleşmesi yapılır; eşleşirse öneri **engellenmez**, kullanıcıya "daha önce şu nedenle reddettiniz/zarar gördünüz" notuyla gösterilir ve öneri kartında düşük öncelik/uyarı etiketi alır. Sert engel yok (kullanıcı kararı her zaman son söz).
3. Kayıt "unut" yoluyla kaldırılabilir (mevcut tombstone akışı).
4. Güvenlik kuralları gevşetilemez: anti-library yalnız ek bir **uyarı/öneri filtresidir**, hiçbir politika ya da onay kapısını kaldırmaz.

**Test:** `tests/receipt.test.js` + hafıza testi: reddedilen araç kuralı onaylanınca anti kayıt oluşur; onaylanmazsa oluşmaz; eşleşen yeni öneride uyarı notu görünür ama öneri düşmez; secret içeren neden redakte edilir; "unut" kaydı aktif aramadan çıkarır.

---

## E. Ağır iş öncesi kaynak yükü kontrolü (en riskli — son sıra)

**Sorun:** Ağır iş (render, görsel üretim, uzun video) başlarken sistem yükü bakılmıyor. DÜZELTME (önceki mesajımda yanlıştım): `services/hardware-monitor.js` yalnız RAM değil **CPU ve RAM** yüzdesini 2 sn'de bir ölçüp `system:hardware` olayı yayınlıyor (`{cpu, ram}`); **GPU/VRAM ölçülmüyor**. `services/core/jobs.js` bu olayı hiç kullanmıyor (grep `freemem|ramPercent|hardware` → 0). `services/core/render-guard.js` ayrı bir koruma, yük bakmıyor.

**Mevcut yapı:**
- `jobs.js`: `HEAVY` tablosu (`video_studio_render: {kind:'render', gpu:true, detach:true}`, `image_generate: {gpu:true}`, …), `heavy(name,args)`, aynı tür sıraya girer, ekran/GPU kullanan işlerden aynı anda yalnız biri. Dosya başındaki sözleşme: **jobs.js hiçbir aracı kendi çalıştırmaz ve hiçbir denetimi atlamaz; onay, izin, politika, bütçe, kill switch kararını çağıran verir.** Bu sözleşme bozulmaz.
- `ticketText(...)` ajana "ARKA PLANDA BAŞLADI / SIRAYA GİRDİ" metnini veriyor.
- `hardware-monitor.js` olayını dinleyen bir son-değer tutucu yok; eklenecek.

**Yapılacak (iki küçük parça, davranış kırmadan):**
1. `hardware-monitor.js`'e son ölçümü tutan hafif alan (`last = {cpu, ram, ts}`) ve `snapshot()` ekle (olay yayınını aynen koru; abonelere uyum katmanı gerekmez çünkü yalnız ekleme). GPU için yeni bağımlılık/alt süreç **ekleme**; yoksa `gpu: null` dön ve metinde "GPU ölçülmüyor" de.
2. `jobs.js`'e yalnız **tavsiye** katmanı: ağır iş (HEAVY, `gpu` veya `kind: render`) sıraya girerken/başlarken `snapshot()` eşiği aşıyorsa (örn. CPU>85 veya RAM>90, eşikleri `settings-catalog.js` ayarı olarak kataloğa ekle, varsayılan açık-uyarı) **işi engellemez, otomatik ertelemez**; bilet metnine ve (A ile) bir karta "Sistem yükü yüksek (CPU %x, RAM %y). İşi yine de çalıştır / sonra çalıştır" bilgisi ekler. Kullanıcı kararı yine `/sonra` ve mevcut iş komutlarıyla verilir (`parseCommand`: `/dur`, `/sıra`, `/sonra`). Otomatik erteleme istenirse ayrı kullanıcı kararı gerekir; bu görevde YAPILMAZ.
3. Eşik ayarı yeni ayar olarak `services/core/settings-catalog.js`'e yazılır (CLAUDE.md §4 ayar kataloğu kuralı), değeri `jobs.js` okur.

**Riskler / dikkat:**
- `jobs.js` kalıcı kuyruk değil; süreç kapanınca bekleyen işler düşer. Yeni özellik bunu değiştirmez.
- `tests/jobs.test.js`, `jobs-cancel.test.js`, `jobs-bg-agent.test.js`, `hud-jobs.test.js` aynen geçmeli (mevcut davranış kırılmaz). Yükü sahte `snapshot` ile enjekte et; gerçek CPU'ya bağlı test yazma.
- Ölçüm başarısızsa (try/catch) iş **normal** başlar (fail-open yalnız bu tavsiye için; güvenlik denetimleri fail-closed kalır).

**Test:** yük düşükken bilet metni değişmez; yük yüksekken uyarı notu eklenir ama iş yine başlar/sıraya girer; `snapshot` yokken (monitor kapalı) çökme yok; ayar kapalıyken not eklenmez.

---

## Ortak doğrulama listesi

- [ ] `node --check` tüm değişen dosyalar.
- [ ] İlgili testler + `npm test` (veya `npm run test:report`).
- [ ] Hiçbir yeni araç eylemi, onay verme, izin açma, dış çağrı eklenmedi; kartlar/raporlar salt-okunur.
- [ ] Çıktılarda secret/token yok (`services/core/secret-scanner.js` ile bir tur).
- [ ] `docs/IMPLEMENTATION-STATUS.md` (yeni dosya gerekçesi, varsa), `docs/SESSION-HANDOFF.md` §4/§7, gerekirse `docs/YASIN-ACTIONS.md` güncellendi.
- [ ] Çalışan Mergen'e canlı etki için yeniden başlatma gerekiyorsa kullanıcıya bırakıldı (`YASIN-ACTIONS.md`).

## Bilerek YAPILMAYANLAR (yeniden önerme)

Vekaleten karar, nabız/tuş ritmi/duygu okuma, IoT genişlemesi, kendi kendini finanse eden cüzdan, 3D zihin haritası, gelecek simülatörü, otomatik yük erteleme, anahtar/token yenileme. Gerekçeler `docs/SESSION-HANDOFF.md` §7 madde (42).
