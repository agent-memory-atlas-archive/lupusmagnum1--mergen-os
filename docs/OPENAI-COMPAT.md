# OpenAI-compatible local endpoint (openai-compat/1)

Vizyon #14 (kullanıcı onayı 2026-11-05). Open WebUI, Raycast, Obsidian eklentileri, telefon uygulamaları gibi "OpenAI API" konuşan istemciler Mergen'i bir model gibi kullanır. İstek **mevcut ajan yolundan** geçer: araçlar, uzmanlar, onay kuyruğu, kill switch, maliyet tavanı, injection kalkanı ve hassas veri kuralı aynen geçerlidir. Yeni LLM yönlendiricisi, onay sistemi ya da sunucu yoktur.

## Kurulum (kullanıcı)

1. Ayarlar → Bağlantılar → **OpenAI uyumlu uç (diğer uygulamalar)** → Açık. (Yalnız bilgisayardaki HUD'dan açılır; Mergen'in kendi aracı açamaz, yalnız kapatabilir.)
2. Kurulum (`/setup`) → 7 · Personal API → **Create OpenAI-compatible key**. Anahtar yalnız bir kez gösterilir.
3. İstemcide: base URL `http://127.0.0.1:3000/v1`, model `mergen`, API key = üretilen anahtar.

## Uçlar

| Uç | Ne yapar |
|---|---|
| `GET /v1/models` | `[{ id: "mergen" }]` |
| `POST /v1/chat/completions` | `messages` → Mergen yanıtı. `stream: true` ise SSE (`data: {...}` parçaları, sonda `data: [DONE]`) |
| `GET /api/openai-compat/status` | yerel: açık mı, anahtar listesi (değer yok) |
| `POST /api/openai-compat/key` | yerel: `{name}` anahtar üretir; `{revoke:id}` iptal eder |

Kapalıyken `/v1/*` 404 döner. Anahtarsız/yanlış anahtar 401, dakikada 30'dan fazla istek ya da aynı anda ikiden fazla tur 429.

## Davranış

- Kanal adı `openai`. Bu kanal `guard.AUTONOMOUS_CHANNELS` içindedir: istemci uygulama insan sayılmaz; bilgisayar/tarayıcı eylemleri (`pcuse_`, `ui_click`, `run_powershell`…) kendiliğinden çalışmaz, birebir onaya düşer.
- İstemcinin `system` mesajları yok sayılır (Mergen'in kendi talimatı geçerlidir). Son mesaj kullanıcıdan olmalıdır; önceki en çok 6 tur kısaltılarak "Earlier in this conversation" bloğuyla eklenir. `/` ile başlayan komut (`/goal`, `/dur`, `/btw`…) bağlamsız gider.
- Tur Mergen geçmişine yazılmaz (`persist:false`; istemci kendi geçmişini tutar). Denetim günlüğüne yalnız anahtar numarası ve metin uzunluğu yazılır, içerik yazılmaz.
- Onay gereken adım: yanıt **beklemez**; sonuna "Waiting for approval (#id tool)" / "Onay bekliyor (#id tool)" eklenir ve `mergen.pending_approvals` alanında numaralar döner. Onay Mergen ekranından (ya da telefon uygulamasından) verilir; sonuç orada görünür.
- Akış: ajan turu bitene kadar 10 sn'de bir SSE yorum satırı (bağlantı canlı kalır), sonra yanıt parçalar halinde. Gerçek belirteç akışı yoktur (ajan yolu HUD dışı kanalda akış yaymaz).
- `usage` alanı 0 döner; maliyet Mergen'in kendi maliyet panosundadır.

## Güvenlik

- Anahtar `mgn_` + 48 onaltılık; mevcut `api_keys` tablosunda yalnız SHA-256 özeti, kapsam `openai`. Kişisel API anahtarı (`command,status`) bu uca giremez; bu anahtar da `/api/v1/command`'a giremez.
- Karşılaştırma sabit zamanlı (`crypto.timingSafeEqual`, tüm etkin anahtarlar erken çıkışsız taranır).
- Anahtar değeri günlüğe, denetime, ayar kataloğuna, durum ucuna yazılmaz.
- Uzak istek (Tailscale/proxy başlığı ya da loopback dışı) HUD oturum kurallarına tabidir (`services/core/session.js`: oturum çerezi + CSRF). Pratikte OpenAI istemcisi yalnız bu bilgisayardan kullanılır. Funnel/dışa açma yoktur.
- Yabancı `Origin` ya da `Sec-Fetch-Site: cross-site` POST reddedilir; `OPTIONS` 403 (CORS yok): tarayıcıdaki bir web sitesi yerel uca istek atamaz.
- Test modunda POST yoktur (HUD salt-okunur).

Kod: `services/openai-compat.js`, `services/hud/routes-openai.js`. Test: `tests/openai-compat.test.js`.
