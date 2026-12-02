# Ses: bugünkü düzen (2026-10-10)

Bu belge ses konusunda tek güncel kaynaktır. Eski kararların ve değerlendirmelerin tarihçesi `docs/arsiv/ses/` altındadır.

## Özet

| İş | Motor | Diller | Nerede |
|---|---|---|---|
| Sohbet yanıtının sesi | **Supertonic 3, ses M5** (yerel, işlemci) | en, tr, de, ru, ar, ko, ja, es, fr, it, pt | `services/voice-tr.js`, `studio/voice_tr.py`, uç `/api/voice-tr/speak` |
| Sohbet yanıtının sesi (kalan diller) | **Kokoro** (yerel) | Çince, Hintçe | `services/voice/`, `studio/voice.py`, uç `/api/tts` |
| Video seslendirmesi | **Supertonic 3, M5** (kurulu değilse ya da ayar `kokoro` ise Kokoro) | Yalnız İngilizce | `studio/studio.py` `tts()`, `services/studio.js` |
| Konuşma tanıma | faster-whisper (yerel) | Çok dilli | `/api/stt`, `studio/voice_tr.py transcribe` |
| Tanıma sözcük düzeltmesi | Sözlük ("Merdan" → "Mergen") | — | `services/voice/stt-corrections.js` |
| Uyandırma sözcüğü | Vosk + sherpa-onnx anahtar sözcük tespiti | İngilizce sözcükler | `sidecars/wake_sidecar.py` |
| Yedek ses | yok | — | Piper paketi 2026-10-11'de kaldırıldı (GPL-3.0). Supertonic kurulu değilse yanıt sesi üretilmez (`TR_VOICE_ENGINE_MISSING`); başka motora geçiş yoktur |

Bulut seslendirme yoktur. Edge-TTS kapalıdır ve yedek değildir (`docs/EDGE-TTS-DECISION-RECORD.md`). Chatterbox 2026-10-10'da kaldırıldı.

## Sesli yanıt ne zaman çalışır

- **Mikrofonla sorulan soru:** yanıt kendiliğinden okunur.
- **VOICE ON anahtarı** (oturumluk, varsayılan kapalı): yazarak sorulan soruların yanıtı da okunur.
- **READ düğmesi:** tek bir mesajı okur.
- Geçmiş, bildirim, araç çıktısı, başka oturumdan gelen mesaj, iş akışı ya da arka plan olayı ses **başlatamaz**.
- Ses dili arayüz diline göre değil **yanıt metnine** göre seçilir (`hud-voice-replies.js` `detect`).
- Kullanıcı yazmaya, konuşmaya ya da yeni mesaj göndermeye başlayınca çalan ses kesilir.

## Sesli sohbet akışı (2026-10-16)

Kullanıcı kararları (2026-10-16): yanıttan sonra **8 saniye** dinleme; araya girme **hoparlörde söz, kulaklıkta ses**; dinleme penceresinde **önce yerel süzgeç**.

- **Mikrofon tur boyunca kapanmaz** (`sidecars/wake_sidecar.py`). Mergen konuşurken araya girilebilir:
  - Hoparlör (varsayılan çıkış adında "kulak/headphone/headset/buds…" yoksa): yalnız "Hey Mergen" (anahtar sözcük motoru ya da "hey m ergen"); tek başına "Mergen" sayılmaz (kendi sesi).
  - Kulaklık: konuşmaya başlamak yeter (iki ardışık yüksek ses bloğu); konuşmanın başı kaybolmaz (ön kayıt). Zorlamak için `MERGEN_BARGE_MODE=voice|word`.
  - Araya girilince ses hemen kesilir (HUD çalıyorsa `voice:wake` `interrupted` olayıyla HUD susar). Yeni söz tanınır; "dur", "sus", "yeter", "iptal" ise Mergen yanıt vermeden susar.
  - Model, yanıtının hangi kısmının söylenebildiğini (sunucudaki son yanıttan cümle sınırında) ve söylenemeyeni tekrar etmemesi gerektiğini not olarak alır (`services/voice/dialog.js` `interruptHint`).
- **Yanıttan sonra 8 sn "Hey Mergen" olmadan dinler.** HUD çekirdeğinde "LISTENING · 8S", çentiğin adasında yeşil kenarlı "Dinliyorum, buyurun" ve geri sayım.
- **Kendisine söylenmeyene yanıt vermez:** pencerede duyulan söz `/api/voice-text` `followup: true` ile gelir; sunucu **yerelde** karar verir (`dialog.addressed`): ad (Mergen/Nixy), istek kalıbı ("…r mısın", "lütfen"), emir, bağlaç ("peki", "ya …?"), gösterme sözcüğü, soru, önceki yanıtla aynı konu artı puan; birbirine öneri ("…elim", "let's") ve başkasına hitap ("Ayşe, …") eksi puan. Eşiği geçmeyen söz modele, sistem günlüğüne ve HUD'a **gitmez**; uyandırma günlüğüne yalnız uzunluğu yazılır. Emin olmak için cümleye "Mergen" eklemek yeter.
- Sınırlar: yankı engelleme yok (bu yüzden hoparlörde söz gerekir); karar sözcük kalıplarıyla verilir, ara sıra size yönelik bir sözü kaçırabilir; düşünme sırasında araya girilemez (yanıt gelince girilebilir).

## Akış ve hız

- Yanıt metni üretilirken HUD'a parça parça gelir (`chat:delta`; 2026-10-16'dan beri bütün sağlayıcılarda: Gemini, OpenAI uyumlu/OpenRouter, OpenAI, Ollama, yerel, Anthropic). Hassas içerik turu ve kayda geçmeyen tur akmaz.
- İlk cümle tamamlanınca ses isteği gider; kalan metin en çok iki parça daha olarak sıraya girer. Toplam sınır 400 karakter.
- Ses modeli sürekli açık bir süreçte durur (`voice_tr.py serve`): ilk sesli istekte başlar, 10 dakika boş kalınca kapanır, Mergen kapanınca sonlanır. Ağ portu açmaz (stdin/stdout).
- Ölçümler (bu bilgisayar): ses süreci açıkken 3–5 saniyelik ses 0,85–1,35 saniyede; ilk istek 2,8 saniye. Gemini'de ilk metin parçası yaklaşık 0,9 saniyede.

## Kurallar

- **İki uç, geçiş yok:** dil bir kez yönlendirilir (yerel uç ya da Kokoro ucu). Uç hata verirse diğerine geçilmez; metin ekranda kalır.
- **Kokoro ucu** (`/api/tts`) sunucu politikasından geçer (`services/voice/policy.js`, `voice-policy/3`): bağlam, açık kullanıcı niyeti, dil doğrulaması, kill switch.
- **Yerel uç** (`/api/voice-tr/speak`) yalnız bilgisayardaki HUD'den çağrılır; test modunda ve kill switch açıkken çalışmaz; dil sabit listeden seçilir.
- **Video seslendirmesi** yalnız onaya bağlı render biletiyle çalışır; motor render başında bir kez seçilir ve günlüğe yazılır; render ortasında başka sese geçilmez. Ayar: `narration_voice` aracı (`m5` ya da `kokoro`).
- Ses klonlama ve ses karıştırma yoktur.

## Kurulu dosyalar (depo dışı)

| Ne | Yer | Boyut | Lisans |
|---|---|---|---|
| Supertonic 3 modeli (sabit sürüm `3cadd1ee`) | `skills/studio/supertonic/` | yaklaşık 400 MB | OpenRAIL-M |
| `supertonic 1.3.1` paketi | Studio Python ortamı | 51 KB | MIT |
| Kokoro modeli | `skills/studio/kokoro/` | — | Apache-2.0 |

## Lisans notları (yayın ve ticari yapı için)

- **Supertonic (OpenRAIL-M):** üretilen ses üzerinde hak iddia edilmez, ama kullanım kısıtları vardır. Bunlardan biri, üretilen içeriğin **makine üretimi olduğunu açıkça belirtmeden** yayılmamasıdır. YouTube'a yüklenen videolarda "yapay zekâ ile üretilmiş/seslendirilmiş" bildirimi (açıklamada ve platformun kendi işaretinde) kullanılmalıdır. Başkasını taklit etmek yasaktır.
- **Piper kaldırıldı (2026-10-11):** kod yolu, `piper-tts` paketi ve beş ses modeli. Yanıt sesinde GPL bağımlılığı kalmadı; Korece ve Arapça ses lisans sorunu da bununla kapandı.
- Bu belge hukuki görüş değildir; ticari dağıtımdan önce lisans metinleri bir hukukçuyla gözden geçirilmelidir.

## Bilinen sınırlar

- Supertonic'te Çince yok.
- Seslerin doğallığı kullanıcının kulağıyla seçildi (M5); dil dil anadili değerlendirmesi yapılmadı.
- Uyandırma sözcüğüyle sorulan Türkçe sorunun yanıtını yardımcı süreç bütün gelince okur (akış HUD sohbetinde ve HUD'un okuduğu yanıtlarda).
- Telefon sayfasında (`/m`) sesli yanıt yerel uçtan değil eski yoldan gider; tek ses telefona taşınmadı.

## İlgili belgeler

- `docs/VOICE-TR.md`: Türkçe tanıma ve konuşma (Piper dönemi; tanıma kısmı güncel).
- `docs/KOKORO-AUTO-START.md`: Kokoro sunucusunun Mergen ile başlatılması.
- `docs/EDGE-TTS-DECISION-RECORD.md`: bulut sesinin neden kapalı olduğu.
- `docs/arsiv/ses/`: Kokoro karar kaydı, ses temeli (Faz 1A), ses paketi değerlendirmesi ve kaydı, lisans envanteri (4 Ekim dönemi; tarihçe).
