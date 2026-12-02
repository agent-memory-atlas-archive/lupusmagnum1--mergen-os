# Görev: Hız H3 (araç tanımlarını küçültme) + sesli yol ölçümü (H4/H5 ölçüm kısmı)

Yazan: Claude (denetçi), 2026-11-10. Uygulayan: diğer ajan. Denetim: Claude, diff ve testlerle.
Kurallar: `CLAUDE.md` geçerli. Yeni bağımlılık yok, push yok, canlı DB'ye dokunma. Her adım **ayrı commit**; her commit öncesi `npm test` tam geçer ve staged diff'te gizli değer taraması yapılır. Davranış değiştiren her şeyin kapatma anahtarı (ortam değişkeni) olur.

## Ölçülen başlangıç (2026-11-10, Claude)
- Canlı `[HIZ]`: Vertex Flash-Lite medyan 1,2 sn (ilk parça 0,9), girdi medyan **~4.044 tok**; OpenRouter ücretsiz medyan 3,1 sn.
- Bu 4.044 tokenin **~3.900'ü araç tanımı**: 18 çekirdek araç tam şemayla **~2.865**, katalog (`tool_call`/`tool_inspect`, 25 araç) **~1.073**.
- Çekirdekte en büyükler: `media_control` 515, `delegate_parallel` 301, `fx_convert` 246, `reminder_set` 238, `delegate_to` 187, `schedule_create` 167, `web_search` 166.
- Ölçüm betiği mantığı: `services/core/tools.js` araçlarından `services/crew.js` `ORCHESTRATOR_CORE` şemalarını ve `tool-catalog.specs(...)` çıktısını JSON'a çevir, uzunluk/3,5. Bu hesabı `scripts/speed-report.js`'e `--tools` seçeneği olarak ekle (adım 1), böylece önce/sonra aynı araçla ölçülür.

## Adım 1 — Ölçüm aracı (davranış değişmez)
`node scripts/speed-report.js --tools`: çekirdek ve katalog token tahmini, araç başına sıralı liste. Test: `tests/speed-report.test.js` (sayı > 0, çekirdek adları listede).

## Adım 2 — Şema açıklamalarını kısaltma (davranış değişmez)
- Hedef: çekirdek toplamı **≤ 2.000 tok** (şimdi ~2.865).
- Yalnız `description` metinleri ve parametre açıklamaları kısaltılır; parametre adları, türleri, `required`, `enum` değerleri **değişmez**.
- En büyük 7 araçtan başla. Örnek ve uzun açıklama, araç `run` içindeki hata iletisine ya da `tool_inspect` sonucuna taşınabilir.
- `[ONAY GEREKIR]` işareti ve risk sınıfı aynen kalır.
- Kabul: `tests/capabilities.test.js` ve bütün araç testleri geçer; `--tools` önce/sonra sayıları commit iletisine yazılır.

## Adım 3 — Selamlaşma turunda araçsız çağrı (davranış değişir, anahtarlı)
- Yalnız **kullanıcının kendi isteğinde** (`userFacing`) ve yalnız saf selamlaşma/sohbet olduğunda (ör. "merhaba", "nasılsın", "teşekkürler") model çağrısına **araç listesi gönderilmez**.
- **DİKKAT:** `complexity-engine.js` `chat_or_fact` sinyali kısa olgu sorularını da kapsar ("Denizli'de yarın hava?" → `weather` aracı gerekir). Bu sinyal tek başına **kullanılmaz**. Yalnız `CHAT` düzenli ifadesi eşleşir **ve** metinde araç gerektiren hiçbir ipucu yoksa (soru işareti, sayı, tarih/saat sözcüğü, hava/haber/hatırlat/not/ekle/çal/aç/ara/kur/döviz vb.) araçsız gidilir. Şüphede araçlı.
- Model araçsız turda araç istemeye kalkarsa (ör. "bakayım" deyip duraksarsa) bu tur için tam araç listesiyle bir kez yeniden denenir; günlükte görünür.
- Anahtar: `MERGEN_CHAT_NO_TOOLS=0` eski davranış.
- `[HIZ]` satırına `araçsız` etiketi; `speed-report` bunu ayrı sayar.
- Testler: selam → araçsız; "yarın hava?" / "not al süt" / "5 dolar kaç TL" / "merhaba, yarın hava nasıl" → araçlı; anahtar 0 → hep araçlı; araç kaçağı yok (araçsız turda `tool_call` dönerse yeniden deneme yolu).

## Adım 4 — Sesli yol ölçümü (H4/H5 ölçüm kısmı, davranış değişmez)
Şu an `[HIZ]` yalnız ajan turunu ölçer. Ekle (yalnız süre, içerik yok, `services/core/turn-timing.js` deseniyle):
- **Uyandırma → kayıt başı**: `services/wake-runtime.js` / `sidecars/wake_sidecar.py` algılama anı.
- **Konuşma tanıma süresi**: `/api/stt` ucunun istek→metin süresi (STT modeli adıyla).
- **Ses ilk parça**: yanıt metninin ilk cümlesi → ilk ses parçası hazır (`services/voice-tr.js`; istemci tarafı `apps/hud/assets/hud-voice-replies.js` çalma başlangıcını `/api/...` üzerinden bildirebilir — yeni uç gerekiyorsa yalnız yerel HUD oturumu).
- **Soğuk/ılık**: ilk STT ve ilk ses çağrısı açılıştan beri ilk mi (H5 için kanıt).
- Tek satır: `[HIZ-SES] uyandirma→kayit X | stt Y (model) | ajan Z | ses ilk parca W | soguk:evet/hayir | toplam T`.
- `speed-report.js` bu satırları ayrı bölümde özetler. Testler sahte zamanlayıcıyla.

## Teslim
- Dört commit (adım başına bir), dal: ajanın kendi dalı. Birleştirme/yeniden başlatma **yok**; Claude denetler, sonra kullanıcı onayıyla canlıya alınır.
- Commit iletisinde: `npm test` sonucu (geçen/toplam), `--tools` önce/sonra sayısı.
- `docs/IMPLEMENTATION-STATUS.md`'ye yeni dosya gerekçesi (varsa) ve `docs/SESSION-HANDOFF.md` §7'ye kısa not.

## Canlı karşılaştırma (Claude yapar, birleştirmeden sonra)
Aynı üç cümle HUD'dan ("Merhaba nasılsın", "Denizli'de yarın hava", "bir günde kaç saniye") önce/sonra; `speed-report` girdi tok ve ilk parça medyanı. Ses yolu: "Hey Mergen, saat kaç" 3 kez (ilki soğuk).
