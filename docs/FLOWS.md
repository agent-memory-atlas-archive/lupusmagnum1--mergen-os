# Sabit adımlı workflow'lar (flows/0)

Kullanıcı kararı 2026-10-24 ("başla bakalım"; `docs/MARKETPLACE-PLAN.md` §10, usejarvis karşılaştırmasındaki en büyük eksik).

Tarif skill'i adımlarını her çalışmada dil modeliyle yeniden planlar. Sabit adımlı workflow'da adımlar **her çalışmada aynıdır**; model yalnız "AI" adımında metin yazar.

## Adım türleri

| Tür | Biçim | Ne yapar |
|---|---|---|
| Araç | `{ "id": "notes", "tool": "meeting_transcript", "args": { "id": "{{trigger.input}}" } }` | Mergen aracını çalıştırır; çıktısı `{{notes}}` olur |
| AI kararı | `{ "id": "draft", "ai": "Write a follow-up from {{notes}}" }` | Seçili dil modeli metin yazar; **araç çağıramaz**; araç çıktıları modele "güvenilmeyen veri" olarak gider |
| Onay durağı | `{ "id": "review", "approve": "Review: {{draft}}" }` | Çalışma durur; Onaylar'a gelen kart sonraki adımların **gerçek argümanlarını** gösterir; onaylanınca devam eder |
| Erken bitiş | `{ "id": "none", "stop": "Bugün iş yok", "when": { … } }` | Koşul doğruysa çalışma burada **başarıyla** biter; metin sonuç ve bildirim olur. Koşulsuz yazılamaz |

Yer tutucular: `{{adım}}`, `{{adım.alan}}`, `{{trigger.input}}` (elle çalıştırmada girilen metin), `{{trigger.kind}}`. En çok 10 adım, 3 AI adımı.

## Koşullu adım (dallanma)

Kullanıcı kararı 2026-10-24 ("koşullu adımla devam edelim"). Araç, AI ve erken bitiş adımına `when` eklenir; koşul yanlışsa adım **atlanır** ve çıktısı boş sayılır (sonraki `{{adım}}` boş metne dolar). İki adıma zıt koşul yazmak "eğer / değilse" dalıdır.

```json
{ "id": "urgent", "tool": "note_add", "args": { "text": "ACİL: {{mails}}" }, "when": { "ref": "mails", "op": "contains", "value": "acil" } }
```

| `op` | Doğruysa | `value` |
|---|---|---|
| `contains` / `not_contains` | metinde geçiyor / geçmiyor (büyük-küçük harf duyarsız) | zorunlu |
| `equals` / `not_equals` | metin aynı / farklı (baştaki-sondaki boşluk yok sayılır) | boş olabilir |
| `empty` / `not_empty` | boş metin, `[]`, `{}` ya da `null` / değil | yok |
| `gt` / `lt` | metindeki **ilk sayı** büyük / küçük (sayı yoksa yanlış) | sayı |

`ref` önceki bir adım (`a`, `a.alan`) ya da `trigger.input` / `trigger.title` gibi tetikleyici alanıdır. Koşul modelsiz ve deterministiktir.

Güvenlik: **onay durağı koşullu olamaz** (her çalışmada durur). Gönderme adımının koşulu da argümanları gibi yalnız duraktan önceki çıktılara bakabilir; böylece onay kartı gönderilip gönderilmeyeceğini önceden bilir ve "(skipped: …)" diye gösterir. Kart, durak sonrasında henüz bilinemeyen koşulları "only if …" notuyla gösterir. Dış içerik (takvim/webhook/web) hangi dalın çalışacağını etkileyebilir; ama dallardaki bütün adımlar açılırken onaylanmıştır ve dış içerikten sonraki yazma adımı yine ayrıca onaya düşer. Çalışma geçmişinde atlanan adım "atlandı (koşul yanlış)" ve koşuluyla görünür.

## Tetikleyiciler

| Tür | Tanımda | Ne zaman çalışır |
|---|---|---|
| Elle / zamanla | `"trigger": { "type": "manual" }` (varsayılan) | **Şimdi çalıştır** ya da **Zamanla** |
| Takvim etkinliği bitince | `{ "type": "calendar_end", "match": "demo", "delayMin": 10 }` | Google Takvim, CRM ya da yerel takvimde bir etkinlik bitince (+gecikme). `match` başlıkta geçen metin. En çok 10 dakikada bir denetlenir; açıldığı andan önce bitenler tetiklemez; aynı etkinlik iki kez tetiklemez; bir turda en çok 3 çalışma. `{{trigger.title}}`, `{{trigger.attendees}}`, `{{trigger.start}}`, `{{trigger.end}}` |
| Yerel webhook | `{ "type": "webhook" }` | Bu bilgisayardan `POST /api/flows/hook/<ad>`, başlık `x-mergen-hook: <anahtar>`. Anahtarı `/store` satırındaki düğme üretir, **yalnız bir kez** gösterilir, yalnız özeti saklanır; yeni anahtar eskisini geçersiz kılar. Uzak oturumdan kapalı; saatte en çok 30 çağrı. Gövde `{{trigger.input}}` |
| Klasöre yeni dosya | `{ "type": "file_new", "folder": "", "match": ".pdf" }` | Klasöre (boş = İndirilenler; yazılırsa tam yol) adında `match` geçen yeni dosya gelince. Açıldığı andan önce değişen, yarım indirilen (`.crdownload`, `.part`, `.tmp`) ve daha önce görülen dosya tetiklemez; klasör dışına çıkan yol yok sayılır. `{{trigger.name}}` (dosya adı), `{{trigger.file}}` = `{{trigger.input}}` (tam yol) |
| Yeni e-posta | `{ "type": "mail_new", "query": "subject:invoice" }` | Gmail'de (Composio ya da yerel bağlantı) son 2 günde aramaya uyan yeni e-posta gelince. İlk tur yalnız temel çizgidir (açılmadan önceki e-postalar tetiklemez). `{{trigger.subject}}` = `{{trigger.input}}`, `{{trigger.from}}`, `{{trigger.body}}` (ilk 600 karakter) |

Dosya ve e-posta tetikleyicisi olay kuralı motorunun parçalarını kullanır (`services/operator/event-rules.js`: yeni dosya süzgeci, Gmail araması); en çok 10 dakikada bir, bir turda en çok 3 çalışma; tanım değişirse temel çizgi yeniden kurulur. Olay kuralından farkı: çıktı aktarımı, AI adımı, koşul ve onay durağı.

Tetikleyici tanım özetine dahildir (onay onu da kapsar). **Takvim, webhook ve e-posta girdisi dış içeriktir:** çalışma "kirli" başlar; duraktan önceki yazma adımları ayrıca onaya düşer, AI adımına veri olarak gider. Dosya tetikleyicisi olay kuralındaki gibi yereldir (kirli başlamaz); dosyayı okuyan bir aracın çıktısı yine çalışmayı kirletir.

## Güvenlik kuralları

- **Açmak onaylıdır** (`flow_enable`, birebir; kalıcı izin yok). Onay tanımın özetine bağlıdır; tanım değişirse yeniden onay.
- Duraktan önceki araç adımları yalnız **plan onayına girebilen** araçlardır (serbest + kalıcı izne açık geri alınabilir).
- **Gönderme gibi geri alınamaz araçlar** (statik `external`, ör. `mail_send_draft`) yalnız bir **duraktan sonra** girer ve argümanları yalnız duraktan önceki çıktılara dayanabilir; yani onay kartında gördüğünüz metin aynen çalışır. Para, güvenlik düzlemi, birebir bağlı (`youtube_publish` vb.), dinamik riskli, iç ve plan dışı araçlar hiç giremez.
- Çalışırken her adım yeniden denetlenir: kill switch ve anayasa engelleri hiçbir onayla aşılmaz (`guard.check`, kanal `workflow`). Dış içerik okunduktan sonra duraktan önceki bir yazma adımı ayrıca onaya düşer.
- Devam onayı (`flow_resume`) çalışmaya, adıma, tanım özetine ve önizleme özetine bağlıdır; aynı onay iki kez kullanılamaz.
- Bekleyen çalışma `ops_state` `flows.runs` içinde saklanır; yeniden başlatmada kaybolmaz.

## Kullanım

`/store` → **Sabit adımlı workflow'lar** → hazır şablon → **Onaya gönder** → Onaylar'dan açın → **Şimdi çalıştır** ya da zaman yazıp **Zamanla** (zaman biçimi `docs/MARKETPLACE-PLAN.md` §9). Kendi tanımınızı JSON olarak da ekleyebilirsiniz. Sonuç telefon/Telegram/Slack bildirimine gider; durakta bekleyen çalışma da bildirilir.

Hazır şablonlar (`marketplace/flows/`): toplantı takibi (döküm → taslak → durak → nota kaydet + yapılacak), sabah gelen kutusu özeti (hafta içi 08:00), görüşme hazırlığı (hafta içi 08:15), teknoloji haberleri → not (her gün 08:00), haftalık rapor (cuma 17:00), aylık para raporu (ayın 1'i 09:00).

## Çalışma geçmişi

Her workflow'un son 10 çalışması saklanır (onay bekleyen çalışma hiç düşmez; toplam en çok 200). `/store` → satırdaki **Geçmiş** ya da "Son çalışmalar" listesinde bir çalışmaya tıklayın: adım adım tür, sonuç (tamam / hata / onay bekliyor / çalışmadı), not ve çıktı görünür. Çıktılarda gizli değer benzeri metin maskelenir, 1500 karaktere kısaltılır; dış içerikle başlayan çalışma ve tanımı sonradan değişmiş çalışma etiketlenir. Uçlar `GET /api/flows/runs?name=` ve `GET /api/flows/run-detail?id=` (salt-okunur, yalnız yerel).

## Teknik

`services/operator/flows.js` (doğrulama, açma, çalıştırma, durak/devam, şablonlar, zamanlama), araçlar `flow_enable` ve `flow_resume` (`internalOnly`, `EXACT_BOUND`), zamanlayıcı dalı `services/core/scheduler.js` (`[flow:<ad>]` önekli satır; sohbet modeli çağrılmaz), uçlar `services/hud/routes-skills.js` (`/api/flows`, `/request`, `/run`, `/schedule`, `/remove`; yalnız yerel), arayüz `apps/hud/store.html`. Test `tests/flows.test.js`.

Hazır tetikleyicili şablonlar: toplantı bitince takip taslağı (`after-meeting-follow-up`, +10 dk, onay durağı), derleme hatası özeti (`ci-failure-triage`, webhook), koşullu derleme sonucu yönlendirici (`ci-result-router`, webhook: başarılıysa sessiz biter, gerçek hatada yapılacak ekler), İndirilenler'e yeni PDF → yapılacak (`new-pdf-review`, `file_new`), fatura e-postası → kısa özet (`invoice-mail-brief`, `mail_new`; fatura değilse koşulla sessiz biter).

Bu sürümde yok: döngü, görsel tuval, sürüm geçmişi.
