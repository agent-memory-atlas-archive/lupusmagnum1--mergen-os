# Kalıcı izinler

> Durum (2026-10-13): kodda; **canlıda Mergen yeniden başlatılınca etkin**. Sayfa: `/permissions`.

## Ne yapar
Bir araç için "hep izin ver" derseniz Mergen o aracı, günlük tavan dolana kadar size sormadan çalıştırır. Onay kuyruğunun yerine geçmez; önceden verilmiş, araç bazlı ve her an geri alınabilir bir ön-onaydır.

## Kurallar
| Kural | Ayrıntı |
|---|---|
| Kim verir | Yalnız siz, yalnız yerel HUD'dan (`/permissions`). Ajanın çağırabileceği bir izin verme aracı yoktur |
| Günlük tavan | Olağan araçlar: varsayılan 50, en çok 500. Geri alınamaz türler: varsayılan 5, en çok 50. Tavan dolunca istek yine Onaylar'a düşer |
| Geri alınamaz / dış etkili türler | Gönderme, yanıt, yayın, silme, para, PowerShell, masaüstü eylemleri, genel tarayıcı tıklama/yazma, trade ayarı ve kendi kodu kalıcı izne kapalıdır; her çalıştırma ayrı onay ister. Tek istisna aşağıdaki kısıtlı `browser_safe_click` aracıdır |
| Dış içerik | Web, e-posta gibi dış içerik okunduktan sonraki istekler kalıcı izni **kullanmaz**; onayınıza gelir (prompt injection koruması). Yalnız aşağıdaki kısıtlı tarayıcı aracı istisnadır |
| Güvenli tarayıcı gezinmesi | `browser_safe_click` yalnız form/link/submit/giriş olmayan sekme/menü/açılır alan kontrollerini çalıştırır; dış sayfa içeriği görüldükten sonra da bu dar kapsam kullanılabilir. Web sitesi JavaScript'inin tıklamayla ne yapacağı garanti edilemez. Normal `browser_click` ve `browser_type` tekil onayda kalır |
| Kill switch | Her zaman üstündür |
| Geri alma | Araç bazında veya "Tüm izinleri geri al" |
| Kayıt | Verme, geri alma ve her kullanım denetim kaydına yazılır; araç çalıştırması kanıt kaydı üretir |

## Kalıcı izne kapalı araçlar
- **Güvenlik araçları:** `kill_switch`, `constitution_add`, `constitution_remove`, `browser_capture_secret`, `api_key_create`, `integration_connect`, `trade_go_live`.
- **Genel tarayıcı eylemleri:** `browser_click` ve `browser_type`; form gönderimi, link tıklaması ve içerik/hesap değişikliği riski nedeniyle kalıcı izne kapalıdır ve her çalıştırmada onay ister. Güvenli gezinme için ayrı `browser_safe_click` aracı kullanılabilir.
- **Her çalıştırmada onay isteyen diğer araçlar:** dış etkili/para riskli araçlar ile silme, gönderme, PowerShell, masaüstü veya trade işlemleri; ayrıca `file_write` (mevcut dosyayı ezebilir), hassas veri dışa aktarımı/karantinası (`ops_export`, `integration_quarantine_credentials`), `ops_shadow`, `context_correct`, `pcuse_screenshot` ve `skill_factory_draft`.
- **Kendi onay bileti isteyen araçlar:** `video_canary_render`, `youtube_publish`, `youtube_bind_upload`, `youtube_purpose_enable`, `trade_paper_session`, PC Use uygulama/silme/tarayıcı adımları, `context_purge_step2`, `skill_run_approved`, `component_update_apply`, `mergen_code_apply` ve `mergen_code_run`. Bu araçlar kendi içlerinde o çalıştırmaya özel onay kaydı arar; kalıcı izinle çalışacak biçimde yazılmamışlardır.
- Riski çalışma anında belirlenen araçlar.

Kalıcı izin yalnız geri alınabilir, rutin araçlar içindir. Dış etkili ve yıkıcı işlemler her çalıştırmada onay ister.

## Planlı ve arka plan kanalları
Kısıtlamalı mod (Weekend Test Mode) 2026-10-16'da kaldırıldı. Ondan kalan tek kural her zaman açıktır (`services/core/guard.js` `check`): `workflow`, `schedule`, `background`, `trend`, `engage` kanallarında bilgisayar ve tarayıcı araçları (`pcuse_*`, `desktop_*`, `browser_safe_click`, `browser_click`, `browser_type`, `browser_capture_secret`, `run_powershell`) kalıcı izin kullanamaz ve birebir onaya düşer; `screen_look` bu kanallarda hiç çalışmaz.

## Doğrulama
`tests/standing-approvals.test.js` (6 test): sınıflandırma, güvenli tarayıcı hedefleri, tavanlar, gün değişimi, dış içerik ve kill switch kuralları, ajan döngüsünde gerçek akış, yalnız-yerel route'lar. Canlıda denenmedi.
