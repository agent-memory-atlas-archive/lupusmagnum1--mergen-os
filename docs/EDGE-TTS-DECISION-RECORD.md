# Karar Kaydı — edge-tts (Bulut TTS Yedeği)

- **Durum:** **Karar verildi: B — Video / publish / export block** (2026-10-04, kullanıcı kararı) ve **canlı yollarda zorlanıyor**
  (Faz 1A / dilim 2, 2026-10-04). Edge-TTS önizleme adaptörü **açık değil**; edge-tts çağrı kodu canlı yollardan kaldırıldı.
- **Tarih:** 2026-10-02 (kayıt açıldı) · 2026-10-04 (karar ve uygulama)

## Karar B — kayıt ve uygulama durumu (2026-10-04)
- **Gerekçe:** lisans belirsizliği / yayın için açık hak yok. Bu hukuki görüş değildir; ürün güvenlik ve uyumluluk varsayılanıdır.
- **Politikaya göre izinli tek bağlam:** kullanıcının açıkça başlattığı, etkileşimli oturumdaki, geçici HUD ses önizlemesi
  (`explicit_user_hud_preview`). Ancak bu dilimde edge-tts için önizleme adaptörü açılmadı: bu bağlamdaki istek de
  `EDGE_TTS_PREVIEW_NOT_ENABLED` ile sonlanır. Yani edge-tts bugün **hiçbir bağlamda** çalışmaz.
- **Kesinlikle engelli:** video seslendirme, video/ses export, render hattı, publish ve zamanlanmış publish, upload,
  paylaşım, mesaj eki, connector teslimi, sosyal/YouTube/podcast/reklam, ticari/gelir çıktısı, arka plan sentezi,
  workflow/schedule çağrısı, toplu üretim, kullanıcı istemeden otomatik sesli yanıt, çıktının kalıcı
  artifact/asset/proof/evidence olarak saklanması. Bunların dışındaki her bağlam varsayılan olarak reddedilir.

### Dilim 2'de yapılanlar (canlı zorlama)
- `app.js` `services.tts`: edge-tts alt süreci ve geçici mp3 yazımı **kaldırıldı**. Tüm çağrılar merkezi ses kapısından
  (`services/voice/preview.js`) geçer; bağlam, açık niyet ve etkileşimli oturum taşımayan çağrı fail-closed reddedilir.
- `POST /api/tts`: bağlamı kapıya iletir; oturum kimliği sunucuda türetilir; ret yapılandırılmış kodla döner.
- `POST /api/voice`: akışı değişmedi; ses isteği bağlamsız olduğu için kapıda reddedilir ve `audio` boş döner.
- `studio/studio.py` `tts()`: `mergen` dışındaki ses `EDGE_TTS_EXPORT_BLOCKED` ile reddedilir; edge-tts kodu kaldırıldı.
- `studio/voice.py` `synth()`: İngilizce dışı metin `VOICE_LOCALE_NOT_SUPPORTED` ile reddedilir; edge-tts kodu kaldırıldı.
- HUD: tarayıcı `speechSynthesis` yedeği kaldırıldı; otomatik sesli yanıt ses üretmez.
- Yerel sağlayıcı (Kokoro) kapalıysa hiçbir yedeğe düşülmez: "Voice provider unavailable."
- Değişmeyenler: `apps/hud/m.html` (mobil ses modu) ve `sidecars/wake_sidecar.py` dosyaları; bağlam göndermedikleri
  için istekleri sunucuda reddedilir. `edge-tts` paketi venv'de kurulu kalır ama hiçbir kod yolu onu çağırmaz.

### Bilinçli işlev kaybı
- Otomatik sesli yanıt, sesli komut yanıtının sesi, mobil ses modu ve uyandırma yardımcısının konuşması çalışmaz.
- İngilizce dışı sesli önizleme yoktur (onaylı yerel ses yalnız İngilizce).
- `mergen` dışı sesle video seslendirmesi yapılamaz.

- **Stabilizasyon (2026-10-04):** video adayları artık storyboard/LLM aşamasından önce içerik ön kontrolünde ertelenir (`docs/CONTENT-PREFLIGHT.md`). Ön kontrol `edge_tts`'i video için geçerli sağlayıcı saymaz; hiçbir yedek yolu yoktur.
- **Voice Pack Evaluation (2026-10-04):** `config/voice-pack-registry.json` içinde `edge_tts` durumu `disabled`; seçim politikası onu hiçbir dil veya bağlam için seçmez ve yedek isteğini `VOICE_PACK_FALLBACK_BLOCKED` ile reddeder (`docs/VOICE-PACK-REGISTRY.md`).
- **Sonraki karar noktası:** lisanslı çok dilli sağlayıcı veya yerel çok dilli model; edge-tts önizleme adaptörünün açılıp açılmayacağı.

> Aşağıdaki "Mevcut durum" ve "Seçenekler" bölümleri kararın alındığı andaki (2026-10-02) durumu anlatır; tarihsel kayıt olarak korunur.

## Mevcut durum
- `app.js` `services.tts`: önce yerel Mergen Voice (Kokoro, yalnız İngilizce) denenir; ses sunucusu yoksa veya dil
  İngilizce değilse `edge-tts` ile Microsoft'un çevrimiçi okuma servisi kullanılır.
- `studio/studio.py` `tts()`: İngilizce dışı **video seslendirmesi** edge-tts ile üretilir (altyazı için kelime sınırları).
- **Veri akışı:** seslendirilecek metin makineden çıkar ve Microsoft'a gider.
- **Lisans/yayın durumu:** servis için yayımlanmış bir kullanım lisansı yok; video/yayın amaçlı kullanım
  **doğrulanmadı**. Kütüphane lisansı ayrıca doğrulanacak.

## Seçenekler
| Seçenek | Ne olur | Etki |
|---|---|---|
| **A — Yalnız geliştirme için izin** | edge-tts yerel geliştirme/sohbet yedeği olarak kalır; video/yayın hattı kullanmaz | İngilizce dışı videolar, Faz 1 lisanslı motoru gelene kadar ya İngilizce ya da sessiz/altyazılı üretilir. Sohbet sesi korunur. |
| **B — Video/yayın engeli** | Seslendirme/export/yayın hattı edge-tts'i reddeder (fail-closed); sohbet yedeği kalabilir | Mevcut İngilizce dışı video üretimi durur veya bekler; günlük dikey video workflow'ları etkilenebilir. Lisans riski kapanır. |
| **C — Tam kapatma** | edge-tts hiçbir yerde kullanılmaz | İngilizce dışı sesli yanıt tamamen durur (Faz 1'e kadar); metin makineden hiç çıkmaz. En güvenli, en çok işlev kaybı. |

## Ortak notlar
- Hiçbir seçenek workflow, scheduler, trader veya onay politikası davranışını kendiliğinden değiştirmez;
  seçilen seçenek yalnızca TTS motor seçimini etkiler.
- Faz 1 lisans doğrulamalı bir motor (ör. Chatterbox Multilingual, MIT) geldiğinde B veya C'nin işlev kaybı kapanır.

## Onay şartı
- **A, B veya C'nin uygulanması ayrı ve açık kullanıcı onayı gerektirir.** Onay olmadan mevcut davranış sürer.
- Uygulama, `config/model-registry.json` zorlamasını (enforcement) açmayı gerektirirse o da ayrı onaydır.
