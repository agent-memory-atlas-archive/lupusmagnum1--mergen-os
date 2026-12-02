# MERGEN OS — FEATURE STATUS REPORT · Full Capability Weekend Test Mode

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> `full_capability_weekend_test_v1` **etkin**. Bu etkinleştirme görevinde gerçek seslendirme, ffmpeg/ffprobe, MP4, OAuth, yükleme, yayın, mesaj, e-posta, ödeme, trade, bağlayıcı yazımı veya başka bir dış etki **oluşmadı**.
> Yüksek riskli yetenekler test modunda da kapalıdır.

## Report header
- **Timestamp:** 2026-10-05 13:10
- **Phase:** Full Capability Weekend Test Mode — test modu politikası, limitler, canary tek seferlik kapı belirteci, insan başlatmalı onay gönderimi, YouTube amaç/kapsam modeli, bağlayıcı sınıflandırması, trade doğruluğu, Bekçi bekleme penceresi, HUD durumu, etkinleştirme
- **Commit hashes:** `a6eee5d` (kod + testler) · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 2516 (08:05:30) · test modu PID 25192 (12:51:52, kapatıldı) · sonra **PID 15260** (12:52:26 normal açılış), portlar 3000/3100, 8012; Kokoro ses sunucusu 8769 (değişmedi); Chatterbox süreci yok
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`; emir 14 → 14
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım hash'i `31f08df315a8` aynı; hiçbir workflow duraklatılmadı veya değiştirilmedi
- **External action count:** 0

## Scope delivered versus requested
| İstenen | Durum |
|---|---|
| 1. Test modu politikası ve neden kodları | **yapıldı** (`ops_state` + `audit`; yeni tablo yok) |
| 2. Yerel / salt-okunur / taslak yetenekler | **etkin**: Shadow tüm kapsamlar, Trend Radar LLM puanlaması (bütçe içinde), mevcut taslak ve tanılama araçları. Yeni taslak otomasyonu veya workflow ölçümü **eklenmedi** |
| 3. Canary "armed" + tek seferlik belirteç | **yapıldı**; üç kod kapısı kapalı |
| 4. YouTube private-only yolu | **yapıldı** (amaç/kapsam modeli; ilk bağlantı yalnız yükleme kapsamı); analitik/yorum amaçları tanımlı ama etkin değil |
| 5. Bağlayıcı test hazırlığı | **yapıldı** (ada dayalı sınıflandırma + araç kapısı) |
| 6. Gelir / sosyal / trade | Trade doğruluğu **düzeltildi**; gelir taslak etiketi durum görünümünde; sosyal sözleşmeler **yazılmadı** (yetenekler kapalı) |
| 7. Test kataloğu | **yapıldı** (9 test; `docs/FULL-CAPABILITY-WEEKEND-TEST-MODE.md` §5) |
| 8. HUD | **yapıldı** (durum kartı; 14 satır) |
| 9. Testler | **yapıldı** (5 yeni test) |
| 10. Yedek, test modu, normal mod, 15 dk gözlem | **yapıldı** |

## Capabilities activated for the test mode
- Shadow gözlemcisi: `tools` → `tools`, `skills`, `workflows` (yalnız öneri).
- Maliyet bütçeleri: günlük 1 USD, haftalık 5 USD, aylık 15 USD → içerik ön kontrolünde bütçe `ok`; Trend Radar puanlaması `local` → `llm` (tavan içinde).
- Günlük LLM çağrı tavanı: 800 → 300.
- Onay taslağından onay isteği gönderimi (yalnız yerel HUD, yalnız geçerli taslak, tek bekleyen istek).
- Test modu durum görünümü.

## Capabilities armed but approval-gated
| Yetenek | Günlük limit | Koşul |
|---|---|---|
| Yerel video canary | 1 | Birebir onay + tek rezervasyon + tek seferlik belirteç |
| Private YouTube yüklemesi | 1 | Bağlantı + köken kaydı + birebir onay; yalnız `private` |
| OAuth bağlantısı | 1 | Onay; yalnız yükleme kapsamı |
| Yorum yanıtı | 1 | Birebir hedef/metin onayı; amaç etkin değil |
| Bağlayıcı yazımı | 1 | Birebir argüman onayı; yalnız `write` sınıfı |
| Ürün taslağı | 2 | Bütçe |
| Paper trade oturumu | 1 | Onay |

## Deliberately blocked
Public yayın (unlisted dahil), sosyal gönderi, Instagram yanıtı/DM, e-posta ve mesaj gönderen bağlayıcı araçları, silen/paylaşan/finans bağlayıcı araçları, gerçek trade (`trade_go_live`), mağaza listeleme (`product_publish`), otomatik yanıt ayarı, API anahtarı oluşturma, kendi kodunu değiştirme (`self_improve`, `self_merge`), planlı kanallardan bilgisayar/tarayıcı eylemi, Chatterbox, Edge-TTS, bulut yedeği, skill terfisi, hesap oluşturma. Hepsi `WEEKEND_TEST_CAPABILITY_NOT_ALLOWED`.

## Cost limits and enforcement evidence
- Değerler: `docs/COST-GUARDRAILS.md`. Canlı: bütçe durumu `ok/ok/ok`; `costGuardrails: enforcing`.
- Testler: bütçe yok → `WEEKEND_TEST_BUDGET_REQUIRED`; bütçe dolu → `WEEKEND_TEST_BUDGET_EXCEEDED`; bilinmeyen maliyet → engel; tek eylem tavanı; limit dolunca `WEEKEND_TEST_LIMIT_REACHED`; reddedilen istek hak tüketmez; ortam değişkeni modu veya limitleri değiştiremez.

## Workflow and watchdog result
- Workflow'lar duraklatılmadı. Gözlem penceresinde zamanlayıcı kaydı değişmedi; yeniden deneme döngüsü yok.
- Bekçi: görevi bulunamayan hedef ilk başarısız denemeden sonra yalnız gözlenir; hedef başına saatte en çok bir deneme. (Testte sahte görev çalıştırıcıyla doğrulandı.)
- Workflow süre/çağrı/maliyet dağılımı için yeni ölçüm eklenmedi.

## PC Use policy result
- PC Use açık kaldı (devre dışı bırakılmadı). Test modu etkinken `pcuse_*`, `desktop_*`, `browser_click/type`, `screen_look`, `run_powershell` araçları planlı/arka plan kanallarında reddedilir; insan oturumunda mevcut onay akışı geçerlidir. Durum: `human_invoked_visible_only`, `autonomous: blocked`.

## Video canary armed proof
- `EXECUTION_MODE = 'disabled'`, `REAL_RENDER_ENABLED = false`, `CANARY_BRIDGE_ENABLED = False`; canlı: `realEnabled: false`, kapı durumu `none`, rezervasyon `none`, canary onayı 0.
- Belirteç: yalnız tüketilmiş onay + tüketilmiş rezervasyon + etkin test modu + kapalı kill switch ile üretilir; (onay + plan özeti + rezervasyon + iş kimliği) ile bağlıdır; yalnız bellekte; aynı anda tek; 25 dk; tek kullanım.
- Kapı yalnız yürütme penceresinde açılır ve başarı, hata, zaman aşımı ve iptalden sonra kapanır (dördü de sınandı). Yanlış belirteç `gate_token` adımında durur.
- Python köprüsü belirteci iş işaretindeki özetle, plan ve iş kimliğiyle ve süreyle doğrular (öz-testte 9 ek kontrol).
- Tek hak yanmadan önce ön koşullar denetlenir: sahne düzeni, senaryo kaynağı özeti, ffprobe, Studio Python'u, yerel ses sunucusu.
- Gerçek canary çalıştırılmadı; `data/videos/_canary` yok.

## YouTube private-only scope proof
| Amaç | Etkin | Kapsam |
|---|---|---|
| `private_upload_only` | evet | `youtube.upload` |
| `analytics_readonly` | hayır | `yt-analytics.readonly` |
| `comments_readonly` | hayır | `youtube.readonly` |
| `single_comment_reply` | hayır | `youtube.force-ssl` |
| `public_publish` | engelli | — |
- Bağlantı adresi artık yalnız yükleme kapsamını ister (önceki: yükleme + okuma + tam yetki). Etkin olmayan amaç `YT_PURPOSE_NOT_ENABLED`.
- Test modu etkinken `youtube_publish` yalnız `private` kabul eder; `unlisted` ve `public` reddedilir. Canlıda YouTube bağlı değil; OAuth başlatılmadı.

## Connector classification proof
- Canlı (yalnız sayılar): 34 araç — 24 okuma, 5 yazma, 5 iletişim, 0 yıkıcı, 0 finans, 0 kimlik. Kurallar: `docs/CONNECTOR-GOVERNANCE.md`.
- Bu görevde bağlayıcı yazımı yapılmadı.

## Trade, revenue and social truthfulness
- Trade: durum `liveExecution: not_implemented`; `goLive` metni düzeltildi (30 gün; canlı yürütme yok). Paper motoru değişmedi; oturum başlatılmadı; Binance bağlanmadı. Emir sayısı tavanı kodda yok (belgelendi).
- Gelir: taslak üretimi mevcut araçlarla; listeleme ve ödeme kapalı. Ürün kayıtlarının durum alanı değiştirilmedi; `draft_not_for_sale` etiketi durum görünümündedir.
- Sosyal: yorum/DM/topluluk/çapraz paylaşım yetenekleri kapalı; ayrı sözleşme belgeleri yazılmadı.

## Backup and restart proof
- Yedek: `backups/manual/2026-10-05-1236-pre-full-capability-weekend-test`; boyut + SHA-256 eşleşti; `integrity_check` ok; 79 tablo; `ops_state` özeti `3127d748ff0f`. Yol kapısı 7/7 geçersiz yolu reddetti.
- Kapatma: süreç zinciri doğrulandı, Ctrl+C, portlar kapandı. Etkinleştirme Mergen kapalıyken yapıldı (betik, Mergen açıkken çalışmayı reddeder).
- Etkinleştirmenin yazdıkları: `ops_state` içinde mod kaydı ve Shadow kapsamları; `cost_budgets` içinde 3 satır; 2 denetim kaydı (#2062, #2063).
- Test modu (PID 25192, yalnız GET): mod etkin, 14 satır, canary `armed_requires_exact_approval`.
- Normal mod (PID 15260): `/`, `/video-launch` 200; Kokoro kullanılabilir; Chatterbox `experimental_disabled`; Edge-TTS kapalı; YouTube bağlı değil.

## Stability observation (normal mod, 15 dk, 60 sn aralık)
- Pencere 12:53:17 → 13:08:22, 16 ölçüm.
- LLM: 12 → 14 çağrı (dakikada en çok 1); bir çağrı Trend Radar puanlaması, biri planlı workflow #3 (13:00). Sınırsız döngü yok; bütçe durumu boyunca `ok/ok/ok`.
- Zamanlayıcı: tek olağan çalıştırma (#3 Opportunity scan, 13:00): denetim 2063 → 2064, komut +1, mesaj +2, `next_run`/`last_run` güncellendi. Yeniden deneme fırtınası yok.
- Trend Radar: `trend_seen` 452 → 453; içerik kaydı oluşmadı (56 → 56).
- Değişmeyenler: kill switch false, onay 58 (bekleyen 0), canary onayı 0, rezervasyon 0, proof 311, emir 14, tablo 79, şema hash'i `6dd6308e0961`, zamanlama tanımları, test modu kullanım sayaçları (hepsi 0), kapı durumu `none`, `realEnabled: false`.
- ffmpeg / ffprobe / görsel üretim süreci: 0. `data/videos/_canary` yok. Dış eylem, bağlayıcı yazımı veya beklenmeyen süreç yok.
- Canlı HUD (tıklama yok): en/tr/ar × 375/720/1280/1440; yatay taşma yok, RTL doğru, GET dışı istek 0, konsol hatası 0; "Submit for approval" başlangıçta devre dışı.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Weekend test modu politikası ve araç kapısı | Etkin |
| Maliyet bütçeleri | Uygulanıyor |
| Shadow gözlemcisi (tüm kapsamlar), Trend Radar LLM puanlaması | Etkin |
| YouTube amaç/kapsam modeli, bağlayıcı sınıflandırması | Etkin |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Canary tek seferlik belirteç yolu | Hazır; yalnız sahte adaptörlerle sınandı |
| Onay gönderimi | Canlı; kullanılmadı |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Test 1 (yerel canary) | Senaryo içeren içerik kaydı + ayrı onay |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Canary çıktısının içerik + köken kaydına bağlanması (Test 2) | Ayrı karar |
| Analitik / yorum amaçlarının etkinleştirilmesi (Test 3–5) | Ayrı karar |
| Workflow maliyet/süre ölçümü; sosyal sözleşmeler | Ayrı karar |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Public yayın, sosyal gönderi, toplu mesaj/e-posta/DM | Limit 0 |
| Gerçek trade, ödeme, iade | Kapalı / uygulanmadı |
| Özerk PC Use, kendi kodunu değiştirme, skill terfisi, hesap oluşturma | Kapalı |
| Chatterbox, Edge-TTS, bulut yedeği | Kapalı |

## Tests
- Yeni: `tests/weekend-test-mode.test.js` — 5 test (politika; araç kapısı; canary belirteci; YouTube/bağlayıcı/trade/Bekçi; HUD ve onay gönderimi).
- Güncellenen: `video-canary`, `canary-execution`, `canary-real-adapter`, `canary-runnable-pipeline`, `chatterbox-youtube`, Python öz-testi (yeni onay gönderim ucu, belirteç kapısı, ön koşullar).
- Tam paket (`npm run test:report`): **485 / 485 geçti, 0 başarısız** (önceki 480 + 5).
- Paket genelinde gerçek alt süreçler: köprü öz-testi (Python, standart kütüphane) ve bilinen eski `f4` testinin başlattığı iki `longform.py` süreci (seslendirme engelinde durur).

## Secret scan
- `--staged` (her commit): 0 bulgu · `--repo`: 0 bulgu.

## License state
- Yeni model, paket, binary veya indirme yok. `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri aynı. DB şeması değişmedi (79 tablo).

## Risk
- "Submit for approval" artık çalışır durumda: geçerli bir taslak gönderilip Onaylar'da onaylanırsa **gerçek** canary çalışır. `studio.py` canary dalı ve gerçek ölçüm ilk kez orada çalışacaktır; hata olursa iş güvenli biçimde durur ama tek canary hakkı tüketilir.
- Bütçe tanımı Trend Radar'ın LLM puanlamasını açtı (günlük 1 USD tavanı).
- Bağlayıcı sınıflandırması ada dayalıdır.

## Approval requirements
- Katalogdaki her test ayrı onay ister. Öncelik: Test 1.
- Public yayın, gerçek trade, toplu mesaj, ödeme, hesap oluşturma, özerk kendini değiştirme: ayrı açık karar olmadan yok.

## Known limitations
- Canary bütçesi toplamda tek canary'ye izin verir.
- Test 2 için eksik: canary çıktısını içerik ve köken kaydına bağlayan akış.
- Private-only kuralı test modu etkinken uygulanır.
- İçerik/video taslağı limitleri için ayrı sayaç yok.
- Haftalık kendini geliştirme workflow'u duraklatılmadı; `self_improve` çağrısı onaylansa bile test modunda araç kapısında reddedilir.

## Rollback
```
node scripts/weekend-test-mode.js stop          # Mergen kapaliyken
git revert <belge commit'i> a6eee5d
```
- Ardından resmi Mergen yeniden başlatması. Maliyet bütçeleri HUD > Operator'dan kaldırılabilir; Shadow kapsamları HUD'den daraltılabilir.
- Acil durum: HUD'deki kill switch düğmesi veya `POST /api/guard {"killSwitch":true}`.
- Tam geri dönüş için yukarıdaki yedek (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader ayarı ve portföyü, workflow/schedule tanımları, 38 skill, Faz 3/4, Revenue Engine, DB şeması, bağımlılıklar, Voice replies, Kokoro-only politikası, üç canary kod kapısı, Chatterbox kurulum klasörü: değişmedi.
- PC Use açık/kapalı durumu, mevcut tarayıcı profili ve kimlik bilgileri: dokunulmadı.

## Next safe phase
- Otomatik başlayan bir sonraki adım yok. Sıradaki mesaj, test kataloğundan ayrıca onaylanmış bir seçim olmalıdır; tercihen Test 1 (tek yerel canary MP4).
