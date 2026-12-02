# MERGEN OS — FEATURE STATUS REPORT · Revenue Launch v1 canlıya alma (yalnız salt-okunur doğrulama)

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Ürün paketi, listeleme, checkout, ödeme, OAuth, genel yayın, sosyal gönderi, e-posta/DM, video, TTS veya trade oluşturulmadı/çalıştırılmadı.

## Report header
- **Timestamp:** 2026-10-04 13:50
- **Phase:** Revenue Launch v1 activation — Revenue Engine v1 kodunun çalışan sürece yüklenmesi (resmi yeniden başlatma) ve GET-only doğrulama
- **Commit hashes:** yüklenen kod: `20a1db3`, `dc6bff2`, `6b30504`, `aa481a2`, `2bb7816` · bu görevde kod değişikliği yok; belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 5028 (08:52:29 açılış) · test modu PID 6680 (13:44:31–13:45, kapatıldı) · sonra **PID 23528** (13:45:11 normal açılış), port 3000 (HUD), 3100 (bağlantı sunucusu), 8012 (workspace-mcp); yerel ses sunucusu 8769 (PID 10504) yeniden başlatılmadı
- **Kill switch:** false → false (değiştirilmedi; son guard kaydı #2039)
- **Trader:** paper / enabled / grid BTCUSDT → aynı; ayar hash'i `f73b35f09ede`, portföy hash'i `08a121722d3a`, emir 13 → 13
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım hash'i `31f08df315a8`, `next_run` hash'i `1c622341767f`, `last_run` hash'i `72e5a607f29e` → hepsi aynı; gecikmiş 0 → 0
- **External action count:** 0

## Backup and path gate
- Klasör: `backups/manual/2026-10-04-1342-pre-revenue-launch-activation`
| Dosya | Boyut (B) | SHA-256 (ilk 16) |
|---|---|---|
| `mergen.db` | 3301376 | `38BE6CD1AA9FE64B` |
| `mergen.db-wal` | 3469072 | `D9AC76FFF37A6C75` |
| `mergen.db-shm` | 32768 | `1F764435F7A6F2B8` |
| `mergen.snapshot.db` | 3330048 | `603D6AB019090DD3` |
- Manifest boyut + SHA-256 eşleşti; snapshot `integrity_check` = ok; 79 tablo.
- Yol kapısı: boş, `.`, `backups/manual`, `backups/manual/*`, önceki yedek klasörü, `../../`, `undefined`, hedef + `/..` → 8/8 `exit 1` (modül yüklenmeden). Hedef tam desenle geçti.
- Başlatma kapısı: kök tam olarak proje kökü, `app.js` mevcut, wildcard yok, port 3000 kapalı şartlarıyla; aksi halde süreç başlatılmaz.

## Restart procedure
| Adım | Sonuç |
|---|---|
| Tam test paketi | 408 / 408 geçti |
| Sağlık | `/api/status` 200; yayın araçları (`youtube_publish`, `product_publish`) risk sınıfı `external` (onay kuyruğu) |
| Süreç zinciri | 5028 node ← 15296 cmd ← 15784 npm ← 13360 powershell: doğrulandı |
| Kapatma | Konsola Ctrl+C; "Mergen OS kapatiliyor..."; 3000/3100/8012 kapandı; node süreci 0; workspace-mcp kapandı |
| Test modu | PID 6680; doğrulama sonrası Ctrl+C ile kapatıldı; portlar kapandı |
| Normal mod | PID 23528, görünür pencere; HUD 3000 açık |

## Test-mode proof (yalnız GET)
- `/api/status` → `testMode: true`. Konsol: DB yazımı engellendi · watchdog engellendi · kasa yüklenmedi · HUD salt-okunur · trader, trend, ops, workspace, affiliate, engage başlatılmadı.
- `/launch` 200 · `/api/revenue-launch/status` 200 · `manifest`, `drafts`, `connections`, `marketing` 200 · `/products` 200.
- Durum: ürün seçili · paket diske yazılmadı · kalite kapısı 21/21 · sağlayıcı `not_connected` · doğrulanmış gelir 0 / `not_verified`, mock ayrı · funnel `connection_required` · video `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED`.
- Baseline → test modu durum farkı: **yok** (tablo, şema hash'i, onay, proof, denetim, komut, mesaj, emir, ürün, taslak, abone, defter sayıları ve `workspace/revenue-delivery` yokluğu dahil).
- Konsolda Revenue Engine, ürün, render veya ses satırı yok.

## Normal-mode proof (yalnız GET)
| Kontrol | Sonuç |
|---|---|
| `/launch` | 200 |
| `/api/revenue-launch/status` | 200; test modundaki yanıtla birebir aynı (zaman alanları hariç) |
| `/products` | 200; "Revenue Launch" bağlantısı `/launch` → 200 |
| Ürün | The Solo Creator AI Content OS · 1.0.0 · 12 USD |
| Paket | `writtenToDisk: false`; `workspace/revenue-delivery` yok |
| Kalite kapısı | 21/21, bellekte |
| Listeleme sağlayıcısı | `not_connected`; onay istenemez (`LISTING_TARGET_UNRESOLVED`, 6 madde) |
| Gelir | doğrulanmış 0 / `not_verified`; mock 0 (ayrı etiketli) |
| Funnel | `draft` / `connection_required` / genel URL yok |
| Dağıtım | 20 taslak; `manual_review_required`; `autoPublish: false` |
| İnsan adımları | 8 adım görünür (satış platformu, KYC/payout, sağlayıcı bağlantısı, listeleme onayı, ilk gönderi onayı dahil) |
| Bağlantı rehberi | 8 entegrasyon; 7 `not_connected`, 1 `disabled`; `startsOAuth: false` |
| Trend Radar | açık, etkin, yerel puanlama; video `deferred` / `CONTENT_NARRATION_PROVIDER_REQUIRED` |
| Ses/video politikası | Edge-TTS `previewEnabled: false`, `fallback: false`; Kokoro yalnız önizleme; video seslendirme/export/publish engelli |

## Browser validation
- **Canlı HUD** (Chromium, tıklama yok): en/ar × 375/720/1280/1440 = 8 yükleme. Yatay taşma yok · taşan öğe 0 · Arapçada `rtl` · 8 kart · düğme devre dışı · GET dışı istek 0 · dış adres 0 · konsol/ağ hatası 0.
- Sayfa açılışındaki istekler: `GET /launch`, 5 statik varlık, `GET /api/revenue-launch/status`, `GET /api/content-preflight/status`.
- **İzole harness** (geçici DB, önceki görev): en/tr/ar × 4 genişlik = 12 kombinasyon, aynı sonuç; ayrıntı bölümleri açıldığında da yalnız GET.
- Canlıda "Request listing approval" düğmesine veya herhangi bir kontrole tıklanmadı. Sayfada "Prepare product draft" kontrolü yoktur.
- Not: doğrulama sırasında `/api/revenue-launch/status` adresine yanlışlıkla bir `OPTIONS` isteği gönderildi; sunucu 403 ile reddetti, durum değişmedi. Bunun dışında canlıya yalnız GET gönderildi.

## Stability observation (normal mod, 90 sn, 10 sn aralık)
- Pencere 13:45:13 → 13:46:43, 10 ölçüm, fark: **yok**.
| Sayaç | Değer (baş = son) |
|---|---|
| Kill switch | false |
| approvals / skill factory onayı | 58 / 0 |
| proofs / audit | 310 / 2043 |
| commands / messages | 1515 / 2773 |
| trade_orders | 13 |
| scheduler çalıştırma kaydı / tanım hash'i | 1094 / `31f08df315a8` |
| content / failed / deferred | 56 / 30 / 0 |
| trend_seen / video / deferred | 420 / 30 / 0 |
| LLM çağrı (gün) | 8 |
| tablo sayısı | 79 |
- 13:47:23'teki tam durum karşılaştırması (baseline → son): **fark yok**. Ürün (15 kayıt, hash `9e52775d2776`), `social_drafts` 0, `subscribers` 0, `ledger` 0, `integration_drafts` 0, bekleyen onay 0.

### Bu görevden bağımsız olağan etkinlik
- Açılışta mevcut davranış: kasa yüklendi, haber riski okundu, mevcut bağlayıcılar (Composio, Google Workspace) bağlandı. 08:52 açılışındaki satırlarla aynı.
- Trend Radar açılıştan 90 sn sonra taradı: yeni başlık yok (`collected 0`).
- Gözlem penceresinde zamanlayıcı, trader emri, bekçi denemesi veya yedek kaydı oluşmadı. Sonraki planlı workflow 18:30.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Revenue Launch HUD (`/launch`, yalnız GET) | Canlı; launch-ready, revenue-active değil |
| Kill switch, zamanlayıcı, onay kuyruğu, Trend Radar, içerik ön kontrolü | Değişmedi |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Mock listing / checkout / teslim, funnel telemetrisi | Yalnız bellek içi; canlıda hiç çağrılmadı |
| Ürün paketi yazımı | Yalnız açık komutla; çalıştırılmadı |
| Kokoro önizleme | Yalnız açık İngilizce HUD önizlemesi; bu görevde çağrılmadı |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| — | Bu görev kapsamında açık iş yok |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Gerçek satış platformu adaptörü, genel landing, kalıcı telemetri | Ayrı kararlar |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Ürün paketi yazma, listeleme, checkout, ödeme, payout, OAuth, funnel yayını | Bu görevin dışında; kullanıcı adımı |
| Gönderi, e-posta, DM, video, TTS, trade | Kapsam dışı |

## Tests
- `npm run test:report`: 408 / 408 geçti, 0 başarısız (kapatmadan önce). Belge testleri commit öncesi yeniden çalıştırıldı.

## Secret scan
- `--repo`: 0 bulgu (658 dosya) · `--staged` (belge commit'i): 0 bulgu.

## License state
- Değişiklik yok. Yeni model, paket veya sağlayıcı yok.

## Risk
- `/launch` artık uzak HUD oturumlarından da okunabilir (salt-okunur; gizli veri içermez).
- Ürün içeriği hâlâ insan incelemesi bekliyor (`draft`).

## Approval requirements
- Paket yazma, sağlayıcı bağlama, listeleme, yayın, gönderi, e-posta, video/ses sağlayıcısı: ayrı açık onay.

## Known limitations
- Telemetri bellek içi; yeniden başlatmada sıfırlanır.
- Önceki konsol pencereleri (kapatılan süreçlere ait) açık bırakıldı; içlerinde çalışan süreç yok.

## Rollback
- Bu belge: `git revert <bu belge commit'i>`.
- Revenue Engine kodu kaldırılacaksa: `git revert 2bb7816 aa481a2 6b30504 dc6bff2 20a1db3`, ardından resmi yeniden başlatma.
- DB'de geri alınacak kayıt yok. Tam geri dönüş için yukarıdaki yedek klasörü (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader ayarı/portföyü/emir sayısı, workflow tanımları ve `next_run`/`last_run`, 38 skill (hash `105c920eddb9`), Faz 3 kapsamı ve aday sayısı (0), Skill Factory (taslak/intake yok), onay 58, proof 310, DB şeması (79 tablo, 35 indeks, hash `6dd6308e0961`), ses ve içerik politikaları: değişmedi.
- `/api/tts`, `/api/voice` POST, önizleme tıklaması, sentez, render, mock olay, telemetri yazımı, onay isteği: yok.

## Next safe phase
- Görev tamamlandı; otomatik başlayan bir sonraki adım yok. Kalan adımlar kullanıcıya aittir (`docs/CONNECTION-READINESS.md`).
